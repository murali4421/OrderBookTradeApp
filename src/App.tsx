import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_JOURNAL_ENTRIES,
  type MarketSnapshotData,
  TOTAL_SESSION_CANDLES,
  buildMarketSnapshot,
  patchMarketSnapshotWithTicks,
} from './data/fnoUniverse';
import {
  fetchMarketFeedResilient,
  fetchSingleStockResilient,
  loadOfflineMarketCache,
  subscribeLiveTickStream,
} from './data/liveFeedClient';
import { getIstMarketSchedule } from './data/marketSchedule';
import {
  ActiveView,
  JournalEntry,
  LiveTickUpdate,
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

const JOURNAL_STORAGE_KEY = 'bullseye_journal_entries_v1';
const THEME_STORAGE_KEY = 'bullseye_theme_v1';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('terminal');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved =
        localStorage.getItem(THEME_STORAGE_KEY) ||
        localStorage.getItem('market_terminal_theme_v1') ||
        localStorage.getItem('orderblock_theme_v1');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  // Live NSE / TradingView India Market Feed & IST Market Hours (09:15 AM - 04:30 PM IST)
  const [schedule, setSchedule] = useState(() => getIstMarketSchedule());
  const [liveFeed, setLiveFeed] = useState<MarketFeedResponse | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [lastSyncedLabel, setLastSyncedLabel] = useState('--:--:-- IST');

  const fetchInFlightRef = useRef(false);
  const stockFetchInFlightRef = useRef(false);

  // Market terminal state
  const [candleCount, setCandleCount] = useState(TOTAL_SESSION_CANDLES);
  const userScrubbedRef = useRef(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSector, setSelectedSector] = useState('ALL');
  const [picksOnly, setPicksOnly] = useState(false);

  // Selected stock modal
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  // Trading Journal state
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    try {
      const raw =
        localStorage.getItem(JOURNAL_STORAGE_KEY) ||
        localStorage.getItem('market_terminal_journal_entries_v1') ||
        localStorage.getItem('orderblock_journal_entries_v1');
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

  // Keep IST market schedule clock ticking every 1 second
  useEffect(() => {
    const id = window.setInterval(() => {
      setSchedule(getIstMarketSchedule());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const fetchLiveMarket = useCallback(
    async (options: { force?: boolean; manual?: boolean } = {}) => {
      if (fetchInFlightRef.current) return;
      fetchInFlightRef.current = true;
      if (options.manual) setIsManualSyncing(true);

      try {
        const data = await fetchMarketFeedResilient({
          force: options.force,
          manual: options.manual,
        });
        if (data && Array.isArray(data.stocks)) {
          setLiveFeed((prev) => {
            // Preserve non-empty cached/previous snapshot if transient empty occurs outside 09:15-09:24 open
            if (data.stocks.length === 0 && prev?.stocks?.length) {
              return prev;
            }
            return data;
          });
          if (data.stocks.length > 0) {
            const maxLen = Math.max(
              ...data.stocks.map((s) => s.candles?.length || 0),
              12
            );
            if (!userScrubbedRef.current) {
              setCandleCount(maxLen);
            }
          }
          setLastSyncedLabel(`${getIstMarketSchedule().istTime} IST`);
        } else {
          const offlineFallback = loadOfflineMarketCache();
          if (offlineFallback) {
            setLiveFeed((prev) => prev || offlineFallback);
          }
        }
      } catch {
        const offlineFallback = loadOfflineMarketCache();
        if (offlineFallback) {
          setLiveFeed((prev) => prev || offlineFallback);
        }
      } finally {
        fetchInFlightRef.current = false;
        setIsInitialLoading(false);
        if (options.manual) setIsManualSyncing(false);
      }
    },
    []
  );

  // Fetch single selected stock live details + full 5m intraday candles
  const fetchSelectedStockDetails = useCallback(async (symbol: string) => {
    if (stockFetchInFlightRef.current) return;
    stockFetchInFlightRef.current = true;
    try {
      const freshStock = await fetchSingleStockResilient(symbol);
      if (!freshStock) return;

      setLiveFeed((prev) => {
        if (!prev) return prev;
        const exists = prev.stocks.some((s) => s.symbol === freshStock.symbol);
        const updatedStocks = exists
          ? prev.stocks.map((s) =>
              s.symbol === freshStock.symbol ? freshStock : s
            )
          : [freshStock, ...prev.stocks];
        return {
          ...prev,
          stocks: updatedStocks,
        };
      });
    } catch {
      // ignore transient single-stock fetch failure
    } finally {
      stockFetchInFlightRef.current = false;
    }
  }, []);

  // Initial load of live/last-session NSE India & TradingView data
  useEffect(() => {
    void fetchLiveMarket({ force: false, manual: false });
  }, [fetchLiveMarket]);

  // Background scanner resync (discovers newly surging/dropping Top 1000 Bullish & Bearish stocks)
  useEffect(() => {
    if (!autoRefresh) return;
    const intervalMs = liveFeed?.marketState === 'LIVE' ? 8000 : 25000;
    const timer = window.setInterval(() => {
      void fetchLiveMarket({ force: true, manual: false });
      if (selectedSymbol) {
        void fetchSelectedStockDetails(selectedSymbol);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    autoRefresh,
    liveFeed?.marketState,
    selectedSymbol,
    fetchLiveMarket,
    fetchSelectedStockDetails,
  ]);

  // Immediate refresh whenever user clicks a stock to inspect its live details & 5m BullsEye chart
  useEffect(() => {
    if (selectedSymbol) {
      void fetchSelectedStockDetails(selectedSymbol);
    }
  }, [selectedSymbol, fetchSelectedStockDetails]);

  const maxSessionCandles = useMemo(() => {
    if (!liveFeed?.stocks?.length) return TOTAL_SESSION_CANDLES;
    return Math.max(
      18,
      ...liveFeed.stocks.map((s) => s.candles?.length || 0)
    );
  }, [liveFeed]);

  const [snapshot, setSnapshot] = useState<MarketSnapshotData>(() =>
    buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0, [])
  );

  // Rebuild snapshot when full feed refreshes or replay scrubber moves
  useEffect(() => {
    setSnapshot(buildMarketSnapshot(candleCount, 0, liveFeed?.stocks || null));
  }, [candleCount, liveFeed]);

  // Real-time millisecond WebSocket / SSE tick stream
  const tickStreamRef = useRef<ReturnType<typeof subscribeLiveTickStream> | null>(null);
  const pendingTicksRef = useRef<Map<string, LiveTickUpdate>>(new Map());
  const flushScheduledRef = useRef<number | null>(null);

  const flushTickBatch = useCallback(() => {
    flushScheduledRef.current = null;
    if (pendingTicksRef.current.size === 0 || userScrubbedRef.current) {
      pendingTicksRef.current.clear();
      return;
    }
    const batch = pendingTicksRef.current;
    pendingTicksRef.current = new Map();
    setSnapshot((prev) => patchMarketSnapshotWithTicks(prev, batch));
    const now = new Date();
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    setLastSyncedLabel(`${getIstMarketSchedule().istTime}.${ms} IST`);
  }, []);

  useEffect(() => {
    const syms = liveFeed?.stocks?.map((s) => s.symbol) || [];
    if (!autoRefresh || syms.length === 0 || liveFeed?.marketState !== 'LIVE') {
      if (tickStreamRef.current) {
        tickStreamRef.current.close();
        tickStreamRef.current = null;
      }
      return;
    }

    const handleTicks = (ticks: LiveTickUpdate[]) => {
      for (const t of ticks) {
        pendingTicksRef.current.set(t.symbol, t);
      }
      if (flushScheduledRef.current === null) {
        flushScheduledRef.current = window.requestAnimationFrame(flushTickBatch);
      }
    };

    if (!tickStreamRef.current) {
      tickStreamRef.current = subscribeLiveTickStream(syms, handleTicks);
    } else {
      tickStreamRef.current.updateSymbols(syms);
    }
  }, [autoRefresh, liveFeed?.marketState, liveFeed?.stocks, flushTickBatch]);

  useEffect(() => {
    return () => {
      if (flushScheduledRef.current !== null) {
        window.cancelAnimationFrame(flushScheduledRef.current);
      }
      if (tickStreamRef.current) {
        tickStreamRef.current.close();
        tickStreamRef.current = null;
      }
    };
  }, []);

  // Dynamically derived from live Indian sectors (zero hardcoded sector/symbol lists)
  const sectors = useMemo(
    () =>
      Array.from(new Set(snapshot.allStocks.map((s) => s.sector))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [snapshot.allStocks]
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
        !s.sector.toLowerCase().includes(q) &&
        !(s.industry || '').toLowerCase().includes(q)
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
    void fetchLiveMarket({ force: true, manual: true });
    if (selectedSymbol) {
      void fetchSelectedStockDetails(selectedSymbol);
    }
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
            ? 'Bullish PICK · 5m BullsEye'
            : 'Bearish PICK · 5m BullsEye'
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
              marketState={liveFeed?.marketState || schedule.status}
              istTime={schedule.istTime}
              sessionDate={liveFeed?.sessionDate || schedule.istDate}
              sourcePortal={liveFeed?.sourcePortal || ''}
              feedMode={liveFeed?.feedMode || 'LOCAL_SIM'}
              isFetchingFeed={isInitialLoading || isManualSyncing}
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
              marketState={liveFeed?.marketState || schedule.status}
              isLoading={isInitialLoading && snapshot.allStocks.length === 0}
            />
          </>
        )}

        {activeView === 'xray' && (
          <MarketXRayView
            allStocks={snapshot.allStocks}
            sectorFlow={snapshot.sectorFlow}
            sectors={sectors}
            marketState={liveFeed?.marketState || schedule.status}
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
            BullsEye · NSE India Market Flow & Zone Analytics (nseindia.in · tradingview.com)
          </span>
          <span>
            Market analytics software for educational and process analysis only; not SEBI-registered investment advice.
          </span>
        </div>
      </footer>

      <StockPopupModal
        stock={selectedStock}
        marketState={liveFeed?.marketState || schedule.status}
        onClose={() => setSelectedSymbol(null)}
        onLogToJournal={handleLogFromStock}
      />

      <LogTradeModal
        isOpen={isTradeModalOpen}
        availableStocks={snapshot.allStocks}
        initialDraft={tradeDraft}
        onClose={() => setIsTradeModalOpen(false)}
        onSave={handleSaveTrade}
      />
    </div>
  );
}
