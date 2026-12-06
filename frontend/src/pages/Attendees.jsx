import { Link, useParams } from 'react-router-dom'
import { useApi } from '../api'
import { Empty, ErrorMessage, Loading } from '../components/Status'
import { formatDate, formatMoney, formatShortDate } from '../utils'

export default function Attendees() {
  const { id } = useParams()
  const event = useApi(`/events/${id}/`)
  const bookings = useApi(`/events/${id}/attendees/`)

  const error = event.error || bookings.error
  if (error) {
    return (
      <section className="page narrow">
        <ErrorMessage error={error} onRetry={() => { event.reload(); bookings.reload() }} />
      </section>
    )
  }
  if (!event.data || !bookings.data) return <Loading />

  const confirmed = bookings.data.filter((booking) => booking.status === 'confirmed')
  const tickets = confirmed.reduce((sum, booking) => sum + booking.quantity, 0)
  const revenue = confirmed.reduce((sum, booking) => sum + Number(booking.total), 0)

  return (
    <section className="page">
      <p>
        <Link to="/organizer">← Back to dashboard</Link>
      </p>
      <h1>Attendees</h1>
      <p className="muted">
        {event.data.title} · {formatDate(event.data.starts_at)}
      </p>

      <div className="tiles">
        <div className="card tile">
          <p className="tile-label">Tickets sold</p>
          <p className="tile-value">
            {tickets} <small>of {event.data.capacity}</small>
          </p>
        </div>
        <div className="card tile">
          <p className="tile-label">Revenue</p>
          <p className="tile-value">{revenue ? formatMoney(revenue) : 'Rs 0'}</p>
        </div>
        <div className="card tile">
          <p className="tile-label">Bookings</p>
          <p className="tile-value">{confirmed.length}</p>
        </div>
      </div>

      {bookings.data.length === 0 ? (
        <Empty title="No bookings yet">
          <p className="muted">You get a live notification as soon as someone books.</p>
        </Empty>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th className="num">Tickets</th>
                <th className="num">Paid</th>
                <th>Code</th>
                <th>Booked</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.data.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.attendee_name}</td>
                  <td>{booking.attendee_email}</td>
                  <td className="num">{booking.quantity}</td>
                  <td className="num">{formatMoney(booking.total)}</td>
                  <td>{booking.code}</td>
                  <td>{formatShortDate(booking.created_at)}</td>
                  <td>
                    <span className={`pill ${booking.status === 'confirmed' ? 'pill-ok' : 'pill-off'}`}>
                      {booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
