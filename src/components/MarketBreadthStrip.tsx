import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { SectorFlowItem, StockSetup } from '../types/market';
import {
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
  isSearchingLive?: boolean;
  notFoundQuery?: string | null;
  selectedSector: string;
  onSelectSector: (sector: string) => void;
  sectors: string[];
  picksOnly: boolean;
  onTogglePicksOnly: () => void;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onManualRefresh: () => void;
  candleCount: number;
  maxSessionCandles: number;
  onCandleCountChange: (count: number) => void;
  onSelectStock: (stock: StockSetup) => void;
  marketState: 'LIVE' | 'OFF';
  istTime: string;
  sessionDate: string;
  sourcePortal?: string;
  feedMode: 'NSE_LIVE' | 'NSE_LAST_SESSION' | 'LOCAL_SIM';
  isFetchingFeed: boolean;
  lastSyncedLabel: string;
}

export const MarketBreadthStrip: React.FC<MarketBreadthStripProps> = ({
  allStocks,
  sectorFlow,
  bullishCount,
  bearishCount,
  neutralCount,
  searchQuery,
  onSearchChange,
  isSearchingLive = false,
  notFoundQuery = null,
  selectedSector,
  onSelectSector,
  sectors,
  picksOnly,
  onTogglePicksOnly,
  autoRefresh,
  onToggleAutoRefresh,
  onManualRefresh,
  candleCount,
  maxSessionCandles,
  onCandleCountChange,
  onSelectStock,
  marketState,
  istTime,
  sessionDate,
  sourcePortal,
  feedMode,
  isFetchingFeed,
  lastSyncedLabel,
}) => {
  const [hoveredDot, setHoveredDot] = useState<StockSetup | null>(null);

  const isLive = marketState === 'LIVE';
  const effectiveMax = Math.max(1, maxSessionCandles || 1);
  const clampedCount = Math.min(effectiveMax, Math.max(1, candleCount));
  const isReplayActive = clampedCount < effectiveMax;
  const replayCandleTime = formatCandleTime(Math.max(0, clampedCount - 1));
  const sessionTime = isReplayActive
    ? replayCandleTime
    : isLive
    ? istTime.slice(0, 5)
    : allStocks[0]?.candles[Math.min(clampedCount - 1, (allStocks[0]?.candles.length || 1) - 1)]
        ?.time || replayCandleTime;

  const spectrumSample = useMemo(() => {
    if (allStocks.length <= 160) return allStocks;
    const sorted = [...allStocks].sort((a, b) => b.absStrength - a.absStrength);
    const bulls = sorted.filter((s) => s.side === 'bullish').slice(0, 80);
    const bears = sorted.filter((s) => s.side === 'bearish').slice(0, 80);
    return [...bulls, ...bears];
  }, [allStocks]);

  const spectrumDots = useMemo(
    () => buildSpectrumStacks(spectrumSample, 33, -4.0, 4.0),
    [spectrumSample]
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
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] p-3.5 sm:p-4">
        {/* Top Live NSE Market Status Bar (09:15 AM - 04:30 PM IST) */}
        <div className="pb-2.5 mb-3 border-b border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLive
                    ? 'bg-[#00E599] animate-pulse'
                    : 'bg-amber-400'
                }`}
              />
              <span
                className={
                  isLive
                    ? 'text-emerald-600 dark:text-[#00E599]'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                {isLive
                  ? 'MARKET LIVE · 09:15–16:30 IST'
                  : 'MARKET CLOSED · CLOSING DATA'}
              </span>
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {sourcePortal === 'offline-cache'
                ? 'Offline Cache · Last NSE Session'
                : sourcePortal?.includes('nseindia')
                ? 'nseindia.in + tradingview.com'
                : feedMode === 'LOCAL_SIM' && allStocks.length === 0
                ? isLive
                  ? 'Awaiting today live NSE feed...'
                  : 'Connecting NSE closing feed...'
                : 'tradingview.com · nseindia.in'}
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {isLive ? `Live Session ${sessionDate}` : `Close Session ${sessionDate}`}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>IST {istTime}</span>
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden sm:inline">
              {isFetchingFeed ? 'Syncing NSE...' : `Live Tick · ${lastSyncedLabel}`}
            </span>
          </div>
        </div>

        {/* Row 2: Leading/Lagging Sector + Whole-Market Dot Spectrum + Bullish/Bearish Tallies */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Lagging & Leading Sector Badges */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
                className={`text-left rounded-lg px-2.5 py-1.5 border transition-colors ${
                  selectedSector === laggingSector.sector
                    ? 'border-[#FF3B5C]/70 bg-[#FF3B5C]/10'
                    : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-50 dark:bg-[#05080D] hover:border-[#FF3B5C]/50'
                }`}
              >
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Lagging Sector
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-rose-600 dark:text-[#FF3B5C]">
                  <span className="font-display text-slate-900 dark:text-slate-100 truncate max-w-[140px]">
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
                className={`text-left rounded-lg px-2.5 py-1.5 border transition-colors ${
                  selectedSector === leadingSector.sector
                    ? 'border-[#00E599]/70 bg-[#00E599]/10'
                    : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-50 dark:bg-[#05080D] hover:border-[#00E599]/50'
                }`}
              >
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Leading Sector
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#00E599]">
                  <span className="font-display text-slate-900 dark:text-slate-100 truncate max-w-[140px]">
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
                Whole-Market India NSE Spectrum ({allStocks.length} stocks · {sectors.length} sectors · {neutralCount} choppy)
              </span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                {hoveredDot
                  ? `${hoveredDot.symbol} ₹${hoveredDot.ltp.toFixed(1)} · ${hoveredDot.pctChange >= 0 ? '+' : ''}${hoveredDot.pctChange.toFixed(2)}%`
                  : `09:15 → ${sessionTime} IST${
                      isReplayActive ? ' (Replay)' : isLive ? '' : ' (Close)'
                    }`}
              </span>
            </div>

            <div className="relative h-16 rounded-lg bg-slate-50 dark:bg-[#05080D] border border-slate-200/80 dark:border-white/[0.08] px-4 overflow-hidden flex items-center">
              <div className="absolute inset-x-4 top-1/2 h-px bg-slate-300 dark:bg-slate-700/80 pointer-events-none" />
              <div className="absolute left-1/2 top-2 bottom-2 w-px bg-slate-300/80 dark:bg-slate-700/80 pointer-events-none" />

              <span className="absolute left-2 top-1.5 text-[9px] font-mono text-rose-500/85 pointer-events-none">
                -4%
              </span>
              <span className="absolute right-2 top-1.5 text-[9px] font-mono text-emerald-500/85 pointer-events-none">
                +4%
              </span>

              <div className="relative w-full h-full">
                {spectrumDots.map(({ stock, bucketIndex, stackIndex, isStrongest }) => {
                  const leftPct = 7 + (bucketIndex / (bucketCount - 1)) * 86;
                  const isSelectedSector =
                    selectedSector === 'ALL' || stock.sector === selectedSector;
                  const isHovered = hoveredDot?.symbol === stock.symbol;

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
                    ? 'bg-[#00E599]'
                    : isBear
                    ? 'bg-[#FF3B5C]'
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
                              isBull ? 'ring-[#00E599]/65' : 'ring-[#FF3B5C]/65'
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
              <div className="text-[10px] font-semibold tracking-wider text-emerald-600 dark:text-[#00E599]">
                ▲ BULLISH
              </div>
              <div className="text-2xl leading-none font-bold text-emerald-600 dark:text-[#00E599] mt-0.5">
                {bullishCount}
              </div>
            </div>

            <div className="h-8 w-px bg-slate-200 dark:bg-white/[0.1]" />

            <div className="text-right">
              <div className="text-[10px] font-semibold tracking-wider text-rose-600 dark:text-[#FF3B5C]">
                ▼ BEARISH
              </div>
              <div className="text-2xl leading-none font-bold text-rose-600 dark:text-[#FF3B5C] mt-0.5">
                {bearishCount}
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Controls Row */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search any NSE/BSE symbol..."
                aria-label="Filter or search live symbol or sector"
                className="pl-8 pr-7 py-1.5 w-48 sm:w-56 text-xs rounded-lg bg-slate-50 dark:bg-[#05080D] border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#00E599]"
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
            {isSearchingLive && (
              <span className="text-[11px] font-mono text-emerald-600 dark:text-[#00E599]">
                Searching live market...
              </span>
            )}
            {!isSearchingLive && notFoundQuery && (
              <span className="text-[11px] font-mono text-rose-600 dark:text-[#FF3B5C]">
                Not found searched symbol &ldquo;{notFoundQuery}&rdquo;
              </span>
            )}

            <select
              value={selectedSector}
              onChange={(e) => onSelectSector(e.target.value)}
              aria-label="Filter by sector"
              className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#05080D] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#00E599]"
            >
              <option value="ALL">All Sectors ({sectors.length})</option>
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onTogglePicksOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                picksOnly
                  ? 'bg-[#00E599]/15 border-[#00E599]/50 text-emerald-700 dark:text-[#00E599]'
                  : 'bg-slate-50 dark:bg-[#05080D] border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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

          {/* Intraday 5m Session Replay Scrubber + NSE Live Refresh */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                5m Replay:
              </span>
              <input
                type="range"
                min={1}
                max={effectiveMax}
                value={clampedCount}
                disabled={effectiveMax <= 1}
                onChange={(e) => onCandleCountChange(Number(e.target.value))}
                aria-label="Replay intraday 5-minute session time"
                className="w-24 sm:w-32 accent-emerald-500 cursor-pointer disabled:opacity-50"
              />
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 w-16">
                {sessionTime} IST
              </span>
              {isReplayActive && (
                <button
                  type="button"
                  onClick={() => onCandleCountChange(effectiveMax)}
                  className="text-[11px] font-medium text-emerald-600 dark:text-[#00E599] hover:underline whitespace-nowrap"
                >
                  Latest
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleAutoRefresh}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  autoRefresh
                    ? 'bg-[#00E599]/15 border-[#00E599]/40 text-emerald-700 dark:text-[#00E599]'
                    : 'bg-slate-50 dark:bg-[#05080D] border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-400'
                }`}
              >
                {autoRefresh
                  ? isLive
                    ? 'Live Stream On'
                    : 'Live Sync On'
                  : 'Live Sync Off'}
              </button>
              <button
                type="button"
                onClick={onManualRefresh}
                disabled={isFetchingFeed}
                aria-label="Sync NSE India live market data"
                title="Sync NSE India market data"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#05080D] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isFetchingFeed ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
