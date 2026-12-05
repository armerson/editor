import { describe, expect, it } from "vitest"
import { DEFAULT_LINEUPS, DEFAULT_STATS, importStats, lineupsForProject, lineupsFromProject, parseLineupText, statsForProject, statsFromProject } from "../matchCards"

describe("line-ups", () => {
  it("reads one player per line, with the shirt number before or after the name", () => {
    expect(parseLineupText("1 Alex Smith\n#7. Sam Jones\n  Jo   Bloggs  9 \nMia\n\n10) Ben")).toEqual([
      { number: "1", name: "Alex Smith" },
      { number: "7", name: "Sam Jones" },
      { number: "9", name: "Jo Bloggs" },
      { name: "Mia" },
      { number: "10", name: "Ben" },
    ])
  })

  it("round-trips through the project file, and old projects get an empty, switched-off card", () => {
    const state = { ...DEFAULT_LINEUPS, enabled: true, homeText: "7 Sam\nJo", homeFormation: "4-4-2" }
    const back = lineupsFromProject(lineupsForProject(state))
    expect(back).toMatchObject({ enabled: true, homeText: "7 Sam\nJo", awayText: "", homeFormation: "4-4-2" })
    expect(lineupsFromProject(undefined)).toEqual(DEFAULT_LINEUPS)
    expect(lineupsFromProject({ home: "not a list" }).homeText).toBe("")
  })
})

describe("stats import", () => {
  it("reads the club Veo tool's match report (your team is 'own')", () => {
    const out = importStats({
      title: "Ambassadors v Bessbrook",
      score: { own: 2, opponent: 1 },
      stats: {
        overview: { possession: { own: 54.26, opponent: 45.74 }, passes: { own: 155, opponent: 168 }, pass_accuracy: { own: 0.712, opponent: 0.65 } },
        attacking: { total_shots: { own: 12, opponent: 7 }, goals: { own: 2, opponent: 1 } },
        physical: { distance_total_meters: { own: 45210, opponent: 43870 } },
      },
    })
    expect(out?.source).toBe("Stats: Veo")
    expect(out?.rows).toEqual([
      { label: "Possession", home: "54.3", away: "45.7", unit: "%" },
      { label: "Shots", home: "12", away: "7" },
      { label: "Passes", home: "155", away: "168" },
      { label: "Pass accuracy", home: "71.2", away: "65", unit: "%" },
      { label: "Distance", home: "45.2", away: "43.9", unit: "km" },
    ])
  })

  it("reads Veo's own report shape (full_time pairs, key_stats)", () => {
    const out = importStats({ overview: { key_stats: { possession: { full_time: { own: 49.7, opponent: 50.3 } }, corners: { full_time: { own: 4, opponent: 2 } } } } })
    expect(out?.rows).toEqual([
      { label: "Possession", home: "49.7", away: "50.3", unit: "%" },
      { label: "Corners", home: "4", away: "2" },
    ])
  })

  it("reads QuickCut's own rows format and rejects files without stats", () => {
    expect(importStats({ format: "quickcut.match-stats.v1", source: "Our analyst", rows: [{ label: "Tackles", home: 20, away: "18" }, { label: "Bad" }] }))
      .toEqual({ rows: [{ label: "Tackles", home: "20", away: "18" }], source: "Our analyst" })
    expect(importStats({ hello: "world" })).toBeNull()
    expect(importStats(null)).toBeNull()
  })

  it("round-trips the stats through the project file", () => {
    const state = { ...DEFAULT_STATS, enabled: true, rows: [{ label: "Shots", home: "5", away: "3" }], source: "Stats: Veo" }
    expect(statsFromProject(statsForProject(state))).toEqual(state)
    expect(statsFromProject(undefined).enabled).toBe(false)
  })
})
