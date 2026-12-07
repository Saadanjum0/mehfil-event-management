// Small formatting and validation helpers shared by the pages.

export const formatMoney = (amount) =>
  Number(amount) === 0 ? 'Free' : `Rs ${Number(amount).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })

export const formatShortDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export function timeAgo(iso) {
  // whole units that have fully passed, so 23 h 40 min reads "23 h ago", never "24 h ago"
  const minutes = Math.floor((Date.now() - new Date(iso)) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h ago`
  return formatShortDate(iso)
}

// The API returns full image URLs; keep only the path so images load through the Vite proxy.
export const mediaPath = (url) => (url ? new URL(url, window.location.origin).pathname : '')

// ---- validation ----

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

// Luhn checksum: catches mistyped card numbers before they are sent to the server.
export function luhnOk(cardNumber) {
  const digits = cardNumber.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return sum % 10 === 0
}

// "MM/YY" that is not in the past
export function expiryOk(expiry, today = new Date()) {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry)
  if (!match) return false
  const endOfMonth = new Date(2000 + Number(match[2]), Number(match[1]), 1)   // first day of the next month
  return endOfMonth > today
}
