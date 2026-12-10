import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'

const mockAuth = vi.hoisted(() => ({
  isAuthenticated: false,
  isAdmin: false,
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

function LocationDisplay() {
  const location = useLocation()
  return <p>Current path: {location.pathname}</p>
}

function renderRoute(initialPath = '/private', adminOnly = false) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
        <Route element={<ProtectedRoute adminOnly={adminOnly} />}>
          <Route path="/private" element={<p>Private page</p>} />
          <Route path="/private/*" element={<p>Private page</p>} />
        </Route>
        <Route path="*" element={<LocationDisplay />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to login', () => {
    mockAuth.isAuthenticated = false
    mockAuth.isAdmin = false

    renderRoute()

    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('allows authenticated users', () => {
    mockAuth.isAuthenticated = true
    mockAuth.isAdmin = false

    renderRoute()

    expect(screen.getByText('Private page')).toBeInTheDocument()
  })

  it('redirects non-admin users from admin routes', () => {
    mockAuth.isAuthenticated = true
    mockAuth.isAdmin = false

    renderRoute('/private', true)

    expect(screen.getByText('Dashboard page')).toBeInTheDocument()
  })

  it('allows admins on admin routes', () => {
    mockAuth.isAuthenticated = true
    mockAuth.isAdmin = true

    renderRoute('/private', true)

    expect(screen.getAllByText('Private page')).not.toHaveLength(0)
  })
})