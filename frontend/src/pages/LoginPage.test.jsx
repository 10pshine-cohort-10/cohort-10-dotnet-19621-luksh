import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import LoginPage from './LoginPage'

const { mockLogin, mockUseAuth } = vi.hoisted(() => ({
  mockLogin: vi.fn(),
  mockUseAuth: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: mockUseAuth,
}))

vi.mock('../api/errors', () => ({
  getErrorMessage: vi.fn((error, fallback) => error?.message || fallback),
}))

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseAuth.mockReturnValue({
      login: mockLogin,
      isAuthenticated: false,
    })

    mockLogin.mockResolvedValue({})
  })

  const renderPage = (initialEntry = '/login') =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>Dashboard Page</div>} />
          <Route path="/tasks" element={<div>Tasks Page</div>} />
          <Route path="/signup" element={<div>Signup Page</div>} />
        </Routes>
      </MemoryRouter>,
    )

  const fillLoginForm = () => {
    fireEvent.change(screen.getByRole('textbox', { name: /email/i }), {
      target: { value: 'test@example.com' },
    })

    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'password123' },
    })
  }

  it('renders the login form', () => {
    renderPage()

    expect(screen.getByText('Log in to your account')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument()
  })

  it('logs in with trimmed email and password', async () => {
    renderPage()
    fillLoginForm()

    fireEvent.change(screen.getByRole('textbox', { name: /email/i }), {
      target: { value: '  test@example.com  ' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('test@example.com', 'password123')
    })
  })

  it('shows an error when login fails', async () => {
    mockLogin.mockRejectedValue(new Error('Invalid credentials'))

    renderPage()
    fillLoginForm()

    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument()
  })

  it('disables the submit button while login is in progress', async () => {
    let resolveLogin

    mockLogin.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve
      }),
    )

    renderPage()
    fillLoginForm()

    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    const loadingButton = await screen.findByRole('button', {
      name: 'Logging in...',
    })

    expect(loadingButton).toBeDisabled()

    resolveLogin({})

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
    })
  })

  it('redirects authenticated users to the dashboard by default', () => {
    mockUseAuth.mockReturnValue({
      login: mockLogin,
      isAuthenticated: true,
    })

    renderPage()

    expect(screen.getByText('Dashboard Page')).toBeInTheDocument()
  })

  it('redirects authenticated users to their original requested page', () => {
    mockUseAuth.mockReturnValue({
      login: mockLogin,
      isAuthenticated: true,
    })

    renderPage({
      pathname: '/login',
      state: {
        from: {
          pathname: '/tasks',
          search: '?page=2',
          hash: '#top',
        },
      },
    })

    expect(screen.getByText('Tasks Page')).toBeInTheDocument()
  })

  it('shows a success message when arriving after registration', () => {
    renderPage({
      pathname: '/login',
      state: { registered: true },
    })

    expect(
      screen.getByText(
        'If the email is not already registered, your account has been created. Please log in.',
      ),
    ).toBeInTheDocument()
  })

  it('navigates to the signup page when the signup link is clicked', () => {
    renderPage()

    fireEvent.click(screen.getByRole('link', { name: 'Sign up' }))

    expect(screen.getByText('Signup Page')).toBeInTheDocument()
  })
})
