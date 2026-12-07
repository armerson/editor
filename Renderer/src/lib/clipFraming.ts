// Where a clip sits in the frame when the reel's shape crops it, e.g. a wide
// Veo clip in a 9:16 reel shows only a strip: x picks which strip (0 = left
// edge, 0.5 = middle, 1 = right edge), y the same for a tall clip in a wide
// reel. Pure; tested in __tests__/clipFraming.test.ts.
//
// The editor preview uses CSS object-position (a real <video>); the renderer
// can't (the device video maker ignores it), so it places a box of the clip's
// own shape. Both give the same picture: the crop slides by
// (clip size − frame size) × x.

import type { ClipFraming } from '../types/reel';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Framing from a project file; undefined when missing, invalid or centred. */
export function cleanFraming(raw: unknown): ClipFraming | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : 0.5);
  const f = { x: num(r.x), y: num(r.y) };
  return Math.abs(f.x - 0.5) < 0.005 && Math.abs(f.y - 0.5) < 0.005 ? undefined : f;
}

/** A clip's shape (width ÷ height) from a project file, if sensible. */
export function cleanSourceAspect(raw: unknown): number | undefined {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0.1 && raw < 10 ? raw : undefined;
}

/** CSS object-position for the preview's <video>. */
export function framingObjectPosition(f: ClipFraming | undefined): string | undefined {
  return f ? `${Math.round(f.x * 1000) / 10}% ${Math.round(f.y * 1000) / 10}%` : undefined;
}

/**
 * The box (percent of the frame) holding the whole clip at its own shape,
 * covering the frame, slid to the framing. Undefined when centred, or when the
 * clip's shape isn't known (then the renderer centres it, as before).
 */
export function framingBox(f: ClipFraming | undefined, sourceAspect: number | undefined, frameAspect: number):
  { left: string; top: string; width: string; height: string } | undefined {
  if (!f || !sourceAspect) return undefined;
  const pct = (v: number) => `${Math.round(v * 1e4) / 100}%`;
  if (sourceAspect >= frameAspect) {
    const w = sourceAspect / frameAspect;
    return { left: pct(-(w - 1) * f.x), top: '0%', width: pct(w), height: '100%' };
  }
  const h = frameAspect / sourceAspect;
  return { left: '0%', top: pct(-(h - 1) * f.y), width: '100%', height: pct(h) };
}

/** Whether the reel's shape crops this clip sideways ("x") or top-and-bottom ("y"). */
export function cropAxis(sourceAspect: number | undefined, frameAspect: number): 'x' | 'y' | null {
  if (!sourceAspect) return null;
  if (sourceAspect > frameAspect * 1.02) return 'x';
  if (sourceAspect < frameAspect / 1.02) return 'y';
  return null;
}
