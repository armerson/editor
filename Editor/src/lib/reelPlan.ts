// The order clips play in and when each one starts, shared by the preview
// player, the timeline and goal placement. Mirrors Renderer/src/lib/reelTiming.ts:
//
//   [intro-role clips] → [intro card] → [normal clips] → [outro card] → [outro-role clips]
import type { Clip } from "../types"

/** A clip as the player sees it. Replays reuse their source clip's video. */
export type PlaybackClip = Clip & {
  /** 0.5 for slow motion; 1 (or absent) for normal speed. */
  playbackRate?: number
  /** Set on replay segments: the id of the clip they replay. */
  replayOf?: string
}

/** Seconds a clip occupies in the reel (slow motion makes it longer). */
export function clipReelSeconds(c: Pick<PlaybackClip, "trimStart" | "trimEnd" | "playbackRate">): number {
  return Math.max(0, c.trimEnd - c.trimStart) / (c.playbackRate || 1)
}

export const isNormalRole = (c: Pick<Clip, "role">) => !c.role || c.role === "normal"

export type ReelPlan<C extends PlaybackClip = PlaybackClip> = {
  introRoleClips: C[]
  normalClips: C[]
  outroRoleClips: C[]
  /** Every clip in playback order. */
  order: C[]
  /** startTimes[i] is when order[i] starts in the reel (seconds). */
  startTimes: number[]
  totalDuration: number
}

export function buildReelPlan<C extends PlaybackClip>(clips: C[], introSeconds: number, outroSeconds: number): ReelPlan<C> {
  const introRoleClips = clips.filter((c) => c.role === "intro")
  const normalClips = clips.filter(isNormalRole)
  const outroRoleClips = clips.filter((c) => c.role === "outro")
  const order = [...introRoleClips, ...normalClips, ...outroRoleClips]

  const startTimes: number[] = []
  let t = introRoleClips.length === 0 ? introSeconds : 0
  for (let i = 0; i < order.length; i++) {
    startTimes.push(t)
    t += clipReelSeconds(order[i])
    if (introRoleClips.length > 0 && i === introRoleClips.length - 1) t += introSeconds
    if (outroRoleClips.length > 0 && i === introRoleClips.length + normalClips.length - 1) t += outroSeconds
  }
  const totalDuration = introSeconds + order.reduce((s, c) => s + clipReelSeconds(c), 0) + outroSeconds
  return { introRoleClips, normalClips, outroRoleClips, order, startTimes, totalDuration }
}

/** The clip playing at `reelSeconds`, and the source-video time at that moment. */
export function clipAtReelTime<C extends PlaybackClip>(plan: ReelPlan<C>, reelSeconds: number): { clip: C; timeInClip: number } | null {
  for (let i = 0; i < plan.order.length; i++) {
    const clip = plan.order[i]
    const start = plan.startTimes[i]
    const len = clipReelSeconds(clip)
    if (reelSeconds >= start && reelSeconds < start + len) {
      return { clip, timeInClip: clip.trimStart + (reelSeconds - start) * (clip.playbackRate || 1) }
    }
  }
  return null
}

/** Where the intro and outro cards sit in the reel (seconds). */
export function cardStarts(plan: ReelPlan, outroSeconds: number): { introStart: number; outroStart: number } {
  const nIntro = plan.introRoleClips.length
  const introStart = nIntro === 0 ? 0 : plan.startTimes[nIntro - 1] + clipReelSeconds(plan.order[nIntro - 1])
  const firstOutro = nIntro + plan.normalClips.length
  const outroStart = plan.outroRoleClips.length > 0 ? plan.startTimes[firstOutro] - outroSeconds : plan.totalDuration - outroSeconds
  return { introStart, outroStart }
}

export type ReelPoint =
  | { kind: "clip"; index: number; timeInClip: number }
  | { kind: "intro"; into: number }
  | { kind: "outro"; into: number }

/** What plays at `reelSeconds` (clamped into the reel): a clip, or how far into a card. */
export function reelPointAt(plan: ReelPlan, reelSeconds: number, introSeconds: number, outroSeconds: number): ReelPoint | null {
  if (plan.totalDuration <= 0) return null
  const t = Math.max(0, Math.min(reelSeconds, plan.totalDuration - 0.05))
  for (let i = 0; i < plan.order.length; i++) {
    const clip = plan.order[i]
    const start = plan.startTimes[i]
    if (t >= start && t < start + clipReelSeconds(clip)) return { kind: "clip", index: i, timeInClip: clip.trimStart + (t - start) * (clip.playbackRate || 1) }
  }
  const { introStart, outroStart } = cardStarts(plan, outroSeconds)
  if (introSeconds > 0 && t >= introStart && t < introStart + introSeconds) return { kind: "intro", into: t - introStart }
  if (outroSeconds > 0 && t >= outroStart && t < outroStart + outroSeconds) return { kind: "outro", into: t - outroStart }
  return null
}
