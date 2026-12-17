import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { FNO_UNIVERSE } from '../data/fnoUniverse';
import { getIstMarketSchedule } from '../data/marketSchedule';
import { JournalEntry } from '../types/market';

interface LogTradeModalProps {
  isOpen: boolean;
  initialDraft?: Partial<JournalEntry> | null;
  onClose: () => void;
  onSave: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void;
}

export const LogTradeModal: React.FC<LogTradeModalProps> = ({
  isOpen,
  initialDraft,
  onClose,
  onSave,
}) => {
  const today = getIstMarketSchedule().istDate;
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [symbol, setSymbol] = useState('LUPIN');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [qty, setQty] = useState(425);
  const [entryPrice, setEntryPrice] = useState(2174);
  const [exitPrice, setExitPrice] = useState(2202);
  const [zLevel, setZLevel] = useState<string>('');
  const [stopLevel, setStopLevel] = useState<string>('');
  const [setupTag, setSetupTag] = useState('Bullish PICK · 5m OB');
  const [followedRules, setFollowedRules] = useState(true);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFromDate(initialDraft?.fromDate || today);
    setToDate(initialDraft?.toDate || today);
    setSymbol(initialDraft?.symbol || 'LUPIN');
    setSide(initialDraft?.side || 'LONG');
    setQty(initialDraft?.qty || 425);
    setEntryPrice(initialDraft?.entryPrice || 2174);
    setExitPrice(initialDraft?.exitPrice || 2202);
    setZLevel(initialDraft?.zLevel ? String(initialDraft.zLevel) : '');
    setStopLevel(initialDraft?.stopLevel ? String(initialDraft.stopLevel) : '');
    setSetupTag(initialDraft?.setupTag || 'Bullish PICK · 5m OB');
    setFollowedRules(initialDraft?.followedRules ?? true);
    setNotes(initialDraft?.notes || '');
  }, [isOpen, initialDraft, today]);

  if (!isOpen) return null;

  const pnl =
    side === 'LONG'
      ? (exitPrice - entryPrice) * qty
      : (entryPrice - exitPrice) * qty;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      fromDate,
      toDate: toDate < fromDate ? fromDate : toDate,
      symbol: symbol.trim().toUpperCase(),
      side,
      qty: Math.max(1, Number(qty)),
      entryPrice: Number(entryPrice),
      exitPrice: Number(exitPrice),
      zLevel: zLevel ? Number(zLevel) : undefined,
      stopLevel: stopLevel ? Number(stopLevel) : undefined,
      setupTag,
      followedRules,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Log F&O Trade
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record intraday or multi-day Order Block setups
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Symbol
              </label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white"
              >
                {FNO_UNIVERSE.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Side
              </label>
              <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSide('LONG')}
                  className={`py-2 font-semibold ${
                    side === 'LONG'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-50 dark:bg-[#070B10] text-slate-500'
                  }`}
                >
                  LONG
                </button>
                <button
                  type="button"
                  onClick={() => setSide('SHORT')}
                  className={`py-2 font-semibold ${
                    side === 'SHORT'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-50 dark:bg-[#070B10] text-slate-500'
                  }`}
                >
                  SHORT
                </button>
              </div>
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Entry (₹)
              </label>
              <input
                type="number"
                step="0.05"
                value={entryPrice}
                onChange={(e) => setEntryPrice(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Exit (₹)
              </label>
              <input
                type="number"
                step="0.05"
                value={exitPrice}
                onChange={(e) => setExitPrice(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Zone Z
              </label>
              <input
                type="number"
                step="0.05"
                value={zLevel}
                onChange={(e) => setZLevel(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                {side === 'LONG' ? 'S1 Stop' : 'R1 Stop'}
              </label>
              <input
                type="number"
                step="0.05"
                value={stopLevel}
                onChange={(e) => setStopLevel(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Setup Tag
              </label>
              <select
                value={setupTag}
                onChange={(e) => setSetupTag(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
              >
                <option value="Bullish PICK · 5m OB">Bullish PICK · 5m OB</option>
                <option value="Bearish PICK · 5m OB">Bearish PICK · 5m OB</option>
                <option value="Liquidity Sweep + OB">Liquidity Sweep + OB</option>
                <option value="Sector Flow Continuation">Sector Flow Continuation</option>
                <option value="Discretionary Scalp">Discretionary Scalp</option>
              </select>
            </div>
            <label className="flex items-center gap-2 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B10] cursor-pointer">
              <input
                type="checkbox"
                checked={followedRules}
                onChange={(e) => setFollowedRules(e.target.checked)}
                className="accent-emerald-500"
              />
              <span className="text-slate-700 dark:text-slate-200 font-medium">
                Followed Z & {side === 'LONG' ? 'S1' : 'R1'} Rules
              </span>
            </label>
          </div>

          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">
              Execution Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Market breadth context, BOS quality, emotions..."
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="font-mono tabular-nums">
              <span className="text-slate-500 dark:text-slate-400 mr-2">Realized P&L:</span>
              <span
                className={`font-semibold ${
                  pnl >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {pnl >= 0 ? '+' : '-'}₹{Math.abs(Math.round(pnl)).toLocaleString('en-IN')}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Save Trade
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
