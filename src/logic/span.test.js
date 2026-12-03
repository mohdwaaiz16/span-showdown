import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areParallel,
  generateRound,
  isZeroVector,
  linearCombination,
  solveSpan,
  spanIsLineOrPoint,
  verifyScalars,
} from './span.js';

/**
 * Simple deterministic LCG PRNG so statistical tests are reproducible.
 */
function createSeededRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('isZeroVector identifies zero and non-zero vectors', () => {
  assert.equal(isZeroVector([0, 0]), true);
  assert.equal(isZeroVector([0, 0, 0]), true);
  assert.equal(isZeroVector([0, 1]), false);
  assert.equal(isZeroVector([-1, 0, 0]), false);
});

test('areParallel detects parallel, anti-parallel, zero, and independent vectors', () => {
  assert.equal(areParallel([1, 2], [2, 4]), true);
  assert.equal(areParallel([1, 2], [-3, -6]), true);
  assert.equal(areParallel([0, 0], [3, -4]), true);
  assert.equal(areParallel([1, 2], [2, 1]), false);
  assert.equal(areParallel([1, 2, 3], [-2, -4, -6]), true);
  assert.equal(areParallel([1, 2, 3], [1, 2, 4]), false);
});

test('spanIsLineOrPoint recognizes 1D and 0D spans vs 2D spans', () => {
  assert.equal(spanIsLineOrPoint([[0, 0], [0, 0]]), true);
  assert.equal(spanIsLineOrPoint([[1, 2], [-2, -4], [0, 0]]), true);
  assert.equal(spanIsLineOrPoint([[1, 2], [2, 4], [1, 0]]), false);
});

test('linearCombination computes c1*v1 + c2*v2 (+ c3*v3)', () => {
  assert.deepEqual(linearCombination([[1, 2], [3, -1]], [2, -1]), [-1, 5]);
  assert.deepEqual(linearCombination([[1, 0], [0, 1], [2, 3]], [1, -2, 3]), [7, 7]);
});

test('solveSpan solves linearly independent 2D vectors with exact scalars', () => {
  // 2*[1, 2] + (-1)*[3, -1] = [-1, 5]
  const res = solveSpan([[1, 2], [3, -1]], [-1, 5]);
  assert.equal(res.inSpan, true);
  assert.equal(res.rank, 2);
  assert.deepEqual(res.scalars, [2, -1]);
  assert.equal(verifyScalars([[1, 2], [3, -1]], res.scalars, [-1, 5]), true);
});

test('solveSpan handles fractional scalar solutions accurately', () => {
  // c1*[2, 0] + c2*[1, 3] = [2, 1] => c2 = 1/3, c1 = 5/6
  const cards = [[2, 0], [1, 3]];
  const goal = [2, 1];
  const res = solveSpan(cards, goal);
  assert.equal(res.inSpan, true);
  assert.equal(res.rank, 2);
  assert.equal(verifyScalars(cards, res.scalars, goal), true);
});

test('solveSpan handles parallel vectors (span is a line)', () => {
  const cards = [[1, 2], [-2, -4]];

  // Goal on the line y = 2x -> solvable
  const onLine = solveSpan(cards, [3, 6]);
  assert.equal(onLine.inSpan, true);
  assert.equal(onLine.rank, 1);
  assert.equal(verifyScalars(cards, onLine.scalars, [3, 6]), true);

  // Goal off the line -> unsolvable
  const offLine = solveSpan(cards, [3, 5]);
  assert.equal(offLine.inSpan, false);
  assert.equal(offLine.scalars, null);
  assert.equal(offLine.rank, 1);
});

test('solveSpan handles 3 parallel cards and zero vector edge cases', () => {
  const withZero = [[0, 0], [2, -1], [-4, 2]];
  const solvable = solveSpan(withZero, [6, -3]);
  assert.equal(solvable.inSpan, true);
  assert.equal(solvable.rank, 1);
  assert.equal(verifyScalars(withZero, solvable.scalars, [6, -3]), true);

  const unsolvable = solveSpan(withZero, [2, 1]);
  assert.equal(unsolvable.inSpan, false);
  assert.equal(unsolvable.scalars, null);
  assert.equal(unsolvable.rank, 1);

  // All zero cards only span {0}
  const allZero = [[0, 0], [0, 0]];
  const zeroGoal = solveSpan(allZero, [0, 0]);
  assert.equal(zeroGoal.inSpan, true);
  assert.equal(zeroGoal.rank, 0);
  assert.deepEqual(zeroGoal.scalars, [0, 0]);

  const nonZeroGoal = solveSpan(allZero, [1, 0]);
  assert.equal(nonZeroGoal.inSpan, false);
  assert.equal(nonZeroGoal.rank, 0);
  assert.equal(nonZeroGoal.scalars, null);
});

test('solveSpan works for 3D vectors (plane vs line vs outside)', () => {
  const planeCards = [[1, 0, 1], [0, 1, 1]];
  const inPlane = solveSpan(planeCards, [2, -3, -1]);
  assert.equal(inPlane.inSpan, true);
  assert.equal(inPlane.rank, 2);
  assert.deepEqual(inPlane.scalars, [2, -3]);

  const offPlane = solveSpan(planeCards, [2, -3, 0]);
  assert.equal(offPlane.inSpan, false);
  assert.equal(offPlane.scalars, null);
  assert.equal(offPlane.rank, 2);
});

test('generateRound produces valid structure, card bounds, ~50% solvability, and exact ground truth', () => {
  const rng = createSeededRng(12345);
  const total = 400;
  let solvableCount = 0;
  let twoCardCount = 0;
  let threeCardCount = 0;
  let parallelSolvableCount = 0;

  for (let i = 0; i < total; i += 1) {
    const round = generateRound({ rng });

    // Validate shape
    assert.ok(Array.isArray(round.goal));
    assert.equal(round.goal.length, 2);
    assert.ok(Array.isArray(round.cards));
    assert.ok(round.cards.length === 2 || round.cards.length === 3);
    assert.equal(typeof round.inSpan, 'boolean');

    if (round.cards.length === 2) twoCardCount += 1;
    if (round.cards.length === 3) threeCardCount += 1;

    // Validate card integer coordinates in [-4, 4]
    for (const card of round.cards) {
      assert.equal(card.length, 2);
      for (const coord of card) {
        assert.equal(Number.isInteger(coord), true);
        assert.ok(coord >= -4 && coord <= 4);
      }
    }

    // Validate goal coordinates are integers
    for (const coord of round.goal) {
      assert.equal(Number.isInteger(coord), true);
    }

    // Cross-check round.inSpan against exact solver
    const checked = solveSpan(round.cards, round.goal);
    assert.equal(checked.inSpan, round.inSpan);

    if (round.inSpan) {
      solvableCount += 1;
      assert.ok(Array.isArray(round.solution));
      assert.equal(round.solution.length, round.cards.length);
      for (const s of round.solution) {
        assert.equal(Number.isInteger(s), true);
      }
      assert.equal(verifyScalars(round.cards, round.solution, round.goal), true);

      if (spanIsLineOrPoint(round.cards)) {
        parallelSolvableCount += 1;
      }
    } else {
      assert.equal(round.solution, null);
    }
  }

  const solvableRatio = solvableCount / total;
  assert.ok(solvableRatio > 0.4 && solvableRatio < 0.6, `Expected ~50% solvable, got ${solvableRatio}`);
  assert.ok(twoCardCount > 100 && threeCardCount > 100, 'Should deal both 2 and 3 card rounds');
  assert.ok(parallelSolvableCount > 0, 'Should include solvable parallel-card rounds');
});

test('generateRound supports forced 3D rounds', () => {
  const rng = createSeededRng(999);
  for (let i = 0; i < 40; i += 1) {
    const round = generateRound({ dimension: 3, rng });
    assert.equal(round.goal.length, 3);
    for (const card of round.cards) {
      assert.equal(card.length, 3);
    }
    const checked = solveSpan(round.cards, round.goal);
    assert.equal(checked.inSpan, round.inSpan);
    if (round.inSpan) {
      assert.equal(verifyScalars(round.cards, round.solution, round.goal), true);
    } else {
      assert.equal(round.solution, null);
    }
  }
});
