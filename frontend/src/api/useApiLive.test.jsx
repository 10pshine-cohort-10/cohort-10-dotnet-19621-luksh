// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TaskVersionContext } from '../realtime/TaskVersionContext'
import { useApi } from './useApi'

function Probe({ fetcher, name }) {
  const { data, loading } = useApi(fetcher, name)
  return <div>{loading ? 'loading' : `data: ${data}`}</div>
}

const tree = (version, fetcher, name) => (
  <TaskVersionContext.Provider value={version}>
    <Probe fetcher={fetcher} name={name} />
  </TaskVersionContext.Provider>
)

afterEach(() => cleanup())

describe('useApi live refresh', () => {
  it.each(['tasks:Pending|||', 'task:5:0', 'dashboard'])(
    'refreshes %s quietly when a task changes',
    async (name) => {
      const fetcher = vi.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b')
      const { rerender } = render(tree(0, fetcher, name))
      await screen.findByText('data: a')

      rerender(tree(1, fetcher, name))

      expect(screen.queryByText('loading')).toBeNull()
      expect(await screen.findByText('data: b')).toBeTruthy()
      expect(fetcher).toHaveBeenCalledTimes(2)
    },
  )

  it('does not refresh other data, such as the edit form', async () => {
    const fetcher = vi.fn().mockResolvedValue('a')
    const { rerender } = render(tree(0, fetcher, 'edit-task:5'))
    await screen.findByText('data: a')

    rerender(tree(1, fetcher, 'edit-task:5'))
    await new Promise((resolve) => setTimeout(resolve, 30))

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('keeps the data on screen when a background refresh fails', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('a').mockRejectedValueOnce(new Error('offline'))
    const { rerender } = render(tree(0, fetcher, 'dashboard'))
    await screen.findByText('data: a')

    rerender(tree(1, fetcher, 'dashboard'))

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    expect(screen.getByText('data: a')).toBeTruthy()
  })

  it('does not refresh when the version has not changed', async () => {
    const fetcher = vi.fn().mockResolvedValue('a')
    const { rerender } = render(tree(0, fetcher, 'dashboard'))
    await screen.findByText('data: a')

    rerender(tree(0, fetcher, 'dashboard'))
    await new Promise((resolve) => setTimeout(resolve, 30))

    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})