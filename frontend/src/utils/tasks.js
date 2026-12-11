import { existingDateToApi, toDateInput } from './format'

// Builds the full PUT body from an existing task (the API needs every field on update).
export function toUpdatePayload(task, overrides = {}) {
  return {
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    dueDate: existingDateToApi(task.dueDate),
    categoryId: task.categoryId,
    assignedToUserId: task.assignedToUserId,
    ...overrides,
  }
}

export function toFormValues(task) {
  return {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    dueDate: toDateInput(task.dueDate),
    categoryId: task.categoryId ? String(task.categoryId) : '',
    assignedToUserId: task.assignedToUserId ? String(task.assignedToUserId) : '',
  }
}