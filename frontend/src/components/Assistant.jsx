// Chat box for logged-in users: "what should I do?", "which event suits me?".
// The conversation lives here in the browser and is sent along with every question.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../AuthContext'

const STARTERS = ['Which event suits me best?', 'What can I do this weekend?', 'Anything under Rs 1,000?']

export default function Assistant() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])   // { role: 'user' | 'assistant', content, events? }
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const log = useRef(null)

  // A different person logged in (or out): their conversation is not shown to the next one.
  useEffect(() => {
    setMessages([])
    setOpen(false)
    setError('')
  }, [user?.id])

  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight)   // keep the newest message in view
  }, [messages, busy, error, open])

  if (!user) return null

  async function ask(question) {
    question = question.trim()
    if (!question || busy) return
    const history = [...messages, { role: 'user', content: question }]
    setMessages(history)
    setText('')
    setError('')
    setBusy(true)
    try {
      // The last 11 messages always start with one of the user's, as the API expects.
      const recent = history.slice(-11).map(({ role, content }) => ({ role, content }))
      const answer = await api('/assistant/', { method: 'POST', body: { messages: recent } })
      setMessages([...history, { role: 'assistant', content: answer.reply, events: answer.events }])
    } catch (problem) {
      setError(problem.status === 429
        ? 'That is a lot of questions. Please try again in a while.'
        : problem.fields.messages || problem.message)
      setMessages(messages)   // take the unanswered question back out ...
      setText(question)       // ... and put it in the box so it can be sent again
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="assistant">
      {open && (
        <section className="assistant-panel" aria-label="Event assistant"
          onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}>
          <header>
            <div>
              <strong>Event assistant</strong>
              <span className="muted small">Knows the events here and your bookings</span>
            </div>
            <button type="button" className="assistant-close" aria-label="Close the assistant"
              onClick={() => setOpen(false)}>
              &times;
            </button>
          </header>

          <div className="assistant-log" ref={log} role="log" aria-live="polite">
            <p className="assistant-msg">
              Hi {user.name.split(' ')[0]}. Ask me what to do, or which event would suit you.
            </p>
            {messages.length === 0 && (
              <div className="chips">
                {STARTERS.map((starter) => (
                  <button type="button" className="chip" key={starter} onClick={() => ask(starter)}>
                    {starter}
                  </button>
                ))}
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`assistant-msg ${message.role === 'user' ? 'mine' : ''}`}>
                {message.content}
                {message.events?.length > 0 && (
                  <div className="assistant-links">
                    {message.events.map((event) => (
                      <Link key={event.id} to={`/events/${event.id}`}>
                        Open {event.title}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="assistant-msg muted">Thinking&hellip;</p>}
            {error && <p className="assistant-error" role="alert">{error}</p>}
          </div>

          <form onSubmit={(event) => { event.preventDefault(); ask(text) }}>
            <input aria-label="Your question" placeholder="Ask about events" maxLength={500} autoFocus
              value={text} onChange={(event) => setText(event.target.value)} />
            <button className="btn btn-small" disabled={busy || !text.trim()}>Send</button>
          </form>
        </section>
      )}
      <button type="button" className="btn assistant-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close assistant' : 'Ask the assistant'}
      </button>
    </div>
  )
}
