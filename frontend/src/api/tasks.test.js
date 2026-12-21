import { describe, it, expect, vi, beforeEach } from 'vitest'
import client from './client'
import {
  getDashboard,
  getTasks,
  getTask,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getCategories,
  exportTasks,
  importTasks,
} from './tasks'

vi.mock('./client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

describe('Task API', () => {
  beforeEach(() => vi.clearAllMocks())

  it('gets dashboard data', async () => {
    client.get.mockResolvedValue({ data: { total: 5 } })
    await expect(getDashboard()).resolves.toEqual({ total: 5 })
    expect(client.get).toHaveBeenCalledWith('/tasks/dashboard')
  })

  it('gets tasks without filters', async () => {
    client.get.mockResolvedValue({ data: [] })
    await getTasks()
    expect(client.get).toHaveBeenCalledWith('/tasks', { params: {} })
  })

  it('gets tasks with filters', async () => {
    client.get.mockResolvedValue({ data: [] })
    await getTasks({ status: 'Pending', priority: 'High', categoryId: 2 })
    expect(client.get).toHaveBeenCalledWith('/tasks', {
      params: { status: 'Pending', priority: 'High', categoryId: 2 },
    })
  })

  it('gets a task by id', async () => {
    client.get.mockResolvedValue({ data: { id: 1 } })
    await expect(getTask(1)).resolves.toEqual({ id: 1 })
    expect(client.get).toHaveBeenCalledWith('/tasks/1')
  })

  it('creates a task', async () => {
    client.post.mockResolvedValue({ data: { id: 1 } })
    const payload = { title: 'Test task' }
    await expect(createTask(payload)).resolves.toEqual({ id: 1 })
    expect(client.post).toHaveBeenCalledWith('/tasks', payload)
  })

  it('updates a task', async () => {
    client.put.mockResolvedValue({ data: { id: 1 } })
    const payload = { title: 'Updated task' }
    await updateTask(1, payload)
    expect(client.put).toHaveBeenCalledWith('/tasks/1', payload)
  })

  it('updates only the task status', async () => {
    client.patch.mockResolvedValue({ data: { id: 1, status: 'Completed' } })
    await expect(updateTaskStatus(1, 'Completed')).resolves.toEqual({
      id: 1,
      status: 'Completed',
    })
    expect(client.patch).toHaveBeenCalledWith('/tasks/1/status', {
      status: 'Completed',
    })
  })

  it('deletes a task', async () => {
    client.delete.mockResolvedValue({})
    await deleteTask(1)
    expect(client.delete).toHaveBeenCalledWith('/tasks/1')
  })

  it('gets categories', async () => {
    client.get.mockResolvedValue({ data: [{ id: 1, name: 'Work' }] })
    await expect(getCategories()).resolves.toEqual([{ id: 1, name: 'Work' }])
    expect(client.get).toHaveBeenCalledWith('/categories')
  })

  it('exports tasks as a blob with the captured session token', async () => {
    const blob = new Blob(['Title\nTest Task'], { type: 'text/csv' })
    const token = 'captured-session-token'

    client.get.mockResolvedValue({ data: blob })

    await expect(exportTasks(token)).resolves.toBe(blob)

    expect(client.get).toHaveBeenCalledWith('/tasks/export', {
      responseType: 'blob',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
  })

  it('does not attach an authorization token when no token is provided for export', async () => {
    const blob = new Blob(['Title\nTest Task'], { type: 'text/csv' })

    client.get.mockResolvedValue({ data: blob })

    await exportTasks(null)

    expect(client.get).toHaveBeenCalledWith('/tasks/export', {
      responseType: 'blob',
      headers: {
        Authorization: null,
      },
    })
  })

  it('imports a CSV file with the session token and idempotency key', async () => {
    const file = new File(['Title\nTest Task'], 'tasks.csv', {
      type: 'text/csv',
    })
    const token = 'captured-session-token'
    const idempotencyKey = '123e4567-e89b-42d3-a456-426614174000'
    const result = { imported: 1, errors: [] }

    client.post.mockResolvedValue({ data: result })

    await expect(
      importTasks(file, token, idempotencyKey),
    ).resolves.toEqual(result)

    expect(client.post).toHaveBeenCalledWith(
      '/tasks/import',
      expect.any(FormData),
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
      },
    )

    const formData = client.post.mock.calls[0][1]
    expect(formData.get('file')).toBe(file)
  })

  it('does not attach an authorization token when no token is provided', async () => {
    const file = new File(['Title\nTest Task'], 'tasks.csv', {
      type: 'text/csv',
    })
    const idempotencyKey = '123e4567-e89b-42d3-a456-426614174000'

    client.post.mockResolvedValue({ data: { imported: 1, errors: [] } })

    await importTasks(file, null, idempotencyKey)

    expect(client.post).toHaveBeenCalledWith(
      '/tasks/import',
      expect.any(FormData),
      {
        headers: {
          Authorization: null,
          'Idempotency-Key': idempotencyKey,
        },
      },
    )
  })
})
