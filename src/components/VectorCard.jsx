/**
 * Displays a vector card (a, b, c, or goal) in column-vector notation with neon
 * glow, staggered deal entrance animation, hover lift, and optional reveal flip.
 */
export default function VectorCard({
  label,
  vector,
  variant = 'card',
  scalarLabel = null,
  dealIndex = 0,
  revealed = false,
}) {
  return (
    <div
      className={`vector-card vector-card--${variant} ${revealed ? 'is-revealed' : ''}`}
      style={{ '--deal-delay': `${dealIndex * 70}ms` }}
    >
      <div className="vector-card__header">
        <span className="vector-card__badge">{label}</span>
        {scalarLabel !== null && (
          <span className="vector-card__scalar" aria-label={`Scalar ${scalarLabel}`}>
            × {scalarLabel}
          </span>
        )}
      </div>

      <div className="vector-bracket" aria-label={`${label} equals [${vector.join(', ')}]`}>
        <span className="vector-bracket__left" aria-hidden="true" />
        <div className="vector-bracket__values">
          {vector.map((value, idx) => (
            <span key={idx} className="vector-bracket__num">
              {value}
            </span>
          ))}
        </div>
        <span className="vector-bracket__right" aria-hidden="true" />
      </div>
    </div>
  );
}
