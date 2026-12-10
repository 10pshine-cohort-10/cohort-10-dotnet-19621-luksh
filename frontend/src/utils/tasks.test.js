import { describe, it, expect } from 'vitest'
import { toUpdatePayload, toFormValues } from './tasks'

describe('toUpdatePayload', () => {
  const task = {
    title: 'Complete assignment',
    description: 'Finish frontend tests',
    status: 'InProgress',
    priority: 'High',
    dueDate: '2026-12-07T12:00:00',
    categoryId: 2,
    assignedToUserId: 5,
  }

  it('creates a complete update payload', () => {
    expect(toUpdatePayload(task)).toEqual({
      title: 'Complete assignment',
      description: 'Finish frontend tests',
      status: 'InProgress',
      priority: 'High',
      dueDate: '2026-12-07T12:00:00Z',
      categoryId: 2,
      assignedToUserId: 5,
    })
  })

  it('applies provided overrides', () => {
    const result = toUpdatePayload(task, { title: 'Updated task' })

    expect(result.title).toBe('Updated task')
    expect(result.status).toBe('InProgress')
  })

  it('handles a task with no due date', () => {
    expect(toUpdatePayload({ ...task, dueDate: null }).dueDate).toBeNull()
  })
})

describe('toFormValues', () => {
  it('converts task data into form values', () => {
    expect(toFormValues({
      title: 'My task',
      description: null,
      status: 'Todo',
      priority: 'Medium',
      dueDate: '2026-12-07T12:00:00',
      categoryId: 2,
      assignedToUserId: 5,
    })).toEqual({
      title: 'My task',
      description: '',
      status: 'Todo',
      priority: 'Medium',
      dueDate: '2026-12-07',
      categoryId: '2',
      assignedToUserId: '5',
    })
  })

  it('handles missing optional values', () => {
    expect(toFormValues({
      title: 'Simple task',
      description: undefined,
      status: 'Todo',
      priority: 'Low',
      dueDate: null,
      categoryId: null,
      assignedToUserId: null,
    })).toEqual({
      title: 'Simple task',
      description: '',
      status: 'Todo',
      priority: 'Low',
      dueDate: '',
      categoryId: '',
      assignedToUserId: '',
    })
  })
})
