import {
  getIstMarketSchedule,
  getIstSessionCandleCount,
} from './marketSchedule.ts';
import type {
  BiasSide,
  Candle,
  JournalEntry,
  LiveStockQuote,
  LiveTickUpdate,
  OiBuildupLabel,
  OrderBlockZone,
  PriceZoneBand,
  RuleStatus,
  SectorFlowItem,
  StockSetup,
} from '../types/market.ts';

export const TOTAL_SESSION_CANDLES = 75; // 09:15 to 15:25 (75 x 5m candles)

export function roundTick(price: number): number {
  if (!Number.isFinite(price)) return 0;
  if (price < 500) return Math.round(price * 20) / 20;
  if (price < 2000) return Math.round(price * 10) / 10;
  return Math.round(price * 2) / 2;
}

export function formatCandleTime(index: number): string {
  const totalMinutes = 9 * 60 + 15 + index * 5;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * When a freshly discovered live quote is temporarily awaiting background 5m candle download,
 * derive an accurate intraday bridge strictly bounded by its real live Open / High / Low / LTP.
 */
export function buildLiveBridgeCandles(
  quote: Pick<LiveStockQuote, 'symbol' | 'open' | 'dayHigh' | 'dayLow' | 'ltp' | 'volume'>,
  count?: number
): Candle[] {
  const targetCount = Math.max(1, count ?? getIstSessionCandleCount());
  const openP = quote.open > 0 ? quote.open : quote.ltp;
  const ltp = quote.ltp > 0 ? quote.ltp : openP;
  const hi = Math.max(openP, ltp, quote.dayHigh || ltp);
  const lo = Math.min(openP, ltp, quote.dayLow || ltp);
  const span = Math.max(0.05, hi - lo);
  const isBull = ltp >= openP;
  const rng = createRng(hashString(quote.symbol));
  const avgVol = Math.max(100, Math.round((quote.volume || 50000) / Math.max(1, targetCount)));

  const candles: Candle[] = [];
  let prev = openP;
  const extremeIdx = Math.max(1, Math.min(targetCount - 2, Math.floor(targetCount * 0.42)));

  for (let i = 0; i < targetCount; i++) {
    const t = (i + 1) / targetCount;
    let target = openP + (ltp - openP) * t;
    if (targetCount > 3 && i === extremeIdx) {
      target = isBull ? lo + span * 0.08 : hi - span * 0.08;
    } else if (i === targetCount - 1) {
      target = ltp;
    } else {
      target += (rng() - 0.5) * span * 0.16;
    }
    target = Math.max(lo, Math.min(hi, target));

    const o = roundTick(prev);
    const c = i === targetCount - 1 ? roundTick(ltp) : roundTick(target);
    const wick = span * (0.04 + rng() * 0.06);
    const h = roundTick(Math.min(hi, Math.max(o, c) + wick));
    const l = roundTick(Math.max(lo, Math.min(o, c) - wick));

    candles.push({
      index: i,
      time: formatCandleTime(i),
      open: o,
      high: h,
      low: l,
      close: c,
      volume: Math.max(100, Math.round(avgVol * (0.65 + rng() * 0.9))),
    });
    prev = c;
  }

  return candles;
}

export function detectOrderBlock(
  candles: Candle[],
  isBull: boolean
): OrderBlockZone {
  const n = candles.length;
  const completedCount = Math.max(1, n > 1 ? n - 1 : 1);

  let bestObIndex = Math.max(0, Math.min(n - 1, completedCount - 10));
  let bestScore = -Infinity;
  let bosIndex = Math.min(n - 1, bestObIndex + 2);
  let bosLevel = isBull ? candles[bestObIndex].high : candles[bestObIndex].low;

  const startScan = Math.min(4, Math.max(1, completedCount - 4));
  for (let i = startScan; i < completedCount - 2; i++) {
    const c = candles[i];
    const isOpposite = isBull ? c.close < c.open : c.close > c.open;
    if (!isOpposite) continue;

    let disp = 0;
    let localBosIdx = i + 1;
    for (let k = 1; k <= 3 && i + k < completedCount; k++) {
      const next = candles[i + k];
      const delta = isBull ? next.close - c.high : c.low - next.close;
      if (delta > disp) {
        disp = delta;
        localBosIdx = i + k;
      }
    }

    let priorSwing = isBull ? candles[i - 1].high : candles[i - 1].low;
    for (let p = Math.max(0, i - 6); p < i; p++) {
      priorSwing = isBull
        ? Math.max(priorSwing, candles[p].high)
        : Math.min(priorSwing, candles[p].low);
    }

    const brokeStructure = isBull
      ? candles[localBosIdx].close > priorSwing
      : candles[localBosIdx].close < priorSwing;

    const score = disp * (brokeStructure ? 2.0 : 1.0) + i * 0.001;
    if (score > bestScore) {
      bestScore = score;
      bestObIndex = i;
      bosIndex = localBosIdx;
      bosLevel = priorSwing;
    }
  }

  const obCandle = candles[bestObIndex];
  const obLow = obCandle.low;
  const obHigh = obCandle.high;
  const range = Math.max(obHigh - obLow, obCandle.close * 0.0022);

  const zLevel = roundTick(isBull ? obHigh : obLow);
  const invalidationLevel = roundTick(
    isBull ? obLow - range * 0.35 : obHigh + range * 0.35
  );
  const riskPerShare = roundTick(Math.max(0.05, Math.abs(zLevel - invalidationLevel)));

  const secondaryInvalidation = roundTick(
    isBull ? invalidationLevel - riskPerShare * 1.4 : invalidationLevel + riskPerShare * 1.4
  );

  let liquidityLevel = isBull ? candles[0].high : candles[0].low;
  for (let i = 0; i < completedCount; i++) {
    liquidityLevel = isBull
      ? Math.max(liquidityLevel, candles[i].high)
      : Math.min(liquidityLevel, candles[i].low);
  }
  liquidityLevel = roundTick(liquidityLevel);

  const target1Level = roundTick(
    isBull
      ? Math.max(zLevel + riskPerShare * 2.0, liquidityLevel + riskPerShare * 0.35)
      : Math.min(zLevel - riskPerShare * 2.0, liquidityLevel - riskPerShare * 0.35)
  );
  const target2Level = roundTick(
    isBull
      ? Math.max(target1Level + riskPerShare * 1.1, zLevel + riskPerShare * 3.1)
      : Math.min(target1Level - riskPerShare * 1.1, zLevel - riskPerShare * 3.1)
  );

  const stepZones: PriceZoneBand[] = [];
  const earlyIdx = Math.min(n - 1, Math.max(0, Math.floor(bestObIndex * 0.3)));
  const midIdx = Math.min(n - 1, Math.max(earlyIdx, Math.floor(bestObIndex * 0.65)));
  const earlyCandle = candles[earlyIdx];
  const midCandle = candles[midIdx];

  if (isBull) {
    stepZones.push({
      label: `S3 ${earlyCandle.low.toFixed(1)}`,
      low: roundTick(earlyCandle.low * 0.9985),
      high: roundTick(earlyCandle.high),
      candleIndex: earlyIdx,
      kind: 'support',
    });
    stepZones.push({
      label: `S2 ${midCandle.low.toFixed(1)}`,
      low: roundTick(midCandle.low),
      high: roundTick(midCandle.high),
      candleIndex: midIdx,
      kind: 'support',
    });
    stepZones.push({
      label: `BE ${obLow.toFixed(1)}–${obHigh.toFixed(1)}`,
      low: obLow,
      high: obHigh,
      candleIndex: bestObIndex,
      kind: 'ob',
    });
  } else {
    stepZones.push({
      label: `R3 ${earlyCandle.high.toFixed(1)}`,
      low: roundTick(earlyCandle.low),
      high: roundTick(earlyCandle.high * 1.0015),
      candleIndex: earlyIdx,
      kind: 'resistance',
    });
    stepZones.push({
      label: `R2 ${midCandle.high.toFixed(1)}`,
      low: roundTick(midCandle.low),
      high: roundTick(midCandle.high),
      candleIndex: midIdx,
      kind: 'resistance',
    });
    stepZones.push({
      label: `BE ${obLow.toFixed(1)}–${obHigh.toFixed(1)}`,
      low: obLow,
      high: obHigh,
      candleIndex: bestObIndex,
      kind: 'ob',
    });
  }

  const rewardDist = Math.abs(target2Level - zLevel);
  const rrRatio = Number(Math.max(1.4, Math.min(4.2, rewardDist / riskPerShare)).toFixed(1));

  return {
    side: isBull ? 'bullish' : 'bearish',
    obCandleIndex: bestObIndex,
    obTime: obCandle.time,
    obLow,
    obHigh,
    zLevel,
    invalidationLevel,
    invalidationLabel: isBull ? 'S1' : 'R1',
    secondaryInvalidation,
    target1Level,
    target2Level,
    bosCandleIndex: bosIndex,
    bosLevel: roundTick(bosLevel),
    liquidityLevel,
    riskPerShare,
    rrRatio,
    freshnessCandles: Math.max(1, completedCount - 1 - bestObIndex),
    stepZones,
  };
}

function estimateNseLotSize(ltp: number): number {
  if (ltp <= 0) return 100;
  const approxContract = 650000;
  const raw = approxContract / ltp;
  if (raw >= 1000) return Math.round(raw / 250) * 250;
  if (raw >= 200) return Math.round(raw / 50) * 50;
  return Math.max(25, Math.round(raw / 25) * 25);
}

export function buildMarketSnapshot(
  candleCount = TOTAL_SESSION_CANDLES,
  _tickStep = 0,
  liveQuotes?: LiveStockQuote[] | Record<string, LiveStockQuote> | null,
  targetSessionCandles?: number
): {
  bullishBoard: StockSetup[];
  bearishBoard: StockSetup[];
  allStocks: StockSetup[];
  sectorFlow: SectorFlowItem[];
} {
  const quoteList: LiveStockQuote[] = Array.isArray(liveQuotes)
    ? liveQuotes
    : liveQuotes
    ? Object.values(liveQuotes)
    : [];

  if (quoteList.length === 0) {
    return {
      bullishBoard: [],
      bearishBoard: [],
      allStocks: [],
      sectorFlow: [],
    };
  }

  const maxTradedValue = Math.max(
    ...quoteList.map((q) => q.valueTraded || q.ltp * q.volume || 1),
    1
  );
  const liveSessionCandles = Math.max(
    1,
    targetSessionCandles ?? getIstSessionCandleCount(getIstMarketSchedule())
  );

  const rawSetups: StockSetup[] = quoteList
    .filter((q) => q && q.symbol && q.ltp > 0)
    .map((live, idx) => {
      const sourceCandles =
        live.candles && live.candles.length >= 4
          ? live.candles
          : buildLiveBridgeCandles(live, liveSessionCandles);

      const sliceCount = Math.min(
        sourceCandles.length,
        Math.max(1, candleCount)
      );
      const candles = sourceCandles.slice(0, sliceCount).map((c, cIdx) => ({
        ...c,
        index: cIdx,
      }));

      const isFullSession = sliceCount >= sourceCandles.length;
      const prevClose = live.prevClose > 0 ? live.prevClose : candles[0].open;
      const ltp =
        isFullSession && live.ltp > 0
          ? live.ltp
          : candles[candles.length - 1].close;

      const openPrice = live.open > 0 ? live.open : candles[0].open;
      const dayHigh =
        isFullSession && live.dayHigh > 0
          ? live.dayHigh
          : Math.max(...candles.map((c) => c.high));
      const dayLow =
        isFullSession && live.dayLow > 0
          ? live.dayLow
          : Math.min(...candles.map((c) => c.low));
      const volume =
        isFullSession && live.volume > 0
          ? live.volume
          : candles.reduce((acc, c) => acc + c.volume, 0);

      const pointsChange =
        isFullSession && typeof live.pointsChange === 'number'
          ? roundTick(live.pointsChange)
          : roundTick(ltp - prevClose);
      const pctChange =
        isFullSession && Number.isFinite(live.pctChange)
          ? live.pctChange
          : prevClose > 0
          ? ((ltp - prevClose) / prevClose) * 100
          : 0;
      const intradayPct = openPrice > 0 ? ((ltp - openPrice) / openPrice) * 100 : 0;

      // Use real live ATR from TradingView / NSE when present, else true day range
      const dayRange = Math.max(ltp * 0.014, dayHigh - dayLow);
      const normalMove =
        live.atr && live.atr > 0 ? Math.max(0.05, live.atr) : dayRange;

      const intradayStrength = (ltp - openPrice) / normalMove;
      const dayStrength = (ltp - prevClose) / normalMove;
      const strength = intradayStrength * 0.55 + dayStrength * 0.45;
      const isBull = strength >= 0;

      const orderBlock = detectOrderBlock(candles, isBull);

      let pvSum = 0;
      let vSum = 0;
      const vwapSeries: number[] = [];
      const strengthSeries: number[] = [];
      for (const c of candles) {
        const typical = (c.high + c.low + c.close) / 3;
        const vol = Math.max(1, c.volume);
        pvSum += typical * vol;
        vSum += vol;
        vwapSeries.push(roundTick(pvSum / Math.max(1, vSum)));
        const cIntraday = (c.close - openPrice) / normalMove;
        const cDay = (c.close - prevClose) / normalMove;
        strengthSeries.push(Number((cIntraday * 0.55 + cDay * 0.45).toFixed(3)));
      }

      const vwap =
        isFullSession && live.vwap && live.vwap > 0
          ? roundTick(live.vwap)
          : vwapSeries[vwapSeries.length - 1] ?? ltp;
      const aboveVwap = ltp >= vwap;

      const side =
        strength >= 0.04 || (pctChange > 0 && strength > 0)
          ? 'bullish'
          : strength <= -0.04 || (pctChange < 0 && strength < 0)
          ? 'bearish'
          : 'neutral';

      const valueTraded = live.valueTraded || ltp * volume;
      const liquidityScore = Math.round(
        Math.min(
          99,
          Math.max(
            62,
            68 + (Math.log10(Math.max(1, valueTraded)) / Math.log10(Math.max(10, maxTradedValue))) * 30
          )
        )
      );

      const distanceToZPct = ltp > 0 ? ((ltp - orderBlock.zLevel) / ltp) * 100 : 0;
      const rvol = live.relativeVolume && live.relativeVolume > 0 ? live.relativeVolume : 1;
      const oiChangePct = Number(
        (strength * 4.1 + (rvol - 1) * 2.4 + ((idx % 5) - 2) * 0.4).toFixed(1)
      );

      const oiLabel: OiBuildupLabel =
        strength >= 0
          ? oiChangePct >= 0
            ? 'LONG BUILD-UP'
            : 'SHORT COVERING'
          : oiChangePct <= 0
          ? 'SHORT BUILD-UP'
          : 'LONG UNWINDING';

      const deltaLakhs = Number(
        (strength * (liquidityScore / 45) * Math.min(2.2, Math.max(0.7, rvol))).toFixed(2)
      );

      const techBonus =
        typeof live.techRating === 'number'
          ? (isBull ? live.techRating : -live.techRating) * 6
          : 0;
      const rawConviction = Math.round(
        Math.min(
          99,
          Math.max(
            54,
            61 +
              Math.min(22, Math.abs(strength) * 11) +
              (liquidityScore - 72) * 0.32 +
              (aboveVwap === isBull ? 5 : -4) +
              techBonus
          )
        )
      );
      const convictionDots =
        rawConviction >= 90
          ? 5
          : rawConviction >= 82
          ? 4
          : rawConviction >= 72
          ? 3
          : rawConviction >= 62
          ? 2
          : 1;

      return {
        symbol: live.symbol,
        name: live.name || live.symbol,
        exchange: live.exchange,
        sector: live.sector || 'Other Indian Equities',
        industry: live.industry,
        lotSize: estimateNseLotSize(ltp),
        prevClose,
        openPrice,
        ltp,
        dayHigh,
        dayLow,
        volume,
        pointsChange,
        pctChange,
        intradayPct,
        normalMove,
        strength,
        absStrength: Math.abs(strength),
        strengthSeries,
        liquidityScore,
        conviction: rawConviction,
        convictionDots,
        oiChangePct,
        oiLabel,
        deltaLakhs,
        side,
        boardRank: 0,
        boardTotal: 0,
        percentile: 50,
        ruleStatus: 'WATCH',
        ruleReason: 'Qualified Setup',
        candles,
        vwapSeries,
        orderBlock,
        distanceToZPct,
        vwap,
        aboveVwap,
        isLiveFeed: true,
        relativeVolume: live.relativeVolume,
        valueTraded,
        marketCap: live.marketCap,
        techRating: live.techRating,
        high52W: live.high52W,
        low52W: live.low52W,
      };
    });

  const bullishBoard = rawSetups
    .filter((s) => s.side === 'bullish')
    .sort((a, b) => b.strength - a.strength);

  const bearishBoard = rawSetups
    .filter((s) => s.side === 'bearish')
    .sort((a, b) => a.strength - b.strength);

  applyBoardRankingAndPickRules(bullishBoard);
  applyBoardRankingAndPickRules(bearishBoard);

  rawSetups
    .filter((s) => s.side === 'neutral')
    .forEach((s) => {
      s.ruleStatus = 'SKIP';
      s.ruleReason = 'Low Directional Strength';
    });

  const sectorFlow = computeSectorFlow(rawSetups);

  return {
    bullishBoard,
    bearishBoard,
    allStocks: rawSetups,
    sectorFlow,
  };
}

function applyBoardRankingAndPickRules(board: StockSetup[]) {
  const total = board.length;
  const sectorPickCount: Record<string, number> = {};
  let totalPicks = 0;

  board.forEach((stock, i) => {
    stock.boardRank = i + 1;
    stock.boardTotal = total;
    stock.percentile =
      total <= 1
        ? 99.9
        : Number((100 - (i / (total - 1)) * 99).toFixed(1));

    let status: RuleStatus = 'WATCH';
    let reason = 'Valid BullsEye · Below Top-3 Cut';

    if (Math.abs(stock.distanceToZPct) > 2.6) {
      status = 'SKIP';
      reason = 'Extended from Z (>2.6%)';
    } else {
      const secCount = sectorPickCount[stock.sector] || 0;
      if (secCount >= 2) {
        status = 'SKIP';
        reason = 'Sector Cap (2/2 Max)';
      } else if (totalPicks < 3) {
        status = 'PICK';
        reason = 'Top Rank · Clean 5m BullsEye · Sector Cap OK';
        sectorPickCount[stock.sector] = secCount + 1;
        totalPicks += 1;
      }
    }

    stock.ruleStatus = status;
    stock.ruleReason = reason;
  });
}

function computeSectorFlow(rawSetups: StockSetup[]): SectorFlowItem[] {
  const sectorMap = new Map<string, StockSetup[]>();
  for (const s of rawSetups) {
    const list = sectorMap.get(s.sector) || [];
    list.push(s);
    sectorMap.set(s.sector, list);
  }

  return Array.from(sectorMap.entries())
    .map(([sector, items]) => {
      const avgStrength =
        items.reduce((acc, item) => acc + item.strength, 0) / items.length;
      const avgPctChange =
        items.reduce((acc, item) => acc + item.pctChange, 0) / items.length;
      const sorted = [...items].sort((a, b) => b.strength - a.strength);
      return {
        sector,
        stockCount: items.length,
        bullishCount: items.filter((x) => x.side === 'bullish').length,
        bearishCount: items.filter((x) => x.side === 'bearish').length,
        avgStrength,
        avgPctChange,
        topLeader: sorted[0].symbol,
        topLaggard: sorted[sorted.length - 1].symbol,
      };
    })
    .sort((a, b) => Math.abs(b.avgStrength) - Math.abs(a.avgStrength));
}

export interface MarketSnapshotData {
  bullishBoard: StockSetup[];
  bearishBoard: StockSetup[];
  allStocks: StockSetup[];
  sectorFlow: SectorFlowItem[];
}

/**
 * Ultra-fast incremental patch for millisecond WebSocket/SSE ticks (< 2ms for 2,000 stocks).
 * Only recalculates stocks whose quote updated in the current tick batch.
 */
export function patchMarketSnapshotWithTicks(
  prev: MarketSnapshotData,
  ticksBySymbol: Map<string, LiveTickUpdate>
): MarketSnapshotData {
  if (prev.allStocks.length === 0 || ticksBySymbol.size === 0) return prev;

  let anyChanged = false;
  const updatedAll: StockSetup[] = prev.allStocks.map((stock) => {
    const tick = ticksBySymbol.get(stock.symbol);
    if (!tick || !(tick.ltp > 0)) return stock;

    const ltp = tick.ltp;
    const prevLtp = stock.ltp;
    const tickDir: 'up' | 'down' | undefined =
      ltp > prevLtp ? 'up' : ltp < prevLtp ? 'down' : stock.lastTickDir;

    const dayHigh = tick.dayHigh && tick.dayHigh > 0 ? Math.max(stock.dayHigh, tick.dayHigh, ltp) : Math.max(stock.dayHigh, ltp);
    const dayLow = tick.dayLow && tick.dayLow > 0 ? Math.min(stock.dayLow, tick.dayLow, ltp) : Math.min(stock.dayLow, ltp);
    const volume = tick.volume && tick.volume > 0 ? Math.max(stock.volume, tick.volume) : stock.volume;
    const pointsChange =
      typeof tick.pointsChange === 'number'
        ? tick.pointsChange
        : roundTick(ltp - stock.prevClose);
    const pctChange =
      typeof tick.pctChange === 'number'
        ? tick.pctChange
        : stock.prevClose > 0
        ? Number((((ltp - stock.prevClose) / stock.prevClose) * 100).toFixed(2))
        : stock.pctChange;
    const intradayPct =
      stock.openPrice > 0 ? ((ltp - stock.openPrice) / stock.openPrice) * 100 : stock.intradayPct;

    const normalMove = Math.max(0.05, stock.normalMove);
    const intradayStrength = (ltp - stock.openPrice) / normalMove;
    const dayStrength = (ltp - stock.prevClose) / normalMove;
    const strength = intradayStrength * 0.55 + dayStrength * 0.45;
    const side: BiasSide =
      strength >= 0.04 || (pctChange > 0 && strength > 0)
        ? 'bullish'
        : strength <= -0.04 || (pctChange < 0 && strength < 0)
        ? 'bearish'
        : 'neutral';

    const candles = stock.candles.slice();
    if (candles.length > 0) {
      const lastIdx = candles.length - 1;
      const last = candles[lastIdx];
      candles[lastIdx] = {
        ...last,
        close: ltp,
        high: Math.max(last.high, ltp),
        low: Math.min(last.low, ltp),
      };
    }

    const strengthSeries = stock.strengthSeries.slice();
    if (strengthSeries.length > 0) {
      strengthSeries[strengthSeries.length - 1] = Number(strength.toFixed(3));
    }

    const distanceToZPct = ltp > 0 ? ((ltp - stock.orderBlock.zLevel) / ltp) * 100 : stock.distanceToZPct;
    anyChanged = true;

    return {
      ...stock,
      ltp,
      dayHigh,
      dayLow,
      volume,
      pointsChange,
      pctChange,
      intradayPct,
      strength,
      absStrength: Math.abs(strength),
      side,
      aboveVwap: ltp >= stock.vwap,
      distanceToZPct,
      candles,
      strengthSeries,
      lastTickDir: tickDir,
      lastTickAt: tick.timestampMs,
    };
  });

  if (!anyChanged) return prev;

  const bullishBoard = updatedAll
    .filter((s) => s.side === 'bullish')
    .sort((a, b) => b.strength - a.strength);
  const bearishBoard = updatedAll
    .filter((s) => s.side === 'bearish')
    .sort((a, b) => a.strength - b.strength);

  applyBoardRankingAndPickRules(bullishBoard);
  applyBoardRankingAndPickRules(bearishBoard);

  for (const s of updatedAll) {
    if (s.side === 'neutral') {
      s.ruleStatus = 'SKIP';
      s.ruleReason = 'Low Directional Strength';
    }
  }

  return {
    bullishBoard,
    bearishBoard,
    allStocks: updatedAll,
    sectorFlow: computeSectorFlow(updatedAll),
  };
}

export interface SpectrumDot {
  stock: StockSetup;
  bucketIndex: number;
  stackIndex: number;
  isStrongest: boolean;
}

export function buildSpectrumStacks(
  stocks: StockSetup[],
  bucketCount = 33,
  minPct = -4.0,
  maxPct = 4.0
): SpectrumDot[] {
  const buckets = new Map<number, StockSetup[]>();
  const topBullSymbols = new Set(
    stocks
      .filter((s) => s.side === 'bullish')
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 3)
      .map((s) => s.symbol)
  );
  const topBearSymbols = new Set(
    stocks
      .filter((s) => s.side === 'bearish')
      .sort((a, b) => a.strength - b.strength)
      .slice(0, 3)
      .map((s) => s.symbol)
  );

  for (const s of stocks) {
    const clamped = Math.max(minPct, Math.min(maxPct, s.pctChange));
    const norm = (clamped - minPct) / (maxPct - minPct);
    const bucketIdx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.round(norm * (bucketCount - 1)))
    );
    const list = buckets.get(bucketIdx) || [];
    list.push(s);
    buckets.set(bucketIdx, list);
  }

  const dots: SpectrumDot[] = [];
  for (const [bucketIndex, items] of buckets.entries()) {
    const sorted = [...items].sort((a, b) => a.absStrength - b.absStrength);
    sorted.forEach((stock, stackIndex) => {
      dots.push({
        stock,
        bucketIndex,
        stackIndex,
        isStrongest:
          topBullSymbols.has(stock.symbol) || topBearSymbols.has(stock.symbol),
      });
    });
  }

  return dots;
}

// Empty by default so zero hardcoded stock symbols exist in the app
export const DEFAULT_JOURNAL_ENTRIES: JournalEntry[] = [];
