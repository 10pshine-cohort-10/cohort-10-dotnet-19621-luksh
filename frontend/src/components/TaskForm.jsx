import { useState } from 'react'
import { Alert, Box, Button, MenuItem, Paper, TextField } from '@mui/material'
import { getErrorMessage } from '../api/errors'
import { getCategories } from '../api/tasks'
import { getUsers } from '../api/users'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { PRIORITIES, STATUSES, STATUS_LABELS } from '../constants'
import { dateInputToApi, existingDateToApi, toDateInput } from '../utils/format'

const noUsers = () => Promise.resolve([])

export default function TaskForm({ initialValues, isEdit = false, submitLabel, onSubmit, onCancel }) {
  const { isAdmin } = useAuth()
  const categories = useApi(getCategories, 'categories')
  const users = useApi(isAdmin ? getUsers : noUsers, isAdmin ? 'users' : 'no-users')

  const [form, setForm] = useState(initialValues)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = (field) => (event) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    const title = form.title.trim()
    if (!title) {
      setError('Title is required.')
      return
    }

    const keepsOriginalDueDate =
      Boolean(initialValues.dueDateTimestamp) &&
      form.dueDate === toDateInput(initialValues.dueDateTimestamp)

    const payload = {
      title,
      description: form.description.trim() || null,
      priority: form.priority,
      dueDate: keepsOriginalDueDate
        ? existingDateToApi(initialValues.dueDateTimestamp)
        : dateInputToApi(form.dueDate),
      categoryId: form.categoryId ? Number(form.categoryId) : null,
    }

    if (isEdit) {
      payload.status = form.status
    }

    if (isAdmin) {
      payload.assignedToUserId = form.assignedToUserId ? Number(form.assignedToUserId) : null
    }

    setSubmitting(true)
    try {
      await onSubmit(payload)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Paper sx={{ p: 3, maxWidth: 640 }}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {categories.error && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Could not load categories: {categories.error}
        </Alert>
      )}

      {isAdmin && users.error && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Could not load users: {users.error}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <TextField
          label="Title"
          value={form.title}
          onChange={handleChange('title')}
          required
          autoFocus
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
        <TextField
          label="Description"
          value={form.description}
          onChange={handleChange('description')}
          multiline
          minRows={3}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
        <TextField select label="Priority" value={form.priority} onChange={handleChange('priority')}>
          {PRIORITIES.map((priority) => (
            <MenuItem key={priority} value={priority}>
              {priority}
            </MenuItem>
          ))}
        </TextField>
        {isEdit && (
          <TextField select label="Status" value={form.status} onChange={handleChange('status')}>
            {STATUSES.map((status) => (
              <MenuItem key={status} value={status}>
                {STATUS_LABELS[status]}
              </MenuItem>
            ))}
          </TextField>
        )}
        <TextField
          label="Due date"
          type="date"
          value={form.dueDate}
          onChange={handleChange('dueDate')}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          select
          label="Category"
          value={form.categoryId}
          onChange={handleChange('categoryId')}
          disabled={categories.loading}
        >
          <MenuItem value="">None</MenuItem>
          {(categories.data ?? []).map((category) => (
            <MenuItem key={category.id} value={String(category.id)}>
              {category.name}
            </MenuItem>
          ))}
        </TextField>
        {isAdmin && (
          <TextField
            select
            label="Assigned to"
            value={form.assignedToUserId}
            onChange={handleChange('assignedToUserId')}
            disabled={users.loading}
            helperText={isEdit ? '' : 'Leave empty to assign the task to yourself.'}
          >
            <MenuItem value="">{isEdit ? 'Unassigned' : 'Me'}</MenuItem>
            {(users.data ?? []).map((user) => (
              <MenuItem key={user.id} value={String(user.id)}>
                {user.name} ({user.email})
              </MenuItem>
            ))}
          </TextField>
        )}
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? 'Saving...' : submitLabel}
          </Button>
          <Button onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        </Box>
      </Box>
    </Paper>
  )
}
