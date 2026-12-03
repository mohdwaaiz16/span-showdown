import { useId } from 'react';
import { isZeroVector, linearCombination, spanIsLineOrPoint } from '../logic/span.js';

const CARD_COLORS = ['var(--vec-a)', 'var(--vec-b)', 'var(--vec-c)'];
const CARD_NAMES = ['a', 'b', 'c'];

/**
 * Computes the segment endpoints where the infinite line t * [dx, dy] intersects
 * the bounding square [-bound, bound]^2 so the 1D span line fills the plot cleanly.
 */
function getLineClippedEndpoints(dir, bound) {
  const [dx, dy] = dir;
  if (dx === 0 && dy === 0) return null;

  const candidates = [];
  if (dx !== 0) {
    for (const xEdge of [-bound, bound]) {
      const t = xEdge / dx;
      const y = t * dy;
      if (Math.abs(y) <= bound + 1e-6) {
        candidates.push([xEdge, Math.max(-bound, Math.min(bound, y))]);
      }
    }
  }
  if (dy !== 0) {
    for (const yEdge of [-bound, bound]) {
      const t = yEdge / dy;
      const x = t * dx;
      if (Math.abs(x) <= bound + 1e-6) {
        candidates.push([Math.max(-bound, Math.min(bound, x)), yEdge]);
      }
    }
  }

  // Deduplicate corners and pick the two farthest endpoints
  let bestPair = null;
  let bestDist = -1;
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const dist =
        (candidates[i][0] - candidates[j][0]) ** 2 +
        (candidates[i][1] - candidates[j][1]) ** 2;
      if (dist > bestDist) {
        bestDist = dist;
        bestPair = [candidates[i], candidates[j]];
      }
    }
  }
  return bestPair;
}

/**
 * Renders an interactive 2D SVG coordinate plane:
 * - Draws the goal vector (neon gold) and card vectors (neon blue).
 * - Animates scaled card vectors and tip-to-tail / parallelogram addition when scalars are entered.
 * - Shades the span (a 1D line for parallel vectors, origin dot for zero vectors, or the whole
 *   2D plane otherwise) when a NO answer or round outcome is shown.
 */
export default function VectorPlane({
  goal,
  cards,
  previewScalars = null,
  showSpanOverlay = false,
  showGridLabels = true,
  animKey = 0,
}) {
  const uid = useId().replace(/:/g, '');
  const size = 340;
  const pad = 28;

  const hasValidPreview =
    Array.isArray(previewScalars) &&
    previewScalars.length === cards.length &&
    previewScalars.every((v) => typeof v === 'number' && Number.isFinite(v));

  const previewSum = hasValidPreview ? linearCombination(cards, previewScalars) : null;
  const sumMatchesGoal =
    previewSum !== null &&
    Math.abs(previewSum[0] - goal[0]) < 1e-6 &&
    Math.abs(previewSum[1] - goal[1]) < 1e-6;

  // Build scaled vectors from origin + tip-to-tail segments
  const scaledVectors = [];
  const tipSegments = [];
  if (hasValidPreview) {
    let curX = 0;
    let curY = 0;
    for (let i = 0; i < cards.length; i += 1) {
      const c = previewScalars[i];
      const sx = c * cards[i][0];
      const sy = c * cards[i][1];
      scaledVectors.push({
        x: sx,
        y: sy,
        color: CARD_COLORS[i % CARD_COLORS.length],
        scalar: c,
        name: CARD_NAMES[i],
      });

      const nextX = curX + sx;
      const nextY = curY + sy;
      tipSegments.push({
        index: i,
        from: [curX, curY],
        to: [nextX, nextY],
        color: CARD_COLORS[i % CARD_COLORS.length],
        label: `${c}${CARD_NAMES[i]}`,
      });
      curX = nextX;
      curY = nextY;
    }
  }

  // Parallelogram opposite ghost edge when 2 vectors are active (shows both c1*a -> sum AND c2*b -> sum)
  const parallelogramEdge =
    hasValidPreview &&
    cards.length === 2 &&
    (scaledVectors[0].x !== 0 || scaledVectors[0].y !== 0) &&
    (scaledVectors[1].x !== 0 || scaledVectors[1].y !== 0)
      ? {
          from: [scaledVectors[1].x, scaledVectors[1].y],
          to: [previewSum[0], previewSum[1]],
        }
      : null;

  // Symmetric coordinate bounds fitting goal, cards, scaled vectors, and tip-to-tail path
  const allCoords = [
    ...goal,
    ...cards.flat(),
    ...(previewSum ?? []),
    ...scaledVectors.flatMap((v) => [v.x, v.y]),
    ...tipSegments.flatMap((seg) => seg.to),
    5,
  ];
  const maxAbs = Math.max(5, ...allCoords.map((n) => Math.ceil(Math.abs(n))));
  const bound = Math.min(20, maxAbs + 1);

  const scale = (size - 2 * pad) / (2 * bound);
  const toSvgX = (x) => size / 2 + x * scale;
  const toSvgY = (y) => size / 2 - y * scale;

  const tickStep = bound <= 8 ? 1 : bound <= 14 ? 2 : 4;
  const ticks = [];
  for (let v = -bound; v <= bound; v += 1) {
    if (v !== 0 && v % tickStep === 0) {
      ticks.push(v);
    }
  }

  // Span classification for shading
  const allZero = cards.every((c) => isZeroVector(c));
  const isParallel = spanIsLineOrPoint(cards);
  const firstNonZero = cards.find((c) => !isZeroVector(c));
  const clippedLine =
    showSpanOverlay && isParallel && !allZero && firstNonZero
      ? getLineClippedEndpoints(firstNonZero, bound)
      : null;

  const spanDescription = allZero
    ? 'Span = origin (0, 0) only'
    : isParallel
      ? `Span = 1D line along [${firstNonZero.join(', ')}]`
      : 'Span = entire 2D plane (ℝ²)';

  return (
    <div className="vector-plane">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="vector-plane__svg"
        role="img"
        aria-label={`2D coordinate plot showing goal [${goal.join(', ')}] and ${cards.length} vector cards`}
      >
        <defs>
          <marker
            id={`${uid}-goal-arrow`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--vec-goal)" />
          </marker>
          {CARD_NAMES.map((name, idx) => (
            <marker
              key={name}
              id={`${uid}-card-${idx}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={CARD_COLORS[idx]} />
            </marker>
          ))}
          <marker
            id={`${uid}-sum-arrow`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--vec-sum)" />
          </marker>
          <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Span Shading Overlay (shown for NO answers / round reveal) */}
        {showSpanOverlay && !isParallel && (
          <rect
            x={pad}
            y={pad}
            width={size - 2 * pad}
            height={size - 2 * pad}
            rx="6"
            className="span-shade-plane"
          />
        )}

        {showSpanOverlay && clippedLine && (
          <g className="span-shade-line-group">
            <line
              x1={toSvgX(clippedLine[0][0])}
              y1={toSvgY(clippedLine[0][1])}
              x2={toSvgX(clippedLine[1][0])}
              y2={toSvgY(clippedLine[1][1])}
              className="span-shade-line-glow"
            />
            <line
              x1={toSvgX(clippedLine[0][0])}
              y1={toSvgY(clippedLine[0][1])}
              x2={toSvgX(clippedLine[1][0])}
              y2={toSvgY(clippedLine[1][1])}
              className="span-shade-line"
            />
          </g>
        )}

        {showSpanOverlay && allZero && (
          <circle
            cx={toSvgX(0)}
            cy={toSvgY(0)}
            r="10"
            className="span-shade-origin"
          />
        )}

        {/* Grid lines + numeric axis ticks */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={toSvgX(t)}
              y1={pad}
              x2={toSvgX(t)}
              y2={size - pad}
              className="vector-plane__grid"
            />
            <line
              x1={pad}
              y1={toSvgY(t)}
              x2={size - pad}
              y2={toSvgY(t)}
              className="vector-plane__grid"
            />
            {showGridLabels && (
              <>
                <text
                  x={toSvgX(t)}
                  y={toSvgY(0) + 12}
                  textAnchor="middle"
                  className="vector-plane__tick"
                >
                  {t}
                </text>
                <text
                  x={toSvgX(0) - 6}
                  y={toSvgY(t) + 3}
                  textAnchor="end"
                  className="vector-plane__tick"
                >
                  {t}
                </text>
              </>
            )}
          </g>
        ))}

        {/* Axes */}
        <line x1={pad} y1={toSvgY(0)} x2={size - pad} y2={toSvgY(0)} className="vector-plane__axis" />
        <line x1={toSvgX(0)} y1={pad} x2={toSvgX(0)} y2={size - pad} className="vector-plane__axis" />

        {/* Axis labels */}
        {showGridLabels && (
          <>
            <text x={size - pad + 7} y={toSvgY(0) + 4} className="vector-plane__axis-label">
              x
            </text>
            <text x={toSvgX(0) - 4} y={pad - 9} className="vector-plane__axis-label">
              y
            </text>
          </>
        )}
        <circle cx={toSvgX(0)} cy={toSvgY(0)} r="3" fill="var(--axis-line)" />

        {/* Base card vectors from origin */}
        {cards.map((card, idx) => {
          const [vx, vy] = card;
          if (vx === 0 && vy === 0) {
            return (
              <circle
                key={`base-${idx}`}
                cx={toSvgX(0)}
                cy={toSvgY(0)}
                r="5.5"
                fill="none"
                stroke={CARD_COLORS[idx]}
                strokeWidth="2"
              />
            );
          }
          return (
            <g key={`base-${idx}`}>
              <line
                x1={toSvgX(0)}
                y1={toSvgY(0)}
                x2={toSvgX(vx)}
                y2={toSvgY(vy)}
                stroke={CARD_COLORS[idx]}
                strokeWidth={hasValidPreview ? '1.8' : '2.6'}
                strokeOpacity={hasValidPreview ? '0.45' : '0.95'}
                strokeDasharray={hasValidPreview ? '3 3' : undefined}
                markerEnd={`url(#${uid}-card-${idx})`}
              />
              <text
                x={toSvgX(vx) + (vx >= 0 ? 6 : -14)}
                y={toSvgY(vy) + (vy >= 0 ? -6 : 14)}
                fill={CARD_COLORS[idx]}
                opacity={hasValidPreview ? 0.65 : 1}
                className="vector-plane__vec-label"
              >
                {CARD_NAMES[idx]}
              </text>
            </g>
          );
        })}

        {/* Animated scaled vectors from origin + tip-to-tail parallelogram */}
        {hasValidPreview && (
          <g key={`anim-${animKey}-${previewScalars.join(',')}`}>
            {/* Scaled vectors anchored at origin (step 1: scaling) */}
            {scaledVectors.map((sv, idx) => {
              if (sv.x === 0 && sv.y === 0) return null;
              return (
                <line
                  key={`scaled-${idx}`}
                  x1={toSvgX(0)}
                  y1={toSvgY(0)}
                  x2={toSvgX(sv.x)}
                  y2={toSvgY(sv.y)}
                  stroke={sv.color}
                  strokeWidth="2.6"
                  strokeOpacity="0.85"
                  pathLength="100"
                  className="svg-draw-scale"
                  markerEnd={`url(#${uid}-card-${idx})`}
                />
              );
            })}

            {/* Parallelogram ghost edge from c2*b to c1*a + c2*b */}
            {parallelogramEdge && (
              <line
                x1={toSvgX(parallelogramEdge.from[0])}
                y1={toSvgY(parallelogramEdge.from[1])}
                x2={toSvgX(parallelogramEdge.to[0])}
                y2={toSvgY(parallelogramEdge.to[1])}
                stroke="var(--vec-a)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeOpacity="0.45"
                pathLength="100"
                className="svg-draw-tip"
              />
            )}

            {/* Tip-to-tail chain (step 2: connecting tip-to-tail to reach sum) */}
            {tipSegments.map((seg) => {
              if (seg.from[0] === seg.to[0] && seg.from[1] === seg.to[1]) {
                return null;
              }
              const midX = (seg.from[0] + seg.to[0]) / 2;
              const midY = (seg.from[1] + seg.to[1]) / 2;
              return (
                <g key={`tip-${seg.index}`}>
                  <line
                    x1={toSvgX(seg.from[0])}
                    y1={toSvgY(seg.from[1])}
                    x2={toSvgX(seg.to[0])}
                    y2={toSvgY(seg.to[1])}
                    stroke={seg.color}
                    strokeWidth="2.8"
                    strokeDasharray="6 3"
                    pathLength="100"
                    style={{ animationDelay: `${seg.index * 160}ms` }}
                    className="svg-draw-tip"
                    markerEnd={
                      seg.index > 0 ? `url(#${uid}-card-${seg.index})` : undefined
                    }
                  />
                  <text
                    x={toSvgX(midX) + 6}
                    y={toSvgY(midY) - 6}
                    fill={seg.color}
                    className="vector-plane__step-label"
                  >
                    {seg.label}
                  </text>
                </g>
              );
            })}

            {/* Resultant sum diagonal vector */}
            {previewSum && (
              <g>
                {!(previewSum[0] === 0 && previewSum[1] === 0) && (
                  <line
                    x1={toSvgX(0)}
                    y1={toSvgY(0)}
                    x2={toSvgX(previewSum[0])}
                    y2={toSvgY(previewSum[1])}
                    stroke="var(--vec-sum)"
                    strokeWidth="3"
                    pathLength="100"
                    className="svg-draw-sum"
                    filter={sumMatchesGoal ? `url(#${uid}-glow)` : undefined}
                    markerEnd={`url(#${uid}-sum-arrow)`}
                  />
                )}
                <circle
                  cx={toSvgX(previewSum[0])}
                  cy={toSvgY(previewSum[1])}
                  r={sumMatchesGoal ? '6' : '4.5'}
                  fill="var(--vec-sum)"
                  className={sumMatchesGoal ? 'svg-target-hit' : undefined}
                />
              </g>
            )}
          </g>
        )}

        {/* Goal vector + glowing target ring */}
        {!(goal[0] === 0 && goal[1] === 0) && (
          <line
            x1={toSvgX(0)}
            y1={toSvgY(0)}
            x2={toSvgX(goal[0])}
            y2={toSvgY(goal[1])}
            stroke="var(--vec-goal)"
            strokeWidth="3"
            filter={`url(#${uid}-glow)`}
            markerEnd={`url(#${uid}-goal-arrow)`}
          />
        )}
        <circle
          cx={toSvgX(goal[0])}
          cy={toSvgY(goal[1])}
          r="7.5"
          fill="none"
          stroke="var(--vec-goal)"
          strokeWidth="2"
          filter={`url(#${uid}-glow)`}
        />
        <text
          x={toSvgX(goal[0]) + (goal[0] >= 0 ? 9 : -32)}
          y={toSvgY(goal[1]) + (goal[1] >= 0 ? -9 : 17)}
          fill="var(--vec-goal)"
          className="vector-plane__vec-label"
        >
          goal
        </text>
      </svg>

      {showSpanOverlay && (
        <p className="vector-plane__span-note">
          <strong>Span shaded:</strong> {spanDescription}
        </p>
      )}

      <div className="vector-plane__legend" aria-hidden="true">
        <span className="legend-chip legend-chip--goal">Goal</span>
        {cards.map((_, idx) => (
          <span key={idx} className={`legend-chip legend-chip--${CARD_NAMES[idx]}`}>
            Card {CARD_NAMES[idx]}
          </span>
        ))}
        {previewSum && (
          <span className="legend-chip legend-chip--sum">
            Sum [{previewSum.join(', ')}] {sumMatchesGoal ? '✓' : ''}
          </span>
        )}
      </div>
    </div>
  );
}
