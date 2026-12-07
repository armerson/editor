// "Try automatic" with VitTrack: follows the player through a hidden copy of
// the video, every frame, on this device. ONNX Runtime (WebAssembly, ~2.9 MB
// compressed) and the model (0.7 MB) are only downloaded the first time.
// WebGPU was measured and left out: for a model this small it saves at most
// ~15 ms a frame (seeking costs ~30 ms anyway), adds ~2 MB, and on a software
// GPU adapter it took 2.2 s per frame instead of 21 ms.
import { LOST_AFTER, contentBox, type TrackResult } from "./tracker"
import { fitOnVideo } from "./playerFit"
import { VitTracker, boxFromRing, feetOf, type GrabCrop, type VitRunner } from "./vitTrack"

const MODEL_URL = "/models/vittrack.onnx"

type Ort = typeof import("onnxruntime-web")
let runner: Promise<{ run: VitRunner; backend: "wasm" }> | null = null

/** Loads ONNX Runtime and the model once. */
export function loadVit() {
  runner ??= (async () => {
    const ort: Ort = await import("onnxruntime-web/wasm")
    ort.env.wasm.wasmPaths = "/ort/"
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
    const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"], graphOptimizationLevel: "all" })
    const run: VitRunner = async (template, search) => {
      const o = await session.run({ template: new ort.Tensor("float32", template, [1, 3, 128, 128]), search: new ort.Tensor("float32", search, [1, 3, 256, 256]) })
      return { conf: o.output1.data as Float32Array, sizes: o.output2.data as Float32Array, offsets: o.output3.data as Float32Array }
    }
    return { run, backend: "wasm" as const }
  })()
  runner.catch(() => { runner = null })
  return runner
}

/**
 * Follows the player whose ring is at `start` (0–1 on the 16:9 frame, centre
 * at their feet; `ringRadius` a fraction of the frame width) from `from` to
 * `to` seconds, looking at every frame. Same result shape as the classic
 * tracker, so the ring, keyframes and links work the same either way.
 */
export async function trackWithVit(src: string, opts: {
  from: number; to: number; start: { x: number; y: number }; ringRadius: number; fps?: number
  every?: number; signal?: AbortSignal; onProgress?: (f: number) => void
}): Promise<TrackResult & { backend: string; msPerFrame: number }> {
  const { run, backend } = await loadVit()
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
  // Only the square around the player is read from the frame: black where
  // it runs off the picture, pixels 1:1 (no browser resizing).
  const grab: GrabCrop = ({ x, y, size }) => {
    canvas.width = size; canvas.height = size
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, size, size)
    const sx = Math.max(0, x), sy = Math.max(0, y), ex = Math.min(VW, x + size), ey = Math.min(VH, y + size)
    if (ex > sx && ey > sy) ctx.drawImage(video, sx, sy, ex - sx, ey - sy, sx - x, sy - y, ex - sx, ey - sy)
    return { w: size, h: size, rgba: ctx.getImageData(0, 0, size, size).data }
  }
  const seekTo = (t: number) => new Promise<void>((res) => { video.onseeked = () => res(); video.currentTime = t })

  const fps = opts.fps && opts.fps > 5 ? opts.fps : 25
  const frameT = (n: number) => (n + 0.5) / fps // the middle of frame n, so seeks land on it exactly
  let n = Math.floor(opts.from * fps)
  const out: TrackResult & { backend: string; msPerFrame: number } = { points: [], backend, msPerFrame: 0 }
  let ms = 0, runs = 0
  try {
    await seekTo(frameT(n))
    // Start from the player's measured box (not the ring's size), keeping the
    // ring's offset from their feet as the coach drew it.
    const drawn = toV(opts.start), ringPx = (opts.ringRadius / box.w) * VW
    const fit = fitOnVideo(video, drawn, ringPx)
    const shift = fit ? { x: drawn.x - fit.feet.x, y: drawn.y - fit.feet.y } : { x: 0, y: 0 }
    const tracker = new VitTracker(run, grab, fit?.box ?? boxFromRing(drawn, ringPx), { w: VW, h: VH })
    let nextOut = opts.from + every, unsureSince: number | null = null
    const last = Math.floor(opts.to * fps)
    while (++n <= last) {
      if (opts.signal?.aborted) break
      const t = frameT(n)
      await seekTo(t)
      const t0 = performance.now()
      const sure = await tracker.update(grab)
      ms += performance.now() - t0; runs++
      if (!sure) {
        unsureSince ??= t
        // Not sure for too long: stop, so the coach puts the ring back on.
        if (t - unsureSince >= LOST_AFTER) { out.lostAt = unsureSince; break }
        continue
      }
      unsureSince = null
      if (t >= nextOut - 0.01) { const f = feetOf(tracker.box); out.points.push({ t, ...toF({ x: f.x + shift.x, y: f.y + shift.y }) }); nextOut = t + every }
      opts.onProgress?.((t - opts.from) / Math.max(0.1, opts.to - opts.from))
    }
  } finally {
    video.removeAttribute("src"); video.load()
  }
  out.msPerFrame = runs ? Math.round(ms / runs) : 0
  return out
}
