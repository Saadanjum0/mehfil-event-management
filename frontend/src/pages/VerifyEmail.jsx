import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../AuthContext'
import Field from '../components/Field'
import { Loading } from '../components/Status'
import { isEmail } from '../utils'

// Two jobs:
//   /verify-email?token=...  the link from the email: confirm the token and log the user in
//   /verify-email            "check your inbox" screen shown right after signing up
export default function VerifyEmail() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const { state } = useLocation()   // { email, detail, dev_verify_url } passed from the sign-up page
  const { startSession, toast } = useAuth()
  const navigate = useNavigate()

  const [failure, setFailure] = useState('')
  const [email, setEmail] = useState(state?.email || '')
  const [emailError, setEmailError] = useState('')
  const [sent, setSent] = useState(state?.detail ? state : null)   // answer from register / resend
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!token) return
    let ignore = false
    api('/auth/verify-email/', { method: 'POST', body: { token } })
      .then((session) => {
        if (ignore) return
        startSession(session)
        toast('Email verified. Welcome to Mehfil!', 'success')
        navigate(session.user.role === 'organizer' ? '/organizer' : '/', { replace: true })
      })
      .catch((error) => !ignore && setFailure(error.message))
    return () => {
      ignore = true
    }
    // run once per token
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function handleResend(e) {
    e.preventDefault()
    if (!isEmail(email)) return setEmailError('Enter a valid email address.')
    setEmailError('')
    setSending(true)
    try {
      setSent(await api('/auth/resend-verification/', { method: 'POST', body: { email: email.trim() } }))
      setFailure('')
    } catch (error) {
      setFailure(error.message)
    } finally {
      setSending(false)
    }
  }

  if (token && !failure) return <Loading label="Verifying your email…" />

  return (
    <section className="page narrow">
      <div className="card form">
        <h1>{failure && token ? 'Link not valid' : 'Check your inbox'}</h1>
        {failure && (
          <p className="alert alert-error" role="alert">
            {failure}
          </p>
        )}
        {sent && <p className="alert alert-success">{sent.detail}</p>}
        {sent?.dev_verify_url && (
          <p className="alert">
            <strong>Development mode:</strong> no mail server is configured, so the email was printed in the Django
            terminal. You can also <a href={sent.dev_verify_url}>open the verification link here</a>.
          </p>
        )}
        <p className="muted">
          You need to confirm your email address before you can log in. The link works for 48 hours.
        </p>

        <form className="stack" onSubmit={handleResend} noValidate>
          <Field label="Email" name="email" type="email" value={email} error={emailError}
                 onChange={(e) => setEmail(e.target.value)} />
          <button className="btn btn-outline" disabled={sending}>
            {sending ? 'Sending…' : 'Resend verification email'}
          </button>
        </form>
        <p className="muted small">
          Already verified? <Link to="/login">Log in</Link>
        </p>
      </div>
    </section>
  )
}
