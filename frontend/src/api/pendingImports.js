
const pending = new Map()

const scopedKey = (userId, fingerprint) =>
  `${userId}:${fingerprint}`

export const pendingImports = {
  get: (userId, fingerprint) =>
    pending.get(scopedKey(userId, fingerprint)),

  set: (userId, fingerprint, key) => {
    pending.set(scopedKey(userId, fingerprint), key)
  },

  delete: (userId, fingerprint) => {
    pending.delete(scopedKey(userId, fingerprint))
  },

  clear: () => {
    pending.clear()
  },
}
