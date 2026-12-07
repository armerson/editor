// Zoom on a highlight clip (pure; tested in __tests__/clipZoom.test.ts).
//
// The same maths as the Analysis zoom (Editor/src/analysis/view.ts): a scale
// around an origin point, 0–1 across and down the picture as it is shown in
// the reel. Scaling around a point inside the frame never shows anything
// outside it, so no black edges. The editor preview and the render both use
// clipZoomBox, so the video matches what the coach saw.

import type { ClipZoom } from '../types/reel';

export const MAX_CLIP_ZOOM = 3;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const isClipZoomed = (z: ClipZoom | undefined | null): z is ClipZoom => !!z && z.scale > 1.001;

/** A zoom from a project file, or undefined when missing, invalid or not zoomed. */
export function cleanClipZoom(raw: unknown): ClipZoom | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const scale = n(r.scale);
  const x = n(r.x);
  const y = n(r.y);
  if (scale == null || x == null || y == null) return undefined;
  const zoom: ClipZoom = {
    scale: clamp(scale, 1, MAX_CLIP_ZOOM),
    x: clamp(x, 0, 1),
    y: clamp(y, 0, 1),
    ...(r.mode === 'push' ? { mode: 'push' as const } : {}),
  };
  return isClipZoomed(zoom) ? zoom : undefined;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** The scale at a point through the clip (0 = first frame, 1 = last). "push" eases in from the full picture. */
export function clipZoomScaleAt(z: ClipZoom, progress: number): number {
  if (z.mode !== 'push') return z.scale;
  return 1 + (z.scale - 1) * easeInOut(clamp(progress, 0, 1));
}

/**
 * Where to put the video at a point through the clip, as percentages of the
 * frame, or undefined when not zoomed. The video is made larger and shifted
 * (inside a box that hides the overflow) rather than CSS-scaled: plain size
 * and position draw the same in every browser and in the device renderer,
 * where Safari mishandled the scaled version. Same picture as scaling
 * around (x, y): the point (x, y) stays put.
 */
export function clipZoomBox(z: ClipZoom | undefined | null, progress = 1): { left: string; top: string; width: string; height: string } | undefined {
  if (!isClipZoomed(z)) return undefined;
  const s = clipZoomScaleAt(z, progress);
  const pct = (v: number) => `${Math.round(v * 1e4) / 100}%`;
  return { left: pct(-(s - 1) * z.x), top: pct(-(s - 1) * z.y), width: pct(s), height: pct(s) };
}

/** The part of the picture in shot (0–1 fractions), for the box drawn in the clip settings. */
export function clipZoomView(z: ClipZoom): { left: number; top: number; width: number; height: number } {
  const s = z.scale;
  return { left: z.x - z.x / s, top: z.y - z.y / s, width: 1 / s, height: 1 / s };
}
