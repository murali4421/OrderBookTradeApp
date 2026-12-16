import {
  Candle,
  JournalEntry,
  OiBuildupLabel,
  OrderBlockZone,
  PriceZoneBand,
  RuleStatus,
  SectorFlowItem,
  StockSetup,
  StockUniverseSeed,
} from '../types/market';

export const FNO_UNIVERSE: StockUniverseSeed[] = [
  // Banking & Finance (8)
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Banking & Finance', basePrice: 1742, lotSize: 550, atrPct: 1.45, liquidityScore: 98, biasSeed: 1.65 },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Banking & Finance', basePrice: 1296, lotSize: 700, atrPct: 1.55, liquidityScore: 96, biasSeed: 1.95 },
  { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking & Finance', basePrice: 842, lotSize: 750, atrPct: 1.85, liquidityScore: 95, biasSeed: 1.45 },
  { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Banking & Finance', basePrice: 1184, lotSize: 625, atrPct: 1.75, liquidityScore: 91, biasSeed: 0.95 },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking & Finance', basePrice: 1786, lotSize: 400, atrPct: 1.6, liquidityScore: 88, biasSeed: -0.65 },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', sector: 'Banking & Finance', basePrice: 6945, lotSize: 125, atrPct: 2.05, liquidityScore: 93, biasSeed: 2.15 },
  { symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd', sector: 'Banking & Finance', basePrice: 1024, lotSize: 500, atrPct: 2.35, liquidityScore: 84, biasSeed: -1.85 },
  { symbol: 'SHRIRAMFIN', name: 'Shriram Finance Ltd', sector: 'Banking & Finance', basePrice: 3040, lotSize: 150, atrPct: 2.2, liquidityScore: 82, biasSeed: 1.25 },

  // IT Services (7)
  { symbol: 'TCS', name: 'Tata Consultancy Services', sector: 'IT Services', basePrice: 4185, lotSize: 175, atrPct: 1.35, liquidityScore: 94, biasSeed: -1.35 },
  { symbol: 'INFY', name: 'Infosys Ltd', sector: 'IT Services', basePrice: 1918, lotSize: 400, atrPct: 1.55, liquidityScore: 96, biasSeed: -1.75 },
  { symbol: 'HCLTECH', name: 'HCL Technologies Ltd', sector: 'IT Services', basePrice: 1865, lotSize: 350, atrPct: 1.65, liquidityScore: 89, biasSeed: -0.95 },
  { symbol: 'WIPRO', name: 'Wipro Ltd', sector: 'IT Services', basePrice: 298, lotSize: 1500, atrPct: 1.75, liquidityScore: 86, biasSeed: -1.55 },
  { symbol: 'TECHM', name: 'Tech Mahindra Ltd', sector: 'IT Services', basePrice: 1712, lotSize: 600, atrPct: 1.85, liquidityScore: 84, biasSeed: -1.15 },
  { symbol: 'PERSISTENT', name: 'Persistent Systems Ltd', sector: 'IT Services', basePrice: 5890, lotSize: 100, atrPct: 2.45, liquidityScore: 81, biasSeed: 0.72 },
  { symbol: 'COFORGE', name: 'Coforge Ltd', sector: 'IT Services', basePrice: 8420, lotSize: 75, atrPct: 2.55, liquidityScore: 79, biasSeed: -2.05, eventRisk: 'Q3 Earnings Tomorrow' },

  // Capital Goods & Defence (6)
  { symbol: 'HAL', name: 'Hindustan Aeronautics', sector: 'Capital Goods & Defence', basePrice: 4460, lotSize: 150, atrPct: 2.35, liquidityScore: 92, biasSeed: 2.42 },
  { symbol: 'BEL', name: 'Bharat Electronics Ltd', sector: 'Capital Goods & Defence', basePrice: 312, lotSize: 2850, atrPct: 2.25, liquidityScore: 91, biasSeed: 2.08 },
  { symbol: 'LT', name: 'Larsen & Toubro Ltd', sector: 'Capital Goods & Defence', basePrice: 3685, lotSize: 150, atrPct: 1.65, liquidityScore: 93, biasSeed: 1.52 },
  { symbol: 'SIEMENS', name: 'Siemens Ltd', sector: 'Capital Goods & Defence', basePrice: 7120, lotSize: 150, atrPct: 2.1, liquidityScore: 83, biasSeed: 1.18 },
  { symbol: 'ABB', name: 'ABB India Ltd', sector: 'Capital Goods & Defence', basePrice: 7450, lotSize: 125, atrPct: 2.15, liquidityScore: 80, biasSeed: 0.85 },
  { symbol: 'BHEL', name: 'Bharat Heavy Electricals', sector: 'Capital Goods & Defence', basePrice: 248, lotSize: 2625, atrPct: 2.65, liquidityScore: 87, biasSeed: 1.38 },

  // Auto & EV (6)
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', sector: 'Auto & EV', basePrice: 814, lotSize: 550, atrPct: 2.15, liquidityScore: 95, biasSeed: -1.62 },
  { symbol: 'M&M', name: 'Mahindra & Mahindra Ltd', sector: 'Auto & EV', basePrice: 3045, lotSize: 175, atrPct: 1.85, liquidityScore: 91, biasSeed: 1.78 },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India Ltd', sector: 'Auto & EV', basePrice: 11420, lotSize: 50, atrPct: 1.5, liquidityScore: 89, biasSeed: 0.45 },
  { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Ltd', sector: 'Auto & EV', basePrice: 9240, lotSize: 75, atrPct: 1.85, liquidityScore: 85, biasSeed: -1.12 },
  { symbol: 'EICHERMOT', name: 'Eicher Motors Ltd', sector: 'Auto & EV', basePrice: 4920, lotSize: 175, atrPct: 1.75, liquidityScore: 82, biasSeed: 0.88 },
  { symbol: 'TVSMOTOR', name: 'TVS Motor Company Ltd', sector: 'Auto & EV', basePrice: 2485, lotSize: 350, atrPct: 2.0, liquidityScore: 81, biasSeed: 1.15 },

  // Energy & Oil (6)
  { symbol: 'RELIANCE', name: 'Reliance Industries Ltd', sector: 'Energy & Oil', basePrice: 1294, lotSize: 500, atrPct: 1.55, liquidityScore: 99, biasSeed: 1.82 },
  { symbol: 'ONGC', name: 'Oil & Natural Gas Corp', sector: 'Energy & Oil', basePrice: 256, lotSize: 1925, atrPct: 2.15, liquidityScore: 88, biasSeed: -0.92 },
  { symbol: 'NTPC', name: 'NTPC Ltd', sector: 'Energy & Oil', basePrice: 368, lotSize: 1500, atrPct: 1.8, liquidityScore: 87, biasSeed: 0.78 },
  { symbol: 'POWERGRID', name: 'Power Grid Corp', sector: 'Energy & Oil', basePrice: 322, lotSize: 1800, atrPct: 1.7, liquidityScore: 85, biasSeed: 0.55 },
  { symbol: 'TATAPOWER', name: 'Tata Power Co Ltd', sector: 'Energy & Oil', basePrice: 418, lotSize: 1350, atrPct: 2.25, liquidityScore: 86, biasSeed: 1.32 },
  { symbol: 'BPCL', name: 'Bharat Petroleum Corp', sector: 'Energy & Oil', basePrice: 296, lotSize: 1800, atrPct: 2.2, liquidityScore: 83, biasSeed: -1.25 },

  // Pharma & Health (6)
  { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Ind', sector: 'Pharma & Health', basePrice: 1842, lotSize: 350, atrPct: 1.5, liquidityScore: 90, biasSeed: -0.78 },
  { symbol: 'CIPLA', name: 'Cipla Ltd', sector: 'Pharma & Health', basePrice: 1510, lotSize: 325, atrPct: 1.65, liquidityScore: 85, biasSeed: -1.42 },
  { symbol: 'DRREDDY', name: 'Dr Reddys Laboratories', sector: 'Pharma & Health', basePrice: 1265, lotSize: 625, atrPct: 1.6, liquidityScore: 84, biasSeed: -1.05 },
  { symbol: 'DIVISLAB', name: 'Divis Laboratories Ltd', sector: 'Pharma & Health', basePrice: 5940, lotSize: 100, atrPct: 1.95, liquidityScore: 81, biasSeed: 0.62 },
  { symbol: 'LUPIN', name: 'Lupin Ltd', sector: 'Pharma & Health', basePrice: 2145, lotSize: 425, atrPct: 2.1, liquidityScore: 79, biasSeed: -1.68 },
  { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals Ent', sector: 'Pharma & Health', basePrice: 7080, lotSize: 125, atrPct: 1.8, liquidityScore: 80, biasSeed: 0.38 },

  // Metals & Mining (6)
  { symbol: 'TATASTEEL', name: 'Tata Steel Ltd', sector: 'Metals & Mining', basePrice: 146, lotSize: 5500, atrPct: 2.15, liquidityScore: 93, biasSeed: -1.92 },
  { symbol: 'JSWSTEEL', name: 'JSW Steel Ltd', sector: 'Metals & Mining', basePrice: 964, lotSize: 675, atrPct: 2.0, liquidityScore: 87, biasSeed: -1.48 },
  { symbol: 'HINDALCO', name: 'Hindalco Industries Ltd', sector: 'Metals & Mining', basePrice: 642, lotSize: 1400, atrPct: 2.1, liquidityScore: 88, biasSeed: -1.32 },
  { symbol: 'VEDL', name: 'Vedanta Ltd', sector: 'Metals & Mining', basePrice: 468, lotSize: 1150, atrPct: 2.55, liquidityScore: 86, biasSeed: -2.18 },
  { symbol: 'NMDC', name: 'NMDC Ltd', sector: 'Metals & Mining', basePrice: 224, lotSize: 4500, atrPct: 2.4, liquidityScore: 80, biasSeed: -1.08 },
  { symbol: 'JINDALSTEL', name: 'Jindal Steel & Power', sector: 'Metals & Mining', basePrice: 952, lotSize: 625, atrPct: 2.2, liquidityScore: 82, biasSeed: -0.74 },

  // FMCG & Consumer (5)
  { symbol: 'ITC', name: 'ITC Ltd', sector: 'FMCG & Consumer', basePrice: 472, lotSize: 1600, atrPct: 1.25, liquidityScore: 94, biasSeed: 0.42 },
  { symbol: 'HINDUNILVR', name: 'Hindustan Unilever Ltd', sector: 'FMCG & Consumer', basePrice: 2395, lotSize: 300, atrPct: 1.35, liquidityScore: 89, biasSeed: -1.18 },
  { symbol: 'TITAN', name: 'Titan Company Ltd', sector: 'FMCG & Consumer', basePrice: 3340, lotSize: 175, atrPct: 1.75, liquidityScore: 90, biasSeed: 1.05 },
  { symbol: 'TRENT', name: 'Trent Ltd', sector: 'FMCG & Consumer', basePrice: 6820, lotSize: 100, atrPct: 2.65, liquidityScore: 88, biasSeed: 2.28, eventRisk: 'Block Deal Watch' },
  { symbol: 'ASIANPAINT', name: 'Asian Paints Ltd', sector: 'FMCG & Consumer', basePrice: 2410, lotSize: 200, atrPct: 1.65, liquidityScore: 86, biasSeed: -1.88 },

  // Realty & Infra (5)
  { symbol: 'DLF', name: 'DLF Ltd', sector: 'Realty & Infra', basePrice: 834, lotSize: 825, atrPct: 2.45, liquidityScore: 88, biasSeed: 1.72 },
  { symbol: 'GODREJPROP', name: 'Godrej Properties Ltd', sector: 'Realty & Infra', basePrice: 2810, lotSize: 225, atrPct: 2.6, liquidityScore: 83, biasSeed: 1.44 },
  { symbol: 'LODHA', name: 'Macrotech Developers', sector: 'Realty & Infra', basePrice: 1365, lotSize: 450, atrPct: 2.75, liquidityScore: 78, biasSeed: 0.92 },
  { symbol: 'ADANIPORTS', name: 'Adani Ports & SEZ', sector: 'Realty & Infra', basePrice: 1245, lotSize: 400, atrPct: 2.35, liquidityScore: 91, biasSeed: -0.84 },
  { symbol: 'ADANIENT', name: 'Adani Enterprises Ltd', sector: 'Realty & Infra', basePrice: 2540, lotSize: 300, atrPct: 2.95, liquidityScore: 90, biasSeed: -1.52 },

  // Telecom & Digital (5)
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', sector: 'Telecom & Digital', basePrice: 1624, lotSize: 475, atrPct: 1.55, liquidityScore: 95, biasSeed: 1.68 },
  { symbol: 'INDIGO', name: 'InterGlobe Aviation', sector: 'Telecom & Digital', basePrice: 4480, lotSize: 150, atrPct: 2.1, liquidityScore: 86, biasSeed: 1.22 },
  { symbol: 'ZOMATO', name: 'Zomato Ltd', sector: 'Telecom & Digital', basePrice: 284, lotSize: 2000, atrPct: 2.85, liquidityScore: 94, biasSeed: 1.92 },
  { symbol: 'NAUKRI', name: 'Info Edge (India) Ltd', sector: 'Telecom & Digital', basePrice: 8290, lotSize: 75, atrPct: 2.2, liquidityScore: 77, biasSeed: 0.64 },
  { symbol: 'INDUSTOWER', name: 'Indus Towers Ltd', sector: 'Telecom & Digital', basePrice: 354, lotSize: 1700, atrPct: 2.45, liquidityScore: 81, biasSeed: -0.62 },
];

// Deterministic PRNG so each symbol maintains realistic, stable market geometry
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

export function roundTick(price: number): number {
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

export const TOTAL_SESSION_CANDLES = 75; // 09:15 to 15:25 (75 x 5m candles)

function generateSessionCandles(
  seedStock: StockUniverseSeed,
  sessionJitter: number,
  candleCount: number
): { candles: Candle[]; prevClose: number } {
  const rng = createRng(hashString(seedStock.symbol) + 101);
  const prevClose = roundTick(seedStock.basePrice * (1 + (rng() - 0.5) * 0.008));
  const gapPct = seedStock.biasSeed * 0.0018 + (rng() - 0.5) * 0.0025;
  const openPrice = roundTick(prevClose * (1 + gapPct));
  const normalMove = openPrice * (seedStock.atrPct / 100);
  const effectiveBias = seedStock.biasSeed + sessionJitter;
  const isBull = effectiveBias >= 0;

  // Pick a clean Order Block anchor region in the latter half of the session (between ~52% and ~80% of visible candles)
  // while leaving a few intentionally extended momentum names (>2.4% away from Z) to exercise the extension filter.
  const isExtendedProfile =
    seedStock.symbol === 'ZOMATO' ||
    seedStock.symbol === 'BEL' ||
    seedStock.symbol === 'JSWSTEEL' ||
    seedStock.symbol === 'TATAMOTORS';
  const anchorMinRatio = isExtendedProfile ? 0.34 : 0.58;
  const anchorSpanRatio = isExtendedProfile ? 0.14 : 0.22;
  const obTargetIndex = Math.min(
    candleCount - 6,
    Math.max(14, Math.floor(candleCount * (anchorMinRatio + rng() * anchorSpanRatio)))
  );

  const candles: Candle[] = [];
  let price = openPrice;
  const stepVolatility = normalMove * 0.12;

  for (let i = 0; i < candleCount; i++) {
    const o = roundTick(price);
    let body = 0;

    // Morning opening range chop (0..10)
    if (i < 10) {
      body = (rng() - 0.5) * stepVolatility * 1.3;
    } else if (i === obTargetIndex) {
      // Last opposite candle before structural displacement!
      body = isBull
        ? -Math.max(stepVolatility * 0.9, normalMove * 0.12)
        : Math.max(stepVolatility * 0.9, normalMove * 0.12);
    } else if (i >= obTargetIndex + 1 && i <= obTargetIndex + 3) {
      // Impulsive displacement breaking structure (BOS)
      const impulse = normalMove * (0.2 + rng() * 0.11);
      body = isBull ? impulse : -impulse;
    } else if (!isExtendedProfile && i > obTargetIndex + 3 && i <= obTargetIndex + 6) {
      // Controlled pullback/retest toward the 5m OB edge (Z)
      const retrace = normalMove * (0.09 + rng() * 0.05);
      body = isBull ? -retrace : retrace;
    } else if (!isExtendedProfile && i > obTargetIndex + 6) {
      // Measured continuation off the retested OB zone
      const drift = (effectiveBias / TOTAL_SESSION_CANDLES) * normalMove * 0.65;
      const noise = (rng() - 0.5) * stepVolatility * 0.55;
      body = drift + noise;
    } else {
      // Pre-OB trend build-up or extended runner
      const driftMult = isExtendedProfile ? 1.28 : 1.02;
      const drift = (effectiveBias / TOTAL_SESSION_CANDLES) * normalMove * driftMult;
      const noise = (rng() - 0.48) * stepVolatility * 0.85;
      body = drift + noise;
    }

    const c = roundTick(Math.max(openPrice * 0.88, o + body));
    const upperWick = roundTick(rng() * stepVolatility * 0.55);
    const lowerWick = roundTick(rng() * stepVolatility * 0.55);
    const h = roundTick(Math.max(o, c) + upperWick);
    const l = roundTick(Math.min(o, c) - lowerWick);

    // Volume spikes during opening (0..5) and during BOS displacement
    const baseVol = seedStock.liquidityScore * 1200;
    const volMult =
      i < 4
        ? 2.2
        : i >= obTargetIndex + 1 && i <= obTargetIndex + 3
        ? 2.8
        : 0.65 + rng() * 0.8;

    candles.push({
      index: i,
      time: formatCandleTime(i),
      open: o,
      high: h,
      low: l,
      close: c,
      volume: Math.round(baseVol * volMult),
    });

    price = c;
  }

  return { candles, prevClose };
}

function detectOrderBlock(
  candles: Candle[],
  isBull: boolean
): OrderBlockZone {
  const n = candles.length;
  const completedCount = Math.max(6, n - 1);

  let bestObIndex = Math.max(2, completedCount - 10);
  let bestScore = -Infinity;
  let bosIndex = Math.min(completedCount - 1, bestObIndex + 2);
  let bosLevel = isBull ? candles[bestObIndex].high : candles[bestObIndex].low;

  // Scan completed candles for the strongest opposite candle followed by a 2-3 candle BOS displacement
  for (let i = 4; i < completedCount - 3; i++) {
    const c = candles[i];
    const isOpposite = isBull ? c.close < c.open : c.close > c.open;
    if (!isOpposite) continue;

    // Look ahead 1..3 candles for impulsive displacement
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

    // Check prior swing high/low broken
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

  // Untouched liquidity pool (session extreme or major swing)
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

  // Build progressive intraday step zones (S3, S2, OB/Z, R1, R2 for bullish; R3, R2, OB/Z, S1, S2 for bearish)
  const stepZones: PriceZoneBand[] = [];
  const earlyIdx = Math.max(2, Math.floor(bestObIndex * 0.3));
  const midIdx = Math.max(earlyIdx + 3, Math.floor(bestObIndex * 0.65));
  const earlyCandle = candles[Math.min(earlyIdx, candles.length - 1)];
  const midCandle = candles[Math.min(midIdx, candles.length - 1)];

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
      label: `OB ${obLow.toFixed(1)}–${obHigh.toFixed(1)}`,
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
      label: `OB ${obLow.toFixed(1)}–${obHigh.toFixed(1)}`,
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

export function buildMarketSnapshot(
  candleCount = 60,
  tickStep = 0
): {
  bullishBoard: StockSetup[];
  bearishBoard: StockSetup[];
  allStocks: StockSetup[];
  sectorFlow: SectorFlowItem[];
} {
  const rawSetups: StockSetup[] = FNO_UNIVERSE.map((seed, idx) => {
    // Subtle deterministic micro-tick jitter per 1m refresh so rankings feel alive
    const tickWave =
      tickStep === 0
        ? 0
        : Math.sin(tickStep * 0.7 + idx * 1.3) * 0.14 +
          Math.cos(tickStep * 0.35 + idx) * 0.08;

    const { candles, prevClose } = generateSessionCandles(
      seed,
      tickWave,
      candleCount
    );

    const openPrice = candles[0].open;
    const lastCandle = candles[candles.length - 1];
    const ltp = lastCandle.close;
    const pointsChange = roundTick(ltp - prevClose);
    const pctChange = ((ltp - prevClose) / prevClose) * 100;
    const intradayPct = ((ltp - openPrice) / openPrice) * 100;
    const normalMove = openPrice * (seed.atrPct / 100);
    const strength = (ltp - openPrice) / Math.max(0.1, normalMove);
    const isBull = strength >= 0;

    const orderBlock = detectOrderBlock(candles, isBull);

    // Compute running VWAP series & strength trajectory across session candles
    let pvSum = 0;
    let vSum = 0;
    const vwapSeries: number[] = [];
    const strengthSeries: number[] = [];
    for (const c of candles) {
      const typical = (c.high + c.low + c.close) / 3;
      pvSum += typical * c.volume;
      vSum += c.volume;
      vwapSeries.push(roundTick(pvSum / Math.max(1, vSum)));
      strengthSeries.push(
        Number(((c.close - openPrice) / Math.max(0.1, normalMove)).toFixed(3))
      );
    }
    const vwap = vwapSeries[vwapSeries.length - 1] ?? ltp;
    const aboveVwap = ltp >= vwap;

    const side =
      strength >= 0.35 ? 'bullish' : strength <= -0.35 ? 'bearish' : 'neutral';

    const distanceToZPct = ((ltp - orderBlock.zLevel) / ltp) * 100;
    const oiChangePct = Number(
      (strength * 4.6 + ((idx % 5) - 2) * 0.9).toFixed(1)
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
      (strength * (seed.liquidityScore / 45) * 0.92).toFixed(2)
    );

    const rawConviction = Math.round(
      Math.min(
        99,
        Math.max(
          54,
          62 +
            Math.min(22, Math.abs(strength) * 11) +
            (seed.liquidityScore - 75) * 0.35 +
            (aboveVwap === isBull ? 5 : -4)
        )
      )
    );
    const convictionDots =
      rawConviction >= 92
        ? 5
        : rawConviction >= 84
        ? 4
        : rawConviction >= 74
        ? 3
        : rawConviction >= 64
        ? 2
        : 1;

    return {
      symbol: seed.symbol,
      name: seed.name,
      sector: seed.sector,
      lotSize: seed.lotSize,
      prevClose,
      openPrice,
      ltp,
      pointsChange,
      pctChange,
      intradayPct,
      normalMove,
      strength,
      absStrength: Math.abs(strength),
      strengthSeries,
      liquidityScore: seed.liquidityScore,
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
      eventRisk: seed.eventRisk,
      candles,
      vwapSeries,
      orderBlock,
      distanceToZPct,
      vwap,
      aboveVwap,
    };
  });

  // Partition into Bullish and Bearish boards and rank
  const bullishBoard = rawSetups
    .filter((s) => s.side === 'bullish')
    .sort((a, b) => b.strength - a.strength);

  const bearishBoard = rawSetups
    .filter((s) => s.side === 'bearish')
    .sort((a, b) => a.strength - b.strength);

  const applyBoardRankingAndPickRules = (board: StockSetup[]) => {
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
      let reason = 'Valid OB · Below Top-3 Cut';

      if (stock.eventRisk) {
        status = 'SKIP';
        reason = `Event Risk (${stock.eventRisk})`;
      } else if (Math.abs(stock.distanceToZPct) > 2.4) {
        status = 'SKIP';
        reason = 'Extended from Z (>2.4%)';
      } else {
        const secCount = sectorPickCount[stock.sector] || 0;
        if (secCount >= 2) {
          status = 'SKIP';
          reason = 'Sector Cap (2/2 Max)';
        } else if (totalPicks < 3) {
          status = 'PICK';
          reason = 'Top Rank · Clean 5m OB · Sector Cap OK';
          sectorPickCount[stock.sector] = secCount + 1;
          totalPicks += 1;
        }
      }

      stock.ruleStatus = status;
      stock.ruleReason = reason;
    });
  };

  applyBoardRankingAndPickRules(bullishBoard);
  applyBoardRankingAndPickRules(bearishBoard);

  // Neutral stocks keep rank 0
  rawSetups
    .filter((s) => s.side === 'neutral')
    .forEach((s) => {
      s.ruleStatus = 'SKIP';
      s.ruleReason = 'Low Directional Strength';
    });

  // Compute Sector Flow
  const sectorMap = new Map<string, StockSetup[]>();
  for (const s of rawSetups) {
    const list = sectorMap.get(s.sector) || [];
    list.push(s);
    sectorMap.set(s.sector, list);
  }

  const sectorFlow: SectorFlowItem[] = Array.from(sectorMap.entries())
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

  return {
    bullishBoard,
    bearishBoard,
    allStocks: rawSetups,
    sectorFlow,
  };
}

export interface SpectrumDot {
  stock: StockSetup;
  bucketIndex: number; // 0..32 along -4%..+4%
  stackIndex: number; // vertical index within bucket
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

export const DEFAULT_JOURNAL_ENTRIES: JournalEntry[] = [
  {
    id: 'j-101',
    fromDate: '2026-12-14',
    toDate: '2026-12-14',
    symbol: 'HAL',
    side: 'LONG',
    qty: 150,
    entryPrice: 4412.5,
    exitPrice: 4478.0,
    zLevel: 4410.0,
    stopLevel: 4388.0,
    setupTag: 'Bullish PICK · 5m OB',
    followedRules: true,
    notes: 'Clean pullback into Z after 09:45 BOS. Exited near liquidity sweep.',
    createdAt: '2026-12-14T10:12:00Z',
  },
  {
    id: 'j-102',
    fromDate: '2026-12-14',
    toDate: '2026-12-14',
    symbol: 'VEDL',
    side: 'SHORT',
    qty: 1150,
    entryPrice: 472.4,
    exitPrice: 466.1,
    zLevel: 472.5,
    stopLevel: 475.2,
    setupTag: 'Bearish PICK · 5m OB',
    followedRules: true,
    notes: 'Metals sector #1 laggard. Held below R1 with strong OI buildup.',
    createdAt: '2026-12-14T11:24:00Z',
  },
  {
    id: 'j-103',
    fromDate: '2026-12-15',
    toDate: '2026-12-15',
    symbol: 'INFY',
    side: 'SHORT',
    qty: 400,
    entryPrice: 1924.0,
    exitPrice: 1931.5,
    zLevel: 1922.0,
    stopLevel: 1931.0,
    setupTag: 'Sector Flow Continuation',
    followedRules: false,
    notes: 'Entered late while IT was stabilizing; stopped out just above R1.',
    createdAt: '2026-12-15T13:05:00Z',
  },
  {
    id: 'j-104',
    fromDate: '2026-12-15',
    toDate: '2026-12-16',
    symbol: 'BAJFINANCE',
    side: 'LONG',
    qty: 125,
    entryPrice: 6882.0,
    exitPrice: 6968.0,
    zLevel: 6880.0,
    stopLevel: 6846.0,
    setupTag: 'Bullish PICK · 5m OB',
    followedRules: true,
    notes: 'BTST swing from 5m OB base; Banking & Finance topped Sector Flow.',
    createdAt: '2026-12-16T04:15:00Z',
  },
  {
    id: 'j-105',
    fromDate: '2026-12-11',
    toDate: '2026-12-11',
    symbol: 'RELIANCE',
    side: 'LONG',
    qty: 500,
    entryPrice: 1281.0,
    exitPrice: 1295.4,
    zLevel: 1280.5,
    stopLevel: 1274.0,
    setupTag: 'Liquidity Sweep + OB',
    followedRules: true,
    notes: 'Swept morning low then displaced through VWAP.',
    createdAt: '2026-12-11T09:55:00Z',
  },
  {
    id: 'j-106',
    fromDate: '2026-12-09',
    toDate: '2026-12-09',
    symbol: 'TATASTEEL',
    side: 'SHORT',
    qty: 5500,
    entryPrice: 148.2,
    exitPrice: 146.5,
    zLevel: 148.3,
    stopLevel: 149.1,
    setupTag: 'Bearish PICK · 5m OB',
    followedRules: true,
    notes: 'Clean 1:2R on Metals weakness.',
    createdAt: '2026-12-09T06:40:00Z',
  },
];
