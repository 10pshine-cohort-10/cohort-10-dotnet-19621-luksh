import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useApi } from './useApi'

describe('useApi', () => {
  it('starts in loading state', () => {
    const fetcher = vi.fn(() => new Promise(() => {}))
    const { result } = renderHook(() => useApi(fetcher, 'first'))

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBe(null)
    expect(result.current.error).toBe('')
  })

  it('returns data after successful request', async () => {
    const fetcher = vi.fn().mockResolvedValue([{ id: 1 }])
    const { result } = renderHook(() => useApi(fetcher, 'tasks'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toEqual([{ id: 1 }])
    expect(result.current.error).toBe('')
  })

  it('returns an error after failed request', async () => {
    const fetcher = vi.fn().mockRejectedValue({
      response: { status: 400, data: { message: 'Request failed' } },
    })
    const { result } = renderHook(() => useApi(fetcher, 'tasks'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Request failed')
    expect(result.current.data).toBe(null)
  })

  it('fetches again when key changes', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce('first result')
      .mockResolvedValueOnce('second result')

    const { result, rerender } = renderHook(
      ({ requestKey }) => useApi(fetcher, requestKey),
      { initialProps: { requestKey: 'first' } },
    )

    await waitFor(() => expect(result.current.data).toBe('first result'))

    rerender({ requestKey: 'second' })

    await waitFor(() => expect(result.current.data).toBe('second result'))
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})