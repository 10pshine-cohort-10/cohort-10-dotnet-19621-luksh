import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import TaskListPage from './TaskListPage'
import { exportTasks, importTasks } from '../api/tasks'
import { tokenStorage } from '../api/client'

const OriginalURL = globalThis.URL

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

describe('TaskListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    // Match the token used by the mocked AuthContext.
    tokenStorage.set('test-session-token')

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
      sessionToken: 'test-session-token',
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
    mocks.useAuth.mockReturnValue({ isAdmin: true })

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
      expect(exportTasks).toHaveBeenCalledOnce()
      expect(
        screen.getByText('Tasks exported successfully.'),
      ).toBeInTheDocument()
    })

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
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
      expect(importTasks).toHaveBeenCalledWith(file, 'test-session-token')
      expect(
        screen.getByText('2 task(s) imported successfully. 0 row(s) rejected.'),
      ).toBeInTheDocument()
    })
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

    expect(screen.getByText(/Row 3: Title is required\./i)).toBeInTheDocument()
  })

  it('rejects CSV files larger than 1 MB without calling the API', async () => {
    const user = userEvent.setup()

    renderPage()

    const oversizedFile = new File(
      [new Uint8Array(1_048_577)],
      'large-tasks.csv',
      { type: 'text/csv' },
    )

    const fileInput = document.querySelector('input[type="file"]')
    await user.upload(fileInput, oversizedFile)

    expect(
      await screen.findByText('CSV file must not exceed 1 MB.'),
    ).toBeInTheDocument()

    expect(importTasks).not.toHaveBeenCalled()
  })

  it('does not start a second import while the first import is pending', async () => {
    let resolveImport

    importTasks.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveImport = resolve
        }),
    )

    renderPage()

    const fileInput = document.querySelector('input[type="file"]')
    const file = new File(['Title\nTest task'], 'tasks.csv', {
      type: 'text/csv',
    })

    fireEvent.change(fileInput, {
      target: { files: [file] },
    })

    expect(importTasks).toHaveBeenCalledOnce()

    fireEvent.change(fileInput, {
      target: { files: [file] },
    })

    expect(importTasks).toHaveBeenCalledOnce()

    resolveImport({ imported: 1, errors: [] })

    await waitFor(() => {
      expect(
        screen.getByText('1 task(s) imported successfully. 0 row(s) rejected.'),
      ).toBeInTheDocument()
    })
  })
})
