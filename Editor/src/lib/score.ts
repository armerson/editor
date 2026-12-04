// Score and scorer at a moment in the preview. Same rules as the renderer's
// CumulativeScoreboard: goals in earlier clips plus goals so far in this one;
// the scorer shows for 5 s after a goal in the current clip.
import type { GoalEvent, ScoreboardData } from "../types"

export const SCORER_DISPLAY_SECONDS = 5

export function scoreAt(params: {
  scoreboard: ScoreboardData
  goals: GoalEvent[]
  /** Clip ids in reel playback order. */
  order: string[]
  clipId: string
  timeInClip: number
}): { home: number; away: number; scorer: GoalEvent | null } {
  const { scoreboard, goals, order, clipId, timeInClip } = params
  const idx = order.indexOf(clipId)
  const earlier = new Set(idx === -1 ? [] : order.slice(0, idx))
  const counted = goals.filter((g) => earlier.has(g.clipId) || (g.clipId === clipId && g.timeInClip <= timeInClip))
  const scorer = goals
    .filter((g) => g.clipId === clipId && g.timeInClip <= timeInClip && timeInClip <= g.timeInClip + SCORER_DISPLAY_SECONDS)
    .sort((a, b) => b.timeInClip - a.timeInClip)[0] ?? null
  return {
    home: scoreboard.homeScore + counted.filter((g) => g.side === "home").length,
    away: scoreboard.awayScore + counted.filter((g) => g.side === "away").length,
    scorer,
  }
}
