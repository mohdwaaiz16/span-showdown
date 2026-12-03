# Span Showdown — Project Report

## 1. Objective
Build an interactive linear algebra card game (**Span Showdown**) in React + Vite that trains geometric and algebraic intuition for **vector span**, **linear combinations**, and **linear independence**. Each round presents a target **goal vector** and deals **2 or 3 vector cards**, challenging the player to decide whether the goal lies in the span of the cards (`YES` / `NO`), prove `YES` answers with scalar multiples, and inspect live tip-to-tail / span visualizations on a 2D coordinate plane.

---

## 2. Rules Summary
1. **Setup:** A full game lasts **10 rounds** with **3 lives** (`♥`) and tracks your current **streak** and **best streak**.
2. **Each Round:**
   - You are shown a **goal vector** and **2 or 3 vector cards** (`a`, `b`, optionally `c`).
   - Decide whether the goal is in `span(cards)`:
     - Click **NO** if no combination of the cards can reach the goal (for example, when all cards are parallel or zero and the goal lies off their line/origin).
     - Click **YES** if the goal is in the span, then enter scalar multipliers (`c₁`, `c₂`, and `c₃` for 3-card rounds) and click **Check Answer** to prove `c₁·a + c₂·b (+ c₃·c) = goal`.
3. **Difficulty Levels:**
   - **Easy:** 2 cards, small coordinates (`-2` to `2`), small scalars (`-2` to `2`), visible coordinate grid labels.
   - **Medium:** 2 cards, coordinates `-4` to `4`, includes parallel-vector edge cases, grid tick labels hidden.
   - **Hard:** 3 cards (decide linear independence first), coordinates `-4` to `4`, larger and negative scalars (`-5` to `5`).
4. **Scoring & Help:**
   - **Correct NO:** `+1 pt`
   - **Correct YES (2 cards + valid scalars):** `+2 pts`
   - **Correct YES (3 cards + valid scalars):** `+3 pts`
   - **Wrong answer:** `−1 pt`, loses `1` life, resets streak, and displays a step-by-step **Worked Example**
   - **Staged Hint (`−1 pt`):** Stage 1 checks card parallelism; Stage 2 provides a starting scalar or off-the-line check.
   - Includes a **How to Play** modal (`?`), a **3-round interactive tutorial** with guided tooltips, and a **Concept Glossary** drawer.

---

## 3. Linear Algebra Concepts Covered
- **Vectors:** Ordered pairs `[x, y]` representing direction and magnitude from the origin.
- **Scalars:** Real numbers used to stretch, shrink, or reverse vectors (`c · v`).
- **Linear Combinations:** Weighted sums `c₁v₁ + c₂v₂ (+ c₃v₃)` visualized tip-to-tail (and as a parallelogram for 2 vectors) on the SVG coordinate plane.
- **Span:** The full set of reachable vectors—either the origin `{[0, 0]}` (all zero cards), a 1D line (parallel cards), or the entire 2D plane `ℝ²` (at least two non-parallel cards).
- **Linear Independence:** Recognizing when an extra card adds a genuinely new direction vs. when cards are collinear/redundant (highlighted especially in Hard 3-card rounds and parallel edge cases).

---

## 4. How the Checker Solves the Equations
The exact solver (`solveSpan(cards, goal)` in `src/logic/span.js`) models the vector equation:

$$c_1 \mathbf{v}_1 + c_2 \mathbf{v}_2 + \dots + c_k \mathbf{v}_k = \mathbf{g}$$

as an augmented matrix $[A \mid \mathbf{g}]$ whose columns are the dealt vector cards $\mathbf{v}_i$, and reduces it to **Reduced Row Echelon Form (RREF)** using Gauss–Jordan elimination over **exact `BigInt` rational fractions** (`num / den` kept in lowest terms with `gcdBigInt`):

1. **Zero floating-point error:** Using exact rationals avoids rounding drift (`0.333333...` vs `1/3`) when checking rank or solving fractional scalars.
2. **Rank & consistency (Rouché–Capelli):** Pivot columns determine `rank(A) = dim(span(cards))`. If any row reduces to `[0 ... 0 | b]` with `b ≠ 0`, the system is inconsistent (`inSpan: false`, `scalars: null`).
3. **Edge cases (parallel & zero vectors):** Zero columns and linearly dependent columns become **free variables** (set to `0` to obtain a clean particular solution when consistent).
4. **Non-unique solution verification:** When cards are linearly dependent (e.g., 3 cards in `ℝ²` or parallel cards on the same line), infinitely many valid scalar tuples exist. Player submissions are graded by `verifyScalars(cards, scalars, goal)`, which checks `linearCombination(cards, scalars) ≈ goal` directly rather than requiring one single canonical tuple.

---

## 5. Screenshots
*(Capture these three views after running `npm install && npm run dev` locally in `span-showdown/` and save them under `span-showdown/screenshots/`:)*

1. **YES Round (with animated tip-to-tail parallelogram sum):**
   `![YES Round](screenshots/yes-round.png)`
2. **NO Round (with shaded 1D span line showing why the goal cannot be reached):**
   `![NO Round](screenshots/no-round.png)`
3. **Help Screen (How to Play modal / Glossary / Guided Tutorial):**
   `![Help Screen](screenshots/help-screen.png)`
