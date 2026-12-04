import type { Drawing, Point } from "./model"

/** Drawings are laid out on a 1600×900 frame and scaled to fit. */
export const FRAME_W = 1600
export const FRAME_H = 900

/** The bend point of a curve: stored third point, or a gentle default bend. */
export function curveControl(d: Drawing): Point {
  if (d.points[2]) return d.points[2]
  const [a, b] = d.points
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
  return { x: mx - (b.y - a.y) * 0.3, y: my + (b.x - a.x) * 0.3 }
}
