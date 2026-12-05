import { describe, expect, it } from "vitest"
import { createTag, newProject } from "../model"
import { reportJson, summarise, tagsCsv } from "../summary"

const src = { id: "s", name: "match.mp4", size: 1, duration: 5400 }
function project() {
  const p = newProject("U14 v Rivals")
  p.sources.push(src)
  p.players = ["Sam", "Jo"]
  p.tags.push(
    { ...createTag(p, src, 300, "pressing"), players: ["Sam"] },
    { ...createTag(p, src, 600, "positive"), players: ["Sam"], note: 'Great "third man" run, well done' },
    { ...createTag(p, src, 3000, "improve"), players: ["Jo"] },
    createTag(p, src, 3500, "pressing"),
  )
  return p
}

describe("review dashboard", () => {
  it("counts only tagged moments, by category, player and positive/improve", () => {
    const s = summarise(project())
    expect(s.total).toBe(4)
    expect(s.byCategory.find((c) => c.id === "pressing")?.total).toBe(2)
    expect(s.positive).toHaveLength(1)
    expect(s.improve).toHaveLength(1)
    expect(s.players.map((x) => [x.name, x.total, x.positive, x.improve])).toEqual([["Sam", 2, 1, 0], ["Jo", 1, 0, 1]])
    expect(s.withNotes).toBe(1)
  })
  it("compares halves only when half-time is set", () => {
    const p = project()
    expect(summarise(p).halvesKnown).toBe(false)
    p.halfTime = { s: 2700 }
    const pressing = summarise(p).byCategory.find((c) => c.id === "pressing")!
    expect([pressing.first, pressing.second]).toEqual([1, 1])
  })
  it("exports CSV safely (quotes, commas) and a report that separates counts from the coach's words", () => {
    const p = project()
    p.observations = "Good shape out of possession."
    p.priorities = ["Pressing triggers"]
    const csv = tagsCsv(p)
    expect(csv.split("\n")[0]).toContain("moment_seconds")
    expect(csv).toContain('"Great ""third man"" run, well done"')
    expect(csv.trim().split("\n")).toHaveLength(5)
    const r = reportJson(p)
    expect(r.countedFromTags.note).toMatch(/Not automatically detected/)
    expect(r.enteredByCoach.trainingPriorities).toEqual(["Pressing triggers"])
    expect(r.countedFromTags.byCategory[0]).not.toHaveProperty("firstHalf")
  })
})
