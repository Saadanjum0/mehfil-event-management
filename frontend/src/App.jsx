import { Component, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import Assistant from './components/Assistant'
import Footer from './components/Footer'
import Navbar from './components/Navbar'
import { Loading } from './components/Status'
import Attendees from './pages/Attendees'
import Dashboard from './pages/Dashboard'
import EventDetail from './pages/EventDetail'
import EventForm from './pages/EventForm'
import Events from './pages/Events'
import Home from './pages/Home'
import Login from './pages/Login'
import MyBookings from './pages/MyBookings'
import NotFound from './pages/NotFound'
import Profile from './pages/Profile'
import Register from './pages/Register'
import ResetPassword from './pages/ResetPassword'
import VerifyEmail from './pages/VerifyEmail'

// Catches errors thrown while rendering a page, so one bug cannot blank the whole app.
class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="page narrow center">
        <h1>Something went wrong</h1>
        <p className="muted">This page hit an unexpected error. Reloading usually fixes it.</p>
        <button className="btn" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </section>
    )
  }
}

// What the browser tab (and a screen reader) calls each page.
const TITLES = {
  '/': 'Events and tickets', '/events': 'Browse events', '/login': 'Log in', '/register': 'Sign up',
  '/verify-email': 'Verify your email', '/reset-password': 'Reset password','/bookings': 'My bookings', '/profile': 'Profile',
  '/organizer': 'Dashboard', '/organizer/events/new': 'New event',
}

function pageTitle(pathname) {
  if (TITLES[pathname]) return TITLES[pathname]
  if (/^\/organizer\/events\/\d+\/edit$/.test(pathname)) return 'Edit event'
  if (/^\/organizer\/events\/\d+\/attendees$/.test(pathname)) return 'Attendees'
  if (/^\/events\/\d+$/.test(pathname)) return 'Event'    // EventDetail swaps in the event's own title
  return 'Page not found'
}

// Route guard: only logged-in users (optionally with one role) may see the page.
function Protected({ role, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (role && user.role !== role) {
    return (
      <section className="page narrow center">
        <h1>Organizers only</h1>
        <p className="muted">This page is for event organizers. Your account is an attendee account.</p>
        <Link className="btn" to="/events">
          Browse events
        </Link>
      </section>
    )
  }
  return children
}

export default function App() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = `${pageTitle(pathname)} - Mehfil`
  }, [pathname])

  return (
    <>
      <Navbar />
      <main>
        <ErrorBoundary key={pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/events" element={<Events />} />
            <Route path="/events/:id" element={<EventDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/bookings" element={<Protected><MyBookings /></Protected>} />
            <Route path="/profile" element={<Protected><Profile /></Protected>} />
            <Route path="/organizer" element={<Protected role="organizer"><Dashboard /></Protected>} />
            <Route path="/organizer/events/new" element={<Protected role="organizer"><EventForm /></Protected>} />
            <Route path="/organizer/events/:id/edit" element={<Protected role="organizer"><EventForm /></Protected>} />
            <Route path="/organizer/events/:id/attendees" element={<Protected role="organizer"><Attendees /></Protected>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </main>
      <Footer />
      <Assistant />
    </>
  )
}
