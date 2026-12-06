import { describe, expect, it } from "vitest"
import { starSponsor } from "../sponsors"

describe("starring the corner sponsor", () => {
  it("moves the starred logo to the front and keeps the others in order", () => {
    expect(starSponsor(["a", "b", "c", "d"], 2)).toEqual(["c", "a", "b", "d"])
  })
  it("leaves the list alone for the current star or a bad index", () => {
    const urls = ["a", "b"]
    expect(starSponsor(urls, 0)).toBe(urls)
    expect(starSponsor(urls, 5)).toBe(urls)
  })
})
