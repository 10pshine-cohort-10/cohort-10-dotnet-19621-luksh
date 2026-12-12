import { useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { getErrorMessage } from '../api/errors'
import { createUser, getUsers } from '../api/users'
import { useApi } from '../api/useApi'
import { ROLES } from '../constants'
import { formatDate } from '../utils/format'

const EMPTY_FORM = { name: '', email: '', password: '', role: 'User' }

export default function AdminUsersPage() {
  const [version, setVersion] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeSeverity, setNoticeSeverity] = useState('success')
  const dialogOpenRef = useRef(false)

  const { data: users, error, loading } = useApi(getUsers, `users:${version}`)

  const openDialog = () => {
    setForm(EMPTY_FORM)
    setFormError('')
    dialogOpenRef.current = true
    setDialogOpen(true)
  }

  const closeDialog = () => {
    dialogOpenRef.current = false
    setDialogOpen(false)

    if (submitting) {
      setNoticeSeverity('info')
      setNotice('User creation is still processing. The users list will refresh when the request finishes.')
    }
  }

  const handleChange = (field) => (event) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }))
  }

  const handleSubmit = async () => {
    setFormError('')

    if (!form.name.trim() || !form.email.trim()) {
      setFormError('Name and email are required.')
      return
    }

    if (form.password.length < 8) {
      setFormError('Password must be at least 8 characters.')
      return
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role,
    }

    setSubmitting(true)

    try {
      await createUser(payload)

      dialogOpenRef.current = false
      setDialogOpen(false)
      setNoticeSeverity('success')
      setNotice(`User ${payload.email} was created as ${payload.role}.`)
      setVersion((current) => current + 1)
    } catch (err) {
      const message = getErrorMessage(err)

      if (dialogOpenRef.current) {
        setFormError(message)
      } else {
        setNoticeSeverity('error')
        setNotice(`User creation could not be confirmed: ${message}`)
      }

      // Reconcile the list because the server may have saved the user
      // even if the request ended with an error.
      setVersion((current) => current + 1)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h5" component="h1">
          Users
        </Typography>
        <Button variant="contained" onClick={openDialog} disabled={submitting}>
          Add user
        </Button>
      </Box>

      {notice && (
        <Alert severity={noticeSeverity} onClose={() => setNotice('')} sx={{ mb: 2 }}>
          {notice}
        </Alert>
      )}

      {loading && <CircularProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {users && (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Created</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id} hover>
                  <TableCell>{user.name}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={user.role}
                      color={user.role === 'Admin' ? 'primary' : 'default'}
                    />
                  </TableCell>
                  <TableCell>{formatDate(user.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={dialogOpen} onClose={closeDialog} fullWidth maxWidth="xs">
        <DialogTitle>Add user</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}

          <TextField
            label="Name"
            value={form.name}
            onChange={handleChange('name')}
            required
            autoFocus
          />
          <TextField
            label="Email"
            type="email"
            value={form.email}
            onChange={handleChange('email')}
            required
          />
          <TextField
            label="Password"
            type="password"
            value={form.password}
            onChange={handleChange('password')}
            required
            helperText="At least 8 characters"
          />
          <TextField select label="Role" value={form.role} onChange={handleChange('role')}>
            {ROLES.map((role) => (
              <MenuItem key={role} value={role}>
                {role}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>

        <DialogActions>
          <Button onClick={closeDialog}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Creating...' : 'Create user'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
