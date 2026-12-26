import { useEffect, useRef, useState } from 'react'
import { sha256 } from 'js-sha256'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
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
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom'
import {
  exportTasks,
  getCategories,
  getTasks,
  importTasks,
} from '../api/tasks'
import { getErrorMessage } from '../api/errors'
import { tokenStorage } from '../api/client'
import { beginImport } from '../api/pendingImports'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { PriorityChip, StatusChip } from '../components/TaskChips'
import { PRIORITIES, STATUSES, STATUS_LABELS } from '../constants'
import { formatDate } from '../utils/format'

const ALL = 'all'
const MAX_SEARCH_LENGTH = 100
const MAX_IMPORT_BYTES = 1024 * 1024

const createIdempotencyKey = () => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16)
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

function TaskSearchForm({ initialValue, onSearch }) {
  const [searchText, setSearchText] = useState(
    initialValue.slice(0, MAX_SEARCH_LENGTH),
  )

  const handleSubmit = (event) => {
    event.preventDefault()
    onSearch(searchText.trim())
  }

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      sx={{ display: 'flex', gap: 1, alignItems: 'center' }}
    >
      <TextField
        size="small"
        label="Search tasks"
        placeholder="Title or description"
        value={searchText}
        onChange={(event) =>
          setSearchText(event.target.value.slice(0, MAX_SEARCH_LENGTH))
        }
        inputProps={{ maxLength: MAX_SEARCH_LENGTH }}
        sx={{ minWidth: 220 }}
      />
      <Button type="submit" variant="outlined">
        Search
      </Button>
    </Box>
  )
}

export default function TaskListPage() {
  const navigate = useNavigate()
  const { isAdmin, token, user } = useAuth()
  const userId = user?.id ?? token
  const [searchParams, setSearchParams] = useSearchParams()

  const fileInputRef = useRef(null)
  const mountedRef = useRef(false)
  const tokenRef = useRef(token)
  const importLockRef = useRef(false)

  useEffect(() => {
    tokenRef.current = token
  }, [token])

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
    }
  }, [])

  const [refreshCount, setRefreshCount] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [transferMessage, setTransferMessage] = useState(null)

  const rawStatus = searchParams.get('status') ?? ''
  const rawPriority = searchParams.get('priority') ?? ''
  const rawCategory = searchParams.get('categoryId') ?? ''
  const rawSearch = searchParams.get('search') ?? ''

  const filters = {
    status: STATUSES.includes(rawStatus) ? rawStatus : '',
    priority: PRIORITIES.includes(rawPriority) ? rawPriority : '',
    categoryId: /^\d+$/.test(rawCategory) ? rawCategory : '',
    search: rawSearch.trim().slice(0, MAX_SEARCH_LENGTH),
  }

  const tasks = useApi(
    () => getTasks(filters, token),
    `tasks:${token ?? ''}|${filters.status}|${filters.priority}|${filters.categoryId}|${filters.search}|${refreshCount}`,
  )

  const categories = useApi(getCategories, 'categories')

  const handleFilterChange = (field) => (event) => {
    const next = new URLSearchParams(searchParams)

    if (event.target.value === ALL) {
      next.delete(field)
    } else {
      next.set(field, event.target.value)
    }

    setSearchParams(next, { replace: true })
  }

  const handleSearch = (search) => {
    const next = new URLSearchParams(searchParams)

    if (search) {
      next.set('search', search)
    } else {
      next.delete('search')
    }

    setSearchParams(next, { replace: true })
  }

  const clearFilters = () => {
    setSearchParams({}, { replace: true })
  }

  const handleExport = async () => {
    const exportToken = token

    if (!exportToken) {
      setTransferMessage({
        severity: 'error',
        message: 'Your session has expired. Please log in again.',
      })
      return
    }

    setExporting(true)
    setTransferMessage(null)

    const isCurrentSession = () =>
      mountedRef.current &&
      tokenRef.current === exportToken &&
      tokenStorage.get() === exportToken

    try {
      const blob = await exportTasks(exportToken)

      if (!isCurrentSession()) return

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = 'tasks.csv'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      setTransferMessage({
        severity: 'success',
        message: 'Tasks exported successfully.',
      })
    } catch (error) {
      if (!isCurrentSession()) return

      setTransferMessage({
        severity: 'error',
        message: getErrorMessage(error),
      })
    } finally {
      if (mountedRef.current) {
        setExporting(false)
      }
    }
  }

  const handleImport = async (event) => {
    const file = event.target.files?.[0]
    const importToken = token

    event.target.value = ''

    if (!file) return

    if (file.size > MAX_IMPORT_BYTES) {
      setTransferMessage({
        severity: 'error',
        message: 'The file is larger than 1 MB.',
      })
      return
    }

    if (!importToken) {
      setTransferMessage({
        severity: 'error',
        message: 'Your session has expired. Please log in again.',
      })
      return
    }

    if (importLockRef.current) {
      return
    }

    importLockRef.current = true
    setImporting(true)
    setTransferMessage(null)

    let importAttempt = null
    let resolved = false

    const isCurrentSession = () =>
      mountedRef.current &&
      tokenRef.current === importToken &&
      tokenStorage.get() === importToken

    try {
      let fileFingerprint

      try {
        fileFingerprint = sha256(await file.arrayBuffer())
      } catch {
        if (isCurrentSession()) {
          setTransferMessage({
            severity: 'error',
            message: 'Could not read the selected file.',
          })
        }
        return
      }

      if (!isCurrentSession()) return

      importAttempt = beginImport(
        userId,
        fileFingerprint,
        createIdempotencyKey,
      )

      const result = await importTasks(
        file,
        importToken,
        importAttempt.key,
      )

      // The server acknowledged the import. The key can be released
      // once all overlapping attempts using it have settled.
      resolved = true

      if (!isCurrentSession()) return

      setRefreshCount((count) => count + 1)

      setTransferMessage({
        severity: result.errors?.length ? 'warning' : 'success',
        message: `${result.imported} task(s) imported successfully. ${
          result.errors?.length ?? 0
        } row(s) rejected.`,
        errors: result.errors ?? [],
      })
    } catch (error) {
      const status = error?.response?.status

      // Keep the key for network errors and server errors so a retry
      // can safely reuse the same idempotency key.
      resolved = Boolean(status) && status < 500

      if (!isCurrentSession()) return

      setTransferMessage({
        severity: 'error',
        message: getErrorMessage(error),
      })
    } finally {
      importAttempt?.settle(resolved)
      importLockRef.current = false

      if (mountedRef.current) {
        setImporting(false)
      }
    }
  }

  const hasFilters = Boolean(
    filters.status || filters.priority || filters.categoryId || filters.search,
  )

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 2,
          mb: 3,
        }}
      >
        <Typography variant="h5" component="h1">
          Tasks
        </Typography>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            onClick={handleExport}
            disabled={exporting || importing}
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>

          <Button
            variant="outlined"
            component="label"
            disabled={importing || exporting}
          >
            {importing ? 'Importing...' : 'Import CSV'}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={handleImport}
            />
          </Button>

          <Button
            variant="contained"
            onClick={() => navigate('/tasks/new')}
          >
            New task
          </Button>
        </Box>
      </Box>

      {transferMessage && (
        <Alert
          severity={transferMessage.severity}
          sx={{ mb: 2 }}
          onClose={() => setTransferMessage(null)}
        >
          {transferMessage.message}

          {transferMessage.errors?.length > 0 && (
            <Box component="ul" sx={{ mt: 1, mb: 0 }}>
              {transferMessage.errors.map((error, index) => (
                <li key={`${error.row}-${index}`}>
                  Row {error.row}: {error.message}
                </li>
              ))}
            </Box>
          )}
        </Alert>
      )}

      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2,
          mb: 3,
          alignItems: 'center',
        }}
      >
        <TaskSearchForm
          key={rawSearch}
          initialValue={rawSearch}
          onSearch={handleSearch}
        />

        <TextField
          select
          size="small"
          label="Status"
          value={filters.status || ALL}
          onChange={handleFilterChange('status')}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value={ALL}>All</MenuItem>
          {STATUSES.map((status) => (
            <MenuItem key={status} value={status}>
              {STATUS_LABELS[status]}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          size="small"
          label="Priority"
          value={filters.priority || ALL}
          onChange={handleFilterChange('priority')}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value={ALL}>All</MenuItem>
          {PRIORITIES.map((priority) => (
            <MenuItem key={priority} value={priority}>
              {priority}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          size="small"
          label="Category"
          value={filters.categoryId || ALL}
          onChange={handleFilterChange('categoryId')}
          disabled={categories.loading}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value={ALL}>All</MenuItem>
          {(categories.data ?? []).map((category) => (
            <MenuItem key={category.id} value={String(category.id)}>
              {category.name}
            </MenuItem>
          ))}
        </TextField>

        {hasFilters && (
          <Button onClick={clearFilters}>Clear filters</Button>
        )}
      </Box>

      {categories.error && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Could not load categories: {categories.error}
        </Alert>
      )}

      {tasks.loading && <CircularProgress />}
      {tasks.error && <Alert severity="error">{tasks.error}</Alert>}

      {tasks.data && tasks.data.length === 0 && (
        <Alert
          severity="info"
          action={
            !hasFilters && (
              <Button
                color="inherit"
                size="small"
                onClick={() => navigate('/tasks/new')}
              >
                Create task
              </Button>
            )
          }
        >
          {hasFilters
            ? 'No tasks match the selected filters.'
            : 'You have no tasks yet.'}
        </Alert>
      )}

      {tasks.data && tasks.data.length > 0 && (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Title</TableCell>
                <TableCell>Category</TableCell>
                <TableCell>Priority</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Due date</TableCell>
                {isAdmin && <TableCell>Assigned to</TableCell>}
              </TableRow>
            </TableHead>

            <TableBody>
              {tasks.data.map((task) => (
                <TableRow key={task.id} hover>
                  <TableCell>
                    <Link
                      component={RouterLink}
                      to={`/tasks/${task.id}`}
                      underline="hover"
                    >
                      {task.title}
                    </Link>
                  </TableCell>

                  <TableCell>{task.categoryName ?? '-'}</TableCell>

                  <TableCell>
                    <PriorityChip priority={task.priority} />
                  </TableCell>

                  <TableCell>
                    <StatusChip status={task.status} />
                  </TableCell>

                  <TableCell>{formatDate(task.dueDate)}</TableCell>

                  {isAdmin && (
                    <TableCell>
                      {task.assignedToUserName ?? '-'}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  )
}
