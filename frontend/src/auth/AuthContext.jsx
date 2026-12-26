import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import client, {
  AUTH_SESSION_EXPIRED_EVENT,
  SESSION_KEY,
  TOKEN_KEY,
  tokenStorage,
} from '../api/client'

const USER_KEY = 'user'
const AuthContext = createContext(null)

function readStoredSession() {
  try {
    const atomicSession = localStorage.getItem(SESSION_KEY)

    if (atomicSession) {
      const parsed = JSON.parse(atomicSession)

      return {
        token: parsed.token ?? null,
        user: parsed.user ?? null,
      }
    }

    return {
      token: tokenStorage.get(),
      user: tokenStorage.getUser(),
    }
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
      if (
        event.key === null ||
        event.key === SESSION_KEY ||
        event.key === TOKEN_KEY ||
        event.key === USER_KEY
      ) {
        updateSession(readStoredSession())
      }
    }

    const handleSessionExpired = () => {
      updateSession({ token: null, user: null })
    }

    window.addEventListener('storage', handleStorage)
    window.addEventListener(
      AUTH_SESSION_EXPIRED_EVENT,
      handleSessionExpired,
    )

    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(
        AUTH_SESSION_EXPIRED_EVENT,
        handleSessionExpired,
      )
    }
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
      tokenStorage.set(data.token, profile)
    } catch (error) {
      tokenStorage.clear(data.token)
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
    const tokenBeingLoggedOut = sessionRef.current.token

    tokenStorage.clear(tokenBeingLoggedOut)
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
