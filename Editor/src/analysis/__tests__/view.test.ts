import { describe, expect, it } from "vitest"
import { NO_ZOOM, clampZoom, detectFps, panZoom, screenToFrame, snapToFrame, zoomAt, zoomStyle } from "../view"

describe("zoom and pan", () => {
  it("no style at 1x, a transform when zoomed", () => {
    expect(zoomStyle(NO_ZOOM)).toBeUndefined()
    expect(zoomStyle({ scale: 2, x: 0.25, y: 0.75 })).toEqual({ transformOrigin: "25% 75%", transform: "scale(2)" })
  })
  it("keeps the point under the finger in place when zooming", () => {
    const at = { x: 0.3, y: 0.6 }
    const z = zoomAt(NO_ZOOM, 2, at)
    const c = screenToFrame(NO_ZOOM, at)
    // The frame point c must appear at screen position `at`: origin + (c - origin) * scale
    expect(z.x + (c.x - z.x) * z.scale).toBeCloseTo(at.x)
    expect(z.y + (c.y - z.y) * z.scale).toBeCloseTo(at.y)
    const z2 = zoomAt(z, 1.5, { x: 0.8, y: 0.2 })
    const c2 = screenToFrame(z, { x: 0.8, y: 0.2 })
    expect(z2.x + (c2.x - z2.x) * z2.scale).toBeCloseTo(0.8)
  })
  it("never goes past 4x, back to the whole frame below 1x, and keeps the origin on the frame", () => {
    expect(zoomAt({ scale: 3.5, x: 0.5, y: 0.5 }, 2, { x: 0.5, y: 0.5 }).scale).toBe(4)
    expect(zoomAt({ scale: 1.2, x: 0.2, y: 0.2 }, 0.5, { x: 0.5, y: 0.5 })).toEqual(NO_ZOOM)
    expect(clampZoom({ scale: 2, x: -1, y: 3 })).toEqual({ scale: 2, x: 0, y: 1 })
  })
  it("pans so the picture follows the finger", () => {
    const z = { scale: 2, x: 0.5, y: 0.5 }
    const before = screenToFrame(z, { x: 0.5, y: 0.5 })
    const moved = panZoom(z, 0.1, 0)
    // The frame point that was under the finger is now 0.1 to the right on screen.
    expect(moved.x + (before.x - moved.x) * moved.scale).toBeCloseTo(0.6)
    expect(panZoom(NO_ZOOM, 0.3, 0.3)).toEqual(NO_ZOOM)
  })
})

describe("frame rate", () => {
  it("detects common frame rates from frame gaps", () => {
    expect(detectFps(Array(20).fill(1 / 25))).toBe(25)
    expect(detectFps([...Array(20).fill(1 / 30), 0.5, 0.2])).toBe(30)
    expect(detectFps(Array(20).fill(1 / 50))).toBe(50)
    expect(detectFps([0.04, 0.04])).toBeNull()
  })
  it("snaps times to frame starts", () => {
    expect(snapToFrame(1.03, 25)).toBeCloseTo(1.0)
    expect(snapToFrame(1.04, 25)).toBeCloseTo(1.04)
  })
})
