import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { TaskVersionContext } from '../realtime/TaskVersionContext'
import { getErrorMessage } from './errors'

// Data stored under these keys shows tasks, so it is refreshed when the server reports a task change.
const LIVE_KEYS = ['tasks', 'task', 'dashboard']

const isLiveKey = (key) =>
  typeof key === 'string' && LIVE_KEYS.some((name) => key === name || key.startsWith(`${name}:`))

export function useApi(fetcher, key) {
  // A new object for every key change identifies this specific request, even when
  // a key comes back (A, B, A). Results from an older request are never "current".
  const request = useMemo(() => ({ key }), [key])
  const [result, setResult] = useState({ request: null, data: null, error: '' })
  const taskVersion = useContext(TaskVersionContext)
  const seenVersionRef = useRef(taskVersion)
  const live = isLiveKey(key)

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

  // Refresh quietly (no loading state) when a task changed on the server.
  useEffect(() => {
    if (!live || seenVersionRef.current === taskVersion) {
      return undefined
    }

    seenVersionRef.current = taskVersion
    let ignore = false

    fetcher()
      .then((data) => {
        if (!ignore) {
          setResult((current) => (current.request === request ? { request, data, error: '' } : current))
        }
      })
      .catch(() => {
        // Keep showing the data that is already on screen when a background refresh fails.
      })

    return () => {
      ignore = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskVersion, live, request])

  const isCurrent = result.request === request

  return {
    data: isCurrent ? result.data : null,
    error: isCurrent ? result.error : '',
    loading: !isCurrent,
  }
}