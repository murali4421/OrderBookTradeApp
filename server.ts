import express, { type Request, type Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildLiveBridgeCandles, roundTick } from './src/data/fnoUniverse.ts';
import { getIstMarketSchedule } from './src/data/marketSchedule.ts';
import {
  isCandleCacheValidForSession,
  selectSessionQuotes,
} from './src/data/sessionFeedPolicy.ts';
import {
  SYMBOL_REGEX,
  TRADINGVIEW_SCAN_URL,
  type TvScanRow,
  buildTvAllIndiaScanPayload,
  buildTvSearchPayloads,
  buildTvSingleSymbolPayload,
  formatIstDate,
  formatIstTime,
  mergeExchangeQuotes,
  parseTvQuote,
} from './src/data/tvScanner.ts';
import { TvRealtimeStream } from './src/data/tvRealtimeSocket.ts';
import type {
  Candle,
  LiveStockQuote,
  LiveTickUpdate,
  MarketFeedResponse,
} from './src/types/market.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
};

const DISK_CACHE_PATH = path.join(os.tmpdir(), 'bullseye-last-market-cache.json');

interface CandleCacheEntry {
  candles: Candle[];
  prevClose: number;
  sessionDate: string;
  fetchedAtMs: number;
  inFlight: Promise<void> | null;
}

interface FeedCacheState {
  payload: MarketFeedResponse | null;
  fetchedAtMs: number;
  inFlight: Promise<MarketFeedResponse> | null;
}

const feedCache: FeedCacheState = {
  payload: null,
  fetchedAtMs: 0,
  inFlight: null,
};

const candleCache = new Map<string, CandleCacheEntry>();
let backgroundCandleQueueRunning = false;
let nsePortalBlockedUntilMs = 0;

function readDiskMarketCache(): MarketFeedResponse | null {
  try {
    if (!fs.existsSync(DISK_CACHE_PATH)) return null;
    const raw = fs.readFileSync(DISK_CACHE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as MarketFeedResponse;
    if (parsed && Array.isArray(parsed.stocks) && parsed.stocks.length > 0) {
      return parsed;
    }
  } catch {
    // ignore corrupt disk cache
  }
  return null;
}

function writeDiskMarketCache(payload: MarketFeedResponse): void {
  if (!payload.stocks.length) return;
  try {
    fs.writeFileSync(DISK_CACHE_PATH, JSON.stringify(payload), 'utf-8');
  } catch {
    // ignore ephemeral disk errors
  }
}

interface NseDirectRow {
  symbol: string;
  ltp: number;
  prevClose: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  pctChange: number;
  sessionDate?: string;
}

async function tryFetchDirectNsePortal(): Promise<Map<string, NseDirectRow>> {
  const map = new Map<string, NseDirectRow>();
  if (Date.now() < nsePortalBlockedUntilMs) return map;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const homeRes = await fetch('https://www.nseindia.com/', {
      headers: {
        'User-Agent': BROWSER_HEADERS['User-Agent'],
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
    if (!homeRes.ok) {
      nsePortalBlockedUntilMs = Date.now() + 120_000;
      return map;
    }

    const setCookies = homeRes.headers.getSetCookie?.() || [];
    const cookieHeader = setCookies
      .map((c) => c.split(';')[0])
      .filter(Boolean)
      .join('; ');

    const indices = ['NIFTY%20500', 'SECURITIES%20IN%20F%26O'];
    const responses = await Promise.all(
      indices.map((idx) =>
        fetch(`https://www.nseindia.com/api/equity-stockIndices?index=${idx}`, {
          headers: {
            ...BROWSER_HEADERS,
            Referer: 'https://www.nseindia.com/market-data/live-equity-market',
            Cookie: cookieHeader,
          },
          signal: controller.signal,
        }).catch(() => null)
      )
    );

    let anyOk = false;
    for (const apiRes of responses) {
      if (!apiRes || !apiRes.ok) continue;
      anyOk = true;

      const json = (await apiRes.json()) as {
        timestamp?: string;
        metadata?: { timestamp?: string };
        data?: Array<Record<string, unknown>>;
      };
      const rawNseTs = json.metadata?.timestamp || json.timestamp || '';
      const parsedNseMs = rawNseTs ? Date.parse(String(rawNseTs)) : NaN;
      const nseSessionDate = Number.isFinite(parsedNseMs)
        ? formatIstDate(Math.floor(parsedNseMs / 1000))
        : undefined;

      for (const row of json.data || []) {
        const sym = String(row.symbol || '').toUpperCase().trim();
        if (!sym || sym.includes('NIFTY') || !SYMBOL_REGEX.test(sym)) continue;
        const ltp = Number(row.lastPrice || 0);
        if (!(ltp > 0)) continue;
        map.set(sym, {
          symbol: sym,
          ltp,
          prevClose: Number(row.previousClose || 0),
          open: Number(row.open || 0),
          dayHigh: Number(row.dayHigh || 0),
          dayLow: Number(row.dayLow || 0),
          volume: Number(row.totalTradedVolume || 0),
          pctChange: Number(row.pChange || 0),
          sessionDate: nseSessionDate,
        });
      }
    }

    if (!anyOk) {
      nsePortalBlockedUntilMs = Date.now() + 120_000;
    }
  } catch {
    nsePortalBlockedUntilMs = Date.now() + 120_000;
  } finally {
    clearTimeout(timer);
  }
  return map;
}

/**
 * Dynamically fetches ALL Indian market stocks (NSE + BSE equities, ETFs, funds, DRs)
 * in paginated batches of 3,000 from TradingView's India scanner without artificial caps.
 */
async function fetchTradingViewIndiaStocks(): Promise<LiveStockQuote[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': BROWSER_HEADERS['User-Agent'],
      Origin: 'https://www.tradingview.com',
      Referer: 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/',
    };

    const fetchPage = async (start: number, end: number) => {
      const res = await fetch(TRADINGVIEW_SCAN_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildTvAllIndiaScanPayload(start, end)),
        signal: controller.signal,
      });
      if (!res.ok) return { totalCount: 0, data: [] as TvScanRow[] };
      return (await res.json()) as { totalCount?: number; data?: TvScanRow[] };
    };

    const pageSize = 3000;
    const firstPage = await fetchPage(0, pageSize);
    const totalCount = Math.max(firstPage.totalCount || 0, firstPage.data?.length || 0);
    const allRows: TvScanRow[] = [...(firstPage.data || [])];

    if (totalCount > pageSize) {
      const ranges: Array<[number, number]> = [];
      for (let start = pageSize; start < totalCount; start += pageSize) {
        ranges.push([start, start + pageSize]);
      }
      const extraPages = await Promise.all(
        ranges.map(([s, e]) => fetchPage(s, e).catch(() => ({ data: [] as TvScanRow[] })))
      );
      for (const page of extraPages) {
        if (Array.isArray(page.data)) {
          allRows.push(...page.data);
        }
      }
    }

    const parsedQuotes: LiveStockQuote[] = [];
    for (const row of allRows) {
      const parsed = parseTvQuote(row);
      if (parsed) parsedQuotes.push(parsed);
    }

    return mergeExchangeQuotes(parsedQuotes);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchLiveIndianStocks(rawQuery: string): Promise<LiveStockQuote[]> {
  const query = rawQuery.trim();
  if (!query) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': BROWSER_HEADERS['User-Agent'],
      Origin: 'https://www.tradingview.com',
      Referer: 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/',
    };

    const payloads = buildTvSearchPayloads(query);
    const responses = await Promise.all(
      payloads.map((body) =>
        fetch(TRADINGVIEW_SCAN_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        })
          .then((r) => (r.ok ? (r.json() as Promise<{ data?: TvScanRow[] }>) : null))
          .catch(() => null)
      )
    );

    const parsedQuotes: LiveStockQuote[] = [];
    for (const json of responses) {
      for (const row of json?.data || []) {
        const parsed = parseTvQuote(row);
        if (parsed) parsedQuotes.push(parsed);
      }
    }

    if (parsedQuotes.length > 0) {
      return mergeExchangeQuotes(parsedQuotes);
    }

    // Fallback: try Yahoo Finance chart quote directly for .NS / .BO if TradingView scanner missed it
    const cleanSym = query.toUpperCase().replace(/[^A-Z0-9&_-]/g, '');
    if (cleanSym && SYMBOL_REGEX.test(cleanSym)) {
      for (const suffix of ['.NS', '.BO']) {
        try {
          const yfRes = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanSym + suffix)}?range=1d&interval=5m`,
            { headers: BROWSER_HEADERS, signal: controller.signal }
          );
          if (!yfRes.ok) continue;
          const yfData = (await yfRes.json()) as {
            chart?: {
              result?: Array<{
                meta?: {
                  shortName?: string;
                  longName?: string;
                  regularMarketPrice?: number;
                  chartPreviousClose?: number;
                  previousClose?: number;
                  regularMarketDayHigh?: number;
                  regularMarketDayLow?: number;
                  regularMarketVolume?: number;
                  regularMarketTime?: number;
                };
              }>;
            };
          };
          const meta = yfData.chart?.result?.[0]?.meta;
          const ltp = Number(meta?.regularMarketPrice || 0);
          if (ltp > 0) {
            const prevClose = Number(meta?.chartPreviousClose || meta?.previousClose || ltp);
            const pctChange = prevClose > 0 ? Number((((ltp - prevClose) / prevClose) * 100).toFixed(2)) : 0;
            return [
              {
                symbol: cleanSym,
                name: String(meta?.shortName || meta?.longName || cleanSym),
                exchange: suffix === '.NS' ? 'NSE' : 'BSE',
                sector: 'Indian Equities',
                ltp: roundTick(ltp),
                prevClose: roundTick(prevClose),
                open: roundTick(prevClose),
                dayHigh: roundTick(Number(meta?.regularMarketDayHigh || ltp)),
                dayLow: roundTick(Number(meta?.regularMarketDayLow || ltp)),
                volume: Math.round(Number(meta?.regularMarketVolume || 0)),
                pctChange,
                pointsChange: roundTick(ltp - prevClose),
                sessionDate: meta?.regularMarketTime
                  ? formatIstDate(meta.regularMarketTime)
                  : undefined,
                candles: [],
                hasRealIntradayCandles: false,
              },
            ];
          }
        } catch {
          // continue
        }
      }
    }

    return [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSingleTvQuote(symbol: string): Promise<LiveStockQuote | null> {
  if (!SYMBOL_REGEX.test(symbol)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(TRADINGVIEW_SCAN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_HEADERS['User-Agent'],
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/',
      },
      body: JSON.stringify(buildTvSingleSymbolPayload(symbol)),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: TvScanRow[] };
    const row = json.data?.[0];
    return row ? parseTvQuote(row) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSymbol5mCandles(
  symbol: string,
  expectedSessionDate?: string
): Promise<CandleCacheEntry | null> {
  if (!SYMBOL_REGEX.test(symbol)) return null;
  const existing = candleCache.get(symbol);
  if (existing?.inFlight) {
    await existing.inFlight;
    const afterWait = candleCache.get(symbol);
    return afterWait &&
      isCandleCacheValidForSession(afterWait.sessionDate, expectedSessionDate)
      ? afterWait
      : null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  const run = (async () => {
    try {
      const encoded = encodeURIComponent(`${symbol}.NS`);
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=1d&interval=5m`;
      const res = await fetch(url, {
        headers: BROWSER_HEADERS,
        signal: controller.signal,
      });
      if (!res.ok) return;

      const data = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              chartPreviousClose?: number;
              previousClose?: number;
              regularMarketTime?: number;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
            };
          }>;
        };
      };

      const result = data.chart?.result?.[0];
      if (!result || !result.meta) return;
      const timestamps = result.timestamp || [];
      const quote = result.indicators?.quote?.[0];
      if (!quote || timestamps.length === 0) return;

      const regTime = result.meta.regularMarketTime || timestamps[timestamps.length - 1];
      const sessionDate = formatIstDate(regTime);
      if (expectedSessionDate && sessionDate !== expectedSessionDate) {
        return;
      }

      const candles: Candle[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        if (expectedSessionDate && formatIstDate(timestamps[i]) !== expectedSessionDate) {
          continue;
        }
        const o = quote.open?.[i];
        const h = quote.high?.[i];
        const l = quote.low?.[i];
        const c = quote.close?.[i];
        const v = quote.volume?.[i];
        if (o == null || h == null || l == null || c == null) continue;
        candles.push({
          index: candles.length,
          time: formatIstTime(timestamps[i]),
          open: roundTick(o),
          high: roundTick(h),
          low: roundTick(l),
          close: roundTick(c),
          volume: Math.max(100, Math.round(v ?? 1000)),
        });
      }

      if (candles.length === 0) return;

      const prevClose = roundTick(
        result.meta.chartPreviousClose || result.meta.previousClose || candles[0].open
      );

      candleCache.set(symbol, {
        candles,
        prevClose,
        sessionDate,
        fetchedAtMs: Date.now(),
        inFlight: null,
      });
    } catch {
      // Transient chart timeout — bridge candles keep UI responsive
    } finally {
      clearTimeout(timer);
      const cur = candleCache.get(symbol);
      if (cur) cur.inFlight = null;
    }
  })();

  if (existing) {
    existing.inFlight = run;
  } else {
    candleCache.set(symbol, {
      candles: [],
      prevClose: 0,
      sessionDate: '',
      fetchedAtMs: 0,
      inFlight: run,
    });
  }

  await run;
  const updated = candleCache.get(symbol);
  if (updated && updated.candles.length === 0) {
    candleCache.delete(symbol);
    return null;
  }
  return updated || null;
}

/**
 * Non-blocking background updater that refreshes real 5m intraday candles
 * for dynamically discovered symbols without slowing down 1-second quote polling.
 */
function scheduleBackgroundCandleSync(
  symbols: string[],
  isMarketLive: boolean,
  requiredSessionDate?: string
) {
  if (backgroundCandleQueueRunning || symbols.length === 0) return;

  const candleTtlMs = isMarketLive ? 45_000 : 300_000;
  const staleSymbols = symbols.filter((sym) => {
    const entry = candleCache.get(sym);
    if (!entry || entry.candles.length === 0) return true;
    if (!isCandleCacheValidForSession(entry.sessionDate, requiredSessionDate)) {
      return true;
    }
    return Date.now() - entry.fetchedAtMs > candleTtlMs;
  });

  if (staleSymbols.length === 0) return;

  backgroundCandleQueueRunning = true;
  void (async () => {
    try {
      const batchSize = 15;
      for (let i = 0; i < staleSymbols.length; i += batchSize) {
        const chunk = staleSymbols.slice(i, i + batchSize);
        await Promise.all(
          chunk.map((sym) => fetchSymbol5mCandles(sym, requiredSessionDate))
        );
      }
    } finally {
      backgroundCandleQueueRunning = false;
    }
  })();
}

function enrichQuoteWithCachedCandles(
  quote: LiveStockQuote,
  requiredSessionDate?: string,
  includeBridgeCandles = true
): LiveStockQuote {
  const cached = candleCache.get(quote.symbol);
  if (
    cached &&
    cached.candles.length >= 4 &&
    isCandleCacheValidForSession(cached.sessionDate, requiredSessionDate)
  ) {
    const candles = cached.candles.map((c) => ({ ...c }));
    const last = candles[candles.length - 1];
    last.close = quote.ltp;
    last.high = Math.max(last.high, quote.ltp);
    last.low = Math.min(last.low, quote.ltp);
    return {
      ...quote,
      prevClose: quote.prevClose > 0 ? quote.prevClose : cached.prevClose,
      sessionDate: cached.sessionDate || quote.sessionDate,
      candles,
      hasRealIntradayCandles: true,
    };
  }

  return {
    ...quote,
    candles: includeBridgeCandles ? buildLiveBridgeCandles(quote) : [],
    hasRealIntradayCandles: false,
  };
}

async function fetchLiveMarketSnapshot(): Promise<MarketFeedResponse> {
  const schedule = getIstMarketSchedule();

  const [tvStocks, nseDirectMap] = await Promise.all([
    fetchTradingViewIndiaStocks(),
    tryFetchDirectNsePortal(),
  ]);

  // Merge any direct NSE India portal data cleanly over matching symbols
  const seenSyms = new Set<string>();
  const merged: LiveStockQuote[] = tvStocks.map((q) => {
    seenSyms.add(q.symbol);
    const direct = nseDirectMap.get(q.symbol);
    if (!direct) return q;
    const ltp = direct.ltp > 0 ? roundTick(direct.ltp) : q.ltp;
    const prevClose = direct.prevClose > 0 ? roundTick(direct.prevClose) : q.prevClose;
    return {
      ...q,
      ltp,
      prevClose,
      open: direct.open > 0 ? roundTick(direct.open) : q.open,
      dayHigh: direct.dayHigh > 0 ? roundTick(direct.dayHigh) : q.dayHigh,
      dayLow: direct.dayLow > 0 ? roundTick(direct.dayLow) : q.dayLow,
      volume: direct.volume > 0 ? Math.round(direct.volume) : q.volume,
      pctChange: Number.isFinite(direct.pctChange) ? direct.pctChange : q.pctChange,
      sessionDate: direct.sessionDate || q.sessionDate,
    };
  });

  // Also include any direct NSE symbols not returned by TradingView scan
  for (const direct of nseDirectMap.values()) {
    if (seenSyms.has(direct.symbol)) continue;
    seenSyms.add(direct.symbol);
    merged.push({
      symbol: direct.symbol,
      name: direct.symbol,
      exchange: 'NSE',
      sector: 'Indian Equities',
      ltp: roundTick(direct.ltp),
      prevClose: roundTick(direct.prevClose || direct.ltp),
      open: roundTick(direct.open || direct.ltp),
      dayHigh: roundTick(direct.dayHigh || direct.ltp),
      dayLow: roundTick(direct.dayLow || direct.ltp),
      volume: Math.round(direct.volume || 0),
      pctChange: Number.isFinite(direct.pctChange) ? Number(direct.pctChange.toFixed(2)) : 0,
      pointsChange: roundTick(direct.ltp - (direct.prevClose || direct.ltp)),
      sessionDate: direct.sessionDate,
      candles: [],
      hasRealIntradayCandles: false,
    });
  }

  // Only reuse previous payload on transient upstream empty if it matches current live session rules
  const diskFallback = !feedCache.payload ? readDiskMarketCache() : null;
  const reusablePayload = feedCache.payload || diskFallback;
  const canReuseCached =
    merged.length === 0 &&
    Boolean(reusablePayload?.stocks?.length) &&
    (!schedule.isMarketLive || reusablePayload?.sessionDate === schedule.istDate);
  const candidateQuotes = canReuseCached
    ? reusablePayload?.stocks || []
    : merged;

  const sessionResult = selectSessionQuotes(candidateQuotes, schedule);
  const isEffectiveLive = sessionResult.marketState === 'LIVE';

  // Purge any prior-date candle cache entries during an active live trading day
  if (isEffectiveLive) {
    for (const [sym, entry] of candleCache.entries()) {
      if (entry.sessionDate && entry.sessionDate !== sessionResult.sessionDate) {
        candleCache.delete(sym);
      }
    }
  }

  // Trigger non-blocking background 5m candle hydration for top 60 most active symbols
  scheduleBackgroundCandleSync(
    sessionResult.stocks.slice(0, 60).map((q) => q.symbol),
    isEffectiveLive,
    sessionResult.sessionDate
  );

  let enrichedStocks = sessionResult.stocks.map((q) =>
    enrichQuoteWithCachedCandles(q, sessionResult.sessionDate, false)
  );
  let resolvedMarketState = sessionResult.marketState;
  let resolvedStatusLabel = sessionResult.statusLabel;
  let resolvedSessionDate = sessionResult.sessionDate;
  let resolvedFeedMode = sessionResult.feedMode;
  let resolvedSourcePortal =
    nseDirectMap.size > 0
      ? 'https://www.nseindia.in'
      : 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/';

  // If upstream is completely offline (0 quotes fetched), serve last saved offline disk snapshot
  if (enrichedStocks.length === 0 && merged.length === 0 && diskFallback?.stocks?.length) {
    enrichedStocks = diskFallback.stocks.map((q) =>
      enrichQuoteWithCachedCandles(q, diskFallback.sessionDate, false)
    );
    resolvedMarketState = schedule.status;
    resolvedStatusLabel = schedule.isMarketLive
      ? 'OFFLINE CACHE · LAST SESSION DATA'
      : 'MARKET CLOSED · OFFLINE CLOSING DATA';
    resolvedSessionDate = diskFallback.sessionDate || schedule.istDate;
    resolvedFeedMode = 'NSE_LAST_SESSION';
    resolvedSourcePortal = 'offline-cache';
  }

  const sectorSet = new Set(enrichedStocks.map((s) => s.sector));

  return {
    marketState: resolvedMarketState,
    statusLabel: resolvedStatusLabel,
    windowLabel: schedule.windowLabel,
    istDate: schedule.istDate,
    istTime: schedule.istTime,
    sessionDate: resolvedSessionDate,
    sourcePortal: resolvedSourcePortal,
    feedMode: resolvedFeedMode,
    fetchedAt: new Date().toISOString(),
    stockCount: enrichedStocks.length,
    sectorCount: sectorSet.size,
    stocks: enrichedStocks,
  };
}

async function getMarketFeed(forceRefresh = false): Promise<MarketFeedResponse> {
  const schedule = getIstMarketSchedule();
  // Invalidate cache immediately when crossing the 09:15 / 16:30 boundary or IST midnight
  const boundaryChanged =
    Boolean(feedCache.payload) &&
    (feedCache.payload!.istDate !== schedule.istDate ||
      (schedule.isMarketLive && feedCache.payload!.marketState === 'OFF' && feedCache.payload!.sessionDate !== schedule.istDate));

  if (boundaryChanged) {
    feedCache.payload = null;
    feedCache.fetchedAtMs = 0;
  }

  // Support 1-second auto-refresh when live or explicitly refreshed
  const ttlMs = schedule.isMarketLive ? 4000 : 8000;
  const ageMs = Date.now() - feedCache.fetchedAtMs;

  if (feedCache.payload && !forceRefresh && ageMs < ttlMs) {
    return {
      ...feedCache.payload,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      // Re-attach latest background-hydrated 5m candles matching the session date
      stocks: feedCache.payload.stocks.map((q) =>
        enrichQuoteWithCachedCandles(q, feedCache.payload?.sessionDate, false)
      ),
    };
  }

  // Coalesce rapid concurrent refreshes to avoid upstream stampede while supporting fast sync
  if (forceRefresh && feedCache.payload && ageMs < 3000) {
    return {
      ...feedCache.payload,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      stocks: feedCache.payload.stocks.map((q) =>
        enrichQuoteWithCachedCandles(q, feedCache.payload?.sessionDate, false)
      ),
    };
  }

  if (feedCache.inFlight) {
    return feedCache.inFlight;
  }

  feedCache.inFlight = fetchLiveMarketSnapshot()
    .then((payload) => {
      if (payload.stockCount > 0) {
        feedCache.payload = payload;
        feedCache.fetchedAtMs = Date.now();
        writeDiskMarketCache(payload);
      } else if (!feedCache.payload && schedule.isMarketLive) {
        feedCache.payload = payload;
        feedCache.fetchedAtMs = Date.now();
      }
      return payload;
    })
    .finally(() => {
      feedCache.inFlight = null;
    });

  return feedCache.inFlight;
}

const sseClients = new Set<Response>();
const pendingSseTicks = new Map<string, LiveTickUpdate>();
let sseFlushTimer: ReturnType<typeof setTimeout> | null = null;

function flushSseTicks() {
  sseFlushTimer = null;
  if (pendingSseTicks.size === 0 || sseClients.size === 0) {
    pendingSseTicks.clear();
    return;
  }
  const batch = Array.from(pendingSseTicks.values());
  pendingSseTicks.clear();
  const payload = `event: ticks\ndata: ${JSON.stringify(batch)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

const tvRealtimeStream = new TvRealtimeStream((ticks) => {
  if (feedCache.payload && feedCache.payload.stocks.length > 0) {
    const bySym = new Map(ticks.map((t) => [t.symbol, t]));
    for (const q of feedCache.payload.stocks) {
      const t = bySym.get(q.symbol);
      if (!t) continue;
      q.ltp = t.ltp;
      if (t.pointsChange !== undefined) q.pointsChange = t.pointsChange;
      if (t.pctChange !== undefined) q.pctChange = t.pctChange;
      if (t.volume !== undefined) q.volume = Math.max(q.volume, t.volume);
      if (t.dayHigh !== undefined) q.dayHigh = Math.max(q.dayHigh, t.dayHigh, t.ltp);
      if (t.dayLow !== undefined) q.dayLow = Math.min(q.dayLow, t.dayLow, t.ltp);
    }
  }

  if (sseClients.size > 0) {
    for (const t of ticks) {
      pendingSseTicks.set(t.symbol, t);
    }
    if (!sseFlushTimer) {
      sseFlushTimer = setTimeout(flushSseTicks, 50);
    }
  }
});

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req: Request, res: Response) => {
    const schedule = getIstMarketSchedule();
    res.json({ ok: true, ...schedule });
  });

  app.get('/api/nse/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(': connected\n\n');

    if (feedCache.payload?.stocks?.length) {
      tvRealtimeStream.start(
        feedCache.payload.stocks
          .slice(0, 1800)
          .map((s) => `${s.exchange === 'BSE' ? 'BSE' : 'NSE'}:${s.symbol}`)
      );
    }

    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
        sseClients.delete(res);
      }
    }, 15_000);

    req.on('close', () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
  });

  app.get('/api/nse/search', async (req: Request, res: Response) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) {
        res.json({ query: '', found: false, stocks: [] });
        return;
      }

      const foundQuotes = await searchLiveIndianStocks(q);
      const schedule = getIstMarketSchedule();
      const enriched = foundQuotes.map((item) =>
        enrichQuoteWithCachedCandles(item, item.sessionDate || schedule.istDate, true)
      );

      if (enriched.length > 0 && schedule.isMarketLive) {
        const searchedTickers = enriched.map(
          (s) => `${s.exchange === 'BSE' ? 'BSE' : 'NSE'}:${s.symbol}`
        );
        const existingTickers =
          feedCache.payload?.stocks
            ?.slice(0, 1750)
            .map((s) => `${s.exchange === 'BSE' ? 'BSE' : 'NSE'}:${s.symbol}`) || [];
        const combined = [...searchedTickers, ...existingTickers];
        tvRealtimeStream.start(combined);
        tvRealtimeStream.setSymbols(combined);
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        query: q,
        found: enriched.length > 0,
        stocks: enriched,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to search live market',
      });
    }
  });

  app.get('/api/nse/market', async (req: Request, res: Response) => {
    try {
      const force = req.query.refresh === '1';
      const data = await getMarketFeed(force);
      if (data.stocks.length > 0) {
        const syms = data.stocks
          .slice(0, 1800)
          .map((s) => `${s.exchange === 'BSE' ? 'BSE' : 'NSE'}:${s.symbol}`);
        if (data.marketState === 'LIVE') {
          tvRealtimeStream.start(syms);
          tvRealtimeStream.setSymbols(syms);
        }
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err) {
      const schedule = getIstMarketSchedule();
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to fetch live market feed',
        marketState: schedule.status,
        istTime: schedule.istTime,
      });
    }
  });

  app.get('/api/nse/stock/:symbol', async (req: Request, res: Response) => {
    try {
      const rawSym = String(req.params.symbol || '').toUpperCase().trim();
      if (!SYMBOL_REGEX.test(rawSym)) {
        res.status(400).json({ error: 'Invalid stock symbol' });
        return;
      }

      const schedule = getIstMarketSchedule();
      const expectedDate =
        feedCache.payload?.sessionDate ||
        (schedule.isMarketLive ? schedule.istDate : undefined);
      const existing = candleCache.get(rawSym);
      const candleStale =
        !existing ||
        existing.candles.length === 0 ||
        !isCandleCacheValidForSession(existing.sessionDate, expectedDate) ||
        Date.now() - existing.fetchedAtMs > (schedule.isMarketLive ? 15_000 : 180_000);

      const [quote] = await Promise.all([
        fetchSingleTvQuote(rawSym),
        candleStale
          ? fetchSymbol5mCandles(rawSym, expectedDate)
          : Promise.resolve(existing),
      ]);

      const fallbackFromFeed = feedCache.payload?.stocks.find((s) => s.symbol === rawSym);
      const base = quote || fallbackFromFeed;
      if (!base) {
        res.status(404).json({ error: 'Stock not found in active session feed' });
        return;
      }

      if (
        schedule.isMarketLive &&
        feedCache.payload?.marketState === 'LIVE' &&
        base.sessionDate &&
        base.sessionDate !== schedule.istDate
      ) {
        res.status(404).json({ error: 'Stock has not traded in today live session yet' });
        return;
      }

      const activeDate = base.sessionDate || expectedDate;
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        marketState: feedCache.payload?.marketState || schedule.status,
        istTime: schedule.istTime,
        stock: enrichQuoteWithCachedCandles(base, activeDate),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to fetch stock details',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // In HMR-disabled preview environments, @vite/client's default WebSocket connection
    // fails behind HTTPS reverse proxies with "WebSocket closed without opened."
    // Serve Vite's required client helpers directly without opening any WebSocket.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
const noop = () => {};
export function createHotContext() {
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API route not found' });
    });
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`BullsEye live market server running on http://localhost:${port}`);
    void getMarketFeed(false).catch(() => undefined);
  });
}

void startServer();
