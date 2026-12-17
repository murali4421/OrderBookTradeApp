import React, { useState } from 'react';
import { Calculator } from 'lucide-react';

export const PlaybookView: React.FC = () => {
  const [capital, setCapital] = useState(500000);
  const [riskPct, setRiskPct] = useState(1.0);
  const [zPrice, setZPrice] = useState(1290);
  const [stopPrice, setStopPrice] = useState(1278);

  const riskBudget = capital * (riskPct / 100);
  const riskPerShare = Math.max(0.05, Math.abs(zPrice - stopPrice));
  const shares = Math.floor(riskBudget / riskPerShare);
  const isLong = zPrice >= stopPrice;
  const target2R = isLong ? zPrice + riskPerShare * 2 : zPrice - riskPerShare * 2;
  const target3R = isLong ? zPrice + riskPerShare * 3 : zPrice - riskPerShare * 3;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Methodology & Rules */}
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-5 space-y-5">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              BullsEye Trading Playbook
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Structured intraday workflow for Indian NSE stocks — eliminating emotional chart-flipping through objective strength rankings and 5-minute institutional zones.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] space-y-2">
              <div className="text-xs font-display font-semibold text-emerald-600 dark:text-emerald-400">
                01. Directional Strength & Boards
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Every NSE stock is scored in real time by measuring how far price has traveled from Today&apos;s Open in one direction, normalized by its typical daily range (ATR). Bullish and Bearish boards sort stocks by percentile rank (e.g. <span className="font-mono">p99.8 · #1/45</span>).
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] space-y-2">
              <div className="text-xs font-display font-semibold text-emerald-600 dark:text-emerald-400">
                02. 5-Minute BullsEye Zone
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                On completed 5-minute candles, a Bullish BullsEye zone is the last bearish candle immediately preceding an impulsive upward displacement that triggers a Break of Structure (<span className="font-mono">BOS</span>). A Bearish BullsEye zone is the mirror opposite before a downward break.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] space-y-2">
              <div className="text-xs font-display font-semibold text-emerald-600 dark:text-emerald-400">
                03. Z, S1 / R1 & Risk Invalidation
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <span className="font-mono font-semibold">Z</span> marks the primary BullsEye zone edge where setups are planned. <span className="font-mono font-semibold">S1</span> sits just below a bullish zone and <span className="font-mono font-semibold">R1</span> sits just above a bearish zone—defining exact invalidation and risk per share (<span className="font-mono">|Z − S1|</span>).
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] space-y-2">
              <div className="text-xs font-display font-semibold text-emerald-600 dark:text-emerald-400">
                04. PICK Filtering & Sector Caps
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Only top-3 qualifying setups per side earn <span className="font-mono font-semibold">PICK</span> status. Stocks are automatically skipped if an event risk is flagged, if price is over-extended from <span className="font-mono">Z</span>, or if the sector already holds 2 picks (<span className="font-mono">2/2 Sector Cap</span>).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Standalone Position Sizing Calculator */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-emerald-500" />
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Position Sizing Calculator
          </h2>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">
              Trading Capital (₹)
            </label>
            <input
              type="number"
              step={25000}
              value={capital}
              onChange={(e) => setCapital(Math.max(1000, Number(e.target.value)))}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">
              Risk Per Trade (%)
            </label>
            <input
              type="number"
              step={0.25}
              min={0.1}
              max={5}
              value={riskPct}
              onChange={(e) => setRiskPct(Math.max(0.1, Number(e.target.value)))}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Zone Z Price (₹)
              </label>
              <input
                type="number"
                step="0.5"
                value={zPrice}
                onChange={(e) => setZPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                S1 / R1 Stop (₹)
              </label>
              <input
                type="number"
                step="0.5"
                value={stopPrice}
                onChange={(e) => setStopPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs font-mono tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Direction</span>
            <span
              className={
                isLong
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-rose-600 dark:text-rose-400 font-semibold'
              }
            >
              {isLong ? 'BULLISH (Z > S1)' : 'BEARISH (Z < R1)'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Max Risk Budget</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              ₹{Math.round(riskBudget).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Risk / Share</span>
            <span className="text-slate-900 dark:text-white">
              ₹{riskPerShare.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Position Size</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
              {shares} shares
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Target 1 (1:2R)</span>
            <span className="text-slate-800 dark:text-slate-200">
              ₹{target2R.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Target 2 (1:3R)</span>
            <span className="text-slate-800 dark:text-slate-200">
              ₹{target3R.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
