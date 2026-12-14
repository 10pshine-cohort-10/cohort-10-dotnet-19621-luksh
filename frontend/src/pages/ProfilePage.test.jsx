
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ProfilePage from './ProfilePage'

const {
  mockGetCurrentUser,
  mockUseApi,
  mockLogout,
  mockNavigate,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockUseApi: vi.fn(),
  mockLogout: vi.fn(),
  mockNavigate: vi.fn(),
}))

vi.mock('../api/users', () => ({
  getCurrentUser: mockGetCurrentUser,
}))

vi.mock('../api/useApi', () => ({
  useApi: mockUseApi,
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    logout: mockLogout,
  }),
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()

  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

const renderProfilePage = () =>
  render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>,
  )

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mockUseApi.mockReturnValue({
      data: {
        id: 1,
        name: 'Test User',
        email: 'test@example.com',
        role: 'User',
      },
      error: '',
      loading: false,
    })
  })

  it('renders the profile heading', () => {
    renderProfilePage()

    expect(
      screen.getByRole('heading', { name: 'User profile' }),
    ).toBeInTheDocument()
  })

  it('calls useApi with getCurrentUser and the me key', () => {
    renderProfilePage()

    expect(mockUseApi).toHaveBeenCalledWith(mockGetCurrentUser, 'me')
  })

  it('shows loading indicator while profile is loading', () => {
    mockUseApi.mockReturnValue({
      data: null,
      error: '',
      loading: true,
    })

    renderProfilePage()

    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('shows an error when profile loading fails', () => {
    mockUseApi.mockReturnValue({
      data: null,
      error: 'Unable to load profile.',
      loading: false,
    })

    renderProfilePage()

    expect(screen.getByText('Unable to load profile.')).toBeInTheDocument()
  })

  it('displays user profile details', () => {
    renderProfilePage()

    expect(screen.getByText('Test User')).toBeInTheDocument()
    expect(screen.getByText('test@example.com')).toBeInTheDocument()
    expect(screen.getByText('User', { selector: '.MuiChip-label' })).toBeInTheDocument()
  })

  it('displays Admin role when the profile belongs to an admin', () => {
    mockUseApi.mockReturnValue({
      data: {
        id: 2,
        name: 'Admin User',
        email: 'admin@example.com',
        role: 'Admin',
      },
      error: '',
      loading: false,
    })

    renderProfilePage()

    expect(screen.getByText('Admin User')).toBeInTheDocument()
    expect(screen.getByText('admin@example.com')).toBeInTheDocument()
    expect(screen.getByText('Admin', { selector: '.MuiChip-label' })).toBeInTheDocument()
  })

  it('logs out and navigates to login when logout is clicked', () => {
    renderProfilePage()

    fireEvent.click(screen.getByRole('button', { name: /log out/i }))

    expect(mockLogout).toHaveBeenCalledOnce()
    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      replace: true,
    })
  })

  it('does not display profile details when profile is unavailable', () => {
    mockUseApi.mockReturnValue({
      data: null,
      error: '',
      loading: false,
    })

    renderProfilePage()

    expect(screen.queryByText('Test User')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /log out/i })).not.toBeInTheDocument()
  })
})
