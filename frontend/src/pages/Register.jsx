import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, useApi } from '../api'
import Field from '../components/Field'
import { isEmail } from '../utils'

export default function Register() {
  const navigate = useNavigate()
  const categories = useApi('/categories/')
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', role: 'attendee', interests: [] })
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)

  function handleChange(e) {
    const { name, value } = e.target
    // "old => ..." always starts from the latest state, even when the browser
    // autofills several fields at the same moment
    setForm((old) => ({ ...old, [name]: value }))
    setErrors((old) => ({ ...old, [name]: '' }))
  }

  function toggleInterest(id) {
    const interests = form.interests.includes(id) ? form.interests.filter((i) => i !== id) : [...form.interests, id]
    setForm((old) => ({ ...old, interests }))
  }

  function validate() {
    const found = {}
    if (form.name.trim().length < 2) found.name = 'Enter your name.'
    if (!isEmail(form.email)) found.email = 'Enter a valid email address.'
    if (form.password.length < 8) found.password = 'Use at least 8 characters.'
    else if (/^\d+$/.test(form.password)) found.password = 'Use letters as well as numbers.'
    if (form.confirm !== form.password) found.confirm = 'The two passwords do not match.'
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
      const { confirm: _confirm, ...account } = form
      const result = await api('/auth/register/', { method: 'POST', body: { ...account, name: form.name.trim() } })
      // the next page tells the user to check their inbox
      navigate('/verify-email', { state: { email: form.email, ...result } })
    } catch (error) {
      setErrors(error.fields)
      setFailure(error.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="page narrow">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>Create your account</h1>
        {failure && (
          <p className="alert alert-error" role="alert">
            {failure}
          </p>
        )}
        <Field label="Full name" name="name" autoComplete="name" value={form.name} onChange={handleChange}
               error={errors.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" value={form.email}
               onChange={handleChange} error={errors.email} hint="We will send a verification link to this address." />
        <div className="field-row">
          <Field label="Password" name="password" type="password" autoComplete="new-password"
                 value={form.password} onChange={handleChange} error={errors.password} hint="At least 8 characters." />
          <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password"
                 value={form.confirm} onChange={handleChange} error={errors.confirm} />
        </div>

        <fieldset>
          <legend>I want to</legend>
          <div className="choice-row">
            <label className="choice">
              <input type="radio" name="role" value="attendee" checked={form.role === 'attendee'} onChange={handleChange} />
              <span>
                <strong>Attend events</strong>
                <small>Browse and book tickets</small>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="role" value="organizer" checked={form.role === 'organizer'} onChange={handleChange} />
              <span>
                <strong>Organize events</strong>
                <small>Publish events and sell tickets</small>
              </span>
            </label>
          </div>
        </fieldset>

        {categories.data && (
          <fieldset>
            <legend>What are you into? (optional)</legend>
            <p className="field-hint">We use this to recommend events to you.</p>
            <div className="chips">
              {categories.data.map((category) => (
                <label key={category.id} className="chip chip-check">
                  <input type="checkbox" name="interests" checked={form.interests.includes(category.id)}
                         onChange={() => toggleInterest(category.id)} />
                  {category.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <button className="btn" disabled={sending}>
          {sending ? 'Creating account…' : 'Sign up'}
        </button>
        <p className="muted small">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </section>
  )
}
