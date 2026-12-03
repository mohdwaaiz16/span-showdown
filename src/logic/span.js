/**
 * Core linear algebra and round generation logic for Span Showdown.
 *
 * All linear-system solving uses exact rational arithmetic (BigInt numerators
 * and denominators) so rank tests, parallel-vector checks, and scalar solutions
 * never suffer from floating-point rounding error.
 */

const DEFAULT_MIN_COORD = -4;
const DEFAULT_MAX_COORD = 4;
const DEFAULT_MIN_SCALAR = -3;
const DEFAULT_MAX_SCALAR = 3;

/**
 * Difficulty presets controlling card count, coordinate/scalar ranges,
 * and plot label visibility for Milestone 7.
 */
export const DIFFICULTY_LEVELS = {
  easy: {
    id: 'easy',
    label: 'Easy',
    description: '2 cards, small numbers (-2 to 2), visible grid labels',
    cardCount: 2,
    minCoord: -2,
    maxCoord: 2,
    minScalar: -2,
    maxScalar: 2,
    showGridLabels: true,
    biasHardScalars: false,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: '2 cards, parallel cases (-4 to 4), no grid labels',
    cardCount: 2,
    minCoord: -4,
    maxCoord: 4,
    minScalar: -3,
    maxScalar: 3,
    showGridLabels: false,
    biasHardScalars: false,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    description: '3 cards (check independence first), negative & larger scalars',
    cardCount: 3,
    minCoord: -4,
    maxCoord: 4,
    minScalar: -5,
    maxScalar: 5,
    showGridLabels: true,
    biasHardScalars: true,
  },
};

/**
 * Computes the greatest common divisor of two BigInts.
 * Used to keep exact rational entries in lowest terms during Gaussian elimination.
 *
 * @param {bigint} a
 * @param {bigint} b
 * @returns {bigint}
 */
function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * Creates a normalized rational number { num, den } with den > 0 and gcd(|num|, den) = 1.
 * Exact rationals represent elements of Q^n without floating-point precision loss.
 *
 * @param {bigint} num
 * @param {bigint} [den=1n]
 * @returns {{ num: bigint, den: bigint }}
 */
function makeFraction(num, den = 1n) {
  if (den === 0n) {
    throw new RangeError('Division by zero in rational arithmetic.');
  }
  if (num === 0n) {
    return { num: 0n, den: 1n };
  }
  const sign = den < 0n ? -1n : 1n;
  const g = gcdBigInt(num, den);
  return {
    num: (sign * num) / g,
    den: (sign * den) / g,
  };
}

/**
 * Converts a finite JavaScript number into an exact rational fraction.
 * Integers map directly to n/1; finite decimals are scaled by powers of 10.
 *
 * @param {number} value
 * @returns {{ num: bigint, den: bigint }}
 */
function toFraction(value) {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Expected a finite number, received ${value}.`);
  }
  if (Number.isInteger(value)) {
    return makeFraction(BigInt(value), 1n);
  }
  const str = value.toString();
  if (!str.includes('e') && !str.includes('E')) {
    const parts = str.split('.');
    const decimals = parts[1] ? parts[1].length : 0;
    const scale = 10n ** BigInt(decimals);
    const num = BigInt(parts[0] + (parts[1] || ''));
    return makeFraction(num, scale);
  }
  // Fallback for scientific notation: scale by 1e12 and round to nearest rational step.
  const scale = 1_000_000_000_000n;
  return makeFraction(BigInt(Math.round(value * 1_000_000_000_000)), scale);
}

/**
 * Converts an exact rational fraction back to a standard JavaScript number.
 *
 * @param {{ num: bigint, den: bigint }} frac
 * @returns {number}
 */
function fractionToNumber(frac) {
  return Number(frac.num) / Number(frac.den);
}

/**
 * Subtracts two exact rational numbers: a/b - c/d = (ad - bc) / bd.
 */
function subFraction(a, b) {
  return makeFraction(a.num * b.den - b.num * a.den, a.den * b.den);
}

/**
 * Multiplies two exact rational numbers: (a/b) * (c/d) = ac / bd.
 */
function mulFraction(a, b) {
  return makeFraction(a.num * b.num, a.den * b.den);
}

/**
 * Divides two exact rational numbers: (a/b) / (c/d) = ad / bc.
 */
function divFraction(a, b) {
  return makeFraction(a.num * b.den, a.den * b.num);
}

/**
 * Checks whether a vector is the zero vector (all coordinates equal to 0).
 * In linear algebra, the zero vector is linearly dependent with every set and
 * contributes 0 to the dimension of the span (span({0}) = {0}).
 *
 * @param {number[]} vector
 * @returns {boolean}
 */
export function isZeroVector(vector) {
  return Array.isArray(vector) && vector.length > 0 && vector.every((v) => v === 0);
}

/**
 * Computes the linear combination c_1*v_1 + c_2*v_2 + ... + c_k*v_k.
 * By definition, the span of {v_1, ..., v_k} is the set of all such linear combinations.
 *
 * @param {number[][]} cards - Basis/candidate vectors v_i in R^d.
 * @param {number[]} scalars - Scalar multipliers c_i.
 * @returns {number[]} Resulting vector in R^d.
 */
export function linearCombination(cards, scalars) {
  if (!Array.isArray(cards) || cards.length === 0) {
    throw new Error('cards must be a non-empty array of vectors.');
  }
  if (!Array.isArray(scalars) || scalars.length !== cards.length) {
    throw new Error('scalars length must match cards length.');
  }
  const dimension = cards[0].length;
  const result = new Array(dimension).fill(0);

  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    if (card.length !== dimension) {
      throw new Error('All card vectors must have the same dimension.');
    }
    const c = scalars[i];
    for (let d = 0; d < dimension; d += 1) {
      result[d] += c * card[d];
    }
  }

  return result;
}

/**
 * Checks whether two vectors are parallel (collinear): u = k*v or v = k*u,
 * equivalently their pairwise 2x2 minors all vanish (rank([u, v]) <= 1).
 * Notice that the zero vector is considered parallel to every vector because
 * {0, v} spans at most a 1D line (or {0} if v = 0).
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {boolean}
 */
export function areParallel(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    throw new Error('Vectors must be non-empty arrays of the same dimension.');
  }
  // If every 2x2 determinant (a_i * b_j - a_j * b_i) is 0, the vectors are linearly dependent (rank <= 1).
  for (let i = 0; i < a.length; i += 1) {
    for (let j = i + 1; j < a.length; j += 1) {
      const minor = a[i] * b[j] - a[j] * b[i];
      if (minor !== 0) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Checks whether a set of card vectors all lie along at most a single line
 * (i.e. the dimension/rank of span(cards) is <= 1).
 * When rank === 1, span(cards) is a 1D line through the origin;
 * when rank === 0, every card is the zero vector and span(cards) = {0}.
 *
 * @param {number[][]} cards
 * @returns {boolean}
 */
export function spanIsLineOrPoint(cards) {
  const firstNonZero = cards.find((v) => !isZeroVector(v));
  if (!firstNonZero) {
    return true;
  }
  return cards.every((v) => areParallel(firstNonZero, v));
}

/**
 * Solves the linear system A * c = goal where the columns of A are the dealt
 * vector cards: c_1*v_1 + c_2*v_2 + ... + c_k*v_k = goal.
 *
 * Linear algebra method:
 * Forms the augmented matrix [A | goal] and reduces it to Reduced Row Echelon
 * Form (RREF) via Gauss-Jordan elimination over exact rationals:
 * - The number of pivot columns in A equals rank(A) = dim(span(cards)).
 * - By the Rouché–Capelli theorem, goal is in span(cards) iff rank(A) === rank([A | goal]),
 *   meaning no row has all-zero coefficients in A and a non-zero entry in the goal column.
 * - Parallel vectors and zero vectors naturally leave non-pivot (free) columns;
 *   if consistent, setting free variables to 0 yields a valid scalar vector c.
 *
 * @param {number[][]} cards - Array of k column vectors in R^d.
 * @param {number[]} goal - Target vector in R^d.
 * @returns {{ inSpan: boolean, scalars: number[] | null, rank: number }}
 */
export function solveSpan(cards, goal) {
  if (!Array.isArray(cards) || cards.length === 0) {
    throw new Error('cards must be a non-empty array of vectors.');
  }
  if (!Array.isArray(goal) || goal.length === 0) {
    throw new Error('goal must be a non-empty vector.');
  }

  const rows = goal.length;
  const cols = cards.length;

  for (let c = 0; c < cols; c += 1) {
    if (!Array.isArray(cards[c]) || cards[c].length !== rows) {
      throw new Error(`Card ${c} must have dimension ${rows} to match goal.`);
    }
  }

  // Build augmented matrix [A | goal] of size rows x (cols + 1) using exact rationals.
  const matrix = Array.from({ length: rows }, (_, r) => {
    const row = new Array(cols + 1);
    for (let c = 0; c < cols; c += 1) {
      row[c] = toFraction(cards[c][r]);
    }
    row[cols] = toFraction(goal[r]);
    return row;
  });

  const pivotCols = [];
  let pivotRow = 0;

  // Gauss-Jordan elimination to RREF.
  for (let col = 0; col < cols && pivotRow < rows; col += 1) {
    let foundRow = -1;
    for (let r = pivotRow; r < rows; r += 1) {
      if (matrix[r][col].num !== 0n) {
        foundRow = r;
        break;
      }
    }
    if (foundRow === -1) {
      // Zero column or dependent column: this scalar c_col is a free variable.
      continue;
    }

    if (foundRow !== pivotRow) {
      const temp = matrix[pivotRow];
      matrix[pivotRow] = matrix[foundRow];
      matrix[foundRow] = temp;
    }

    // Scale pivot row so the leading coefficient becomes 1.
    const pivotVal = matrix[pivotRow][col];
    for (let j = col; j <= cols; j += 1) {
      matrix[pivotRow][j] = divFraction(matrix[pivotRow][j], pivotVal);
    }

    // Eliminate all other entries in the pivot column (both above and below).
    for (let r = 0; r < rows; r += 1) {
      if (r === pivotRow || matrix[r][col].num === 0n) {
        continue;
      }
      const factor = matrix[r][col];
      for (let j = col; j <= cols; j += 1) {
        matrix[r][j] = subFraction(matrix[r][j], mulFraction(factor, matrix[pivotRow][j]));
      }
    }

    pivotCols.push({ row: pivotRow, col });
    pivotRow += 1;
  }

  // Consistency check: any row [0 ... 0 | b] with b != 0 means 0 = b (no solution).
  for (let r = pivotRow; r < rows; r += 1) {
    if (matrix[r][cols].num !== 0n) {
      return {
        inSpan: false,
        scalars: null,
        rank: pivotCols.length,
      };
    }
  }

  // Back-substitute (trivial in RREF): set free variables to 0, pivot variables to augmented column.
  const scalars = new Array(cols).fill(0);
  for (const { row, col } of pivotCols) {
    scalars[col] = fractionToNumber(matrix[row][cols]);
  }

  return {
    inSpan: true,
    scalars,
    rank: pivotCols.length,
  };
}

/**
 * Verifies whether a candidate scalar tuple c proves that goal is in span(cards),
 * i.e. checks c_1*v_1 + ... + c_k*v_k === goal (within floating-point tolerance).
 * Useful when cards are linearly dependent and infinitely many valid solutions exist.
 *
 * @param {number[][]} cards
 * @param {number[]} scalars
 * @param {number[]} goal
 * @param {number} [epsilon=1e-9]
 * @returns {boolean}
 */
export function verifyScalars(cards, scalars, goal, epsilon = 1e-9) {
  if (!Array.isArray(scalars) || scalars.length !== cards.length) {
    return false;
  }
  if (scalars.some((s) => typeof s !== 'number' || !Number.isFinite(s))) {
    return false;
  }
  const combined = linearCombination(cards, scalars);
  return combined.every((val, idx) => Math.abs(val - goal[idx]) <= epsilon);
}

/**
 * Generates a random integer uniformly in [min, max] inclusive.
 * Used as the discrete sampling primitive for vector components and integer scalars.
 *
 * @param {number} min
 * @param {number} max
 * @param {() => number} [rng=Math.random]
 * @returns {number}
 */
function randomInt(min, max, rng = Math.random) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

/**
 * Generates a random integer vector of given dimension with coordinates in [minCoord, maxCoord].
 *
 * @param {number} dimension
 * @param {number} minCoord
 * @param {number} maxCoord
 * @param {() => number} rng
 * @returns {number[]}
 */
function randomVector(dimension, minCoord, maxCoord, rng) {
  return Array.from({ length: dimension }, () => randomInt(minCoord, maxCoord, rng));
}

/**
 * Generates a random non-zero integer vector in [minCoord, maxCoord]^dimension.
 * Avoids the trivial zero vector when selecting a spanning direction.
 *
 * @param {number} dimension
 * @param {number} minCoord
 * @param {number} maxCoord
 * @param {() => number} rng
 * @returns {number[]}
 */
function randomNonZeroVector(dimension, minCoord, maxCoord, rng) {
  let vec = randomVector(dimension, minCoord, maxCoord, rng);
  while (isZeroVector(vec)) {
    vec = randomVector(dimension, minCoord, maxCoord, rng);
  }
  return vec;
}

/**
 * Generates a set of integer scalars in [minScalar, maxScalar], ensuring at least
 * one scalar is non-zero so the resulting linear combination is non-trivial when desired.
 * When `biasHardScalars` is true (Hard mode), ensures at least one negative scalar and
 * at least one larger magnitude (|c| >= 3) so combinations require sharper mental math.
 *
 * @param {number} count
 * @param {number} minScalar
 * @param {number} maxScalar
 * @param {() => number} rng
 * @param {boolean} [biasHardScalars=false]
 * @returns {number[]}
 */
function randomScalars(count, minScalar, maxScalar, rng, biasHardScalars = false) {
  const scalars = Array.from({ length: count }, () => randomInt(minScalar, maxScalar, rng));
  if (scalars.every((s) => s === 0)) {
    const idx = randomInt(0, count - 1, rng);
    scalars[idx] = rng() < 0.5 ? 1 : -1;
  }
  if (biasHardScalars) {
    if (!scalars.some((s) => s < 0)) {
      const idx = randomInt(0, count - 1, rng);
      scalars[idx] = randomInt(minScalar, -2, rng);
    }
    if (!scalars.some((s) => Math.abs(s) >= 3)) {
      const idx = randomInt(0, count - 1, rng);
      const sign = scalars[idx] < 0 ? -1 : 1;
      scalars[idx] = sign * randomInt(3, Math.min(Math.abs(minScalar), maxScalar), rng);
    }
  }
  return scalars;
}

/**
 * Builds parallel (collinear) integer cards lying along a single line span(d),
 * all within [minCoord, maxCoord]^dimension.
 * Guarantees at least one non-zero card so the span is a 1D line (not {0}),
 * while optionally allowing one zero vector card as an edge case.
 *
 * @param {number} cardCount
 * @param {number} dimension
 * @param {number} minCoord
 * @param {number} maxCoord
 * @param {() => number} rng
 * @returns {number[][]}
 */
function generateParallelCards(cardCount, dimension, minCoord, maxCoord, rng) {
  // Pick a compact non-zero direction vector (entries in [-2, 2]) so multiple integer
  // scalar multiples stay inside [minCoord, maxCoord].
  const dir = randomNonZeroVector(
    dimension,
    Math.max(minCoord, -2),
    Math.min(maxCoord, 2),
    rng,
  );

  // Collect all integer multiples k * dir that remain inside [minCoord, maxCoord]^dimension.
  const nonZeroMultiples = [];
  const zeroVector = new Array(dimension).fill(0);
  const maxAbsDir = Math.max(...dir.map((v) => Math.abs(v)));
  const maxK = Math.floor(Math.min(Math.abs(minCoord), Math.abs(maxCoord)) / maxAbsDir);

  for (let k = -maxK; k <= maxK; k += 1) {
    if (k === 0) continue;
    const candidate = dir.map((v) => k * v);
    if (candidate.every((v) => v >= minCoord && v <= maxCoord)) {
      nonZeroMultiples.push(candidate);
    }
  }

  const cards = [];
  for (let i = 0; i < cardCount; i += 1) {
    // Allow an occasional zero-vector card (without making every card zero).
    if (i > 0 && rng() < 0.15) {
      cards.push([...zeroVector]);
    } else {
      const pick = nonZeroMultiples[randomInt(0, nonZeroMultiples.length - 1, rng)];
      cards.push([...pick]);
    }
  }

  // Ensure at least one card is non-zero so span is a true 1D line.
  if (cards.every((c) => isZeroVector(c))) {
    cards[0] = [...nonZeroMultiples[randomInt(0, nonZeroMultiples.length - 1, rng)]];
  }

  return cards;
}

/**
 * Generates dealt cards whose span is strictly smaller than R^dimension,
 * so there exist goal vectors outside the span (unsolvable rounds).
 *
 * Linear algebra behavior:
 * - In R^2: any two non-parallel vectors span all of R^2, so an unsolvable round
 *   MUST have rank <= 1 (either parallel vectors spanning a line, or all zero vectors).
 * - In R^3 (or higher): rank <= 2 suffices (e.g., 2 non-parallel vectors spanning a plane,
 *   3 coplanar vectors where the 3rd is a linear combination of the first 2, parallel
 *   vectors spanning a line, or all zero vectors).
 *
 * @param {number} cardCount
 * @param {number} dimension
 * @param {number} minCoord
 * @param {number} maxCoord
 * @param {() => number} rng
 * @returns {number[][]}
 */
function generateProperSubspaceCards(cardCount, dimension, minCoord, maxCoord, rng) {
  // ~10% edge case: all zero vectors (rank 0, span = {0}).
  if (rng() < 0.1) {
    return Array.from({ length: cardCount }, () => new Array(dimension).fill(0));
  }

  // In 2D, every proper non-trivial subspace is a 1D line (parallel cards).
  if (dimension === 2 || rng() < 0.35) {
    return generateParallelCards(cardCount, dimension, minCoord, maxCoord, rng);
  }

  // In 3D+, generate at most (dimension - 1) independent vectors and make remaining cards
  // linear combinations of them inside [minCoord, maxCoord], keeping rank < dimension.
  const v1 = randomNonZeroVector(dimension, minCoord, maxCoord, rng);
  let v2 = randomNonZeroVector(dimension, minCoord, maxCoord, rng);
  while (areParallel(v1, v2)) {
    v2 = randomNonZeroVector(dimension, minCoord, maxCoord, rng);
  }

  const cards = [v1, v2];
  while (cards.length < cardCount) {
    // Build a dependent card c1*v1 + c2*v2 that still stays in [minCoord, maxCoord].
    let dependent = null;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const c1 = randomInt(-2, 2, rng);
      const c2 = randomInt(-2, 2, rng);
      const candidate = linearCombination([v1, v2], [c1, c2]);
      if (candidate.every((val) => val >= minCoord && val <= maxCoord)) {
        dependent = candidate;
        break;
      }
    }
    cards.push(dependent ?? [...v1]);
  }
  return cards;
}

/**
 * Generates cards for a solvable round, mixing full-span and edge-case (parallel/zero)
 * configurations so players cannot guess YES/NO from card geometry alone.
 *
 * @param {number} cardCount
 * @param {number} dimension
 * @param {number} minCoord
 * @param {number} maxCoord
 * @param {() => number} rng
 * @returns {number[][]}
 */
function generateSolvableCards(cardCount, dimension, minCoord, maxCoord, rng) {
  // ~25% of solvable rounds still deal parallel cards (span is a line) so parallel
  // cards are NOT a trivial "NO" giveaway.
  if (rng() < 0.25) {
    return generateParallelCards(cardCount, dimension, minCoord, maxCoord, rng);
  }

  const cards = Array.from({ length: cardCount }, () =>
    randomVector(dimension, minCoord, maxCoord, rng),
  );

  // Ensure not all cards are zero (except in the rare dedicated zero-card case).
  if (cards.every((c) => isZeroVector(c))) {
    cards[0] = randomNonZeroVector(dimension, minCoord, maxCoord, rng);
  }

  // Occasionally inject a zero vector into one slot as a realistic edge case.
  if (cardCount >= 2 && rng() < 0.1) {
    cards[randomInt(0, cardCount - 1, rng)] = new Array(dimension).fill(0);
    if (cards.every((c) => isZeroVector(c))) {
      cards[0] = randomNonZeroVector(dimension, minCoord, maxCoord, rng);
    }
  }

  return cards;
}

/**
 * Generates one round of Span Showdown:
 * - Deals 2 or 3 integer vector cards (default entries in [-4, 4], or scaled by difficulty).
 * - Roughly 50% of rounds are solvable: goal = c_1*v_1 + ... + c_k*v_k for random
 *   integer scalars, guaranteeing goal is in span(cards).
 * - Roughly 50% of rounds are unsolvable: cards span a proper subspace (e.g. a line
 *   of parallel vectors or {0}), and goal is chosen strictly outside span(cards).
 *
 * @param {Object} [options]
 * @param {'easy'|'medium'|'hard'} [options.difficulty] - Optional difficulty preset.
 * @param {number} [options.cardCount] - Force 2 or 3 cards (defaults to difficulty or random 2/3).
 * @param {number} [options.dimension=2] - Vector space dimension R^dimension.
 * @param {boolean} [options.solvable] - Force solvable (true) or unsolvable (false).
 * @param {() => number} [options.rng=Math.random] - Custom PRNG for deterministic tests.
 * @returns {{ goal: number[], cards: number[][], inSpan: boolean, solution: number[] | null, difficulty?: string }}
 */
export function generateRound(options = {}) {
  const {
    difficulty,
    cardCount: forcedCardCount,
    dimension = 2,
    solvable: forcedSolvable,
    rng = Math.random,
  } = options;

  const preset = difficulty ? DIFFICULTY_LEVELS[difficulty] : null;
  if (difficulty && !preset) {
    throw new RangeError(`Unknown difficulty "${difficulty}". Expected easy, medium, or hard.`);
  }

  const minCoord = preset?.minCoord ?? DEFAULT_MIN_COORD;
  const maxCoord = preset?.maxCoord ?? DEFAULT_MAX_COORD;
  const minScalar = preset?.minScalar ?? DEFAULT_MIN_SCALAR;
  const maxScalar = preset?.maxScalar ?? DEFAULT_MAX_SCALAR;
  const biasHardScalars = preset?.biasHardScalars ?? false;

  const cardCount = forcedCardCount ?? preset?.cardCount ?? (rng() < 0.5 ? 2 : 3);
  if (cardCount < 2 || cardCount > 3) {
    throw new RangeError('cardCount must be 2 or 3.');
  }
  if (dimension < 2) {
    throw new RangeError('dimension must be at least 2.');
  }

  const inSpan = forcedSolvable ?? rng() < 0.5;

  if (inSpan) {
    const cards = generateSolvableCards(
      cardCount,
      dimension,
      minCoord,
      maxCoord,
      rng,
    );
    const solution = randomScalars(cardCount, minScalar, maxScalar, rng, biasHardScalars);
    const goal = linearCombination(cards, solution);

    return {
      goal,
      cards,
      inSpan: true,
      solution,
      ...(difficulty ? { difficulty } : {}),
    };
  }

  // Unsolvable round: build cards spanning a proper subspace, then pick a goal outside it.
  const cards = generateProperSubspaceCards(
    cardCount,
    dimension,
    minCoord,
    maxCoord,
    rng,
  );

  let goal = randomVector(dimension, minCoord, maxCoord, rng);
  let attempts = 0;
  while (solveSpan(cards, goal).inSpan && attempts < 100) {
    goal = randomVector(dimension, minCoord, maxCoord, rng);
    attempts += 1;
  }

  // Deterministic fallback if random sampling ever hits the subspace repeatedly:
  // test standard basis vectors e_i, since at least one e_i lies outside any proper subspace.
  if (solveSpan(cards, goal).inSpan) {
    for (let d = 0; d < dimension; d += 1) {
      const basis = new Array(dimension).fill(0);
      basis[d] = 1;
      if (!solveSpan(cards, basis).inSpan) {
        goal = basis;
        break;
      }
    }
  }

  return {
    goal,
    cards,
    inSpan: false,
    solution: null,
    ...(difficulty ? { difficulty } : {}),
  };
}
