import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import client, { TOKEN_KEY, tokenStorage } from '../api/client'

const USER_KEY = 'user'
const AuthContext = createContext(null)

function readStoredSession() {
  try {
    const token = tokenStorage.get()
    const raw = localStorage.getItem(USER_KEY)
    const user = raw ? JSON.parse(raw) : null

    return { token, user }
  } catch {
    return { token: null, user: null }
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readStoredSession)
  const [sessionVersion, setSessionVersion] = useState(0)
  const sessionRef = useRef(session)

  const updateSession = useCallback((nextSession) => {
    const previous = sessionRef.current

    const changed =
      previous.token !== nextSession.token ||
      JSON.stringify(previous.user) !== JSON.stringify(nextSession.user)

    sessionRef.current = nextSession
    setSession(nextSession)

    if (changed) {
      setSessionVersion((current) => current + 1)
    }
  }, [])

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === null || event.key === TOKEN_KEY || event.key === USER_KEY) {
        updateSession(readStoredSession())
      }
    }

    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [updateSession])

  const login = useCallback(async (email, password) => {
    const { data } = await client.post('/auth/login', { email, password })
    const profile = {
      id: data.userId,
      name: data.name,
      email: data.email,
      role: data.role,
    }

    try {
      tokenStorage.set(data.token)
      localStorage.setItem(USER_KEY, JSON.stringify(profile))
    } catch (error) {
      tokenStorage.clear()
      localStorage.removeItem(USER_KEY)
      updateSession({ token: null, user: null })
      throw error
    }

    updateSession({ token: data.token, user: profile })
    return profile
  }, [updateSession])

  const register = useCallback(async (name, email, password) => {
    await client.post('/auth/register', { name, email, password })
  }, [])

  const logout = useCallback(() => {
    tokenStorage.clear()
    localStorage.removeItem(USER_KEY)
    updateSession({ token: null, user: null })
  }, [updateSession])

  const value = useMemo(
    () => ({
      user: session.user,
      token: session.token,
      sessionVersion,
      isAuthenticated: Boolean(session.user && session.token),
      isAdmin: session.user?.role === 'Admin',
      login,
      register,
      logout,
    }),
    [session, sessionVersion, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }

  return context
}
