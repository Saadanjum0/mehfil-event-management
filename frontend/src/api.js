// Every call to the Django REST API goes through this file (Fetch API).
import { useEffect, useState } from 'react'

const TOKEN_KEY = 'mehfil_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)

// One error shape for the whole app:
//   message - a sentence that can be shown to the user
//   fields  - { fieldName: 'what is wrong' } for form validation errors
//   status  - HTTP status (0 when the server could not be reached)
//   code    - optional machine-readable code from the API
export class ApiError extends Error {
  constructor(message, status, fields = {}, code = '') {
    super(message)
    this.status = status
    this.fields = fields
    this.code = code
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = getToken()
  const isForm = body instanceof FormData   // file uploads are sent as multipart form data
  const headers = {}
  if (token) headers.Authorization = `Token ${token}`
  if (body && !isForm) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: isForm ? body : body && JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and that the backend is running.', 0)
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (response.ok) return data

  if (response.status === 401 && token) {
    // The saved token is no longer valid: forget it and try once more as a guest.
    setToken(null)
    window.dispatchEvent(new Event('mehfil:logout'))
    return api(path, { method, body })
  }

  const fields = {}
  if (data && typeof data === 'object') {
    for (const [key, value] of Object.entries(data)) {
      if (key !== 'detail' && key !== 'code') fields[key] = [].concat(value).join(' ')
    }
  }
  const message =
    // 429: the server's login / email limit; its own wording is too technical to show
    (response.status === 429 && 'Too many attempts. Please wait a minute and try again.') ||
    data?.detail ||
    fields.non_field_errors ||
    (Object.keys(fields).length
      ? 'Please fix the highlighted fields.'
      : response.status >= 500
        ? 'The server had a problem. Please try again in a moment.'
        : `Something went wrong (error ${response.status}).`)
  throw new ApiError(message, response.status, fields, data?.code)
}

// Load data for a page: const { data, error, loading, reload } = useApi('/events/')
// Pass null as the path to skip loading.
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!path) return
    let ignore = false   // set when the component moved on before the answer arrived
    setState((old) => ({ ...old, error: null, loading: true }))   // keep old data on screen while refetching
    api(path)
      .then((data) => !ignore && setState({ data, error: null, loading: false }))
      .catch((error) => !ignore && setState({ data: null, error, loading: false }))
    return () => {
      ignore = true
    }
  }, [path, version])

  return { ...state, reload: () => setVersion((v) => v + 1) }
}
