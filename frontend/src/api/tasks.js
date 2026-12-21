import client from './client'

export const getDashboard = () =>
  client.get('/tasks/dashboard').then((response) => response.data)

export const getTasks = ({ status, priority, categoryId, search } = {}, token) => {
  const params = {}

  if (status) params.status = status
  if (priority) params.priority = priority
  if (categoryId) params.categoryId = categoryId
  if (search?.trim()) params.search = search.trim()

  return client
    .get('/tasks', {
      params,
      ...(token !== undefined
        ? {
            headers: {
              Authorization: token ? `Bearer ${token}` : null,
            },
          }
        : {}),
    })
    .then((response) => response.data)
}

export const getTask = (id) =>
  client.get(`/tasks/${id}`).then((response) => response.data)

export const createTask = (payload) =>
  client.post('/tasks', payload).then((response) => response.data)

export const updateTask = (id, payload) =>
  client.put(`/tasks/${id}`, payload).then((response) => response.data)

export const updateTaskStatus = (id, status) =>
  client.patch(`/tasks/${id}/status`, { status }).then((response) => response.data)

export const deleteTask = (id) => client.delete(`/tasks/${id}`)

export const getCategories = () =>
  client.get('/categories').then((response) => response.data)

export const exportTasks = (token) =>
  client
    .get('/tasks/export', {
      responseType: 'blob',
      headers: {
        Authorization: token ? `Bearer ${token}` : null,
      },
    })
    .then((response) => response.data)

export const importTasks = (file, token, idempotencyKey) => {
  const formData = new FormData()
  formData.append('file', file)

  return client
    .post('/tasks/import', formData, {
      headers: {
        Authorization: token ? `Bearer ${token}` : null,
        'Idempotency-Key': idempotencyKey,
      },
    })
    .then((response) => response.data)
}
