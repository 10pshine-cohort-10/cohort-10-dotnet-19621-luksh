
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './Layout'

const mocks = vi.hoisted(() => ({
  user: { name: 'Test User' },
  isAdmin: false,
  logout: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: mocks.user,
    isAdmin: mocks.isAdmin,
    logout: mocks.logout,
  }),
}))

function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="current-path">{location.pathname}</div>
}

function renderLayout(path = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<div>Private page</div>} />
        </Route>
      </Routes>
      <LocationDisplay />
    </MemoryRouter>,
  )
}

describe('Layout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.user = { name: 'Test User' }
    mocks.isAdmin = false
  })

  it('renders the application title and navigation links', () => {
    renderLayout()

    expect(screen.getByText('Task Management')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tasks' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Test User' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
  })

  it('shows the Users link for admins', () => {
    mocks.isAdmin = true

    renderLayout()

    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
  })

  it('logs out and navigates to login', () => {
    renderLayout()

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))

    expect(mocks.logout).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('current-path')).toHaveTextContent('/login')
  })

  it('opens the mobile navigation drawer', () => {
    renderLayout()

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))

    expect(screen.getByRole('navigation')).toBeInTheDocument()
    expect(screen.getByRole('navigation').querySelectorAll('a').length).toBe(3)
  })

  it('closes the drawer after selecting a navigation link', async () => {
    renderLayout()

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    fireEvent.click(screen.getByRole('navigation').querySelector('a[href="/tasks"]'))

    expect(screen.getByTestId('current-path')).toHaveTextContent('/tasks')

    await waitFor(() => {
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    })
  })
})
