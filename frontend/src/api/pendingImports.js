const STORAGE_KEY = 'task-management.pending-imports'

let entries = null
const activeAttempts = new Map()

const scopedId = (userId, fingerprint) => `${userId}:${fingerprint}`

function load() {
  if (entries !== null) {
    return entries
  }

  entries = {}

  try {
    const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}')

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      entries = Object.fromEntries(
        Object.entries(parsed).filter(([, value]) => typeof value === 'string'),
      )
    }
  } catch {
    // Unreadable or blocked storage: use the in-memory store.
  }

  return entries
}

function save() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Keep the in-memory copy if storage is unavailable.
  }
}

export function beginImport(userId, fingerprint, createKey) {
  const id = scopedId(userId, fingerprint)
  const store = load()

  if (!store[id]) {
    store[id] = createKey()
    save()
  }

  const attempt = Symbol('import-attempt')

  if (!activeAttempts.has(id)) {
    activeAttempts.set(id, new Set())
  }

  activeAttempts.get(id).add(attempt)

  let settled = false

  return {
    key: store[id],

    settle: (resolved) => {
      if (settled) return

      settled = true

      const attempts = activeAttempts.get(id)
      attempts?.delete(attempt)

      if (attempts?.size === 0) {
        activeAttempts.delete(id)
      }

      if (resolved && !activeAttempts.has(id)) {
        delete load()[id]
        save()
      }
    },
  }
}

export function clearPendingImports() {
  entries = {}
  activeAttempts.clear()

  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage may be unavailable.
  }
}
