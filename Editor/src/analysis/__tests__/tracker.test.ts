import { describe, expect, it } from "vitest"
import { DOUBT_MIN, adapt, colourScore, contentBox, findPlayer, patchRect, type Img } from "../tracker"

/** Striped grass with small players: [x, y (feet), shirt colour]. */
function pitch(players: [number, number, number[]][], light = 0, seed = 1): Img {
  const w = 120, h = 70, data = new Float32Array(w * h * 3)
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const stripe = Math.floor(x / 15) % 2 ? 1.08 : 0.94, n = (rnd() - 0.5) * 20, i = (y * w + x) * 3
    data[i] = 50 * stripe + n + light; data[i + 1] = 125 * stripe + n + light; data[i + 2] = 45 * stripe + n + light
  }
  for (const [px, py, shirt] of players) for (let y = py - 14; y < py; y++) for (let x = px - 3; x <= px + 3; x++) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue
    const i = (y * w + x) * 3, c = y < py - 9 ? shirt : y < py - 5 ? [235, 235, 235] : [30, 30, 30]
    data[i] = c[0] + light; data[i + 1] = c[1] + light; data[i + 2] = c[2] + light
  }
  return { w, h, data }
}
const RED = [200, 30, 40], BLUE = [40, 70, 200]

describe("auto-follow matching", () => {
  const start = pitch([[40, 40, RED], [80, 40, BLUE]])
  const tpl = patchRect(start, 40, 33, 4, 8)!

  it("finds the player's body after they move", () => {
    const m = findPlayer(pitch([[47, 43, RED], [80, 40, BLUE]], 0, 2), tpl, 40, 33, 12)
    expect([m.x, m.y]).toEqual([47, 36])
    expect(m.raw).toBeLessThan(DOUBT_MIN)
  })
  it("uses kit colour: picks the red player, not the blue one equally near", () => {
    const m = findPlayer(pitch([[50, 40, RED], [30, 40, BLUE]], 0, 3), tpl, 40, 33, 14)
    expect(m.x).toBe(50)
  })
  it("prefers the look-alike where the player was heading", () => {
    // Two red players either side; the prediction says it went right.
    const img = pitch([[52, 40, RED], [30, 40, RED]], 0, 4)
    expect(findPlayer(img, tpl, 50, 33, 16).x).toBe(52)
    expect(findPlayer(img, tpl, 32, 33, 16).x).toBe(30)
  })
  it("copes with the light changing", () => {
    const m = findPlayer(pitch([[43, 41, RED]], 30, 5), tpl, 40, 33, 10)
    expect([m.x, m.y]).toEqual([43, 34])
  })
  it("scores grass as a poor match when the player has gone", () => {
    const m = findPlayer(pitch([], 0, 6), tpl, 40, 33, 10)
    expect(m.raw).toBeGreaterThan(DOUBT_MIN)
  })
  it("adapts slowly and keeps some of the original look", () => {
    const fresh = patchRect(pitch([[40, 40, BLUE]]), 40, 33, 4, 8)!
    const a = adapt(tpl, fresh, tpl)
    expect(a.data[0]).toBeCloseTo(tpl.data[0] * 0.92 + fresh.data[0] * 0.08)
    expect(patchRect(start, 1, 1, 4, 8)).toBeNull()
    expect(colourScore(start, tpl, 100, 0, 0)).toBe(Infinity)
  })
  it("maps letterboxed videos into the 16:9 frame", () => {
    expect(contentBox(1920, 1080)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    const tall = contentBox(1080, 1920)
    expect(tall.h).toBe(1); expect(tall.w).toBeCloseTo((9 / 16) / (16 / 9))
  })
})
