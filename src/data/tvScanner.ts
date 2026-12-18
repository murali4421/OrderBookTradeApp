import { roundTick } from './fnoUniverse.ts';
import type { LiveStockQuote } from '../types/market.ts';

export const TRADINGVIEW_SCAN_URL = 'https://scanner.tradingview.com/india/scan';
export const SYMBOL_REGEX = /^[A-Z0-9&_-]{1,24}$/;

export interface TvScanRow {
  s?: string;
  d?: Array<string | number | null>;
}

export const TV_COLUMNS = [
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
  'time',
  'exchange',
];

export function formatIstTime(unixSeconds: number): string {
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

export function formatIstDate(unixSeconds: number): string {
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

export function parseTvQuote(row: TvScanRow): LiveStockQuote | null {
  const d = row.d;
  if (!Array.isArray(d) || d.length < 10) return null;

  const symbol = String(d[0] || '').toUpperCase().trim();
  if (!symbol || !SYMBOL_REGEX.test(symbol)) return null;

  const exchangeFromTicker =
    row.s && row.s.includes(':') ? row.s.split(':')[0].toUpperCase().trim() : undefined;
  const exchange =
    (d[20] ? String(d[20]).toUpperCase().trim() : '') || exchangeFromTicker || 'NSE';

  const name = String(d[1] || symbol).trim();
  const ltp = Number(d[2]);
  const pctChangeRaw = Number(d[3]);
  const pctChange = Number.isFinite(pctChangeRaw) ? pctChangeRaw : 0;
  const pointsChangeRaw = Number(d[4]);
  const openRaw = Number(d[5]);
  const highRaw = Number(d[6]);
  const lowRaw = Number(d[7]);
  const volumeRaw = Number(d[8]);

  if (!Number.isFinite(ltp) || ltp <= 0) {
    return null;
  }

  const pointsChange = Number.isFinite(pointsChangeRaw)
    ? roundTick(pointsChangeRaw)
    : roundTick(ltp - ltp / (1 + pctChange / 100));
  const prevClose =
    Math.abs(1 + pctChange / 100) > 0.001
      ? roundTick(ltp - pointsChange)
      : roundTick(ltp);
  const open =
    Number.isFinite(openRaw) && openRaw > 0 ? roundTick(openRaw) : prevClose;
  const dayHigh =
    Number.isFinite(highRaw) && highRaw > 0
      ? roundTick(highRaw)
      : Math.max(open, ltp);
  const dayLow =
    Number.isFinite(lowRaw) && lowRaw > 0
      ? roundTick(lowRaw)
      : Math.min(open, ltp);
  const volume =
    Number.isFinite(volumeRaw) && volumeRaw >= 0 ? Math.round(volumeRaw) : 0;

  const sector =
    String(d[9] || 'Indian Equities').trim() || 'Indian Equities';
  const industry = d[10] ? String(d[10]).trim() : undefined;
  const atr =
    Number.isFinite(Number(d[11])) && Number(d[11]) > 0
      ? Number(d[11])
      : undefined;
  const vwap =
    Number.isFinite(Number(d[12])) && Number(d[12]) > 0
      ? Number(d[12])
      : undefined;
  const relativeVolume =
    Number.isFinite(Number(d[13])) && Number(d[13]) > 0
      ? Number(d[13])
      : undefined;
  const valueTraded =
    Number.isFinite(Number(d[14])) && Number(d[14]) > 0
      ? Number(d[14])
      : undefined;
  const marketCap =
    Number.isFinite(Number(d[15])) && Number(d[15]) > 0
      ? Number(d[15])
      : undefined;
  const techRating =
    d[16] !== null && Number.isFinite(Number(d[16]))
      ? Number(d[16])
      : undefined;
  const high52W =
    Number.isFinite(Number(d[17])) && Number(d[17]) > 0
      ? Number(d[17])
      : undefined;
  const low52W =
    Number.isFinite(Number(d[18])) && Number(d[18]) > 0
      ? Number(d[18])
      : undefined;
  const rawTime = Number(d[19]);
  const sessionDate =
    Number.isFinite(rawTime) && rawTime > 0 ? formatIstDate(rawTime) : undefined;

  return {
    symbol,
    name,
    exchange,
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
    sessionDate,
    candles: [],
    hasRealIntradayCandles: false,
  };
}

/**
 * Queries ALL Indian market stocks (NSE + BSE) dynamically in pages of `end - start`.
 */
export function buildTvAllIndiaScanPayload(start: number, end: number) {
  return {
    filter: [
      { left: 'exchange', operation: 'in_range', right: ['NSE', 'BSE'] },
      { left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] },
    ],
    options: { lang: 'en' },
    markets: ['india'],
    symbols: { query: { types: [] }, tickers: [] },
    columns: TV_COLUMNS,
    sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
    range: [start, end],
  };
}

export function buildTvMarketScanPayload(limit = 3000) {
  return buildTvAllIndiaScanPayload(0, limit);
}

export function buildTvBullishScanPayload(limit = 1000) {
  return {
    filter: [
      { left: 'exchange', operation: 'in_range', right: ['NSE', 'BSE'] },
      { left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] },
      { left: 'change', operation: 'greater', right: 0 },
    ],
    options: { lang: 'en' },
    markets: ['india'],
    symbols: { query: { types: [] }, tickers: [] },
    columns: TV_COLUMNS,
    sort: { sortBy: 'change', sortOrder: 'desc' },
    range: [0, limit],
  };
}

export function buildTvBearishScanPayload(limit = 1000) {
  return {
    filter: [
      { left: 'exchange', operation: 'in_range', right: ['NSE', 'BSE'] },
      { left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] },
      { left: 'change', operation: 'less', right: 0 },
    ],
    options: { lang: 'en' },
    markets: ['india'],
    symbols: { query: { types: [] }, tickers: [] },
    columns: TV_COLUMNS,
    sort: { sortBy: 'change', sortOrder: 'asc' },
    range: [0, limit],
  };
}

export function buildTvSingleSymbolPayload(symbol: string, exchange = 'NSE') {
  return {
    symbols: { tickers: [`${exchange}:${symbol}`, `NSE:${symbol}`, `BSE:${symbol}`] },
    columns: TV_COLUMNS,
  };
}

/**
 * Builds TradingView India scanner queries to find any searched symbol or company name
 * across ALL NSE & BSE instruments (stocks, ETFs, funds, DRs, REITs) without volume caps.
 */
export function buildTvSearchPayloads(rawQuery: string) {
  const clean = rawQuery.trim();
  const upperSym = clean.toUpperCase().replace(/[^A-Z0-9&_-]/g, '');
  const payloads: Array<Record<string, unknown>> = [];

  if (upperSym && SYMBOL_REGEX.test(upperSym)) {
    payloads.push({
      symbols: { tickers: [`NSE:${upperSym}`, `BSE:${upperSym}`] },
      columns: TV_COLUMNS,
    });
  }

  payloads.push({
    filter: [
      { left: 'name', operation: 'match', right: clean },
      { left: 'exchange', operation: 'in_range', right: ['NSE', 'BSE'] },
    ],
    options: { lang: 'en' },
    markets: ['india'],
    columns: TV_COLUMNS,
    sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
    range: [0, 25],
  });

  if (clean.length >= 3) {
    payloads.push({
      filter: [
        { left: 'description', operation: 'match', right: clean },
        { left: 'exchange', operation: 'in_range', right: ['NSE', 'BSE'] },
      ],
      options: { lang: 'en' },
      markets: ['india'],
      columns: TV_COLUMNS,
      sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
      range: [0, 25],
    });
  }

  return payloads;
}

/**
 * Deduplicates quotes by symbol, preferring NSE over BSE when listed on both exchanges.
 */
export function mergeExchangeQuotes(quotes: LiveStockQuote[]): LiveStockQuote[] {
  const bySymbol = new Map<string, LiveStockQuote>();
  for (const q of quotes) {
    const existing = bySymbol.get(q.symbol);
    if (!existing) {
      bySymbol.set(q.symbol, q);
      continue;
    }
    if (existing.exchange !== 'NSE' && q.exchange === 'NSE') {
      bySymbol.set(q.symbol, q);
    }
  }
  return Array.from(bySymbol.values());
}
