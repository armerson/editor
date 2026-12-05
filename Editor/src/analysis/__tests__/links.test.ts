import { describe, expect, it } from "vitest"
import { drawingAt, hitDrawing, newDrawing, newLink, resolveLinks, setKeyAt, traceKeyAt, withoutDrawings } from "../model"

const ring = (x: number, y: number) => newDrawing("s", "circle", [{ x, y }, { x: x + 0.03, y }], "#facc15", 0)

describe("re-tracing", () => {
  it("replaces the old path it passes over, and keeps the rest", () => {
    let d = ring(0.5, 0.5)
    for (const t of [1, 1.1, 1.2, 1.3, 1.4, 2]) d = setKeyAt(d, t, [{ x: 0.9, y: 0.9 }, { x: 0.93, y: 0.9 }])
    // Trace again from 1.05 to 1.35: old keys at 1.1–1.3 go, 1, 1.4 and 2 stay.
    d = setKeyAt(d, 1.05, [{ x: 0.2, y: 0.2 }, { x: 0.23, y: 0.2 }])
    d = traceKeyAt(d, 1.05, 1.35, [{ x: 0.25, y: 0.2 }, { x: 0.28, y: 0.2 }])
    expect(d.keys!.map((k) => k.t)).toEqual([1, 1.05, 1.35, 1.4, 2])
    expect(drawingAt(d, 1.35).points[0]).toEqual({ x: 0.25, y: 0.2 })
  })
})

describe("links between players", () => {
  it("sits on both players as they move", () => {
    const a = setKeyAt(setKeyAt(ring(0.2, 0.5), 0, [{ x: 0.2, y: 0.5 }, { x: 0.23, y: 0.5 }]), 2, [{ x: 0.4, y: 0.5 }, { x: 0.43, y: 0.5 }])
    const b = ring(0.8, 0.6)
    const link = newLink(a, b, "#fff", 0)
    expect(link.links).toEqual([a.id, b.id])
    const [, , l] = resolveLinks([a, b, link].map((d) => drawingAt(d, 2)))
    expect(l.points).toEqual([{ x: 0.4, y: 0.5 }, { x: 0.8, y: 0.6 }])
  })
  it("is hidden when one player isn't on screen", () => {
    const a = ring(0.2, 0.5), b = ring(0.8, 0.6)
    expect(resolveLinks([a, newLink(a, b, "#fff", 0)]).map((d) => d.kind)).toEqual(["circle"])
  })
  it("is only tapped near its line, so it doesn't block things under it", () => {
    const a = ring(0.2, 0.2), b = ring(0.8, 0.8)
    const l = resolveLinks([a, b, newLink(a, b, "#fff", 0)])
    expect(hitDrawing(l, { x: 0.5, y: 0.5 })?.kind).toBe("link")
    expect(hitDrawing(l, { x: 0.7, y: 0.3 })).toBeUndefined()
    // Tapping a player picks their ring, not the link that starts there.
    expect(hitDrawing(l, { x: 0.2, y: 0.2 })?.id).toBe(a.id)
  })
  it("goes when either of its players is deleted", () => {
    const a = ring(0.2, 0.5), b = ring(0.8, 0.6), c = ring(0.5, 0.5)
    const all = [a, b, c, newLink(a, b, "#fff", 0), newLink(b, c, "#fff", 0)]
    expect(withoutDrawings(all, [a.id]).map((d) => d.kind)).toEqual(["circle", "circle", "link"])
    expect(withoutDrawings(all, [b.id]).map((d) => d.kind)).toEqual(["circle", "circle"])
  })
})
