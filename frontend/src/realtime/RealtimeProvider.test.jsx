// @vitest-environment jsdom
import { useContext } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const handlers = {}
  const connection = {
    on: vi.fn((name, callback) => {
      handlers[name] = callback
    }),
    onreconnected: vi.fn((callback) => {
      handlers.reconnected = callback
    }),
    start: vi.fn(() => Promise.resolve()),
    stop: vi.fn(() => Promise.resolve()),
  }
  const builder = {
    withUrl: vi.fn(() => builder),
    withAutomaticReconnect: vi.fn(() => builder),
    configureLogging: vi.fn(() => builder),
    build: vi.fn(() => connection),
  }

  return { handlers, connection, builder }
})

vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: vi.fn(function HubConnectionBuilder() {
    return mocks.builder
  }),
  LogLevel: { Warning: 3 },
}))
vi.mock('../auth/AuthContext', () => ({ useAuth: vi.fn() }))

import { useAuth } from '../auth/AuthContext'
import { RealtimeProvider } from './RealtimeProvider'
import { TaskVersionContext } from './TaskVersionContext'

function Version() {
  const version = useContext(TaskVersionContext)
  return <div>{`version ${version}`}</div>
}

const renderProvider = () =>
  render(
    <RealtimeProvider>
      <Version />
    </RealtimeProvider>,
  )

beforeEach(() => {
  vi.clearAllMocks()
  for (const name of Object.keys(mocks.handlers)) {
    delete mocks.handlers[name]
  }
  localStorage.clear()
  localStorage.setItem('token', 'abc')
  useAuth.mockReturnValue({ isAuthenticated: true, sessionVersion: 0 })
})

afterEach(() => cleanup())

describe('RealtimeProvider', () => {
  it('connects to the hub with the current token', () => {
    renderProvider()

    expect(mocks.builder.withUrl).toHaveBeenCalledTimes(1)
    const [url, options] = mocks.builder.withUrl.mock.calls[0]
    expect(url).toBe('/hubs/tasks')
    expect(options.accessTokenFactory()).toBe('abc')
    expect(mocks.connection.start).toHaveBeenCalledTimes(1)
  })

  it('does not connect when nobody is signed in', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, sessionVersion: 0 })

    renderProvider()

    expect(mocks.builder.withUrl).not.toHaveBeenCalled()
  })

  it('counts up when the server reports a task change', () => {
    renderProvider()
    expect(screen.getByText('version 0')).toBeTruthy()

    act(() => mocks.handlers.TaskChanged())

    expect(screen.getByText('version 1')).toBeTruthy()
  })

  it('refreshes after the connection comes back', () => {
    renderProvider()

    act(() => mocks.handlers.reconnected())

    expect(screen.getByText('version 1')).toBeTruthy()
  })

  it('stops the connection when the user signs out', () => {
    const { rerender } = renderProvider()
    useAuth.mockReturnValue({ isAuthenticated: false, sessionVersion: 1 })

    rerender(
      <RealtimeProvider>
        <Version />
      </RealtimeProvider>,
    )

    expect(mocks.connection.stop).toHaveBeenCalledTimes(1)
  })

  it('stops the connection when it is unmounted', () => {
    const { unmount } = renderProvider()

    unmount()

    expect(mocks.connection.stop).toHaveBeenCalledTimes(1)
  })

  it('keeps working when the connection cannot be started', () => {
    mocks.connection.start.mockRejectedValueOnce(new Error('offline'))

    renderProvider()

    expect(screen.getByText('version 0')).toBeTruthy()
  })
})