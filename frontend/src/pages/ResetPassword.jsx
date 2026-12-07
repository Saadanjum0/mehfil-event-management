import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../AuthContext'
import Field from '../components/Field'
import { isEmail } from '../utils'

// Two jobs:
//   /reset-password                      "Forgot password": ask for the email, send the link
//   /reset-password?uid=..&token=..      the link from the email: choose a new password
export default function ResetPassword() {
  const [params] = useSearchParams()
  const uid = params.get('uid')
  const token = params.get('token')
  return uid && token ? <NewPassword uid={uid} token={token} /> : <AskForLink />
}

function AskForLink() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [failure, setFailure] = useState('')
  const [sent, setSent] = useState(null)
  const [sending, setSending] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!isEmail(email)) return setError('Enter a valid email address.')
    setError('')
    setFailure('')
    setSending(true)
    try {
      setSent(await api('/auth/forgot-password/', { method: 'POST', body: { email: email.trim() } }))
    } catch (problem) {
      setFailure(problem.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="page narrow">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>Forgot your password?</h1>
        <p className="muted">Enter the email you signed up with and we will send you a link to choose a new password.</p>
        {failure && <p className="alert alert-error" role="alert">{failure}</p>}
        {sent && <p className="alert alert-success">{sent.detail}</p>}
        {sent?.dev_reset_url && (
          <p className="alert">
            <strong>Development mode:</strong> no mail server is configured, so the email was printed in the Django
            terminal. You can also <a href={sent.dev_reset_url}>open the reset link here</a>.
          </p>
        )}
        <Field label="Email" name="email" type="email" autoComplete="email" value={email} error={error}
               onChange={(e) => setEmail(e.target.value)} />
        <button className="btn" disabled={sending}>
          {sending ? 'Sending…' : sent ? 'Send the link again' : 'Send reset link'}
        </button>
        <p className="muted small">
          Remembered it? <Link to="/login">Log in</Link>
        </p>
      </form>
    </section>
  )
}

function NewPassword({ uid, token }) {
  const { startSession, toast } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)

  function handleChange(e) {
    const { name, value } = e.target
    setForm((old) => ({ ...old, [name]: value }))
    setErrors((old) => ({ ...old, [name]: '' }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const found = {}
    if (form.password.length < 8) found.password = 'Use at least 8 characters.'
    if (form.confirm !== form.password) found.confirm = 'The two passwords do not match.'
    setErrors(found)
    setFailure('')
    if (Object.keys(found).length) return

    setSending(true)
    try {
      const session = await api('/auth/reset-password/', { method: 'POST', body: { uid, token, password: form.password } })
      startSession(session)
      toast('Password changed. You are logged in.', 'success')
      navigate(session.user.role === 'organizer' ? '/organizer' : '/', { replace: true })
    } catch (problem) {
      setErrors(problem.fields)       // e.g. "This password is too common." from the server
      setFailure(problem.fields.password ? '' : problem.message)
      setSending(false)
    }
  }

  return (
    <section className="page narrow">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>Choose a new password</h1>
        {failure && (
          <p className="alert alert-error" role="alert">
            {failure} <Link to="/reset-password">Send a new link</Link>
          </p>
        )}
        <Field label="New password" name="password" type="password" autoComplete="new-password"
               value={form.password} onChange={handleChange} error={errors.password}
               hint="At least 8 characters, not too common and not only numbers." />
        <Field label="Repeat the new password" name="confirm" type="password" autoComplete="new-password"
               value={form.confirm} onChange={handleChange} error={errors.confirm} />
        <button className="btn" disabled={sending}>
          {sending ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </section>
  )
}
