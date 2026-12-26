import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthContext'
import client, {
  AUTH_SESSION_EXPIRED_EVENT,
  tokenStorage,
} from '../api/client'

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  AUTH_SESSION_EXPIRED_EVENT: 'auth:session-expired',
  tokenStorage: {
    get: vi.fn(),
    getUser: vi.fn(),
    set: vi.fn(),
    clear: vi.fn(),
  },
  SESSION_KEY: 'session',
  TOKEN_KEY: 'token',
}))

describe('AuthContext', () => {
  const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()

    tokenStorage.get.mockReturnValue(null)
    tokenStorage.getUser.mockReturnValue(null)

    tokenStorage.set.mockImplementation((token, user) => {
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))
    })

    tokenStorage.clear.mockImplementation(() => {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
    })
  })

  it('starts unauthenticated when no user is stored', () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toBe(null)
    expect(result.current.token).toBe(null)
    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.isAdmin).toBe(false)
  })

  it('loads stored user and token from storage', () => {
    const user = {
      id: 1,
      name: 'Admin',
      email: 'admin@example.com',
      role: 'Admin',
    }

    tokenStorage.get.mockReturnValue('stored-token')
    tokenStorage.getUser.mockReturnValue(user)

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user.name).toBe('Admin')
    expect(result.current.token).toBe('stored-token')
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.isAdmin).toBe(true)
  })

  it('handles invalid stored user data', () => {
    localStorage.setItem('session', '{invalid json')

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toBe(null)
    expect(result.current.token).toBe(null)
    expect(result.current.isAuthenticated).toBe(false)
  })

  it('logs in and stores user details and token', async () => {
    client.post.mockResolvedValue({
      data: {
        token: 'test-token',
        userId: 1,
        name: 'Test User',
        email: 'test@example.com',
        role: 'User',
      },
    })

    const { result } = renderHook(() => useAuth(), { wrapper })

    let profile

    await act(async () => {
      profile = await result.current.login('test@example.com', 'password')
    })

    expect(tokenStorage.set).toHaveBeenCalledWith('test-token', {
      id: 1,
      name: 'Test User',
      email: 'test@example.com',
      role: 'User',
    })
    expect(profile.name).toBe('Test User')
    expect(result.current.token).toBe('test-token')
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.isAdmin).toBe(false)
    expect(JSON.parse(localStorage.getItem('user')).email).toBe('test@example.com')
  })

  it('registers a user', async () => {
    client.post.mockResolvedValue({ data: {} })

    const { result } = renderHook(() => useAuth(), { wrapper })

    await act(async () => {
      await result.current.register('Test', 'test@example.com', 'password123')
    })

    expect(client.post).toHaveBeenCalledWith('/auth/register', {
      name: 'Test',
      email: 'test@example.com',
      password: 'password123',
    })
  })

  it('logs out and clears stored data', () => {
    localStorage.setItem('user', JSON.stringify({ name: 'Test' }))
    localStorage.setItem('token', 'test-token')

    tokenStorage.get.mockReturnValue('test-token')
    tokenStorage.getUser.mockReturnValue({ name: 'Test' })

    const { result } = renderHook(() => useAuth(), { wrapper })

    act(() => result.current.logout())

    expect(tokenStorage.clear).toHaveBeenCalledWith('test-token')
    expect(localStorage.getItem('user')).toBe(null)
    expect(result.current.user).toBe(null)
    expect(result.current.token).toBe(null)
    expect(result.current.isAuthenticated).toBe(false)
  })

  it('clears the React session when the API client reports an expired session', () => {
    const user = {
      id: 1,
      name: 'Test User',
      email: 'test@example.com',
      role: 'User',
    }

    tokenStorage.get.mockReturnValue('test-token')
    tokenStorage.getUser.mockReturnValue(user)

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.token).toBe('test-token')
    expect(result.current.isAuthenticated).toBe(true)

    act(() => {
      window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT))
    })

    expect(result.current.token).toBe(null)
    expect(result.current.user).toBe(null)
    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.sessionVersion).toBe(1)
  })

  it('throws when used outside AuthProvider', () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      'useAuth must be used within AuthProvider',
    )
  })
})
