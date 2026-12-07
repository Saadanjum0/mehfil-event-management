// Shared state for the whole app (React Context): the logged-in user,
// their notifications (pushed live from the server) and the pop-up toasts.
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'

const AuthContext = createContext(null)

export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(getToken()))   // true while a saved session is restored
  const [notifications, setNotifications] = useState([])
  const [unread, setUnread] = useState(0)
  const [toasts, setToasts] = useState([])

  const toast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((list) => [...list, { id, message, type }])
    setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), 5000)
  }, [])

  const clearSession = useCallback(() => {
    setToken(null)
    setUser(null)
    setNotifications([])
    setUnread(0)
  }, [])

  // Restore the session after a page refresh.
  useEffect(() => {
    if (!getToken()) return
    api('/auth/me/')
      .then(setUser)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  // api.js fires this event when the server rejects the saved token.
  useEffect(() => {
    window.addEventListener('mehfil:logout', clearSession)
    return () => window.removeEventListener('mehfil:logout', clearSession)
  }, [clearSession])

  // Real-time notifications: load the list, then keep one streaming request open
  // (Server-Sent Events read with fetch). The server writes a "data: {...}" block
  // for every new notification.
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    let retryTimer
    let lastId = null   // newest notification this browser already has

    async function listen() {
      try {
        if (lastId === null) {
          const saved = await api('/notifications/')
          setNotifications(saved.results)
          setUnread(saved.unread)
          lastId = Math.max(0, ...saved.results.map((item) => item.id))
        }

        const response = await fetch(`/api/notifications/stream/?after=${lastId}`, {
          headers: { Authorization: `Token ${getToken()}` },
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('stream refused')
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const blocks = buffer.split('\n\n')
          buffer = blocks.pop()   // the last piece may be incomplete, keep it for the next read
          for (const block of blocks) {
            if (!block.startsWith('data: ')) continue   // ": keep-alive" comments
            const item = JSON.parse(block.slice(6))
            lastId = item.id
            setNotifications((list) => [item, ...list].slice(0, 20))
            setUnread((count) => count + 1)
            toast(item.message)
          }
        }
      } catch {
        // connection dropped or server restarting: reconnect below
      }
      if (!controller.signal.aborted) retryTimer = setTimeout(listen, 3000)
    }

    listen()
    return () => {
      controller.abort()
      clearTimeout(retryTimer)
    }
  }, [userId, toast])

  function startSession({ token, user: account }) {
    setToken(token)
    setUser(account)
  }

  async function login(email, password) {
    const session = await api('/auth/login/', { method: 'POST', body: { email, password } })
    startSession(session)
    return session.user
  }

  function logout() {
    // the screen changes straight away; the server is told in the background
    api('/auth/logout/', { method: 'POST' }).catch(() => {})
    clearSession()
  }

  async function markNotificationsRead() {
    setUnread(0)
    await api('/notifications/read/', { method: 'POST' }).catch(() => {})
  }

  const value = {
    user, setUser, loading, login, logout, startSession,
    notifications, unread, markNotificationsRead, toast,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast-${item.type}`}>
            {item.message}
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  )
}
