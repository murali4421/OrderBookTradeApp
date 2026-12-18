import React, { useMemo, useState } from 'react';
import { SectorFlowItem, StockSetup } from '../types/market';
import { buildSpectrumStacks } from '../data/fnoUniverse';

interface MarketXRayViewProps {
  allStocks: StockSetup[];
  sectorFlow?: SectorFlowItem[];
  sectors: string[];
  marketState?: 'LIVE' | 'OFF';
  onSelectStock: (stock: StockSetup) => void;
}

export const MarketXRayView: React.FC<MarketXRayViewProps> = ({
  allStocks,
  sectorFlow,
  sectors,
  marketState = 'LIVE',
  onSelectStock,
}) => {
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [hovered, setHovered] = useState<StockSetup | null>(null);

  const visibleStocks = useMemo(
    () =>
      sectorFilter === 'ALL'
        ? allStocks
        : allStocks.filter((s) => s.sector === sectorFilter),
    [allStocks, sectorFilter]
  );

  const computedSectorFlow = useMemo(() => {
    if (sectorFlow && sectorFlow.length > 0) return sectorFlow;
    const map = new Map<string, StockSetup[]>();
    for (const s of allStocks) {
      const list = map.get(s.sector) || [];
      list.push(s);
      map.set(s.sector, list);
    }
    return Array.from(map.entries())
      .map(([sector, items]) => {
        const avgStrength =
          items.reduce((acc, i) => acc + i.strength, 0) / items.length;
        const avgPctChange =
          items.reduce((acc, i) => acc + i.pctChange, 0) / items.length;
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
  }, [allStocks, sectorFlow]);

  const spectrumSample = useMemo(() => {
    if (allStocks.length <= 180) return allStocks;
    const sorted = [...allStocks].sort((a, b) => b.absStrength - a.absStrength);
    const bulls = sorted.filter((s) => s.side === 'bullish').slice(0, 90);
    const bears = sorted.filter((s) => s.side === 'bearish').slice(0, 90);
    return [...bulls, ...bears];
  }, [allStocks]);

  const spectrumDots = useMemo(
    () => buildSpectrumStacks(spectrumSample, 35, -4.0, 4.0),
    [spectrumSample]
  );

  const maxSideStack = useMemo(() => {
    let max = 1;
    for (const d of spectrumDots) {
      if (d.stackIndex + 1 > max) max = d.stackIndex + 1;
    }
    return max;
  }, [spectrumDots]);

  // SVG Spectrum dimensions
  const SW = 920;
  const SH = 276;
  const sPadL = 92;
  const sPadR = 92;
  const sPlotW = SW - sPadL - sPadR;
  const zeroY = SH / 2 + 2;
  const dotStepY = Math.min(13, (zeroY - 36) / Math.max(1, maxSideStack));

  // SVG Trajectory Flow dimensions
  const FW = 640;
  const FH = 320;
  const fPadL = 26;
  const fPadR = 88;
  const fPadT = 20;
  const fPadB = 26;
  const fPlotW = FW - fPadL - fPadR;
  const fPlotH = FH - fPadT - fPadB;

  const yOfStrength = (str: number) => {
    const clamped = Math.max(-2.8, Math.min(2.8, str));
    return fPadT + ((2.8 - clamped) / 5.6) * fPlotH;
  };

  const sortedVisible = useMemo(() => {
    const sorted = [...visibleStocks].sort((a, b) => b.strength - a.strength);
    if (sorted.length <= 120) return sorted;
    return [...sorted.slice(0, 60), ...sorted.slice(-60)];
  }, [visibleStocks]);

  const bullCount = visibleStocks.filter((s) => s.side === 'bullish').length;
  const bearCount = visibleStocks.filter((s) => s.side === 'bearish').length;

  return (
    <div className="space-y-4">
      {/* Top: Whole-Market Spectrum Dot Map */}
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div>
            <h1 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Market X-Ray — Whole-Market India NSE Spectrum
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every {marketState === 'OFF' ? 'closing' : 'live'} NSE stock stacked by intraday % move · Bullish above zero, Bearish below zero, Strongest ringed · Click any dot to open 5m BullsEye chart
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 text-xs font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-[#00E599] font-semibold">
                ▲ {bullCount} Bullish
              </span>
              <span className="text-rose-600 dark:text-[#FF3B5C] font-semibold">
                ▼ {bearCount} Bearish
              </span>
            </div>

            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              aria-label="Filter Market X-Ray by sector"
              className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#05080D] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Sectors ({allStocks.length})</option>
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50 dark:bg-[#05080D] p-3">
          <div className="flex items-center justify-between text-xs font-mono mb-2 px-1">
            <span className="text-slate-500 dark:text-slate-400">
              {hovered
                ? `${hovered.symbol} (${hovered.sector}) · ₹${hovered.ltp.toFixed(1)} · ${hovered.pctChange >= 0 ? '+' : ''}${hovered.pctChange.toFixed(2)}% · Strength ${hovered.strength >= 0 ? '+' : ''}${hovered.strength.toFixed(2)}x`
                : 'Hover any stock dot to inspect · Outer-ringed nodes mark the strongest 3 setups per side'}
            </span>
          </div>

          <svg viewBox={`0 0 ${SW} ${SH}`} className="w-full h-auto block select-none">
            {/* Zero Horizontal & Vertical Axes */}
            <line
              x1={sPadL}
              x2={SW - sPadR}
              y1={zeroY}
              y2={zeroY}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeWidth={1.2}
            />
            <line
              x1={SW / 2}
              x2={SW / 2}
              y1={14}
              y2={SH - 22}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeDasharray="4 4"
              strokeWidth={1}
            />

            {/* Axis Labels cleanly placed in outer gutters */}
            <text x={SW - 10} y={zeroY - 16} textAnchor="end" className="fill-emerald-500 text-[11px] font-display font-semibold">
              Bullish ▲
            </text>
            <text x={10} y={zeroY + 26} className="fill-rose-500 text-[11px] font-display font-semibold">
              ▼ Bearish
            </text>
            <text x={SW / 2} y={SH - 6} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
              Choppy (0%)
            </text>
            <text x={sPadL - 12} y={zeroY + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
              -4%
            </text>
            <text x={SW - sPadR + 12} y={zeroY + 3} textAnchor="start" className="fill-slate-400 text-[9px] font-mono">
              +4%
            </text>

            {/* Stacked Spectrum Dots */}
            {spectrumDots.map(({ stock, bucketIndex, stackIndex, isStrongest }) => {
              const cx = sPadL + (bucketIndex / 34) * sPlotW;
              const isBull = stock.side === 'bullish';
              const isBear = stock.side === 'bearish';
              const cy = isBull
                ? zeroY - 13 - stackIndex * dotStepY
                : isBear
                ? zeroY + 13 + stackIndex * dotStepY
                : zeroY + (stackIndex % 2 === 0 ? -5 : 5);

              const inFilter =
                sectorFilter === 'ALL' || stock.sector === sectorFilter;
              const isHovered = hovered?.symbol === stock.symbol;
              const fill = isBull ? '#00E599' : isBear ? '#FF3B5C' : '#64748B';

              return (
                <g
                  key={stock.symbol}
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(stock)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectStock(stock)}
                  opacity={inFilter ? 1 : 0.16}
                >
                  {isStrongest && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={8.5}
                      fill="none"
                      stroke={fill}
                      strokeWidth={1.3}
                      strokeOpacity={0.75}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 6 : isStrongest ? 4.8 : 3.9}
                    fill={fill}
                    stroke={isHovered ? '#FFFFFF' : 'none'}
                    strokeWidth={1.5}
                  />
                  {isHovered && (
                    <text
                      x={Math.max(sPadL + 28, Math.min(SW - sPadR - 28, cx))}
                      y={isBull ? Math.max(14, cy - 11) : Math.min(SH - 8, cy + 16)}
                      textAnchor="middle"
                      className="fill-slate-900 dark:fill-white text-[9px] font-mono font-semibold pointer-events-none"
                    >
                      {stock.symbol}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Bottom Split: Sector Flow Matrix + Intraday Trajectory Flow */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Sector Flow Segmented Matrix */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Sector Flow Matrix
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click a sector to isolate its intraday trajectories
              </p>
            </div>
            {sectorFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSectorFilter('ALL')}
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[420px] overflow-y-auto">
            {computedSectorFlow.map((sec) => {
              const isSelected = sectorFilter === sec.sector;
              const isBull = sec.avgStrength >= 0;
              const filledTicks = Math.min(
                10,
                Math.max(1, Math.round(Math.abs(sec.avgStrength) * 4.5))
              );
              return (
                <button
                  key={sec.sector}
                  type="button"
                  onClick={() =>
                    setSectorFilter(isSelected ? 'ALL' : sec.sector)
                  }
                  className={`w-full text-left px-4 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                    isSelected ? 'bg-emerald-500/[0.08]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-display font-semibold text-slate-900 dark:text-white">
                      {sec.sector}
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span
                        className={
                          sec.avgPctChange >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {sec.avgPctChange >= 0 ? '+' : ''}
                        {sec.avgPctChange.toFixed(2)}%
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 w-12 text-right">
                        {sec.bullishCount}B/{sec.bearishCount}S
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 10 }, (_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 flex-1 rounded-[1px] ${
                          idx < filledTicks
                            ? isBull
                              ? 'bg-emerald-500'
                              : 'bg-rose-500'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Intraday Strength Trajectories & Ranked Bar Stack */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] p-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Intraday Momentum Trajectories
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Normalized ATR strength from 09:15 Open · Click any path or bar to open 5m BullsEye chart
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <svg viewBox={`0 0 ${FW} ${FH}`} className="w-full h-auto block select-none">
              {[-2, -1, 0, 1, 2].map((lvl) => {
                const y = yOfStrength(lvl);
                return (
                  <g key={lvl}>
                    <line
                      x1={fPadL}
                      x2={FW - fPadR}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className={
                        lvl === 0
                          ? 'text-slate-300 dark:text-slate-700'
                          : 'text-slate-200/70 dark:text-slate-800/70'
                      }
                      strokeDasharray={lvl === 0 ? 'none' : '3 3'}
                      strokeWidth={lvl === 0 ? 1.2 : 0.8}
                    />
                    <text
                      x={fPadL - 4}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      {lvl > 0 ? `+${lvl}` : lvl}
                    </text>
                  </g>
                );
              })}

              {/* Paths */}
              {sortedVisible.map((stock) => {
                const isBull = stock.strength >= 0;
                const isPick = stock.ruleStatus === 'PICK';
                const isHovered = hovered?.symbol === stock.symbol;
                const pts = stock.strengthSeries.map((val, idx) => {
                  const x =
                    fPadL +
                    (idx / Math.max(1, stock.strengthSeries.length - 1)) *
                      (fPlotW - 8);
                  const y = yOfStrength(val);
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                });
                const color = isBull ? '#10B981' : '#F43F5E';

                return (
                  <path
                    key={`xtraj-${stock.symbol}`}
                    d={`M ${pts.join(' L ')}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={isHovered ? 2.4 : isPick ? 1.6 : 0.9}
                    strokeOpacity={
                      isHovered ? 1 : hovered ? 0.16 : isPick ? 0.9 : 0.35
                    }
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => setHovered(stock)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => onSelectStock(stock)}
                  />
                );
              })}

              {/* Right Ranked Strength Bars */}
              {sortedVisible.map((stock, idx) => {
                const rowH = fPlotH / Math.max(1, sortedVisible.length);
                const y = fPadT + idx * rowH + 0.5;
                const h = Math.max(2, rowH - 1);
                const barW = Math.min(74, Math.max(6, (stock.absStrength / 2.6) * 74));
                const color =
                  stock.side === 'bullish'
                    ? '#10B981'
                    : stock.side === 'bearish'
                    ? '#F43F5E'
                    : '#64748B';

                return (
                  <rect
                    key={`xbar-${stock.symbol}`}
                    x={FW - fPadR + 6}
                    y={y}
                    width={barW}
                    height={h}
                    rx={1}
                    fill={color}
                    fillOpacity={hovered?.symbol === stock.symbol ? 1 : 0.78}
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered(stock)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => onSelectStock(stock)}
                  />
                );
              })}

              <text x={fPadL} y={FH - 6} className="fill-slate-400 text-[9px] font-mono">
                09:15 IST
              </text>
              <text
                x={FW - fPadR - 6}
                y={FH - 6}
                textAnchor="end"
                className="fill-slate-400 text-[9px] font-mono"
              >
                Ranked Funnel →
              </text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
