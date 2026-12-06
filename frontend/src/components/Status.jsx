// The three "nothing to show yet" states every page needs.

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="status" role="status">
      <span className="spinner" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorMessage({ error, onRetry }) {
  return (
    <div className="status" role="alert">
      <p className="status-title">We could not load this</p>
      <p className="muted">{error.message}</p>
      {onRetry && (
        <button className="btn btn-outline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function Empty({ title, children }) {
  return (
    <div className="status">
      <p className="status-title">{title}</p>
      {children}
    </div>
  )
}
