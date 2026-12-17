import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_JOURNAL_ENTRIES,
  FNO_UNIVERSE,
  TOTAL_SESSION_CANDLES,
  buildMarketSnapshot,
} from './data/fnoUniverse';
import { getIstMarketSchedule } from './data/marketSchedule';
import {
  ActiveView,
  JournalEntry,
  LiveStockQuote,
  MarketFeedResponse,
  StockSetup,
  ThemeMode,
} from './types/market';
import { TopNav } from './components/TopNav';
import { MarketBreadthStrip } from './components/MarketBreadthStrip';
import { TerminalBoards } from './components/TerminalBoards';
import { StockPopupModal } from './components/StockPopupModal';
import { MarketXRayView } from './components/MarketXRayView';
import { TradingJournalView } from './components/TradingJournalView';
import { PlaybookView } from './components/PlaybookView';
import { LogTradeModal } from './components/LogTradeModal';

const JOURNAL_STORAGE_KEY = 'orderblock_journal_entries_v1';
const THEME_STORAGE_KEY = 'orderblock_theme_v1';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('terminal');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  // Live NSE Market Feed & IST Market Hours (09:15 AM - 04:30 PM IST)
  const [schedule, setSchedule] = useState(() => getIstMarketSchedule());
  const [liveFeed, setLiveFeed] = useState<MarketFeedResponse | null>(null);
  const [isFetchingFeed, setIsFetchingFeed] = useState(true);
  const [lastSyncedLabel, setLastSyncedLabel] = useState('--:--:-- IST');

  // Market terminal state
  const [candleCount, setCandleCount] = useState(TOTAL_SESSION_CANDLES);
  const userScrubbedRef = useRef(false);
  const [tickStep, setTickStep] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSector, setSelectedSector] = useState('ALL');
  const [picksOnly, setPicksOnly] = useState(false);

  // Selected stock modal
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  // Trading Journal state
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_JOURNAL_ENTRIES;
  });

  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [tradeDraft, setTradeDraft] = useState<Partial<JournalEntry> | null>(
    null
  );

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist journal
  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(journalEntries));
    } catch {
      // ignore
    }
  }, [journalEntries]);

  // Keep IST market schedule clock current (every 5s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setSchedule(getIstMarketSchedule());
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  const fetchNseMarket = useCallback(async (force = false) => {
    setIsFetchingFeed(true);
    try {
      const url = force ? '/api/nse/market?refresh=1' : '/api/nse/market';
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MarketFeedResponse;
      if (data && Array.isArray(data.stocks) && data.stocks.length > 0) {
        setLiveFeed(data);
        const maxLen = Math.max(
          ...data.stocks.map((s) => s.candles?.length || 0),
          12
        );
        if (!userScrubbedRef.current) {
          setCandleCount(maxLen);
        }
        setLastSyncedLabel(`${getIstMarketSchedule().istTime} IST`);
      }
    } catch {
      // Fallback cache mode remains active seamlessly if offline/static deploy
      setLastSyncedLabel(`${getIstMarketSchedule().istTime} IST`);
    } finally {
      setIsFetchingFeed(false);
    }
  }, []);

  // Initial load of live/last-session NSE data
  useEffect(() => {
    void fetchNseMarket(false);
  }, [fetchNseMarket]);

  // Auto-refresh polling: 30s when market is LIVE (09:15-16:30 IST), 180s when OFF
  useEffect(() => {
    if (!autoRefresh) return;
    const intervalMs = schedule.isMarketLive ? 30_000 : 180_000;
    const timer = window.setInterval(() => {
      void fetchNseMarket(schedule.isMarketLive);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoRefresh, schedule.isMarketLive, fetchNseMarket]);

  const liveQuotesMap = useMemo(() => {
    if (!liveFeed?.stocks?.length) return null;
    const map: Record<string, LiveStockQuote> = {};
    for (const q of liveFeed.stocks) {
      map[q.symbol] = q;
    }
    return map;
  }, [liveFeed]);

  const maxSessionCandles = useMemo(() => {
    if (!liveFeed?.stocks?.length) return TOTAL_SESSION_CANDLES;
    return Math.max(
      18,
      ...liveFeed.stocks.map((s) => s.candles?.length || 0)
    );
  }, [liveFeed]);

  const snapshot = useMemo(
    () => buildMarketSnapshot(candleCount, tickStep, liveQuotesMap),
    [candleCount, tickStep, liveQuotesMap]
  );

  const sectors = useMemo(
    () => Array.from(new Set(FNO_UNIVERSE.map((s) => s.sector))).sort(),
    []
  );

  const filterList = (list: StockSetup[]) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (selectedSector !== 'ALL' && s.sector !== selectedSector) return false;
      if (picksOnly && s.ruleStatus !== 'PICK') return false;
      if (
        q &&
        !s.symbol.toLowerCase().includes(q) &&
        !s.name.toLowerCase().includes(q) &&
        !s.sector.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  };

  const filteredBullish = useMemo(
    () => filterList(snapshot.bullishBoard),
    [snapshot.bullishBoard, searchQuery, selectedSector, picksOnly]
  );

  const filteredBearish = useMemo(
    () => filterList(snapshot.bearishBoard),
    [snapshot.bearishBoard, searchQuery, selectedSector, picksOnly]
  );

  const neutralCount = snapshot.allStocks.filter(
    (s) => s.side === 'neutral'
  ).length;

  const selectedStock = useMemo(
    () =>
      selectedSymbol
        ? snapshot.allStocks.find((s) => s.symbol === selectedSymbol) || null
        : null,
    [selectedSymbol, snapshot.allStocks]
  );

  const handleCandleCountChange = (count: number) => {
    userScrubbedRef.current = count < maxSessionCandles;
    setCandleCount(count);
  };

  const handleManualRefresh = () => {
    setTickStep((t) => t + 1);
    void fetchNseMarket(true);
  };

  const handleOpenNewTrade = () => {
    setTradeDraft(null);
    setIsTradeModalOpen(true);
  };

  const handleLogFromStock = (stock: StockSetup) => {
    const isBull = stock.orderBlock.side === 'bullish';
    setSelectedSymbol(null);
    setTradeDraft({
      symbol: stock.symbol,
      side: isBull ? 'LONG' : 'SHORT',
      qty: stock.lotSize,
      entryPrice: stock.orderBlock.zLevel,
      exitPrice: stock.ltp,
      zLevel: stock.orderBlock.zLevel,
      stopLevel: stock.orderBlock.invalidationLevel,
      setupTag:
        stock.ruleStatus === 'PICK'
          ? isBull
            ? 'Bullish PICK · 5m OB'
            : 'Bearish PICK · 5m OB'
          : 'Sector Flow Continuation',
      followedRules: true,
      notes: `Rank #${stock.boardRank}/${stock.boardTotal} (p${stock.percentile.toFixed(1)}) · ${stock.ruleReason}`,
    });
    setIsTradeModalOpen(true);
  };

  const handleSaveTrade = (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => {
    const newItem: JournalEntry = {
      ...entry,
      id: `j-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setJournalEntries((prev) => [newItem, ...prev]);
    setActiveView('journal');
  };

  const handleDeleteTrade = (id: string) => {
    setJournalEntries((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F6] dark:bg-[#05070B] text-slate-900 dark:text-slate-100 transition-colors">
      <TopNav
        activeView={activeView}
        onSelectView={setActiveView}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenNewTrade={handleOpenNewTrade}
      />

      <main className="flex-1 max-w-[1640px] w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
        {activeView === 'terminal' && (
          <>
            <MarketBreadthStrip
              allStocks={snapshot.allStocks}
              sectorFlow={snapshot.sectorFlow}
              bullishCount={snapshot.bullishBoard.length}
              bearishCount={snapshot.bearishBoard.length}
              neutralCount={neutralCount}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedSector={selectedSector}
              onSelectSector={setSelectedSector}
              sectors={sectors}
              picksOnly={picksOnly}
              onTogglePicksOnly={() => setPicksOnly((p) => !p)}
              autoRefresh={autoRefresh}
              onToggleAutoRefresh={() => setAutoRefresh((a) => !a)}
              onManualRefresh={handleManualRefresh}
              candleCount={candleCount}
              maxSessionCandles={maxSessionCandles}
              onCandleCountChange={handleCandleCountChange}
              onSelectStock={(s) => setSelectedSymbol(s.symbol)}
              marketState={schedule.status}
              istTime={schedule.istTime}
              sessionDate={liveFeed?.sessionDate || schedule.istDate}
              feedMode={liveFeed?.feedMode || 'LOCAL_SIM'}
              isFetchingFeed={isFetchingFeed}
              lastSyncedLabel={lastSyncedLabel}
            />

            <TerminalBoards
              allStocks={snapshot.allStocks}
              bullishBoard={filteredBullish}
              bearishBoard={filteredBearish}
              sectorFlow={snapshot.sectorFlow}
              selectedSector={selectedSector}
              onSelectSector={setSelectedSector}
              onSelectStock={(s) => setSelectedSymbol(s.symbol)}
            />
          </>
        )}

        {activeView === 'xray' && (
          <MarketXRayView
            allStocks={snapshot.allStocks}
            sectorFlow={snapshot.sectorFlow}
            sectors={sectors}
            onSelectStock={(s) => setSelectedSymbol(s.symbol)}
          />
        )}

        {activeView === 'journal' && (
          <TradingJournalView
            entries={journalEntries}
            onDeleteEntry={handleDeleteTrade}
            onOpenNewTrade={handleOpenNewTrade}
            onClearAll={() => setJournalEntries([])}
          />
        )}

        {activeView === 'playbook' && <PlaybookView />}
      </main>

      <footer className="border-t border-slate-200 dark:border-white/[0.08] py-3 px-4 sm:px-6 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            OrderBlock Terminal · NSE F&O Order Block & Liquidity Analytics (nseindia.in)
          </span>
          <span>
            Market analytics software for educational and process analysis only; not SEBI-registered investment advice.
          </span>
        </div>
      </footer>

      <StockPopupModal
        stock={selectedStock}
        onClose={() => setSelectedSymbol(null)}
        onLogToJournal={handleLogFromStock}
      />

      <LogTradeModal
        isOpen={isTradeModalOpen}
        initialDraft={tradeDraft}
        onClose={() => setIsTradeModalOpen(false)}
        onSave={handleSaveTrade}
      />
    </div>
  );
}
