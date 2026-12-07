import { describe, expect, it } from "vitest"
import { clientKey, createRateLimiter } from "../rateLimit"

describe("rate limit", () => {
  it("allows up to the limit in a window, then refuses, then resets", () => {
    const allow = createRateLimiter(3, 60_000)
    expect([1, 2, 3, 4].map(() => allow("a", 0))).toEqual([true, true, true, false])
    expect(allow("b", 0)).toBe(true)
    expect(allow("a", 60_000)).toBe(true)
  })

  it("keys visitors by the first forwarded address", () => {
    expect(clientKey("1.2.3.4, 10.0.0.1", "10.0.0.1")).toBe("1.2.3.4")
    expect(clientKey(undefined, "5.6.7.8")).toBe("5.6.7.8")
    expect(clientKey(undefined, undefined)).toBe("unknown")
  })
})
