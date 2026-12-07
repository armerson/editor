import { describe, expect, it } from "vitest"
import { fitPlayerBox, radiusForBody } from "../playerFit"

/** Striped, noisy grass with a 10×24 player (feet at 60,80) and a white line. */
function scene() {
  const w = 120, h = 100, rgba = new Uint8ClampedArray(w * h * 4)
  let s = 7
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, k = Math.floor(x / 15) % 2 ? 1.08 : 0.94, n = (rnd() - 0.5) * 16
    rgba[i] = 50 * k + n; rgba[i + 1] = 125 * k + n; rgba[i + 2] = 45 * k + n; rgba[i + 3] = 255
  }
  const put = (x0: number, y0: number, bw: number, bh: number, c: number[]) => {
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = (y * w + x) * 4; rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2] }
  }
  put(55, 56, 10, 14, [200, 30, 40]); put(55, 70, 10, 5, [235, 235, 235]); put(56, 75, 3, 5, [30, 30, 30]); put(61, 75, 3, 5, [30, 30, 30])
  put(0, 95, 120, 2, [240, 240, 240]) // a pitch line below
  return { w, h, rgba }
}

describe("fitting the player under a ring", () => {
  it("finds the same player box however big the ring is drawn", () => {
    for (const r of [8, 12, 18, 26]) {
      const b = fitPlayerBox(scene(), { x: 0, y: 0 }, { x: 60, y: 80 }, r)
      expect(b, `r=${r}`).toEqual({ x: 55, y: 56, w: 10, h: 24 })
    }
    expect(radiusForBody({ x: 0, y: 0, w: 10, h: 24 })).toBe(12)
  })
  it("copes with a ring a little off the feet, and with frame regions", () => {
    const f = scene()
    expect(fitPlayerBox(f, { x: 0, y: 0 }, { x: 63, y: 77 }, 14)).toEqual({ x: 55, y: 56, w: 10, h: 24 })
    expect(fitPlayerBox(f, { x: 1000, y: 500 }, { x: 1060, y: 580 }, 14)).toEqual({ x: 1055, y: 556, w: 10, h: 24 })
  })
  it("returns nothing on empty grass, so the ring as drawn is used", () => {
    expect(fitPlayerBox(scene(), { x: 0, y: 0 }, { x: 20, y: 40 }, 12)).toBeNull()
  })
})
