import React from 'react';
import { Moon, Plus, Sun } from 'lucide-react';
import { ActiveView, ThemeMode } from '../types/market';

interface TopNavProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenNewTrade: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'xray', label: 'Market X-Ray' },
  { id: 'journal', label: 'Journal' },
  { id: 'playbook', label: 'Playbook' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeView,
  onSelectView,
  theme,
  onToggleTheme,
  onOpenNewTrade,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#070B10]/95 backdrop-blur-sm">
      <div className="max-w-[1640px] mx-auto px-4 sm:px-6 flex flex-wrap md:flex-nowrap items-center justify-between gap-x-8">
        {/* Zone 1: Single-line brand wordmark with OrderBlock 3-bar mark */}
        <button
          type="button"
          onClick={() => onSelectView('terminal')}
          className="order-1 h-12 md:h-14 inline-flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
        >
          <span className="inline-flex flex-col gap-[3px] w-4 shrink-0" aria-hidden="true">
            <span className="h-[3px] w-4 rounded-xs bg-emerald-500" />
            <span className="h-[3px] w-3 rounded-xs bg-teal-400" />
            <span className="h-[3px] w-3.5 rounded-xs bg-rose-500" />
          </span>
          <span>OrderBlock</span>
        </button>

        {/* Zone 2: Concise navigation links (single row on md+, clean full-width row on mobile) */}
        <nav className="order-3 md:order-2 w-full md:w-auto border-t border-slate-200/80 dark:border-slate-800/80 md:border-t-0 flex items-center justify-between md:justify-start gap-3 sm:gap-7 overflow-x-auto no-scrollbar">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2.5 md:py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  isActive
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme toggle + Primary action */}
        <div className="order-2 md:order-3 h-12 md:h-14 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNewTrade}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Trade</span>
          </button>
        </div>
      </div>
    </header>
  );
};
