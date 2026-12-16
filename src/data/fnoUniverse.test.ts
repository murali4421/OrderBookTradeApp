import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FNO_UNIVERSE,
  TOTAL_SESSION_CANDLES,
  buildMarketSnapshot,
  buildSpectrumStacks,
} from './fnoUniverse';

test('buildMarketSnapshot generates complete ranked boards and telemetry', () => {
  const snap = buildMarketSnapshot(60, 0);
  assert.equal(snap.allStocks.length, FNO_UNIVERSE.length);
  assert.ok(snap.bullishBoard.length >= 10, 'Expected at least 10 bullish setups');
  assert.ok(snap.bearishBoard.length >= 10, 'Expected at least 10 bearish setups');

  // Verify bullish sort order (descending strength) & rank numbers
  for (let i = 1; i < snap.bullishBoard.length; i++) {
    assert.ok(
      snap.bullishBoard[i - 1].strength >= snap.bullishBoard[i].strength,
      'Bullish board must be sorted descending by strength'
    );
  }
  assert.equal(snap.bullishBoard[0].boardRank, 1);
  assert.equal(snap.bullishBoard[0].percentile, 100);

  // Verify bearish sort order (ascending / most negative first)
  for (let i = 1; i < snap.bearishBoard.length; i++) {
    assert.ok(
      snap.bearishBoard[i - 1].strength <= snap.bearishBoard[i].strength,
      'Bearish board must be sorted ascending by strength'
    );
  }
  assert.equal(snap.bearishBoard[0].boardRank, 1);
});

test('OrderBlock zones, stepZones, conviction, and PICK rules are valid', () => {
  const snap = buildMarketSnapshot(TOTAL_SESSION_CANDLES, 0);
  const bullPicks = snap.bullishBoard.filter((s) => s.ruleStatus === 'PICK');
  const bearPicks = snap.bearishBoard.filter((s) => s.ruleStatus === 'PICK');

  assert.ok(bullPicks.length >= 1 && bullPicks.length <= 3, 'Bullish PICKs capped at 3');
  assert.ok(bearPicks.length >= 1 && bearPicks.length <= 3, 'Bearish PICKs capped at 3');

  // Verify 2/2 sector cap on each side
  const bullSectors: Record<string, number> = {};
  for (const p of bullPicks) {
    assert.equal(p.eventRisk, undefined, 'PICK must not have eventRisk');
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
    assert.ok(s.orderBlock.stepZones.length === 3);
    assert.ok(s.conviction >= 50 && s.conviction <= 99);
    assert.ok(s.convictionDots >= 1 && s.convictionDots <= 5);
  }
});

test('buildSpectrumStacks assigns every stock a valid bucket and marks strongest extremes', () => {
  const snap = buildMarketSnapshot(60, 0);
  const dots = buildSpectrumStacks(snap.allStocks);
  assert.equal(dots.length, snap.allStocks.length);
  const strongestCount = dots.filter((d) => d.isStrongest).length;
  assert.equal(strongestCount, 6);
  for (const d of dots) {
    assert.ok(d.bucketIndex >= 0 && d.bucketIndex < 33);
    assert.ok(d.stackIndex >= 0);
  }
});
