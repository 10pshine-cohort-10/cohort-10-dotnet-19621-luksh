import { Alert, Box, Button, Chip, CircularProgress, Paper, Typography } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { getCurrentUser } from '../api/users'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'

export default function ProfilePage() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { data: profile, error, loading } = useApi(getCurrentUser, 'me')

  const handleLogout = () => {
    logout()
    void navigate('/login', { replace: true })
  }

  return (
    <Box>
      <Typography variant="h5" component="h1" gutterBottom>
        User profile
      </Typography>

      {loading && <CircularProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {profile && (
        <Paper sx={{ p: 3, maxWidth: 480 }}>
          <Typography variant="caption" color="text.secondary">
            Name
          </Typography>
          <Typography sx={{ mb: 2 }}>{profile.name}</Typography>

          <Typography variant="caption" color="text.secondary">
            Email
          </Typography>
          <Typography sx={{ mb: 2 }}>{profile.email}</Typography>

          <Typography variant="caption" color="text.secondary">
            Role
          </Typography>
          <Box sx={{ mb: 3 }}>
            <Chip size="small" label={profile.role} color={profile.role === 'Admin' ? 'primary' : 'default'} />
          </Box>

          <Button variant="outlined" color="error" onClick={handleLogout}>
            Log out
          </Button>
        </Paper>
      )}
    </Box>
  )
}