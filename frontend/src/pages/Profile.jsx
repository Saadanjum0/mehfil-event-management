import { useState } from 'react'
import { api, useApi } from '../api'
import { useAuth } from '../AuthContext'
import Field from '../components/Field'

export default function Profile() {
  const { user, setUser, toast } = useAuth()
  const categories = useApi('/categories/')
  const [name, setName] = useState(user.name)
  const [interests, setInterests] = useState(user.interests)
  const [errors, setErrors] = useState({})
  const [sending, setSending] = useState(false)

  const toggle = (id) =>
    setInterests(interests.includes(id) ? interests.filter((i) => i !== id) : [...interests, id])

  async function handleSubmit(e) {
    e.preventDefault()
    if (name.trim().length < 2) return setErrors({ name: 'Enter your name.' })
    setErrors({})
    setSending(true)
    try {
      setUser(await api('/auth/me/', { method: 'PATCH', body: { name: name.trim(), interests } }))
      toast('Profile saved.', 'success')
    } catch (error) {
      setErrors(error.fields)
      toast(error.message, 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="page narrow">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>Your profile</h1>
        <dl className="facts">
          <div>
            <dt>Email</dt>
            <dd>
              {user.email} {user.email_verified && <span className="pill pill-ok">Verified</span>}
            </dd>
          </div>
          <div>
            <dt>Account type</dt>
            <dd>{user.role === 'organizer' ? 'Organizer' : 'Attendee'}</dd>
          </div>
        </dl>

        <Field label="Full name" name="name" value={name} error={errors.name}
               onChange={(e) => setName(e.target.value)} />

        {categories.data && (
          <fieldset>
            <legend>Interests</legend>
            <p className="field-hint">The recommender uses these, together with your bookings, to pick events for you.</p>
            <div className="chips">
              {categories.data.map((category) => (
                <label key={category.id} className="chip chip-check">
                  <input type="checkbox" name="interests" checked={interests.includes(category.id)} onChange={() => toggle(category.id)} />
                  {category.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <button className="btn" disabled={sending}>
          {sending ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </section>
  )
}
