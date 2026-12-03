import { useEffect, useRef, useState } from 'react';
import {
  EXPLAINER_SCENES,
  TOTAL_DURATION_MS,
  getSceneAtTime,
  recordExplainerVideo,
} from '../utils/explainerExporter.js';

function formatSeconds(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function toSvg(x, y, size = 260, bound = 6) {
  const pad = 22;
  const scale = (size - 2 * pad) / (2 * bound);
  return { x: size / 2 + x * scale, y: size / 2 - y * scale };
}

function lerpPoint(p1, p2, t) {
  return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
}

/**
 * Native modal dialog that opens from the top-right Video button, immediately
 * auto-plays the 1-minute (60s) animated explainer video, and provides a
 * one-click Download Video option (MP4 when bundled, or browser-rendered HD video).
 */
export default function VideoGuideModal({ open, onClose }) {
  const dialogRef = useRef(null);
  const mp4Ref = useRef(null);
  const cancelExportRef = useRef(null);

  const [hasMp4, setHasMp4] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  // Download / recording state
  const [exporting, setExporting] = useState(false);
  const [exportMs, setExportMs] = useState(0);
  const [exportError, setExportError] = useState('');
  const [downloadAsset, setDownloadAsset] = useState(null); // { url, filename, sizeBytes }

  // Detect optional exported Remotion MP4 at /explainer.mp4
  useEffect(() => {
    let cancelled = false;
    fetch('/explainer.mp4', { method: 'HEAD' })
      .then((res) => {
        if (!cancelled && res.ok && res.headers.get('content-type')?.startsWith('video/')) {
          setHasMp4(true);
        }
      })
      .catch(() => {
        // Use built-in 60s animated explainer player
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Revoke any generated Blob URL on unmount
  useEffect(() => {
    return () => {
      if (cancelExportRef.current) cancelExportRef.current();
      if (downloadAsset?.url) URL.revokeObjectURL(downloadAsset.url);
    };
  }, [downloadAsset]);

  // Open / close native dialog and auto-start playback on open
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
      setElapsedMs(0);
      setPlaying(true);
      if (hasMp4 && mp4Ref.current) {
        mp4Ref.current.currentTime = 0;
        mp4Ref.current.play().catch(() => {});
      }
    } else {
      if (dialog.open) dialog.close();
      setPlaying(false);
      if (mp4Ref.current) {
        mp4Ref.current.pause();
      }
      if (cancelExportRef.current) {
        cancelExportRef.current();
        cancelExportRef.current = null;
        setExporting(false);
      }
    }
  }, [open, hasMp4]);

  // Light-dismiss fallback when <dialog closedby="any"> is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return undefined;

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const handleDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const handleUp = (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handleDown);
    dialog.addEventListener('pointerup', handleUp);
    return () => {
      dialog.removeEventListener('pointerdown', handleDown);
      dialog.removeEventListener('pointerup', handleUp);
    };
  }, []);

  // Playback animation loop for built-in 60s animated explainer
  useEffect(() => {
    if (!open || !playing || hasMp4) return undefined;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = now - lastTime;
      lastTime = now;
      setElapsedMs((prev) => {
        const next = prev + dt;
        if (next >= TOTAL_DURATION_MS) {
          setPlaying(false);
          return TOTAL_DURATION_MS;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, playing, hasMp4]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    setPlaying(false);
    if (mp4Ref.current) mp4Ref.current.pause();
    if (cancelExportRef.current) {
      cancelExportRef.current();
      cancelExportRef.current = null;
      setExporting(false);
    }
    onClose();
  };

  const triggerBlobDownload = (url, filename) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleStartDownload = () => {
    if (exporting) return;
    if (downloadAsset?.url) {
      triggerBlobDownload(downloadAsset.url, downloadAsset.filename);
      return;
    }

    setExportError('');
    setExporting(true);
    setExportMs(0);

    cancelExportRef.current = recordExplainerVideo({
      onProgress: (ms) => setExportMs(ms),
      onComplete: (asset) => {
        cancelExportRef.current = null;
        setExporting(false);
        setDownloadAsset(asset);
        triggerBlobDownload(asset.url, asset.filename);
      },
      onError: (err) => {
        cancelExportRef.current = null;
        setExporting(false);
        setExportError(err.message);
      },
    });
  };

  const handleCancelExport = () => {
    if (cancelExportRef.current) {
      cancelExportRef.current();
      cancelExportRef.current = null;
    }
    setExporting(false);
  };

  const { sceneIndex, scene, localProgress } = getSceneAtTime(elapsedMs);
  const exportPct = Math.round((exportMs / TOTAL_DURATION_MS) * 100);

  const renderAnimatedStage = () => {
    const size = 260;
    const origin = toSvg(0, 0, size);

    if (scene.id === 'title') {
      const drift = Math.sin(localProgress * Math.PI * 2) * 8;
      return (
        <div className="video-stage video-stage--center">
          <p className="video-eyebrow" style={{ transform: `translateY(${drift * 0.4}px)` }}>
            Linear Algebra Explainer • 1:00
          </p>
          <h3 className="video-hero-title">Span Showdown</h3>
          <p className="video-hero-sub">A Linear Algebra Card Game</p>
        </div>
      );
    }

    if (scene.id === 'levels') {
      const levels = [
        { name: 'Easy', desc: '2 cards • small numbers (-2 to 2) • grid labels' },
        { name: 'Medium', desc: '2 cards • parallel cases (-4 to 4) • no grid labels' },
        { name: 'Hard', desc: '3 cards • check independence first • larger & negative scalars' },
      ];
      return (
        <div className="video-stage video-stage--rules">
          {levels.map((lvl, idx) => {
            const visible = localProgress >= idx * 0.25;
            return (
              <div key={lvl.name} className={`video-rule-step ${visible ? 'is-visible' : ''}`}>
                <strong style={{ color: '#5cb8ff' }}>{lvl.name}:</strong> {lvl.desc}
              </div>
            );
          })}
        </div>
      );
    }

    if (scene.id === 'rules') {
      const steps = [
        '1. Look at the goal & vector cards',
        '2. Decide YES (in span) or NO (outside span)',
        '3. If YES, enter c₁ and c₂ (+ c₃ on Hard) & Check',
        '4. +1 NO • +2 YES (2 cards) • +3 YES (3 cards) • −1 wrong',
      ];
      return (
        <div className="video-stage video-stage--rules">
          {steps.map((text, idx) => {
            const visible = localProgress >= idx * 0.2;
            return (
              <div key={text} className={`video-rule-step ${visible ? 'is-visible' : ''}`}>
                {text}
              </div>
            );
          })}
        </div>
      );
    }

    if (scene.id === 'end') {
      return (
        <div className="video-stage video-stage--center">
          <p className="video-eyebrow">10 Rounds • 3 Lives • Streaks</p>
          <h3 className="video-hero-title">Your Turn to Play!</h3>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => dialogRef.current?.close()}
          >
            Start Playing Now →
          </button>
        </div>
      );
    }

    // Coordinate-plane scenes: goal, combo, span, parallel
    const isParallel = scene.id === 'parallel';
    const showShadePlane = scene.id === 'span';

    const tA = scene.id === 'goal' ? Math.min(1, localProgress * 3) : 1;
    const tB = scene.id === 'goal' ? Math.max(0, Math.min(1, (localProgress - 0.3) * 3)) : 1;
    const tGoal = scene.id === 'goal' ? Math.max(0, Math.min(1, (localProgress - 0.6) * 3)) : 1;

    const stretchA = scene.id === 'combo' ? Math.min(1, localProgress * 2.5) : 0;
    const stretchB =
      scene.id === 'combo' ? Math.max(0, Math.min(1, (localProgress - 0.35) * 3)) : 0;
    const shiftB =
      scene.id === 'combo' ? Math.max(0, Math.min(1, (localProgress - 0.6) * 3.5)) : 0;
    const landed = scene.id === 'combo' && localProgress > 0.85;

    const tipA = lerpPoint([1, 2], [2, 4], stretchA);
    const lenB = lerpPoint([2, 0], [3, 0], stretchB);
    const fromB = lerpPoint([0, 0], [2, 4], shiftB);
    const tipB = [fromB[0] + lenB[0], fromB[1] + lenB[1]];

    const svgA = toSvg(tipA[0] * tA, tipA[1] * tA, size);
    const svgBFrom = toSvg(fromB[0], fromB[1], size);
    const svgBTo = toSvg(tipB[0] * tB, tipB[1] * tB, size);
    const svgGoal = isParallel
      ? toSvg(3 * tGoal, -1 * tGoal, size)
      : toSvg(5 * tGoal, 4 * tGoal, size);
    const svgParA = toSvg(1, 2, size);
    const svgParB = toSvg(-2, -4, size);
    const lineStart = toSvg(-3, -6, size);
    const lineEnd = toSvg(3, 6, size);

    const gridTicks = [-4, -2, 2, 4];

    const spanSamples = showShadePlane
      ? [toSvg(-1, 3, size), toSvg(-3, -2, size), toSvg(3, -3, size)]
      : [];

    return (
      <div className="video-stage video-stage--split">
        <svg viewBox={`0 0 ${size} ${size}`} className="video-svg" aria-hidden="true">
          {showShadePlane && (
            <rect
              x={22}
              y={22}
              width={size - 44}
              height={size - 44}
              rx={8}
              fill={`rgba(92, 184, 255, ${0.08 + localProgress * 0.18})`}
              stroke="#5cb8ff"
              strokeDasharray="5 4"
            />
          )}
          {gridTicks.map((t) => {
            const vx = toSvg(t, 0, size).x;
            const hy = toSvg(0, t, size).y;
            return (
              <g key={t}>
                <line x1={vx} y1={22} x2={vx} y2={size - 22} stroke="rgba(148,163,184,0.18)" />
                <line x1={22} y1={hy} x2={size - 22} y2={hy} stroke="rgba(148,163,184,0.18)" />
              </g>
            );
          })}
          <line x1={22} y1={origin.y} x2={size - 22} y2={origin.y} stroke="#64748b" />
          <line x1={origin.x} y1={22} x2={origin.x} y2={size - 22} stroke="#64748b" />

          {spanSamples.map((pt, idx) => (
            <line
              key={idx}
              x1={origin.x}
              y1={origin.y}
              x2={origin.x + (pt.x - origin.x) * Math.min(1, localProgress * 1.6)}
              y2={origin.y + (pt.y - origin.y) * Math.min(1, localProgress * 1.6)}
              stroke="#ffc94d"
              strokeWidth={1.8}
              strokeDasharray="4 3"
              opacity={0.7}
            />
          ))}

          {isParallel && (
            <line
              x1={lineStart.x}
              y1={lineStart.y}
              x2={lineEnd.x}
              y2={lineEnd.y}
              stroke="#ffc94d"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          )}

          {tGoal > 0.05 && (
            <>
              <line
                x1={origin.x}
                y1={origin.y}
                x2={svgGoal.x}
                y2={svgGoal.y}
                stroke="#ffc94d"
                strokeWidth={3}
              />
              <circle
                cx={svgGoal.x}
                cy={svgGoal.y}
                r={landed ? 8 : 5}
                fill="none"
                stroke={landed ? '#6ee7a8' : '#ffc94d'}
                strokeWidth={2.5}
              />
            </>
          )}

          {!isParallel ? (
            <>
              {tA > 0.05 && (
                <line
                  x1={origin.x}
                  y1={origin.y}
                  x2={svgA.x}
                  y2={svgA.y}
                  stroke="#5cb8ff"
                  strokeWidth={3}
                />
              )}
              {tB > 0.05 && (
                <line
                  x1={svgBFrom.x}
                  y1={svgBFrom.y}
                  x2={svgBTo.x}
                  y2={svgBTo.y}
                  stroke={scene.id === 'combo' ? '#6ee7a8' : '#5cb8ff'}
                  strokeWidth={3}
                />
              )}
            </>
          ) : (
            <>
              <line
                x1={origin.x}
                y1={origin.y}
                x2={svgParA.x}
                y2={svgParA.y}
                stroke="#5cb8ff"
                strokeWidth={3}
              />
              <line
                x1={origin.x}
                y1={origin.y}
                x2={svgParB.x}
                y2={svgParB.y}
                stroke="#5cb8ff"
                strokeWidth={3}
              />
            </>
          )}
        </svg>

        <div className="video-side">
          {scene.id === 'goal' && (
            <>
              <span className="video-tag video-tag--blue">a = [1, 2] &nbsp; b = [2, 0]</span>
              <span className="video-tag video-tag--gold">goal = [5, 4]</span>
            </>
          )}
          {scene.id === 'combo' && (
            <>
              <code className="video-eq">c₁·a + c₂·b = goal</code>
              <code className="video-eq">2·[1, 2] + 1.5·[2, 0]</code>
              <code className="video-eq video-eq--ok">[2, 4] + [3, 0] = [5, 4] ✓</code>
            </>
          )}
          {scene.id === 'span' && (
            <>
              <h4 className="video-side-title">SPAN = Entire Plane (ℝ²)</h4>
              <p className="video-side-copy">
                Non-parallel cards point in independent directions, so every 2D target is reachable.
              </p>
            </>
          )}
          {scene.id === 'parallel' && (
            <>
              <span className="video-tag video-tag--blue">b = −2a (same line)</span>
              <span className="video-tag video-tag--red">goal [3, -1] off line → NO ✕</span>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-dialog--video"
      aria-labelledby="video-guide-title"
      closedby="any"
      onClose={handleClose}
    >
      <div className="modal-dialog__inner">
        <div className="modal-dialog__header">
          <h2 id="video-guide-title">How to Play — 1-Min Video</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close Video Guide"
          >
            ✕
          </button>
        </div>

        <div className="modal-dialog__body">
          {hasMp4 ? (
            <div className="video-player">
              <video
                ref={mp4Ref}
                className="video-mp4"
                src="/explainer.mp4"
                controls
                autoPlay
                playsInline
              />
              <div className="video-download-row">
                <a
                  className="btn btn--secondary btn--sm"
                  href="/explainer.mp4"
                  download="Span-Showdown-Explainer.mp4"
                >
                  ⬇ Download Video (MP4)
                </a>
              </div>
            </div>
          ) : (
            <div className="video-player">
              <div className="video-player__header">
                <span className="video-scene-pill">
                  Scene {sceneIndex + 1}/{EXPLAINER_SCENES.length}: {scene.title}
                </span>
                <span className="video-pct">
                  {formatSeconds(elapsedMs)} / {formatSeconds(TOTAL_DURATION_MS)}
                </span>
              </div>

              {renderAnimatedStage()}

              <p className="video-caption">{scene.caption}</p>

              <div className="video-controls">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => {
                    if (elapsedMs >= TOTAL_DURATION_MS) {
                      setElapsedMs(0);
                      setPlaying(true);
                    } else {
                      setPlaying((p) => !p);
                    }
                  }}
                >
                  {elapsedMs >= TOTAL_DURATION_MS
                    ? '↻ Replay'
                    : playing
                      ? '⏸ Pause'
                      : '▶ Play'}
                </button>

                <input
                  type="range"
                  min={0}
                  max={TOTAL_DURATION_MS}
                  value={Math.min(TOTAL_DURATION_MS, Math.round(elapsedMs))}
                  aria-label="Seek explainer video"
                  className="video-scrubber"
                  onChange={(e) => setElapsedMs(Number(e.target.value))}
                />

                {!exporting ? (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={handleStartDownload}
                  >
                    {downloadAsset
                      ? `⬇ Save Video (${(downloadAsset.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`
                      : '⬇ Download Video'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--no btn--sm"
                    onClick={handleCancelExport}
                  >
                    Cancel ({exportPct}%)
                  </button>
                )}
              </div>

              {exporting && (
                <div className="video-export-status" role="status" aria-live="polite">
                  <span>
                    Rendering HD video ({formatSeconds(exportMs)} / {formatSeconds(TOTAL_DURATION_MS)})…
                  </span>
                  <div className="video-export-bar">
                    <div className="video-export-bar__fill" style={{ width: `${exportPct}%` }} />
                  </div>
                </div>
              )}

              {exportError && (
                <p className="form-error" role="alert">
                  {exportError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
