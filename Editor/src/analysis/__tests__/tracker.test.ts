import { describe, expect, it } from "vitest"
import { LOST_SCORE, bestMatch, blend, contentBox, patch, type Gray } from "../tracker"

/** A noisy grass-like frame with a "player" (bright block with a darker shirt stripe) at (px, py). */
function frame(px: number, py: number, seed = 1, brightness = 0): Gray {
  const w = 160, h = 90, data = new Float32Array(w * h)
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < data.length; i++) data[i] = 90 + rnd() * 20 + brightness
  for (let y = -6; y <= 6; y++) for (let x = -3; x <= 3; x++) {
    const xx = px + x, yy = py + y
    if (xx >= 0 && yy >= 0 && xx < w && yy < h) data[yy * w + xx] = (y < 0 ? 230 : 40) + brightness
  }
  return { w, h, data }
}

describe("auto-follow tracking", () => {
  it("finds the player after it moves", () => {
    const tpl = patch(frame(50, 40), 50, 40, 8)!
    const m = bestMatch(frame(58, 44, 2), tpl, 50, 40, 14)
    expect([m.x, m.y]).toEqual([58, 44])
    expect(m.score).toBeLessThan(LOST_SCORE)
  })
  it("copes with the light changing", () => {
    const tpl = patch(frame(50, 40), 50, 40, 8)!
    const m = bestMatch(frame(53, 41, 3, 25), tpl, 50, 40, 12)
    expect([m.x, m.y]).toEqual([53, 41])
  })
  it("reports a poor match when the player is gone", () => {
    const tpl = patch(frame(50, 40), 50, 40, 8)!
    const empty = frame(-50, -50, 4)
    expect(bestMatch(empty, tpl, 50, 40, 12).score).toBeGreaterThan(LOST_SCORE)
  })
  it("adapts the template gradually and handles edges and letterboxing", () => {
    const a = patch(frame(50, 40), 50, 40, 8)!
    const b = patch(frame(50, 40, 9, 50), 50, 40, 8)!
    expect(blend(a, b).data[0]).toBeCloseTo(a.data[0] * 0.8 + b.data[0] * 0.2)
    expect(patch(frame(2, 2), 2, 2, 8)).toBeNull()
    expect(contentBox(1920, 1080)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    const tall = contentBox(1080, 1920)
    expect(tall.h).toBe(1); expect(tall.w).toBeCloseTo((9 / 16) / (16 / 9))
  })
})
