/**
 * Goal replays, shared by the editor preview and both renderers so they agree.
 *
 * A goal marked `replay: true` adds a replay segment straight after its clip:
 * the same video from REPLAY_BEFORE seconds before the goal to REPLAY_AFTER
 * seconds after it (within the clip's trim), optionally in slow motion.
 * Replays are muted and never add to the score.
 */

export const REPLAY_BEFORE_SECONDS = 3;
export const REPLAY_AFTER_SECONDS = 1.5;
export const SLOW_MOTION_RATE = 0.5;
/** Replays shorter than this (goal right at a trim edge) are skipped. */
const MIN_REPLAY_SECONDS = 0.5;

export type ReplayableClip = {
  id?: string;
  trimStart?: number;
  trimEnd?: number;
  role?: string;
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

export type ReplaySettings = { slowMotion?: boolean };

export function replayRate(settings: ReplaySettings | undefined): number {
  return settings?.slowMotion === false ? 1 : SLOW_MOTION_RATE;
}

/**
 * Returns the clips with replay segments inserted after the clips they replay.
 * Replay segments copy their clip, with a new id, the replay window as trim,
 * `playbackRate`, `replayOf`, muted audio and no scorer callout.
 */
export function withReplays<C extends ReplayableClip>(
  clips: C[],
  goals: ReplayGoal[] | undefined,
  settings?: ReplaySettings,
): Array<C & Partial<ReplaySegment>> {
  const replayGoals = (goals ?? []).filter((g) => g.replay);
  if (replayGoals.length === 0) return clips;
  const rate = replayRate(settings);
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
      const from = Math.max(start, g.timeInClip - REPLAY_BEFORE_SECONDS);
      const to = Math.min(end, g.timeInClip + REPLAY_AFTER_SECONDS);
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
      });
    });
  }
  return out;
}
