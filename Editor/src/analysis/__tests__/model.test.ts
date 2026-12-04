import { describe, expect, it } from "vitest"
import { addCategory, clipWindow, createTag, filterTags, formatClock, halfOf, matchSource, newProject, parseAnalysisProject, removeCategory, setTagBound } from "../model"

const source = { id: "s1", name: "match.mp4", size: 1000, duration: 5400 }

describe("clip timing", () => {
  it("puts the clip window around the moment, inside the video", () => {
    expect(clipWindow(100, 5, 5, 5400)).toEqual({ start: 95, end: 105 })
    expect(clipWindow(2, 5, 5, 5400)).toEqual({ start: 0, end: 7 })
    expect(clipWindow(5398, 5, 5, 5400)).toEqual({ start: 5393, end: 5400 })
  })

  it("creates a tag with the project's window", () => {
    const p = { ...newProject(), before: 8, after: 3 }
    const t = createTag(p, source, 600, "pressing")
    expect(t).toMatchObject({ sourceId: "s1", time: 600, start: 592, end: 603, categoryId: "pressing", players: [], note: "" })
  })

  it("keeps start before end and inside the video when adjusting", () => {
    const t = createTag(newProject(), source, 100, "goals")
    expect(setTagBound(t, "start", 200, 5400).start).toBe(104.5)
    expect(setTagBound(t, "end", 10, 5400).end).toBe(95.5)
    expect(setTagBound(t, "end", 9999, 5400).end).toBe(5400)
    expect(setTagBound(t, "start", -3, 5400).start).toBe(0)
  })
})

describe("filters and halves", () => {
  const p = newProject()
  const a = { ...createTag(p, source, 300, "pressing"), players: ["Sam"] }
  const b = createTag(p, source, 3000, "defending")
  const c = createTag(p, source, 100, "pressing")
  it("filters by category and player, in time order", () => {
    expect(filterTags([a, b, c], { categoryIds: ["pressing"] }).map((t) => t.time)).toEqual([100, 300])
    expect(filterTags([a, b, c], { player: "Sam" })).toHaveLength(1)
    expect(filterTags([a, b, c], {})).toHaveLength(3)
  })
  it("knows the half only when half-time is set", () => {
    expect(halfOf(a, {})).toBeUndefined()
    expect(halfOf(a, { s1: 2700 })).toBe(1)
    expect(halfOf(b, { s1: 2700 })).toBe(2)
  })
})

describe("categories", () => {
  it("adds custom categories and never removes built-in ones", () => {
    let p = addCategory(newProject(), "  Build-up play ", "#06b6d4")
    const custom = p.categories.at(-1)!
    expect(custom.name).toBe("Build-up play")
    p = removeCategory(p, "goals")
    expect(p.categories.some((c) => c.id === "goals")).toBe(true)
    p = removeCategory(p, custom.id)
    expect(p.categories.some((c) => c.id === custom.id)).toBe(false)
  })
})

describe("persistence", () => {
  it("round-trips a project and fills defaults for older files", () => {
    const p = newProject("Cup final")
    p.sources.push(source)
    p.tags.push(createTag(p, source, 60, "goals"))
    const back = parseAnalysisProject(JSON.stringify(p))!
    expect(back.title).toBe("Cup final")
    expect(back.tags[0].start).toBe(55)
    const old = parseAnalysisProject(JSON.stringify({ title: "Old", sources: [], tags: [{ id: "x", sourceId: "s", time: 1, start: 0, end: 2, categoryId: "goals" }] }))!
    expect(old.categories.length).toBeGreaterThan(5)
    expect(old.tags[0].players).toEqual([])
    expect(parseAnalysisProject("nope")).toBeNull()
    expect(parseAnalysisProject("{}")).toBeNull()
  })
  it("relinks a file by name and size", () => {
    expect(matchSource([source], { name: "match.mp4", size: 1000 })?.id).toBe("s1")
    expect(matchSource([source], { name: "match.mp4", size: 999 })).toBeUndefined()
  })
  it("formats match clock times", () => {
    expect(formatClock(65)).toBe("1:05")
    expect(formatClock(3725)).toBe("1:02:05")
    expect(formatClock(12.34, true)).toBe("0:12.3")
  })
})
