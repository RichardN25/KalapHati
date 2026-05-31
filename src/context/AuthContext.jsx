import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getUserByUsername, getUserById, createUser } from '../lib/supabase'
import { getSession, setSession, clearSession, generateSessionToken } from '../lib/storage'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = getSession()
    if (session) {
      validateSession(session)
    } else {
      setLoading(false)
    }
  }, [])

  async function validateSession(session) {
    try {
      const { data, error } = await getUserById(session.userId)
      if (error || !data) {
        clearSession()
        setUser(null)
      } else {
        setUser({ id: data.id, username: data.username })
      }
    } catch {
      clearSession()
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  /** Check if a username already exists. Returns { exists, userId? } */
  const checkUsername = useCallback(async (username) => {
    const { data, error } = await getUserByUsername(username)
    if (error || !data) return { exists: false }
    // If the user exists but has no PIN, it's a dummy user (not an active loggable account yet)
    if (!data.pin) return { exists: false }
    return { exists: true, userId: data.id }
  }, [])

  /** Register a new user with username + PIN */
  const register = useCallback(async (username, pin) => {
    const { data, error } = await createUser({ username, pin })
    if (error) throw new Error(error.message)

    const token = generateSessionToken()
    const session = { sessionToken: token, username: data.username, userId: data.id }
    setSession(session)
    setUser({ id: data.id, username: data.username })
    return data
  }, [])

  /** Login an existing user by verifying their PIN */
  const login = useCallback(async (userId, pin) => {
    const { data, error } = await getUserById(userId)
    if (error || !data) throw new Error('User not found.')
    if (data.pin !== pin) throw new Error('Incorrect PIN. Please try again.')

    const token = generateSessionToken()
    const session = { sessionToken: token, username: data.username, userId: data.id }
    setSession(session)
    setUser({ id: data.id, username: data.username })
    return data
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, checkUsername, register, login, logout, isAuthenticated: !!user }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
