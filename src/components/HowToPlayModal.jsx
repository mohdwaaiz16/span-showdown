import { useEffect, useRef } from 'react';

/**
 * Native modal dialog explaining the goal of Span Showdown, a step-by-step round
 * walkthrough, and the scoring table. Opens on first visit and from the "?" button.
 */
export default function HowToPlayModal({ open, onClose, onStartTutorial }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without <dialog closedby="any">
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
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handleDown);
    dialog.addEventListener('pointerup', handleUp);
    return () => {
      dialog.removeEventListener('pointerdown', handleDown);
      dialog.removeEventListener('pointerup', handleUp);
    };
  }, []);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="how-to-play-title"
      closedby="any"
      onClose={handleClose}
    >
      <div className="modal-dialog__inner">
        <div className="modal-dialog__header">
          <h2 id="how-to-play-title">How to Play Span Showdown</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close How to Play dialog"
          >
            ✕
          </button>
        </div>

        <div className="modal-dialog__body">
          <section className="help-section">
            <h3>Goal of the Game</h3>
            <p>
              Each round deals you <strong>2 or 3 vector cards</strong> and a{' '}
              <strong>goal vector</strong>. Decide whether the goal lies inside the{' '}
              <strong>span</strong> of your cards (YES/NO). Survive all 10 rounds with your 3
              lives to win!
            </p>
          </section>

          <section className="help-section">
            <h3>Round Walkthrough</h3>
            <ol className="walkthrough-list">
              <li>
                <strong>Inspect the cards &amp; goal:</strong> Look at the coordinate grid and
                column vectors. Are the cards parallel (lying on one line) or pointing in different
                directions?
              </li>
              <li>
                <strong>Make your call (YES or NO):</strong> If no combination of the cards can hit
                the goal, click <strong>NO</strong>. If it can be reached, click{' '}
                <strong>YES</strong>.
              </li>
              <li>
                <strong>Prove YES with scalars:</strong> Enter multipliers{' '}
                <code>c₁, c₂</code> (and <code>c₃</code> for 3-card rounds) so{' '}
                <code>c₁·a + c₂·b = goal</code>, then click <strong>Check</strong>.
              </li>
              <li>
                <strong>Use Hints if stuck:</strong> Click <strong>Hint (−1 pt)</strong> for a
                staged clue—first checking whether the cards are parallel, then giving a starting
                scalar.
              </li>
            </ol>
          </section>

          <section className="help-section">
            <h3>Scoring Table</h3>
            <table className="scoring-table">
              <caption>Points earned or deducted per action across 10 rounds</caption>
              <thead>
                <tr>
                  <th scope="col">Action / Outcome</th>
                  <th scope="col">Points</th>
                  <th scope="col">Lives / Streak</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Correct NO</td>
                  <td className="score-pos">+1 pt</td>
                  <td>Streak +1</td>
                </tr>
                <tr>
                  <td>Correct YES (2 cards + right scalars)</td>
                  <td className="score-pos">+2 pts</td>
                  <td>Streak +1</td>
                </tr>
                <tr>
                  <td>Correct YES (3 cards + right scalars)</td>
                  <td className="score-pos">+3 pts</td>
                  <td>Streak +1</td>
                </tr>
                <tr>
                  <td>Wrong answer</td>
                  <td className="score-neg">−1 pt</td>
                  <td>−1 life, Streak reset</td>
                </tr>
                <tr>
                  <td>Hint stage used</td>
                  <td className="score-neg">−1 pt</td>
                  <td>No life lost</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>

        <div className="modal-dialog__footer">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              dialogRef.current?.close();
              onStartTutorial();
            }}
          >
            Start 3-Round Tutorial
          </button>
          <button
            type="button"
            className="btn btn--primary"
            autoFocus
            onClick={() => dialogRef.current?.close()}
          >
            Got It — Play
          </button>
        </div>
      </div>
    </dialog>
  );
}
