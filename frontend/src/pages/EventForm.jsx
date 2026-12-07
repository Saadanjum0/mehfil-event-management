import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { useAuth } from '../AuthContext'
import Field from '../components/Field'
import { ErrorMessage, Loading } from '../components/Status'
import { mediaPath } from '../utils'

const EMPTY = { title: '', category: '', description: '', venue: '', city: '', starts_at: '', price: '0', capacity: '50' }
const MAX_BANNER_BYTES = 2 * 1024 * 1024
const BANNER_TYPES = ['image/jpeg', 'image/png', 'image/webp']   // the same three the server accepts

// "2026-06-01T19:00:00+05:00" -> "2026-06-01T19:00", the format <input type="datetime-local"> needs
function toInputValue(iso) {
  const date = new Date(iso)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

// One form for both "create" (/organizer/events/new) and "edit" (/organizer/events/:id/edit).
export default function EventForm() {
  const { id } = useParams()
  const { user, toast } = useAuth()
  const navigate = useNavigate()
  const categories = useApi('/categories/')
  const existing = useApi(id ? `/events/${id}/` : null)

  const [form, setForm] = useState(EMPTY)
  const [banner, setBanner] = useState(null)       // newly chosen File
  const [preview, setPreview] = useState('')       // what the banner looks like
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)

  // editing: copy the saved event into the form once it has loaded
  useEffect(() => {
    const event = existing.data
    if (!event) return
    setForm({
      title: event.title, category: String(event.category), description: event.description, venue: event.venue,
      city: event.city, starts_at: toInputValue(event.starts_at), price: String(Number(event.price)),
      capacity: String(event.capacity),
    })
    setPreview(mediaPath(event.banner))
  }, [existing.data])

  // a preview of a newly chosen file is a browser-made "blob:" address; free it once it is replaced or the page closes
  useEffect(() => () => {
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])

  function handleChange(e) {
    const { name, value } = e.target
    // "old => ..." always starts from the latest state, even when the browser
    // autofills several fields at the same moment
    setForm((old) => ({ ...old, [name]: value }))
    setErrors((old) => ({ ...old, [name]: '' }))
  }

  function handleFile(e) {
    const file = e.target.files[0]
    if (!file) return
    let problem = ''
    if (!BANNER_TYPES.includes(file.type)) problem = 'Choose an image file (JPG, PNG or WebP).'
    else if (file.size > MAX_BANNER_BYTES) problem = 'The image must be smaller than 2 MB.'
    setErrors((old) => ({ ...old, banner: problem }))
    if (problem) {
      e.target.value = ''
      return
    }
    setBanner(file)
    setPreview(URL.createObjectURL(file))
  }

  function validate() {
    const found = {}
    if (form.title.trim().length < 3) found.title = 'Give the event a title (at least 3 characters).'
    if (!form.category) found.category = 'Choose a category.'
    if (form.description.trim().length < 20) found.description = 'Describe the event in at least 20 characters.'
    if (!form.venue.trim()) found.venue = 'Enter the venue.'
    if (!form.city.trim()) found.city = 'Enter the city.'
    if (!form.starts_at) found.starts_at = 'Choose a date and time.'
    else if (new Date(form.starts_at) <= new Date()) found.starts_at = 'The event must start in the future.'
    if (form.price === '' || Number.isNaN(Number(form.price)) || Number(form.price) < 0) found.price = 'Enter 0 for a free event, or a price.'
    if (!Number.isInteger(Number(form.capacity)) || Number(form.capacity) < 1) found.capacity = 'Enter a whole number of seats, at least 1.'
    return found
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    setFailure('')
    if (Object.keys(found).length) return

    // multipart form data, because the request can carry an image file
    const body = new FormData()
    for (const [name, value] of Object.entries(form)) body.append(name, typeof value === 'string' ? value.trim() : value)
    body.set('starts_at', new Date(form.starts_at).toISOString())
    if (banner) body.append('banner', banner)

    setSending(true)
    try {
      const saved = await api(id ? `/events/${id}/` : '/events/', { method: id ? 'PATCH' : 'POST', body })
      toast(id ? 'Event updated.' : 'Event published.', 'success')
      navigate(`/events/${saved.id}`)
    } catch (error) {
      setErrors(error.fields)
      setFailure(error.message)
    } finally {
      setSending(false)
    }
  }

  if (id && existing.error) return <section className="page narrow"><ErrorMessage error={existing.error} onRetry={existing.reload} /></section>
  if (id && !existing.data) return <Loading />
  if (id && existing.data.organizer !== user.id) {
    return (
      <section className="page narrow center">
        <h1>Not your event</h1>
        <p className="muted">You can only edit events that you created.</p>
        <Link className="btn" to="/organizer">
          Back to dashboard
        </Link>
      </section>
    )
  }

  return (
    <section className="page narrow wide">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>{id ? 'Edit event' : 'New event'}</h1>
        {failure && (
          <p className="alert alert-error" role="alert">
            {failure}
          </p>
        )}

        <Field label="Title" name="title" value={form.title} onChange={handleChange} error={errors.title} maxLength={120} />
        <Field label="Category" name="category" error={errors.category}>
          {(control) => (
            <select {...control} value={form.category} onChange={handleChange}>
              <option value="">Choose a category</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Description" name="description" error={errors.description}
               hint="What happens, who it is for and what is included.">
          {(control) => <textarea {...control} rows="5" value={form.description} onChange={handleChange} />}
        </Field>
        <div className="field-row">
          <Field label="Venue" name="venue" value={form.venue} onChange={handleChange} error={errors.venue} />
          <Field label="City" name="city" value={form.city} onChange={handleChange} error={errors.city} />
        </div>
        <Field label="Starts at" name="starts_at" type="datetime-local" value={form.starts_at}
               onChange={handleChange} error={errors.starts_at} />
        <div className="field-row">
          <Field label="Ticket price (Rs)" name="price" type="number" min="0" step="50" value={form.price}
                 onChange={handleChange} error={errors.price} hint="0 makes the event free." />
          <Field label="Capacity (seats)" name="capacity" type="number" min="1" value={form.capacity}
                 onChange={handleChange} error={errors.capacity} />
        </div>
        <Field label="Banner image" name="banner" type="file" accept={BANNER_TYPES.join(',')} onChange={handleFile}
               error={errors.banner} hint="Optional. JPG, PNG or WebP, up to 2 MB." />
        {preview && <img className="banner-preview" src={preview} alt="Banner preview" />}

        <div className="form-actions">
          <button className="btn" disabled={sending}>
            {sending ? 'Saving…' : id ? 'Save changes' : 'Publish event'}
          </button>
          <Link className="btn btn-outline" to="/organizer">
            Cancel
          </Link>
        </div>
      </form>
    </section>
  )
}
