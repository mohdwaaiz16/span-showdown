import { useEffect, useRef } from 'react';
import { GLOSSARY_TERMS } from '../logic/game.js';

/**
 * Slide-out right-hand drawer displaying plain-language definitions and small
 * examples for core linear algebra concepts: vector, scalar, linear combination,
 * span, and linear independence.
 */
export default function GlossaryDrawer({ open, onClose }) {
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
      className="glossary-drawer"
      aria-labelledby="glossary-title"
      closedby="any"
      onClose={handleClose}
    >
      <div className="glossary-drawer__sheet">
        <div className="glossary-drawer__header">
          <h2 id="glossary-title">Concept Glossary</h2>
          <button
            type="button"
            className="btn-icon"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            aria-label="Close Concept Glossary"
          >
            ✕
          </button>
        </div>

        <div className="glossary-drawer__content">
          <p className="glossary-drawer__intro">
            Quick reference for the five linear algebra ideas powering Span Showdown.
          </p>

          <dl className="glossary-list">
            {GLOSSARY_TERMS.map((item) => (
              <div key={item.term} className="glossary-card">
                <dt className="glossary-card__term">{item.term}</dt>
                <dd className="glossary-card__summary">{item.summary}</dd>
                <dd className="glossary-card__example">
                  <strong>Example:</strong> <code>{item.example}</code>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </dialog>
  );
}
