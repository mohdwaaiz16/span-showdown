import { useEffect, useState } from 'react';

/**
 * Non-modal floating tooltip coachmark for the 3-round interactive tutorial.
 * Measures the active `[data-tour="<target>"]` element and highlights it while
 * guiding the player step-by-step without blocking interaction with the game.
 */
export default function TutorialTooltip({
  roundLabel,
  step,
  stepIndex,
  totalSteps,
  onNextStep,
  onExit,
}) {
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!step?.target) {
      setRect(null);
      return undefined;
    }

    const updatePosition = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
        bottom: r.bottom,
        right: r.right,
      });
    };

    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const timer = window.setInterval(updatePosition, 200);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.clearInterval(timer);
    };
  }, [step]);

  if (!step) return null;

  const isNarrow = typeof window !== 'undefined' && window.innerWidth < 720;
  let tooltipStyle = {};
  let placement = 'bottom';

  if (rect && !isNarrow) {
    const spaceBelow = window.innerHeight - rect.bottom;
    const tooltipWidth = 320;
    const clampedLeft = Math.max(
      16,
      Math.min(rect.left + rect.width / 2 - tooltipWidth / 2, window.innerWidth - tooltipWidth - 16),
    );

    if (spaceBelow >= 190) {
      placement = 'bottom';
      tooltipStyle = {
        top: `${rect.bottom + 12}px`,
        left: `${clampedLeft}px`,
      };
    } else {
      placement = 'top';
      tooltipStyle = {
        top: `${Math.max(16, rect.top - 175)}px`,
        left: `${clampedLeft}px`,
      };
    }
  }

  return (
    <>
      {rect && (
        <div
          className="tour-highlight"
          aria-hidden="true"
          style={{
            top: `${rect.top - 4}px`,
            left: `${rect.left - 4}px`,
            width: `${rect.width + 8}px`,
            height: `${rect.height + 8}px`,
          }}
        />
      )}

      <aside
        className={`tour-tooltip tour-tooltip--${placement} ${!rect || isNarrow ? 'tour-tooltip--docked' : ''}`}
        style={!isNarrow && rect ? tooltipStyle : undefined}
        role="region"
        aria-label="Interactive tutorial step"
      >
        <div className="tour-tooltip__meta">
          <span className="tour-tooltip__badge">{roundLabel}</span>
          <span className="tour-tooltip__count">
            Tip {stepIndex + 1}/{totalSteps}
          </span>
        </div>
        <h3 className="tour-tooltip__title">{step.title}</h3>
        <p className="tour-tooltip__body">{step.body}</p>
        <div className="tour-tooltip__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onExit}>
            Exit Tutorial
          </button>
          {!step.waitFor && (
            <button type="button" className="btn btn--primary btn--sm" onClick={onNextStep}>
              {stepIndex + 1 < totalSteps ? 'Next Tip →' : 'Try It'}
            </button>
          )}
          {step.waitFor === 'choose-yes' && (
            <span className="tour-tooltip__prompt">Action: Click YES above</span>
          )}
          {step.waitFor === 'submit-round' && (
            <span className="tour-tooltip__prompt">Action: Submit your answer</span>
          )}
        </div>
      </aside>
    </>
  );
}
