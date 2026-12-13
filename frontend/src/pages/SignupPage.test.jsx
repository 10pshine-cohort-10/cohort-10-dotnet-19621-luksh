
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SignupPage from './SignupPage'

const { mockRegister, mockUseAuth, mockGetErrorMessage } = vi.hoisted(() => ({
  mockRegister: vi.fn(),
  mockUseAuth: vi.fn(),
  mockGetErrorMessage: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: mockUseAuth,
}))

vi.mock('../api/errors', () => ({
  getErrorMessage: mockGetErrorMessage,
}))

const renderSignupPage = (isAuthenticated = false) => {
  mockUseAuth.mockReturnValue({
    register: mockRegister,
    isAuthenticated,
  })

  return render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

const fillSignupForm = ({
  name = 'Test User',
  email = 'test@example.com',
  password = 'password123',
  confirmPassword = 'password123',
} = {}) => {
  fireEvent.change(screen.getByRole('textbox', { name: /^name$/i }), {
    target: { value: name },
  })

  fireEvent.change(screen.getByRole('textbox', { name: /email/i }), {
    target: { value: email },
  })

  const form = screen.getByRole('button', { name: /sign up/i }).closest('form')
  const passwordFields = form.querySelectorAll('input[type="password"]')

  fireEvent.change(passwordFields[0], {
    target: { value: password },
  })

  fireEvent.change(passwordFields[1], {
    target: { value: confirmPassword },
  })
}

describe('SignupPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRegister.mockResolvedValue(undefined)
    mockGetErrorMessage.mockReturnValue('Registration failed.')
  })

  it('renders the signup form', () => {
    renderSignupPage()

    expect(screen.getByRole('textbox', { name: /^name$/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign up/i })).toBeInTheDocument()
    expect(screen.getByText(/log in/i)).toBeInTheDocument()
  })

  it('redirects authenticated users to dashboard', () => {
    renderSignupPage(true)

    expect(screen.getByText('Dashboard Page')).toBeInTheDocument()
  })

  it('shows an error when password has fewer than 8 characters', async () => {
    renderSignupPage()

    fillSignupForm({
      password: 'short',
      confirmPassword: 'short',
    })

    fireEvent.click(screen.getByRole('button', { name: /sign up/i }))

    expect(
      await screen.findByText('Password must be at least 8 characters.'),
    ).toBeInTheDocument()

    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('shows an error when passwords do not match', async () => {
    renderSignupPage()

    fillSignupForm({
      password: 'password123',
      confirmPassword: 'different123',
    })

    fireEvent.click(screen.getByRole('button', { name: /sign up/i }))

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('registers with trimmed name and email', async () => {
    renderSignupPage()

    fillSignupForm({
      name: '  Test User  ',
      email: '  test@example.com  ',
    })

    fireEvent.click(screen.getByRole('button', { name: /sign up/i }))

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith(
        'Test User',
        'test@example.com',
        'password123',
      )
    })

    expect(await screen.findByText('Login Page')).toBeInTheDocument()
  })

  it('shows an error when registration fails', async () => {
    mockRegister.mockRejectedValue(new Error('Registration error'))
    renderSignupPage()

    fillSignupForm()

    fireEvent.click(screen.getByRole('button', { name: /sign up/i }))

    expect(await screen.findByText('Registration failed.')).toBeInTheDocument()
    expect(mockGetErrorMessage).toHaveBeenCalled()
  })

  it('disables the signup button while registration is pending', async () => {
    let resolveRegistration

    mockRegister.mockReturnValue(
      new Promise((resolve) => {
        resolveRegistration = resolve
      }),
    )

    renderSignupPage()
    fillSignupForm()

    fireEvent.click(screen.getByRole('button', { name: /sign up/i }))

    expect(screen.getByRole('button', { name: /creating account/i })).toBeDisabled()

    resolveRegistration()

    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument()
    })
  })

  it('does not call register when the form is invalid', () => {
    renderSignupPage()

    fireEvent.click(screen.getByRole('button', { name: /sign up/i }))

    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('contains a link to the login page', () => {
    renderSignupPage()

    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute(
      'href',
      '/login',
    )
  })

  it('shows the password length helper text', () => {
    renderSignupPage()

    expect(screen.getByText('At least 8 characters')).toBeInTheDocument()
  })
})
