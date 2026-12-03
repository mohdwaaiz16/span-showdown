import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_LEVELS,
  generateRound,
  solveSpan,
  spanIsLineOrPoint,
  verifyScalars,
} from './span.js';
import { buildWorkedSolution, calculateScoreDelta } from './game.js';

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('Milestone 8: play 10 rounds on Easy, Medium, and Hard and verify checker & scoring', () => {
  const rng = createSeededRng(2026);
  const levelIds = ['easy', 'medium', 'hard'];

  for (const levelId of levelIds) {
    const preset = DIFFICULTY_LEVELS[levelId];
    let totalScore = 0;
    let solvableSeen = 0;
    let unsolvableSeen = 0;
    let parallelSeen = 0;
    let negativeOrLargeScalarSeen = false;

    for (let r = 1; r <= 10; r += 1) {
      const round = generateRound({ difficulty: levelId, rng });

      // Check card count and coordinate bounds for the level
      assert.equal(round.cards.length, preset.cardCount);
      for (const card of round.cards) {
        assert.equal(card.length, 2);
        for (const coord of card) {
          assert.ok(
            coord >= preset.minCoord && coord <= preset.maxCoord,
            `${levelId} coord ${coord} out of [${preset.minCoord}, ${preset.maxCoord}]`,
          );
        }
      }

      if (spanIsLineOrPoint(round.cards)) {
        parallelSeen += 1;
      }

      // Verify exact RREF checker matches round ground truth
      const solved = solveSpan(round.cards, round.goal);
      assert.equal(solved.inSpan, round.inSpan, `${levelId} round ${r} span mismatch`);

      if (round.inSpan) {
        solvableSeen += 1;
        assert.ok(Array.isArray(round.solution));
        assert.equal(round.solution.length, preset.cardCount);
        assert.equal(verifyScalars(round.cards, round.solution, round.goal), true);

        // Verify alternative particular solution from solveSpan also satisfies goal
        assert.equal(verifyScalars(round.cards, solved.scalars, round.goal), true);

        // Verify wrong scalars are rejected
        const perturbed = round.solution.map((s, idx) => (idx === 0 ? s + 1 : s));
        if (round.cards[0].some((v) => v !== 0)) {
          assert.equal(verifyScalars(round.cards, perturbed, round.goal), false);
        }

        if (round.solution.some((s) => s < 0) && round.solution.some((s) => Math.abs(s) >= 3)) {
          negativeOrLargeScalarSeen = true;
        }

        totalScore += calculateScoreDelta({
          correct: true,
          inSpan: true,
          cardCount: round.cards.length,
        });
      } else {
        unsolvableSeen += 1;
        assert.equal(round.solution, null);
        assert.equal(solved.scalars, null);
        assert.equal(verifyScalars(round.cards, new Array(preset.cardCount).fill(1), round.goal), false);

        totalScore += calculateScoreDelta({
          correct: true,
          inSpan: false,
          cardCount: round.cards.length,
        });
      }

      // Verify worked solution builds cleanly for every round
      const worked = buildWorkedSolution(round);
      assert.ok(worked.headline.length > 0);
      assert.ok(worked.steps.length >= 2);
    }

    assert.ok(solvableSeen > 0, `${levelId} should produce solvable rounds in 10 rounds`);
    assert.ok(unsolvableSeen > 0, `${levelId} should produce unsolvable rounds in 10 rounds`);
    assert.ok(totalScore >= 10, `${levelId} 10-round perfect play should score >= 10, got ${totalScore}`);

    if (levelId === 'medium') {
      assert.equal(preset.showGridLabels, false);
      assert.ok(parallelSeen > 0, 'Medium must include parallel cases');
    }
    if (levelId === 'hard') {
      assert.equal(preset.cardCount, 3);
      assert.equal(negativeOrLargeScalarSeen, true, 'Hard should include negative and larger scalars');
    }
  }
});
