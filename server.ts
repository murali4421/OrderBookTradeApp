import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildLiveBridgeCandles, roundTick } from './src/data/fnoUniverse.ts';
import { getIstMarketSchedule } from './src/data/marketSchedule.ts';
import type { Candle, LiveStockQuote, MarketFeedResponse } from './src/types/market.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
};

const TRADINGVIEW_SCAN_URL = 'https://scanner.tradingview.com/india/scan';
const SYMBOL_REGEX = /^[A-Z0-9&_-]{1,24}$/;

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

function formatIstTime(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  let hh = parts.find((p) => p.type === 'hour')?.value || '09';
  if (hh === '24') hh = '00';
  const mm = parts.find((p) => p.type === 'minute')?.value || '15';
  return `${hh}:${mm}`;
}

function formatIstDate(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '12';
  const day = parts.find((p) => p.type === 'day')?.value || '17';
  return `${y}-${m}-${day}`;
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
  const timer = setTimeout(() => controller.abort(), 1600);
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

    const apiRes = await fetch(
      'https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20100',
      {
        headers: {
          ...BROWSER_HEADERS,
          Referer: 'https://www.nseindia.com/market-data/live-equity-market',
          Cookie: cookieHeader,
        },
        signal: controller.signal,
      }
    );
    if (!apiRes.ok) {
      nsePortalBlockedUntilMs = Date.now() + 120_000;
      return map;
    }

    const json = (await apiRes.json()) as {
      data?: Array<Record<string, unknown>>;
    };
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
      });
    }
  } catch {
    nsePortalBlockedUntilMs = Date.now() + 120_000;
  } finally {
    clearTimeout(timer);
  }
  return map;
}

interface TvScanRow {
  s?: string;
  d?: Array<string | number | null>;
}

const TV_COLUMNS = [
  'name',
  'description',
  'close',
  'change',
  'change_abs',
  'open',
  'high',
  'low',
  'volume',
  'sector',
  'industry',
  'ATR',
  'VWAP',
  'relative_volume_10d_calc',
  'Value.Traded',
  'market_cap_basic',
  'Recommend.All',
  'price_52_week_high',
  'price_52_week_low',
];

function parseTvQuote(row: TvScanRow): LiveStockQuote | null {
  const d = row.d;
  if (!Array.isArray(d) || d.length < 10) return null;

  const symbol = String(d[0] || '').toUpperCase().trim();
  if (!symbol || !SYMBOL_REGEX.test(symbol)) return null;

  const name = String(d[1] || symbol).trim();
  const ltp = Number(d[2]);
  const pctChange = Number(d[3]);
  const pointsChangeRaw = Number(d[4]);
  const openRaw = Number(d[5]);
  const highRaw = Number(d[6]);
  const lowRaw = Number(d[7]);
  const volumeRaw = Number(d[8]);

  if (!Number.isFinite(ltp) || ltp <= 0 || !Number.isFinite(pctChange)) {
    return null;
  }

  const pointsChange = Number.isFinite(pointsChangeRaw)
    ? roundTick(pointsChangeRaw)
    : roundTick(ltp - ltp / (1 + pctChange / 100));
  const prevClose =
    Math.abs(1 + pctChange / 100) > 0.001
      ? roundTick(ltp - pointsChange)
      : roundTick(ltp);
  const open = Number.isFinite(openRaw) && openRaw > 0 ? roundTick(openRaw) : prevClose;
  const dayHigh =
    Number.isFinite(highRaw) && highRaw > 0 ? roundTick(highRaw) : Math.max(open, ltp);
  const dayLow =
    Number.isFinite(lowRaw) && lowRaw > 0 ? roundTick(lowRaw) : Math.min(open, ltp);
  const volume = Number.isFinite(volumeRaw) && volumeRaw > 0 ? Math.round(volumeRaw) : 10000;

  const sector = String(d[9] || 'Indian Equities').trim() || 'Indian Equities';
  const industry = d[10] ? String(d[10]).trim() : undefined;
  const atr = Number.isFinite(Number(d[11])) && Number(d[11]) > 0 ? Number(d[11]) : undefined;
  const vwap = Number.isFinite(Number(d[12])) && Number(d[12]) > 0 ? Number(d[12]) : undefined;
  const relativeVolume =
    Number.isFinite(Number(d[13])) && Number(d[13]) > 0 ? Number(d[13]) : undefined;
  const valueTraded =
    Number.isFinite(Number(d[14])) && Number(d[14]) > 0 ? Number(d[14]) : undefined;
  const marketCap =
    Number.isFinite(Number(d[15])) && Number(d[15]) > 0 ? Number(d[15]) : undefined;
  const techRating =
    d[16] !== null && Number.isFinite(Number(d[16])) ? Number(d[16]) : undefined;
  const high52W =
    Number.isFinite(Number(d[17])) && Number(d[17]) > 0 ? Number(d[17]) : undefined;
  const low52W =
    Number.isFinite(Number(d[18])) && Number(d[18]) > 0 ? Number(d[18]) : undefined;

  return {
    symbol,
    name,
    sector,
    industry,
    ltp: roundTick(ltp),
    prevClose,
    open,
    dayHigh,
    dayLow,
    volume,
    pctChange: Number(pctChange.toFixed(2)),
    pointsChange,
    atr,
    vwap,
    relativeVolume,
    valueTraded,
    marketCap,
    techRating,
    high52W,
    low52W,
    candles: [],
    hasRealIntradayCandles: false,
  };
}

/**
 * Dynamically reads live NSE India all-stocks & sectors from TradingView's
 * India Market Movers scanner (`stocks-india/market-movers-all-stocks`),
 * requiring zero hardcoded stock symbols.
 */
async function fetchTradingViewIndiaStocks(limit = 100): Promise<LiveStockQuote[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(TRADINGVIEW_SCAN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_HEADERS['User-Agent'],
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/',
      },
      body: JSON.stringify({
        filter: [
          { left: 'exchange', operation: 'equal', right: 'NSE' },
          { left: 'type', operation: 'equal', right: 'stock' },
          { left: 'is_primary', operation: 'equal', right: true },
          { left: 'close', operation: 'greater', right: 15 },
          { left: 'volume', operation: 'greater', right: 50000 },
        ],
        options: { lang: 'en' },
        markets: ['india'],
        symbols: { query: { types: [] }, tickers: [] },
        columns: TV_COLUMNS,
        sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
        range: [0, limit],
      }),
      signal: controller.signal,
    });

    if (!res.ok) return [];
    const json = (await res.json()) as { data?: TvScanRow[] };
    const results: LiveStockQuote[] = [];
    const seen = new Set<string>();

    for (const row of json.data || []) {
      const parsed = parseTvQuote(row);
      if (!parsed || seen.has(parsed.symbol)) continue;
      seen.add(parsed.symbol);
      results.push(parsed);
    }

    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSingleTvQuote(symbol: string): Promise<LiveStockQuote | null> {
  if (!SYMBOL_REGEX.test(symbol)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(TRADINGVIEW_SCAN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_HEADERS['User-Agent'],
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/',
      },
      body: JSON.stringify({
        symbols: { tickers: [`NSE:${symbol}`] },
        columns: TV_COLUMNS,
      }),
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

async function fetchSymbol5mCandles(symbol: string): Promise<CandleCacheEntry | null> {
  if (!SYMBOL_REGEX.test(symbol)) return null;
  const existing = candleCache.get(symbol);
  if (existing?.inFlight) {
    await existing.inFlight;
    return candleCache.get(symbol) || null;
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

      const candles: Candle[] = [];
      for (let i = 0; i < timestamps.length; i++) {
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
      const regTime = result.meta.regularMarketTime || timestamps[timestamps.length - 1];
      const sessionDate = formatIstDate(regTime);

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
function scheduleBackgroundCandleSync(symbols: string[], isMarketLive: boolean) {
  if (backgroundCandleQueueRunning || symbols.length === 0) return;

  const candleTtlMs = isMarketLive ? 45_000 : 300_000;
  const staleSymbols = symbols.filter((sym) => {
    const entry = candleCache.get(sym);
    if (!entry || entry.candles.length === 0) return true;
    return Date.now() - entry.fetchedAtMs > candleTtlMs;
  });

  if (staleSymbols.length === 0) return;

  backgroundCandleQueueRunning = true;
  void (async () => {
    try {
      const batchSize = 15;
      for (let i = 0; i < staleSymbols.length; i += batchSize) {
        const chunk = staleSymbols.slice(i, i + batchSize);
        await Promise.all(chunk.map((sym) => fetchSymbol5mCandles(sym)));
      }
    } finally {
      backgroundCandleQueueRunning = false;
    }
  })();
}

function enrichQuoteWithCachedCandles(quote: LiveStockQuote): LiveStockQuote {
  const cached = candleCache.get(quote.symbol);
  if (cached && cached.candles.length >= 4) {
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
    candles: buildLiveBridgeCandles(quote),
    hasRealIntradayCandles: false,
  };
}

async function fetchLiveMarketSnapshot(): Promise<MarketFeedResponse> {
  const schedule = getIstMarketSchedule();

  const [tvStocks, nseDirectMap] = await Promise.all([
    fetchTradingViewIndiaStocks(96),
    tryFetchDirectNsePortal(),
  ]);

  // Merge any direct NSE India portal data cleanly over matching symbols
  const merged = tvStocks.map((q) => {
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
    };
  });

  // Fallback gracefully to cached live payload if a transient upstream blip returns 0
  const baseQuotes =
    merged.length > 0 ? merged : feedCache.payload?.stocks || [];

  // Trigger non-blocking background 5m candle hydration for discovered symbols
  scheduleBackgroundCandleSync(
    baseQuotes.map((q) => q.symbol),
    schedule.isMarketLive
  );

  const enrichedStocks = baseQuotes.map(enrichQuoteWithCachedCandles);
  const sectorSet = new Set(enrichedStocks.map((s) => s.sector));
  const sessionDate =
    enrichedStocks.find((s) => s.sessionDate)?.sessionDate || schedule.istDate;

  const hasDirectNse = nseDirectMap.size > 0;
  const sourcePortal = hasDirectNse
    ? 'https://www.nseindia.in'
    : 'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/';

  return {
    marketState: schedule.status,
    statusLabel: schedule.statusLabel,
    windowLabel: schedule.windowLabel,
    istDate: schedule.istDate,
    istTime: schedule.istTime,
    sessionDate,
    sourcePortal,
    feedMode:
      enrichedStocks.length > 0
        ? schedule.isMarketLive
          ? 'NSE_LIVE'
          : 'NSE_LAST_SESSION'
        : 'LOCAL_SIM',
    fetchedAt: new Date().toISOString(),
    stockCount: enrichedStocks.length,
    sectorCount: sectorSet.size,
    stocks: enrichedStocks,
  };
}

async function getMarketFeed(forceRefresh = false): Promise<MarketFeedResponse> {
  const schedule = getIstMarketSchedule();
  // Support 1-second auto-refresh when live or explicitly refreshed
  const ttlMs = schedule.isMarketLive ? 900 : 4000;
  const ageMs = Date.now() - feedCache.fetchedAtMs;

  if (feedCache.payload && !forceRefresh && ageMs < ttlMs) {
    return {
      ...feedCache.payload,
      marketState: schedule.status,
      statusLabel: schedule.statusLabel,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      // Re-attach latest background-hydrated 5m candles even on cached hits
      stocks: feedCache.payload.stocks.map(enrichQuoteWithCachedCandles),
    };
  }

  // Coalesce rapid concurrent refreshes to avoid upstream stampede while supporting 1s ticks
  if (forceRefresh && feedCache.payload && ageMs < 850) {
    return {
      ...feedCache.payload,
      marketState: schedule.status,
      statusLabel: schedule.statusLabel,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      stocks: feedCache.payload.stocks.map(enrichQuoteWithCachedCandles),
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
      }
      return payload;
    })
    .finally(() => {
      feedCache.inFlight = null;
    });

  return feedCache.inFlight;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req: Request, res: Response) => {
    const schedule = getIstMarketSchedule();
    res.json({ ok: true, ...schedule });
  });

  app.get('/api/nse/market', async (req: Request, res: Response) => {
    try {
      const force = req.query.refresh === '1';
      const data = await getMarketFeed(force);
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
      const existing = candleCache.get(rawSym);
      const candleStale =
        !existing ||
        existing.candles.length === 0 ||
        Date.now() - existing.fetchedAtMs > (schedule.isMarketLive ? 15_000 : 180_000);

      const [quote] = await Promise.all([
        fetchSingleTvQuote(rawSym),
        candleStale ? fetchSymbol5mCandles(rawSym) : Promise.resolve(existing),
      ]);

      const fallbackFromFeed = feedCache.payload?.stocks.find((s) => s.symbol === rawSym);
      const base = quote || fallbackFromFeed;
      if (!base) {
        res.status(404).json({ error: 'Stock not found in live feed' });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        marketState: schedule.status,
        istTime: schedule.istTime,
        stock: enrichQuoteWithCachedCandles(base),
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
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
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
    console.log(`OrderBlock live market server running on http://localhost:${port}`);
    void getMarketFeed(false).catch(() => undefined);
  });
}

void startServer();
