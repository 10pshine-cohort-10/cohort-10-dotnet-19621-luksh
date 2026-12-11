import { useEffect, useMemo, useState } from 'react'
import { getErrorMessage } from './errors'

export function useApi(fetcher, key) {
  // A new object for every key change identifies this specific request, even when
  // a key comes back (A, B, A). Results from an older request are never "current".
  const request = useMemo(() => ({ key }), [key])
  const [result, setResult] = useState({ request: null, data: null, error: '' })

  useEffect(() => {
    let ignore = false

    fetcher()
      .then((data) => {
        if (!ignore) setResult({ request, data, error: '' })
      })
      .catch((error) => {
        if (!ignore) setResult({ request, data: null, error: getErrorMessage(error) })
      })

    return () => {
      ignore = true
    }
    // The request identity covers the key, so the fetcher is intentionally not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])

  const isCurrent = result.request === request

  return {
    data: isCurrent ? result.data : null,
    error: isCurrent ? result.error : '',
    loading: !isCurrent,
  }
}