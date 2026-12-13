
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'

const { mockAuth } = vi.hoisted(() => ({
  mockAuth: {
    current: {
      sessionVersion: 0,
      isAuthenticated: true,
      isAdmin: false,
      user: { name: 'Test User' },
      logout: vi.fn(),
    },
  },
}))

vi.mock('./auth/AuthContext', () => ({
  useAuth: () => mockAuth.current,
}))

vi.mock('./pages/LoginPage', () => ({
  default: () => <div>Login Page Content</div>,
}))

vi.mock('./pages/SignupPage', () => ({
  default: () => <div>Signup Page Content</div>,
}))

vi.mock('./pages/DashboardPage', () => ({
  default: () => <div>Dashboard Page Content</div>,
}))

vi.mock('./pages/TaskListPage', () => ({
  default: () => <div>Task List Page Content</div>,
}))

vi.mock('./pages/NewTaskPage', () => ({
  default: () => <div>New Task Page Content</div>,
}))

vi.mock('./pages/TaskDetailPage', () => ({
  default: () => <div>Task Detail Page Content</div>,
}))

vi.mock('./pages/EditTaskPage', () => ({
  default: () => <div>Edit Task Page Content</div>,
}))

vi.mock('./pages/ProfilePage', () => ({
  default: () => <div>Profile Page Content</div>,
}))

vi.mock('./pages/AdminUsersPage', () => ({
  default: () => <div>Admin Users Page Content</div>,
}))

const renderApp = (initialEntry) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <App />
    </MemoryRouter>,
  )

describe('App routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockAuth.current = {
      sessionVersion: 0,
      isAuthenticated: true,
      isAdmin: false,
      user: { name: 'Test User' },
      logout: vi.fn(),
    }
  })

  it('renders the login page without authentication', () => {
    mockAuth.current.isAuthenticated = false
    renderApp('/login')

    expect(screen.getByText('Login Page Content')).toBeInTheDocument()
  })

  it('renders the signup page without authentication', () => {
    mockAuth.current.isAuthenticated = false
    renderApp('/signup')

    expect(screen.getByText('Signup Page Content')).toBeInTheDocument()
  })

  it('renders the dashboard for an authenticated user', () => {
    renderApp('/dashboard')

    expect(screen.getByText('Dashboard Page Content')).toBeInTheDocument()
    expect(screen.getByText('Task Management')).toBeInTheDocument()
  })

  it('redirects unauthenticated users to login', () => {
    mockAuth.current.isAuthenticated = false
    renderApp('/dashboard')

    expect(screen.getByText('Login Page Content')).toBeInTheDocument()
  })

  it('renders the tasks page for an authenticated user', () => {
    renderApp('/tasks')

    expect(screen.getByText('Task List Page Content')).toBeInTheDocument()
  })

  it('renders the new task page', () => {
    renderApp('/tasks/new')

    expect(screen.getByText('New Task Page Content')).toBeInTheDocument()
  })

  it('renders the task detail page', () => {
    renderApp('/tasks/123')

    expect(screen.getByText('Task Detail Page Content')).toBeInTheDocument()
  })

  it('renders the edit task page', () => {
    renderApp('/tasks/123/edit')

    expect(screen.getByText('Edit Task Page Content')).toBeInTheDocument()
  })

  it('renders the profile page', () => {
    renderApp('/profile')

    expect(screen.getByText('Profile Page Content')).toBeInTheDocument()
  })

  it('allows admins to access the admin users page', () => {
    mockAuth.current.isAdmin = true
    renderApp('/admin/users')

    expect(screen.getByText('Admin Users Page Content')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
  })

  it('redirects non-admin users from admin page to dashboard', () => {
    renderApp('/admin/users')

    expect(screen.getByText('Dashboard Page Content')).toBeInTheDocument()
    expect(screen.queryByText('Admin Users Page Content')).not.toBeInTheDocument()
  })

  it('redirects unknown routes to dashboard', () => {
    renderApp('/unknown-route')

    expect(screen.getByText('Dashboard Page Content')).toBeInTheDocument()
  })
})
