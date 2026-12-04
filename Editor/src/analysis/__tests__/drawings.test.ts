import { describe, expect, it } from "vitest"
import { crossedFreeze, drawingBounds, hitDrawing, moveDrawing, newDrawing, newProject, parseAnalysisProject, rateAt, visibleDrawings } from "../model"

describe("annotation positioning", () => {
  it("stores points on the 0-1 frame, clamped", () => {
    const d = newDrawing("s", "arrow", [{ x: -0.2, y: 0.5 }, { x: 1.3, y: 0.5 }], "#fff", 10)
    expect(d.points).toEqual([{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }])
    expect([d.start, d.end]).toEqual([10, 14])
  })
  it("moves a drawing without leaving the frame", () => {
    const d = newDrawing("s", "line", [{ x: 0.2, y: 0.2 }, { x: 0.6, y: 0.4 }], "#fff", 0)
    const m = moveDrawing(d, 0.1, 0.1)
    expect(m.points[0].x).toBeCloseTo(0.3); expect(m.points[1].y).toBeCloseTo(0.5)
    const edge = moveDrawing(d, 0.9, -0.9)
    expect(edge.points[1].x).toBeCloseTo(1); expect(edge.points[0].y).toBeCloseTo(0)
  })
  it("finds the top drawing under a tap, with circle radius counted", () => {
    const a = newDrawing("s", "circle", [{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.5 }], "#fff", 0)
    const b = newDrawing("s", "text", [{ x: 0.52, y: 0.5 }], "#fff", 0, "Press!")
    expect(hitDrawing([a, b], { x: 0.53, y: 0.5 })?.id).toBe(b.id)
    expect(hitDrawing([a], { x: 0.42, y: 0.5 })?.id).toBe(a.id)
    expect(hitDrawing([a, b], { x: 0.1, y: 0.1 })).toBeUndefined()
    expect(drawingBounds(a).x0).toBeCloseTo(0.37)
  })
})

describe("timing", () => {
  it("shows drawings only in their time window and video", () => {
    const d = newDrawing("s", "arrow", [{ x: 0, y: 0 }, { x: 1, y: 1 }], "#fff", 20)
    expect(visibleDrawings([d], "s", 22)).toHaveLength(1)
    expect(visibleDrawings([d], "s", 25)).toHaveLength(0)
    expect(visibleDrawings([d], "other", 22)).toHaveLength(0)
  })
  it("detects freezes crossed during normal playback but not on seeks", () => {
    const f = [{ id: "f", sourceId: "s", time: 30, seconds: 3 }]
    expect(crossedFreeze(f, "s", 29.8, 30.05)?.id).toBe("f")
    expect(crossedFreeze(f, "s", 10, 40)).toBeUndefined()
    expect(crossedFreeze(f, "s", 30.05, 30.3)).toBeUndefined()
  })
  it("plays slow-motion stretches at their rate", () => {
    const s = [{ id: "m", sourceId: "s", start: 50, end: 53, rate: 0.5 }]
    expect(rateAt(s, "s", 51)).toBe(0.5)
    expect(rateAt(s, "s", 53)).toBe(1)
  })
  it("keeps drawings, freezes and slow motion when saved", () => {
    const p = newProject()
    p.drawings.push(newDrawing("s", "zone", [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.1 }, { x: 0.3, y: 0.3 }, { x: 0.1, y: 0.3 }], "#3b82f6", 5))
    p.freezes.push({ id: "f", sourceId: "s", time: 5, seconds: 3 })
    const back = parseAnalysisProject(JSON.stringify(p))!
    expect(back.drawings[0].kind).toBe("zone")
    expect(back.freezes).toHaveLength(1)
    expect(parseAnalysisProject(JSON.stringify({ sources: [], tags: [] }))!.drawings).toEqual([])
  })
})
