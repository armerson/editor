// A small per-visitor request limit for public endpoints (pure; tested in
// __tests__/rateLimit.test.ts). Counts requests per key in fixed windows.

export type RateLimiter = (key: string, now?: number) => boolean

/** Returns a check that allows `max` requests per key in each `windowMs`. */
export function createRateLimiter(max: number, windowMs: number): RateLimiter {
  const hits = new Map<string, { start: number; count: number }>()
  return (key, now = Date.now()) => {
    const entry = hits.get(key)
    if (!entry || now - entry.start >= windowMs) {
      hits.set(key, { start: now, count: 1 })
      // Keep the map small: forget windows that have ended.
      if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start >= windowMs) hits.delete(k)
      return true
    }
    entry.count++
    return entry.count <= max
  }
}

/** The visitor's address: the first X-Forwarded-For entry (Railway's proxy), else the socket's. */
export function clientKey(forwardedFor: string | string[] | undefined, remote: string | undefined): string {
  const first = (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor)?.split(",")[0]?.trim()
  return first || remote || "unknown"
}
