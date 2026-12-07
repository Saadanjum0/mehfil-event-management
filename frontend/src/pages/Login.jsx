import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import Field from '../components/Field'
import { isEmail } from '../utils'

export default function Login() {
  const { login, toast } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)   // ApiError from the server
  const [sending, setSending] = useState(false)

  function handleChange(e) {
    const { name, value } = e.target
    // "old => ..." always starts from the latest state, even when the browser
    // autofills several fields at the same moment
    setForm((old) => ({ ...old, [name]: value }))
    setErrors((old) => ({ ...old, [name]: '' }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const found = {}
    if (!isEmail(form.email)) found.email = 'Enter a valid email address.'
    if (!form.password) found.password = 'Enter your password.'
    setErrors(found)
    setFailure(null)
    if (Object.keys(found).length) return

    setSending(true)
    try {
      const user = await login(form.email.trim(), form.password)
      toast(`Welcome back, ${user.name}!`, 'success')
      // go back to the page that asked for a login, or to the user's home
      navigate(location.state?.from || (user.role === 'organizer' ? '/organizer' : '/'), { replace: true })
    } catch (error) {
      setFailure(error)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="page narrow">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>Log in</h1>
        {location.state?.from && <p className="alert">Please log in to continue.</p>}
        {failure && (
          <p className="alert alert-error" role="alert">
            {failure.message}{' '}
            {failure.code === 'email_not_verified' && (
              <Link to="/verify-email" state={{ email: form.email }}>
                Send the link again
              </Link>
            )}
          </p>
        )}
        <Field label="Email" name="email" type="email" autoComplete="email" value={form.email}
               onChange={handleChange} error={errors.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password"
               value={form.password} onChange={handleChange} error={errors.password} />
        <p className="small">
          <Link to="/reset-password">Forgot your password?</Link>
        </p>
        <button className="btn" disabled={sending}>
          {sending ? 'Logging in…' : 'Log in'}
        </button>
        <p className="muted small">
          No account yet? <Link to="/register">Sign up</Link>
        </p>
      </form>
    </section>
  )
}
