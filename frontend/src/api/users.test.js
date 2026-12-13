import { describe, it, expect, vi, beforeEach } from 'vitest'
import client from './client'
import { getCurrentUser, getUsers, createUser } from './users'

vi.mock('./client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

describe('Users API', () => {
  beforeEach(() => vi.clearAllMocks())

  it('gets current user', async () => {
    client.get.mockResolvedValue({ data: { name: 'Test User' } })
    await expect(getCurrentUser()).resolves.toEqual({ name: 'Test User' })
    expect(client.get).toHaveBeenCalledWith('/auth/me')
  })

  it('gets all users', async () => {
    client.get.mockResolvedValue({ data: [] })
    await expect(getUsers()).resolves.toEqual([])
    expect(client.get).toHaveBeenCalledWith('/admin/users')
  })

  it('creates a user', async () => {
    const payload = { name: 'Test', email: 'test@example.com' }
    client.post.mockResolvedValue({ data: { id: 1 } })

    await expect(createUser(payload)).resolves.toEqual({ id: 1 })
    expect(client.post).toHaveBeenCalledWith('/admin/users', payload)
  })
})