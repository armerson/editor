// VitTrack (OpenCV Zoo, Apache-2.0): a small vision-transformer tracker for
// one player, run on the device with ONNX Runtime Web. A port of OpenCV's
// TrackerVit (modules/video/src/tracking/tracker_vit.cpp):
//   init:   a square crop, 2× the player box, resized to 128 → "template"
//   update: a square crop, 4× the last box, resized to 256 → "search";
//           outputs a 16×16 confidence map (× a Hann window), box sizes and
//           offsets. A low peak (< 0.2) means the player is lost.
// The pure parts (crop, maps) are here so they can be tested without a model.

export type Box = { x: number; y: number; w: number; h: number }
export type Frame = { w: number; h: number; rgba: Uint8ClampedArray }

export const TEMPLATE = 128
export const SEARCH = 256
const MAP = 16
export const MAP_CELLS = MAP * MAP
/** Below this the model has lost the player (OpenCV's default). */
export const VIT_LOST_SCORE = 0.2

// OpenCV feeds BGR pixels with these per-channel values (in that order).
const MEAN = [0.485, 0.456, 0.406].map((v) => v * 255)
const STD = [0.229, 0.224, 0.225].map((v) => v * 255)

/** The square crop around `box`, `factor` × its geometric size (OpenCV crop_image). */
export function cropSquare(box: Box, factor: number) {
  const size = Math.ceil(Math.sqrt(box.w * box.h) * factor)
  // OpenCV uses C++ integer division (truncation toward zero).
  const x = box.x + Math.trunc((box.w - size) / 2), y = box.y + Math.trunc((box.h - size) / 2)
  return { x, y, size }
}

/**
 * A square crop of the frame resized to `out`×`out`, as a 1×3×out×out tensor
 * (BGR, normalised). Pass the crop itself (see cropFrom/GrabCrop), with
 * black where it runs off the picture, as OpenCV's copyMakeBorder does.
 */
export function cropTensor(f: Frame, crop: { x: number; y: number; size: number }, out: number): Float32Array {
  const t = new Float32Array(3 * out * out)
  const plane = out * out, k = crop.size / out
  for (let oy = 0; oy < out; oy++) {
    // Bilinear sampling at pixel centres, as cv::resize does.
    const sy = crop.y + (oy + 0.5) * k - 0.5
    const y0 = Math.floor(sy), fy = sy - y0
    for (let ox = 0; ox < out; ox++) {
      const sx = crop.x + (ox + 0.5) * k - 0.5
      const x0 = Math.floor(sx), fx = sx - x0
      let r = 0, g = 0, b = 0
      for (let j = 0; j < 2; j++) {
        // Samples past the edge repeat the edge pixel (cv::resize's border).
        const yy = Math.min(f.h - 1, Math.max(0, y0 + j)), wy = j ? fy : 1 - fy
        if (wy === 0) continue
        for (let i = 0; i < 2; i++) {
          const xx = Math.min(f.w - 1, Math.max(0, x0 + i)), w = wy * (i ? fx : 1 - fx)
          if (w === 0) continue
          const p = (yy * f.w + xx) * 4
          r += f.rgba[p] * w; g += f.rgba[p + 1] * w; b += f.rgba[p + 2] * w
        }
      }
      const o = oy * out + ox
      t[o] = (b - MEAN[0]) / STD[0]
      t[plane + o] = (g - MEAN[1]) / STD[1]
      t[2 * plane + o] = (r - MEAN[2]) / STD[2]
    }
  }
  return t
}

/** OpenCV's centred Hann window, 16×16. */
export const HANN = (() => {
  const h1 = Array.from({ length: MAP }, (_, i) => 0.5 * (1 - Math.cos(((2 * Math.PI) / (MAP + 1)) * (i + 1))))
  const w = new Float32Array(MAP * MAP)
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) w[y * MAP + x] = h1[y] * h1[x]
  return w
})()

/**
 * Reads the model's maps: the best place (weighted toward the centre) and,
 * if it's confident enough, the new box in frame pixels.
 */
export function readMaps(conf: Float32Array, sizes: Float32Array, offsets: Float32Array, last: Box, cropSize: number, frame: { w: number; h: number }): { score: number; box: Box | null } {
  let best = -Infinity, at = 0
  for (let i = 0; i < MAP * MAP; i++) { const v = conf[i] * HANN[i]; if (v > best) { best = v; at = i } }
  if (best < VIT_LOST_SCORE) return { score: best, box: null }
  const mx = at % MAP, my = Math.floor(at / MAP), P = MAP * MAP
  const cx = (mx + offsets[at]) / MAP, cy = (my + offsets[P + at]) / MAP
  const w = sizes[at], h = sizes[P + at]
  const x0 = last.x + Math.trunc((last.w - cropSize) / 2), y0 = last.y + Math.trunc((last.h - cropSize) / 2)
  const box = { x: Math.floor((cx - w / 2) * cropSize + x0), y: Math.floor((cy - h / 2) * cropSize + y0), w: Math.floor(w * cropSize), h: Math.floor(h * cropSize) }
  return { score: best, box: clipBox(box, frame, 10) }
}

/** Keeps a box on the frame and at least `margin` px big (OpenCV clipRect). */
export function clipBox(b: Box, f: { w: number; h: number }, margin: number): Box {
  const mx = Math.min(margin, f.w), my = Math.min(margin, f.h)
  const x1 = Math.min(Math.max(0, b.x), f.w - mx), y1 = Math.min(Math.max(0, b.y), f.h - my)
  const x2 = Math.min(Math.max(mx, b.x + b.w), f.w), y2 = Math.min(Math.max(my, b.y + b.h), f.h)
  return { x: x1, y: y1, w: Math.max(mx, x2 - x1), h: Math.max(my, y2 - y1) }
}

/** The runtime part: anything that can run the model (ONNX Runtime Web in the app, ORT Node in benches). */
export type VitRunner = (template: Float32Array, search: Float32Array) => Promise<{ conf: Float32Array; sizes: Float32Array; offsets: Float32Array }>

/** Square crops of the current frame: `size`×`size`, black outside the picture. */
export type GrabCrop = (crop: { x: number; y: number; size: number }) => Frame

/** A square crop taken from a whole frame (benches and tests). */
export function cropFrom(f: Frame, crop: { x: number; y: number; size: number }): Frame {
  const n = crop.size, rgba = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++) {
    const fy = crop.y + y
    if (fy < 0 || fy >= f.h) continue
    for (let x = 0; x < n; x++) {
      const fx = crop.x + x
      if (fx < 0 || fx >= f.w) continue
      const i = (y * n + x) * 4, j = (fy * f.w + fx) * 4
      rgba[i] = f.rgba[j]; rgba[i + 1] = f.rgba[j + 1]; rgba[i + 2] = f.rgba[j + 2]; rgba[i + 3] = 255
    }
  }
  return { w: n, h: n, rgba }
}

/**
 * One player followed by VitTrack. It only ever reads a small square around
 * the player, through `grab`, so full frames never need copying.
 */
export class VitTracker {
  private template: Float32Array
  box: Box
  score = 1
  private run: VitRunner
  private frame: { w: number; h: number }
  constructor(run: VitRunner, grab: GrabCrop, box: Box, frame: { w: number; h: number }) {
    this.run = run; this.frame = frame
    this.box = { ...box }
    const c = cropSquare(box, 2)
    this.template = cropTensor(grab(c), { x: 0, y: 0, size: c.size }, TEMPLATE)
  }
  /** Looks for the player in the next frame; false (box kept) when it isn't sure. */
  async update(grab: GrabCrop): Promise<boolean> {
    const c = cropSquare(this.box, 4)
    const out = await this.run(this.template, cropTensor(grab(c), { x: 0, y: 0, size: c.size }, SEARCH))
    const r = readMaps(out.conf, out.sizes, out.offsets, this.box, c.size, this.frame)
    this.score = r.score
    if (!r.box) return false
    this.box = r.box
    return true
  }
}

/** The player's box from a ring (centre at the feet, radius in px): the same body shape the classic tracker uses. */
export function boxFromRing(feet: { x: number; y: number }, ringRadiusPx: number): Box {
  const r = Math.max(6, ringRadiusPx)
  const h = Math.max(14, r * 2), w = Math.max(8, r * 0.9)
  return { x: Math.round(feet.x - w / 2), y: Math.round(feet.y - h), w: Math.round(w), h: Math.round(h) }
}

export const feetOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h })
