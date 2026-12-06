import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api, useApi } from '../api'
import { useAuth } from '../AuthContext'
import { BarList, RevenueChart } from '../components/Charts'
import { Empty, ErrorMessage, Loading } from '../components/Status'
import { formatDate, formatMoney, timeAgo } from '../utils'

export default function Dashboard() {
  const { user, toast, notifications } = useAuth()
  const stats = useApi('/dashboard/')
  const events = useApi('/events/mine/')

  function reloadAll() {
    stats.reload()
    events.reload()
  }

  // Real time: a new notification usually means a new sale, so refresh the numbers.
  const latestNotification = notifications[0]?.id
  useEffect(() => {
    if (latestNotification) reloadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestNotification])

  // Runs one organizer action (cancel / delete), then refreshes the numbers.
  async function run(question, request, done) {
    if (!window.confirm(question)) return
    try {
      await request()
      toast(done, 'success')
      reloadAll()
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  const cancelEvent = (event) =>
    run(`Cancel "${event.title}"? Everyone who booked is notified and refunded.`,
        () => api(`/events/${event.id}/cancel/`, { method: 'POST' }), 'Event cancelled.')

  const deleteEvent = (event) =>
    run(`Delete "${event.title}" for good?`, () => api(`/events/${event.id}/`, { method: 'DELETE' }), 'Event deleted.')

  const error = stats.error || events.error
  if (error) return <section className="page"><ErrorMessage error={error} onRetry={reloadAll} /></section>
  if (!stats.data || !events.data) return <Loading />

  const { totals, daily, by_event: byEvent, by_category: byCategory, recent } = stats.data
  const refreshing = stats.loading || events.loading

  return (
    <section className={`page${refreshing ? ' refreshing' : ''}`}>
      <div className="section-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Hello {user.name}, here is how your events are doing.</p>
        </div>
        <Link className="btn" to="/organizer/events/new">
          New event
        </Link>
      </div>

      <div className="tiles">
        <div className="card tile">
          <p className="tile-label">Revenue</p>
          <p className="tile-value">{totals.revenue ? formatMoney(totals.revenue) : 'Rs 0'}</p>
        </div>
        <div className="card tile">
          <p className="tile-label">Tickets sold</p>
          <p className="tile-value">{totals.tickets}</p>
        </div>
        <div className="card tile">
          <p className="tile-label">Upcoming events</p>
          <p className="tile-value">{totals.upcoming}</p>
        </div>
        <div className="card tile">
          <p className="tile-label">All events</p>
          <p className="tile-value">{totals.events}</p>
        </div>
      </div>

      <div className="card chart-card">
        <h2>Revenue per day</h2>
        <p className="muted small">Confirmed bookings, last 14 days, in rupees</p>
        <RevenueChart data={daily} />
      </div>

      <div className="chart-pair">
        <div className="card chart-card">
          <h2>Tickets sold by event</h2>
          <p className="muted small">Your top events</p>
          {byEvent.length ? (
            <BarList unit="tickets" items={byEvent.map((item) => ({
              label: item.title,
              value: item.tickets,
              note: `${Math.round((item.tickets / item.capacity) * 100)}% of ${item.capacity} seats`,
            }))} />
          ) : (
            <p className="muted">No events yet.</p>
          )}
        </div>
        <div className="card chart-card">
          <h2>Tickets sold by category</h2>
          <p className="muted small">What your audience books</p>
          {byCategory.length ? (
            <BarList unit="tickets" items={byCategory.map((item) => ({ label: item.name, value: item.tickets }))} />
          ) : (
            <p className="muted">No sales yet.</p>
          )}
        </div>
      </div>

      <h2>Your events</h2>
      {events.data.length === 0 ? (
        <Empty title="You have not created an event yet">
          <Link className="btn" to="/organizer/events/new">
            Create your first event
          </Link>
        </Empty>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Date</th>
                <th className="num">Sold</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.data.map((event) => {
                const past = new Date(event.starts_at) <= new Date()
                return (
                  <tr key={event.id}>
                    <td>
                      <Link to={`/events/${event.id}`}>{event.title}</Link>
                    </td>
                    <td>{formatDate(event.starts_at)}</td>
                    <td className="num">
                      {event.tickets_sold} / {event.capacity}
                    </td>
                    <td>
                      <span className={`pill ${event.is_cancelled || past ? 'pill-off' : 'pill-ok'}`}>
                        {event.is_cancelled ? 'Cancelled' : past ? 'Finished' : 'On sale'}
                      </span>
                    </td>
                    <td className="actions">
                      <Link to={`/organizer/events/${event.id}/attendees`}>Attendees</Link>
                      {!event.is_cancelled && !past && (
                        <>
                          <Link to={`/organizer/events/${event.id}/edit`}>Edit</Link>
                          <button className="link-button" onClick={() => cancelEvent(event)}>
                            Cancel event
                          </button>
                        </>
                      )}
                      <button className="link-button danger" onClick={() => deleteEvent(event)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2>Recent bookings</h2>
      {recent.length === 0 ? (
        <p className="muted">Bookings appear here as soon as someone buys a ticket.</p>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Attendee</th>
                <th>Event</th>
                <th className="num">Tickets</th>
                <th className="num">Paid</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.attendee_name}</td>
                  <td>{booking.event.title}</td>
                  <td className="num">{booking.quantity}</td>
                  <td className="num">{formatMoney(booking.total)}</td>
                  <td>{timeAgo(booking.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
