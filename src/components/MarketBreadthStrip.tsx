import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { SectorFlowItem, StockSetup } from '../types/market';
import {
  TOTAL_SESSION_CANDLES,
  buildSpectrumStacks,
  formatCandleTime,
} from '../data/fnoUniverse';

interface MarketBreadthStripProps {
  allStocks: StockSetup[];
  sectorFlow?: SectorFlowItem[];
  bullishCount: number;
  bearishCount: number;
  neutralCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedSector: string;
  onSelectSector: (sector: string) => void;
  sectors: string[];
  picksOnly: boolean;
  onTogglePicksOnly: () => void;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onManualRefresh: () => void;
  candleCount: number;
  onCandleCountChange: (count: number) => void;
  onSelectStock: (stock: StockSetup) => void;
}

export const MarketBreadthStrip: React.FC<MarketBreadthStripProps> = ({
  allStocks,
  sectorFlow,
  bullishCount,
  bearishCount,
  neutralCount,
  searchQuery,
  onSearchChange,
  selectedSector,
  onSelectSector,
  sectors,
  picksOnly,
  onTogglePicksOnly,
  autoRefresh,
  onToggleAutoRefresh,
  onManualRefresh,
  candleCount,
  onCandleCountChange,
  onSelectStock,
}) => {
  const [hoveredDot, setHoveredDot] = useState<StockSetup | null>(null);

  const sessionTime = formatCandleTime(Math.max(0, candleCount - 1));
  const spectrumDots = useMemo(
    () => buildSpectrumStacks(allStocks, 33, -4.0, 4.0),
    [allStocks]
  );

  const { leadingSector, laggingSector } = useMemo(() => {
    if (sectorFlow && sectorFlow.length > 0) {
      const byPct = [...sectorFlow].sort((a, b) => b.avgPctChange - a.avgPctChange);
      return {
        leadingSector: byPct[0],
        laggingSector: byPct[byPct.length - 1],
      };
    }
    return { leadingSector: null, laggingSector: null };
  }, [sectorFlow]);

  const maxSideStack = useMemo(() => {
    let max = 1;
    for (const d of spectrumDots) {
      if (d.stackIndex + 1 > max) max = d.stackIndex + 1;
    }
    return max;
  }, [spectrumDots]);

  const bucketCount = 33;
  const zeroBucket = 16;

  return (
    <section className="space-y-3">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] p-3.5 sm:p-4">
        {/* Top Row: Leading/Lagging Sector + Whole-Market Dot Spectrum + Bullish/Bearish Tallies */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Lagging & Leading Sector Badges */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {laggingSector && (
              <button
                type="button"
                onClick={() =>
                  onSelectSector(
                    selectedSector === laggingSector.sector
                      ? 'ALL'
                      : laggingSector.sector
                  )
                }
                className={`text-left group rounded-lg px-2.5 py-1.5 border transition-colors ${
                  selectedSector === laggingSector.sector
                    ? 'border-rose-500/60 bg-rose-500/10'
                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] hover:border-rose-500/40'
                }`}
              >
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Lagging Sector
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                  <span className="font-display text-slate-900 dark:text-slate-100 truncate max-w-[160px] sm:max-w-[185px]">
                    {laggingSector.sector}
                  </span>
                  <span>
                    {laggingSector.avgPctChange >= 0 ? '+' : ''}
                    {laggingSector.avgPctChange.toFixed(2)}%
                  </span>
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                </div>
              </button>
            )}

            {leadingSector && (
              <button
                type="button"
                onClick={() =>
                  onSelectSector(
                    selectedSector === leadingSector.sector
                      ? 'ALL'
                      : leadingSector.sector
                  )
                }
                className={`text-left group rounded-lg px-2.5 py-1.5 border transition-colors ${
                  selectedSector === leadingSector.sector
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] hover:border-emerald-500/40'
                }`}
              >
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Leading Sector
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="font-display text-slate-900 dark:text-slate-100 truncate max-w-[160px] sm:max-w-[185px]">
                    {leadingSector.sector}
                  </span>
                  <span>
                    {leadingSector.avgPctChange >= 0 ? '+' : ''}
                    {leadingSector.avgPctChange.toFixed(2)}%
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </div>
              </button>
            )}
          </div>

          {/* Center: Whole-Market Spectrum Axis (-4% to +4% stacked dots) */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
              <span className="text-slate-500 dark:text-slate-400 font-medium truncate">
                Whole-Market F&O Spectrum ({allStocks.length} stocks · {neutralCount} neutral)
              </span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                {hoveredDot
                  ? `${hoveredDot.symbol} · ${hoveredDot.pctChange >= 0 ? '+' : ''}${hoveredDot.pctChange.toFixed(2)}%`
                  : `09:15 → ${sessionTime} IST`}
              </span>
            </div>

            <div className="relative h-16 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200/80 dark:border-slate-800/90 px-4 overflow-hidden flex items-center">
              {/* Horizontal Zero-Return Axis Line */}
              <div className="absolute inset-x-4 top-1/2 h-px bg-slate-300 dark:bg-slate-700/80 pointer-events-none" />
              {/* Center 0% Vertical Tick */}
              <div className="absolute left-1/2 top-2 bottom-2 w-px bg-slate-300/80 dark:bg-slate-700/80 pointer-events-none" />

              <span className="absolute left-2 top-1.5 text-[9px] font-mono text-rose-500/85 pointer-events-none">
                -4%
              </span>
              <span className="absolute right-2 top-1.5 text-[9px] font-mono text-emerald-500/85 pointer-events-none">
                +4%
              </span>

              {/* Dot Columns (inset 7%..93% horizontally so edge dots never touch -4%/+4% labels) */}
              <div className="relative w-full h-full">
                {spectrumDots.map(({ stock, bucketIndex, stackIndex, isStrongest }) => {
                  const leftPct = 7 + (bucketIndex / (bucketCount - 1)) * 86;
                  const isSelectedSector =
                    selectedSector === 'ALL' || stock.sector === selectedSector;
                  const isHovered = hoveredDot?.symbol === stock.symbol;

                  // Bullish stacks upward from center line; Bearish stacks downward; Neutral stays near center
                  const isBull = stock.side === 'bullish';
                  const isBear = stock.side === 'bearish';
                  const stackStep = Math.min(10.5, 34 / Math.max(3, maxSideStack));
                  const topOffset = isBull
                    ? 50 - (stackIndex + 1) * stackStep
                    : isBear
                    ? 50 + (stackIndex + 1) * stackStep
                    : 50 + (stackIndex % 2 === 0 ? -4 : 4);

                  const clampedTop = Math.max(14, Math.min(86, topOffset));

                  const dotColor = isBull
                    ? 'bg-emerald-400'
                    : isBear
                    ? 'bg-rose-500'
                    : 'bg-slate-400';

                  return (
                    <button
                      key={stock.symbol}
                      type="button"
                      onMouseEnter={() => setHoveredDot(stock)}
                      onMouseLeave={() => setHoveredDot(null)}
                      onClick={() => onSelectStock(stock)}
                      aria-label={`Inspect ${stock.symbol} (${stock.pctChange >= 0 ? '+' : ''}${stock.pctChange.toFixed(2)}%)`}
                      style={{
                        left: `${leftPct}%`,
                        top: `${clampedTop}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        isStrongest
                          ? `w-2.5 h-2.5 ring-2 ${
                              isBull ? 'ring-emerald-400/60' : 'ring-rose-500/60'
                            }`
                          : bucketIndex === zeroBucket
                          ? 'w-1.5 h-1.5'
                          : 'w-2 h-2'
                      } ${dotColor} ${
                        isHovered ? 'scale-150 z-20 ring-2 ring-white' : 'hover:scale-150 z-10'
                      } ${isSelectedSector ? 'opacity-100' : 'opacity-20'}`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Bold Bullish & Bearish Counts */}
          <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums">
            <div className="text-right">
              <div className="text-[10px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
                ▲ BULLISH
              </div>
              <div className="text-2xl leading-none font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {bullishCount}
              </div>
            </div>

            <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />

            <div className="text-right">
              <div className="text-[10px] font-semibold tracking-wider text-rose-600 dark:text-rose-400">
                ▼ BEARISH
              </div>
              <div className="text-2xl leading-none font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                {bearishCount}
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Controls Row */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Filter symbol or sector..."
                aria-label="Filter symbol or sector"
                className="pl-8 pr-7 py-1.5 w-48 sm:w-56 text-xs rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sector Select */}
            <select
              value={selectedSector}
              onChange={(e) => onSelectSector(e.target.value)}
              aria-label="Filter by sector"
              className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Sectors ({sectors.length})</option>
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            {/* PICKs Only Toggle */}
            <button
              type="button"
              onClick={onTogglePicksOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                picksOnly
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-50 dark:bg-[#070B10] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>PICKs Only</span>
            </button>

            {selectedSector !== 'ALL' && (
              <button
                type="button"
                onClick={() => onSelectSector('ALL')}
                className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline underline-offset-2"
              >
                Reset sector
              </button>
            )}
          </div>

          {/* Intraday Session Replay Scrubber + 1m Refresh */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                5m Replay:
              </span>
              <input
                type="range"
                min={18}
                max={TOTAL_SESSION_CANDLES}
                value={candleCount}
                onChange={(e) => onCandleCountChange(Number(e.target.value))}
                aria-label="Replay intraday 5-minute session time"
                className="w-24 sm:w-32 accent-emerald-500 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 w-16">
                {sessionTime} IST
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleAutoRefresh}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  autoRefresh
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-50 dark:bg-[#070B10] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {autoRefresh ? 'Auto Tick On' : 'Auto Tick Off'}
              </button>
              <button
                type="button"
                onClick={onManualRefresh}
                aria-label="Recalculate 1m rankings and order blocks"
                title="Recalculate 1m rankings & order blocks"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
