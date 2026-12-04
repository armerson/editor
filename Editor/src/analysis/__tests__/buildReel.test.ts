import { describe, expect, it } from "vitest"
import { createTag, newDrawing, newProject } from "../model"
import { TITLE_SECONDS, buildReel, reelFrames } from "../render/buildReel"

describe("building the coaching video", () => {
  const p = newProject()
  const src = { id: "s", name: "m.mp4", size: 1, duration: 600 }
  p.sources.push(src)
  const a = { ...createTag(p, src, 30, "pressing"), note: "Press together" }
  const b = { ...createTag(p, { ...src, id: "gone" }, 90, "defending") }
  p.freezes.push({ id: "f", sourceId: "s", time: 28, seconds: 3 })
  p.drawings.push(newDrawing("s", "arrow", [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }], "#fff", 28), newDrawing("s", "arrow", [{ x: 0, y: 0 }, { x: 1, y: 1 }], "#fff", 200))

  it("includes timing, drawings near the clip, titles and notes", () => {
    const { props, missing } = buildReel(p, [{ tag: a, title: "Press as a unit" }, { tag: b }], { srcFor: (id) => (id === "s" ? "blob:x" : undefined), titles: true, fade: true })
    expect(missing).toEqual(["gone"])
    expect(props.segments).toHaveLength(1)
    const s = props.segments[0]
    expect(s.seconds).toBe(13) // 10 s clip + 3 s freeze
    expect(s.drawings).toHaveLength(1)
    expect(s.title).toBe("Press as a unit")
    expect(s.note).toBe("Press together")
    expect(reelFrames(props)).toBe(Math.ceil(TITLE_SECONDS * 30) + 13 * 30)
  })
  it("uses the category name when there's no title, and no title cards when off", () => {
    const { props } = buildReel(p, [{ tag: a }], { srcFor: () => "blob:x", titles: false, fade: false })
    expect(props.segments[0].title).toBe("Pressing")
    expect(props.titleSeconds).toBe(0)
  })
})
