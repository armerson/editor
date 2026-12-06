// A clip's own sound: its volume and the moments muted out (e.g. a swear word).
// Pure; shared by the editor preview and both renderers so they agree.
// Tested in __tests__/clipAudio.test.ts.

import type { MutedMoment } from '../types/reel';

export const MAX_MUTED_MOMENTS = 50;
/** Longest single muted moment, in seconds. */
export const MAX_MUTED_MOMENT_SECONDS = 10;

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Volume 0–1 from a project file; undefined means full volume. */
export function cleanClipVolume(raw: unknown): number | undefined {
  const v = num(raw);
  if (v == null) return undefined;
  const clamped = Math.min(1, Math.max(0, v));
  return clamped >= 0.999 ? undefined : clamped;
}

/** Muted moments from a project file: valid, sorted, capped; undefined when none. */
export function cleanMutedMoments(raw: unknown): MutedMoment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MutedMoment[] = [];
  for (const m of raw) {
    const r = (m ?? {}) as Record<string, unknown>;
    const start = num(r.start);
    const end = num(r.end);
    if (start == null || end == null) continue;
    const s = Math.max(0, start);
    const e = Math.min(end, s + MAX_MUTED_MOMENT_SECONDS);
    if (e - s >= 0.05) out.push({ start: s, end: e });
  }
  out.sort((a, b) => a.start - b.start);
  return out.length ? out.slice(0, MAX_MUTED_MOMENTS) : undefined;
}

/** Whether a time in the clip's video (seconds) is inside a muted moment. */
export function isMutedAt(moments: MutedMoment[] | undefined, sourceTime: number): boolean {
  return !!moments?.some((m) => sourceTime >= m.start && sourceTime < m.end);
}

/** The clip's volume at a time in its video (seconds): 0 in a muted moment. */
export function clipVolumeAt(volume: number | undefined, moments: MutedMoment[] | undefined, sourceTime: number): number {
  return isMutedAt(moments, sourceTime) ? 0 : volume ?? 1;
}

/** A new 1-second (or `length`) moment centred on `at`, kept within the clip's video. */
export function momentAround(at: number, length = 1, duration = Number.POSITIVE_INFINITY): MutedMoment {
  const start = Math.max(0, Math.min(at - length / 2, duration - length));
  return { start, end: Math.min(duration, start + length) };
}
