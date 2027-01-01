// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/tasks', () => ({ createTask: vi.fn() }))
vi.mock('./TaskForm', async () => {
  const { createElement } = await vi.importActual('react')
  return {
    default: ({ onSubmit, submitLabel }) =>
      createElement(
        'button',
        { onClick: () => onSubmit({ title: 'From form' }).catch(() => {}) },
        submitLabel,
      ),
  }
})

import { createTask } from '../api/tasks'
import NewTaskPage from '../pages/NewTaskPage'
import { NotificationProvider, useNotification } from './NotificationProvider'

function Trigger() {
  const { notify } = useNotification()
  return (
    <>
      <button onClick={() => notify('Saved.')}>ok</button>
      <button onClick={() => notify('Failed.', 'error')}>bad</button>
    </>
  )
}

function Detail() {
  const { id } = useParams()
  return <div>{`detail ${id}`}</div>
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => cleanup())

describe('notifications', () => {
  it('shows a success message', async () => {
    render(
      <NotificationProvider>
        <Trigger />
      </NotificationProvider>,
    )

    fireEvent.click(screen.getByText('ok'))

    expect(await screen.findByText('Saved.')).toBeTruthy()
  })

  it('shows an error message', async () => {
    render(
      <NotificationProvider>
        <Trigger />
      </NotificationProvider>,
    )

    fireEvent.click(screen.getByText('bad'))

    expect(await screen.findByText('Failed.')).toBeTruthy()
  })

  it('closes the message with the close button', async () => {
    render(
      <NotificationProvider>
        <Trigger />
      </NotificationProvider>,
    )

    fireEvent.click(screen.getByText('ok'))
    fireEvent.click(await screen.findByRole('button', { name: /close/i }))

    await waitFor(() => expect(screen.queryByText('Saved.')).toBeNull())
  })

  it('does nothing without a provider', () => {
    render(<Trigger />)

    fireEvent.click(screen.getByText('ok'))

    expect(screen.queryByText('Saved.')).toBeNull()
  })

  it('gives every message its own four seconds', () => {
    vi.useFakeTimers()

    try {
      render(
        <NotificationProvider>
          <Trigger />
        </NotificationProvider>,
      )

      fireEvent.click(screen.getByText('ok'))
      act(() => {
        vi.advanceTimersByTime(3000)
      })

      // The second message replaces the first one while the first timer is still running.
      fireEvent.click(screen.getByText('bad'))
      act(() => {
        vi.advanceTimersByTime(2000)
      })

      // Five seconds after the first message, but only two seconds after the second one.
      expect(screen.getByText('Failed.')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('confirms a created task', async () => {
    createTask.mockResolvedValue({ id: 7 })
    render(
      <MemoryRouter initialEntries={['/tasks/new']}>
        <NotificationProvider>
          <Routes>
            <Route path="/tasks/new" element={<NewTaskPage />} />
            <Route path="/tasks/:id" element={<Detail />} />
          </Routes>
        </NotificationProvider>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Create task' }))

    expect(await screen.findByText('detail 7')).toBeTruthy()
    expect(await screen.findByText('Task created.')).toBeTruthy()
  })
})