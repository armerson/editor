// Auto-follow: simple, on-device tracking of a player (no AI, no server).
//
// - Follows the player's body (shirt, shorts, head) above the ring, in colour,
//   because the kit is the strongest clue on a football pitch.
// - Reads a small window around the player at full resolution, so small
//   players in wide Veo shots keep their detail, every frame.
// - Predicts where the player is heading, so a team-mate in the same kit
//   running the other way doesn't steal the ring.
// - Holds through brief overlaps and says "lost" rather than guessing.
// The matching core is pure and tested (__tests__/tracker.test.ts).

/** An RGB image (3 values per pixel). */
import { fitOnVideo } from "./playerFit"

export type Img = { w: number; h: number; data: Float32Array }

export function toRGB(rgba: Uint8ClampedArray, w: number, h: number): Img {
  const data = new Float32Array(w * h * 3)
  for (let i = 0, j = 0; j < rgba.length; i += 3, j += 4) { data[i] = rgba[j]; data[i + 1] = rgba[j + 1]; data[i + 2] = rgba[j + 2] }
  return { w, h, data }
}

/** A (2hw+1)×(2hh+1) patch centred on (cx, cy), or null if it's off the image. */
export function patchRect(img: Img, cx: number, cy: number, hw: number, hh: number): Img | null {
  const x0 = Math.round(cx) - hw, y0 = Math.round(cy) - hh, w = hw * 2 + 1, h = hh * 2 + 1
  if (x0 < 0 || y0 < 0 || x0 + w > img.w || y0 + h > img.h) return null
  const data = new Float32Array(w * h * 3)
  for (let y = 0; y < h; y++) data.set(img.data.subarray(((y0 + y) * img.w + x0) * 3, ((y0 + y) * img.w + x0 + w) * 3), y * w * 3)
  return { w, h, data }
}

const lumaMean = (img: Img, x0 = 0, y0 = 0, w = img.w, h = img.h, step = 1) => {
  let s = 0, n = 0
  for (let y = y0; y < y0 + h; y += step) for (let x = x0; x < x0 + w; x += step) { const i = (y * img.w + x) * 3; s += img.data[i] + img.data[i + 1] + img.data[i + 2]; n += 3 }
  return s / n
}

/**
 * How different the template is from the image at (cx, cy): mean absolute
 * colour difference after evening out overall brightness (shade, cloud).
 */
export function colourScore(img: Img, tpl: Img, tplMean: number, cx: number, cy: number, step = 1): number {
  const x0 = Math.round(cx) - (tpl.w - 1) / 2, y0 = Math.round(cy) - (tpl.h - 1) / 2
  if (x0 < 0 || y0 < 0 || x0 + tpl.w > img.w || y0 + tpl.h > img.h) return Infinity
  const shift = lumaMean(img, x0, y0, tpl.w, tpl.h, step) - tplMean
  let d = 0, n = 0
  for (let y = 0; y < tpl.h; y += step) for (let x = 0; x < tpl.w; x += step) {
    const i = ((y0 + y) * img.w + x0 + x) * 3, j = (y * tpl.w + x) * 3
    d += Math.abs(img.data[i] - shift - tpl.data[j]) + Math.abs(img.data[i + 1] - shift - tpl.data[j + 1]) + Math.abs(img.data[i + 2] - shift - tpl.data[j + 2])
    n += 3
  }
  return d / n
}

/**
 * Best place for the template near the prediction (px, py), within `radius`.
 * Far-away matches cost a little extra (`pull` per radius), so of two
 * look-alikes the one where the player was heading wins.
 */
export type Match = {
  x: number; y: number; score: number; raw: number
  rival?: { x: number; y: number; raw: number }
  /** Typical score of the surroundings (mostly grass): a real match stands out well below it. */
  field: number
}

export function findPlayer(img: Img, tpl: Img, px: number, py: number, radius: number, pull = 6): Match {
  const tm = lumaMean(tpl)
  const step = tpl.w * tpl.h > 300 ? 2 : 1
  let best: Match = { x: Math.round(px), y: Math.round(py), score: Infinity, raw: Infinity, field: Infinity }
  const r = Math.max(1, Math.round(radius))
  const coarse: { x: number; y: number; raw: number }[] = []
  for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
    const raw = colourScore(img, tpl, tm, px + dx, py + dy, step)
    coarse.push({ x: Math.round(px) + dx, y: Math.round(py) + dy, raw })
    const score = raw + pull * (Math.hypot(dx, dy) / r)
    if (score < best.score) best = { x: Math.round(px) + dx, y: Math.round(py) + dy, score, raw, field: Infinity }
  }
  // The best match that is clearly somewhere else (e.g. a team-mate in the same kit).
  const apart = Math.max(tpl.w, tpl.h * 0.6)
  let rival: { x: number; y: number; raw: number } | undefined
  for (const c of coarse) if (Math.hypot(c.x - best.x, c.y - best.y) > apart && (!rival || c.raw < rival.raw)) rival = c
  const c = best
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const raw = colourScore(img, tpl, tm, c.x + dx, c.y + dy)
    const score = raw + pull * (Math.hypot(c.x + dx - px, c.y + dy - py) / r)
    if (score < best.score) best = { x: c.x + dx, y: c.y + dy, score, raw, field: Infinity }
  }
  const raws = coarse.map((c) => c.raw).filter(Number.isFinite).sort((a, b) => a - b)
  const field = raws.length ? raws[Math.floor(raws.length / 2)] : Infinity
  return rival ? { ...best, rival, field } : { ...best, field }
}

/**
 * How far the picture moved between two views of the same spot (the camera
 * panning): finds the middle of `prev` in `next`. Small moves are preferred
 * when the ground looks the same (e.g. along a mowing stripe).
 */
export function cameraShift(prev: Img, next: Img, margin: number): { dx: number; dy: number; raw: number } {
  const tpl = patchRect(prev, (prev.w - 1) / 2, (prev.h - 1) / 2, Math.floor((prev.w - 1) / 2) - margin, Math.floor((prev.h - 1) / 2) - margin)
  if (!tpl) return { dx: 0, dy: 0, raw: Infinity }
  const m = findPlayer(next, tpl, (next.w - 1) / 2, (next.h - 1) / 2, margin, 1.5)
  return { dx: m.x - Math.round((next.w - 1) / 2), dy: m.y - Math.round((next.h - 1) / 2), raw: m.raw }
}

/** True when another place looks about as much like the player (two in the same kit, say). */
export const isAmbiguous = (m: Match) => !!m.rival && standsOut(m.rival.raw, m.field) && m.rival.raw < m.raw * 1.3 + 3

/** The match stands out clearly from the surroundings (a player, not grass), even if blurry. */
export const standsOut = (raw: number, field: number) => raw < field * 0.72

/** Blends the template towards how the player looks now, without forgetting the original. */
export function adapt(tpl: Img, fresh: Img, original: Img): Img {
  const data = new Float32Array(tpl.data.length)
  for (let i = 0; i < data.length; i++) data[i] = tpl.data[i] * 0.88 + fresh.data[i] * 0.08 + original.data[i] * 0.04
  return { ...tpl, data }
}

/** A sprint, in body heights per second (~8 m/s for a 1.8 m player is ~4.5). */
export const SPRINT_BODIES_PER_S = 4.5

/** A match is doubtful when it's this much worse than the recent good ones. */
export const DOUBT_RATIO = 2.2
export const DOUBT_MIN = 16
/** Doubtful for longer than this (seconds) = the player is lost. */
export const LOST_AFTER = 0.6
/** Look-alikes close together for longer than this = can't be sure who's who. */
export const CONFUSED_AFTER = 3

/** Where the video picture sits inside the 16:9 frame (object-fit: contain), as fractions. */
export function contentBox(videoW: number, videoH: number) {
  const frame = 16 / 9, a = videoW / videoH
  return a >= frame ? { x: 0, y: (1 - frame / a) / 2, w: 1, h: frame / a } : { x: (1 - a / frame) / 2, y: 0, w: a / frame, h: 1 }
}

export type TrackResult = { points: { t: number; x: number; y: number }[]; lostAt?: number }

/** Reads a window of the video around `centre` (video px) at scale `k`; returns it and its top-left (video px). */
export type Grab = (centre: { x: number; y: number }, padWork: number, size: { bodyW: number; bodyH: number; k: number }) => { img: Img; sx: number; sy: number }

/**
 * The following logic, frame by frame, shared by the browser and the tests.
 * Positions are in video pixels; `feet` is the ring centre.
 */
export class Follower {
  readonly bodyW: number; readonly bodyH: number; readonly k: number
  private hw: number; private hh: number; private radius0: number
  private body: { x: number; y: number }
  /** The player's own running speed on the ground (video px/s), with the camera's movement taken out. */
  private vel = { x: 0, y: 0 }
  /** The last view of the ground near the player, to measure camera movement. */
  private ground: { img: Img; centre: { x: number; y: number } } | null = null
  private tpl: Img | null = null; private original: Img | null = null
  private good = 8
  /** How well the player matched in the first, clear frames: the standard for "clear". */
  private baseline = Infinity
  private frames = 0
  private lastT: number
  private doubtSince: number | null = null
  private confusedSince: number | null = null
  lostAt?: number

  constructor(feet: { x: number; y: number }, ringRadiusPx: number, t0: number) {
    // The player's body sits above the ring: about two ring-radii tall.
    const r = Math.max(6, ringRadiusPx)
    this.bodyH = Math.max(14, r * 2); this.bodyW = Math.max(8, r * 0.9)
    // Work at a scale where the body is ~32 px tall (detail for small players, speed for big ones).
    this.k = Math.min(1, 32 / this.bodyH)
    this.hw = Math.max(3, Math.round((this.bodyW * this.k) / 2)); this.hh = Math.max(6, Math.round((this.bodyH * this.k) / 2))
    this.radius0 = Math.max(6, this.bodyH * this.k * 0.55)
    this.body = { x: feet.x, y: feet.y - this.bodyH / 2 }
    this.lastT = t0
  }

  private size() { return { bodyW: this.bodyW, bodyH: this.bodyH, k: this.k } }
  /** While coasting, the guessed running speed fades (half every ~0.7 s): players slow, turn, stop. */
  private slow(dt: number) { const f = Math.exp(-dt / 1); this.vel = { x: this.vel.x * f, y: this.vel.y * f } }
  /** The ground area used to measure camera movement: a wide strip around the player's feet. */
  private groundSize() { return { bodyW: this.bodyW * 3, bodyH: this.bodyH * 0.9, k: this.k } }
  private groundCentre() { return { x: this.body.x, y: this.body.y + this.bodyH * 0.6 } }

  /** Takes the player's look from the first frame; false if they're off the picture. */
  start(grab: Grab): boolean {
    const { img, sx, sy } = grab(this.body, this.radius0, this.size())
    this.original = patchRect(img, (this.body.x - sx) * this.k, (this.body.y - sy) * this.k, this.hw, this.hh)
    this.tpl = this.original
    const c = this.groundCentre()
    this.ground = { img: grab(c, this.groundPad(), this.groundSize()).img, centre: c }
    return !!this.original
  }

  /** Camera movement allowed between frames (work px): fast swings included. */
  private groundPad() { return Math.max(10, Math.round(this.bodyH * this.k * 0.8)) }

  /** How far the camera moved the picture since the last frame (video px). */
  private cameraMove(grab: Grab): { x: number; y: number } {
    if (!this.ground) return { x: 0, y: 0 }
    const now = grab(this.ground.centre, this.groundPad(), this.groundSize()).img
    const sh = cameraShift(this.ground.img, now, this.groundPad())
    return sh.raw < 40 ? { x: sh.dx / this.k, y: sh.dy / this.k } : { x: 0, y: 0 }
  }

  /** The ring centre now, or null while unsure (overlap, look-alike nearby). */
  get feet() { return this.doubtSince == null && this.confusedSince == null ? { x: this.body.x, y: this.body.y + this.bodyH / 2 } : null }

  /** Follows into the frame at time t. False once the player is lost. */
  next(t: number, grab: Grab): boolean {
    const k = this.k
    const dt = Math.max(1 / 60, t - this.lastT)
    this.lastT = t
    // Where the player should be: where they were, moved by the camera, plus their own running.
    const cam = this.cameraMove(grab)
    const predicted = { x: this.body.x + cam.x + this.vel.x * dt, y: this.body.y + cam.y + this.vel.y * dt }
    // While unsure, look wider the longer the player has been hidden (like a
    // Kalman filter's growing uncertainty), up to about two body heights.
    const hidden = this.doubtSince != null || this.confusedSince != null ? t - (this.doubtSince ?? this.confusedSince!) : 0
    const radius = this.radius0 * (this.doubtSince != null ? 1.6 : 1) * (1 + Math.min(1.5, hidden * 1.5)) + Math.hypot(this.vel.x, this.vel.y) * dt * k * 0.5
    const { img, sx, sy } = grab(predicted, radius, this.size())
    const m = findPlayer(img, this.tpl!, (predicted.x - sx) * k, (predicted.y - sy) * k, radius, Math.max(6, this.good * 1.5))
    // Doubtful only when the match is poor *and* doesn't stand out from the grass
    // (fast pans blur small players, but they still stand out).
    // Motion gate (as SORT/ByteTrack): a match further from where the player
    // could have got to than a sprint allows is someone else (a team-mate
    // crossing): don't take it, and don't learn a running speed from it.
    const maxSpeed = this.bodyH * SPRINT_BODIES_PER_S
    const gate = this.bodyH * 0.35 + maxSpeed * (dt + hidden)
    const off = Math.hypot(sx + m.x / k - predicted.x, sy + m.y / k - predicted.y)
    const doubtful = (m.raw > Math.max(DOUBT_MIN, this.good * DOUBT_RATIO) && !standsOut(m.raw, m.field)) || off > gate
    // Two look-alikes close together: looks can't tell them apart, so keep to
    // the player's running line until they separate, then take the one on it.
    // A look-alike close by: become unsure as soon as it's near, and stay unsure
    // (keeping to the running line) until the best match is on the line and the
    // look-alike has clearly moved away.
    const px = (predicted.x - sx) * k, py = (predicted.y - sy) * k
    const reach = Math.max(this.hw, this.hh) * 1.2
    const bestOnLine = Math.hypot(m.x - px, m.y - py) < reach
    const rivalAway = !m.rival || !isAmbiguous(m) || Math.hypot(m.rival.x - px, m.rival.y - py) > reach * 2.5
    const confused = this.confusedSince != null ? doubtful || !(bestOnLine && rivalAway) : !doubtful && isAmbiguous(m)
    if (confused) {
      this.confusedSince ??= t
      if (t - this.confusedSince > CONFUSED_AFTER) { this.lostAt = this.confusedSince; return false }
      this.body = predicted // keep to the running line (camera movement included)
      this.slow(dt)
    } else if (doubtful) {
      this.doubtSince ??= t
      if (t - this.doubtSince > LOST_AFTER) { this.lostAt = this.doubtSince; return false }
      this.body = predicted // coast on the running line through a brief overlap or blur
      this.slow(dt)
    } else {
      this.doubtSince = null; this.confusedSince = null
      const found = { x: sx + m.x / k, y: sy + m.y / k }
      // Running speed on the ground: the move on screen minus the camera's move.
      const v = { x: this.vel.x * 0.6 + ((found.x - this.body.x - cam.x) / dt) * 0.4, y: this.vel.y * 0.6 + ((found.y - this.body.y - cam.y) / dt) * 0.4 }
      const sp = Math.hypot(v.x, v.y), cap = this.bodyH * SPRINT_BODIES_PER_S
      this.vel = sp > cap ? { x: (v.x / sp) * cap, y: (v.y / sp) * cap } : v
      this.body = found
      this.frames++
      if (this.frames <= 10) this.baseline = Math.min(this.baseline === Infinity ? m.raw : this.baseline, m.raw) * 0.5 + m.raw * 0.5
      // Only learn from clear matches, so blur or grass never becomes "the player".
      const clear = m.raw < Math.max(DOUBT_MIN * 0.6, this.baseline * 1.5) && standsOut(m.raw, m.field)
      if (clear) {
        this.good = this.good * 0.9 + m.raw * 0.1
        const fresh = patchRect(img, m.x, m.y, this.hw, this.hh)
        if (fresh) this.tpl = adapt(this.tpl!, fresh, this.original!)
      }
    }
    // Next time, measure the camera around the player's new position.
    const c = this.groundCentre()
    this.ground = { img: grab(c, this.groundPad(), this.groundSize()).img, centre: c }
    return true
  }
}

/**
 * Follows the player whose ring is at `start` (0–1 on the 16:9 frame, the
 * ring's centre at their feet; `ringRadius` as a fraction of the frame width)
 * from `from` to `to` seconds. Returns the ring centre every `every` seconds.
 */
export async function trackOnDevice(src: string, opts: {
  from: number; to: number; start: { x: number; y: number }; ringRadius: number; fps?: number
  every?: number; signal?: AbortSignal; onProgress?: (f: number) => void
}): Promise<TrackResult> {
  const every = opts.every ?? 0.2
  const video = document.createElement("video")
  video.muted = true; video.playsInline = true; video.preload = "auto"; video.src = src
  await new Promise<void>((res, rej) => { video.onloadeddata = () => res(); video.onerror = () => rej(new Error("Couldn't read the video")) })
  const VW = video.videoWidth || 1280, VH = video.videoHeight || 720
  const box = contentBox(VW, VH)
  const toV = (p: { x: number; y: number }) => ({ x: ((p.x - box.x) / box.w) * VW, y: ((p.y - box.y) / box.h) * VH })
  const toF = (v: { x: number; y: number }) => ({ x: box.x + (v.x / VW) * box.w, y: box.y + (v.y / VH) * box.h })

  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  const grab: Grab = (centre, pad, { bodyW, bodyH, k }) => {
    const sw = (bodyW + (2 * pad) / k) * 1.2, sh = (bodyH + (2 * pad) / k) * 1.2
    const sx = Math.round(centre.x - sw / 2), sy = Math.round(centre.y - sh / 2)
    const cw = Math.max(1, Math.round(sw * k)), ch = Math.max(1, Math.round(sh * k))
    canvas.width = cw; canvas.height = ch
    ctx.imageSmoothingEnabled = false // same pixels as the tested matching (no blurring when shrinking)
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cw, ch)
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch)
    return { img: toRGB(ctx.getImageData(0, 0, cw, ch).data, cw, ch), sx, sy }
  }
  const seekTo = (t: number) => new Promise<void>((res) => { video.onseeked = () => res(); video.currentTime = t })

  await seekTo(opts.from)
  // Start from the player's measured size, not the ring's: keep the ring's
  // offset from the player's feet as the coach drew it.
  const drawn = toV(opts.start), ringPx = (opts.ringRadius / box.w) * VW
  const fit = fitOnVideo(video, drawn, ringPx)
  const shift = fit ? { x: drawn.x - fit.feet.x, y: drawn.y - fit.feet.y } : { x: 0, y: 0 }
  const follower = new Follower(fit?.feet ?? drawn, fit?.radius ?? ringPx, opts.from)
  const out: TrackResult = { points: [] }
  if (!follower.start(grab)) { video.removeAttribute("src"); video.load(); return out }
  let nextOut = opts.from + every
  const step = (t: number) => {
    if (!follower.next(t, grab)) { out.lostAt = follower.lostAt; return false }
    const f = follower.feet
    if (t >= nextOut - 0.01 && f) { out.points.push({ t, ...toF({ x: f.x + shift.x, y: f.y + shift.y }) }); nextOut = t + every }
    opts.onProgress?.((t - opts.from) / Math.max(0.1, opts.to - opts.from))
    return true
  }

  try {
    // Every frame, one at a time (seeking to the middle of each): playing the
    // video instead lets a busy phone skip frames, and a skipped frame during
    // a crossing is when the ring jumps to the other player.
    const fps = opts.fps && opts.fps > 5 ? opts.fps : 25
    for (let n = Math.floor(opts.from * fps) + 1; (n + 0.5) / fps <= opts.to + 1e-6; n++) {
      if (opts.signal?.aborted) break
      const t = (n + 0.5) / fps
      await seekTo(t)
      if (!step(t)) break
    }
  } finally {
    video.pause(); video.removeAttribute("src"); video.load()
  }
  return out
}
