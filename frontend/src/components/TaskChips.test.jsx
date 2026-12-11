import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StatusChip, PriorityChip } from './TaskChips'

describe('TaskChips', () => {
  it('renders the InProgress status label', () => {
    render(<StatusChip status="InProgress" />)
    expect(screen.getByText('In Progress')).toBeInTheDocument()
  })

  it('renders known status labels', () => {
    render(<StatusChip status="Completed" />)
    expect(screen.getByText('Completed')).toBeInTheDocument()
  })

  it('falls back to unknown status value', () => {
    render(<StatusChip status="CustomStatus" />)
    expect(screen.getByText('CustomStatus')).toBeInTheDocument()
  })

  it('renders priority', () => {
    render(<PriorityChip priority="High" />)
    expect(screen.getByText('High')).toBeInTheDocument()
  })

  it('supports unknown priority values', () => {
    render(<PriorityChip priority="Urgent" />)
    expect(screen.getByText('Urgent')).toBeInTheDocument()
  })
})