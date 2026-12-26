import axios from 'axios'

export const TOKEN_KEY = 'token'
export const SESSION_KEY = 'session'
export const AUTH_SESSION_EXPIRED_EVENT = 'auth:session-expired'

const USER_KEY = 'user'
const REQUEST_TIMEOUT_MS = 15000

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export const tokenStorage = {
  get: () => {
    const session = readSession()
    return session ? session.token ?? null : localStorage.getItem(TOKEN_KEY)
  },

  getUser: () => {
    const session = readSession()

    if (session) {
      return session.user ?? null
    }

    try {
      const raw = localStorage.getItem(USER_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  },

  set: (token, user = null) => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token, user }),
    )

    localStorage.setItem(TOKEN_KEY, token)

    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user))
    }
  },

  clear: (expectedToken) => {
    if (
      expectedToken !== undefined &&
      tokenStorage.get() !== expectedToken
    ) {
      return false
    }

    try {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ token: null, user: null }),
      )
    } catch {
      localStorage.removeItem(SESSION_KEY)
    }

    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    return true
  },
}

const client = axios.create({
  baseURL: '/api',
  timeout: REQUEST_TIMEOUT_MS,
})

client.interceptors.request.use((config) => {
  if (config.headers?.Authorization === undefined) {
    const token = tokenStorage.get()

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  return config
})

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error == null) {
      return Promise.reject(error)
    }

    const sentAuthorization = error.config?.headers?.Authorization
    const currentToken = tokenStorage.get()

    if (
      error.response?.status === 401 &&
      currentToken &&
      sentAuthorization === `Bearer ${currentToken}`
    ) {
      tokenStorage.clear(currentToken)

      window.dispatchEvent(
        new Event(AUTH_SESSION_EXPIRED_EVENT),
      )

      window.location.assign('/login')
    }

    return Promise.reject(error)
  },
)

export default client
