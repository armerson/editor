import { describe, expect, it } from "vitest"
import { HANN, MAP_CELLS, VIT_LOST_SCORE, boxFromRing, clipBox, cropFrom, cropSquare, cropTensor, feetOf, readMaps } from "../vitTrack"

describe("VitTrack geometry (as OpenCV's TrackerVit)", () => {
  it("crops a square around the box, sized from its area", () => {
    // 10×40 → √400 = 20, ×4 = 80; centred with C++ integer division.
    expect(cropSquare({ x: 100, y: 50, w: 10, h: 40 }, 4)).toEqual({ x: 65, y: 30, size: 80 })
    expect(cropSquare({ x: 0, y: 0, w: 9, h: 20 }, 2)).toEqual({ x: -9, y: -3, size: 27 })
  })
  it("reads black off the picture, and repeats edge pixels when resizing", () => {
    const f = { w: 2, h: 2, rgba: new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255]) }
    const c = cropFrom(f, { x: -2, y: 0, size: 4 })
    expect([...c.rgba.slice(0, 4)]).toEqual([0, 0, 0, 0]) // off the picture
    expect([...c.rgba.slice(8, 12)]).toEqual([255, 255, 255, 255])
    // A 2×2 white crop upscaled: every sample stays white (no dark border).
    const t = cropTensor({ w: 2, h: 2, rgba: f.rgba }, { x: 0, y: 0, size: 2 }, 8)
    const white = (255 - 0.485 * 255) / (0.229 * 255)
    expect(Math.min(...t.slice(0, 64))).toBeCloseTo(white, 4)
    expect(Math.max(...t.slice(0, 64))).toBeCloseTo(white, 4)
  })
  it("turns the model's maps into a box, and reports a lost player", () => {
    const P = MAP_CELLS
    const conf = new Float32Array(P), sizes = new Float32Array(2 * P), offsets = new Float32Array(2 * P)
    const at = 8 * 16 + 8 // centre cell
    conf[at] = 0.9; sizes[at] = 0.25; sizes[P + at] = 0.5; offsets[at] = 0.5; offsets[P + at] = 0.5
    const last = { x: 100, y: 100, w: 20, h: 20 }
    const r = readMaps(conf, sizes, offsets, last, 80, { w: 1000, h: 1000 })
    expect(r.score).toBeCloseTo(0.9 * HANN[at])
    // Centre 8.5/16 of an 80 px crop starting at 70 (box centred on the cell).
    expect(r.box).toEqual({ x: 102, y: 92, w: 20, h: 40 })
    const lost = readMaps(new Float32Array(P).fill(0.1), sizes, offsets, last, 80, { w: 1000, h: 1000 })
    expect(lost.score).toBeLessThan(VIT_LOST_SCORE); expect(lost.box).toBeNull()
  })
  it("keeps boxes on the picture", () => {
    expect(clipBox({ x: -5, y: 990, w: 20, h: 30 }, { w: 1000, h: 1000 }, 10)).toEqual({ x: 0, y: 990, w: 15, h: 10 })
  })
  it("puts the body above the ring, and the ring back at the feet", () => {
    const b = boxFromRing({ x: 200, y: 300 }, 20)
    expect(b).toEqual({ x: 191, y: 260, w: 18, h: 40 })
    expect(feetOf(b)).toEqual({ x: 200, y: 300 })
  })
})
