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

export const BullsEyeLogo: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Subtle rounded badge backdrop for crisp contrast in both themes */}
    <rect
      x="1.5"
      y="1.5"
      width="29"
      height="29"
      rx="8"
      className="fill-slate-900 dark:fill-[#0F1722] stroke-emerald-500/35"
      strokeWidth="1.25"
    />
    {/* Outer precision target arcs */}
    <path
      d="M16 5.5A10.5 10.5 0 0 1 26.5 16"
      stroke="#10B981"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M26.5 16A10.5 10.5 0 0 1 16 26.5"
      stroke="#10B981"
      strokeOpacity="0.45"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M16 26.5A10.5 10.5 0 0 1 5.5 16"
      stroke="#F43F5E"
      strokeOpacity="0.75"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M5.5 16A10.5 10.5 0 0 1 16 5.5"
      stroke="#10B981"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Inner concentric reticle ring */}
    <circle
      cx="16"
      cy="16"
      r="6.25"
      stroke="#94A3B8"
      strokeOpacity="0.55"
      strokeWidth="1.5"
    />
    {/* Crosshair ticks */}
    <path
      d="M16 4V7.2M16 24.8V28M4 16H7.2M24.8 16H28"
      stroke="#E2E8F0"
      strokeOpacity="0.7"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Bullseye target core */}
    <circle cx="16" cy="16" r="2.8" fill="#10B981" />
    {/* Bullish breakout arrow piercing top-right */}
    <path
      d="M18.2 13.8L24.5 7.5M20.6 7.5H24.5V11.4"
      stroke="#34D399"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const TopNav: React.FC<TopNavProps> = ({
  activeView,
  onSelectView,
  theme,
  onToggleTheme,
  onOpenNewTrade,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#070B10]/95 backdrop-blur-sm">
      <div className="max-w-[1640px] mx-auto px-4 sm:px-6 flex flex-wrap md:flex-nowrap items-center justify-between gap-x-6">
        {/* Zone 1: BullsEye Brand & Logo */}
        <div className="order-1 md:order-1 h-12 md:h-14 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onSelectView('terminal')}
            className="inline-flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg pr-1"
          >
            <BullsEyeLogo className="w-7 h-7 shrink-0 transition-transform group-hover:scale-105" />
            <span className="font-display font-bold text-base sm:text-[17px] tracking-tight text-slate-900 dark:text-white leading-none">
              Bulls
              <span className="text-emerald-600 dark:text-emerald-400">Eye</span>
            </span>
          </button>
        </div>

        {/* Zone 2: Navigation links (Row 2 full-width on narrow mobile, inline on md+) */}
        <nav className="order-3 md:order-2 w-full md:w-auto border-t border-slate-200/80 dark:border-slate-800/80 md:border-t-0 flex items-center justify-between md:justify-start gap-3 sm:gap-7">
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
        <div className="order-2 md:order-3 h-12 md:h-14 flex items-center justify-end gap-2 sm:gap-2.5 shrink-0">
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
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Trade</span>
          </button>
        </div>
      </div>
    </header>
  );
};
