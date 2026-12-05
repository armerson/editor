// Zoom/pan and frame-rate helpers (pure; tested in __tests__/view.test.ts).
//
// Zoom is a scale (1 = whole frame) around an origin point (0–1 across and
// down). Scaling around an origin never shows anything outside the frame, so
// the same CSS (transform-origin + scale) is used in the editor and in the
// exported video, and drawings (inside the zoomed layer) stay on target.

export type Zoom = { scale: number; x: number; y: number }

export const NO_ZOOM: Zoom = { scale: 1, x: 0.5, y: 0.5 }
export const MAX_ZOOM = 4

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function clampZoom(z: Zoom): Zoom {
  return { scale: clamp(z.scale, 1, MAX_ZOOM), x: clamp(z.x, 0, 1), y: clamp(z.y, 0, 1) }
}

export const isZoomed = (z: Zoom | undefined | null) => !!z && z.scale > 1.001

/** CSS for the zoomed layer. */
export function zoomStyle(z: Zoom | undefined | null): { transformOrigin: string; transform: string } | undefined {
  if (!isZoomed(z)) return undefined
  return { transformOrigin: `${z!.x * 100}% ${z!.y * 100}%`, transform: `scale(${z!.scale})` }
}

/** Where a point on screen (0–1) shows in the full frame. */
export function screenToFrame(z: Zoom, p: { x: number; y: number }) {
  return { x: z.x + (p.x - z.x) / z.scale, y: z.y + (p.y - z.y) / z.scale }
}

/** Zoom in or out by `factor`, keeping the point under the finger/cursor (0–1 on screen) where it is. */
export function zoomAt(z: Zoom, factor: number, at: { x: number; y: number }): Zoom {
  const scale = clamp(z.scale * factor, 1, MAX_ZOOM)
  if (scale <= 1.001) return { ...NO_ZOOM }
  const c = screenToFrame(z, at)
  // Solve for the origin that puts frame point c at screen point `at` at the new scale.
  const x = scale === 1 ? 0.5 : (at.x - c.x * scale) / (1 - scale)
  const y = scale === 1 ? 0.5 : (at.y - c.y * scale) / (1 - scale)
  return clampZoom({ scale, x, y })
}

/** Drag the zoomed picture by a fraction of the screen (content follows the finger). */
export function panZoom(z: Zoom, dx: number, dy: number): Zoom {
  if (!isZoomed(z)) return z
  const k = z.scale - 1
  // Screen = origin + (frame − origin) × scale, so moving the screen point by d moves the origin by −d / (scale − 1).
  return clampZoom({ scale: z.scale, x: z.x - dx / k, y: z.y - dy / k })
}

const COMMON_FPS = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60]

/** Frame rate from the gaps between decoded frames (seconds), snapped to a standard rate. */
export function detectFps(gaps: number[]): number | null {
  const ok = gaps.filter((g) => g > 0.008 && g < 0.1).sort((a, b) => a - b)
  if (ok.length < 8) return null
  const median = ok[Math.floor(ok.length / 2)]
  const fps = 1 / median
  return COMMON_FPS.reduce((best, f) => (Math.abs(f - fps) < Math.abs(best - fps) ? f : best), COMMON_FPS[0])
}

/** Snaps a time to the start of the frame it falls in. */
export const snapToFrame = (t: number, fps: number) => Math.floor(t * fps + 1e-6) / fps
