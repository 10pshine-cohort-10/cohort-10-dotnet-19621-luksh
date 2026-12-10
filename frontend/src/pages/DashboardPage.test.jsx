
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  MemoryRouter,
  Routes,
  Route,
  useLocation,
} from 'react-router-dom'
import DashboardPage from './DashboardPage'

const mocks = vi.hoisted(() => ({
  useApi: vi.fn(),
  isAdmin: false,
  user: { name: 'Test User' },
}))

vi.mock('../api/useApi', () => ({
  useApi: mocks.useApi,
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    isAdmin: mocks.isAdmin,
    user: mocks.user,
  }),
}))

function LocationDisplay() {
  const location = useLocation()

  return (
    <div data-testid="current-location">
      {location.pathname}{location.search}
    </div>
  )
}

function renderPage(path = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/tasks" element={<div>Tasks page</div>} />
        <Route path="/tasks/new" element={<div>New task page</div>} />
      </Routes>
      <LocationDisplay />
    </MemoryRouter>,
  )
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mocks.isAdmin = false
    mocks.user = { name: 'Test User' }

    mocks.useApi.mockReturnValue({
      data: null,
      error: '',
      loading: true,
    })
  })

  it('renders the dashboard loading state', () => {
    renderPage()

    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('renders an error message when the API request fails', () => {
    mocks.useApi.mockReturnValue({
      data: null,
      error: 'Failed to load dashboard',
      loading: false,
    })

    renderPage()

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Failed to load dashboard',
    )
  })

  it('shows a welcome message for regular users', () => {
    renderPage()

    expect(
      screen.getByText('Welcome, Test User. These are your tasks.'),
    ).toBeInTheDocument()
  })

  it('shows the admin dashboard message for admins', () => {
    mocks.isAdmin = true

    renderPage()

    expect(
      screen.getByText('Task counts across all users.'),
    ).toBeInTheDocument()
  })

  it('renders task counts and total when dashboard data is available', () => {
    mocks.useApi.mockReturnValue({
      data: {
        pending: 4,
        inProgress: 3,
        completed: 8,
        total: 15,
      },
      error: '',
      loading: false,
    })

    renderPage()

    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('8')).toBeInTheDocument()
    expect(screen.getByText('Total tasks: 15')).toBeInTheDocument()
  })

  it('navigates to pending tasks when the Pending card is clicked', async () => {
    const user = userEvent.setup()

    mocks.useApi.mockReturnValue({
      data: {
        pending: 4,
        inProgress: 3,
        completed: 8,
        total: 15,
      },
      error: '',
      loading: false,
    })

    renderPage()

    await user.click(screen.getByRole('button', { name: /Pending/i }))

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks?status=Pending',
    )
  })

  it('navigates to in-progress tasks when that card is clicked', async () => {
    const user = userEvent.setup()

    mocks.useApi.mockReturnValue({
      data: {
        pending: 4,
        inProgress: 3,
        completed: 8,
        total: 15,
      },
      error: '',
      loading: false,
    })

    renderPage()

    await user.click(screen.getByRole('button', { name: /In Progress/i }))

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks?status=InProgress',
    )
  })

  it('navigates to completed tasks when the Completed card is clicked', async () => {
    const user = userEvent.setup()

    mocks.useApi.mockReturnValue({
      data: {
        pending: 4,
        inProgress: 3,
        completed: 8,
        total: 15,
      },
      error: '',
      loading: false,
    })

    renderPage()

    await user.click(screen.getByRole('button', { name: /Completed/i }))

    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks?status=Completed',
    )
  })

  it('navigates to all tasks when View all tasks is clicked', async () => {
    const user = userEvent.setup()

    mocks.useApi.mockReturnValue({
      data: {
        pending: 4,
        inProgress: 3,
        completed: 8,
        total: 15,
      },
      error: '',
      loading: false,
    })

    renderPage()

    await user.click(screen.getByRole('button', { name: 'View all tasks' }))

    expect(screen.getByText('Tasks page')).toBeInTheDocument()
    expect(screen.getByTestId('current-location')).toHaveTextContent('/tasks')
  })

  it('navigates to the new task page when New task is clicked', async () => {
    const user = userEvent.setup()

    mocks.useApi.mockReturnValue({
      data: {
        pending: 4,
        inProgress: 3,
        completed: 8,
        total: 15,
      },
      error: '',
      loading: false,
    })

    renderPage()

    await user.click(screen.getByRole('button', { name: 'New task' }))

    expect(screen.getByText('New task page')).toBeInTheDocument()
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/tasks/new',
    )
  })
})
