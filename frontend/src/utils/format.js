export function formatDate(value) {
  if (!value) {
    return '-'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString()
}

// "2026-12-07T12:09:23" -> "2026-12-07" (for <input type="date">)
export function toDateInput(value) {
  return value ? value.slice(0, 10) : ''
}

// "2026-12-07" -> "2026-12-07T00:00:00Z" (what the API expects)
export function dateInputToApi(value) {
  return value ? `${value}T00:00:00Z` : null
}

// The API returns dates without a zone, so add Z when sending an existing value back.
export function existingDateToApi(value) {
  if (!value) {
    return null
  }

  return /(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`
}