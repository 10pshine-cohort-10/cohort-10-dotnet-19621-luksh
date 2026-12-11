import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material'
import { useNavigate, useParams } from 'react-router-dom'
import { getErrorMessage } from '../api/errors'
import { deleteTask, getTask, updateTask } from '../api/tasks'
import { useApi } from '../api/useApi'
import { PriorityChip, StatusChip } from '../components/TaskChips'
import { STATUSES, STATUS_LABELS } from '../constants'
import { formatDate } from '../utils/format'
import { toUpdatePayload } from '../utils/tasks'

function Detail({ label, children }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Box>{children}</Box>
    </Box>
  )
}

export default function TaskDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const [actionError, setActionError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const { data: task, error, loading } = useApi(() => getTask(id), `task:${id}:${version}`)

  const handleStatusChange = (event) => {
    const status = event.target.value
    setActionError('')
    setBusy(true)

    // Re-read the task right before saving so unrelated fields are not
    // overwritten with a stale copy.
    getTask(id)
      .then((latest) => updateTask(id, toUpdatePayload(latest, { status })))
      .then(() => setVersion((current) => current + 1))
      .catch((err) => setActionError(getErrorMessage(err)))
      .finally(() => setBusy(false))
  }

  const handleDelete = async () => {
    setActionError('')
    setBusy(true)
    try {
      await deleteTask(id)
      void navigate('/tasks', { replace: true })
    } catch (err) {
      setConfirmOpen(false)
      setActionError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Box>
      <Button onClick={() => navigate('/tasks')} sx={{ mb: 2 }}>
        Back to tasks
      </Button>

      {loading && <CircularProgress sx={{ display: 'block' }} />}
      {error && <Alert severity="error">{error}</Alert>}
      {actionError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {actionError}
        </Alert>
      )}

      {task && (
        <Paper sx={{ p: 3, maxWidth: 720 }}>
          <Typography variant="h5" component="h1" gutterBottom>
            {task.title}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
            <StatusChip status={task.status} />
            <PriorityChip priority={task.priority} />
          </Box>

          <Typography
            sx={{ whiteSpace: 'pre-wrap', mb: 3 }}
            color={task.description ? 'text.primary' : 'text.secondary'}
          >
            {task.description || 'No description.'}
          </Typography>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
              gap: 2,
              mb: 3,
            }}
          >
            <Detail label="Category">{task.categoryName ?? '-'}</Detail>
            <Detail label="Due date">{formatDate(task.dueDate)}</Detail>
            <Detail label="Assigned to">{task.assignedToUserName ?? '-'}</Detail>
            <Detail label="Created">{formatDate(task.createdAt)}</Detail>
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
            <TextField
              select
              size="small"
              label="Change status"
              value={task.status}
              onChange={handleStatusChange}
              disabled={busy}
              sx={{ minWidth: 180 }}
            >
              {STATUSES.map((status) => (
                <MenuItem key={status} value={status}>
                  {STATUS_LABELS[status]}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="contained" onClick={() => navigate(`/tasks/${id}/edit`)} disabled={busy}>
              Edit
            </Button>
            <Button color="error" variant="outlined" onClick={() => setConfirmOpen(true)} disabled={busy}>
              Delete
            </Button>
          </Box>
        </Paper>
      )}

      <Dialog open={confirmOpen} onClose={() => !busy && setConfirmOpen(false)}>
        <DialogTitle>Delete this task?</DialogTitle>
        <DialogContent>
          <DialogContentText>This action cannot be undone.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button color="error" onClick={handleDelete} disabled={busy}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
