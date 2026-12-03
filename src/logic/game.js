import { isZeroVector, linearCombination, spanIsLineOrPoint } from './span.js';

export const TOTAL_ROUNDS = 10;
export const MAX_LIVES = 3;

export const SCORING = {
  CORRECT_NO: 1,
  CORRECT_YES_TWO_CARDS: 2,
  CORRECT_YES_THREE_CARDS: 3,
  WRONG_PENALTY: -1,
  HINT_COST: -1,
};

/**
 * Formats a vector [x, y, ...] into a readable bracket string like "[2, -1]".
 *
 * @param {number[]} vec
 * @returns {string}
 */
export function formatVector(vec) {
  return `[${vec.join(', ')}]`;
}

/**
 * Computes the score delta for a submitted round answer.
 * - Correct NO: +1
 * - Correct YES (2 cards): +2
 * - Correct YES (3 cards): +3
 * - Any wrong answer: -1
 *
 * @param {{ correct: boolean, inSpan: boolean, cardCount: number }} params
 * @returns {number}
 */
export function calculateScoreDelta({ correct, inSpan, cardCount }) {
  if (!correct) {
    return SCORING.WRONG_PENALTY;
  }
  if (!inSpan) {
    return SCORING.CORRECT_NO;
  }
  return cardCount >= 3 ? SCORING.CORRECT_YES_THREE_CARDS : SCORING.CORRECT_YES_TWO_CARDS;
}

/**
 * Formats a linear combination expression such as "2·[1, 2] + (-1)·[3, -1] = [-1, 5]".
 *
 * @param {number[][]} cards
 * @param {number[]} scalars
 * @param {number[]} goal
 * @returns {string}
 */
export function formatCombinationEquation(cards, scalars, goal) {
  const terms = cards.map((card, i) => {
    const c = scalars[i];
    const scalarText = c < 0 ? `(${c})` : `${c}`;
    return `${scalarText}·${formatVector(card)}`;
  });
  return `${terms.join(' + ')} = ${formatVector(goal)}`;
}

/**
 * Generates a staged hint for the current round.
 * Stage 1 asks/answers the geometric parallelism check ("are the cards parallel?").
 * Stage 2 gives a concrete numerical lead ("try c₁ = ..." or the off-line check).
 *
 * @param {{ goal: number[], cards: number[][], inSpan: boolean, solution: number[] | null }} round
 * @param {1 | 2} stage
 * @returns {{ stage: number, title: string, message: string }}
 */
export function getStagedHint(round, stage) {
  const { cards, goal, inSpan, solution } = round;
  const allZero = cards.every((c) => isZeroVector(c));
  const parallel = spanIsLineOrPoint(cards);
  const firstNonZero = cards.find((c) => !isZeroVector(c));

  if (stage === 1) {
    if (allZero) {
      return {
        stage: 1,
        title: 'Hint 1 — Check for zero vectors',
        message:
          'Are the cards parallel? Every dealt card is the zero vector [0, 0], so their span is only the origin [0, 0].',
      };
    }
    if (parallel) {
      return {
        stage: 1,
        title: 'Hint 1 — Are the cards parallel?',
        message: `Yes! Every non-zero card is a multiple of ${formatVector(firstNonZero)}, so they only span a single line. Check whether the goal ${formatVector(goal)} lies on that line.`,
      };
    }
    return {
      stage: 1,
      title: 'Hint 1 — Are the cards parallel?',
      message:
        'No — at least two cards point in different directions. In 2D, non-parallel vectors span the whole plane, so the answer is YES! Now solve for the scalars.',
    };
  }

  // Stage 2: concrete numeric guidance
  if (inSpan && Array.isArray(solution)) {
    const partial =
      cards.length >= 3
        ? `Try c₁ = ${solution[0]} and c₃ = ${solution[2]}, then solve for c₂.`
        : `Try c₁ = ${solution[0]}, then find c₂ to hit ${formatVector(goal)}.`;
    return {
      stage: 2,
      title: 'Hint 2 — Try a starting scalar',
      message: partial,
    };
  }

  if (allZero) {
    return {
      stage: 2,
      title: 'Hint 2 — Origin only',
      message: `Any combination c₁·[0, 0] + ... always equals [0, 0], which cannot reach ${formatVector(goal)}. Choose NO.`,
    };
  }

  // Explain why goal is off the line for 2D parallel cards
  const [dx, dy] = firstNonZero;
  const [gx, gy] = goal;
  if (firstNonZero.length === 2) {
    const cross = dx * gy - dy * gx;
    return {
      stage: 2,
      title: 'Hint 2 — Off-the-line test',
      message: `For ${formatVector(goal)} to be on the line of ${formatVector(firstNonZero)}, the 2D cross check (${dx})·(${gy}) − (${dy})·(${gx}) must be 0. Here it equals ${cross} ≠ 0, so choose NO.`,
    };
  }

  return {
    stage: 2,
    title: 'Hint 2 — Outside the span',
    message: `No scalar combination of the cards can reach ${formatVector(goal)}. Choose NO.`,
  };
}

/**
 * Builds a clear, step-by-step worked solution for the round (shown after answers,
 * especially emphasized as a worked example after a wrong answer).
 *
 * @param {{ goal: number[], cards: number[][], inSpan: boolean, solution: number[] | null }} round
 * @returns {{ headline: string, steps: string[], equation: string | null }}
 */
export function buildWorkedSolution(round) {
  const { cards, goal, inSpan, solution } = round;
  const allZero = cards.every((c) => isZeroVector(c));
  const parallel = spanIsLineOrPoint(cards);
  const firstNonZero = cards.find((c) => !isZeroVector(c));

  if (inSpan && Array.isArray(solution)) {
    const scaledParts = cards.map((card, idx) => {
      const c = solution[idx];
      const scaled = card.map((v) => c * v);
      return `${c < 0 ? `(${c})` : c}·${formatVector(card)} = ${formatVector(scaled)}`;
    });

    const partialSums = linearCombination(cards, solution);
    const equation = formatCombinationEquation(cards, solution, partialSums);

    const geometryStep = parallel
      ? allZero
        ? 'All cards are [0, 0] and the goal is [0, 0], which is trivially in the span.'
        : `The cards are parallel along ${formatVector(firstNonZero)}, and the goal ${formatVector(goal)} lies on that same line.`
      : 'At least two cards are non-parallel, so they span the full 2D plane.';

    return {
      headline: `YES — ${formatVector(goal)} is in the span`,
      steps: [
        geometryStep,
        `Scale each card: ${scaledParts.join(' ; ')}.`,
        `Add the scaled vectors together: ${equation}.`,
      ],
      equation,
    };
  }

  if (allZero) {
    return {
      headline: `NO — ${formatVector(goal)} is not in the span`,
      steps: [
        'Every dealt card is the zero vector [0, 0].',
        'Any linear combination of zero vectors is still [0, 0].',
        `Since ${formatVector(goal)} ≠ [0, 0], it cannot be reached.`,
      ],
      equation: null,
    };
  }

  if (parallel && firstNonZero && firstNonZero.length === 2) {
    const [dx, dy] = firstNonZero;
    const [gx, gy] = goal;
    const cross = dx * gy - dy * gx;
    return {
      headline: `NO — ${formatVector(goal)} is outside the span`,
      steps: [
        `All non-zero cards are scalar multiples of ${formatVector(firstNonZero)}, so their span is only a 1D line through the origin.`,
        `Any vector on that line satisfies (${dx})·y − (${dy})·x = 0.`,
        `For the goal ${formatVector(goal)}: (${dx})·(${gy}) − (${dy})·(${gx}) = ${cross} ≠ 0, so it lies off the line.`,
      ],
      equation: null,
    };
  }

  return {
    headline: `NO — ${formatVector(goal)} is outside the span`,
    steps: [
      'The dealt cards span a proper subspace that does not contain the goal vector.',
      `No choice of scalars can produce ${formatVector(goal)}.`,
    ],
    equation: null,
  };
}

/**
 * 3 guided rounds for the interactive tutorial:
 * 1) YES round (two independent 2D vectors)
 * 2) NO round (two parallel vectors, goal off the line)
 * 3) Parallel vectors that ARE in the span (goal on the line)
 */
export const TUTORIAL_ROUNDS = [
  {
    id: 'tut-1',
    label: 'Guided Round 1 of 3: Building a Goal (YES)',
    goal: [4, 3],
    cards: [
      [1, 2],
      [2, -1],
    ],
    inSpan: true,
    solution: [2, 1],
    steps: [
      {
        target: 'goal',
        title: '1. Meet the Goal Vector',
        body: 'Your target is [4, 3]. Each round asks whether you can reach the goal using integer or fractional multiples of your dealt cards.',
      },
      {
        target: 'cards',
        title: '2. Inspect Your Vector Cards',
        body: 'You have a = [1, 2] and b = [2, -1]. They point in different directions (not parallel), so together they can reach ANY point in 2D!',
      },
      {
        target: 'decision',
        title: '3. Choose YES',
        body: 'Since [4, 3] is in their span, click YES to unlock the scalar inputs.',
        waitFor: 'choose-yes',
      },
      {
        target: 'scalars',
        title: '4. Prove It with Scalars',
        body: 'Try c₁ = 2 and c₂ = 1 because 2·[1, 2] + 1·[2, -1] = [2, 4] + [2, -1] = [4, 3]. Then click Check!',
        waitFor: 'submit-round',
      },
    ],
  },
  {
    id: 'tut-2',
    label: 'Guided Round 2 of 3: Outside the Span (NO)',
    goal: [3, 4],
    cards: [
      [1, 2],
      [-2, -4],
    ],
    inSpan: false,
    solution: null,
    steps: [
      {
        target: 'cards',
        title: '1. Spot Parallel Cards',
        body: 'Look closely: b = [-2, -4] is just (-2)·[1, 2]. Both cards lie along the same line (y = 2x), so their span is only that 1D line!',
      },
      {
        target: 'goal',
        title: '2. Check the Goal Against the Line',
        body: 'On the line through [1, 2], the y-coordinate is always twice the x-coordinate. For goal [3, 4], 4 ≠ 2·3, so it sits off the line.',
      },
      {
        target: 'decision',
        title: '3. Click NO',
        body: 'Because no combination of parallel cards on y = 2x can reach [3, 4], click NO!',
        waitFor: 'submit-round',
      },
    ],
  },
  {
    id: 'tut-3',
    label: 'Guided Round 3 of 3: Parallel Vectors Edge Case',
    goal: [3, 6],
    cards: [
      [1, 2],
      [-2, -4],
    ],
    inSpan: true,
    solution: [3, 0],
    steps: [
      {
        target: 'cards',
        title: '1. Parallel Doesn’t Always Mean NO!',
        body: 'Here are parallel cards [1, 2] and [-2, -4] again — their span is the line y = 2x.',
      },
      {
        target: 'goal',
        title: '2. Check if the Goal Lies ON the Line',
        body: 'Look at the goal [3, 6]: y = 6 is indeed 2·3! Even though the cards only span a line, this goal IS on that line.',
      },
      {
        target: 'decision',
        title: '3. Choose YES and Prove It',
        body: 'Click YES, then enter any valid pair on the line — for instance c₁ = 3, c₂ = 0 (or c₁ = 1, c₂ = -1) — and click Check!',
        waitFor: 'submit-round',
      },
    ],
  },
];

/**
 * Plain-language linear algebra glossary with one compact example per term.
 */
export const GLOSSARY_TERMS = [
  {
    term: 'Vector',
    summary:
      'An ordered list of numbers representing a step (direction and length) from the origin in space.',
    example: 'v = [2, -1] means 2 units right and 1 unit down.',
  },
  {
    term: 'Scalar',
    summary:
      'A single real number used to stretch, shrink, or flip a vector when multiplying it.',
    example: 'Scaling [1, 2] by scalar c = -3 gives -3·[1, 2] = [-3, -6].',
  },
  {
    term: 'Linear Combination',
    summary:
      'Scaling each vector by its own scalar and adding the results together tip-to-tail.',
    example: '2·[1, 0] + (-1)·[0, 3] = [2, -3].',
  },
  {
    term: 'Span',
    summary:
      'The set of every vector you can build as a linear combination of your given vectors.',
    example:
      'Non-parallel [1, 0] and [0, 1] span all of 2D space, whereas [1, 2] and [2, 4] only span a line.',
  },
  {
    term: 'Linear Independence',
    summary:
      'A set of vectors is linearly independent if none of them can be built from the others—each adds a brand-new direction.',
    example:
      '[1, 2] and [2, -1] are independent; [1, 2] and [-2, -4] are dependent because [-2, -4] = -2·[1, 2].',
  },
];
