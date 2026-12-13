import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import AuthLayout from './AuthLayout'

describe('AuthLayout', () => {
  it('renders the application title and page title', () => {
    render(<AuthLayout title="Log in">Login content</AuthLayout>)

    expect(screen.getByText('Task Management')).toBeInTheDocument()
    expect(screen.getByText('Log in')).toBeInTheDocument()
    expect(screen.getByText('Login content')).toBeInTheDocument()
  })

  it('renders multiple children', () => {
    render(
      <AuthLayout title="Sign up">
        <button>Submit</button>
        <p>Extra content</p>
      </AuthLayout>,
    )

    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument()
    expect(screen.getByText('Extra content')).toBeInTheDocument()
  })
})