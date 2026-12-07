import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, useApi } from '../api'
import { useAuth } from '../AuthContext'
import { Empty, ErrorMessage, Loading } from '../components/Status'
import { formatDate, formatMoney, formatTime } from '../utils'

export default function MyBookings() {
  const { toast, notifications } = useAuth()
  const { data: bookings, error, loading, reload } = useApi('/bookings/')
  const [busyId, setBusyId] = useState(null)

  // Real time: a new notification can mean the organizer changed or cancelled an event,
  // so refresh the list.
  const latestNotification = notifications[0]?.id
  useEffect(() => {
    if (latestNotification) reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestNotification])

  async function cancel(booking) {
    if (!window.confirm(`Cancel your booking for "${booking.event.title}"?`)) return
    setBusyId(booking.id)
    try {
      await api(`/bookings/${booking.id}/cancel/`, { method: 'POST' })
      toast('Booking cancelled.', 'success')
      reload()
    } catch (problem) {
      toast(problem.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="page">
      <h1>My bookings</h1>
      {loading && !bookings && <Loading />}
      {error && <ErrorMessage error={error} onRetry={reload} />}
      {bookings?.length === 0 && (
        <Empty title="No bookings yet">
          <p className="muted">When you book an event, your ticket shows up here.</p>
          <Link className="btn" to="/events">
            Browse events
          </Link>
        </Empty>
      )}

      <div className="tickets">
        {bookings?.map((booking) => {
          const upcoming = new Date(booking.event.starts_at) > new Date()
          const active = booking.status === 'confirmed'
          return (
            <article key={booking.id} className={`card ticket${active ? '' : ' ticket-cancelled'}`}>
              <div className="ticket-main">
                <p className="eyebrow">{booking.event.category_name}</p>
                <h2>
                  <Link to={`/events/${booking.event.id}`}>{booking.event.title}</Link>
                </h2>
                <p className="muted">
                  {formatDate(booking.event.starts_at)} · {formatTime(booking.event.starts_at)}
                </p>
                <p className="muted">
                  {booking.event.venue}, {booking.event.city}
                </p>
                <p>
                  {booking.quantity} ticket{booking.quantity > 1 ? 's' : ''} · {formatMoney(booking.total)}
                  {booking.card_last4 && <span className="muted"> · card ending {booking.card_last4}</span>}
                </p>
              </div>
              <div className="ticket-stub">
                <span className={`pill ${active ? 'pill-ok' : 'pill-off'}`}>{active ? 'Confirmed' : 'Cancelled'}</span>
                <p className="code">{booking.code}</p>
                {active && upcoming && (
                  <button className="btn btn-outline btn-small" disabled={busyId === booking.id}
                          onClick={() => cancel(booking)}>
                    {busyId === booking.id ? 'Cancelling…' : 'Cancel booking'}
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
