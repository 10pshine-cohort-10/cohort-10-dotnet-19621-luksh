
import { describe, it, expect } from 'vitest'
import { getErrorMessage } from './errors'

describe('getErrorMessage', () => {
  it('handles missing server response', () => {
    expect(getErrorMessage({})).toBe(
      'Cannot reach the server. Please check that the API is running.',
    )
  })

  it.each([502, 503, 504])('handles server status %s', (status) => {
    expect(getErrorMessage({
      response: { status, data: {} },
    })).toBe('Cannot reach the server. Please check that the API is running.')
  })

  it('handles empty 500 response', () => {
    expect(getErrorMessage({
      response: { status: 500, data: null },
    })).toBe('Cannot reach the server. Please check that the API is running.')
  })

  it('handles too many requests', () => {
    expect(getErrorMessage({
      response: { status: 429, data: {} },
    })).toBe('Too many attempts. Please wait a minute and try again.')
  })

  it('handles not found response', () => {
    expect(getErrorMessage({
      response: { status: 404, data: {} },
    })).toBe('Not found. It may not exist, or you may not have access to it.')
  })

  it('returns API message when available', () => {
    expect(getErrorMessage({
      response: {
        status: 400,
        data: { message: 'Invalid request' },
      },
    })).toBe('Invalid request')
  })

  it('returns the first validation error', () => {
    expect(getErrorMessage({
      response: {
        status: 400,
        data: {
          errors: {
            Title: ['Title is required'],
            Description: ['Description is too long'],
          },
        },
      },
    })).toBe('Title is required')
  })

  it('returns detail when available', () => {
    expect(getErrorMessage({
      response: {
        status: 400,
        data: { detail: 'Request validation failed' },
      },
    })).toBe('Request validation failed')
  })

  it('uses custom fallback when no error message exists', () => {
    expect(getErrorMessage({
      response: { status: 400, data: {} },
    }, 'Custom error')).toBe('Custom error')
  })

  it('uses default fallback when no error message exists', () => {
    expect(getErrorMessage({
      response: { status: 400, data: {} },
    })).toBe('Something went wrong. Please try again.')
  })
})
