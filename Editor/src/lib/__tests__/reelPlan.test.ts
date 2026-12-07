import { describe, expect, it } from "vitest"
import { buildReelPlan, clipAtReelTime, type PlaybackClip } from "../reelPlan"

const clip = (id: string, trimStart: number, trimEnd: number, extra: Partial<PlaybackClip> = {}): PlaybackClip => ({
  id, name: id, url: "", thumbnail: "", duration: 60, trimStart, trimEnd,
  showScoreboard: true, minuteMarker: "", showScorerAfterGoal: true, ...extra,
})

describe("buildReelPlan", () => {
  it("starts normal clips after the intro card and totals intro + clips + outro", () => {
    const plan = buildReelPlan([clip("a", 0, 4), clip("b", 10, 16)], 3, 5)
    expect(plan.order.map((c) => c.id)).toEqual(["a", "b"])
    expect(plan.startTimes).toEqual([3, 7])
    expect(plan.totalDuration).toBe(3 + 4 + 6 + 5)
  })

  it("puts intro-role clips before the card and outro-role clips after it", () => {
    const plan = buildReelPlan([clip("n", 0, 2), clip("o", 0, 1, { role: "outro" }), clip("i", 0, 2, { role: "intro" })], 3, 5)
    expect(plan.order.map((c) => c.id)).toEqual(["i", "n", "o"])
    expect(plan.startTimes).toEqual([0, 5, 12])
  })

  it("stretches slow-motion clips", () => {
    const plan = buildReelPlan([clip("a", 0, 4), clip("r", 1, 3, { playbackRate: 0.5 })], 0, 0)
    expect(plan.totalDuration).toBe(8)
    expect(clipAtReelTime(plan, 6)).toEqual({ clip: plan.order[1], timeInClip: 2 })
  })

  it("finds the clip and source time at a reel time", () => {
    const plan = buildReelPlan([clip("a", 2, 6), clip("b", 10, 16)], 3, 0)
    expect(clipAtReelTime(plan, 1)).toBeNull()
    expect(clipAtReelTime(plan, 4)?.timeInClip).toBe(3)
    expect(clipAtReelTime(plan, 8)?.clip.id).toBe("b")
  })
})

import { scoreAt } from "../score"
describe("scoreAt", () => {
  const goals = [
    { id: "1", clipId: "a", timeInClip: 5, side: "home" as const, scorerName: "Sam" },
    { id: "2", clipId: "b", timeInClip: 3, side: "away" as const, scorerName: "Jo" },
  ]
  const sb = { homeTeamName: "H", awayTeamName: "A", homeScore: 0, awayScore: 0 }
  it("counts earlier clips and goals so far, with the scorer for 5 s", () => {
    expect(scoreAt({ scoreboard: sb, goals, order: ["a", "b"], clipId: "b", timeInClip: 2 })).toMatchObject({ home: 1, away: 0, scorer: null })
    expect(scoreAt({ scoreboard: sb, goals, order: ["a", "b"], clipId: "b", timeInClip: 4 }).scorer?.scorerName).toBe("Jo")
    expect(scoreAt({ scoreboard: sb, goals, order: ["a", "b"], clipId: "a", timeInClip: 11 }).scorer).toBeNull()
  })
})

describe("reelPointAt (skip to a point)", () => {
  const mk = (id: string, len: number, role?: "intro" | "outro") => clip(id, 10, 10 + len, role ? { role } : {})
  it("finds the intro card, a clip and the outro card", async () => {
    const { reelPointAt } = await import("../reelPlan")
    const plan = buildReelPlan([mk("a", 5), mk("b", 4)], 3, 6)
    expect(reelPointAt(plan, 1, 3, 6)).toEqual({ kind: "intro", into: 1 })
    expect(reelPointAt(plan, 4, 3, 6)).toEqual({ kind: "clip", index: 0, timeInClip: 11 })
    expect(reelPointAt(plan, 9.5, 3, 6)).toEqual({ kind: "clip", index: 1, timeInClip: 11.5 })
    expect(reelPointAt(plan, 14, 3, 6)).toEqual({ kind: "outro", into: 2 })
    expect(reelPointAt(plan, 99, 3, 6)?.kind).toBe("outro")
    expect(reelPointAt(plan, -5, 3, 6)).toEqual({ kind: "intro", into: 0 })
  })
  it("places the cards between intro-role and outro-role clips", async () => {
    const { reelPointAt } = await import("../reelPlan")
    const plan = buildReelPlan([mk("i", 2, "intro"), mk("a", 5), mk("o", 2, "outro")], 3, 4)
    expect(reelPointAt(plan, 1, 3, 4)).toEqual({ kind: "clip", index: 0, timeInClip: 11 })
    expect(reelPointAt(plan, 3, 3, 4)).toEqual({ kind: "intro", into: 1 })
    expect(reelPointAt(plan, 11, 3, 4)).toEqual({ kind: "outro", into: 1 })
    expect(reelPointAt(plan, 15, 3, 4)).toEqual({ kind: "clip", index: 2, timeInClip: 11 })
  })
})
