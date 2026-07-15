interface CacheEntry<T> {
  data: T
  expiresAt: number
}

const store = new Map<string, CacheEntry<unknown>>()

const DEFAULT_TTL_MS = 60_000 // 60 seconds

export function cached<T>(key: string, fn: () => Promise<T>, ttlMs = DEFAULT_TTL_MS): Promise<T> {
  const existing = store.get(key) as CacheEntry<T> | undefined
  if (existing && Date.now() < existing.expiresAt) {
    return Promise.resolve(existing.data)
  }

  return fn().then(data => {
    store.set(key, { data, expiresAt: Date.now() + ttlMs })
    return data
  })
}

export function invalidate(keyPrefix: string) {
  for (const key of store.keys()) {
    if (key.startsWith(keyPrefix)) store.delete(key)
  }
}

export function clearAll() {
  store.clear()
}

// Evict expired entries periodically (every 5 min)
if (typeof globalThis !== "undefined") {
  setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of store.entries()) {
      if (now >= entry.expiresAt) store.delete(key)
    }
  }, 300_000)
}
