// Measures the player under a ring on the first frame, so the trackers start
// from the player's real size rather than however big the coach drew the ring
// (both trackers were sensitive to that: a ring twice the player's size made
// them follow a passing team-mate). Grass is the common colour around the
// ring; the player is the connected patch of other colours nearest its centre.
import type { Box, Frame } from "./vitTrack"

/**
 * The player's box (video px) near `feet`, a ring of radius `r` (px), or null
 * if nothing player-like is there. `f` is a region of the frame whose top-left
 * sits at `origin` in the video.
 */
export function fitPlayerBox(f: Frame, origin: { x: number; y: number }, feet: { x: number; y: number }, r: number): Box | null {
  // Look from a little below the ring centre up to a tall player's head.
  const x0 = Math.max(0, Math.floor(feet.x - origin.x - 1.6 * r)), x1 = Math.min(f.w - 1, Math.ceil(feet.x - origin.x + 1.6 * r))
  const y0 = Math.max(0, Math.floor(feet.y - origin.y - 4 * r)), y1 = Math.min(f.h - 1, Math.ceil(feet.y - origin.y + 0.8 * r))
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  if (w < 4 || h < 6) return null
  // The grass colour: the middle value of each channel, and how much it varies.
  const ch = [0, 1, 2].map((c) => {
    const v: number[] = []
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) v.push(f.rgba[(y * f.w + x) * 4 + c])
    v.sort((a, b) => a - b)
    const med = v[v.length >> 1]
    const dev = v.map((q) => Math.abs(q - med)).sort((a, b) => a - b)[v.length >> 1]
    return { med, dev }
  })
  const limit = Math.max(28, 3.5 * Math.hypot(ch[0].dev, ch[1].dev, ch[2].dev))
  const fg = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = ((y + y0) * f.w + (x + x0)) * 4
    if (Math.hypot(f.rgba[p] - ch[0].med, f.rgba[p + 1] - ch[1].med, f.rgba[p + 2] - ch[2].med) > limit) fg[y * w + x] = 1
  }
  // Start from the non-grass pixel nearest the ring centre (just above the feet).
  const sx = feet.x - origin.x - x0, sy = feet.y - origin.y - y0 - 2
  let seed = -1, bestD = (r * 1.2) ** 2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!fg[y * w + x]) continue
    const d = (x - sx) ** 2 + (y - sy) ** 2
    if (d < bestD) { bestD = d; seed = y * w + x }
  }
  if (seed < 0) return null
  // Grow the patch (8 neighbours, bridging 1 px gaps such as between shorts and socks).
  const seen = new Uint8Array(w * h), stack = [seed]
  seen[seed] = 1
  let bx0 = w, by0 = h, bx1 = -1, by1 = -1, n = 0
  while (stack.length) {
    const i = stack.pop()!, x = i % w, y = (i / w) | 0
    n++
    bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y)
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const j = ny * w + nx
      if (!seen[j] && fg[j]) { seen[j] = 1; stack.push(j) }
    }
  }
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1
  // Player-shaped: taller than wide, not a speck, not a pitch line or a crowd.
  if (n < 12 || bh < 8 || bh < bw * 1.2 || bh > 4.5 * r + 4 || bw > 3 * r) return null
  return { x: bx0 + x0 + origin.x, y: by0 + y0 + origin.y, w: bw, h: bh }
}

/** The ring radius the classic tracker expects for a body this tall (it assumes body height = 2 × radius). */
export const radiusForBody = (b: Box) => b.h / 2

/**
 * Fits the player under a ring on the video's current frame (browser). Returns
 * where to start following (feet, and the radius the classic tracker expects)
 * and the box; or null to fall back to the ring as drawn.
 */
export function fitOnVideo(video: HTMLVideoElement, feet: { x: number; y: number }, r: number): { box: Box; feet: { x: number; y: number }; radius: number } | null {
  const VW = video.videoWidth, VH = video.videoHeight
  const x = Math.max(0, Math.floor(feet.x - 2 * r)), y = Math.max(0, Math.floor(feet.y - 4.5 * r))
  const w = Math.min(VW, Math.ceil(feet.x + 2 * r)) - x, h = Math.min(VH, Math.ceil(feet.y + 1.2 * r)) - y
  if (w < 4 || h < 6) return null
  const c = document.createElement("canvas")
  c.width = w; c.height = h
  const ctx = c.getContext("2d", { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, x, y, w, h, 0, 0, w, h)
  const box = fitPlayerBox({ w, h, rgba: ctx.getImageData(0, 0, w, h).data }, { x, y }, feet, r)
  return box ? { box, feet: { x: box.x + box.w / 2, y: box.y + box.h }, radius: radiusForBody(box) } : null
}
