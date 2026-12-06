/**
 * Goal replays, shared by the editor preview and both renderers so they agree.
 *
 * A goal marked `replay: true` adds a replay segment straight after its clip:
 * the same video from REPLAY_BEFORE seconds before the goal to REPLAY_AFTER
 * seconds after it (within the clip's trim), optionally in slow motion.
 * Replays are muted and never add to the score.
 */

import type { ClipZoom } from '../types/reel';

export const REPLAY_BEFORE_SECONDS = 3;
export const REPLAY_AFTER_SECONDS = 1.5;

export type ReplayLength = 'short' | 'normal' | 'long';
/** Seconds of the clip shown before and after the goal, by replay length. */
export const REPLAY_WINDOWS: Record<ReplayLength, { before: number; after: number }> = {
  short: { before: 1.5, after: 1 },
  normal: { before: REPLAY_BEFORE_SECONDS, after: REPLAY_AFTER_SECONDS },
  long: { before: 5, after: 2 },
};
export const isReplayLength = (v: unknown): v is ReplayLength => v === 'short' || v === 'normal' || v === 'long';
export const SLOW_MOTION_RATE = 0.5;
/** Replays shorter than this (goal right at a trim edge) are skipped. */
const MIN_REPLAY_SECONDS = 0.5;

export type ReplayableClip = {
  id?: string;
  trimStart?: number;
  trimEnd?: number;
  role?: string;
  zoom?: ClipZoom;
  replayZoom?: ClipZoom;
};

export type ReplayGoal = {
  id?: string;
  clipId: string;
  timeInClip: number;
  replay?: boolean;
};

export type ReplaySegment = {
  /** Id of the clip being replayed. */
  replayOf: string;
  playbackRate: number;
};

export type ReplaySettings = { slowMotion?: boolean; length?: ReplayLength };

/** How long one replay plays in the reel, in seconds (when the goal isn't near a trim edge). */
export function replaySeconds(settings: ReplaySettings | undefined): number {
  const w = REPLAY_WINDOWS[settings?.length ?? 'normal'];
  return (w.before + w.after) / replayRate(settings);
}

export function replayRate(settings: ReplaySettings | undefined): number {
  return settings?.slowMotion === false ? 1 : SLOW_MOTION_RATE;
}

/**
 * Returns the clips with replay segments inserted after the clips they replay.
 * Replay segments copy their clip, with a new id, the replay window as trim,
 * `playbackRate`, `replayOf`, muted audio and no scorer callout. A replay
 * uses the clip's own replay zoom when it has one; otherwise it holds the
 * clip's full zoom: a "slowly zoom in" clip ends fully zoomed, so the replay
 * carries straight on instead of jumping back out.
 */
export function withReplays<C extends ReplayableClip>(
  clips: C[],
  goals: ReplayGoal[] | undefined,
  settings?: ReplaySettings,
): Array<C & Partial<ReplaySegment>> {
  const replayGoals = (goals ?? []).filter((g) => g.replay);
  if (replayGoals.length === 0) return clips;
  const rate = replayRate(settings);
  const window = REPLAY_WINDOWS[settings?.length ?? 'normal'];
  const out: Array<C & Partial<ReplaySegment>> = [];
  for (const clip of clips) {
    out.push(clip);
    if (!clip.id || (clip.role && clip.role !== 'normal')) continue;
    const start = clip.trimStart ?? 0;
    const end = clip.trimEnd ?? Number.POSITIVE_INFINITY;
    const mine = replayGoals
      .filter((g) => g.clipId === clip.id && g.timeInClip >= start && g.timeInClip <= end)
      .sort((a, b) => a.timeInClip - b.timeInClip);
    mine.forEach((g, i) => {
      const from = Math.max(start, g.timeInClip - window.before);
      const to = Math.min(end, g.timeInClip + window.after);
      if (to - from < MIN_REPLAY_SECONDS) return;
      out.push({
        ...clip,
        id: `${clip.id}~replay~${g.id ?? i}`,
        trimStart: from,
        trimEnd: to,
        playbackRate: rate,
        replayOf: clip.id!,
        muteAudio: true,
        showScorerAfterGoal: false,
        ...(clip.replayZoom
          ? { zoom: clip.replayZoom }
          : clip.zoom
            ? { zoom: { scale: clip.zoom.scale, x: clip.zoom.x, y: clip.zoom.y } }
            : {}),
      });
    });
  }
  return out;
}
