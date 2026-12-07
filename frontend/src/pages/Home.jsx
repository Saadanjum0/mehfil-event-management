import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApi } from '../api'
import { useAuth } from '../AuthContext'
import EventCard from '../components/EventCard'
import { ErrorMessage, Loading } from '../components/Status'

export default function Home() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const categories = useApi('/categories/')
  const upcoming = useApi('/events/?ordering=starts_at')
  const recommended = useApi(user ? '/events/recommended/' : null)   // AI picks, only when logged in

  function handleSearch(event) {
    event.preventDefault()
    navigate(`/events?search=${encodeURIComponent(search.trim())}`)
  }

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <p className="eyebrow">Concerts · Meetups · Food · Workshops</p>
          <h1>Find your next mehfil.</h1>
          <p className="hero-text">
            Discover what is happening in Lahore, Islamabad and Karachi, and book your seat in under a minute.
          </p>
          <form className="hero-search" onSubmit={handleSearch} role="search">
            <input type="search" name="search" value={search} onChange={(e) => setSearch(e.target.value)}
                   placeholder="Search events, venues or cities" aria-label="Search events" />
            <button className="btn">Search</button>
          </form>
          <div className="chips">
            {categories.data?.map((category) => (
              <Link key={category.id} to={`/events?category=${category.id}`} className="chip">
                {category.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {user && recommended.data?.results.length > 0 && (
        <section className="page section">
          <div className="section-head">
            <div>
              <h2>{recommended.data.personalised ? 'Recommended for you' : 'Popular right now'}</h2>
              <p className="muted">
                {recommended.data.personalised
                  ? 'Picked by our recommender from your interests and the events you booked.'
                  : 'Book an event or choose interests in your profile to get personal picks.'}
              </p>
            </div>
            <Link to="/profile" className="btn btn-outline btn-small">
              Edit interests
            </Link>
          </div>
          <div className="grid">
            {recommended.data.results.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}

      <section className="page section">
        <div className="section-head">
          <div>
            <h2>Upcoming events</h2>
            <p className="muted">The next events on the calendar.</p>
          </div>
          <Link to="/events" className="btn btn-outline btn-small">
            See all events
          </Link>
        </div>
        {upcoming.loading && !upcoming.data && <Loading />}
        {upcoming.error && <ErrorMessage error={upcoming.error} onRetry={upcoming.reload} />}
        {upcoming.data && (
          <div className="grid">
            {upcoming.data.results.slice(0, 6).map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>

      {user?.role !== 'organizer' && (
        <section className="page section">
          <div className="callout">
            <div>
              <h2>Hosting something?</h2>
              <p>Publish your event, sell tickets and follow your sales live on the organizer dashboard.</p>
            </div>
            <Link to="/register" className="btn btn-light">
              Become an organizer
            </Link>
          </div>
        </section>
      )}
    </>
  )
}
