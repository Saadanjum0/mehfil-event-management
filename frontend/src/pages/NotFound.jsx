import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section className="page narrow center">
      <p className="eyebrow">Error 404</p>
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <Link className="btn" to="/">
        Back to home
      </Link>
    </section>
  )
}
