// Auto-follow: simple, on-device tracking of a player between frames by
// template matching (no AI, no server). The core is pure and tested; the
// runner seeks a hidden copy of the video and reads small frames from it.

export type Gray = { w: number; h: number; data: Float32Array }

/** Luminance from RGBA pixels. */
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Gray {
  const data = new Float32Array(w * h)
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]
  return { w, h, data }
}

/** A square patch (2·half+1) around (cx, cy), or null if it falls off the frame. */
export function patch(img: Gray, cx: number, cy: number, half: number): Gray | null {
  const x0 = Math.round(cx) - half, y0 = Math.round(cy) - half, n = half * 2 + 1
  if (x0 < 0 || y0 < 0 || x0 + n > img.w || y0 + n > img.h) return null
  const data = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[y * n + x] = img.data[(y0 + y) * img.w + x0 + x]
  return { w: n, h: n, data }
}

const mean = (a: Float32Array) => { let s = 0; for (const v of a) s += v; return s / a.length }

/**
 * Mean absolute difference between the template and the frame at (cx, cy),
 * after removing each one's average brightness (copes with light changes).
 */
export function score(img: Gray, tpl: Gray, tplMean: number, cx: number, cy: number, step = 1): number {
  const half = (tpl.w - 1) / 2
  const x0 = cx - half, y0 = cy - half
  if (x0 < 0 || y0 < 0 || x0 + tpl.w > img.w || y0 + tpl.h > img.h) return Infinity
  let s = 0, n = 0
  for (let y = 0; y < tpl.h; y += step) for (let x = 0; x < tpl.w; x += step) { s += img.data[(y0 + y) * img.w + x0 + x]; n++ }
  const m = s / n
  let d = 0
  for (let y = 0; y < tpl.h; y += step) for (let x = 0; x < tpl.w; x += step) d += Math.abs(img.data[(y0 + y) * img.w + x0 + x] - m - (tpl.data[y * tpl.w + x] - tplMean))
  return d / n
}

/** Best match for the template within `radius` pixels of (cx, cy): coarse search, then refine. */
export function bestMatch(img: Gray, tpl: Gray, cx: number, cy: number, radius: number): { x: number; y: number; score: number } {
  const tm = mean(tpl.data)
  let best = { x: Math.round(cx), y: Math.round(cy), score: Infinity }
  for (let dy = -radius; dy <= radius; dy += 2) for (let dx = -radius; dx <= radius; dx += 2) {
    const s = score(img, tpl, tm, Math.round(cx) + dx, Math.round(cy) + dy, 2)
    if (s < best.score) best = { x: Math.round(cx) + dx, y: Math.round(cy) + dy, score: s }
  }
  const coarse = best
  best = { ...coarse, score: Infinity }
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const s = score(img, tpl, tm, coarse.x + dx, coarse.y + dy)
    if (s < best.score) best = { x: coarse.x + dx, y: coarse.y + dy, score: s }
  }
  return best
}

/** Slowly adapts the template to the player's changing look (turning, running). */
export function blend(tpl: Gray, next: Gray, keep = 0.8): Gray {
  const data = new Float32Array(tpl.data.length)
  for (let i = 0; i < data.length; i++) data[i] = tpl.data[i] * keep + next.data[i] * (1 - keep)
  return { ...tpl, data }
}

/** Above this mean difference (0–255 scale) the match is too poor: the player is lost. */
export const LOST_SCORE = 28

// ── Runner (browser) ─────────────────────────────────────────────────────────

/** Where the video picture sits inside the 16:9 frame (object-fit: contain), as fractions. */
export function contentBox(videoW: number, videoH: number) {
  const frame = 16 / 9, a = videoW / videoH
  return a >= frame ? { x: 0, y: (1 - frame / a) / 2, w: 1, h: frame / a } : { x: (1 - a / frame) / 2, y: 0, w: a / frame, h: 1 }
}

export type TrackResult = { points: { t: number; x: number; y: number }[]; lostAt?: number }

/**
 * Follows the thing at `start` (0–1 on the 16:9 frame) from `from` to `to`
 * seconds, returning a position every `step` seconds. Stops early if lost.
 */
export async function trackOnDevice(src: string, opts: { from: number; to: number; start: { x: number; y: number }; size: number; step?: number; signal?: AbortSignal; onProgress?: (f: number) => void }): Promise<TrackResult> {
  const step = opts.step ?? 0.2
  const video = document.createElement("video")
  video.muted = true; video.playsInline = true; video.preload = "auto"; video.src = src
  await new Promise<void>((res, rej) => { video.onloadeddata = () => res(); video.onerror = () => rej(new Error("Couldn't read the video")) })
  const W = 480
  const box = contentBox(video.videoWidth || 16, video.videoHeight || 9)
  const H = Math.round(W * (9 / 16))
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  const frameAt = async (t: number): Promise<Gray> => {
    await new Promise<void>((res) => { video.onseeked = () => res(); video.currentTime = t })
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H)
    ctx.drawImage(video, box.x * W, box.y * H, box.w * W, box.h * H)
    return toGray(ctx.getImageData(0, 0, W, H).data, W, H)
  }
  const grab = (): Gray => {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H)
    ctx.drawImage(video, box.x * W, box.y * H, box.w * W, box.h * H)
    return toGray(ctx.getImageData(0, 0, W, H).data, W, H)
  }
  // Patch about the size of the ring (a player), within sensible limits.
  const half = Math.max(6, Math.min(24, Math.round(opts.size * W * 0.7)))
  let x = opts.start.x * W, y = opts.start.y * H
  let tpl = patch(await frameAt(opts.from), x, y, half)
  const out: TrackResult = { points: [] }
  const radius = Math.max(12, Math.round(half * 1.5))
  /** Matches one frame; false when the player is lost. */
  const follow = (img: Gray, t: number) => {
    const m = bestMatch(img, tpl!, x, y, radius)
    if (m.score > LOST_SCORE) { out.lostAt = t; return false }
    x = m.x; y = m.y
    out.points.push({ t, x: x / W, y: y / H })
    const fresh = patch(img, x, y, half)
    if (fresh) tpl = blend(tpl!, fresh)
    opts.onProgress?.((t - opts.from) / Math.max(step, opts.to - opts.from))
    return true
  }
  try {
    if (!tpl) return out
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number }
    if (v.requestVideoFrameCallback) {
      // Fast path: play the hidden copy at double speed and read frames as
      // they're shown (seeking to every moment makes the browser re-decode).
      await new Promise<void>((resolve) => {
        let next = opts.from + step
        const done = () => { video.pause(); resolve() }
        const onFrame = (_: number, meta: { mediaTime: number }) => {
          if (opts.signal?.aborted) return done()
          if (meta.mediaTime >= next - 0.02) {
            if (!follow(grab(), meta.mediaTime)) return done()
            next = meta.mediaTime + step
          }
          if (meta.mediaTime >= opts.to - 0.02 || video.ended) return done()
          v.requestVideoFrameCallback!(onFrame)
        }
        v.requestVideoFrameCallback!(onFrame)
        video.onended = done
        video.playbackRate = 2
        void video.play().catch(() => done())
      })
    } else {
      for (let t = opts.from + step; t <= opts.to + 1e-6; t += step) {
        if (opts.signal?.aborted) break
        if (!follow(await frameAt(t), t)) break
      }
    }
  } finally {
    video.pause(); video.removeAttribute("src"); video.load()
  }
  return out
}
