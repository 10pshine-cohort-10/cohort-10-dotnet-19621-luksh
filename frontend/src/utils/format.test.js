
import { describe, it, expect } from 'vitest'
import {
  formatDate,
  toDateInput,
  dateInputToApi,
  existingDateToApi,
} from './format'

describe('formatDate', () => {
  it('returns dash for empty values', () => {
    expect(formatDate(null)).toBe('-')
    expect(formatDate('')).toBe('-')
  })

  it('returns dash for invalid dates', () => {
    expect(formatDate('invalid-date')).toBe('-')
  })

  it('formats a valid date', () => {
    const expected = new Date('2026-12-07').toLocaleDateString()
    expect(formatDate('2026-12-07')).toBe(expected)
  })
})

describe('toDateInput', () => {
  it('returns empty string for empty values', () => {
    expect(toDateInput(null)).toBe('')
  })

  it('extracts the date portion', () => {
    expect(toDateInput('2026-12-07T12:09:23')).toBe('2026-12-07')
  })
})

describe('dateInputToApi', () => {
  it('converts a date to API format', () => {
    expect(dateInputToApi('2026-12-07')).toBe('2026-12-07T00:00:00Z')
  })

  it('returns null for empty values', () => {
    expect(dateInputToApi('')).toBeNull()
  })
})

describe('existingDateToApi', () => {
  it('adds Z when timezone is missing', () => {
    expect(existingDateToApi('2026-12-07T12:00:00')).toBe('2026-12-07T12:00:00Z')
  })

  it('preserves an existing Z timezone', () => {
    expect(existingDateToApi('2026-12-07T12:00:00Z')).toBe('2026-12-07T12:00:00Z')
  })

  it('preserves an existing offset', () => {
    expect(existingDateToApi('2026-12-07T12:00:00+05:00')).toBe('2026-12-07T12:00:00+05:00')
  })

  it('returns null for empty values', () => {
    expect(existingDateToApi(null)).toBeNull()
  })
})
