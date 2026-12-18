import { buildLiveBridgeCandles } from './fnoUniverse.ts';
import { getIstMarketSchedule } from './marketSchedule.ts';
import { selectSessionQuotes } from './sessionFeedPolicy.ts';
import { YahooRealtimeStream } from './yahooRealtimeSocket.ts';
import {
  SYMBOL_REGEX,
  TRADINGVIEW_SCAN_URL,
  type TvScanRow,
  buildTvAllIndiaScanPayload,
  buildTvSearchPayloads,
  buildTvSingleSymbolPayload,
  mergeExchangeQuotes,
  parseTvQuote,
} from './tvScanner.ts';
import type {
  LiveStockQuote,
  LiveTickUpdate,
  MarketFeedResponse,
} from '../types/market.ts';

const OFFLINE_FEED_STORAGE_KEY = 'bullseye_last_market_feed_v1';
const BACKEND_COOLDOWN_MS = 60_000;
const DIRECT_POLL_MIN_INTERVAL_MS = 6000;

let backendUnavailableUntilMs = 0;
let lastDirectFetchMs = 0;
let lastDirectFeed: MarketFeedResponse | null = null;

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

export function isBackendAvailable(): boolean {
  return Date.now() >= backendUnavailableUntilMs;
}

export function loadOfflineMarketCache(): MarketFeedResponse | null {
  try {
    const raw = localStorage.getItem(OFFLINE_FEED_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarketFeedResponse;
    if (!parsed || !Array.isArray(parsed.stocks) || parsed.stocks.length === 0) {
      return null;
    }
    const schedule = getIstMarketSchedule();
    const compactStocks = parsed.stocks.map((q) => ({
      ...q,
      candles: Array.isArray(q.candles) ? q.candles : [],
    }));
    return {
      ...parsed,
      marketState: schedule.status,
      statusLabel: schedule.isMarketLive
        ? 'OFFLINE CACHE · LAST SESSION DATA'
        : 'MARKET CLOSED · OFFLINE CLOSING DATA',
      windowLabel: schedule.windowLabel,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      sourcePortal: 'offline-cache',
      feedMode: 'NSE_LAST_SESSION',
      stockCount: compactStocks.length,
      stocks: compactStocks,
    };
  } catch {
    return null;
  }
}

export function saveOfflineMarketCache(feed: MarketFeedResponse): void {
  if (!feed || !Array.isArray(feed.stocks) || feed.stocks.length === 0) return;

  const persistCount = (limit: number) => {
    const compactStocks = feed.stocks.slice(0, limit).map((s) => ({
      ...s,
      candles: [],
    }));
    const payload: MarketFeedResponse = {
      ...feed,
      stocks: compactStocks,
      stockCount: compactStocks.length,
    };
    localStorage.setItem(OFFLINE_FEED_STORAGE_KEY, JSON.stringify(payload));
  };

  try {
    persistCount(3500);
  } catch {
    try {
      persistCount(1500);
    } catch {
      // Ignore storage quota errors
    }
  }
}

async function fetchTvMarketDirect(): Promise<MarketFeedResponse | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14_000);
  try {
    // Use text/plain to send a CORS-simple POST (TradingView allows Origin without Content-Type preflight)
    const headers = {
      'Content-Type': 'text/plain;charset=UTF-8',
      Accept: 'application/json',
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

    const quotes = mergeExchangeQuotes(parsedQuotes);
    if (quotes.length === 0) return null;

    const schedule = getIstMarketSchedule();
    const sessionResult = selectSessionQuotes(quotes, schedule);
    const sectorSet = new Set(sessionResult.stocks.map((s) => s.sector));

    const payload: MarketFeedResponse = {
      marketState: sessionResult.marketState,
      statusLabel: sessionResult.statusLabel,
      windowLabel: schedule.windowLabel,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      sessionDate: sessionResult.sessionDate,
      sourcePortal:
        'https://www.tradingview.com/markets/stocks-india/market-movers-all-stocks/',
      feedMode: sessionResult.feedMode,
      fetchedAt: new Date().toISOString(),
      stockCount: sessionResult.stocks.length,
      sectorCount: sectorSet.size,
      stocks: sessionResult.stocks,
    };

    lastDirectFeed = payload;
    lastDirectFetchMs = Date.now();
    return payload;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchTvSingleQuoteDirect(
  symbol: string
): Promise<LiveStockQuote | null> {
  const clean = symbol.toUpperCase().trim();
  if (!SYMBOL_REGEX.test(clean)) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(TRADINGVIEW_SCAN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=UTF-8',
        Accept: 'application/json',
      },
      body: JSON.stringify(buildTvSingleSymbolPayload(clean)),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: TvScanRow[] };
    const row = json.data?.[0];
    const parsed = row ? parseTvQuote(row) : null;
    if (!parsed) return null;
    return {
      ...parsed,
      candles: buildLiveBridgeCandles(parsed),
      hasRealIntradayCandles: false,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface LiveSearchResult {
  query: string;
  found: boolean;
  stocks: LiveStockQuote[];
  source: 'backend' | 'direct' | 'none';
}

export async function searchMarketSymbolResilient(
  query: string
): Promise<LiveSearchResult> {
  const clean = query.trim();
  if (!clean) {
    return { query: '', found: false, stocks: [], source: 'none' };
  }

  // 1. Try backend /api/nse/search when available
  if (Date.now() >= backendUnavailableUntilMs) {
    try {
      const res = await fetch(`/api/nse/search?q=${encodeURIComponent(clean)}`, {
        cache: 'no-store',
      });
      if (res.ok && isJsonResponse(res)) {
        const data = (await res.json()) as {
          query?: string;
          found?: boolean;
          stocks?: LiveStockQuote[];
        };
        const stocks = Array.isArray(data?.stocks) ? data.stocks : [];
        return {
          query: clean,
          found: Boolean(data?.found && stocks.length > 0),
          stocks,
          source: stocks.length > 0 ? 'backend' : 'none',
        };
      }
      if (res.status === 404 || !isJsonResponse(res)) {
        backendUnavailableUntilMs = Date.now() + BACKEND_COOLDOWN_MS;
      }
    } catch {
      // Fall through to direct browser search
    }
  }

  // 2. Direct browser TradingView India search (CORS-simple text/plain POST)
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const headers = {
      'Content-Type': 'text/plain;charset=UTF-8',
      Accept: 'application/json',
    };
    const payloads = buildTvSearchPayloads(clean);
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

    const deduped = mergeExchangeQuotes(parsedQuotes).map((q) => ({
      ...q,
      candles: buildLiveBridgeCandles(q),
      hasRealIntradayCandles: false,
    }));

    return {
      query: clean,
      found: deduped.length > 0,
      stocks: deduped,
      source: deduped.length > 0 ? 'direct' : 'none',
    };
  } catch {
    return { query: clean, found: false, stocks: [], source: 'none' };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchMarketFeedResilient(options: {
  force?: boolean;
  manual?: boolean;
}): Promise<MarketFeedResponse | null> {
  const schedule = getIstMarketSchedule();
  const isAwaitingOpen =
    schedule.isMarketLive && schedule.minutesSinceMidnight < 9 * 60 + 25;

  // 1. Try backend API if available
  if (Date.now() >= backendUnavailableUntilMs) {
    try {
      const url = options.force
        ? '/api/nse/market?refresh=1'
        : '/api/nse/market';
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok && isJsonResponse(res)) {
        const data = (await res.json()) as MarketFeedResponse;
        if (data && Array.isArray(data.stocks)) {
          if (data.stocks.length > 0) {
            saveOfflineMarketCache(data);
            return data;
          }
          if (isAwaitingOpen) {
            return data;
          }
        }
      } else if (res.status === 404 || !isJsonResponse(res)) {
        backendUnavailableUntilMs = Date.now() + BACKEND_COOLDOWN_MS;
      }
    } catch {
      // Backend unreachable or network error — fall back to direct/offline
    }
  }

  // 2. Direct browser TradingView paginated all-India fallback
  if (
    !options.manual &&
    lastDirectFeed &&
    Date.now() - lastDirectFetchMs < DIRECT_POLL_MIN_INTERVAL_MS
  ) {
    const nowSchedule = getIstMarketSchedule();
    return {
      ...lastDirectFeed,
      istDate: nowSchedule.istDate,
      istTime: nowSchedule.istTime,
    };
  }

  const directFeed = await fetchTvMarketDirect();
  if (directFeed) {
    if (directFeed.stocks.length > 0) {
      saveOfflineMarketCache(directFeed);
      return directFeed;
    }
    if (isAwaitingOpen) {
      return directFeed;
    }
  }

  // 3. Offline / cached last-session fallback
  return loadOfflineMarketCache();
}

export async function fetchSingleStockResilient(
  symbol: string
): Promise<LiveStockQuote | null> {
  if (Date.now() >= backendUnavailableUntilMs) {
    try {
      const res = await fetch(`/api/nse/stock/${encodeURIComponent(symbol)}`, {
        cache: 'no-store',
      });
      if (res.ok && isJsonResponse(res)) {
        const data = (await res.json()) as { stock?: LiveStockQuote };
        if (data?.stock) return data.stock;
      } else if (res.status === 404 || !isJsonResponse(res)) {
        backendUnavailableUntilMs = Date.now() + BACKEND_COOLDOWN_MS;
      }
    } catch {
      // Fall through to direct TradingView single quote fetch
    }
  }

  return fetchTvSingleQuoteDirect(symbol);
}

export interface LiveTickSubscription {
  updateSymbols: (symbols: string[]) => void;
  close: () => void;
}

/**
 * Connects to the real-time millisecond tick stream:
 * uses backend SSE `/api/nse/stream` when available, or opens Yahoo Finance's
 * browser-origin-safe WebSocket (`wss://streamer.finance.yahoo.com/`) directly
 * on static production hosts such as Azure Static Web Apps.
 */
export function subscribeLiveTickStream(
  initialSymbols: string[],
  onTicks: (ticks: LiveTickUpdate[]) => void
): LiveTickSubscription {
  let closed = false;
  let eventSource: EventSource | null = null;
  let openTimer: ReturnType<typeof setTimeout> | null = null;
  let deltaPollTimer: ReturnType<typeof setInterval> | null = null;
  let deltaPollInFlight = false;
  let wsStream: YahooRealtimeStream | null = null;
  let currentSymbols = initialSymbols.slice(0, 2000);

  const pollTopScannerTicks = async () => {
    if (closed || deltaPollInFlight) return;
    deltaPollInFlight = true;
    try {
      const res = await fetch(TRADINGVIEW_SCAN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          filter: [
            { left: 'exchange', operation: 'in_range', right: ['NSE', 'BSE'] },
            { left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] },
          ],
          options: { lang: 'en' },
          markets: ['india'],
          symbols: { query: { types: [] }, tickers: [] },
          columns: ['name', 'close', 'change', 'change_abs', 'volume', 'high', 'low'],
          sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
          range: [0, 350],
        }),
      });
      if (!res.ok || closed) return;
      const json = (await res.json()) as { data?: TvScanRow[] };
      const nowMs = Date.now();
      const ticks: LiveTickUpdate[] = [];
      for (const row of json.data || []) {
        const d = row.d;
        if (!Array.isArray(d) || d.length < 4) continue;
        const sym = String(d[0] || '').toUpperCase().trim();
        const ltp = Number(d[1]);
        if (!sym || !Number.isFinite(ltp) || ltp <= 0) continue;
        const chp = Number(d[2]);
        const ch = Number(d[3]);
        const vol = Number(d[4]);
        const hi = Number(d[5]);
        const lo = Number(d[6]);
        ticks.push({
          symbol: sym,
          ltp,
          pctChange: Number.isFinite(chp) ? Number(chp.toFixed(2)) : undefined,
          pointsChange: Number.isFinite(ch) ? ch : undefined,
          volume: Number.isFinite(vol) && vol > 0 ? Math.round(vol) : undefined,
          dayHigh: Number.isFinite(hi) && hi > 0 ? hi : undefined,
          dayLow: Number.isFinite(lo) && lo > 0 ? lo : undefined,
          timestampMs: nowMs,
        });
      }
      if (ticks.length > 0 && !closed) {
        onTicks(ticks);
      }
    } catch {
      // ignore transient fast-poll error
    } finally {
      deltaPollInFlight = false;
    }
  };

  const startDirectWs = () => {
    if (closed || wsStream) return;
    wsStream = new YahooRealtimeStream((ticks) => {
      if (!closed) onTicks(ticks);
    });
    wsStream.start(currentSymbols);

    // Supplement Yahoo WebSocket with a 3s top-movers CORS scan for symbols Yahoo doesn't stream
    if (!deltaPollTimer) {
      deltaPollTimer = setInterval(() => {
        void pollTopScannerTicks();
      }, 3000);
    }
  };

  if (Date.now() >= backendUnavailableUntilMs && typeof EventSource !== 'undefined') {
    try {
      let sseOpened = false;
      eventSource = new EventSource('/api/nse/stream');
      openTimer = setTimeout(() => {
        if (!sseOpened && !closed) {
          backendUnavailableUntilMs = Date.now() + BACKEND_COOLDOWN_MS;
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          startDirectWs();
        }
      }, 2500);

      eventSource.onopen = () => {
        sseOpened = true;
        if (openTimer) {
          clearTimeout(openTimer);
          openTimer = null;
        }
      };

      eventSource.addEventListener('ticks', (ev) => {
        sseOpened = true;
        if (openTimer) {
          clearTimeout(openTimer);
          openTimer = null;
        }
        if (closed) return;
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as LiveTickUpdate[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            onTicks(parsed);
          }
        } catch {
          // ignore malformed SSE chunk
        }
      });

      eventSource.onerror = () => {
        if (openTimer) {
          clearTimeout(openTimer);
          openTimer = null;
        }
        if (!sseOpened) {
          backendUnavailableUntilMs = Date.now() + BACKEND_COOLDOWN_MS;
        }
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        startDirectWs();
      };
    } catch {
      startDirectWs();
    }
  } else {
    startDirectWs();
  }

  return {
    updateSymbols: (symbols: string[]) => {
      currentSymbols = symbols.slice(0, 2000);
      if (wsStream) {
        wsStream.setSymbols(currentSymbols);
      }
    },
    close: () => {
      closed = true;
      if (openTimer) {
        clearTimeout(openTimer);
        openTimer = null;
      }
      if (deltaPollTimer) {
        clearInterval(deltaPollTimer);
        deltaPollTimer = null;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (wsStream) {
        wsStream.stop();
        wsStream = null;
      }
    },
  };
}
