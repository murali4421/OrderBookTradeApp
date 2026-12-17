import test from 'node:test';
import assert from 'node:assert/strict';
import { getIstMarketSchedule } from './marketSchedule';
import {
  isCandleCacheValidForSession,
  selectSessionQuotes,
} from './sessionFeedPolicy';
import { LiveStockQuote } from '../types/market';

function makeQuote(symbol: string, sessionDate?: string): LiveStockQuote {
  return {
    symbol,
    name: `${symbol} Ltd`,
    sector: 'Finance',
    ltp: 1000,
    prevClose: 990,
    open: 995,
    dayHigh: 1010,
    dayLow: 990,
    volume: 100000,
    pctChange: 1.01,
    sessionDate,
    candles: [],
  };
}

test('Live session strictly excludes yesterday stocks and only keeps today stocks', () => {
  // Thu 2026-12-17 at 10:30 IST (= 05:00 UTC)
  const schedule = getIstMarketSchedule(new Date('2026-12-17T05:00:00Z'));
  assert.equal(schedule.isMarketLive, true);

  const mixed = [
    makeQuote('TODAY1', '2026-12-17'),
    makeQuote('YEST1', '2026-12-16'),
    makeQuote('TODAY2', '2026-12-17'),
    makeQuote('NODATE'),
  ];

  const res = selectSessionQuotes(mixed, schedule);
  assert.equal(res.marketState, 'LIVE');
  assert.equal(res.feedMode, 'NSE_LIVE');
  assert.equal(res.sessionDate, '2026-12-17');
  assert.deepEqual(
    res.stocks.map((s) => s.symbol),
    ['TODAY1', 'TODAY2']
  );
});

test('Live market opening window (09:15-09:24 IST) never displays yesterday stocks before today ticks arrive', () => {
  // Thu 2026-12-17 at 09:16 IST (= 03:46 UTC)
  const schedule = getIstMarketSchedule(new Date('2026-12-17T03:46:00Z'));
  assert.equal(schedule.isMarketLive, true);

  const staleOnly = [makeQuote('YEST1', '2026-12-16'), makeQuote('YEST2', '2026-12-16')];
  const res = selectSessionQuotes(staleOnly, schedule);
  assert.equal(res.marketState, 'LIVE');
  assert.equal(res.stocks.length, 0);
});

test('Weekday holiday past 09:25 IST falls back to CLOSED with latest closing session date', () => {
  // Thu 2026-12-17 at 11:00 IST (= 05:30 UTC)
  const schedule = getIstMarketSchedule(new Date('2026-12-17T05:30:00Z'));
  assert.equal(schedule.isMarketLive, true);

  const holidayClosed = [
    makeQuote('SYM1', '2026-12-16'),
    makeQuote('SYM2', '2026-12-16'),
    makeQuote('OLDER', '2026-12-15'),
  ];
  const res = selectSessionQuotes(holidayClosed, schedule);
  assert.equal(res.marketState, 'OFF');
  assert.equal(res.sessionDate, '2026-12-16');
  assert.deepEqual(
    res.stocks.map((s) => s.symbol),
    ['SYM1', 'SYM2']
  );
});

test('Post-close session serves today closing stock data when market is closed', () => {
  // Thu 2026-12-17 at 19:45 IST (= 14:15 UTC)
  const schedule = getIstMarketSchedule(new Date('2026-12-17T14:15:00Z'));
  assert.equal(schedule.isMarketLive, false);

  const closing = [
    makeQuote('CLOSE1', '2026-12-17'),
    makeQuote('CLOSE2', '2026-12-17'),
    makeQuote('STALE', '2026-12-16'),
  ];
  const res = selectSessionQuotes(closing, schedule);
  assert.equal(res.marketState, 'OFF');
  assert.equal(res.feedMode, 'NSE_LAST_SESSION');
  assert.equal(res.sessionDate, '2026-12-17');
  assert.deepEqual(
    res.stocks.map((s) => s.symbol),
    ['CLOSE1', 'CLOSE2']
  );
});

test('Candle cache date guard rejects yesterday candles during today session', () => {
  assert.equal(isCandleCacheValidForSession('2026-12-16', '2026-12-17'), false);
  assert.equal(isCandleCacheValidForSession('2026-12-17', '2026-12-17'), true);
});
