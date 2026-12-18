import type { IstMarketSchedule } from './marketSchedule.ts';
import type { LiveStockQuote } from '../types/market.ts';

export interface SessionSelectionResult {
  marketState: 'LIVE' | 'OFF';
  statusLabel: string;
  feedMode: 'NSE_LIVE' | 'NSE_LAST_SESSION' | 'LOCAL_SIM';
  sessionDate: string;
  stocks: LiveStockQuote[];
}

/**
 * Picks the active quotes for either a LIVE NSE session (strictly today's IST
 * date, never yesterday's stocks) or a CLOSED session (the latest trading day's
 * closing quotes from TradingView / NSE India).
 */
export function selectSessionQuotes(
  quotes: LiveStockQuote[],
  schedule: IstMarketSchedule
): SessionSelectionResult {
  const datedQuotes = quotes.filter((q) => Boolean(q.sessionDate));

  if (schedule.isMarketLive) {
    // Strictly keep only quotes whose exchange timestamp is from today's IST date
    const todayQuotes = quotes.filter((q) => q.sessionDate === schedule.istDate);

    if (todayQuotes.length > 0) {
      return {
        marketState: 'LIVE',
        statusLabel: 'MARKET LIVE · 09:15–16:30 IST',
        feedMode: 'NSE_LIVE',
        sessionDate: schedule.istDate,
        stocks: todayQuotes,
      };
    }

    // Between 09:15 and 09:24 IST, if upstream hasn't rolled to today's date yet,
    // never display yesterday's stocks during a live window.
    if (schedule.minutesSinceMidnight < 9 * 60 + 25) {
      return {
        marketState: 'LIVE',
        statusLabel: 'MARKET LIVE · AWAITING TODAY OPEN',
        feedMode: 'NSE_LIVE',
        sessionDate: schedule.istDate,
        stocks: [],
      };
    }

    // Past 09:25 IST on a weekday with zero today-dated trades across top NSE equities -> NSE holiday
    const latestClosedDate = resolveLatestSessionDate(datedQuotes, schedule.istDate);
    const closedQuotes = latestClosedDate
      ? quotes.filter((q) => !q.sessionDate || q.sessionDate === latestClosedDate)
      : quotes;

    return {
      marketState: 'OFF',
      statusLabel: `MARKET CLOSED · CLOSING SESSION (${latestClosedDate})`,
      feedMode: closedQuotes.length > 0 ? 'NSE_LAST_SESSION' : 'LOCAL_SIM',
      sessionDate: latestClosedDate,
      stocks: closedQuotes,
    };
  }

  // Outside 09:15–16:30 IST or weekend: show latest closing session stocks
  const latestClosedDate = resolveLatestSessionDate(datedQuotes, schedule.istDate);
  const closedQuotes =
    datedQuotes.length > 0
      ? quotes.filter((q) => q.sessionDate === latestClosedDate)
      : quotes;

  return {
    marketState: 'OFF',
    statusLabel: `MARKET CLOSED · CLOSING SESSION (${latestClosedDate})`,
    feedMode: closedQuotes.length > 0 ? 'NSE_LAST_SESSION' : 'LOCAL_SIM',
    sessionDate: latestClosedDate,
    stocks: closedQuotes,
  };
}

function resolveLatestSessionDate(
  datedQuotes: LiveStockQuote[],
  fallbackDate: string
): string {
  if (datedQuotes.length === 0) return fallbackDate;
  const counts = new Map<string, number>();
  for (const q of datedQuotes) {
    if (!q.sessionDate) continue;
    counts.set(q.sessionDate, (counts.get(q.sessionDate) || 0) + 1);
  }
  const dates = Array.from(counts.keys()).sort((a, b) => b.localeCompare(a));
  return dates[0] || fallbackDate;
}

export function isCandleCacheValidForSession(
  cachedSessionDate: string | undefined,
  requiredSessionDate: string | undefined
): boolean {
  if (!requiredSessionDate) return true;
  return cachedSessionDate === requiredSessionDate;
}
