import { useMemo } from 'react';

const COLORS = ['#38bdf8', '#fbbf24', '#34d399', '#a78bfa', '#f472b6', '#60a5fa'];

/**
 * Lightweight CSS-driven confetti burst rendered on game win (and hidden for
 * prefers-reduced-motion users).
 */
export default function ConfettiBurst({ active, burstKey = 0 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 34 }, (_, idx) => {
        const angle = (idx / 34) * 360;
        const left = 5 + ((idx * 29) % 90);
        const delay = (idx % 7) * 55;
        const duration = 1100 + (idx % 5) * 220;
        const drift = ((idx % 2 === 0 ? 1 : -1) * (18 + (idx % 4) * 14));
        return {
          id: idx,
          color: COLORS[idx % COLORS.length],
          left: `${left}%`,
          delay: `${delay}ms`,
          duration: `${duration}ms`,
          drift: `${drift}px`,
          rot: `${angle}deg`,
        };
      }),
    [],
  );

  if (!active) return null;

  return (
    <div key={burstKey} className="confetti-layer" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{
            left: p.left,
            backgroundColor: p.color,
            '--delay': p.delay,
            '--duration': p.duration,
            '--drift': p.drift,
            '--rot': p.rot,
          }}
        />
      ))}
    </div>
  );
}
