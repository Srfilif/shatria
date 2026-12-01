import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_GLICKO, poolFor, updateRating } from '../src/domain/glicko2';

test('matches the worked example in Glickman\'s Glicko-2 paper', () => {
  const result = updateRating(
    { rating: 1500, rd: 200, vol: 0.06 },
    [
      { rating: 1400, rd: 30, score: 1 },
      { rating: 1550, rd: 100, score: 0 },
      { rating: 1700, rd: 300, score: 0 },
    ],
  );
  assert.ok(Math.abs(result.rating - 1464.06) < 0.05, `rating ${result.rating}`);
  assert.ok(Math.abs(result.rd - 151.52) < 0.05, `rd ${result.rd}`);
  assert.ok(Math.abs(result.vol - 0.05999) < 0.0001, `vol ${result.vol}`);
});

test('a win raises the rating, a loss lowers it, and certainty grows with games', () => {
  const win = updateRating(DEFAULT_GLICKO, [{ ...DEFAULT_GLICKO, score: 1 }]);
  const loss = updateRating(DEFAULT_GLICKO, [{ ...DEFAULT_GLICKO, score: 0 }]);
  const draw = updateRating(DEFAULT_GLICKO, [{ ...DEFAULT_GLICKO, score: 0.5 }]);
  assert.ok(win.rating > 1500 && loss.rating < 1500);
  assert.ok(Math.abs(draw.rating - 1500) < 0.001, 'a draw between equals changes nothing');
  assert.ok(Math.abs(win.rating - 1500 + (loss.rating - 1500)) < 0.001, 'equal players gain and lose the same');
  assert.ok(win.rd < DEFAULT_GLICKO.rd, 'one game makes the rating more certain');
});

test('without games only the deviation grows, and never past the starting value', () => {
  const idle = updateRating({ rating: 1700, rd: 60, vol: 0.06 }, []);
  assert.equal(idle.rating, 1700);
  assert.ok(idle.rd > 60);
  assert.ok(updateRating({ rating: 1500, rd: 349.9, vol: 0.2 }, []).rd <= 350);
});

test('time controls fall into bullet, blitz and rapid pools', () => {
  assert.equal(poolFor(60_000, 0), 'bullet');
  assert.equal(poolFor(120_000, 1_000), 'bullet', '2+1 is 160 s of estimated play');
  assert.equal(poolFor(180_000, 0), 'blitz');
  assert.equal(poolFor(300_000, 3_000), 'blitz', '5+3 is 420 s');
  assert.equal(poolFor(480_000, 0), 'rapid');
  assert.equal(poolFor(600_000, 0), 'rapid');
  assert.equal(poolFor(900_000, 10_000), 'rapid');
});
