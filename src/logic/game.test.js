import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOSSARY_TERMS,
  TUTORIAL_ROUNDS,
  buildWorkedSolution,
  calculateScoreDelta,
  getStagedHint,
} from './game.js';
import { solveSpan, verifyScalars } from './span.js';

test('calculateScoreDelta follows Milestone 3 scoring rules', () => {
  assert.equal(calculateScoreDelta({ correct: true, inSpan: false, cardCount: 2 }), 1);
  assert.equal(calculateScoreDelta({ correct: true, inSpan: false, cardCount: 3 }), 1);
  assert.equal(calculateScoreDelta({ correct: true, inSpan: true, cardCount: 2 }), 2);
  assert.equal(calculateScoreDelta({ correct: true, inSpan: true, cardCount: 3 }), 3);
  assert.equal(calculateScoreDelta({ correct: false, inSpan: true, cardCount: 2 }), -1);
  assert.equal(calculateScoreDelta({ correct: false, inSpan: false, cardCount: 3 }), -1);
});

test('getStagedHint provides parallelism hint first and numerical hint second', () => {
  const solvable = {
    goal: [4, 3],
    cards: [
      [1, 2],
      [2, -1],
    ],
    inSpan: true,
    solution: [2, 1],
  };

  const h1 = getStagedHint(solvable, 1);
  assert.match(h1.title, /parallel/i);
  assert.match(h1.message, /different directions/i);

  const h2 = getStagedHint(solvable, 2);
  assert.match(h2.message, /c₁ = 2/);

  const unsolvableParallel = {
    goal: [3, 4],
    cards: [
      [1, 2],
      [-2, -4],
    ],
    inSpan: false,
    solution: null,
  };

  const uh1 = getStagedHint(unsolvableParallel, 1);
  assert.match(uh1.message, /multiple/i);

  const uh2 = getStagedHint(unsolvableParallel, 2);
  assert.match(uh2.message, /NO/);
});

test('buildWorkedSolution explains both solvable and unsolvable rounds', () => {
  const yesSolution = buildWorkedSolution({
    goal: [-1, 5],
    cards: [
      [1, 2],
      [3, -1],
    ],
    inSpan: true,
    solution: [2, -1],
  });
  assert.match(yesSolution.headline, /^YES/);
  assert.equal(yesSolution.steps.length, 3);
  assert.ok(yesSolution.equation.includes('[-1, 5]'));

  const noSolution = buildWorkedSolution({
    goal: [3, 4],
    cards: [
      [1, 2],
      [-2, -4],
    ],
    inSpan: false,
    solution: null,
  });
  assert.match(noSolution.headline, /^NO/);
  assert.equal(noSolution.equation, null);
  assert.equal(noSolution.steps.length, 3);
});

test('TUTORIAL_ROUNDS includes YES, NO, and parallel-vector rounds with valid math', () => {
  assert.equal(TUTORIAL_ROUNDS.length, 3);
  assert.equal(TUTORIAL_ROUNDS[0].inSpan, true);
  assert.equal(TUTORIAL_ROUNDS[1].inSpan, false);
  assert.equal(TUTORIAL_ROUNDS[2].inSpan, true);

  for (const r of TUTORIAL_ROUNDS) {
    const solved = solveSpan(r.cards, r.goal);
    assert.equal(solved.inSpan, r.inSpan);
    if (r.inSpan) {
      assert.equal(verifyScalars(r.cards, r.solution, r.goal), true);
    }
  }
});

test('GLOSSARY_TERMS covers all 5 required linear algebra concepts', () => {
  const names = GLOSSARY_TERMS.map((g) => g.term);
  assert.deepEqual(names, [
    'Vector',
    'Scalar',
    'Linear Combination',
    'Span',
    'Linear Independence',
  ]);
  for (const entry of GLOSSARY_TERMS) {
    assert.ok(entry.summary.length > 10);
    assert.ok(entry.example.length > 5);
  }
});
