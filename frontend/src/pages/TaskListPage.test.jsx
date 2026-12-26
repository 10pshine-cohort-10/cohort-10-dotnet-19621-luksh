import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TaskListPage from './TaskListPage'
import { exportTasks, importTasks } from '../api/tasks'
import { clearPendingImports } from '../api/pendingImports'

const OriginalURL = globalThis.URL
const TEST_SESSION_TOKEN = 'test-session-token'

const mocks = vi.hoisted(() => ({
  useApi: vi.fn(),
  useAuth: vi.fn(),
}))

vi.mock('../api/tasks', () => ({
  exportTasks: vi.fn(),
  importTasks: vi.fn(),
  getCategories: vi.fn(),
  getTasks: vi.fn(),
}))

vi.mock('../api/errors', () => ({
  getErrorMessage: (error) => error?.message || 'Something went wrong',
}))

vi.mock('../api/useApi', () => ({
  useApi: mocks.useApi,
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: mocks.useAuth,
}))

function LocationDisplay() {
  const location = useLocation()

  return (
    <div data-testid="current-location">
      {location.pathname}
      {location.search}
    </div>
  )
}

const sampleTasks = [
  {
    id: 1,
    title: 'Complete project',
    categoryName: 'Work',
    priority: 'High',
    status: 'Pending',
    dueDate: '2026-12-15T00:00:00Z',
    assignedToUserName: 'Ali',
  },
]

const sampleCategories = [
  { id: 1, name: 'Work' },
  { id: 2, name: 'Personal' },
]

let tasksResult
let categoriesResult

function renderPage(initialEntry = '/tasks') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="*" element={<TaskListPage />} />
      </Routes>
      <LocationDisplay />
    </MemoryRouter>,
  )
}

function clearStoredSession() {
  localStorage.setItem(
    'session',
    JSON.stringify({ token: null, user: null }),
  )
  localStorage.removeItem('token')
}

describe('TaskListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearPendingImports()

    localStorage.clear()
    localStorage.setItem(
      'session',
      JSON.stringify({ token: TEST_SESSION_TOKEN, user: null }),
    )

    tasksResult = {
      data: sampleTasks,
      loading: false,
      error: null,
    }

    categoriesResult = {
      data: sampleCategories,
      loading: false,
      error: null,
    }

    mocks.useAuth.mockReturnValue({
      isAdmin: false,
      token: TEST_SESSION_TOKEN,
    })

    mocks.useApi.mockImplementation((fetcher, key) => {
      return key === 'categories' ? categoriesResult : tasksResult
    })

    vi.stubGlobal(
      'URL',
      class extends OriginalURL {
        static createObjectURL = vi.fn(() => 'blob:test-url')
        static revokeObjectURL = vi.fn()
      },
    )
  })

  it('renders the page title and New task button', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Tasks' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'New task' }),
    ).toBeInTheDocument()
  })

  it('renders the loading indicator', () => {
    tasksResult = {
      data: null,
      loading: true,
      error: null,
    }

    renderPage()

    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('renders an error message', () => {
    tasksResult = {
      data: null,
      loading: false,
      error: 'Unable to load tasks',
    }

    renderPage()

    expect(
      screen.getByText('Unable to load tasks'),
    ).toBeInTheDocument()
  })

  it('shows the empty state when there are no tasks', () => {
    tasksResult = {
      data: [],
      loading: false,
      error: null,
    }

    renderPage()

    expect(
      screen.getByText('You have no tasks yet.'),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Create task' }),
    ).toBeInTheDocument()
  })

  it('navigates to the new task page from the empty state', async () => {
    const user = userEvent.setup()

    tasksResult = {
      data: [],
      loading: false,
      error: null,
    }

    renderPage()

    await user.click(
      screen.getByRole('button', { name: 'Create task' }),
    )

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks/new',
    )
  })

  it('shows a different empty message when filters are applied', () => {
    tasksResult = {
      data: [],
      loading: false,
      error: null,
    }

    renderPage('/tasks?status=Pending')

    expect(
      screen.getByText('No tasks match the selected filters.'),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('button', { name: 'Create task' }),
    ).not.toBeInTheDocument()
  })

  it('renders task details for a regular user', () => {
    renderPage()

    expect(screen.getByText('Complete project')).toBeInTheDocument()
    expect(screen.getByText('Work')).toBeInTheDocument()
    expect(screen.queryByText('Ali')).not.toBeInTheDocument()

    expect(
      screen.getByRole('columnheader', { name: 'Title' }),
    ).toBeInTheDocument()
  })

  it('shows the Assigned to column for an admin', () => {
    mocks.useAuth.mockReturnValue({
      isAdmin: true,
      token: TEST_SESSION_TOKEN,
    })

    renderPage()

    expect(
      screen.getByRole('columnheader', { name: 'Assigned to' }),
    ).toBeInTheDocument()

    expect(screen.getByText('Ali')).toBeInTheDocument()
  })

  it('navigates to task details when a task title is clicked', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('link', { name: 'Complete project' }))

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks/1',
    )
  })

  it('navigates to the new task page when New task is clicked', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('button', { name: 'New task' }))

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks/new',
    )
  })

  it('updates the status filter in the URL', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('combobox', { name: 'Status' }))
    await user.click(screen.getByRole('option', { name: 'Pending' }))

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/tasks?status=Pending',
      )
    })
  })

  it('clears all selected filters', async () => {
    const user = userEvent.setup()

    renderPage('/tasks?status=Pending&priority=High')

    await user.click(
      screen.getByRole('button', { name: 'Clear filters' }),
    )

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/tasks',
      )
    })

    expect(
      screen.queryByRole('button', { name: 'Clear filters' }),
    ).not.toBeInTheDocument()
  })

  it('loads category options in the Category filter', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('combobox', { name: 'Category' }))

    expect(screen.getByRole('option', { name: 'Work' })).toBeInTheDocument()
    expect(
      screen.getByRole('option', { name: 'Personal' }),
    ).toBeInTheDocument()
  })

  it('updates the search parameter in the URL when search is submitted', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.type(
      screen.getByRole('textbox', { name: 'Search tasks' }),
      'project',
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/tasks?search=project',
      )
    })
  })

  it('preserves existing filters when search is submitted', async () => {
    const user = userEvent.setup()

    renderPage('/tasks?status=Pending')

    await user.type(
      screen.getByRole('textbox', { name: 'Search tasks' }),
      'project',
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/tasks?status=Pending&search=project',
      )
    })
  })

  it('clears the search parameter when Clear filters is clicked', async () => {
    const user = userEvent.setup()

    renderPage('/tasks?search=project')

    await user.click(
      screen.getByRole('button', { name: 'Clear filters' }),
    )

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/tasks',
      )
    })
  })

  it('exports tasks and shows a success message', async () => {
    const user = userEvent.setup()
    const blob = new Blob(['Title\nTest task'], { type: 'text/csv' })
    exportTasks.mockResolvedValue(blob)

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    await waitFor(() => {
      expect(exportTasks).toHaveBeenCalledWith(TEST_SESSION_TOKEN)
      expect(
        screen.getByText('Tasks exported successfully.'),
      ).toBeInTheDocument()
    })

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
  })

  it('does not download an export after the account session changes', async () => {
    const user = userEvent.setup()
    const blob = new Blob(['Title\nTest task'], { type: 'text/csv' })
    let resolveExport

    exportTasks.mockReturnValue(
      new Promise((resolve) => {
        resolveExport = resolve
      }),
    )

    const page = renderPage()

    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    expect(exportTasks).toHaveBeenCalledWith(TEST_SESSION_TOKEN)

    mocks.useAuth.mockReturnValue({
      isAdmin: false,
      token: 'different-session-token',
    })

    localStorage.setItem(
      'session',
      JSON.stringify({ token: 'different-session-token', user: null }),
    )

    page.rerender(
      <MemoryRouter initialEntries={['/tasks']}>
        <Routes>
          <Route path="*" element={<TaskListPage />} />
        </Routes>
        <LocationDisplay />
      </MemoryRouter>,
    )

    await act(async () => {
      resolveExport(blob)
    })

    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(
      screen.queryByText('Tasks exported successfully.'),
    ).not.toBeInTheDocument()
  })

  it('does not download an export after a matching 401 clears the stored session', async () => {
    const user = userEvent.setup()
    const blob = new Blob(['Title\nTest task'], { type: 'text/csv' })
    let resolveExport

    exportTasks.mockReturnValue(
      new Promise((resolve) => {
        resolveExport = resolve
      }),
    )

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    expect(exportTasks).toHaveBeenCalledWith(TEST_SESSION_TOKEN)

    clearStoredSession()

    await act(async () => {
      resolveExport(blob)
    })

    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(
      screen.queryByText('Tasks exported successfully.'),
    ).not.toBeInTheDocument()
  })

  it('does not download an export after the page unmounts', async () => {
    const user = userEvent.setup()
    const blob = new Blob(['Title\nTest task'], { type: 'text/csv' })
    let resolveExport

    exportTasks.mockReturnValue(
      new Promise((resolve) => {
        resolveExport = resolve
      }),
    )

    const page = renderPage()

    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    expect(exportTasks).toHaveBeenCalledWith(TEST_SESSION_TOKEN)

    page.unmount()

    await act(async () => {
      resolveExport(blob)
    })

    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('shows an error when CSV export fails', async () => {
    const user = userEvent.setup()
    exportTasks.mockRejectedValue(new Error('Export failed'))

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    expect(await screen.findByText('Export failed')).toBeInTheDocument()
  })

  it('imports a CSV file and shows the result', async () => {
    const user = userEvent.setup()
    const result = { imported: 2, errors: [] }
    importTasks.mockResolvedValue(result)

    renderPage()

    const file = new File(['Title\nTest task'], 'tasks.csv', {
      type: 'text/csv',
    })

    const fileInput = document.querySelector('input[type="file"]')
    await user.upload(fileInput, file)

    await waitFor(() => {
      expect(importTasks).toHaveBeenCalledWith(
        file,
        TEST_SESSION_TOKEN,
        expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
        ),
      )

      expect(
        screen.getByText('2 task(s) imported successfully. 0 row(s) rejected.'),
      ).toBeInTheDocument()
    })
  })

  it('does not start an import if the session is cleared while the file is being read', async () => {
    const user = userEvent.setup()
    let resolveFileRead

    const file = new File(['Title\nTest task'], 'tasks.csv', {
      type: 'text/csv',
    })

    Object.defineProperty(file, 'arrayBuffer', {
      configurable: true,
      value: () =>
        new Promise((resolve) => {
          resolveFileRead = resolve
        }),
    })

    renderPage()

    const fileInput = document.querySelector('input[type="file"]')

    await user.upload(fileInput, file)

    await waitFor(() => {
      expect(resolveFileRead).toBeDefined()
    })

    clearStoredSession()

    await act(async () => {
      resolveFileRead(new TextEncoder().encode('Title\nTest task').buffer)
    })

    expect(importTasks).not.toHaveBeenCalled()
  })

  it('reuses the pending idempotency key after the page is unmounted and remounted', async () => {
    const user = userEvent.setup()

    const file = new File(['Title\nTest task'], 'tasks.csv', {
      type: 'text/csv',
    })

    importTasks.mockRejectedValueOnce({
      response: { status: 503 },
      message: 'Temporary server error',
    })

    const firstPage = renderPage()

    const firstFileInput = document.querySelector('input[type="file"]')

    await user.upload(firstFileInput, file)

    await waitFor(() => {
      expect(importTasks).toHaveBeenCalledTimes(1)
    })

    const firstIdempotencyKey = importTasks.mock.calls[0][2]

    expect(firstIdempotencyKey).toEqual(expect.any(String))

    firstPage.unmount()

    importTasks.mockResolvedValueOnce({
      imported: 1,
      errors: [],
    })

    renderPage()

    const secondFileInput = document.querySelector('input[type="file"]')

    await user.upload(secondFileInput, file)

    await waitFor(() => {
      expect(importTasks).toHaveBeenCalledTimes(2)
    })

    const secondIdempotencyKey = importTasks.mock.calls[1][2]

    expect(secondIdempotencyKey).toBe(firstIdempotencyKey)
  })

  it('shows rejected rows after CSV import', async () => {
    const user = userEvent.setup()
    importTasks.mockResolvedValue({
      imported: 1,
      errors: [{ row: 3, message: 'Title is required.' }],
    })

    renderPage()

    const file = new File(['Title\nTest task'], 'tasks.csv', {
      type: 'text/csv',
    })

    const fileInput = document.querySelector('input[type="file"]')
    await user.upload(fileInput, file)

    expect(
      await screen.findByText('1 task(s) imported successfully. 1 row(s) rejected.'),
    ).toBeInTheDocument()

    expect(importTasks).toHaveBeenCalledWith(
      file,
      TEST_SESSION_TOKEN,
      expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      ),
    )

    expect(screen.getByText(/Row 3: Title is required\./i)).toBeInTheDocument()
  })
})
