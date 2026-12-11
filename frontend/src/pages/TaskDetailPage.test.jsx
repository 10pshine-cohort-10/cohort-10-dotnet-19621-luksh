
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import TaskDetailPage from './TaskDetailPage'
import { STATUSES, STATUS_LABELS } from '../constants'

const mocks = vi.hoisted(() => ({
  useApi: vi.fn(),
  getTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  task: null,
  error: '',
  loading: false,
}))

vi.mock('../api/useApi', () => ({
  useApi: mocks.useApi,
}))

vi.mock('../api/tasks', () => ({
  getTask: mocks.getTask,
  updateTask: mocks.updateTask,
  deleteTask: mocks.deleteTask,
}))

const initialTask = {
  id: 1,
  title: 'Test task',
  description: 'This is a test description.',
  status: 'Pending',
  priority: 'Medium',
  dueDate: '2026-12-20',
  categoryName: 'Work',
  assignedToUserName: 'Ali',
  createdAt: '2026-12-01',
}

function LocationDisplay() {
  const location = useLocation()

  return <div data-testid="location">{location.pathname}</div>
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/tasks/1']}>
      <LocationDisplay />
      <Routes>
        <Route path="/tasks/:id" element={<TaskDetailPage />} />
        <Route path="/tasks/:id/edit" element={<div>Edit task page</div>} />
        <Route path="/tasks" element={<div>Tasks page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('TaskDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mocks.task = initialTask
    mocks.error = ''
    mocks.loading = false

    mocks.useApi.mockImplementation(() => ({
      data: mocks.task,
      error: mocks.error,
      loading: mocks.loading,
    }))

    mocks.getTask.mockResolvedValue(initialTask)
    mocks.updateTask.mockResolvedValue({})
    mocks.deleteTask.mockResolvedValue({})
  })

  it('shows the loading state', () => {
    mocks.loading = true
    mocks.task = null

    renderPage()

    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('shows an error when task loading fails', () => {
    mocks.error = 'Unable to load task.'
    mocks.task = null

    renderPage()

    expect(screen.getByText('Unable to load task.')).toBeInTheDocument()
  })

  it('renders task details', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Test task' })).toBeInTheDocument()
    expect(screen.getByText('This is a test description.')).toBeInTheDocument()
    expect(screen.getByText('Work')).toBeInTheDocument()
    expect(screen.getByText('Ali')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Change status' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('shows fallback text when optional task details are missing', () => {
    mocks.task = {
      ...initialTask,
      description: '',
      categoryName: null,
      assignedToUserName: null,
      dueDate: null,
    }

    renderPage()

    expect(screen.getByText('No description.')).toBeInTheDocument()
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(2)
  })

  it('navigates back to the tasks page', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Back to tasks' }))

    expect(screen.getByText('Tasks page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/tasks')
  })

  it('navigates to the edit task page', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Edit' }))

    expect(screen.getByText('Edit task page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/tasks/1/edit')
  })

  it('updates the task status successfully', async () => {
    const user = userEvent.setup()
    const nextStatus = STATUSES.find((status) => status !== initialTask.status)

    renderPage()

    await user.click(screen.getByRole('combobox', { name: 'Change status' }))
    await user.click(
      screen.getByRole('option', { name: STATUS_LABELS[nextStatus] }),
    )

    await waitFor(() => {
      expect(mocks.updateTask).toHaveBeenCalledWith(
        '1',
        expect.objectContaining({ status: nextStatus }),
      )
    })
  })

  it('shows an error when status update fails', async () => {
    const user = userEvent.setup()
    const nextStatus = STATUSES.find((status) => status !== initialTask.status)

    mocks.updateTask.mockRejectedValue({
      response: {
        status: 400,
        data: { message: 'Status update failed.' },
      },
    })

    renderPage()

    await user.click(screen.getByRole('combobox', { name: 'Change status' }))
    await user.click(
      screen.getByRole('option', { name: STATUS_LABELS[nextStatus] }),
    )

    expect(await screen.findByText('Status update failed.')).toBeInTheDocument()
  })

  it('closes the delete confirmation when Cancel is clicked', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    const dialog = screen.getByRole('dialog')

    expect(dialog).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    expect(mocks.deleteTask).not.toHaveBeenCalled()
  })

  it('deletes the task and navigates to the tasks page', async () => {
    const user = userEvent.setup()

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    const dialog = screen.getByRole('dialog')

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => {
      expect(mocks.deleteTask).toHaveBeenCalledWith('1')
      expect(screen.getByText('Tasks page')).toBeInTheDocument()
    })
  })

  it('shows an error when task deletion fails', async () => {
    const user = userEvent.setup()

    mocks.deleteTask.mockRejectedValue({
      response: {
        status: 400,
        data: { message: 'Task deletion failed.' },
      },
    })

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    const dialog = screen.getByRole('dialog')

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(
      await screen.findByText('Task deletion failed.'),
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})
