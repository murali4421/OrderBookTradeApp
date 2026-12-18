import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOTAL_SESSION_CANDLES,
  buildLiveBridgeCandles,
  buildMarketSnapshot,
  buildSpectrumStacks,
  patchMarketSnapshotWithTicks,
} from './fnoUniverse';
import { decodeTvFrames, encodeTvFrame, parseTvQsdFrame } from './tvRealtimeSocket';
import {
  buildTvAllIndiaScanPayload,
  buildTvSearchPayloads,
  mergeExchangeQuotes,
} from './tvScanner';
import {
  decodeYahooPricingMessage,
  fromYahooTicker,
  toYahooTicker,
} from './yahooRealtimeSocket';
import { LiveStockQuote, LiveTickUpdate } from '../types/market';

function makeDynamicQuotes(): LiveStockQuote[] {
  const sectors = [
    'Finance',
    'Technology Services',
    'Health Technology',
    'Producer Manufacturing',
    'Retail Trade',
  ];

  const quotes: LiveStockQuote[] = [];
  for (let i = 0; i < 20; i++) {
    const isBull = i < 10;
    const base = 500 + i * 75;
    const pctChange = isBull ? 3.8 - i * 0.28 : -(3.6 - (i - 10) * 0.26);
    const prevClose = base;
    const ltp = Number((prevClose * (1 + pctChange / 100)).toFixed(2));
    const open = Number((prevClose * (1 + (isBull ? 0.002 : -0.002))).toFixed(2));
    const dayHigh = Math.max(open, ltp, prevClose) * 1.004;
    const dayLow = Math.min(open, ltp, prevClose) * 0.996;
    const sector = sectors[i % sectors.length];

    const candles = Array.from({ length: TOTAL_SESSION_CANDLES }, (_, cIdx) => {
      const t = (cIdx + 1) / TOTAL_SESSION_CANDLES;
      const close = open + (ltp - open) * t;
      return {
        index: cIdx,
        time: `09:${String(15 + (cIdx % 9) * 5).padStart(2, '0')}`,
        open: Number((close - (isBull ? 0.4 : -0.4)).toFixed(2)),
        high: Number((close + 0.8).toFixed(2)),
        low: Number((close - 0.8).toFixed(2)),
        close: Number(close.toFixed(2)),
        volume: 25000 + cIdx * 500,
      };
    });

    quotes.push({
      symbol: `SYM${String(i + 1).padStart(2, '0')}`,
      name: `Dynamic Test Corp ${i + 1}`,
      sector,
      industry: `${sector} Industry`,
      ltp,
      prevClose,
      open,
      dayHigh,
      dayLow,
      volume: 1500000 + i * 40000,
      pctChange: Number(pctChange.toFixed(2)),
      atr: base * 0.015,
      vwap: Number(((open + ltp) / 2).toFixed(2)),
      relativeVolume: 1.4,
      valueTraded: ltp * (1500000 + i * 40000),
      marketCap: 25000 * 1e7,
      techRating: isBull ? 0.65 : -0.65,
      high52W: ltp * 1.18,
      low52W: ltp * 0.72,
      candles,
      hasRealIntradayCandles: true,
    });
  }

  return quotes;
}

test('buildMarketSnapshot returns empty boards gracefully when live quotes list is empty', () => {
  const snap = buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0, []);
  assert.equal(snap.allStocks.length, 0);
  assert.equal(snap.bullishBoard.length, 0);
  assert.equal(snap.bearishBoard.length, 0);
  assert.equal(snap.sectorFlow.length, 0);
});

test('buildMarketSnapshot dynamically builds ranked boards and sectors without hardcoded stocks', () => {
  const quotes = makeDynamicQuotes();
  const snap = buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0, quotes);

  assert.equal(snap.allStocks.length, quotes.length);
  assert.equal(snap.bullishBoard.length, 10);
  assert.equal(snap.bearishBoard.length, 10);
  assert.equal(snap.sectorFlow.length, 5);

  for (let i = 1; i < snap.bullishBoard.length; i++) {
    assert.ok(
      snap.bullishBoard[i - 1].strength >= snap.bullishBoard[i].strength,
      'Bullish board must be sorted descending by strength'
    );
  }
  assert.equal(snap.bullishBoard[0].boardRank, 1);
  assert.equal(snap.bullishBoard[0].percentile, 100);

  for (let i = 1; i < snap.bearishBoard.length; i++) {
    assert.ok(
      snap.bearishBoard[i - 1].strength <= snap.bearishBoard[i].strength,
      'Bearish board must be sorted ascending by strength'
    );
  }
  assert.equal(snap.bearishBoard[0].boardRank, 1);
});

test('BullsEye zones, stepZones, conviction, real VWAP/ATR, and PICK sector caps are valid', () => {
  const quotes = makeDynamicQuotes();
  const snap = buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0, quotes);

  const bullPicks = snap.bullishBoard.filter((s) => s.ruleStatus === 'PICK');
  const bearPicks = snap.bearishBoard.filter((s) => s.ruleStatus === 'PICK');

  assert.ok(bullPicks.length >= 1 && bullPicks.length <= 3, 'Bullish PICKs capped at 3');
  assert.ok(bearPicks.length >= 1 && bearPicks.length <= 3, 'Bearish PICKs capped at 3');

  const bullSectors: Record<string, number> = {};
  for (const p of bullPicks) {
    bullSectors[p.sector] = (bullSectors[p.sector] || 0) + 1;
    assert.ok(bullSectors[p.sector] <= 2, 'Sector cap exceeded on bullish board');
  }

  for (const s of snap.allStocks) {
    assert.equal(s.candles.length, TOTAL_SESSION_CANDLES);
    assert.equal(s.strengthSeries.length, TOTAL_SESSION_CANDLES);
    assert.equal(s.vwapSeries.length, TOTAL_SESSION_CANDLES);
    assert.ok(s.orderBlock.obLow <= s.orderBlock.obHigh);
    assert.ok(s.orderBlock.riskPerShare > 0);
    assert.ok(s.orderBlock.rrRatio >= 1.4);
    assert.equal(s.orderBlock.stepZones.length, 3);
    assert.ok(s.conviction >= 54 && s.conviction <= 99);
    assert.ok(s.convictionDots >= 1 && s.convictionDots <= 5);
  }
});

test('buildLiveBridgeCandles bounds candles cleanly within live Open/High/Low/LTP', () => {
  const bridge = buildLiveBridgeCandles(
    {
      symbol: 'DYN01',
      open: 1000,
      dayHigh: 1030,
      dayLow: 990,
      ltp: 1025,
      volume: 480000,
    },
    32
  );
  assert.equal(bridge.length, 32);
  for (const c of bridge) {
    assert.ok(c.low >= 989.5 && c.high <= 1030.5);
    assert.ok(c.high >= c.low);
  }
});

test('buildSpectrumStacks assigns every stock a valid bucket and marks strongest extremes', () => {
  const snap = buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0, makeDynamicQuotes());
  const dots = buildSpectrumStacks(snap.allStocks);
  assert.equal(dots.length, snap.allStocks.length);
  const strongestCount = dots.filter((d) => d.isStrongest).length;
  assert.equal(strongestCount, 6);
  for (const d of dots) {
    assert.ok(d.bucketIndex >= 0 && d.bucketIndex < 33);
    assert.ok(d.stackIndex >= 0);
  }
});

test('patchMarketSnapshotWithTicks incrementally updates LTP, tick direction, and rankings', () => {
  const snap = buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0, makeDynamicQuotes());
  const target = snap.bullishBoard[5];
  const boostedLtp = Number((target.prevClose * 1.12).toFixed(2));
  const ticks = new Map<string, LiveTickUpdate>([
    [
      target.symbol,
      {
        symbol: target.symbol,
        ltp: boostedLtp,
        pctChange: 12.0,
        volume: target.volume + 50000,
        timestampMs: 1797568242411,
      },
    ],
  ]);

  const patched = patchMarketSnapshotWithTicks(snap, ticks);
  const updated = patched.allStocks.find((s) => s.symbol === target.symbol)!;
  assert.equal(updated.ltp, boostedLtp);
  assert.equal(updated.lastTickDir, 'up');
  assert.equal(updated.lastTickAt, 1797568242411);
  assert.equal(patched.bullishBoard[0].symbol, target.symbol);
  assert.equal(patched.bullishBoard[0].boardRank, 1);
});

test('decodeTvFrames and parseTvQsdFrame parse real-time TradingView millisecond frames', () => {
  const f1 = encodeTvFrame('qsd', [
    'qs_test',
    {
      n: 'NSE:RELIANCE',
      s: 'ok',
      v: { lp: 1245.3, ch: 15.2, chp: 1.24, volume: 2500000 },
    },
  ]);
  const f2 = '~m~4~m~~h~1';
  const frames = decodeTvFrames(f1 + f2);
  assert.equal(frames.length, 2);
  assert.equal(frames[1], '~h~1');

  const tick = parseTvQsdFrame(frames[0], 1797568242411);
  assert.ok(tick);
  assert.equal(tick.symbol, 'RELIANCE');
  assert.equal(tick.ltp, 1245.3);
  assert.equal(tick.pctChange, 1.24);
  assert.equal(tick.volume, 2500000);
});

test('mergeExchangeQuotes prefers NSE over BSE and retains BSE-only symbols', () => {
  const baseQuote = makeDynamicQuotes()[0];
  const bseDup: LiveStockQuote = {
    ...baseQuote,
    symbol: 'RELIANCE',
    exchange: 'BSE',
    ltp: 1200,
  };
  const nseDup: LiveStockQuote = {
    ...baseQuote,
    symbol: 'RELIANCE',
    exchange: 'NSE',
    ltp: 1201,
  };
  const bseOnly: LiveStockQuote = {
    ...baseQuote,
    symbol: 'BSEONLYCO',
    exchange: 'BSE',
    ltp: 45,
  };

  const merged = mergeExchangeQuotes([bseDup, nseDup, bseOnly]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((q) => q.symbol === 'RELIANCE')?.exchange, 'NSE');
  assert.equal(merged.find((q) => q.symbol === 'RELIANCE')?.ltp, 1201);
  assert.equal(merged.find((q) => q.symbol === 'BSEONLYCO')?.exchange, 'BSE');
});

test('buildTvAllIndiaScanPayload and buildTvSearchPayloads cover all NSE/BSE pages and searches', () => {
  const page = buildTvAllIndiaScanPayload(3000, 6000);
  assert.deepEqual(page.range, [3000, 6000]);
  assert.deepEqual(page.markets, ['india']);

  const payloads = buildTvSearchPayloads('MRF');
  assert.equal(payloads.length, 3);
  const tickerPayload = payloads[0] as { symbols?: { tickers?: string[] } };
  assert.deepEqual(tickerPayload.symbols?.tickers, ['NSE:MRF', 'BSE:MRF']);
});

test('buildMarketSnapshot honors live targetSessionCandles and historical 5m replay slicing', () => {
  const quotes = makeDynamicQuotes().map((q) => ({ ...q, candles: [] }));

  // Simulate 10:34 IST (16 live 5m candles): Latest uses exact live LTP
  const liveSnap = buildMarketSnapshot(16, 0, quotes, 16);
  assert.equal(liveSnap.allStocks[0].candles.length, 16);
  assert.equal(liveSnap.allStocks[0].ltp, quotes[0].ltp);
  assert.equal(liveSnap.allStocks[0].candles[15].time, '10:30');

  // Replaying earlier bar (candle 5 = 09:35 IST) updates candle slice and historical price
  const replaySnap = buildMarketSnapshot(5, 0, quotes, 16);
  assert.equal(replaySnap.allStocks[0].candles.length, 5);
  assert.equal(replaySnap.allStocks[0].candles[4].time, '09:35');
  assert.equal(replaySnap.allStocks[0].ltp, replaySnap.allStocks[0].candles[4].close);
});

test('decodeYahooPricingMessage and ticker helpers decode live NSE/BSE WebSocket frames', () => {
  assert.equal(toYahooTicker('NSE:RELIANCE'), 'RELIANCE.NS');
  assert.equal(toYahooTicker('BSE:SBIN'), 'SBIN.BO');
  assert.equal(toYahooTicker('INFY'), 'INFY.NS');
  assert.equal(fromYahooTicker('RELIANCE.NS'), 'RELIANCE');
  assert.equal(fromYahooTicker('SBIN.BO'), 'SBIN');

  const sampleB64 =
    'CgtSRUxJQU5DRS5OUxUzU51EGKCLyvnQaCoDTlNJMAg4AUVIMJY/SI7OwANlgJlpQbABMtgBBPUCgJlpQf0CSDCWPw==';
  const tick = decodeYahooPricingMessage(sampleB64, 1797571298000);
  assert.ok(tick);
  assert.equal(tick.symbol, 'RELIANCE');
  assert.equal(tick.ltp, 1258.6);
  assert.equal(tick.pctChange, 1.17);
  assert.equal(tick.pointsChange, 14.6);
  assert.equal(tick.volume, 3675015);
  assert.equal(tick.timestampMs, 1797571298000);
});
