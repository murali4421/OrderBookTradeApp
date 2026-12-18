import { buildLiveBridgeCandles } from './fnoUniverse.ts';
import { getIstMarketSchedule } from './marketSchedule.ts';
import { selectSessionQuotes } from './sessionFeedPolicy.ts';
import { TvRealtimeStream } from './tvRealtimeSocket.ts';
import {
  SYMBOL_REGEX,
  TRADINGVIEW_SCAN_URL,
  type TvScanRow,
  buildTvBearishScanPayload,
  buildTvBullishScanPayload,
  buildTvSingleSymbolPayload,
  parseTvQuote,
} from './tvScanner.ts';
import type {
  LiveStockQuote,
  LiveTickUpdate,
  MarketFeedResponse,
} from '../types/market.ts';

const OFFLINE_FEED_STORAGE_KEY = 'bullseye_last_market_feed_v1';
const BACKEND_COOLDOWN_MS = 60_000;
const DIRECT_POLL_MIN_INTERVAL_MS = 4000;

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
    const enrichedStocks = parsed.stocks.map((q) => ({
      ...q,
      candles:
        Array.isArray(q.candles) && q.candles.length >= 4
          ? q.candles
          : buildLiveBridgeCandles(q),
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
      stockCount: enrichedStocks.length,
      stocks: enrichedStocks,
    };
  } catch {
    return null;
  }
}

export function saveOfflineMarketCache(feed: MarketFeedResponse): void {
  if (!feed || !Array.isArray(feed.stocks) || feed.stocks.length === 0) return;
  try {
    // Strip candles in offline storage so up to 2,000 stocks fit cleanly within localStorage quota (~400KB)
    const compactStocks = feed.stocks.slice(0, 2000).map((s) => ({
      ...s,
      candles: [],
    }));
    const payload: MarketFeedResponse = {
      ...feed,
      stocks: compactStocks,
      stockCount: compactStocks.length,
    };
    localStorage.setItem(OFFLINE_FEED_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchTvMarketDirect(
  limitPerSide = 1000
): Promise<MarketFeedResponse | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    // Use text/plain to send a CORS-simple POST (TradingView allows Origin without Content-Type preflight)
    const headers = {
      'Content-Type': 'text/plain;charset=UTF-8',
      Accept: 'application/json',
    };

    const [bullRes, bearRes] = await Promise.all([
      fetch(TRADINGVIEW_SCAN_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildTvBullishScanPayload(limitPerSide)),
        signal: controller.signal,
      }),
      fetch(TRADINGVIEW_SCAN_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildTvBearishScanPayload(limitPerSide)),
        signal: controller.signal,
      }),
    ]);

    const quotes: LiveStockQuote[] = [];
    const seen = new Set<string>();
    for (const res of [bullRes, bearRes]) {
      if (!res.ok) continue;
      const json = (await res.json()) as { data?: TvScanRow[] };
      for (const row of json.data || []) {
        const parsed = parseTvQuote(row);
        if (!parsed || seen.has(parsed.symbol)) continue;
        seen.add(parsed.symbol);
        quotes.push(parsed);
      }
    }

    if (quotes.length === 0) return null;

    const schedule = getIstMarketSchedule();
    const sessionResult = selectSessionQuotes(quotes, schedule);
    const enrichedStocks = sessionResult.stocks.map((q) => ({
      ...q,
      candles: buildLiveBridgeCandles(q),
      hasRealIntradayCandles: false,
    }));
    const sectorSet = new Set(enrichedStocks.map((s) => s.sector));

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
      stockCount: enrichedStocks.length,
      sectorCount: sectorSet.size,
      stocks: enrichedStocks,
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

  // 2. Direct browser TradingView Top 1000 Bullish + Top 1000 Bearish fallback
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

  const directFeed = await fetchTvMarketDirect(1000);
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
 * uses backend SSE `/api/nse/stream` when available, or opens TradingView's
 * public WebSocket directly in the browser on static production hosts.
 */
export function subscribeLiveTickStream(
  initialSymbols: string[],
  onTicks: (ticks: LiveTickUpdate[]) => void
): LiveTickSubscription {
  let closed = false;
  let eventSource: EventSource | null = null;
  let wsStream: TvRealtimeStream | null = null;
  let currentSymbols = initialSymbols;

  const startDirectWs = () => {
    if (closed || wsStream) return;
    wsStream = new TvRealtimeStream((ticks) => {
      if (!closed) onTicks(ticks);
    });
    wsStream.start(currentSymbols);
  };

  if (Date.now() >= backendUnavailableUntilMs && typeof EventSource !== 'undefined') {
    try {
      eventSource = new EventSource('/api/nse/stream');
      eventSource.addEventListener('ticks', (ev) => {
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
      currentSymbols = symbols;
      if (wsStream) {
        wsStream.setSymbols(symbols);
      }
    },
    close: () => {
      closed = true;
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
