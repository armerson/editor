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
