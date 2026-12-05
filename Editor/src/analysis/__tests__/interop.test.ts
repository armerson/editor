import { describe, expect, it } from "vitest"
import { applyContext, categoryFor, detectImport, importEvents, parseEventsCsv, parseTime } from "../interop"
import { DEFAULT_CATEGORIES, newProject } from "../model"

const withVideo = () => { const p = newProject(); p.sources.push({ id: "s", name: "m.mp4", size: 1, duration: 5400 }); return p }

describe("imports", () => {
  it("reads times in seconds and clock formats", () => {
    expect(parseTime("12:34")).toBe(754)
    expect(parseTime("1:02:03")).toBe(3723)
    expect(parseTime("75.5")).toBe(75.5)
    expect(parseTime("soon")).toBeNull()
  })
  it("reads a spreadsheet/Veo-style CSV with quoted notes and several players", () => {
    const e = parseEventsCsv('Time,Tag,Player,Comment\n10:05,Pressing,"Sam; Jo","Win it back, quickly"\n,Goal,,\n55:00,Shot,Alex,')
    expect(e).toHaveLength(2)
    expect(e[0]).toMatchObject({ time: 605, category: "Pressing", players: ["Sam", "Jo"], note: "Win it back, quickly" })
  })
  it("recognises match context, events JSON and QuickCut's own report", () => {
    expect(detectImport("ctx.json", JSON.stringify({ format: "quickcut.match-context.v1", squad: [] })).kind).toBe("context")
    expect(detectImport("ev.json", JSON.stringify({ format: "quickcut.events.v1", events: [{ time: "1:00", category: "Goals" }] }))).toMatchObject({ kind: "events", events: [{ time: 60 }] })
    expect(detectImport("r.json", JSON.stringify({ format: "quickcut-analysis-report", moments: [{ time: 5, category: "Pressing", players: [], note: "" }] })).kind).toBe("events")
    expect(detectImport("x.json", "{}").kind).toBe("unknown")
  })
  it("applies fixtures and squads without replacing what's there", () => {
    const p = { ...newProject(), players: ["Sam"] }
    const q = applyContext(p, { format: "quickcut.match-context.v1", fixture: { home: "Example FC", away: "Rivals", date: "5 Dec" }, squad: [{ name: "Sam" }, { name: "Jo", number: 7 }] })
    expect(q.title).toBe("Example FC v Rivals · 5 Dec")
    expect(q.players).toEqual(["Sam", "7 Jo"])
  })
  it("matches categories by name and creates new ones for unknown labels", () => {
    expect(categoryFor(DEFAULT_CATEGORIES, "pressing").id).toBe("pressing")
    expect(categoryFor(DEFAULT_CATEGORIES, "Set Pieces").id).toBe("setpieces")
    const r = categoryFor(DEFAULT_CATEGORIES, "Build-up")
    expect(r.categories).toHaveLength(DEFAULT_CATEGORIES.length + 1)
  })
  it("adds events as tags with the kick-off offset, skipping duplicates and out-of-video times", () => {
    const p = withVideo()
    const events = [{ time: 60, category: "Pressing" }, { time: 60, category: "Pressing" }, { time: 99999, category: "Goals" }]
    const { project, added } = importEvents(p, "s", events, 120)
    expect(added).toBe(1)
    expect(project.tags[0]).toMatchObject({ time: 180, start: 175, end: 185, categoryId: "pressing" })
    expect(importEvents(project, "s", events, 120).added).toBe(0)
  })
})
