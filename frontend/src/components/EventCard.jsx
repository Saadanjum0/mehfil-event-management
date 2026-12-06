import { Link } from 'react-router-dom'
import { formatDate, formatMoney, formatTime, mediaPath } from '../utils'

// The picture at the top of an event: the uploaded banner photo, or a plain
// placeholder with the category name when the organizer did not upload one.
export function Cover({ event, children }) {
  return (
    <div className="cover">
      {event.banner ? (
        <img src={mediaPath(event.banner)} alt="" loading="lazy" />
      ) : (
        <span className="cover-letter">{event.category_name}</span>
      )}
      {children}
    </div>
  )
}

export default function EventCard({ event }) {
  const soldOut = event.seats_left === 0

  return (
    <Link to={`/events/${event.id}`} className="card event-card">
      <Cover event={event}>
        {event.match !== undefined && <span className="chip chip-match">{event.match}% match</span>}
      </Cover>
      <div className="event-card-body">
        <p className="eyebrow">{event.category_name}</p>
        <h3>{event.title}</h3>
        <p className="muted small">
          {formatDate(event.starts_at)} · {formatTime(event.starts_at)}
        </p>
        <p className="muted small">
          {event.venue}, {event.city}
        </p>
        <p className="event-card-foot">
          <strong>{formatMoney(event.price)}</strong>
          <span className={soldOut || event.seats_left <= 10 ? 'seats-low' : 'muted'}>
            {soldOut ? 'Sold out' : `${event.seats_left} seats left`}
          </span>
        </p>
      </div>
    </Link>
  )
}
