export const STATUSES = ['Pending', 'InProgress', 'Completed']
export const PRIORITIES = ['Low', 'Medium', 'High']
export const ROLES = ['User', 'Admin']

export const STATUS_LABELS = {
  Pending: 'Pending',
  InProgress: 'In Progress',
  Completed: 'Completed',
}

export const STATUS_COLORS = {
  Pending: 'warning',
  InProgress: 'info',
  Completed: 'success',
}

export const PRIORITY_COLORS = {
  Low: 'default',
  Medium: 'primary',
  High: 'error',
}

export const EMPTY_TASK_FORM = {
  title: '',
  description: '',
  status: 'Pending',
  priority: 'Medium',
  dueDate: '',
  categoryId: '',
  assignedToUserId: '',
}