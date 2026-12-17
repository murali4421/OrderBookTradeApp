import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getIstMarketSchedule } from '../data/marketSchedule';
import { JournalEntry, StockSetup } from '../types/market';

interface LogTradeModalProps {
  isOpen: boolean;
  availableStocks: StockSetup[];
  initialDraft?: Partial<JournalEntry> | null;
  onClose: () => void;
  onSave: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void;
}

export const LogTradeModal: React.FC<LogTradeModalProps> = ({
  isOpen,
  availableStocks,
  initialDraft,
  onClose,
  onSave,
}) => {
  const today = getIstMarketSchedule().istDate;
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [symbol, setSymbol] = useState('');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [qty, setQty] = useState(1);
  const [entryPrice, setEntryPrice] = useState(0);
  const [exitPrice, setExitPrice] = useState(0);
  const [zLevel, setZLevel] = useState<string>('');
  const [stopLevel, setStopLevel] = useState<string>('');
  const [setupTag, setSetupTag] = useState('Bullish PICK · 5m BullsEye');
  const [followedRules, setFollowedRules] = useState(true);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const defaultStock =
      (initialDraft?.symbol &&
        availableStocks.find((s) => s.symbol === initialDraft.symbol)) ||
      availableStocks[0] ||
      null;

    setFromDate(initialDraft?.fromDate || today);
    setToDate(initialDraft?.toDate || today);
    setSymbol(initialDraft?.symbol || defaultStock?.symbol || '');
    setSide(
      initialDraft?.side ||
        (defaultStock?.side === 'bearish' ? 'SHORT' : 'LONG')
    );
    setQty(initialDraft?.qty || defaultStock?.lotSize || 1);
    setEntryPrice(
      initialDraft?.entryPrice ?? defaultStock?.orderBlock.zLevel ?? 0
    );
    setExitPrice(initialDraft?.exitPrice ?? defaultStock?.ltp ?? 0);
    setZLevel(
      initialDraft?.zLevel
        ? String(initialDraft.zLevel)
        : defaultStock
        ? String(defaultStock.orderBlock.zLevel)
        : ''
    );
    setStopLevel(
      initialDraft?.stopLevel
        ? String(initialDraft.stopLevel)
        : defaultStock
        ? String(defaultStock.orderBlock.invalidationLevel)
        : ''
    );
    setSetupTag(initialDraft?.setupTag || 'Bullish PICK · 5m BullsEye');
    setFollowedRules(initialDraft?.followedRules ?? true);
    setNotes(initialDraft?.notes || '');
  }, [isOpen, initialDraft, today, availableStocks]);

  if (!isOpen) return null;

  const handleSelectSymbolChange = (nextSymbol: string) => {
    setSymbol(nextSymbol);
    const match = availableStocks.find((s) => s.symbol === nextSymbol);
    if (match && !initialDraft) {
      setSide(match.side === 'bearish' ? 'SHORT' : 'LONG');
      setQty(match.lotSize);
      setEntryPrice(match.orderBlock.zLevel);
      setExitPrice(match.ltp);
      setZLevel(String(match.orderBlock.zLevel));
      setStopLevel(String(match.orderBlock.invalidationLevel));
    }
  };

  const pnl =
    side === 'LONG'
      ? (exitPrice - entryPrice) * qty
      : (entryPrice - exitPrice) * qty;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSymbol = symbol.trim().toUpperCase();
    if (!cleanedSymbol) return;
    onSave({
      fromDate,
      toDate: toDate < fromDate ? fromDate : toDate,
      symbol: cleanedSymbol,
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
              Log NSE Trade
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record intraday or multi-day setups in your BullsEye Journal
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
              {availableStocks.length > 0 ? (
                <select
                  value={symbol}
                  onChange={(e) => handleSelectSymbolChange(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white"
                >
                  {availableStocks.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  placeholder="NSE Symbol"
                  required
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white uppercase"
                />
              )}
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
                <option value="Bullish PICK · 5m BullsEye">Bullish PICK · 5m BullsEye</option>
                <option value="Bearish PICK · 5m BullsEye">Bearish PICK · 5m BullsEye</option>
                <option value="Liquidity Sweep + BullsEye">Liquidity Sweep + BullsEye</option>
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
