import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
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
  const startedRef = useRef(0)
  const appliedRef = useRef(0)
  const live = isLiveKey(key)

  // Every fetch gets a number when it starts. A result is applied only when no fetch that
  // started later has already been applied, so an older response never replaces newer data,
  // whichever of the initial load and a live refresh finishes first.
  const commit = useCallback((sequence, next) => {
    if (sequence > appliedRef.current) {
      appliedRef.current = sequence
      setResult(next)
    }
  }, [])

  useEffect(() => {
    let ignore = false
    const sequence = ++startedRef.current

    fetcher()
      .then((data) => {
        if (!ignore) commit(sequence, { request, data, error: '' })
      })
      .catch((error) => {
        if (!ignore) commit(sequence, { request, data: null, error: getErrorMessage(error) })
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
    const sequence = ++startedRef.current

    fetcher()
      .then((data) => {
        if (!ignore) commit(sequence, { request, data, error: '' })
      })
      .catch((error) => {
        // A task that no longer exists must disappear from the screen. Any other failure
        // (for example a network problem) keeps the data that is already shown.
        if (!ignore && error?.response?.status === 404) {
          commit(sequence, { request, data: null, error: getErrorMessage(error) })
        }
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