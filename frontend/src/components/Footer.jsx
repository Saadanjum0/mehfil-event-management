import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext'

const YEAR = new Date().getFullYear()

export default function Footer() {
  const { user } = useAuth()

  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <p className="brand">Mehfil</p>
          <p className="muted small">Discover events, book tickets, host your own.</p>
        </div>
        <nav aria-label="Footer">
          <Link to="/events">Browse events</Link>
          {user ? (
            <>
              <Link to="/bookings">My bookings</Link>
              <Link to="/profile">Profile</Link>
            </>
          ) : (
            <>
              <Link to="/register">Become an organizer</Link>
              <Link to="/login">Log in</Link>
            </>
          )}
        </nav>
        <p className="muted small">CSCS342 Web Application Development · Course project · {YEAR}</p>
      </div>
    </footer>
  )
}
