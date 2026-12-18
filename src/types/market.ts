export type ActiveView = 'terminal' | 'xray' | 'journal' | 'playbook';
export type ThemeMode = 'dark' | 'light';
export type BiasSide = 'bullish' | 'bearish' | 'neutral';

export interface Candle {
  index: number;
  time: string; // e.g. "09:15"
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PriceZoneBand {
  label: string;
  low: number;
  high: number;
  candleIndex: number;
  kind: 'support' | 'resistance' | 'ob';
}

export interface OrderBlockZone {
  side: 'bullish' | 'bearish';
  obCandleIndex: number;
  obTime: string;
  obLow: number;
  obHigh: number;
  zLevel: number; // Entry zone price
  invalidationLevel: number; // S1 (bullish) or R1 (bearish)
  invalidationLabel: 'S1' | 'R1';
  secondaryInvalidation: number; // S2 (bullish) or R2 (bearish)
  target1Level: number; // R1 (bullish) or S1 (bearish)
  target2Level: number; // R2 (bullish) or S2 (bearish)
  bosCandleIndex: number;
  bosLevel: number; // Broken swing high/low
  liquidityLevel: number; // Untouched high/low liquidity target
  riskPerShare: number;
  rrRatio: number; // e.g. 2.8 for 1:2.8
  freshnessCandles: number;
  stepZones: PriceZoneBand[]; // Progressive intraday OB / S-R zones
}

export type RuleStatus = 'PICK' | 'WATCH' | 'SKIP';
export type OiBuildupLabel =
  | 'LONG BUILD-UP'
  | 'SHORT COVERING'
  | 'SHORT BUILD-UP'
  | 'LONG UNWINDING';

export interface LiveStockQuote {
  symbol: string;
  name: string;
  exchange?: string;
  sector: string;
  industry?: string;
  ltp: number;
  prevClose: number;
  open: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  pctChange: number;
  pointsChange?: number;
  atr?: number;
  vwap?: number;
  relativeVolume?: number;
  valueTraded?: number;
  marketCap?: number;
  techRating?: number; // -1 to +1 from TradingView Recommend.All
  high52W?: number;
  low52W?: number;
  sessionDate?: string;
  candles: Candle[];
  hasRealIntradayCandles?: boolean;
}

export interface MarketFeedResponse {
  marketState: 'LIVE' | 'OFF';
  statusLabel: string;
  windowLabel: string;
  istDate: string;
  istTime: string;
  sessionDate: string;
  sourcePortal: string;
  feedMode: 'NSE_LIVE' | 'NSE_LAST_SESSION' | 'LOCAL_SIM';
  fetchedAt: string;
  stockCount: number;
  sectorCount?: number;
  stocks: LiveStockQuote[];
}

export interface LiveTickUpdate {
  symbol: string;
  ltp: number;
  pointsChange?: number;
  pctChange?: number;
  volume?: number;
  dayHigh?: number;
  dayLow?: number;
  timestampMs: number;
}

export interface StockSetup {
  symbol: string;
  name: string;
  exchange?: string;
  sector: string;
  industry?: string;
  lotSize: number;
  prevClose: number;
  openPrice: number;
  ltp: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  pointsChange: number;
  pctChange: number;
  intradayPct: number;
  normalMove: number;
  strength: number; // signed ATR multiple
  absStrength: number;
  strengthSeries: number[]; // Normalized strength trajectory per candle for flow map
  liquidityScore: number;
  conviction: number; // 50-99 institutional confluence score
  convictionDots: number; // 1-5 filled dots
  oiChangePct: number;
  oiLabel: OiBuildupLabel;
  deltaLakhs: number; // Orderflow cumulative delta in Lakhs
  side: BiasSide;
  boardRank: number;
  boardTotal: number;
  percentile: number;
  ruleStatus: RuleStatus;
  ruleReason: string;
  eventRisk?: string;
  candles: Candle[];
  vwapSeries: number[];
  orderBlock: OrderBlockZone;
  distanceToZPct: number;
  vwap: number;
  aboveVwap: boolean;
  isLiveFeed?: boolean;
  relativeVolume?: number;
  valueTraded?: number;
  marketCap?: number;
  techRating?: number;
  high52W?: number;
  low52W?: number;
  lastTickDir?: 'up' | 'down';
  lastTickAt?: number;
}

export interface SectorFlowItem {
  sector: string;
  stockCount: number;
  bullishCount: number;
  bearishCount: number;
  avgStrength: number; // signed average strength
  avgPctChange: number;
  topLeader: string;
  topLaggard: string;
}

export interface JournalEntry {
  id: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  symbol: string;
  side: 'LONG' | 'SHORT';
  qty: number;
  entryPrice: number;
  exitPrice: number;
  zLevel?: number;
  stopLevel?: number; // S1 or R1
  setupTag: string;
  followedRules: boolean;
  notes: string;
  createdAt: string;
}
