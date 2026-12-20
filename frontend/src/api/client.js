import axios from 'axios'

export const TOKEN_KEY = 'token'
const USER_KEY = 'user'
const REQUEST_TIMEOUT_MS = 15000

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

const client = axios.create({ baseURL: '/api', timeout: REQUEST_TIMEOUT_MS })

client.interceptors.request.use((config) => {
  // Keep an explicitly supplied token unchanged.
  // This is important for operations that capture their session token
  // before Axios starts processing the request.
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
      localStorage.removeItem(USER_KEY)
      window.location.assign('/login')
    }

    return Promise.reject(error)
  },
)

export default client
