import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  CircularProgress,
  Typography,
} from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { getDashboard } from '../api/tasks'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { STATUS_LABELS } from '../constants'

const CARDS = [
  { status: 'Pending', countKey: 'pending', color: 'warning' },
  { status: 'InProgress', countKey: 'inProgress', color: 'info' },
  { status: 'Completed', countKey: 'completed', color: 'success' },
]

export default function DashboardPage() {
  const navigate = useNavigate()
  const { isAdmin, user } = useAuth()
  const { data, error, loading } = useApi(getDashboard, 'dashboard')

  return (
    <Box>
      <Typography variant="h5" component="h1" gutterBottom>
        Dashboard
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {isAdmin ? 'Task counts across all users.' : `Welcome, ${user?.name}. These are your tasks.`}
      </Typography>

      {loading && <CircularProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {data && (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
              gap: 2,
            }}
          >
            {CARDS.map(({ status, countKey, color }) => (
              <Card key={status}>
                <CardActionArea onClick={() => navigate(`/tasks?status=${status}`)}>
                  <CardContent>
                    <Typography color="text.secondary">{STATUS_LABELS[status]}</Typography>
                    <Typography variant="h3" component="p" color={`${color}.main`}>
                      {data[countKey]}
                    </Typography>
                  </CardContent>
                </CardActionArea>
              </Card>
            ))}
          </Box>

          <Typography color="text.secondary" sx={{ mt: 3 }}>
            Total tasks: {data.total}
          </Typography>
          <Box sx={{ mt: 2, display: 'flex', gap: 2 }}>
            <Button variant="contained" onClick={() => navigate('/tasks')}>
              View all tasks
            </Button>
            <Button variant="outlined" onClick={() => navigate('/tasks/new')}>
              New task
            </Button>
          </Box>
        </>
      )}
    </Box>
  )
}