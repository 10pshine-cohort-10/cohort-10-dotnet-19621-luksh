import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthContext'
import client, { tokenStorage } from '../api/client'

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  tokenStorage: {
    get: vi.fn(),
    set: vi.fn(),
    clear: vi.fn(),
  },
}))

describe('AuthContext', () => {
  const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    tokenStorage.get.mockReturnValue(null)
  })

  it('starts unauthenticated when no user is stored', () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toBe(null)
    expect(result.current.token).toBe(null)
    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.isAdmin).toBe(false)
  })

  it('loads stored user and token from storage', () => {
    tokenStorage.get.mockReturnValue('stored-token')

    localStorage.setItem(
      'user',
      JSON.stringify({
        id: 1,
        name: 'Admin',
        email: 'admin@example.com',
        role: 'Admin',
      }),
    )

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user.name).toBe('Admin')
    expect(result.current.token).toBe('stored-token')
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.isAdmin).toBe(true)
  })

  it('handles invalid stored user data', () => {
    tokenStorage.get.mockReturnValue('stored-token')
    localStorage.setItem('user', '{invalid json')

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toBe(null)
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

    expect(tokenStorage.set).toHaveBeenCalledWith('test-token')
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
    tokenStorage.get.mockReturnValue('test-token')

    const { result } = renderHook(() => useAuth(), { wrapper })

    act(() => result.current.logout())

    expect(tokenStorage.clear).toHaveBeenCalled()
    expect(localStorage.getItem('user')).toBe(null)
    expect(result.current.user).toBe(null)
    expect(result.current.token).toBe(null)
    expect(result.current.isAuthenticated).toBe(false)
  })

  it('throws when used outside AuthProvider', () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      'useAuth must be used within AuthProvider',
    )
  })
})
