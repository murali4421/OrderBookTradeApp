export interface IstMarketSchedule {
  istDate: string; // YYYY-MM-DD in Asia/Kolkata
  istTime: string; // HH:MM:SS in Asia/Kolkata
  istShortTime: string; // HH:MM in Asia/Kolkata
  dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  isWeekday: boolean;
  minutesSinceMidnight: number;
  isMarketLive: boolean; // Mon-Fri 09:15 to 16:30 IST
  status: 'LIVE' | 'OFF';
  statusLabel: string;
  windowLabel: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const MARKET_OPEN_MINUTES = 9 * 60 + 15; // 09:15 IST
export const MARKET_CLOSE_MINUTES = 16 * 60 + 30; // 16:30 IST (4:30 PM IST)

export function getIstMarketSchedule(now: Date = new Date()): IstMarketSchedule {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value || '';

  const year = get('year');
  const month = get('month');
  const day = get('day');
  const weekdayStr = get('weekday');
  let hour = Number(get('hour'));
  if (hour === 24) hour = 0;
  const minute = Number(get('minute'));
  const second = Number(get('second'));

  const dayOfWeek = WEEKDAY_MAP[weekdayStr] ?? 1;
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const minutesSinceMidnight = hour * 60 + minute;

  const isMarketLive =
    isWeekday &&
    minutesSinceMidnight >= MARKET_OPEN_MINUTES &&
    minutesSinceMidnight <= MARKET_CLOSE_MINUTES;

  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');

  return {
    istDate: `${year}-${month}-${day}`,
    istTime: `${hh}:${mm}:${ss}`,
    istShortTime: `${hh}:${mm}`,
    dayOfWeek,
    isWeekday,
    minutesSinceMidnight,
    isMarketLive,
    status: isMarketLive ? 'LIVE' : 'OFF',
    statusLabel: isMarketLive
      ? 'MARKET LIVE · 09:15–16:30 IST'
      : 'MARKET OFF · NSE LAST SESSION',
    windowLabel: '09:15 AM – 4:30 PM IST',
  };
}

export const EQUITY_CLOSE_MINUTES = 15 * 60 + 30; // 15:30 IST (75 x 5m candles: 09:15..15:25)
export const SESSION_5M_CANDLE_TOTAL = 75;

/**
 * Returns the exact number of 5-minute intraday candles (1..75) that have
 * occurred up to the current IST time when the session is live, or 75 when
 * post-15:30 IST / market closed.
 */
export function getIstSessionCandleCount(
  schedule: IstMarketSchedule = getIstMarketSchedule(),
  effectiveMarketState?: 'LIVE' | 'OFF'
): number {
  const isClosed =
    effectiveMarketState === 'OFF' ||
    !schedule.isMarketLive ||
    schedule.minutesSinceMidnight >= EQUITY_CLOSE_MINUTES;

  if (isClosed) {
    return SESSION_5M_CANDLE_TOTAL;
  }

  const elapsedMins = Math.max(0, schedule.minutesSinceMidnight - MARKET_OPEN_MINUTES);
  return Math.min(SESSION_5M_CANDLE_TOTAL, Math.max(1, Math.floor(elapsedMins / 5) + 1));
}
