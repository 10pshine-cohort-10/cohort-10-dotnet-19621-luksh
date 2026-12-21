import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequestHandler,
  mockResponseSuccess,
  mockResponseError,
  mockLocationAssign,
  mockAxiosClient,
  mockAxiosCreateConfig,
} = vi.hoisted(() => ({
  mockRequestHandler: vi.fn(),
  mockResponseSuccess: vi.fn(),
  mockResponseError: vi.fn(),
  mockLocationAssign: vi.fn(),
  mockAxiosClient: {
    interceptors: {
      request: {
        use: vi.fn((handler) => {
          mockRequestHandler.mockImplementation(handler)
        }),
      },
      response: {
        use: vi.fn((success, error) => {
          mockResponseSuccess.mockImplementation(success)
          mockResponseError.mockImplementation(error)
        }),
      },
    },
  },
  mockAxiosCreateConfig: { value: null },
}))

vi.mock('axios', () => ({
  default: {
    create: vi.fn((config) => {
      mockAxiosCreateConfig.value = config
      return mockAxiosClient
    }),
  },
}))

import client, { TOKEN_KEY, tokenStorage } from './client'

describe('API client', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('creates the axios client with the API base URL and timeout', () => {
    expect(mockAxiosCreateConfig.value).toEqual({
      baseURL: '/api',
      timeout: 15000,
    })

    expect(client).toBe(mockAxiosClient)
  })

  describe('tokenStorage', () => {
    it('returns null when no token is stored', () => {
      expect(tokenStorage.get()).toBe(null)
    })

    it('stores and retrieves a token', () => {
      tokenStorage.set('test-token')

      expect(localStorage.getItem(TOKEN_KEY)).toBe('test-token')
      expect(tokenStorage.get()).toBe('test-token')
    })

    it('removes the stored token', () => {
      tokenStorage.set('test-token')
      tokenStorage.clear()

      expect(tokenStorage.get()).toBe(null)
    })
  })

  describe('request interceptor', () => {
    it('adds the Bearer token when a token exists', () => {
      tokenStorage.set('test-token')

      const config = { headers: {} }
      const result = mockRequestHandler(config)

      expect(result.headers.Authorization).toBe('Bearer test-token')
      expect(result).toBe(config)
    })

    it('does not add authorization when no token exists', () => {
      const config = { headers: {} }
      const result = mockRequestHandler(config)

      expect(result.headers.Authorization).toBeUndefined()
      expect(result).toBe(config)
    })

    it('preserves an explicitly supplied authorization header', () => {
      tokenStorage.set('other-tab-token')

      const config = {
        headers: {
          Authorization: 'Bearer captured-session-token',
        },
      }

      const result = mockRequestHandler(config)

      expect(result.headers.Authorization).toBe(
        'Bearer captured-session-token',
      )
    })

    it('preserves an explicitly supplied null authorization header', () => {
      tokenStorage.set('other-tab-token')

      const config = {
        headers: {
          Authorization: null,
        },
      }

      const result = mockRequestHandler(config)

      expect(result.headers.Authorization).toBe(null)
    })
  })

  describe('response interceptor', () => {
    it('returns successful responses unchanged', () => {
      const response = {
        data: { message: 'Success' },
        status: 200,
      }

      expect(mockResponseSuccess(response)).toBe(response)
    })

    it('rejects null errors safely', async () => {
      await expect(mockResponseError(null)).rejects.toBe(null)
    })

    it('rejects undefined errors safely', async () => {
      await expect(mockResponseError(undefined)).rejects.toBe(undefined)
    })

    it('does not log out when the error is not a 401', async () => {
      tokenStorage.set('current-token')
      localStorage.setItem('user', JSON.stringify({ name: 'Test User' }))

      const error = {
        response: { status: 500 },
        config: {
          headers: {
            Authorization: 'Bearer current-token',
          },
        },
      }

      await expect(mockResponseError(error)).rejects.toBe(error)

      expect(tokenStorage.get()).toBe('current-token')
      expect(localStorage.getItem('user')).not.toBe(null)
    })

    it('does not log out when a late 401 belongs to an old session', async () => {
      tokenStorage.set('new-token')
      localStorage.setItem('user', JSON.stringify({ name: 'New User' }))

      const error = {
        response: { status: 401 },
        config: {
          headers: {
            Authorization: 'Bearer old-token',
          },
        },
      }

      await expect(mockResponseError(error)).rejects.toBe(error)

      expect(tokenStorage.get()).toBe('new-token')
      expect(localStorage.getItem('user')).not.toBe(null)
    })

    it('does not log out when the 401 has no matching authorization header', async () => {
      tokenStorage.set('current-token')
      localStorage.setItem('user', JSON.stringify({ name: 'Test User' }))

      const error = {
        response: { status: 401 },
        config: {
          headers: {},
        },
      }

      await expect(mockResponseError(error)).rejects.toBe(error)

      expect(tokenStorage.get()).toBe('current-token')
      expect(localStorage.getItem('user')).not.toBe(null)
    })

    it('clears the current session and redirects on a matching 401', async () => {
      tokenStorage.set('current-token')
      localStorage.setItem('user', JSON.stringify({ name: 'Test User' }))

      vi.stubGlobal('window', {
        location: {
          assign: mockLocationAssign,
        },
      })

      const error = {
        response: { status: 401 },
        config: {
          headers: {
            Authorization: 'Bearer current-token',
          },
        },
      }

      await expect(mockResponseError(error)).rejects.toBe(error)

      expect(tokenStorage.get()).toBe(null)
      expect(localStorage.getItem('user')).toBe(null)
      expect(mockLocationAssign).toHaveBeenCalledWith('/login')

      vi.unstubAllGlobals()
    })

    it('rejects errors without a request config', async () => {
      tokenStorage.set('current-token')

      const error = {
        response: { status: 401 },
      }

      await expect(mockResponseError(error)).rejects.toBe(error)

      expect(tokenStorage.get()).toBe('current-token')
    })
  })
})
