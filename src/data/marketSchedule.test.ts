import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIstMarketSchedule,
  getIstSessionCandleCount,
} from './marketSchedule';

test('getIstMarketSchedule enforces 09:15 AM to 04:30 PM IST weekday window', () => {
  // Thursday 2026-12-17 at 09:14 IST (= 03:44 UTC) -> OFF
  const preOpen = getIstMarketSchedule(new Date('2026-12-17T03:44:00Z'));
  assert.equal(preOpen.isWeekday, true);
  assert.equal(preOpen.isMarketLive, false);
  assert.equal(preOpen.status, 'OFF');
  assert.equal(preOpen.istShortTime, '09:14');

  // Thursday 2026-12-17 at 09:15 IST (= 03:45 UTC) -> LIVE
  const marketOpen = getIstMarketSchedule(new Date('2026-12-17T03:45:00Z'));
  assert.equal(marketOpen.isMarketLive, true);
  assert.equal(marketOpen.status, 'LIVE');

  // Thursday 2026-12-17 at 16:30 IST (= 11:00 UTC) -> LIVE
  const marketEdge = getIstMarketSchedule(new Date('2026-12-17T11:00:00Z'));
  assert.equal(marketEdge.isMarketLive, true);
  assert.equal(marketEdge.status, 'LIVE');

  // Thursday 2026-12-17 at 16:31 IST (= 11:01 UTC) -> OFF
  const marketOff = getIstMarketSchedule(new Date('2026-12-17T11:01:00Z'));
  assert.equal(marketOff.isMarketLive, false);
  assert.equal(marketOff.status, 'OFF');

  // Saturday 2026-12-19 at 11:00 IST (= 05:30 UTC) -> OFF (Weekend)
  const weekend = getIstMarketSchedule(new Date('2026-12-19T05:30:00Z'));
  assert.equal(weekend.isWeekday, false);
  assert.equal(weekend.isMarketLive, false);
  assert.equal(weekend.status, 'OFF');
});

test('getIstSessionCandleCount tracks exact 5m IST session progress and returns 75 when closed', () => {
  // Friday 2026-12-18 10:34 IST (= 05:04 UTC) -> 79 mins after 09:15 -> 16 candles (up to 10:30 bar)
  const midMorning = getIstMarketSchedule(new Date('2026-12-18T05:04:00Z'));
  assert.equal(getIstSessionCandleCount(midMorning, 'LIVE'), 16);

  // Market open 09:16 IST (= 03:46 UTC) -> 1 candle (09:15 bar)
  const openMinute = getIstMarketSchedule(new Date('2026-12-18T03:46:00Z'));
  assert.equal(getIstSessionCandleCount(openMinute, 'LIVE'), 1);

  // Post-15:30 IST (= 10:05 UTC = 15:35 IST) -> 75 full-day candles
  const postClose = getIstMarketSchedule(new Date('2026-12-18T10:05:00Z'));
  assert.equal(getIstSessionCandleCount(postClose, 'LIVE'), 75);

  // Weekday holiday -> effectiveMarketState OFF returns 75 closing candles
  assert.equal(getIstSessionCandleCount(midMorning, 'OFF'), 75);
});
