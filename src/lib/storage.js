/**
 * LocalStorage utility for KalapHati session management.
 *
 * Session shape:
 * {
 *   sessionToken: "usr_a9f3k",
 *   username: "paco",
 *   userId: "uuid-from-supabase"
 * }
 */

const SESSION_KEY = 'kalaphati_session'

/**
 * Retrieves the stored session from LocalStorage.
 * @returns {object|null} The session object or null if not found / invalid.
 */
export function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw)
    if (session && session.sessionToken && session.username && session.userId) {
      return session
    }
    return null
  } catch {
    return null
  }
}

/**
 * Saves a session to SessionStorage.
 * @param {object} session - { sessionToken, username, userId }
 */
export function setSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

/**
 * Clears the stored session (logout).
 */
export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

/**
 * Generates a simple session token.
 * Format: usr_<random-8-chars>
 * @returns {string}
 */
export function generateSessionToken() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let result = 'usr_'
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}
