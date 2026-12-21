import axios from 'axios'

export const TOKEN_KEY = 'token'
export const SESSION_KEY = 'session'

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
    // Store the complete session atomically first.
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token, user }),
    )

    // Keep legacy storage keys for backward compatibility.
    localStorage.setItem(TOKEN_KEY, token)

    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user))
    }
  },

  clear: () => {
    // Write an empty session first to prevent stale sessions in other tabs.
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: null, user: null }),
    )

    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  },
}

const client = axios.create({
  baseURL: '/api',
  timeout: REQUEST_TIMEOUT_MS,
})

client.interceptors.request.use((config) => {
  // Preserve explicitly supplied authorization headers.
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

    // A late 401 from an old session must not log out a newer login.
    if (
      error.response?.status === 401 &&
      currentToken &&
      sentAuthorization === `Bearer ${currentToken}`
    ) {
      tokenStorage.clear()
      window.location.assign('/login')
    }

    return Promise.reject(error)
  },
)

export default client
