import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { timeAgo } from '../utils'

export default function Navbar() {
  const { user, logout, notifications, unread, markNotificationsRead, toast } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)   // mobile menu
  const [bellOpen, setBellOpen] = useState(false)   // notification list
  const navigate = useNavigate()

  // keyboard: Escape closes the notification list and the mobile menu
  useEffect(() => {
    function onKey(e) {
      if (e.key !== 'Escape') return
      setBellOpen(false)
      setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  function toggleBell() {
    if (!bellOpen && unread > 0) markNotificationsRead()
    setBellOpen(!bellOpen)
    setMenuOpen(false)
  }

  function handleLogout() {
    logout()
    toast('You have been logged out.')
    navigate('/login')
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
          Mehfil
        </Link>

        {/* clicking any link inside closes the mobile menu */}
        <nav className={`nav-links${menuOpen ? ' open' : ''}`} onClick={() => setMenuOpen(false)}>
          <NavLink to="/events">Events</NavLink>
          {user && <NavLink to="/bookings">My bookings</NavLink>}
          {user?.role === 'organizer' && <NavLink to="/organizer">Dashboard</NavLink>}
          <span className="nav-spacer" />
          {user ? (
            <>
              <NavLink to="/profile">{user.name}</NavLink>
              <button className="link-button" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="btn btn-small">
                Sign up
              </Link>
            </>
          )}
        </nav>

        {user && (
          <div className="bell-wrap">
            <button className="icon-button" onClick={toggleBell} aria-expanded={bellOpen}
                    aria-label={`Notifications, ${unread} unread`}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"
                   strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unread > 0 && <span className="badge-count">{unread > 9 ? '9+' : unread}</span>}
            </button>
            {bellOpen && (
              <>
                <button className="backdrop" aria-label="Close notifications" onClick={() => setBellOpen(false)} />
                <div className="dropdown" onClick={() => setBellOpen(false)}>
                  <p className="dropdown-title">Notifications</p>
                  {notifications.length === 0 && <p className="dropdown-empty">Nothing yet. Updates appear here live.</p>}
                  {notifications.map((item) => (
                    <Link key={item.id} to={item.link || '/'} className={`dropdown-item${item.is_read ? '' : ' unread'}`}>
                      {item.message}
                      <span className="muted small">{timeAgo(item.created_at)}</span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <button className="icon-button menu-toggle" onClick={() => { setMenuOpen(!menuOpen); setBellOpen(false) }}
                aria-expanded={menuOpen} aria-label="Menu">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2"
               strokeLinecap="round" aria-hidden="true">
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
    </header>
  )
}
