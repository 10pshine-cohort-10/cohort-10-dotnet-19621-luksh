export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) {
    return fallback
  }

  const response = error.response

  // When the API is not running, the Vite dev proxy answers with an empty 500.
  // A real API error always carries a JSON body.
  const serverUnreachable =
    !response ||
    [502, 503, 504].includes(response.status) ||
    (response.status === 500 && !response.data)

  if (serverUnreachable) {
    return 'Cannot reach the server. Please check that the API is running.'
  }

  if (response.status === 429) {
    return 'Too many attempts. Please wait a minute and try again.'
  }

  if (response.status === 404) {
    return 'Not found. It may not exist, or you may not have access to it.'
  }

  const data = response.data
  if (data?.message) {
    return data.message
  }

  if (data?.errors) {
    const firstError = Object.values(data.errors).flat()[0]
    if (firstError) {
      return firstError
    }
  }

  if (data?.detail) {
    return data.detail
  }

  return fallback
}
