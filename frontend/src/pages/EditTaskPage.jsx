import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material'
import { useNavigate, useParams } from 'react-router-dom'
import { getTask, updateTask } from '../api/tasks'
import { useApi } from '../api/useApi'
import { useNotification } from '../components/NotificationProvider'
import TaskForm from '../components/TaskForm'
import { toFormValues } from '../utils/tasks'

export default function EditTaskPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { notify } = useNotification()
  const { data: task, error, loading } = useApi(() => getTask(id), `edit-task:${id}`)

  const handleSubmit = async (payload) => {
    await updateTask(id, payload)
    notify('Task updated.')
    void navigate(`/tasks/${id}`, { replace: true })
  }

  return (
    <Box>
      <Typography variant="h5" component="h1" gutterBottom>
        Edit task
      </Typography>
      {loading && <CircularProgress />}
      {error && (
        <>
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
          <Button onClick={() => navigate('/tasks')}>Back to tasks</Button>
        </>
      )}
      {task && (
        <TaskForm
          key={task.id}
          isEdit
          initialValues={toFormValues(task)}
          submitLabel="Save changes"
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/tasks/${id}`)}
        />
      )}
    </Box>
  )
}