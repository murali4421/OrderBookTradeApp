import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from 'lucide-react';
import { JournalEntry } from '../types/market';

interface TradingJournalViewProps {
  entries: JournalEntry[];
  onDeleteEntry: (id: string) => void;
  onOpenNewTrade: () => void;
  onClearAll: () => void;
}

const calcEntryPnl = (e: JournalEntry) =>
  e.side === 'LONG'
    ? (e.exitPrice - e.entryPrice) * e.qty
    : (e.entryPrice - e.exitPrice) * e.qty;

export const TradingJournalView: React.FC<TradingJournalViewProps> = ({
  entries,
  onDeleteEntry,
  onOpenNewTrade,
  onClearAll,
}) => {
  const [monthOffset, setMonthOffset] = useState(0); // 0 = Dec 2026
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [setupFilter, setSetupFilter] = useState('ALL');

  // Calendar grid computation
  const calendarData = useMemo(() => {
    const base = new Date(2026, 11 + monthOffset, 1);
    const year = base.getFullYear();
    const month = base.getMonth();
    const monthLabel = base.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const dayPnlMap = new Map<string, { pnl: number; count: number }>();
    for (const entry of entries) {
      const dateKey = entry.toDate;
      const cur = dayPnlMap.get(dateKey) || { pnl: 0, count: 0 };
      cur.pnl += calcEntryPnl(entry);
      cur.count += 1;
      dayPnlMap.set(dateKey, cur);
    }

    const cells: {
      day: number | null;
      dateStr: string | null;
      pnl: number;
      count: number;
    }[] = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, dateStr: null, pnl: 0, count: 0 });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = dayPnlMap.get(dateStr) || { pnl: 0, count: 0 };
      cells.push({ day: d, dateStr, pnl: info.pnl, count: info.count });
    }

    return { monthLabel, cells };
  }, [entries, monthOffset]);

  // Analytics metrics
  const stats = useMemo(() => {
    let netPnl = 0;
    let grossWin = 0;
    let grossLoss = 0;
    let wins = 0;
    let rulesFollowed = 0;

    const setupMap = new Map<
      string,
      { count: number; wins: number; pnl: number }
    >();

    for (const e of entries) {
      const pnl = calcEntryPnl(e);
      netPnl += pnl;
      if (pnl > 0) {
        wins += 1;
        grossWin += pnl;
      } else if (pnl < 0) {
        grossLoss += Math.abs(pnl);
      }
      if (e.followedRules) rulesFollowed += 1;

      const cur = setupMap.get(e.setupTag) || { count: 0, wins: 0, pnl: 0 };
      cur.count += 1;
      if (pnl > 0) cur.wins += 1;
      cur.pnl += pnl;
      setupMap.set(e.setupTag, cur);
    }

    const winRate = entries.length ? (wins / entries.length) * 100 : 0;
    const profitFactor =
      grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const ruleRate = entries.length ? (rulesFollowed / entries.length) * 100 : 0;

    const setupBreakdown = Array.from(setupMap.entries())
      .map(([tag, val]) => ({
        tag,
        ...val,
        winRate: (val.wins / val.count) * 100,
      }))
      .sort((a, b) => b.pnl - a.pnl);

    return { netPnl, winRate, profitFactor, ruleRate, setupBreakdown };
  }, [entries]);

  const uniqueSetups = Array.from(new Set(entries.map((e) => e.setupTag)));

  const filteredEntries = entries.filter((e) => {
    if (selectedDay && e.toDate !== selectedDay && e.fromDate !== selectedDay) {
      return false;
    }
    if (setupFilter !== 'ALL' && e.setupTag !== setupFilter) return false;
    return true;
  });

  const exportCsv = () => {
    const headers = [
      'FromDate',
      'ToDate',
      'Symbol',
      'Side',
      'Qty',
      'Entry',
      'Exit',
      'Z',
      'Stop',
      'PnL',
      'SetupTag',
      'FollowedRules',
      'Notes',
    ];
    const rows = entries.map((e) => [
      e.fromDate,
      e.toDate,
      e.symbol,
      e.side,
      e.qty,
      e.entryPrice,
      e.exitPrice,
      e.zLevel ?? '',
      e.stopLevel ?? '',
      calcEntryPnl(e).toFixed(2),
      `"${e.setupTag}"`,
      e.followedRules,
      `"${e.notes.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orderblock_journal.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Net Realized P&L</div>
          <div
            className={`text-xl font-mono font-bold tabular-nums mt-1 ${
              stats.netPnl >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {stats.netPnl >= 0 ? '+' : '-'}₹
            {Math.abs(Math.round(stats.netPnl)).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Win Rate</div>
          <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {stats.winRate.toFixed(1)}%{' '}
            <span className="text-xs font-normal text-slate-400">
              ({entries.length} trades)
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Profit Factor</div>
          <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {stats.profitFactor.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Rule Adherence</div>
          <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.ruleRate.toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Calendar Heatmap + Setup Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* P&L Calendar Heatmap */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                P&L Calendar Heatmap
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any trading day to filter the trade ledger below
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedDay && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline mr-2"
                >
                  Clear day ({selectedDay})
                </button>
              )}
              <button
                type="button"
                onClick={() => setMonthOffset((m) => m - 1)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-200 w-32 text-center">
                {calendarData.monthLabel}
              </span>
              <button
                type="button"
                onClick={() => setMonthOffset((m) => m + 1)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium text-slate-400 mb-1.5">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {calendarData.cells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return <div key={`empty-${idx}`} className="h-14 rounded-lg" />;
              }
              const hasTrades = cell.count > 0;
              const isSelected = selectedDay === cell.dateStr;
              const bgClass = !hasTrades
                ? 'bg-slate-50 dark:bg-[#070B10] border-slate-200/70 dark:border-slate-800/70'
                : cell.pnl >= 0
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300';

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() =>
                    setSelectedDay(isSelected ? null : cell.dateStr)
                  }
                  className={`h-14 rounded-lg border p-1.5 flex flex-col justify-between text-left transition-colors ${bgClass} ${
                    isSelected ? 'ring-2 ring-emerald-500' : ''
                  }`}
                >
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {cell.day}
                  </span>
                  {hasTrades && (
                    <span className="text-[10px] font-mono font-semibold tabular-nums truncate">
                      {cell.pnl >= 0 ? '+' : '-'}₹
                      {Math.abs(Math.round(cell.pnl)).toLocaleString('en-IN')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Setup Performance Breakdown */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] p-4">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white mb-3">
            Performance by Setup Tag
          </h2>
          {stats.setupBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Log your first trade to evaluate setup expectancy.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              {stats.setupBreakdown.map((item) => (
                <div
                  key={item.tag}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      {item.tag}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {item.count} trades · {item.winRate.toFixed(0)}% win
                    </div>
                  </div>
                  <div
                    className={`font-mono font-semibold tabular-nums ${
                      item.pnl >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.pnl >= 0 ? '+' : '-'}₹
                    {Math.abs(Math.round(item.pnl)).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Trade Ledger Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Trade Ledger ({filteredEntries.length})
            </h2>
            <select
              value={setupFilter}
              onChange={(e) => setSetupFilter(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-[#070B10] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Setups</option>
              {uniqueSetups.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-rose-500 hover:bg-rose-500/10"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNewTrade}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Entry</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredEntries.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No journal entries found for the selected filter.
              </p>
              <button
                type="button"
                onClick={onOpenNewTrade}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white"
              >
                Log First Trade
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-[#0E1420] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pl-4 pr-2 font-medium">Dates</th>
                  <th className="py-2.5 px-2 font-medium">Symbol</th>
                  <th className="py-2.5 px-2 font-medium">Side</th>
                  <th className="py-2.5 px-2 font-medium text-right">Qty</th>
                  <th className="py-2.5 px-2 font-medium text-right">Entry / Exit</th>
                  <th className="py-2.5 px-2 font-medium text-right">P&L</th>
                  <th className="py-2.5 px-2 font-medium">Setup & Notes</th>
                  <th className="py-2.5 pl-2 pr-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredEntries.map((entry) => {
                  const pnl = calcEntryPnl(entry);
                  const isMultiDay = entry.fromDate !== entry.toDate;
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/35"
                    >
                      <td className="py-3 pl-4 pr-2 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {isMultiDay
                          ? `${entry.fromDate} → ${entry.toDate}`
                          : entry.fromDate}
                      </td>
                      <td className="py-3 px-2 font-display font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {entry.symbol}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            entry.side === 'LONG'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {entry.side}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {entry.qty}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        ₹{entry.entryPrice.toFixed(1)} → ₹{entry.exitPrice.toFixed(1)}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          pnl >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {pnl >= 0 ? '+' : '-'}₹
                        {Math.abs(Math.round(pnl)).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-2 max-w-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {entry.setupTag}
                          </span>
                          <span
                            className={`text-[10px] font-mono ${
                              entry.followedRules
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-500'
                            }`}
                          >
                            {entry.followedRules ? 'Rule OK' : 'Rule Break'}
                          </span>
                        </div>
                        {entry.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {entry.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label="Delete journal entry"
                          className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
