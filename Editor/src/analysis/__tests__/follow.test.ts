import { describe, expect, it } from "vitest"
import { drawingAt, hasKeyAt, newDrawing, removeKeyAt, setKeyAt } from "../model"

const ring = () => newDrawing("s", "circle", [{ x: 0.2, y: 0.5 }, { x: 0.25, y: 0.5 }], "#facc15", 10)

describe("follow player (keyframed drawings)", () => {
  it("stays put without keyframes", () => {
    const d = ring()
    expect(drawingAt(d, 12).points).toEqual(d.points)
  })
  it("glides between positions and holds before the first and after the last", () => {
    let d = setKeyAt(ring(), 10, [{ x: 0.2, y: 0.5 }, { x: 0.25, y: 0.5 }])
    d = setKeyAt(d, 12, [{ x: 0.6, y: 0.3 }, { x: 0.65, y: 0.3 }])
    const mid = drawingAt(d, 11).points
    expect(mid[0].x).toBeCloseTo(0.4); expect(mid[0].y).toBeCloseTo(0.4); expect(mid[1].x).toBeCloseTo(0.45)
    expect(drawingAt(d, 9).points[0].x).toBeCloseTo(0.2)
    expect(drawingAt(d, 20).points[0].x).toBeCloseTo(0.6)
  })
  it("replaces a position at the same moment, keeps time order and stretches visibility", () => {
    let d = setKeyAt(ring(), 13, [{ x: 0.5, y: 0.5 }, { x: 0.55, y: 0.5 }])
    d = setKeyAt(d, 11, [{ x: 0.3, y: 0.5 }, { x: 0.35, y: 0.5 }])
    d = setKeyAt(d, 13.01, [{ x: 0.9, y: 0.5 }, { x: 0.95, y: 0.5 }])
    expect(d.keys!.map((k) => k.t)).toEqual([11, 13.01])
    expect(d.keys![1].points[0].x).toBe(0.9)
    expect(d.end).toBeGreaterThanOrEqual(14)
    expect(hasKeyAt(d, 11.02)).toBe(true)
  })
  it("removes positions, and stops following when none are left", () => {
    let d = setKeyAt(ring(), 11, [{ x: 0.3, y: 0.5 }, { x: 0.35, y: 0.5 }])
    d = setKeyAt(d, 12, [{ x: 0.4, y: 0.5 }, { x: 0.45, y: 0.5 }])
    d = removeKeyAt(d, 12)
    expect(d.keys).toHaveLength(1)
    expect(removeKeyAt(d, 11).keys).toBeUndefined()
  })
})

describe("smooth following", () => {
  it("curves through three positions instead of cutting the corner, and hits each exactly", () => {
    let d = setKeyAt(ring(), 10, [{ x: 0.2, y: 0.6 }, { x: 0.25, y: 0.6 }])
    d = setKeyAt(d, 12, [{ x: 0.5, y: 0.3 }, { x: 0.55, y: 0.3 }])
    d = setKeyAt(d, 14, [{ x: 0.8, y: 0.6 }, { x: 0.85, y: 0.6 }])
    expect(drawingAt(d, 12).points[0]).toEqual({ x: 0.5, y: 0.3 })
    const straightY = 0.6 + (0.3 - 0.6) * 0.5 // halfway on a straight line from 10 s to 12 s
    expect(drawingAt(d, 11).points[0].y).toBeLessThan(straightY) // rounds over the top
    expect(drawingAt(d, 11).points[0].x).toBeCloseTo(0.35, 1)
  })
})
