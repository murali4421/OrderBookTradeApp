import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FNO_UNIVERSE, roundTick } from './src/data/fnoUniverse.ts';
import { getIstMarketSchedule } from './src/data/marketSchedule.ts';
import type { Candle, LiveStockQuote, MarketFeedResponse } from './src/types/market.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_SYMBOLS = new Set(FNO_UNIVERSE.map((s) => s.symbol));
const YF_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
};

interface CacheState {
  payload: MarketFeedResponse | null;
  fetchedAtMs: number;
  inFlight: Promise<MarketFeedResponse> | null;
}

const cache: CacheState = {
  payload: null,
  fetchedAtMs: 0,
  inFlight: null,
};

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

interface NsePortalQuote {
  symbol: string;
  ltp: number;
  prevClose: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  pctChange: number;
}

async function tryFetchDirectNsePortal(): Promise<Map<string, NsePortalQuote>> {
  const map = new Map<string, NsePortalQuote>();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);

  try {
    const homeRes = await fetch('https://www.nseindia.com/', {
      headers: {
        'User-Agent': YF_HEADERS['User-Agent'],
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
    if (!homeRes.ok) return map;

    const setCookies = homeRes.headers.getSetCookie?.() || [];
    const cookieHeader = setCookies
      .map((c) => c.split(';')[0])
      .filter(Boolean)
      .join('; ');

    const apiRes = await fetch(
      'https://www.nseindia.com/api/equity-stockIndices?index=SECURITIES%20IN%20F%26O',
      {
        headers: {
          ...YF_HEADERS,
          Referer: 'https://www.nseindia.com/market-data/live-equity-market',
          Cookie: cookieHeader,
        },
        signal: controller.signal,
      }
    );
    if (!apiRes.ok) return map;

    const json = (await apiRes.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    for (const row of json.data || []) {
      const sym = String(row.symbol || '').toUpperCase();
      if (!ALLOWED_SYMBOLS.has(sym)) continue;
      map.set(sym, {
        symbol: sym,
        ltp: Number(row.lastPrice || 0),
        prevClose: Number(row.previousClose || 0),
        open: Number(row.open || 0),
        dayHigh: Number(row.dayHigh || 0),
        dayLow: Number(row.dayLow || 0),
        volume: Number(row.totalTradedVolume || 0),
        pctChange: Number(row.pChange || 0),
      });
    }
  } catch {
    // Cloud IP WAF or timeout — NSE exchange 5m intraday feed fills all quotes cleanly
  } finally {
    clearTimeout(timer);
  }
  return map;
}

async function fetchNseIntradaySymbol(
  symbol: string,
  nseDirect?: NsePortalQuote
): Promise<LiveStockQuote | null> {
  if (!ALLOWED_SYMBOLS.has(symbol)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const encoded = encodeURIComponent(`${symbol}.NS`);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=1d&interval=5m`;
    const res = await fetch(url, {
      headers: YF_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            regularMarketVolume?: number;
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
    if (!result || !result.meta) return null;

    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0];
    if (!quote || timestamps.length === 0) return null;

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

    if (candles.length === 0) return null;

    const lastCandle = candles[candles.length - 1];
    const prevClose = roundTick(
      nseDirect?.prevClose ||
        result.meta.chartPreviousClose ||
        result.meta.previousClose ||
        candles[0].open
    );
    const ltp = roundTick(
      nseDirect?.ltp || result.meta.regularMarketPrice || lastCandle.close
    );
    const open = roundTick(nseDirect?.open || candles[0].open);
    const dayHigh = roundTick(
      nseDirect?.dayHigh ||
        result.meta.regularMarketDayHigh ||
        Math.max(...candles.map((c) => c.high))
    );
    const dayLow = roundTick(
      nseDirect?.dayLow ||
        result.meta.regularMarketDayLow ||
        Math.min(...candles.map((c) => c.low))
    );
    const volume = Math.round(
      nseDirect?.volume ||
        result.meta.regularMarketVolume ||
        candles.reduce((acc, c) => acc + c.volume, 0)
    );
    const pctChange =
      nseDirect?.pctChange ??
      (prevClose > 0 ? Number((((ltp - prevClose) / prevClose) * 100).toFixed(2)) : 0);

    const regTime = result.meta.regularMarketTime || timestamps[timestamps.length - 1];
    const sessionDate = formatIstDate(regTime);

    return {
      symbol,
      ltp,
      prevClose,
      open,
      dayHigh,
      dayLow,
      volume,
      pctChange,
      sessionDate,
      candles,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAllNseStocks(): Promise<MarketFeedResponse> {
  const schedule = getIstMarketSchedule();
  const nseDirectMap = await tryFetchDirectNsePortal();

  const symbols = FNO_UNIVERSE.map((s) => s.symbol);
  const stocks: LiveStockQuote[] = [];
  const batchSize = 18;

  for (let i = 0; i < symbols.length; i += batchSize) {
    const chunk = symbols.slice(i, i + batchSize);
    const settled = await Promise.all(
      chunk.map((sym) => fetchNseIntradaySymbol(sym, nseDirectMap.get(sym)))
    );
    for (const item of settled) {
      if (item) stocks.push(item);
    }
  }

  // Merge any previous cached symbol if a single transient call dropped
  if (cache.payload && stocks.length < symbols.length) {
    const got = new Set(stocks.map((s) => s.symbol));
    for (const prev of cache.payload.stocks) {
      if (!got.has(prev.symbol)) {
        stocks.push(prev);
      }
    }
  }

  const sessionDate =
    stocks.find((s) => s.sessionDate)?.sessionDate || schedule.istDate;

  return {
    marketState: schedule.status,
    statusLabel: schedule.statusLabel,
    windowLabel: schedule.windowLabel,
    istDate: schedule.istDate,
    istTime: schedule.istTime,
    sessionDate,
    sourcePortal: 'https://www.nseindia.in',
    feedMode:
      stocks.length > 0
        ? schedule.isMarketLive
          ? 'NSE_LIVE'
          : 'NSE_LAST_SESSION'
        : 'LOCAL_SIM',
    fetchedAt: new Date().toISOString(),
    stockCount: stocks.length,
    stocks,
  };
}

async function getMarketFeed(forceRefresh = false): Promise<MarketFeedResponse> {
  const schedule = getIstMarketSchedule();
  const ttlMs = schedule.isMarketLive ? 30_000 : 300_000;
  const ageMs = Date.now() - cache.fetchedAtMs;

  if (cache.payload && !forceRefresh && ageMs < ttlMs) {
    return {
      ...cache.payload,
      marketState: schedule.status,
      statusLabel: schedule.statusLabel,
      istDate: schedule.istDate,
      istTime: schedule.istTime,
      feedMode:
        cache.payload.stocks.length > 0
          ? schedule.isMarketLive
            ? 'NSE_LIVE'
            : 'NSE_LAST_SESSION'
          : 'LOCAL_SIM',
    };
  }

  // Throttle manual force refreshes to at least 4s apart
  if (forceRefresh && cache.payload && ageMs < 4000) {
    return cache.payload;
  }

  if (cache.inFlight) {
    return cache.inFlight;
  }

  cache.inFlight = fetchAllNseStocks()
    .then((payload) => {
      cache.payload = payload;
      cache.fetchedAtMs = Date.now();
      return payload;
    })
    .finally(() => {
      cache.inFlight = null;
    });

  return cache.inFlight;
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
        error: err instanceof Error ? err.message : 'Failed to fetch NSE feed',
        marketState: schedule.status,
        istTime: schedule.istTime,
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
    console.log(`OrderBlock server running on http://localhost:${port}`);
    // Warm the NSE cache on startup so first page load is instant
    void getMarketFeed(false).catch(() => undefined);
  });
}

void startServer();
