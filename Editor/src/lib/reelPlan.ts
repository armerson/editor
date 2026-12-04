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
