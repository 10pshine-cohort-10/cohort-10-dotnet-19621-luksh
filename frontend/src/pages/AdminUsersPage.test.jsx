
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AdminUsersPage from './AdminUsersPage'
import { createUser } from '../api/users'
import { useApi } from '../api/useApi'

vi.mock('../api/users', () => ({
  createUser: vi.fn(),
  getUsers: vi.fn(),
}))

vi.mock('../api/useApi', () => ({
  useApi: vi.fn(),
}))

const mockUsers = [
  {
    id: 1,
    name: 'Ali Khan',
    email: 'ali@example.com',
    role: 'Admin',
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 2,
    name: 'Ahmed',
    email: 'ahmed@example.com',
    role: 'User',
    createdAt: '2026-12-02T10:00:00Z',
  },
]

const SERVER_ERROR =
  'Cannot reach the server. Please check that the API is running.'

const getPasswordInput = () =>
  screen.getByRole('dialog').querySelector('input[type="password"]')

const fillValidForm = () => {
  fireEvent.change(screen.getByRole('textbox', { name: /Name/ }), {
    target: { value: 'New User' },
  })

  fireEvent.change(screen.getByRole('textbox', { name: /Email/ }), {
    target: { value: 'new@example.com' },
  })

  fireEvent.change(getPasswordInput(), {
    target: { value: 'password123' },
  })
}

describe('AdminUsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    useApi.mockReturnValue({
      data: mockUsers,
      error: null,
      loading: false,
    })

    createUser.mockResolvedValue({})
  })

  it('renders the users list', () => {
    render(<AdminUsersPage />)

    expect(screen.getByText('Users')).toBeInTheDocument()
    expect(screen.getByText('Ali Khan')).toBeInTheDocument()
    expect(screen.getByText('ali@example.com')).toBeInTheDocument()
    expect(screen.getByText('Ahmed')).toBeInTheDocument()
    expect(screen.getByText('ahmed@example.com')).toBeInTheDocument()
  })

  it('shows a loading indicator', () => {
    useApi.mockReturnValue({
      data: null,
      error: null,
      loading: true,
    })

    render(<AdminUsersPage />)

    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('shows an error when users cannot be loaded', () => {
    useApi.mockReturnValue({
      data: null,
      error: 'Failed to load users',
      loading: false,
    })

    render(<AdminUsersPage />)

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load users')
  })

  it('opens and closes the add user dialog', async () => {
    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('shows validation error when required fields are missing', () => {
    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Name and email are required.',
    )

    expect(createUser).not.toHaveBeenCalled()
  })

  it('shows validation error when password is shorter than 8 characters', () => {
    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))

    fireEvent.change(screen.getByRole('textbox', { name: /Name/ }), {
      target: { value: 'New User' },
    })

    fireEvent.change(screen.getByRole('textbox', { name: /Email/ }), {
      target: { value: 'new@example.com' },
    })

    fireEvent.change(getPasswordInput(), {
      target: { value: 'short' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Password must be at least 8 characters.',
    )

    expect(createUser).not.toHaveBeenCalled()
  })

  it('creates a user successfully', async () => {
    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))
    fillValidForm()

    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'User new@example.com was created as User.',
    )

    expect(createUser).toHaveBeenCalledWith({
      name: 'New User',
      email: 'new@example.com',
      password: 'password123',
      role: 'User',
    })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('shows an error when user creation fails while dialog is open', async () => {
    createUser.mockRejectedValue(new Error('Request failed'))

    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))
    fillValidForm()

    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    expect(await screen.findByText(SERVER_ERROR)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows processing notice when dialog is closed during submission', async () => {
    let rejectRequest

    createUser.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          rejectRequest = reject
        }),
    )

    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))
    fillValidForm()

    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Creating...' }),
      ).toBeDisabled()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'User creation is still processing.',
    )

    rejectRequest(new Error('Request failed'))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        `User creation could not be confirmed: ${SERVER_ERROR}`,
      )
    })
  })

  it('allows the success notice to be dismissed', async () => {
    render(<AdminUsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add user' }))
    fillValidForm()

    fireEvent.click(screen.getByRole('button', { name: 'Create user' }))

    const notice = await screen.findByRole('alert')

    expect(notice).toHaveTextContent(
      'User new@example.com was created as User.',
    )

    fireEvent.click(within(notice).getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })
})
