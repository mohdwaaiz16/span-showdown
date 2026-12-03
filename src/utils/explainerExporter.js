/**
 * Renders the 60-second (8-scene) Span Showdown explainer onto a 1280x720 canvas
 * and exports a downloadable video file via MediaRecorder when no static
 * /explainer.mp4 asset is bundled in public/.
 */

export const EXPLAINER_SCENES = [
  {
    id: 'title',
    title: 'Span Showdown',
    durationMs: 5000,
    caption: 'Welcome to Span Showdown — a linear algebra card game about reaching targets with vectors.',
  },
  {
    id: 'goal',
    title: 'The Goal & Cards',
    durationMs: 9000,
    caption: 'Each round deals vector cards a = [1, 2], b = [2, 0] and a gold goal [5, 4]. Can you reach it?',
  },
  {
    id: 'combo',
    title: 'Linear Combination',
    durationMs: 12000,
    caption: 'Scale a by c₁ = 2 and b by c₂ = 1.5, then add tip-to-tail: 2·[1, 2] + 1.5·[2, 0] = [5, 4] ✓',
  },
  {
    id: 'span',
    title: 'The Span',
    durationMs: 9000,
    caption: 'All reachable combinations form the SPAN — independent cards span the entire 2D plane.',
  },
  {
    id: 'parallel',
    title: 'Parallel Cards Case',
    durationMs: 9000,
    caption: 'Parallel cards a = [1, 2] and b = [-2, -4] only span a line. Off-line goal [3, -1] → NO ✕',
  },
  {
    id: 'levels',
    title: '3 Difficulty Levels',
    durationMs: 6000,
    caption: 'Progress from Easy (visible grid) to Medium (no labels) and Hard (3-card independence).',
  },
  {
    id: 'rules',
    title: 'How to Play',
    durationMs: 6000,
    caption: 'Choose YES or NO, enter scalars for YES, score points, and guard your 3 lives across 10 rounds.',
  },
  {
    id: 'end',
    title: 'Ready to Play',
    durationMs: 4000,
    caption: 'Play Span Showdown at span-showdown.vercel.app — Built with React.',
  },
];

export const TOTAL_DURATION_MS = EXPLAINER_SCENES.reduce((acc, s) => acc + s.durationMs, 0);

export function getSceneAtTime(elapsedMs) {
  let cursor = 0;
  for (let i = 0; i < EXPLAINER_SCENES.length; i += 1) {
    const s = EXPLAINER_SCENES[i];
    if (elapsedMs < cursor + s.durationMs || i === EXPLAINER_SCENES.length - 1) {
      const localProgress = Math.max(0, Math.min(1, (elapsedMs - cursor) / s.durationMs));
      return { sceneIndex: i, scene: s, localProgress };
    }
    cursor += s.durationMs;
  }
  return { sceneIndex: 0, scene: EXPLAINER_SCENES[0], localProgress: 0 };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function drawArrow(ctx, x1, y1, x2, y2, color, width = 3.5, dashed = false) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.setLineDash([]);
  const angle = Math.atan2(dy, dx);
  const head = 11;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlane(ctx, cx, cy, size, bound = 6) {
  const pad = 28;
  const half = size / 2 - pad;
  const pxPerUnit = half / bound;
  const toPx = (x, y) => [cx + x * pxPerUnit, cy - y * pxPerUnit];

  ctx.save();
  ctx.fillStyle = '#111a33';
  ctx.strokeStyle = '#25355e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - size / 2, cy - size / 2, size, size, 16);
  ctx.fill();
  ctx.stroke();

  for (let t = -bound; t <= bound; t += 1) {
    if (t === 0) continue;
    const [vx] = toPx(t, 0);
    const [, hy] = toPx(0, t);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vx, cy - half);
    ctx.lineTo(vx, cy + half);
    ctx.moveTo(cx - half, hy);
    ctx.lineTo(cx + half, hy);
    ctx.stroke();
  }

  ctx.strokeStyle = '#7c90b5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - half, cy);
  ctx.lineTo(cx + half, cy);
  ctx.moveTo(cx, cy - half);
  ctx.moveTo(cx, cy - half);
  ctx.lineTo(cx, cy + half);
  ctx.stroke();
  ctx.restore();

  return toPx;
}

/**
 * Draws one frame of the 1-minute explainer onto a 2D canvas context.
 */
export function drawExplainerFrame(ctx, elapsedMs, width = 1280, height = 720) {
  const { sceneIndex, scene, localProgress } = getSceneAtTime(elapsedMs);

  // Background navy + grid + radial glow
  ctx.fillStyle = '#0a1020';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.5, height * 0.45, 20, width * 0.5, height * 0.45, 520);
  glow.addColorStop(0, 'rgba(92, 184, 255, 0.16)');
  glow.addColorStop(1, 'rgba(10, 16, 32, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(92, 184, 255, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Scene pill
  ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(60, 42, 340, 36, 999);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5cb8ff';
  ctx.font = '700 16px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Scene ${sceneIndex + 1}/${EXPLAINER_SCENES.length}: ${scene.title}`, 80, 66);

  // Scene content
  if (scene.id === 'title' || scene.id === 'end') {
    const grad = ctx.createLinearGradient(width * 0.3, 0, width * 0.7, 0);
    grad.addColorStop(0, '#5cb8ff');
    grad.addColorStop(1, '#ffc94d');
    ctx.fillStyle = grad;
    ctx.textAlign = 'center';
    ctx.font = '800 76px Inter, system-ui, sans-serif';
    ctx.fillText(scene.id === 'title' ? 'Span Showdown' : 'Play it now!', width / 2, height * 0.43);

    ctx.fillStyle = '#9db0d1';
    ctx.font = '600 30px Inter, system-ui, sans-serif';
    ctx.fillText(
      scene.id === 'title' ? 'A Linear Algebra Card Game' : 'span-showdown.vercel.app • Built with React',
      width / 2,
      height * 0.53,
    );
  } else if (scene.id === 'levels' || scene.id === 'rules') {
    const items =
      scene.id === 'levels'
        ? [
            'Easy: 2 cards • small numbers (-2 to 2) • visible grid labels',
            'Medium: 2 cards • parallel cases (-4 to 4) • no grid labels',
            'Hard: 3 cards • check independence first • negative & larger scalars',
          ]
        : [
            '1. Look at the goal and vector cards',
            '2. Decide YES (in span) or NO (outside span)',
            '3. If YES, enter c₁ and c₂ (+ c₃ on Hard) & Check',
            '4. +1 NO • +2 YES (2 cards) • +3 YES (3 cards) • −1 wrong',
          ];

    items.forEach((line, idx) => {
      const visible = localProgress >= idx * 0.2;
      ctx.save();
      ctx.globalAlpha = visible ? 1 : 0.25;
      ctx.fillStyle = '#111a33';
      ctx.strokeStyle = visible ? '#5cb8ff' : '#25355e';
      ctx.lineWidth = 2;
      const y = 150 + idx * 92;
      ctx.beginPath();
      ctx.roundRect(140, y, width - 280, 70, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 24px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(line, 174, y + 43);
      ctx.restore();
    });
  } else {
    // Coordinate plane scenes
    const planeSize = 430;
    const toPx = drawPlane(ctx, 360, 355, planeSize, 6);
    const [ox, oy] = toPx(0, 0);

    if (scene.id === 'span') {
      const [tlx, tly] = toPx(-6, 6);
      const [brx, bry] = toPx(6, -6);
      ctx.fillStyle = `rgba(92, 184, 255, ${0.1 + localProgress * 0.18})`;
      ctx.fillRect(tlx, tly, brx - tlx, bry - tly);
      [
        [-1, 3],
        [-3, -2],
        [3, -3],
      ].forEach(([sx, sy]) => {
        const [px, py] = toPx(sx * Math.min(1, localProgress * 1.5), sy * Math.min(1, localProgress * 1.5));
        drawArrow(ctx, ox, oy, px, py, '#ffc94d', 2.5, true);
      });
    }

    if (scene.id === 'parallel') {
      const [lx1, ly1] = toPx(-3, -6);
      const [lx2, ly2] = toPx(3, 6);
      ctx.save();
      ctx.strokeStyle = '#ffc94d';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(lx1, ly1);
      ctx.lineTo(lx2, ly2);
      ctx.stroke();
      ctx.restore();

      const [ax, ay] = toPx(1, 2);
      const [bx, by] = toPx(-2, -4);
      const [gx, gy] = toPx(3, -1);
      drawArrow(ctx, ox, oy, ax, ay, '#5cb8ff', 4);
      drawArrow(ctx, ox, oy, bx, by, '#5cb8ff', 4);
      drawArrow(ctx, ox, oy, gx, gy, '#ffc94d', 4);
    } else {
      const tA = scene.id === 'goal' ? Math.min(1, localProgress * 3) : 1;
      const tB = scene.id === 'goal' ? Math.max(0, Math.min(1, (localProgress - 0.3) * 3)) : 1;
      const tG = scene.id === 'goal' ? Math.max(0, Math.min(1, (localProgress - 0.6) * 3)) : 1;

      const sA = scene.id === 'combo' ? Math.min(1, localProgress * 2.5) : 0;
      const sB = scene.id === 'combo' ? Math.max(0, Math.min(1, (localProgress - 0.35) * 3)) : 0;
      const shB = scene.id === 'combo' ? Math.max(0, Math.min(1, (localProgress - 0.6) * 3.5)) : 0;

      const tipA = [lerp(1, 2, sA) * tA, lerp(2, 4, sA) * tA];
      const fromB = [lerp(0, 2, shB), lerp(0, 4, shB)];
      const tipB = [(fromB[0] + lerp(2, 3, sB)) * tB, (fromB[1] + 0) * tB];

      const [ax, ay] = toPx(tipA[0], tipA[1]);
      const [bx0, by0] = toPx(fromB[0], fromB[1]);
      const [bx1, by1] = toPx(tipB[0], tipB[1]);
      const [gx, gy] = toPx(5 * tG, 4 * tG);

      if (tG > 0.05) drawArrow(ctx, ox, oy, gx, gy, '#ffc94d', 4);
      if (tA > 0.05) drawArrow(ctx, ox, oy, ax, ay, '#5cb8ff', 4);
      if (tB > 0.05) drawArrow(ctx, bx0, by0, bx1, by1, scene.id === 'combo' ? '#6ee7a8' : '#5cb8ff', 4);
    }

    // Right-hand side text panel
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.fillText(scene.title, 650, 220);

    ctx.fillStyle = '#9db0d1';
    ctx.font = '600 24px ui-monospace, Menlo, monospace';
    if (scene.id === 'goal') {
      ctx.fillStyle = '#5cb8ff';
      ctx.fillText('a = [1, 2]    b = [2, 0]', 650, 290);
      ctx.fillStyle = '#ffc94d';
      ctx.fillText('goal = [5, 4]', 650, 340);
    } else if (scene.id === 'combo') {
      ctx.fillText('c₁·a + c₂·b = goal', 650, 290);
      ctx.fillStyle = '#5cb8ff';
      ctx.fillText('2·[1, 2] + 1.5·[2, 0]', 650, 340);
      ctx.fillStyle = '#6ee7a8';
      ctx.fillText('[2, 4] + [3, 0] = [5, 4] ✓', 650, 390);
    } else if (scene.id === 'span') {
      ctx.fillStyle = '#5cb8ff';
      ctx.fillText('det([a, b]) = -4 ≠ 0', 650, 290);
      ctx.fillStyle = '#6ee7a8';
      ctx.fillText('span(a, b) = entire 2D plane ℝ²', 650, 340);
    } else if (scene.id === 'parallel') {
      ctx.fillStyle = '#5cb8ff';
      ctx.fillText('a = [1, 2],  b = [-2, -4] = -2a', 650, 290);
      ctx.fillStyle = '#f87171';
      ctx.fillText('goal [3, -1] is off the line → NO ✕', 650, 340);
    }
  }

  // Bottom caption bar
  ctx.fillStyle = 'rgba(10, 16, 32, 0.92)';
  ctx.strokeStyle = '#25355e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(60, height - 96, width - 120, 56, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(scene.caption, width / 2, height - 61);
}

/**
 * Records the 1-minute explainer onto a 1280x720 video blob using MediaRecorder
 * (prefers video/mp4 when supported by the browser, otherwise video/webm).
 */
export function recordExplainerVideo({ onProgress, onComplete, onError }) {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function'
  ) {
    onError(new Error('Your browser does not support in-browser video recording.'));
    return () => {};
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    onError(new Error('Unable to initialize 2D canvas context.'));
    return () => {};
  }

  const mimeCandidates = [
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  const chosen = mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) ?? {
    mime: '',
    ext: 'webm',
  };

  const stream = canvas.captureStream(30);
  const recorder = chosen.mime
    ? new MediaRecorder(stream, { mimeType: chosen.mime, videoBitsPerSecond: 3_500_000 })
    : new MediaRecorder(stream);

  const chunks = [];
  let cancelled = false;
  let rafId = 0;

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (cancelled) return;
    const blob = new Blob(chunks, { type: chosen.mime || 'video/webm' });
    const url = URL.createObjectURL(blob);
    onComplete({ url, filename: `Span-Showdown-Explainer.${chosen.ext}`, sizeBytes: blob.size });
  };

  recorder.onerror = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (!cancelled) {
      onError(new Error('Video export failed while recording.'));
    }
  };

  const startTime = performance.now();
  drawExplainerFrame(ctx, 0, canvas.width, canvas.height);
  recorder.start(250);

  const renderTick = (now) => {
    if (cancelled) return;
    const elapsed = now - startTime;
    drawExplainerFrame(ctx, Math.min(elapsed, TOTAL_DURATION_MS), canvas.width, canvas.height);
    onProgress(Math.min(elapsed, TOTAL_DURATION_MS));

    if (elapsed >= TOTAL_DURATION_MS) {
      if (recorder.state === 'recording') {
        recorder.stop();
      }
      return;
    }
    rafId = requestAnimationFrame(renderTick);
  };

  rafId = requestAnimationFrame(renderTick);

  return () => {
    cancelled = true;
    cancelAnimationFrame(rafId);
    if (recorder.state === 'recording') {
      recorder.stop();
    }
    stream.getTracks().forEach((t) => t.stop());
  };
}
