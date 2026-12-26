import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  beginImport,
  clearPendingImports,
} from './pendingImports'

let keyCounter = 0

const createKey = vi.fn(
  () => `test-idempotency-key-${++keyCounter}`,
)

describe('pendingImports', () => {
  beforeEach(() => {
    clearPendingImports()
    sessionStorage.clear()
    keyCounter = 0
    createKey.mockClear()
  })

  it('creates a key only once for the same user and file', () => {
    const first = beginImport('user-1', 'file-1', createKey)
    const second = beginImport('user-1', 'file-1', createKey)

    expect(first.key).toBe(second.key)
    expect(createKey).toHaveBeenCalledTimes(1)

    first.settle(false)
    second.settle(false)
  })

  it('keeps keys separate for different users and files', () => {
    const first = beginImport('user-1', 'file-1', createKey)
    const second = beginImport('user-2', 'file-1', createKey)
    const third = beginImport('user-1', 'file-2', createKey)

    expect(first.key).not.toBe(second.key)
    expect(first.key).not.toBe(third.key)
    expect(second.key).not.toBe(third.key)

    expect(createKey).toHaveBeenCalledTimes(3)

    first.settle(false)
    second.settle(false)
    third.settle(false)
  })

  it('retains the key after an unresolved attempt', () => {
    const first = beginImport('user-1', 'file-1', createKey)

    first.settle(false)

    const retry = beginImport('user-1', 'file-1', createKey)

    expect(retry.key).toBe(first.key)
    expect(createKey).toHaveBeenCalledTimes(1)

    retry.settle(false)
  })

  it('releases the key after a resolved attempt', () => {
    const first = beginImport('user-1', 'file-1', createKey)

    first.settle(true)

    const next = beginImport('user-1', 'file-1', createKey)

    expect(next.key).not.toBe(first.key)
    expect(createKey).toHaveBeenCalledTimes(2)

    next.settle(false)
  })

  it('does not release a key while another attempt is active', () => {
    const first = beginImport('user-1', 'file-1', createKey)
    const second = beginImport('user-1', 'file-1', createKey)

    first.settle(true)

    const third = beginImport('user-1', 'file-1', createKey)

    expect(third.key).toBe(first.key)
    expect(createKey).toHaveBeenCalledTimes(1)

    second.settle(false)
    third.settle(false)
  })

  it('releases a key when the final active attempt resolves', () => {
    const first = beginImport('user-1', 'file-1', createKey)
    const second = beginImport('user-1', 'file-1', createKey)

    first.settle(true)
    second.settle(true)

    const next = beginImport('user-1', 'file-1', createKey)

    expect(next.key).not.toBe(first.key)
    expect(createKey).toHaveBeenCalledTimes(2)

    next.settle(false)
  })

  it('ignores repeated settle calls', () => {
    const first = beginImport('user-1', 'file-1', createKey)

    first.settle(true)
    first.settle(false)

    const next = beginImport('user-1', 'file-1', createKey)

    expect(next.key).not.toBe(first.key)

    next.settle(false)
  })

  it('preserves a pending key after a simulated page reload', async () => {
    const first = beginImport('user-1', 'file-1', createKey)
    first.settle(false)

    vi.resetModules()

    const reloadedModule = await import('./pendingImports')
    const retry = reloadedModule.beginImport(
      'user-1',
      'file-1',
      createKey,
    )

    expect(retry.key).toBe(first.key)
    expect(createKey).toHaveBeenCalledTimes(1)

    retry.settle(false)
    reloadedModule.clearPendingImports()
  })

  it('continues working in memory when sessionStorage writes fail', () => {
    const setItemSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('Storage unavailable')
      })

    try {
      const first = beginImport('user-1', 'file-1', createKey)
      const second = beginImport('user-1', 'file-1', createKey)

      expect(first.key).toBe(second.key)
      expect(createKey).toHaveBeenCalledTimes(1)

      first.settle(false)
      second.settle(false)
    } finally {
      setItemSpy.mockRestore()
    }
  })
})
