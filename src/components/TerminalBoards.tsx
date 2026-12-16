import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  LayoutGrid,
  ShieldAlert,
  Table2,
} from 'lucide-react';
import { SectorFlowItem, StockSetup } from '../types/market';

interface TerminalBoardsProps {
  allStocks?: StockSetup[];
  bullishBoard: StockSetup[];
  bearishBoard: StockSetup[];
  sectorFlow: SectorFlowItem[];
  selectedSector: string;
  onSelectSector: (sector: string) => void;
  onSelectStock: (stock: StockSetup) => void;
}

const formatINR = (val: number) =>
  val.toLocaleString('en-IN', {
    minimumFractionDigits: val < 500 ? 2 : 1,
    maximumFractionDigits: val < 500 ? 2 : 1,
  });

const getMonogram = (symbol: string) =>
  symbol.replace(/[^A-Z]/g, '').slice(0, 2) || symbol.slice(0, 2);

const ConvictionDots: React.FC<{ count: number; isBull: boolean }> = ({
  count,
  isBull,
}) => (
  <span className="inline-flex items-center gap-[2px]" aria-label={`Conviction ${count} of 5`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <span
        key={n}
        className={`w-1.5 h-1.5 rounded-full ${
          n <= count
            ? isBull
              ? 'bg-emerald-500'
              : 'bg-rose-500'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      />
    ))}
  </span>
);

const MiniTileChart: React.FC<{ stock: StockSetup }> = ({ stock }) => {
  const isBull = stock.side === 'bullish' || stock.strength >= 0;
  const candles = stock.candles.slice(-28);
  const ob = stock.orderBlock;

  const minP = Math.min(
    ...candles.map((c) => c.low),
    ob.invalidationLevel,
    ob.obLow
  );
  const maxP = Math.max(
    ...candles.map((c) => c.high),
    ob.invalidationLevel,
    ob.obHigh
  );
  const range = Math.max(0.01, maxP - minP);

  const W = 210;
  const H = 68;
  const plotW = W - 46; // reserve right side for horizontal profile bars + LTP tag
  const yOf = (p: number) => 6 + ((maxP - p) / range) * (H - 12);

  // Price polyline & area fill
  const pts = candles.map((c, i) => {
    const x = 4 + (i / Math.max(1, candles.length - 1)) * (plotW - 6);
    const y = yOf(c.close);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${pts.join(' L ')}`;
  const areaPath = `${linePath} L ${(plotW - 2).toFixed(1)},${H - 4} L 4,${H - 4} Z`;

  // Horizontal liquidity/volume profile buckets on right side
  const bucketCount = 10;
  const bucketVolumes = Array.from({ length: bucketCount }, () => 0);
  for (const c of candles) {
    const bIdx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(((c.close - minP) / range) * bucketCount))
    );
    bucketVolumes[bIdx] += c.volume;
  }
  const maxBucketVol = Math.max(...bucketVolumes, 1);

  const obTopY = yOf(ob.obHigh);
  const obBotY = yOf(ob.obLow);
  const obH = Math.max(4, obBotY - obTopY);
  const lastY = yOf(stock.ltp);

  const strokeColor = isBull ? '#10B981' : '#F43F5E';
  const fillTint = isBull ? 'rgba(16, 185, 129, 0.14)' : 'rgba(244, 63, 94, 0.14)';
  const obFill = isBull ? 'rgba(16, 185, 129, 0.24)' : 'rgba(244, 63, 94, 0.24)';

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-[68px] block rounded bg-slate-50/80 dark:bg-[#070B10]/90 border border-slate-200/60 dark:border-slate-800/70"
    >
      {/* Horizontal Profile Bars on right */}
      {bucketVolumes.map((vol, idx) => {
        const barW = Math.max(3, (vol / maxBucketVol) * 34);
        const y = H - 6 - ((idx + 1) / bucketCount) * (H - 12);
        return (
          <rect
            key={idx}
            x={W - 4 - barW}
            y={y}
            width={barW}
            height={3.5}
            rx={0.5}
            fill={isBull ? 'rgba(16,185,129,0.42)' : 'rgba(244,63,94,0.42)'}
          />
        );
      })}

      {/* Order Block Shaded Band */}
      <rect
        x={4}
        y={obTopY}
        width={W - 8}
        height={obH}
        fill={obFill}
        stroke={strokeColor}
        strokeOpacity={0.5}
        strokeWidth={0.7}
      />

      {/* Price Area & Line */}
      <path d={areaPath} fill={fillTint} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />

      {/* Current LTP Dashed Horizontal + Tag */}
      <line
        x1={4}
        x2={W - 46}
        y1={lastY}
        y2={lastY}
        stroke={strokeColor}
        strokeDasharray="2 2"
        strokeWidth={0.8}
        strokeOpacity={0.7}
      />
      <circle
        cx={plotW - 2}
        cy={lastY}
        r={2.5}
        fill={strokeColor}
        stroke="#FFFFFF"
        strokeWidth={0.8}
      />
      <rect
        x={W - 45}
        y={Math.max(4, Math.min(H - 17, lastY - 6.5))}
        width={42}
        height={13}
        rx={2}
        fill={isBull ? '#059669' : '#E11D48'}
      />
      <text
        x={W - 24}
        y={Math.max(4, Math.min(H - 17, lastY - 6.5)) + 9.2}
        textAnchor="middle"
        className="fill-white text-[7.5px] font-mono font-semibold"
      >
        {formatINR(stock.ltp)}
      </text>
    </svg>
  );
};

const MiniSparkline: React.FC<{ stock: StockSetup }> = ({ stock }) => {
  const isBull = stock.strength >= 0;
  const candles = stock.candles.slice(-24);
  const minP = Math.min(...candles.map((c) => c.close));
  const maxP = Math.max(...candles.map((c) => c.close));
  const range = Math.max(0.01, maxP - minP);
  const pts = candles.map((c, i) => {
    const x = 2 + (i / Math.max(1, candles.length - 1)) * 56;
    const y = 18 - ((c.close - minP) / range) * 14;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg viewBox="0 0 60 22" className="w-14 h-5 shrink-0">
      <path
        d={`M ${pts.join(' L ')}`}
        fill="none"
        stroke={isBull ? '#10B981' : '#F43F5E'}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const TerminalBoards: React.FC<TerminalBoardsProps> = ({
  allStocks,
  bullishBoard,
  bearishBoard,
  sectorFlow,
  selectedSector,
  onSelectSector,
  onSelectStock,
}) => {
  const [leftTab, setLeftTab] = useState<'flow' | 'sector'>('flow');
  const [boardView, setBoardView] = useState<'tiles' | 'table'>('tiles');
  const [hoveredSymbol, setHoveredSymbol] = useState<string | null>(null);

  const universeList = useMemo(
    () =>
      allStocks && allStocks.length > 0
        ? allStocks
        : [...bullishBoard, ...bearishBoard],
    [allStocks, bullishBoard, bearishBoard]
  );

  // Sorted funnel list: strongest bullish at top -> strongest bearish at bottom
  const funnelSorted = useMemo(() => {
    const list =
      selectedSector === 'ALL'
        ? universeList
        : universeList.filter((s) => s.sector === selectedSector);
    return [...list].sort((a, b) => b.strength - a.strength);
  }, [universeList, selectedSector]);

  // Top Picks for Right Rail (Liquidity Board)
  const liquidityPicks = useMemo(() => {
    const topBull = bullishBoard.slice(0, 3);
    const topBear = bearishBoard.slice(0, 3);
    return [...topBull, ...topBear];
  }, [bullishBoard, bearishBoard]);

  const hoveredStock = useMemo(
    () =>
      hoveredSymbol
        ? universeList.find((s) => s.symbol === hoveredSymbol) || null
        : null,
    [hoveredSymbol, universeList]
  );

  // SVG Trajectory Flow geometry
  const renderFlowMap = () => {
    const W = 380;
    const H = 560;
    const plotL = 10;
    const plotR = 236; // Trajectory field ends, Funnel bar starts at 246
    const funnelX = 248;
    const funnelW = 92;
    const plotW = plotR - plotL;
    const padT = 18;
    const padB = 20;
    const plotH = H - padT - padB;
    const minStr = -2.8;
    const maxStr = 2.8;

    const yOfStrength = (str: number) => {
      const clamped = Math.max(minStr, Math.min(maxStr, str));
      return padT + ((maxStr - clamped) / (maxStr - minStr)) * plotH;
    };

    const rowCount = Math.max(1, funnelSorted.length);
    const rowH = plotH / rowCount;
    const topBracketCount = Math.min(10, bullishBoard.length);
    const botBracketCount = Math.min(10, bearishBoard.length);

    return (
      <div className="p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums px-1">
          <span className="text-slate-500 dark:text-slate-400">
            {hoveredStock
              ? `${hoveredStock.symbol} · ${hoveredStock.strength >= 0 ? '+' : ''}${hoveredStock.strength.toFixed(2)}x (${hoveredStock.pctChange >= 0 ? '+' : ''}${hoveredStock.pctChange.toFixed(2)}%)`
              : '09:15 Open → Ranked Funnel'}
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
            Top {topBracketCount}B / {botBracketCount}S
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200/80 dark:border-slate-800/90 overflow-hidden">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none">
            {/* Horizontal Reference Lines */}
            {[-2, -1, 0, 1, 2].map((lvl) => {
              const y = yOfStrength(lvl);
              return (
                <g key={lvl}>
                  <line
                    x1={plotL}
                    x2={plotR}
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
                    x={plotL + 2}
                    y={y - 3}
                    className="fill-slate-400 text-[8px] font-mono"
                  >
                    {lvl > 0 ? `+${lvl}x` : `${lvl}x`}
                  </text>
                </g>
              );
            })}

            {/* Intraday Trajectory Curves */}
            {funnelSorted.map((stock) => {
              const series = stock.strengthSeries;
              const isPick = stock.ruleStatus === 'PICK';
              const isHovered = hoveredSymbol === stock.symbol;
              const isBull = stock.strength >= 0;
              const pts = series.map((val, idx) => {
                const x =
                  plotL + (idx / Math.max(1, series.length - 1)) * (plotW - 4);
                const y = yOfStrength(val);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              });

              const color = isBull ? '#10B981' : '#F43F5E';
              const opacity = isHovered
                ? 1
                : hoveredSymbol
                ? 0.14
                : isPick
                ? 0.88
                : 0.28;

              return (
                <path
                  key={`traj-${stock.symbol}`}
                  d={`M ${pts.join(' L ')}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={isHovered ? 2.2 : isPick ? 1.45 : 0.8}
                  strokeOpacity={opacity}
                  className="transition-opacity cursor-pointer"
                  onMouseEnter={() => setHoveredSymbol(stock.symbol)}
                  onMouseLeave={() => setHoveredSymbol(null)}
                  onClick={() => onSelectStock(stock)}
                />
              );
            })}

            {/* Funnel Divider & Top-N Bracket Highlights */}
            <line
              x1={funnelX - 6}
              x2={funnelX - 6}
              y1={padT}
              y2={H - padB}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeWidth={1}
            />

            {topBracketCount > 0 && (
              <rect
                x={funnelX - 3}
                y={padT - 2}
                width={funnelW + 6}
                height={topBracketCount * rowH + 4}
                fill="rgba(16, 185, 129, 0.08)"
                stroke="#10B981"
                strokeWidth={1}
                rx={3}
              />
            )}

            {botBracketCount > 0 && (
              <rect
                x={funnelX - 3}
                y={H - padB - botBracketCount * rowH - 2}
                width={funnelW + 6}
                height={botBracketCount * rowH + 4}
                fill="rgba(244, 63, 94, 0.08)"
                stroke="#F43F5E"
                strokeWidth={1}
                rx={3}
              />
            )}

            {/* Ranked Strength Funnel Bars + Bezier Flow Connectors */}
            {funnelSorted.map((stock, idx) => {
              const barY = padT + idx * rowH + 1;
              const barH = Math.max(2.5, rowH - 2);
              const isBull = stock.strength >= 0;
              const normLen = Math.min(1, stock.absStrength / 2.6);
              const barW = Math.max(8, normLen * (funnelW - 6));
              const isPick = stock.ruleStatus === 'PICK';
              const isHovered = hoveredSymbol === stock.symbol;
              const color =
                stock.side === 'bullish'
                  ? '#10B981'
                  : stock.side === 'bearish'
                  ? '#F43F5E'
                  : '#64748B';

              // Connector lines from Top-6 Bullish & Top-6 Bearish toward Center Boards
              const showConnector =
                (isBull && idx < 6) ||
                (!isBull && idx >= funnelSorted.length - 6);
              const targetY = isBull
                ? padT + (idx / 5) * (plotH * 0.44)
                : H -
                  padB -
                  ((funnelSorted.length - 1 - idx) / 5) * (plotH * 0.44);

              return (
                <g
                  key={`fun-${stock.symbol}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredSymbol(stock.symbol)}
                  onMouseLeave={() => setHoveredSymbol(null)}
                  onClick={() => onSelectStock(stock)}
                >
                  <rect
                    x={funnelX}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx={1}
                    fill={color}
                    fillOpacity={isHovered ? 1 : isPick ? 0.92 : 0.65}
                  />
                  {showConnector && (
                    <path
                      d={`M ${funnelX + funnelW + 4} ${barY + barH / 2} C ${W - 18} ${barY + barH / 2}, ${W - 18} ${targetY}, ${W} ${targetY}`}
                      fill="none"
                      stroke={color}
                      strokeWidth={isHovered ? 1.8 : 1}
                      strokeOpacity={isHovered ? 0.95 : 0.45}
                    />
                  )}
                </g>
              );
            })}

            {/* Axis Footer Labels */}
            <text x={plotL + 2} y={H - 5} className="fill-slate-400 text-[8.5px] font-mono">
              09:15 Open
            </text>
            <text
              x={plotR - 2}
              y={H - 5}
              textAnchor="end"
              className="fill-slate-400 text-[8.5px] font-mono"
            >
              Now
            </text>
            <text
              x={funnelX + funnelW / 2}
              y={H - 5}
              textAnchor="middle"
              className="fill-slate-400 text-[8.5px] font-mono"
            >
              Funnel ({funnelSorted.length})
            </text>
          </svg>
        </div>
      </div>
    );
  };

  const renderSectorBars = (compact = false) => {
    const list = compact ? sectorFlow.slice(0, 6) : sectorFlow;
    return (
      <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
        {list.map((sec) => {
          const isSelected = selectedSector === sec.sector;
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
                onSelectSector(isSelected ? 'ALL' : sec.sector)
              }
              className={`w-full text-left px-3.5 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                isSelected
                  ? 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.1]'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-display font-semibold text-slate-900 dark:text-white truncate">
                    {sec.sector}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {sec.bullishCount}B/{sec.bearishCount}S
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums text-xs shrink-0">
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
                  <span
                    className={`font-semibold w-12 text-right ${
                      isBull
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {sec.avgStrength >= 0 ? '+' : ''}
                    {sec.avgStrength.toFixed(2)}x
                  </span>
                </div>
              </div>

              {/* Segmented Tick Bar matching OrderBlock UI */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 flex-1">
                  {Array.from({ length: 10 }, (_, tIdx) => (
                    <span
                      key={tIdx}
                      className={`h-1.5 flex-1 rounded-[1px] ${
                        tIdx < filledTicks
                          ? isBull
                            ? 'bg-emerald-500'
                            : 'bg-rose-500'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[10px] font-mono text-slate-400 w-24 text-right truncate">
                  {isBull ? sec.topLeader : sec.topLaggard}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderTileBoard = (
    title: string,
    side: 'bullish' | 'bearish',
    rows: StockSetup[]
  ) => {
    const isBull = side === 'bullish';
    const invLabel = isBull ? 'S1' : 'R1';
    const visibleRows = rows.slice(0, 12);

    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isBull ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              {title}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({rows.length})
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            5m OB · Top Ranked
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No setups match the current filter.
          </div>
        ) : (
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto">
            {visibleRows.map((stock) => {
              const isPick = stock.ruleStatus === 'PICK';
              const isHovered = hoveredSymbol === stock.symbol;
              return (
                <button
                  key={stock.symbol}
                  type="button"
                  onMouseEnter={() => setHoveredSymbol(stock.symbol)}
                  onMouseLeave={() => setHoveredSymbol(null)}
                  onClick={() => onSelectStock(stock)}
                  className={`text-left rounded-lg p-2.5 border transition-colors ${
                    isPick
                      ? isBull
                        ? 'border-emerald-500/70 bg-emerald-500/[0.05] hover:bg-emerald-500/[0.09]'
                        : 'border-rose-500/70 bg-rose-500/[0.05] hover:bg-rose-500/[0.09]'
                      : isHovered
                      ? 'border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/40'
                      : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-[#090E14] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Tile Header */}
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded text-[9px] font-mono font-bold inline-flex items-center justify-center shrink-0 ${
                          isBull
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {getMonogram(stock.symbol)}
                      </span>
                      <span className="text-xs font-display font-bold text-slate-900 dark:text-white truncate">
                        {stock.symbol}
                      </span>
                      {stock.eventRisk && (
                        <ShieldAlert
                          className="w-3 h-3 text-amber-500 shrink-0"
                          aria-label={stock.eventRisk}
                        />
                      )}
                    </div>
                    <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                      {String(stock.boardRank).padStart(2, '0')}
                    </span>
                  </div>

                  {/* % Change + OI Build-Up + Conviction Dots */}
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isBull
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {stock.pctChange >= 0 ? '+' : ''}
                      {stock.pctChange.toFixed(2)}%
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[82px]">
                        {stock.oiLabel}
                      </span>
                      <ConvictionDots count={stock.convictionDots} isBull={isBull} />
                    </div>
                  </div>

                  {/* Embedded Mini OB + Volume Profile Chart */}
                  <MiniTileChart stock={stock} />

                  {/* Footer Z / S1 + Rule */}
                  <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>
                      Z {formatINR(stock.orderBlock.zLevel)} · {invLabel}{' '}
                      {formatINR(stock.orderBlock.invalidationLevel)}
                    </span>
                    <span
                      className={`font-semibold ${
                        isPick
                          ? isBull
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {stock.ruleStatus}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderTableBoard = (
    title: string,
    side: 'bullish' | 'bearish',
    rows: StockSetup[]
  ) => {
    const isBull = side === 'bullish';
    const invLabel = isBull ? 'S1' : 'R1';

    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isBull ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              {title}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({rows.length})
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Z / {invLabel} · Strength
          </span>
        </div>

        <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
          {rows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No setups match the current filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#070B10] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pl-3 pr-2 font-medium">Rank</th>
                  <th className="py-2 px-2 font-medium">Symbol</th>
                  <th className="py-2 px-2 font-medium text-right">LTP / %</th>
                  <th className="py-2 px-2 font-medium text-right">Z / {invLabel}</th>
                  <th className="py-2 pl-2 pr-3 font-medium text-right">Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {rows.map((stock) => {
                  const isPick = stock.ruleStatus === 'PICK';
                  return (
                    <tr
                      key={stock.symbol}
                      onClick={() => onSelectStock(stock)}
                      className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/45 ${
                        isPick
                          ? isBull
                            ? 'bg-emerald-500/[0.04]'
                            : 'bg-rose-500/[0.04]'
                          : ''
                      }`}
                    >
                      <td className="py-2 pl-3 pr-2 font-mono tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          #{stock.boardRank}
                        </span>{' '}
                        <span className="text-[10px] text-slate-400">
                          p{stock.percentile.toFixed(0)}
                        </span>
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <div className="font-display font-semibold text-slate-900 dark:text-white">
                          {stock.symbol}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {stock.sector}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-900 dark:text-slate-100">
                          ₹{formatINR(stock.ltp)}
                        </div>
                        <div
                          className={`text-[10px] ${
                            stock.pctChange >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {stock.pctChange >= 0 ? '+' : ''}
                          {stock.pctChange.toFixed(2)}%
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-800 dark:text-slate-200">
                          {formatINR(stock.orderBlock.zLevel)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {invLabel} {formatINR(stock.orderBlock.invalidationLevel)}
                        </div>
                      </td>
                      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                        <span
                          className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 ${
                            isPick
                              ? isBull
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {stock.ruleStatus}
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* Left Zone (4 cols): Intraday Trajectory Flow + Ranked Funnel */}
      <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              {leftTab === 'flow' ? 'Market Flow Map' : 'Sector Flow'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {leftTab === 'flow'
                ? 'Intraday paths converging into ranked strength funnel'
                : 'Click any sector to filter boards'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setLeftTab('flow')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                leftTab === 'flow'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Flow Map
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('sector')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                leftTab === 'sector'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Sector Flow
            </button>
          </div>
        </div>

        {leftTab === 'flow' ? (
          renderFlowMap()
        ) : (
          <div className="max-h-[600px] overflow-y-auto">{renderSectorBars(false)}</div>
        )}
      </div>

      {/* Center Zone (5 cols): Bullish & Bearish Ranked Mini-Chart Tiles */}
      <div className="xl:col-span-5 space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ranked Order Block Boards · Click any stock for 5m zone chart
          </span>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D131A] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setBoardView('tiles')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                boardView === 'tiles'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Tiles</span>
            </button>
            <button
              type="button"
              onClick={() => setBoardView('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                boardView === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table2 className="w-3 h-3" />
              <span>Table</span>
            </button>
          </div>
        </div>

        {boardView === 'tiles' ? (
          <>
            {renderTileBoard('Bullish Board', 'bullish', bullishBoard)}
            {renderTileBoard('Bearish Board', 'bearish', bearishBoard)}
          </>
        ) : (
          <>
            {renderTableBoard('Bullish Board', 'bullish', bullishBoard)}
            {renderTableBoard('Bearish Board', 'bearish', bearishBoard)}
          </>
        )}
      </div>

      {/* Right Rail (3 cols): Liquidity Board Top Picks + Sector Pulse */}
      <div className="xl:col-span-3 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Liquidity Board
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Strongest Bullish & Bearish setups
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
              TOP {liquidityPicks.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {liquidityPicks.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No setups in current filter.
              </div>
            ) : (
              liquidityPicks.map((stock) => {
                const isBull = stock.side === 'bullish';
                const invLabel = isBull ? 'S1' : 'R1';
                return (
                  <button
                    key={`liq-${stock.symbol}`}
                    type="button"
                    onMouseEnter={() => setHoveredSymbol(stock.symbol)}
                    onMouseLeave={() => setHoveredSymbol(null)}
                    onClick={() => onSelectStock(stock)}
                    className="w-full text-left px-3.5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-display font-bold text-slate-900 dark:text-white">
                            {stock.symbol}
                          </span>
                          <span
                            className={`text-[9px] font-mono font-semibold px-1 py-0.5 rounded ${
                              isBull
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isBull ? 'BULLISH' : 'BEARISH'}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {stock.conviction}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {stock.sector}
                        </div>
                      </div>
                      <MiniSparkline stock={stock} />
                    </div>

                    <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                      <span
                        className={`text-base font-bold ${
                          isBull
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {stock.pctChange >= 0 ? '+' : ''}
                        {stock.pctChange.toFixed(2)}%
                      </span>
                      <span className="text-xs text-slate-700 dark:text-slate-200">
                        ₹{formatINR(stock.ltp)}{' '}
                        <span className="text-[10px] text-slate-400">
                          {stock.pointsChange >= 0 ? '+' : ''}
                          {stock.pointsChange.toFixed(1)}
                        </span>
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        Z {formatINR(stock.orderBlock.zLevel)} · {invLabel}{' '}
                        <span className="text-amber-600 dark:text-amber-400">
                          {formatINR(stock.orderBlock.invalidationLevel)}
                        </span>
                      </span>
                      <span>
                        OB {formatINR(stock.orderBlock.obLow)}–{formatINR(stock.orderBlock.obHigh)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Compact Sector Flow Pulse */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D131A] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between">
            <h2 className="text-xs font-display font-semibold text-slate-900 dark:text-white">
              Sector Flow Pulse
            </h2>
            {selectedSector !== 'ALL' && (
              <button
                type="button"
                onClick={() => onSelectSector('ALL')}
                className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Show All
              </button>
            )}
          </div>
          {renderSectorBars(true)}
        </div>
      </div>
    </div>
  );
};
