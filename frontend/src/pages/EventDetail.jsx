import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { useAuth } from '../AuthContext'
import { Cover } from '../components/EventCard'
import Field from '../components/Field'
import { ErrorMessage, Loading } from '../components/Status'
import { expiryOk, formatDate, formatMoney, formatTime, luhnOk } from '../utils'

export default function EventDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const { data: event, error, loading, reload } = useApi(`/events/${id}/`)

  const title = event?.title
  useEffect(() => {
    if (title) document.title = `${title} - Mehfil`
  }, [title])

  if (loading && !event) return <Loading />
  if (error) {
    return (
      <section className="page narrow">
        {error.status === 404 ? (
          <div className="status">
            <p className="status-title">Event not found</p>
            <p className="muted">It may have been removed by the organizer.</p>
            <Link className="btn" to="/events">
              Browse events
            </Link>
          </div>
        ) : (
          <ErrorMessage error={error} onRetry={reload} />
        )}
      </section>
    )
  }

  const isOwner = user?.id === event.organizer
  const isPast = new Date(event.starts_at) <= new Date()
  const soldPercent = Math.round((event.tickets_sold / event.capacity) * 100)

  return (
    <section className="page">
      <Cover event={event} />
      <div className="detail">
        <article>
          <p className="eyebrow">{event.category_name}</p>
          <h1>{event.title}</h1>
          {event.is_cancelled && <p className="alert alert-error">This event has been cancelled by the organizer.</p>}
          <dl className="facts">
            <div>
              <dt>Date and time</dt>
              <dd>
                {formatDate(event.starts_at)} · {formatTime(event.starts_at)}
              </dd>
            </div>
            <div>
              <dt>Venue</dt>
              <dd>
                {event.venue}, {event.city}
              </dd>
            </div>
            <div>
              <dt>Organizer</dt>
              <dd>{event.organizer_name}</dd>
            </div>
          </dl>
          <h2>About this event</h2>
          <p className="description">{event.description}</p>
        </article>

        <aside className="card panel">
          <p className="price">{formatMoney(event.price)}</p>
          <div className="meter" role="img" aria-label={`${soldPercent}% of seats booked`}>
            <span style={{ width: `${soldPercent}%` }} />
          </div>
          <p className="muted small">
            {event.seats_left} of {event.capacity} seats left
          </p>

          {isOwner ? (
            <div className="stack">
              <p className="muted">This is your event.</p>
              <Link className="btn" to={`/organizer/events/${event.id}/edit`}>
                Edit event
              </Link>
              <Link className="btn btn-outline" to={`/organizer/events/${event.id}/attendees`}>
                View attendees
              </Link>
            </div>
          ) : event.is_cancelled || isPast ? (
            <p className="muted">Booking is closed for this event.</p>
          ) : event.seats_left === 0 ? (
            <p className="alert alert-error">Sold out.</p>
          ) : user ? (
            <BookingForm event={event} onBooked={reload} />
          ) : (
            <LoginPrompt />
          )}
        </aside>
      </div>
    </section>
  )
}

function LoginPrompt() {
  const location = useLocation()
  return (
    <div className="stack">
      <Link className="btn" to="/login" state={{ from: location.pathname }}>
        Log in to book
      </Link>
      <p className="muted small">
        New here? <Link to="/register">Create an account</Link>
      </p>
    </div>
  )
}

function BookingForm({ event, onBooked }) {
  const { toast } = useAuth()
  const isPaid = Number(event.price) > 0
  const maxQuantity = Math.min(10, event.seats_left)
  const [form, setForm] = useState({ quantity: '1', card_number: '', card_expiry: '', card_cvc: '' })
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)
  const [booking, setBooking] = useState(null)   // set after a successful booking

  const total = Number(event.price) * (Number(form.quantity) || 0)

  function handleChange(e) {
    let { name, value } = e.target
    // format as the user types: "4242 4242 4242 4242" and "12/30"
    if (name === 'card_number') value = value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})(?=.)/g, '$1 ')
    if (name === 'card_expiry') value = value.replace(/\D/g, '').slice(0, 4).replace(/^(\d{2})(?=\d)/, '$1/')
    if (name === 'card_cvc') value = value.replace(/\D/g, '').slice(0, 4)
    setForm((old) => ({ ...old, [name]: value }))
    setErrors((old) => ({ ...old, [name]: '' }))
  }

  function validate() {
    const found = {}
    const quantity = Number(form.quantity)
    if (!Number.isInteger(quantity) || quantity < 1) found.quantity = 'Enter how many tickets you need.'
    else if (quantity > maxQuantity) found.quantity = `You can book up to ${maxQuantity} tickets.`
    if (isPaid) {
      if (!luhnOk(form.card_number)) found.card_number = 'Enter a valid card number.'
      if (!expiryOk(form.card_expiry)) found.card_expiry = 'Use MM/YY, not in the past.'
      if (!/^\d{3,4}$/.test(form.card_cvc)) found.card_cvc = '3 or 4 digits.'
    }
    return found
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    setFailure('')
    if (Object.keys(found).length) return

    setSending(true)
    try {
      const body = { event: event.id, quantity: Number(form.quantity) }
      if (isPaid) Object.assign(body, { card_number: form.card_number, card_expiry: form.card_expiry, card_cvc: form.card_cvc })
      setBooking(await api('/bookings/', { method: 'POST', body }))
      onBooked()
    } catch (error) {
      setErrors(error.fields)
      setFailure(error.status === 402 ? `Payment failed: ${error.message}` : error.message)
      if (error.status === 0) toast(error.message, 'error')
    } finally {
      setSending(false)
    }
  }

  if (booking) {
    return (
      <div className="stack" role="status">
        <p className="alert alert-success">
          You are going! {booking.quantity} ticket{booking.quantity > 1 ? 's' : ''} booked.
        </p>
        <p className="muted small">Booking code</p>
        <p className="code">{booking.code}</p>
        <Link className="btn" to="/bookings">
          View my bookings
        </Link>
        <button className="btn btn-outline" onClick={() => setBooking(null)}>
          Book more
        </button>
      </div>
    )
  }

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <Field label="Tickets" name="quantity" type="number" min="1" max={maxQuantity} value={form.quantity}
             onChange={handleChange} error={errors.quantity} />
      {isPaid && (
        <>
          <Field label="Card number" name="card_number" inputMode="numeric" autoComplete="cc-number"
                 placeholder="4242 4242 4242 4242" value={form.card_number} onChange={handleChange}
                 error={errors.card_number} />
          <div className="field-row">
            <Field label="Expiry" name="card_expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY"
                   value={form.card_expiry} onChange={handleChange} error={errors.card_expiry} />
            <Field label="CVC" name="card_cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="123"
                   value={form.card_cvc} onChange={handleChange} error={errors.card_cvc} />
          </div>
          <p className="field-hint">
            Sandbox payment, no real money moves. Test card 4242 4242 4242 4242 is approved and 4000 0000 0000 0002 is
            declined. Use any future expiry and any CVC.
          </p>
        </>
      )}
      {failure && (
        <p className="alert alert-error" role="alert">
          {failure}
        </p>
      )}
      <button className="btn" disabled={sending}>
        {sending ? 'Processing…' : isPaid ? `Pay ${formatMoney(total)}` : 'Reserve free seat'}
      </button>
    </form>
  )
}
