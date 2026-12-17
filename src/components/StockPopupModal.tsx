import React, { useMemo, useState } from 'react';
import { BookOpen, Calculator, Layers, X } from 'lucide-react';
import { StockSetup } from '../types/market';

interface StockPopupModalProps {
  stock: StockSetup | null;
  marketState?: 'LIVE' | 'OFF';
  onClose: () => void;
  onLogToJournal: (stock: StockSetup) => void;
}

const formatPrice = (val: number) =>
  val.toLocaleString('en-IN', {
    minimumFractionDigits: val < 500 ? 2 : 1,
    maximumFractionDigits: val < 500 ? 2 : 1,
  });

const getMonogram = (symbol: string) =>
  symbol.replace(/[^A-Z]/g, '').slice(0, 2) || symbol.slice(0, 2);

const formatCrores = (val?: number) => {
  if (!val || !Number.isFinite(val)) return '—';
  const cr = val / 1e7;
  if (cr >= 1000) return `₹${Math.round(cr).toLocaleString('en-IN')} Cr`;
  return `₹${cr.toFixed(1)} Cr`;
};

const getTechRatingLabel = (score?: number) => {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 'Neutral';
  if (score >= 0.5) return 'Strong Buy';
  if (score >= 0.1) return 'Buy';
  if (score <= -0.5) return 'Strong Sell';
  if (score <= -0.1) return 'Sell';
  return 'Neutral';
};

export const StockPopupModal: React.FC<StockPopupModalProps> = ({
  stock,
  marketState = 'LIVE',
  onClose,
  onLogToJournal,
}) => {
  const [showOB, setShowOB] = useState(true);
  const [showZS1, setShowZS1] = useState(true);
  const [showLiq, setShowLiq] = useState(true);
  const [showBOS, setShowBOS] = useState(true);
  const [showVwap, setShowVwap] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const [capital, setCapital] = useState(500000);
  const [riskPct, setRiskPct] = useState(1.0);

  const chartGeometry = useMemo(() => {
    if (!stock) return null;
    const candles = stock.candles;
    const ob = stock.orderBlock;

    let minP = Math.min(
      ...candles.map((c) => c.low),
      ob.invalidationLevel,
      ob.obLow,
      ob.liquidityLevel,
      ob.target1Level,
      ob.target2Level,
      ...ob.stepZones.map((z) => z.low)
    );
    let maxP = Math.max(
      ...candles.map((c) => c.high),
      ob.invalidationLevel,
      ob.obHigh,
      ob.liquidityLevel,
      ob.target1Level,
      ob.target2Level,
      ...ob.stepZones.map((z) => z.high)
    );
    const pad = (maxP - minP) * 0.08 || 1;
    minP -= pad;
    maxP += pad;

    const maxVol = Math.max(...candles.map((c) => c.volume), 1);

    return { minP, maxP, maxVol, candles };
  }, [stock]);

  if (!stock || !chartGeometry) return null;

  const isBull = stock.orderBlock.side === 'bullish';
  const ob = stock.orderBlock;
  const invLabel = ob.invalidationLabel;
  const targetPrefix = isBull ? 'R' : 'S';

  // Sizing math
  const riskAmount = capital * (riskPct / 100);
  const riskPerShare = Math.max(0.05, ob.riskPerShare);
  const recShares = Math.max(1, Math.floor(riskAmount / riskPerShare));
  const recLots = Math.max(0, Math.round(recShares / stock.lotSize));

  // SVG dimensions
  const W = 820;
  const H = 400;
  const padL = 16;
  const padR = 82;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const pricePlotH = plotH * 0.85;
  const volBaseY = padT + plotH;

  const { minP, maxP, maxVol, candles } = chartGeometry;
  const n = candles.length;
  const xStep = plotW / Math.max(1, n);
  const candleW = Math.max(2.5, Math.min(8, xStep * 0.64));

  const xOf = (idx: number) => padL + idx * xStep + xStep / 2;
  const yOf = (p: number) =>
    padT + ((maxP - p) / Math.max(0.0001, maxP - minP)) * pricePlotH;

  const priceTicks = Array.from({ length: 5 }, (_, i) => {
    const frac = i / 4;
    return minP + (maxP - minP) * (1 - frac);
  });

  const activeCandle =
    hoverIdx !== null && candles[hoverIdx]
      ? candles[hoverIdx]
      : candles[candles.length - 1];

  const vwapPath = stock.vwapSeries
    .map((val, idx) => `${xOf(idx).toFixed(1)},${yOf(val).toFixed(1)}`)
    .join(' L ');

  // Header mini-sparkline
  const sparkCandles = candles.slice(-26);
  const spMin = Math.min(...sparkCandles.map((c) => c.close));
  const spMax = Math.max(...sparkCandles.map((c) => c.close));
  const spRange = Math.max(0.01, spMax - spMin);
  const sparkPath = sparkCandles
    .map((c, idx) => {
      const x = 2 + (idx / Math.max(1, sparkCandles.length - 1)) * 72;
      const y = 20 - ((c.close - spMin) / spRange) * 16;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' L ');

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.floor((relX - padL) / xStep);
    if (idx >= 0 && idx < n) {
      setHoverIdx(idx);
    } else {
      setHoverIdx(null);
    }
  };

  const ruleText =
    stock.ruleStatus === 'PICK'
      ? `PICK · ${isBull ? 'BULLISH' : 'BEARISH'} #${stock.boardRank}`
      : `${stock.ruleStatus} · ${stock.ruleReason}`;

  const lastCandle = candles[candles.length - 1];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${stock.symbol} BullsEye analysis`}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                    isBull
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {getMonogram(stock.symbol)}
                </div>
                <div>
                  <h2 className="text-base font-display font-bold text-slate-900 dark:text-white leading-tight">
                    {stock.symbol}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stock.name} · {stock.sector}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <svg viewBox="0 0 76 24" className="w-20 h-6 hidden sm:block">
                  <path
                    d={`M ${sparkPath}`}
                    fill="none"
                    stroke={isBull ? '#10B981' : '#F43F5E'}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                  />
                </svg>

                <div className="text-right font-mono tabular-nums">
                  <div className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                    <span className="text-[10px] font-medium text-slate-400 mr-1.5">
                      {marketState === 'OFF' ? 'CLOSE' : 'LTP'}
                    </span>
                    ₹{formatPrice(stock.ltp)}
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      stock.pctChange >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {stock.pctChange >= 0 ? '+' : ''}
                    {stock.pctChange.toFixed(2)}% · {stock.pointsChange >= 0 ? '+' : ''}
                    {stock.pointsChange.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* 10-Field Telemetry Grid */}
            <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1.5 text-[11px] font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">RANK</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  p{stock.percentile.toFixed(1)} · #{stock.boardRank}/{stock.boardTotal}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">CONV</span>
                <span className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <span>{stock.conviction}</span>
                  <span className="inline-flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((dot) => (
                      <span
                        key={dot}
                        className={`w-1.5 h-1.5 rounded-full ${
                          dot <= stock.convictionDots
                            ? isBull
                              ? 'bg-emerald-500'
                              : 'bg-rose-500'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                    ))}
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">OI</span>
                <span
                  className={
                    isBull
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-rose-600 dark:text-rose-400 font-medium'
                  }
                >
                  {stock.oiChangePct >= 0 ? '+' : ''}
                  {stock.oiChangePct}% · {stock.oiLabel}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Δ</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {stock.deltaLakhs >= 0 ? '+' : ''}
                  {stock.deltaLakhs.toFixed(2)}L ·{' '}
                  <span
                    className={
                      stock.aboveVwap
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {stock.aboveVwap ? '▲ above VWAP' : '▼ below VWAP'}
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">VWAP</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  {formatPrice(stock.vwap)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">BULLSEYE</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  {formatPrice(ob.obLow)}–{formatPrice(ob.obHigh)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Z / {invLabel}
                </span>
                <span className="font-semibold">
                  <span className="text-slate-900 dark:text-white">
                    {formatPrice(ob.zLevel)}
                  </span>
                  <span className="text-slate-400 mx-1">·</span>
                  <span className="text-amber-600 dark:text-amber-400">
                    {formatPrice(ob.invalidationLevel)}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  {targetPrefix}1 / {targetPrefix}2
                </span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  {formatPrice(ob.target1Level)} · {formatPrice(ob.target2Level)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">R:R</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  1:{ob.rrRatio.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">RULE</span>
                <span
                  className={`font-semibold ${
                    stock.ruleStatus === 'PICK'
                      ? isBull
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {ruleText}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close chart modal"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Interactive 5m BullsEye & Step-Zone Chart */}
          <div className="lg:col-span-8 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            {/* Layer Toggles & Crosshair OHLCV Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
                  5m · {activeCandle.time} IST
                </span>
                <span>O {formatPrice(activeCandle.open)}</span>
                <span>H {formatPrice(activeCandle.high)}</span>
                <span>L {formatPrice(activeCandle.low)}</span>
                <span>C {formatPrice(activeCandle.close)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <Layers className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
                {[
                  { label: 'BullsEye Zones', active: showOB, toggle: () => setShowOB((v) => !v) },
                  { label: `Z / ${invLabel}`, active: showZS1, toggle: () => setShowZS1((v) => !v) },
                  { label: 'BOS', active: showBOS, toggle: () => setShowBOS((v) => !v) },
                  { label: 'LIQ', active: showLiq, toggle: () => setShowLiq((v) => !v) },
                  { label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v) },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={btn.toggle}
                    className={`px-2 py-1 rounded border font-medium transition-colors ${
                      btn.active
                        ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/50'
                        : 'bg-slate-50 dark:bg-[#070B10] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* SVG Candlestick Chart */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] overflow-hidden">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto block select-none cursor-crosshair"
                onMouseMove={handleSvgMouseMove}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {/* Horizontal Price Grid */}
                {priceTicks.map((p, idx) => {
                  const y = yOf(p);
                  return (
                    <g key={idx}>
                      <line
                        x1={padL}
                        x2={W - padR}
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        className="text-slate-200 dark:text-slate-800/70"
                        strokeWidth={1}
                      />
                      <text
                        x={W - padR + 6}
                        y={y + 3}
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {formatPrice(p)}
                      </text>
                    </g>
                  );
                })}

                {/* Progressive Step Order Block & Support/Resistance Zones */}
                {showOB &&
                  ob.stepZones.map((zone, zIdx) => {
                    const zx = Math.max(padL, xOf(zone.candleIndex) - candleW / 2);
                    const zw = Math.max(18, W - padR - zx);
                    const zy = yOf(zone.high);
                    const zh = Math.max(5, yOf(zone.low) - zy);
                    const isPrimaryOb = zone.kind === 'ob';
                    const fill = isBull
                      ? isPrimaryOb
                        ? 'rgba(16, 185, 129, 0.22)'
                        : 'rgba(16, 185, 129, 0.11)'
                      : isPrimaryOb
                      ? 'rgba(244, 63, 94, 0.22)'
                      : 'rgba(244, 63, 94, 0.11)';
                    const stroke = isBull
                      ? isPrimaryOb
                        ? 'rgba(16, 185, 129, 0.72)'
                        : 'rgba(16, 185, 129, 0.38)'
                      : isPrimaryOb
                      ? 'rgba(244, 63, 94, 0.72)'
                      : 'rgba(244, 63, 94, 0.38)';
                    const labelOutsideLeft = zx > padL + 115;

                    return (
                      <g key={`sz-${zIdx}`}>
                        <rect
                          x={zx}
                          y={zy}
                          width={zw}
                          height={zh}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={isPrimaryOb ? 1.1 : 0.8}
                        />
                        <text
                          x={labelOutsideLeft ? zx - 6 : zx + 4}
                          y={
                            labelOutsideLeft
                              ? zy + zh / 2 + 3
                              : zy + zh + 10
                          }
                          textAnchor={labelOutsideLeft ? 'end' : 'start'}
                          className={`text-[9px] font-mono font-semibold ${
                            isBull ? 'fill-emerald-500' : 'fill-rose-500'
                          }`}
                        >
                          {zone.label}
                        </text>
                      </g>
                    );
                  })}

                {/* R1/R2 or S1/S2 Target Lines */}
                {showZS1 && (
                  <>
                    <line
                      x1={xOf(ob.obCandleIndex)}
                      x2={W - padR}
                      y1={yOf(ob.target1Level)}
                      y2={yOf(ob.target1Level)}
                      stroke={isBull ? '#10B981' : '#F43F5E'}
                      strokeOpacity={0.55}
                      strokeWidth={1}
                    />
                    <text
                      x={W - padR - 4}
                      y={yOf(ob.target1Level) - 3}
                      textAnchor="end"
                      className={`text-[9px] font-mono font-semibold ${
                        isBull ? 'fill-emerald-500' : 'fill-rose-500'
                      }`}
                    >
                      {targetPrefix}1 {formatPrice(ob.target1Level)}
                    </text>

                    <line
                      x1={xOf(ob.obCandleIndex)}
                      x2={W - padR}
                      y1={yOf(ob.target2Level)}
                      y2={yOf(ob.target2Level)}
                      stroke={isBull ? '#10B981' : '#F43F5E'}
                      strokeOpacity={0.45}
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <text
                      x={W - padR - 4}
                      y={yOf(ob.target2Level) - 3}
                      textAnchor="end"
                      className={`text-[9px] font-mono font-semibold ${
                        isBull ? 'fill-emerald-500' : 'fill-rose-500'
                      }`}
                    >
                      {targetPrefix}2 {formatPrice(ob.target2Level)}
                    </text>
                  </>
                )}

                {/* Running VWAP Curve */}
                {showVwap && (
                  <path
                    d={`M ${vwapPath}`}
                    fill="none"
                    stroke="#38BDF8"
                    strokeDasharray="3 3"
                    strokeWidth={1.3}
                    strokeOpacity={0.85}
                  />
                )}

                {/* Break of Structure (BOS) */}
                {showBOS && (
                  <g>
                    <line
                      x1={xOf(Math.max(0, ob.obCandleIndex - 5))}
                      x2={xOf(ob.bosCandleIndex)}
                      y1={yOf(ob.bosLevel)}
                      y2={yOf(ob.bosLevel)}
                      stroke="#F59E0B"
                      strokeDasharray="4 3"
                      strokeWidth={1.2}
                    />
                    <text
                      x={xOf(ob.bosCandleIndex) + 4}
                      y={yOf(ob.bosLevel) + 3}
                      className="fill-amber-500 text-[9px] font-mono font-semibold"
                    >
                      BOS
                    </text>
                  </g>
                )}

                {/* Liquidity Target Line */}
                {showLiq && (
                  <g>
                    <line
                      x1={padL}
                      x2={W - padR}
                      y1={yOf(ob.liquidityLevel)}
                      y2={yOf(ob.liquidityLevel)}
                      stroke="#A855F7"
                      strokeDasharray="2 3"
                      strokeWidth={1.2}
                    />
                    <rect
                      x={W - padR + 2}
                      y={yOf(ob.liquidityLevel) - 8}
                      width={76}
                      height={16}
                      rx={3}
                      fill="#7E22CE"
                    />
                    <text
                      x={W - padR + 6}
                      y={yOf(ob.liquidityLevel) + 3}
                      className="fill-white text-[9px] font-mono font-semibold"
                    >
                      LIQ {formatPrice(ob.liquidityLevel)}
                    </text>
                  </g>
                )}

                {/* Volume Histogram */}
                {candles.map((c, idx) => {
                  const vh = (c.volume / maxVol) * (plotH * 0.13);
                  const up = c.close >= c.open;
                  return (
                    <rect
                      key={`v-${idx}`}
                      x={xOf(idx) - candleW / 2}
                      y={volBaseY - vh}
                      width={candleW}
                      height={vh}
                      fill={up ? 'rgba(16,185,129,0.2)' : 'rgba(244,63,94,0.2)'}
                    />
                  );
                })}

                {/* Candlesticks */}
                {candles.map((c, idx) => {
                  const x = xOf(idx);
                  const up = c.close >= c.open;
                  const bodyTop = yOf(Math.max(c.open, c.close));
                  const bodyBot = yOf(Math.min(c.open, c.close));
                  const bodyH = Math.max(1.5, bodyBot - bodyTop);
                  const isObCandle = idx === ob.obCandleIndex;
                  const color = up ? '#10B981' : '#F43F5E';

                  return (
                    <g key={idx}>
                      <line
                        x1={x}
                        x2={x}
                        y1={yOf(c.high)}
                        y2={yOf(c.low)}
                        stroke={color}
                        strokeWidth={1.1}
                      />
                      <rect
                        x={x - candleW / 2}
                        y={bodyTop}
                        width={candleW}
                        height={bodyH}
                        fill={color}
                        stroke={isObCandle ? '#FBBF24' : 'none'}
                        strokeWidth={isObCandle ? 1.5 : 0}
                      />
                    </g>
                  );
                })}

                {/* Live Price Ring Marker on Last Candle */}
                <circle
                  cx={xOf(n - 1)}
                  cy={yOf(lastCandle.close)}
                  r={6.5}
                  fill="none"
                  stroke={isBull ? '#10B981' : '#F43F5E'}
                  strokeWidth={1.4}
                  strokeOpacity={0.7}
                />
                <circle
                  cx={xOf(n - 1)}
                  cy={yOf(lastCandle.close)}
                  r={2.8}
                  fill={isBull ? '#10B981' : '#F43F5E'}
                />

                {/* Z & S1/R1 Lines originating cleanly from the OB candle */}
                {showZS1 && (
                  <>
                    <line
                      x1={Math.max(padL, xOf(ob.obCandleIndex) - candleW / 2)}
                      x2={W - padR}
                      y1={yOf(ob.zLevel)}
                      y2={yOf(ob.zLevel)}
                      stroke={isBull ? '#10B981' : '#F43F5E'}
                      strokeWidth={1.5}
                    />
                    <rect
                      x={W - padR + 2}
                      y={yOf(ob.zLevel) - 8}
                      width={76}
                      height={16}
                      rx={3}
                      fill={isBull ? '#059669' : '#E11D48'}
                    />
                    <text
                      x={W - padR + 6}
                      y={yOf(ob.zLevel) + 3}
                      className="fill-white text-[9px] font-mono font-semibold"
                    >
                      Z {formatPrice(ob.zLevel)}
                    </text>

                    <line
                      x1={Math.max(padL, xOf(ob.obCandleIndex) - candleW / 2)}
                      x2={W - padR}
                      y1={yOf(ob.invalidationLevel)}
                      y2={yOf(ob.invalidationLevel)}
                      stroke="#F59E0B"
                      strokeDasharray="5 3"
                      strokeWidth={1.3}
                    />
                    <rect
                      x={W - padR + 2}
                      y={yOf(ob.invalidationLevel) - 8}
                      width={76}
                      height={16}
                      rx={3}
                      fill="#D97706"
                    />
                    <text
                      x={W - padR + 6}
                      y={yOf(ob.invalidationLevel) + 3}
                      className="fill-white text-[9px] font-mono font-semibold"
                    >
                      {invLabel} {formatPrice(ob.invalidationLevel)}
                    </text>
                  </>
                )}

                {/* X-Axis Timestamps */}
                {candles
                  .filter((_, idx) => (idx % 12 === 0 && n - 1 - idx >= 6) || idx === n - 1)
                  .map((c) => (
                    <text
                      key={`t-${c.index}`}
                      x={xOf(c.index)}
                      y={H - 8}
                      textAnchor="middle"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      {c.time}
                    </text>
                  ))}

                {/* Crosshair Overlay */}
                {hoverIdx !== null && candles[hoverIdx] && (
                  <g>
                    <line
                      x1={xOf(hoverIdx)}
                      x2={xOf(hoverIdx)}
                      y1={padT}
                      y2={volBaseY}
                      stroke="#94A3B8"
                      strokeDasharray="2 2"
                      strokeWidth={1}
                    />
                    <line
                      x1={padL}
                      x2={W - padR}
                      y1={yOf(candles[hoverIdx].close)}
                      y2={yOf(candles[hoverIdx].close)}
                      stroke="#94A3B8"
                      strokeDasharray="2 2"
                      strokeWidth={1}
                    />
                  </g>
                )}
              </svg>
            </div>
          </div>

          {/* Right: Position Sizing Calculator & Journal CTA */}
          <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                  <Calculator className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Position Size & R:R Calculator</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 mb-3">
                  <div>
                    <label
                      htmlFor="modal-capital"
                      className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Capital (₹)
                    </label>
                    <input
                      id="modal-capital"
                      type="number"
                      min={10000}
                      step={25000}
                      value={capital}
                      onChange={(e) => setCapital(Math.max(1000, Number(e.target.value)))}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-risk"
                      className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Risk (%)
                    </label>
                    <input
                      id="modal-risk"
                      type="number"
                      min={0.25}
                      max={5}
                      step={0.25}
                      value={riskPct}
                      onChange={(e) => setRiskPct(Math.max(0.1, Number(e.target.value)))}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#070B10] rounded-lg p-3.5 border border-slate-200/80 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Max Risk</span>
                    <span className="text-slate-900 dark:text-white font-semibold">
                      ₹{Math.round(riskAmount).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Risk / Share</span>
                    <span className="text-slate-900 dark:text-white">
                      ₹{formatPrice(riskPerShare)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Qty / F&O Lots</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      {recShares} sh ({recLots} lots · {stock.lotSize}/lot)
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      Target 1 ({targetPrefix}1)
                    </span>
                    <span className="text-slate-900 dark:text-slate-100">
                      ₹{formatPrice(ob.target1Level)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      Target 2 ({targetPrefix}2)
                    </span>
                    <span className="text-slate-900 dark:text-slate-100">
                      ₹{formatPrice(ob.target2Level)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Zone <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">Z</span> marks the {ob.obTime} IST 5m BullsEye edge. Structure invalidates beyond{' '}
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                  {invLabel} ₹{formatPrice(ob.invalidationLevel)}
                </span>
                .
              </div>

              {/* NSE & TradingView Fundamentals */}
              <div className="space-y-1.5 text-[11px] font-mono tabular-nums bg-slate-50 dark:bg-[#070B10] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold mb-1">
                  {marketState === 'OFF' ? 'Closing Market Details' : 'Live Market Details'}
                </div>
                {stock.industry && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Industry</span>
                    <span className="text-slate-900 dark:text-slate-100 truncate max-w-[190px] text-right">
                      {stock.industry}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Day Range</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    ₹{formatPrice(stock.dayLow)} – ₹{formatPrice(stock.dayHigh)}
                  </span>
                </div>
                {stock.low52W && stock.high52W && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">52W Range</span>
                    <span className="text-slate-900 dark:text-slate-100">
                      ₹{formatPrice(stock.low52W)} – ₹{formatPrice(stock.high52W)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Vol / RVOL</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {(stock.volume / 1e5).toFixed(1)}L
                    {stock.relativeVolume ? ` · ${stock.relativeVolume.toFixed(2)}x` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Turnover</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {formatCrores(stock.valueTraded)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Market Cap</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {formatCrores(stock.marketCap)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Tech Rating</span>
                  <span
                    className={`font-semibold ${
                      (stock.techRating ?? 0) >= 0.1
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : (stock.techRating ?? 0) <= -0.1
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {getTechRatingLabel(stock.techRating)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onLogToJournal(stock)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>Log Setup to Trading Journal</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
