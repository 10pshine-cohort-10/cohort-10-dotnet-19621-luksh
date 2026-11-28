import { useEffect, useState } from 'react'
import { getErrorMessage } from './errors'

export function useApi(fetcher, key) {
  const [result, setResult] = useState({ key: null, data: null, error: '' })

  useEffect(() => {
    let ignore = false

    fetcher()
      .then((data) => {
        if (!ignore) setResult({ key, data, error: '' })
      })
      .catch((error) => {
        if (!ignore) setResult({ key, data: null, error: getErrorMessage(error) })
      })

    return () => {
      ignore = true
    }
    // The key identifies the request, so the fetcher is intentionally not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const isCurrent = result.key === key

  return {
    data: isCurrent ? result.data : null,
    error: isCurrent ? result.error : '',
    loading: !isCurrent,
  }
}