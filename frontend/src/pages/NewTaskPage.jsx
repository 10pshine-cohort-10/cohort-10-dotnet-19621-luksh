import { Box, Typography } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { createTask } from '../api/tasks'
import TaskForm from '../components/TaskForm'
import { EMPTY_TASK_FORM } from '../constants'

export default function NewTaskPage() {
  const navigate = useNavigate()

  const handleSubmit = async (payload) => {
    const created = await createTask(payload)
    void navigate(`/tasks/${created.id}`, { replace: true })
  }

  return (
    <Box>
      <Typography variant="h5" component="h1" gutterBottom>
        New task
      </Typography>
      <TaskForm
        initialValues={EMPTY_TASK_FORM}
        submitLabel="Create task"
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tasks')}
      />
    </Box>
  )
}