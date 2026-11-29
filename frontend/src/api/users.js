import client from './client'

export const getCurrentUser = () => client.get('/auth/me').then((response) => response.data)

// Admin only
export const getUsers = () => client.get('/admin/users').then((response) => response.data)

export const createUser = (payload) =>
  client.post('/admin/users', payload).then((response) => response.data)