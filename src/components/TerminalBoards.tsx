import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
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
  neutralMatches?: StockSetup[];
  searchQuery?: string;
  isSearchingLive?: boolean;
  notFoundQuery?: string | null;
  sectorFlow: SectorFlowItem[];
  selectedSector: string;
  onSelectSector: (sector: string) => void;
  onSelectStock: (stock: StockSetup) => void;
  marketState?: 'LIVE' | 'OFF';
  isLoading?: boolean;
}

type SortMode = 'rank' | 'pct' | 'nearZ' | 'conviction';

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
  <span
    className="inline-flex items-center gap-[2px]"
    aria-label={`Conviction ${count} of 5`}
  >
    {[1, 2, 3, 4, 5].map((n) => (
      <span
        key={n}
        className={`w-1.5 h-1.5 rounded-full ${
          n <= count
            ? isBull
              ? 'bg-[#00E599]'
              : 'bg-[#FF3B5C]'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      />
    ))}
  </span>
);

/**
 * 5m candlestick tile with horizontal BullsEye zone bands,
 * volume/liquidity profile shelves along the right edge, and price tag.
 */
const MiniTileChart: React.FC<{ stock: StockSetup }> = ({ stock }) => {
  const isBull = stock.side === 'bullish' || stock.strength >= 0;
  const candles = stock.candles.slice(-30);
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
  const pad = Math.max(0.05, (maxP - minP) * 0.08);
  const lo = minP - pad;
  const hi = maxP + pad;
  const range = Math.max(0.01, hi - lo);

  const W = 240;
  const H = 88;
  const plotL = 4;
  const plotR = W - 50; // right edge holds white LTP pill
  const plotW = plotR - plotL;
  const yOf = (p: number) => 6 + ((hi - p) / range) * (H - 12);

  // Institutional horizontal liquidity & volume profile shelves across price levels
  const bucketCount = 16;
  const bucketVolumes = Array.from({ length: bucketCount }, () => 0);
  for (const c of candles) {
    const bIdx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(((c.close - lo) / range) * bucketCount))
    );
    bucketVolumes[bIdx] += c.volume;
    // Slight bleed into adjacent shelf for continuous liquidity cluster look
    if (bIdx > 0) bucketVolumes[bIdx - 1] += c.volume * 0.32;
    if (bIdx < bucketCount - 1) bucketVolumes[bIdx + 1] += c.volume * 0.32;
  }
  const maxBucketVol = Math.max(...bucketVolumes, 1);

  const obTopY = yOf(ob.obHigh);
  const obBotY = yOf(ob.obLow);
  const obH = Math.max(6, obBotY - obTopY);
  const lastY = yOf(stock.ltp);
  const zY = yOf(ob.zLevel);

  const accent = isBull ? '#00E599' : '#FF3B5C';
  const obFill = isBull ? 'rgba(0, 229, 153, 0.24)' : 'rgba(255, 59, 92, 0.24)';
  const stepX = plotW / Math.max(1, candles.length);
  const candleW = Math.max(2.2, Math.min(4.8, stepX * 0.62));
  const pillY = Math.max(4, Math.min(H - 18, lastY - 7));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-[88px] block rounded-md bg-slate-100/80 dark:bg-[#05080D] border border-slate-200/70 dark:border-white/[0.06]"
    >
      {/* Subtle Horizontal Grid */}
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1={plotL}
          x2={W - 4}
          y1={H * f}
          y2={H * f}
          stroke="currentColor"
          className="text-slate-200/80 dark:text-white/[0.05]"
          strokeWidth={0.7}
        />
      ))}

      {/* Secondary Step Zone Band */}
      {ob.stepZones[1] && (
        <rect
          x={plotL}
          y={yOf(ob.stepZones[1].high)}
          width={W - 8}
          height={Math.max(4, yOf(ob.stepZones[1].low) - yOf(ob.stepZones[1].high))}
          fill={isBull ? 'rgba(0, 229, 153, 0.09)' : 'rgba(255, 59, 92, 0.09)'}
        />
      )}

      {/* Horizontal Liquidity / Volume Profile Shelves spanning right-to-left */}
      {bucketVolumes.map((vol, idx) => {
        const ratio = vol / maxBucketVol;
        const barW = Math.max(14, ratio * (W * 0.76));
        const y = H - 6 - ((idx + 1) / bucketCount) * (H - 12);
        return (
          <rect
            key={idx}
            x={W - 4 - barW}
            y={y}
            width={barW}
            height={3.5}
            rx={0.6}
            fill={accent}
            fillOpacity={0.14 + ratio * 0.34}
          />
        );
      })}

      {/* Primary Order Block Shaded Band */}
      <rect
        x={plotL}
        y={obTopY}
        width={W - 8}
        height={obH}
        fill={obFill}
        stroke={accent}
        strokeOpacity={0.65}
        strokeWidth={0.85}
      />

      {/* Zone Z Dashed Trigger Level */}
      <line
        x1={plotL}
        x2={W - 50}
        y1={zY}
        y2={zY}
        stroke={accent}
        strokeDasharray="3 2"
        strokeWidth={0.75}
        strokeOpacity={0.8}
      />

      {/* 5m Candlesticks */}
      {candles.map((c, idx) => {
        const cx = plotL + idx * stepX + stepX / 2;
        const up = c.close >= c.open;
        const cColor = up ? '#00E599' : '#FF3B5C';
        const bTop = yOf(Math.max(c.open, c.close));
        const bBot = yOf(Math.min(c.open, c.close));
        const bH = Math.max(1.2, bBot - bTop);
        return (
          <g key={idx}>
            <line
              x1={cx}
              x2={cx}
              y1={yOf(c.high)}
              y2={yOf(c.low)}
              stroke={cColor}
              strokeWidth={0.9}
            />
            <rect
              x={cx - candleW / 2}
              y={bTop}
              width={candleW}
              height={bH}
              fill={cColor}
            />
          </g>
        );
      })}

      {/* Crisp White LTP Dashed Line + White Price Pill */}
      <line
        x1={plotL}
        x2={W - 52}
        y1={lastY}
        y2={lastY}
        stroke="#E2E8F0"
        strokeDasharray="2 2"
        strokeWidth={0.75}
        strokeOpacity={0.7}
      />
      <rect
        x={W - 52}
        y={pillY}
        width={49}
        height={14}
        rx={2.5}
        fill="#FFFFFF"
        stroke={accent}
        strokeWidth={0.75}
      />
      <text
        x={W - 27.5}
        y={pillY + 9.8}
        textAnchor="middle"
        className="fill-slate-950 text-[8px] font-mono font-bold"
      >
        {formatINR(stock.ltp)}
      </text>
    </svg>
  );
};

/**
 * Embedded Step-Zone Candlestick Chart for Liquidity Board Spotlight cards.
 */
const LiquiditySpotlightChart: React.FC<{ stock: StockSetup }> = ({ stock }) => {
  const isBull = stock.orderBlock.side === 'bullish';
  const candles = stock.candles.slice(-36);
  const ob = stock.orderBlock;

  const minP = Math.min(
    ...candles.map((c) => c.low),
    ob.invalidationLevel,
    ob.obLow,
    ob.target1Level,
    ob.target2Level,
    ...ob.stepZones.map((z) => z.low)
  );
  const maxP = Math.max(
    ...candles.map((c) => c.high),
    ob.invalidationLevel,
    ob.obHigh,
    ob.target1Level,
    ob.target2Level,
    ...ob.stepZones.map((z) => z.high)
  );
  const pad = Math.max(0.05, (maxP - minP) * 0.08);
  const lo = minP - pad;
  const hi = maxP + pad;
  const range = Math.max(0.01, hi - lo);

  const W = 340;
  const H = 142;
  const padL = 6;
  const padR = 54;
  const padT = 8;
  const padB = 18;
  const plotW = W - padL - padR;
  const yOf = (p: number) => padT + ((hi - p) / range) * (H - padT - padB);
  const stepX = plotW / Math.max(1, candles.length);
  const candleW = Math.max(2.6, Math.min(5.2, stepX * 0.62));

  const accent = isBull ? '#00E599' : '#FF3B5C';
  const invLabel = ob.invalidationLabel;
  const tPrefix = isBull ? 'R' : 'S';

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-[142px] block rounded-lg bg-slate-100/80 dark:bg-[#05080D] border border-slate-200/70 dark:border-white/[0.06]"
    >
      {/* Step-Zone Horizontal Bands + Labels */}
      {ob.stepZones.map((z, idx) => {
        const startRelIdx = Math.max(
          0,
          candles.length - Math.max(4, stock.candles.length - z.candleIndex)
        );
        const zx = Math.max(padL, padL + startRelIdx * stepX);
        const zy = yOf(z.high);
        const zh = Math.max(4, yOf(z.low) - zy);
        const isOb = z.kind === 'ob';
        return (
          <g key={idx}>
            <rect
              x={zx}
              y={zy}
              width={Math.max(24, W - zx - 4)}
              height={zh}
              fill={
                isBull
                  ? isOb
                    ? 'rgba(0, 229, 153, 0.24)'
                    : 'rgba(0, 229, 153, 0.10)'
                  : isOb
                  ? 'rgba(255, 59, 92, 0.24)'
                  : 'rgba(255, 59, 92, 0.10)'
              }
              stroke={accent}
              strokeOpacity={isOb ? 0.68 : 0.28}
              strokeWidth={isOb ? 0.9 : 0.6}
            />
            {idx < 3 && (
              <text
                x={Math.min(W - padR - 46, zx + 3)}
                y={Math.max(11, zy + 7)}
                className={`text-[7px] font-mono font-semibold ${
                  isBull ? 'fill-emerald-400' : 'fill-rose-400'
                }`}
              >
                {z.label}
              </text>
            )}
          </g>
        );
      })}

      {/* Target R1/R2 or S1/S2 Dashed Projections */}
      <line
        x1={padL}
        x2={W - padR}
        y1={yOf(ob.target1Level)}
        y2={yOf(ob.target1Level)}
        stroke={accent}
        strokeOpacity={0.55}
        strokeDasharray="3 3"
        strokeWidth={0.85}
      />
      <text
        x={W - padR - 4}
        y={Math.max(10, yOf(ob.target1Level) - 2.5)}
        textAnchor="end"
        className={`text-[7.5px] font-mono font-semibold ${
          isBull ? 'fill-emerald-400' : 'fill-rose-400'
        }`}
      >
        {tPrefix}1 {formatINR(ob.target1Level)}
      </text>

      {/* Invalidation Line (S1/R1) */}
      <line
        x1={padL}
        x2={W - padR}
        y1={yOf(ob.invalidationLevel)}
        y2={yOf(ob.invalidationLevel)}
        stroke="#F59E0B"
        strokeDasharray="4 3"
        strokeWidth={0.95}
      />
      <text
        x={W - padR - 4}
        y={Math.min(H - padB - 2, yOf(ob.invalidationLevel) + 8.5)}
        textAnchor="end"
        className="fill-amber-400 text-[7.5px] font-mono font-semibold"
      >
        {invLabel} {formatINR(ob.invalidationLevel)}
      </text>

      {/* Candlesticks */}
      {candles.map((c, idx) => {
        const cx = padL + idx * stepX + stepX / 2;
        const up = c.close >= c.open;
        const cColor = up ? '#00E599' : '#FF3B5C';
        const bTop = yOf(Math.max(c.open, c.close));
        const bBot = yOf(Math.min(c.open, c.close));
        return (
          <g key={idx}>
            <line
              x1={cx}
              x2={cx}
              y1={yOf(c.high)}
              y2={yOf(c.low)}
              stroke={cColor}
              strokeWidth={0.95}
            />
            <rect
              x={cx - candleW / 2}
              y={bTop}
              width={candleW}
              height={Math.max(1.4, bBot - bTop)}
              fill={cColor}
            />
          </g>
        );
      })}

      {/* X-Axis IST Timestamps */}
      {candles
        .filter((_, idx) => idx % 9 === 0 || idx === candles.length - 1)
        .map((c, idx, arr) => {
          const origIdx = candles.indexOf(c);
          return (
            <text
              key={`${c.time}-${idx}`}
              x={padL + origIdx * stepX + stepX / 2}
              y={H - 4}
              textAnchor={idx === arr.length - 1 ? 'end' : 'middle'}
              className="fill-slate-500 text-[7px] font-mono"
            >
              {c.time}
            </text>
          );
        })}

      {/* Live LTP Tag on Right Axis */}
      <rect
        x={W - 52}
        y={Math.max(4, Math.min(H - padB - 14, yOf(stock.ltp) - 7))}
        width={48}
        height={14}
        rx={2.5}
        fill="#FFFFFF"
        stroke={accent}
        strokeWidth={0.8}
      />
      <text
        x={W - 28}
        y={Math.max(4, Math.min(H - padB - 14, yOf(stock.ltp) - 7)) + 10}
        textAnchor="middle"
        className="fill-slate-950 text-[8.5px] font-mono font-bold"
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
        stroke={isBull ? '#00E599' : '#FF3B5C'}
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
  neutralMatches = [],
  searchQuery = '',
  isSearchingLive = false,
  notFoundQuery = null,
  sectorFlow,
  selectedSector,
  onSelectSector,
  onSelectStock,
  marketState = 'LIVE',
  isLoading = false,
}) => {
  const isMarketClosed = marketState === 'OFF';
  const [flowMode, setFlowMode] = useState<'combined' | 'flow'>('combined');
  const [boardView, setBoardView] = useState<'tiles' | 'table'>('tiles');
  const [sortMode, setSortMode] = useState<SortMode>('rank');
  const [hoveredSymbol, setHoveredSymbol] = useState<string | null>(null);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [bullLimit, setBullLimit] = useState(40);
  const [bearLimit, setBearLimit] = useState(40);

  const universeList = useMemo(
    () =>
      allStocks && allStocks.length > 0
        ? allStocks
        : [...bullishBoard, ...bearishBoard],
    [allStocks, bullishBoard, bearishBoard]
  );

  const funnelTotalCount = useMemo(
    () =>
      selectedSector === 'ALL'
        ? universeList.length
        : universeList.filter((s) => s.sector === selectedSector).length,
    [universeList, selectedSector]
  );

  // Funnel list: cap SVG to top 50 bullish + bottom 50 bearish so Flow Map stays 60fps with 2,000 stocks
  const funnelSorted = useMemo(() => {
    const list =
      selectedSector === 'ALL'
        ? universeList
        : universeList.filter((s) => s.sector === selectedSector);
    const sorted = [...list].sort((a, b) => b.strength - a.strength);
    if (sorted.length <= 100) return sorted;
    return [...sorted.slice(0, 50), ...sorted.slice(-50)];
  }, [universeList, selectedSector]);

  const hoveredStock = useMemo(
    () =>
      hoveredSymbol
        ? universeList.find((s) => s.symbol === hoveredSymbol) || null
        : null,
    [hoveredSymbol, universeList]
  );

  // Liquidity Board Spotlight Pair (1 Top Bullish + 1 Top Bearish, cycling 1..3)
  const bullPool = useMemo(() => bullishBoard.slice(0, 3), [bullishBoard]);
  const bearPool = useMemo(() => bearishBoard.slice(0, 3), [bearishBoard]);
  const spotlightCount = Math.max(1, Math.min(3, Math.max(bullPool.length, bearPool.length)));
  const activeIdx = spotlightIdx % spotlightCount;
  const spotlightBull = bullPool[activeIdx] || bullPool[0] || null;
  const spotlightBear = bearPool[activeIdx] || bearPool[0] || null;

  // Sort function for Bullish & Bearish all-stocks boards
  const sortStocks = (list: StockSetup[], isBull: boolean) => {
    const copy = [...list];
    if (sortMode === 'pct') {
      return copy.sort((a, b) =>
        isBull ? b.pctChange - a.pctChange : a.pctChange - b.pctChange
      );
    }
    if (sortMode === 'nearZ') {
      return copy.sort(
        (a, b) => Math.abs(a.distanceToZPct) - Math.abs(b.distanceToZPct)
      );
    }
    if (sortMode === 'conviction') {
      return copy.sort((a, b) => b.conviction - a.conviction);
    }
    return copy.sort((a, b) => a.boardRank - b.boardRank);
  };

  const sortedBullish = useMemo(
    () => sortStocks(bullishBoard, true),
    [bullishBoard, sortMode]
  );
  const sortedBearish = useMemo(
    () => sortStocks(bearishBoard, false),
    [bearishBoard, sortMode]
  );

  // Market Flow Map SVG (Trajectory Flow + Ranked Funnel + Bracket + Bezier Connectors)
  const renderFlowMapSvg = () => {
    const W = 748;
    const H = 485;
    const plotL = 26;
    const plotR = 398;
    const funnelX = 414;
    const funnelW = 136;
    const plotW = plotR - plotL;
    const padT = 18;
    const padB = 22;
    const plotH = H - padT - padB;
    const minStr = -2.8;
    const maxStr = 2.8;

    const yOfStrength = (str: number) => {
      const clamped = Math.max(minStr, Math.min(maxStr, str));
      return padT + ((maxStr - clamped) / (maxStr - minStr)) * plotH;
    };

    const rowCount = Math.max(1, funnelSorted.length);
    const rowH = plotH / rowCount;
    const bullInFunnel = funnelSorted.filter((s) => s.side === 'bullish').length;
    const bearInFunnel = funnelSorted.filter((s) => s.side === 'bearish').length;
    const topBracketCount = Math.min(10, bullInFunnel);
    const botBracketCount = Math.min(10, bearInFunnel);

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none">
        {/* Strength Axis Grid Lines */}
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
                    ? 'text-slate-300 dark:text-slate-600'
                    : 'text-slate-200/70 dark:text-white/[0.06]'
                }
                strokeDasharray={lvl === 0 ? 'none' : '3 3'}
                strokeWidth={lvl === 0 ? 1.2 : 0.8}
              />
              <text
                x={plotL - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[9px] font-mono"
              >
                {lvl > 0 ? `+${lvl}` : lvl}
              </text>
            </g>
          );
        })}

        {/* Vertical Time Grid Guides */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
          const x = plotL + frac * (plotW - 4);
          return (
            <line
              key={idx}
              x1={x}
              x2={x}
              y1={padT}
              y2={H - padB}
              stroke="currentColor"
              className="text-slate-200/50 dark:text-white/[0.04]"
              strokeDasharray="2 4"
              strokeWidth={0.8}
            />
          );
        })}

        {/* Intraday Trajectory Curves (09:15 Open -> Now) */}
        {funnelSorted.map((stock) => {
          const series = stock.strengthSeries;
          const isPick = stock.ruleStatus === 'PICK';
          const isHovered = hoveredSymbol === stock.symbol;
          const isBull = stock.strength >= 0;
          const pts = series.map((val, idx) => {
            const x = plotL + (idx / Math.max(1, series.length - 1)) * (plotW - 4);
            const y = yOfStrength(val);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          });

          const color =
            stock.side === 'bullish'
              ? '#00E599'
              : stock.side === 'bearish'
              ? '#FF3B5C'
              : isBull
              ? 'rgba(0,229,153,0.45)'
              : 'rgba(255,59,92,0.45)';
          const opacity = isHovered
            ? 1
            : hoveredSymbol
            ? 0.14
            : isPick
            ? 0.92
            : 0.34;

          return (
            <path
              key={`traj-${stock.symbol}`}
              d={`M ${pts.join(' L ')}`}
              fill="none"
              stroke={color}
              strokeWidth={isHovered ? 2.4 : isPick ? 1.55 : 0.85}
              strokeOpacity={opacity}
              className="transition-opacity cursor-pointer"
              onMouseEnter={() => setHoveredSymbol(stock.symbol)}
              onMouseLeave={() => setHoveredSymbol(null)}
              onClick={() => onSelectStock(stock)}
            />
          );
        })}

        {/* Vertical Divider before Ranked Funnel */}
        <line
          x1={funnelX - 8}
          x2={funnelX - 8}
          y1={padT}
          y2={H - padB}
          stroke="currentColor"
          className="text-slate-300 dark:text-white/[0.12]"
          strokeWidth={1}
        />

        {/* Top Bullish Bracket Highlight */}
        {topBracketCount > 0 && (
          <rect
            x={funnelX - 4}
            y={padT - 2}
            width={funnelW + 8}
            height={topBracketCount * rowH + 4}
            fill="rgba(0, 229, 153, 0.08)"
            stroke="#00E599"
            strokeWidth={1.1}
            rx={3}
          />
        )}

        {/* Top Bearish Bracket Highlight */}
        {botBracketCount > 0 && (
          <rect
            x={funnelX - 4}
            y={H - padB - botBracketCount * rowH - 2}
            width={funnelW + 8}
            height={botBracketCount * rowH + 4}
            fill="rgba(255, 59, 92, 0.08)"
            stroke="#FF3B5C"
            strokeWidth={1.1}
            rx={3}
          />
        )}

        {/* Ranked Strength Funnel Bars + Top Ticker Labels + Bezier Flow Connectors */}
        {funnelSorted.map((stock, idx) => {
          const barY = padT + idx * rowH + 0.6;
          const barH = Math.max(2.2, rowH - 1.4);
          const isBull = stock.strength >= 0;
          const normLen = Math.min(1, stock.absStrength / 2.5);
          const barW = Math.max(10, normLen * (funnelW - 8));
          const isPick = stock.ruleStatus === 'PICK';
          const isHovered = hoveredSymbol === stock.symbol;
          const color =
            stock.side === 'bullish'
              ? '#00E599'
              : stock.side === 'bearish'
              ? '#FF3B5C'
              : '#64748B';

          const isTopBull = idx < 5 && stock.side === 'bullish';
          const isTopBear =
            idx >= funnelSorted.length - 5 && stock.side === 'bearish';
          const showConnector = isTopBull || isTopBear;
          const targetY = isTopBull
            ? padT + (idx / 4) * (plotH * 0.42)
            : H -
              padB -
              ((funnelSorted.length - 1 - idx) / 4) * (plotH * 0.42);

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
                fillOpacity={isHovered ? 1 : isPick ? 0.94 : 0.62}
              />
              {showConnector && (
                <>
                  <path
                    d={`M ${funnelX + funnelW + 5} ${barY + barH / 2} C ${
                      funnelX + funnelW + 24
                    } ${barY + barH / 2}, ${funnelX + funnelW + 24} ${targetY}, ${
                      funnelX + funnelW + 42
                    } ${targetY}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={isHovered ? 1.8 : 1}
                    strokeOpacity={isHovered ? 0.95 : 0.48}
                  />
                  <text
                    x={funnelX + funnelW + 46}
                    y={targetY + 3}
                    className={`text-[9px] font-mono font-semibold ${
                      isBull
                        ? 'fill-emerald-600 dark:fill-[#00E599]'
                        : 'fill-rose-600 dark:fill-[#FF3B5C]'
                    }`}
                  >
                    {stock.symbol} {stock.pctChange >= 0 ? '+' : ''}
                    {stock.pctChange.toFixed(1)}%
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* Footer Timeline Labels */}
        <text x={plotL} y={H - 6} className="fill-slate-400 text-[9px] font-mono">
          09:15 Open
        </text>
        <text
          x={(plotL + plotR) / 2}
          y={H - 6}
          textAnchor="middle"
          className="fill-slate-400 text-[9px] font-mono"
        >
          12:30 IST
        </text>
        <text
          x={plotR - 2}
          y={H - 6}
          textAnchor="end"
          className="fill-slate-400 text-[9px] font-mono"
        >
          {isMarketClosed ? 'Close' : 'Now'}
        </text>
        <text
          x={funnelX + funnelW / 2}
          y={H - 6}
          textAnchor="middle"
          className="fill-slate-400 text-[9px] font-mono"
        >
          Ranked Funnel ({funnelTotalCount})
        </text>
      </svg>
    );
  };

  const renderSectorLadder = () => (
    <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-[505px] overflow-y-auto">
      {sectorFlow.length === 0 ? (
        <div className="px-3 py-8 text-center text-[11px] text-slate-500 dark:text-slate-400">
          {isLoading ? 'Loading live Indian sectors...' : 'No sector data'}
        </div>
      ) : null}
      {sectorFlow.map((sec) => {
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
            onClick={() => onSelectSector(isSelected ? 'ALL' : sec.sector)}
            className={`w-full text-left px-3 py-1.5 transition-colors hover:bg-slate-100/70 dark:hover:bg-white/[0.04] ${
              isSelected ? 'bg-[#00E599]/10' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-display font-semibold text-slate-900 dark:text-white truncate">
                {sec.sector}
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums font-semibold shrink-0 ${
                  sec.avgPctChange >= 0
                    ? 'text-emerald-600 dark:text-[#00E599]'
                    : 'text-rose-600 dark:text-[#FF3B5C]'
                }`}
              >
                {sec.avgPctChange >= 0 ? '+' : ''}
                {sec.avgPctChange.toFixed(2)}%
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-[2px] flex-1">
                {Array.from({ length: 10 }, (_, tIdx) => (
                  <span
                    key={tIdx}
                    className={`h-1.5 flex-1 rounded-[1px] ${
                      tIdx < filledTicks
                        ? isBull
                          ? 'bg-[#00E599]'
                          : 'bg-[#FF3B5C]'
                        : 'bg-slate-200 dark:bg-white/[0.08]'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[9.5px] font-mono tabular-nums text-slate-400 shrink-0">
                {sec.bullishCount}B/{sec.bearishCount}S
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );

  const renderSpotlightCard = (stock: StockSetup | null, side: 'bullish' | 'bearish') => {
    if (!stock) {
      return (
        <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
          {isLoading
            ? `Loading top ${side} NSE setup...`
            : `No ${side} setup matches the active filter.`}
        </div>
      );
    }
    const isBull = side === 'bullish';
    const ob = stock.orderBlock;
    const invLabel = ob.invalidationLabel;
    const tPrefix = isBull ? 'R' : 'S';

    return (
      <button
        type="button"
        onMouseEnter={() => setHoveredSymbol(stock.symbol)}
        onMouseLeave={() => setHoveredSymbol(null)}
        onClick={() => onSelectStock(stock)}
        className={`w-full text-left p-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] ${
          isBull
            ? 'border-b border-slate-200 dark:border-white/[0.08] bg-gradient-to-b from-[#00E599]/[0.06] to-transparent'
            : 'bg-gradient-to-b from-[#FF3B5C]/[0.06] to-transparent'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-7 h-7 rounded-md text-[10px] font-mono font-bold inline-flex items-center justify-center shrink-0 border ${
                isBull
                  ? 'bg-[#00E599]/15 border-[#00E599]/40 text-emerald-700 dark:text-[#00E599]'
                  : 'bg-[#FF3B5C]/15 border-[#FF3B5C]/40 text-rose-700 dark:text-[#FF3B5C]'
              }`}
            >
              {getMonogram(stock.symbol)}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-display font-bold text-slate-900 dark:text-white truncate">
                {stock.symbol}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {stock.sector}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <MiniSparkline stock={stock} />
            <div className="text-right font-mono tabular-nums">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                ₹{formatINR(stock.ltp)}
              </div>
              <div
                className={`text-[10px] font-semibold ${
                  isBull
                    ? 'text-emerald-600 dark:text-[#00E599]'
                    : 'text-rose-600 dark:text-[#FF3B5C]'
                }`}
              >
                {stock.pctChange >= 0 ? '+' : ''}
                {stock.pctChange.toFixed(2)}% · #{stock.boardRank}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Telemetry Grid */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] font-mono tabular-nums mb-2 px-0.5">
          <div className="flex justify-between">
            <span className="text-slate-500">RANK</span>
            <span className="text-slate-800 dark:text-slate-200 font-medium">
              p{stock.percentile.toFixed(1)} · #{stock.boardRank}/{stock.boardTotal}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">CONV</span>
            <span className="inline-flex items-center gap-1.5 text-slate-900 dark:text-white font-semibold">
              {stock.conviction}
              <ConvictionDots count={stock.convictionDots} isBull={isBull} />
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Z / {invLabel}</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              {formatINR(ob.zLevel)} ·{' '}
              <span className="text-amber-500">{formatINR(ob.invalidationLevel)}</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">
              {tPrefix}1 / {tPrefix}2
            </span>
            <span className="text-slate-800 dark:text-slate-200">
              {formatINR(ob.target1Level)} · {formatINR(ob.target2Level)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">VWAP</span>
            <span className="text-slate-800 dark:text-slate-200">
              {formatINR(stock.vwap)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">R:R</span>
            <span
              className={`font-semibold ${
                isBull
                  ? 'text-emerald-600 dark:text-[#00E599]'
                  : 'text-rose-600 dark:text-[#FF3B5C]'
              }`}
            >
              1:{ob.rrRatio.toFixed(1)} · {stock.ruleStatus}
            </span>
          </div>
        </div>

        {/* Embedded Step-Zone Candlestick Chart */}
        <LiquiditySpotlightChart stock={stock} />
      </button>
    );
  };

  const renderAllStocksTileBoard = (
    title: string,
    side: 'bullish' | 'bearish',
    rows: StockSetup[],
    limit: number,
    onUpdateLimit: (next: number) => void
  ) => {
    const isBull = side === 'bullish';
    const invLabel = isBull ? 'S1' : 'R1';
    const visibleRows = rows.slice(0, limit);
    const hasMore = rows.length > visibleRows.length;
    const nowMs = Date.now();

    return (
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] overflow-hidden">
        <div
          className={`px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2 ${
            isBull
              ? 'bg-emerald-500/[0.04] dark:bg-[#00E599]/[0.05]'
              : 'bg-rose-500/[0.04] dark:bg-[#FF3B5C]/[0.05]'
          }`}
        >
          <div className="flex items-center gap-2">
            {isBull ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-500 dark:text-[#00E599] shrink-0" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-rose-500 dark:text-[#FF3B5C]" />
            )}
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {title}
            </h2>
            <span
              className={`text-xs font-mono font-bold tabular-nums ${
                isBull
                  ? 'text-emerald-600 dark:text-[#00E599]'
                  : 'text-rose-600 dark:text-[#FF3B5C]'
              }`}
            >
              ({rows.length})
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Showing {visibleRows.length}/{rows.length} · 5m BullsEye
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            {isLoading
              ? `Loading live ${side} NSE & BSE stocks from TradingView & NSE India...`
              : isSearchingLive && searchQuery.trim()
              ? `Searching live market for "${searchQuery.trim()}"...`
              : notFoundQuery
              ? `Not found searched symbol "${notFoundQuery}" in live market.`
              : `No ${side} stocks match the current filter.`}
          </div>
        ) : (
          <>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleRows.map((stock) => {
                const isPick = stock.ruleStatus === 'PICK';
                const isHovered = hoveredSymbol === stock.symbol;
                const isFreshTick = Boolean(
                  stock.lastTickAt && nowMs - stock.lastTickAt < 900
                );
                const tickFlashClass =
                  isFreshTick && stock.lastTickDir === 'up'
                    ? 'ring-1 ring-[#00E599]/80 bg-[#00E599]/[0.09]'
                    : isFreshTick && stock.lastTickDir === 'down'
                    ? 'ring-1 ring-[#FF3B5C]/80 bg-[#FF3B5C]/[0.09]'
                    : '';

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
                          ? 'border-[#00E599]/80 bg-[#00E599]/[0.06] hover:bg-[#00E599]/[0.1]'
                          : 'border-[#FF3B5C]/80 bg-[#FF3B5C]/[0.06] hover:bg-[#FF3B5C]/[0.1]'
                        : isHovered
                        ? isBull
                          ? 'border-[#00E599]/50 bg-slate-50 dark:bg-[#0D141C]'
                          : 'border-[#FF3B5C]/50 bg-slate-50 dark:bg-[#0D141C]'
                        : isBull
                        ? 'border-emerald-200/80 dark:border-[#00E599]/25 bg-slate-50/60 dark:bg-[#070B10] hover:border-[#00E599]/55'
                        : 'border-rose-200/80 dark:border-[#FF3B5C]/25 bg-slate-50/60 dark:bg-[#070B10] hover:border-[#FF3B5C]/55'
                    } ${tickFlashClass}`}
                  >
                    {/* Tile Header: Monogram + Symbol + Rank */}
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded text-[9px] font-mono font-bold inline-flex items-center justify-center shrink-0 ${
                            isBull
                              ? 'bg-[#00E599]/15 text-emerald-700 dark:text-[#00E599]'
                              : 'bg-[#FF3B5C]/15 text-rose-700 dark:text-[#FF3B5C]'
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
                      <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/[0.12] text-slate-600 dark:text-slate-300 shrink-0">
                        {String(stock.boardRank).padStart(2, '0')}
                      </span>
                    </div>

                    {/* % Change + OI Build-Up + Conviction Dots */}
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span
                        className={`text-xs font-mono font-bold tabular-nums ${
                          isBull
                            ? 'text-emerald-600 dark:text-[#00E599]'
                            : 'text-rose-600 dark:text-[#FF3B5C]'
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

                    {/* Live Candlesticks + OB Band + Volume Profile + White LTP Tag */}
                    <MiniTileChart stock={stock} />

                    {/* Footer: Z / S1 + R:R + Rule */}
                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        Z {formatINR(stock.orderBlock.zLevel)} · {invLabel}{' '}
                        {formatINR(stock.orderBlock.invalidationLevel)}
                      </span>
                      <span
                        className={`font-semibold ${
                          isPick
                            ? isBull
                              ? 'text-emerald-600 dark:text-[#00E599]'
                              : 'text-rose-600 dark:text-[#FF3B5C]'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        1:{stock.orderBlock.rrRatio.toFixed(1)} · {stock.ruleStatus}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {hasMore && (
              <div className="px-3 pb-3 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateLimit(limit + 60)}
                  className="px-3 py-1.5 text-xs font-mono font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#05080D] text-slate-700 dark:text-slate-200 hover:border-[#00E599]/50 transition-colors"
                >
                  Load +60 more ({rows.length - visibleRows.length} left)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateLimit(rows.length)}
                  className="px-3 py-1.5 text-xs font-mono font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Show All ({rows.length})
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderAllStocksTableBoard = (
    title: string,
    side: 'bullish' | 'bearish',
    rows: StockSetup[],
    limit: number,
    onUpdateLimit: (next: number) => void
  ) => {
    const isBull = side === 'bullish';
    const invLabel = isBull ? 'S1' : 'R1';
    const visibleRows = rows.slice(0, Math.max(60, limit));
    const hasMore = rows.length > visibleRows.length;
    const nowMs = Date.now();

    return (
      <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] overflow-hidden">
        <div
          className={`px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2 ${
            isBull
              ? 'bg-emerald-500/[0.04] dark:bg-[#00E599]/[0.05]'
              : 'bg-rose-500/[0.04] dark:bg-[#FF3B5C]/[0.05]'
          }`}
        >
          <div className="flex items-center gap-2">
            {isBull ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-500 dark:text-[#00E599]" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-rose-500 dark:text-[#FF3B5C]" />
            )}
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {title}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({rows.length})
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Showing {visibleRows.length}/{rows.length} · Z / {invLabel}
          </span>
        </div>

        <div className="overflow-x-auto">
          {rows.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {isLoading
                ? `Loading live ${side} NSE & BSE stocks...`
                : isSearchingLive && searchQuery.trim()
                ? `Searching live market for "${searchQuery.trim()}"...`
                : notFoundQuery
                ? `Not found searched symbol "${notFoundQuery}" in live market.`
                : `No ${side} stocks match the current filter.`}
            </div>
          ) : (
            <>
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-[#05080D] border-b border-slate-200 dark:border-white/[0.08] text-[11px] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pl-3 pr-2 font-medium">Rank</th>
                    <th className="py-2 px-2 font-medium">Symbol</th>
                    <th className="py-2 px-2 font-medium text-right">
                      {isMarketClosed ? 'Close / %' : 'LTP / %'}
                    </th>
                    <th className="py-2 px-2 font-medium text-right">Z / {invLabel}</th>
                    <th className="py-2 pl-2 pr-3 font-medium text-right">Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                  {visibleRows.map((stock) => {
                    const isPick = stock.ruleStatus === 'PICK';
                    const isFreshTick = Boolean(
                      stock.lastTickAt && nowMs - stock.lastTickAt < 900
                    );
                    const rowFlash =
                      isFreshTick && stock.lastTickDir === 'up'
                        ? 'bg-[#00E599]/[0.14]'
                        : isFreshTick && stock.lastTickDir === 'down'
                        ? 'bg-[#FF3B5C]/[0.14]'
                        : '';
                    return (
                      <tr
                        key={stock.symbol}
                        onClick={() => onSelectStock(stock)}
                        className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.04] ${
                          rowFlash ||
                          (isPick
                            ? isBull
                              ? 'bg-[#00E599]/[0.05]'
                              : 'bg-[#FF3B5C]/[0.05]'
                            : '')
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
                                ? 'text-emerald-600 dark:text-[#00E599]'
                                : 'text-rose-600 dark:text-[#FF3B5C]'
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
                                  ? 'bg-[#00E599]/15 text-emerald-700 dark:text-[#00E599]'
                                  : 'bg-[#FF3B5C]/15 text-rose-700 dark:text-[#FF3B5C]'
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
              {hasMore && (
                <div className="p-3 flex items-center justify-center gap-2 border-t border-slate-100 dark:border-white/[0.05]">
                  <button
                    type="button"
                    onClick={() => onUpdateLimit(Math.max(60, limit) + 100)}
                    className="px-3 py-1.5 text-xs font-mono font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#05080D] text-slate-700 dark:text-slate-200 hover:border-[#00E599]/50 transition-colors"
                  >
                    Load +100 more ({rows.length - visibleRows.length} left)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLimit(rows.length)}
                    className="px-3 py-1.5 text-xs font-mono font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Show All ({rows.length})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* SECTION 1: Market Flow Map (Sector Ladder + Trajectory Curves + Ranked Funnel) + Liquidity Board */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left/Main (8 cols): Market Flow Map */}
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Market Flow Map
              </h1>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {hoveredStock
                  ? `${hoveredStock.symbol} · ₹${formatINR(hoveredStock.ltp)} (${
                      hoveredStock.pctChange >= 0 ? '+' : ''
                    }${hoveredStock.pctChange.toFixed(2)}%) · Strength ${
                      hoveredStock.strength >= 0 ? '+' : ''
                    }${hoveredStock.strength.toFixed(2)}x · Z ${formatINR(
                      hoveredStock.orderBlock.zLevel
                    )}`
                  : 'Sector Flow ticks + 09:15 Open intraday paths converging into ranked Bullish & Bearish funnel'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#05080D] border border-slate-200 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setFlowMode('combined')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  flowMode === 'combined'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Flow + Sector
              </button>
              <button
                type="button"
                onClick={() => setFlowMode('flow')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  flowMode === 'flow'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Full Flow
              </button>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 bg-slate-50/70 dark:bg-[#05080D]">
            {flowMode === 'combined' && (
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/[0.08]">
                <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Sector Flow ({sectorFlow.length})</span>
                  {selectedSector !== 'ALL' ? (
                    <button
                      type="button"
                      onClick={() => onSelectSector('ALL')}
                      className="text-emerald-600 dark:text-[#00E599] hover:underline normal-case"
                    >
                      All Sectors
                    </button>
                  ) : (
                    <span>Click to filter</span>
                  )}
                </div>
                {renderSectorLadder()}
              </div>
            )}

            <div
              className={`${
                flowMode === 'combined' ? 'lg:col-span-8' : 'lg:col-span-12'
              } p-2.5 flex items-center`}
            >
              {renderFlowMapSvg()}
            </div>
          </div>
        </div>

        {/* Right (4 cols): Liquidity Board Spotlight (Top Bullish + Top Bearish Step-Zone Charts) */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Liquidity Board
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Top Bullish & Bearish step-zone charts
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setSpotlightIdx((i) => (i - 1 + spotlightCount) % spotlightCount)
                }
                aria-label="Previous Liquidity Board pair"
                className="p-1 rounded border border-slate-200 dark:border-white/[0.1] text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-300 px-1">
                {activeIdx + 1}/{spotlightCount}
              </span>
              <button
                type="button"
                onClick={() => setSpotlightIdx((i) => (i + 1) % spotlightCount)}
                aria-label="Next Liquidity Board pair"
                className="p-1 rounded border border-slate-200 dark:border-white/[0.1] text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-between">
            {renderSpotlightCard(spotlightBull, 'bullish')}
            {renderSpotlightCard(spotlightBear, 'bearish')}
          </div>
        </div>
      </div>

      {/* SECTION 2: ALL BULLISH & BEARISH STOCKS ON ONE PAGE */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {isMarketClosed ? 'Closing' : 'Live'} Bullish & Bearish BullsEye Boards — All India Market Stocks ({bullishBoard.length + bearishBoard.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Every Bullish and Bearish stock displayed with 5m BullsEye zone, horizontal liquidity profile, and {isMarketClosed ? 'Closing' : 'LTP'} tag · Click any card for full chart
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort stock boards"
              className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#0A0E15] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#00E599]"
            >
              <option value="rank">Sort: Strength Rank</option>
              <option value="pct">Sort: % Change</option>
              <option value="nearZ">Sort: Closest to Z</option>
              <option value="conviction">Sort: Conviction</option>
            </select>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0A0E15] border border-slate-200 dark:border-white/[0.1]">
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
        </div>

        {isSearchingLive &&
          bullishBoard.length === 0 &&
          bearishBoard.length === 0 &&
          neutralMatches.length === 0 && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-4 py-3 text-xs font-mono text-emerald-700 dark:text-[#00E599]">
              Searching live NSE &amp; BSE market for &ldquo;{searchQuery.trim()}&rdquo;...
            </div>
          )}

        {!isSearchingLive &&
          notFoundQuery &&
          bullishBoard.length === 0 &&
          bearishBoard.length === 0 &&
          neutralMatches.length === 0 && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/[0.07] px-4 py-4 text-center">
              <div className="text-xs font-mono font-semibold text-rose-600 dark:text-[#FF3B5C]">
                Not found searched symbol &ldquo;{notFoundQuery}&rdquo; in live market.
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Checked all live NSE &amp; BSE listed stocks, ETFs, and company names.
              </div>
            </div>
          )}

        {searchQuery.trim() && neutralMatches.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0E15] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between bg-slate-50 dark:bg-white/[0.03]">
              <h3 className="text-xs font-display font-bold text-slate-900 dark:text-white">
                Matched Flat / Neutral Live Stocks ({neutralMatches.length})
              </h3>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Click any match to inspect chart
              </span>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {neutralMatches.slice(0, 24).map((stock) => (
                <button
                  key={stock.symbol}
                  type="button"
                  onClick={() => onSelectStock(stock)}
                  className="text-left rounded-lg p-2.5 border border-slate-200 dark:border-white/[0.1] bg-slate-50/70 dark:bg-[#070B10] hover:border-[#00E599]/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-display font-bold text-slate-900 dark:text-white truncate">
                      {stock.symbol}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {stock.exchange || 'NSE'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-800 dark:text-slate-200 font-semibold">
                      ₹{formatINR(stock.ltp)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {stock.pctChange >= 0 ? '+' : ''}
                      {stock.pctChange.toFixed(2)}%
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-1">
                    {stock.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          {boardView === 'tiles' ? (
            <>
              {renderAllStocksTileBoard(
                'Bullish Stocks',
                'bullish',
                sortedBullish,
                bullLimit,
                setBullLimit
              )}
              {renderAllStocksTileBoard(
                'Bearish Stocks',
                'bearish',
                sortedBearish,
                bearLimit,
                setBearLimit
              )}
            </>
          ) : (
            <>
              {renderAllStocksTableBoard(
                'Bullish Stocks',
                'bullish',
                sortedBullish,
                bullLimit,
                setBullLimit
              )}
              {renderAllStocksTableBoard(
                'Bearish Stocks',
                'bearish',
                sortedBearish,
                bearLimit,
                setBearLimit
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
