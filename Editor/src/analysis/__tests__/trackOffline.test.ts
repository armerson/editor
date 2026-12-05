// Runs the real following logic (Follower) over synthetic Veo-like clips,
// frame by frame, and checks it against where the target really was.
// Skipped unless the clips exist (made by the dev bench script).
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { Follower, toRGB, type Grab, type Img } from "../tracker"

function run(clip: string, ringRadiusPx: number) {
  const W = 1280, H = 720
  const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", "0.5", "-t", "9.4", "-i", `public/bench/${clip}.mp4`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 30 })
  const truth = JSON.parse(readFileSync(`public/bench/${clip}-truth.json`, "utf8")) as { x: number; y: number }[]
  const frames = Math.floor(raw.length / (W * H * 4))
  let full: Img | null = null
  const load = (f: number) => { full = toRGB(new Uint8ClampedArray(raw.buffer, raw.byteOffset + f * W * H * 4, W * H * 4), W, H) }
  // Same window the browser reads, scaled by nearest pixel.
  const grab: Grab = (c, pad, { bodyW, bodyH, k }) => {
    const sw = (bodyW + (2 * pad) / k) * 1.2, sh = (bodyH + (2 * pad) / k) * 1.2
    const sx = Math.round(c.x - sw / 2), sy = Math.round(c.y - sh / 2)
    const cw = Math.max(1, Math.round(sw * k)), ch = Math.max(1, Math.round(sh * k))
    const data = new Float32Array(cw * ch * 3)
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const vx = Math.floor(sx + x / k), vy = Math.floor(sy + y / k)
      if (vx < 0 || vy < 0 || vx >= W || vy >= H) continue
      const i = (y * cw + x) * 3, j = (vy * W + vx) * 3
      data[i] = full!.data[j]; data[i + 1] = full!.data[j + 1]; data[i + 2] = full!.data[j + 2]
    }
    return { img: { w: cw, h: ch, data }, sx, sy }
  }
  const t0 = truth[Math.round(0.5 * 25)]
  load(0)
  const fl = new Follower({ x: t0.x * W, y: t0.y * H }, ringRadiusPx, 0.5)
  fl.start(grab)
  let on = 0, off = 0, unsure = 0
  const trace: string[] = []
  for (let f = 1; f < frames; f++) {
    load(f)
    if (!fl.next(0.5 + f / 25, grab)) break
    const p = fl.feet
    const tr = truth[Math.round(0.5 * 25) + f]
    if (process.env.TRACE && f % 5 === 0) trace.push(`${(0.5 + f / 25).toFixed(1)}:${p ? Math.hypot(p.x - tr.x * W, p.y - tr.y * H).toFixed(0) : "?"}`)
    if (!p) { unsure++; continue }
    if (Math.hypot(p.x - tr.x * W, p.y - tr.y * H) < 15) on++
    else off++
  }
  if (process.env.TRACE) console.log(clip, trace.join(" "))
  return { on, off, unsure, lostAt: fl.lostAt, frames }
}

describe.skipIf(!existsSync("public/bench/veo-like.mp4"))("following synthetic Veo-like clips", () => {
  it("stays on a clear player for the whole clip", () => {
    const r = run("veo-like", 23)
    console.log("veo-like:", r)
    expect(r.off).toBe(0)
    expect(r.on).toBeGreaterThan(r.frames * 0.9)
  }, 120000)
  it.skipIf(!existsSync("public/bench/veo-hard.mp4"))("never follows the wrong player on the hard clip (crossing team-mate, opponent in front, small players, camera swings)", () => {
    const r = run("veo-hard", 19)
    console.log("veo-hard:", r)
    // Unsure or "lost" is fine (the coach puts the ring back); following someone else is not.
    expect(r.off).toBeLessThanOrEqual(r.frames * 0.02)
  }, 120000)
})
