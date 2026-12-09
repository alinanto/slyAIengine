// Full-screen cover used for hidden-information handoffs and game over.
export function Overlay({ title, children, actionLabel, onAction, secondaryLabel, onSecondary }) {
  return (
    <div className="overlay">
      <div className="overlay-card">
        <h2>{title}</h2>
        {children}
        <div className="overlay-actions">
          {secondaryLabel && <button onClick={onSecondary}>{secondaryLabel}</button>}
          <button className="primary" onClick={onAction} autoFocus>{actionLabel}</button>
        </div>
      </div>
    </div>
  )
}
