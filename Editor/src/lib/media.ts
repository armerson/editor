// Reading files the user adds: video thumbnails, ordering a batch, and
// shrinking images so badges and sponsor logos can be kept in the project
// and in saved club branding without uploading them anywhere.

export function revokeIfBlobUrl(url?: string | null) {
  if (url && url.startsWith("blob:")) URL.revokeObjectURL(url)
}

/** A small JPEG thumbnail and the duration of a video file. */
export function readVideoFile(file: File): Promise<{ thumbnail: string; duration: number; aspect?: number }> {
  return new Promise((resolve) => {
    const video = document.createElement("video")
    const url = URL.createObjectURL(file)
    let duration = 0
    let aspect: number | undefined
    let settled = false
    const done = (thumbnail: string) => {
      if (settled) return
      settled = true
      // Fully release the decoder: phones only have a few.
      video.removeAttribute("src")
      video.load()
      URL.revokeObjectURL(url)
      resolve({ thumbnail, duration, aspect })
    }
    video.muted = true
    video.playsInline = true
    video.preload = "metadata"
    video.onloadedmetadata = () => {
      duration = Number.isFinite(video.duration) ? video.duration : 0
      if (video.videoWidth && video.videoHeight) aspect = video.videoWidth / video.videoHeight
      video.currentTime = Math.min(1, Math.max(0.1, video.duration / 4 || 0.1))
    }
    video.onseeked = () => {
      const canvas = document.createElement("canvas")
      const srcW = video.videoWidth || 320
      const srcH = video.videoHeight || 180
      const scale = Math.min(1, 160 / srcW)
      canvas.width = Math.round(srcW * scale)
      canvas.height = Math.round(srcH * scale)
      const ctx = canvas.getContext("2d")
      if (!ctx) return done("")
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      done(canvas.toDataURL("image/jpeg", 0.6))
    }
    video.onerror = () => done("")
    // If seeking never finishes, use the first frame instead.
    video.onloadeddata = () => window.setTimeout(() => { if (!settled && video.readyState >= 2) video.onseeked?.(new Event("seeked")) }, 3000)
    // Some files never fire seeked; don't hold up the batch.
    setTimeout(() => done(""), 15_000)
    video.src = url
  })
}

/** Natural order ("clip 2" before "clip 10"), so camera files land in match order. */
export function sortVideoFiles(files: File[]): File[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })
  return [...files].sort((a, b) => collator.compare(a.name, b.name))
}

/** Phones decode few videos at once and have little memory: go one at a time there. */
export const importConcurrency = () => (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 1 : 3)

export const isVideoFile = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name)

/** Runs `fn` over `items` with at most `limit` at once, in order of results. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return out
}

/**
 * Shrinks an image to at most `maxSize` pixels and returns it as a data URL
 * (PNG keeps badge transparency). Small enough to store in the project.
 */
export async function imageFileToDataUrl(file: File, maxSize = 400, quality = 0.9): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("That image couldn't be read."))
      el.src = url
    })
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("That image couldn't be read.")
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const webp = canvas.toDataURL("image/webp", quality)
    if (webp.startsWith("data:image/webp")) return webp
    // No WebP (older Safari): photos as JPEG to stay small, logos as PNG to keep transparency.
    return quality < 0.9 ? canvas.toDataURL("image/jpeg", quality) : canvas.toDataURL("image/png")
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * A badge or logo sent by another site, made small and kept inside the project
 * (so it renders on the device and the server and survives a save). Falls back
 * to the address as given if it can't be fetched (e.g. a site without CORS).
 */
export async function shrinkImageUrl(url: string, maxSize = 400): Promise<string> {
  try {
    const res = await fetch(url)
    if (!res.ok) return url
    const blob = await res.blob()
    if (!blob.type.startsWith("image/")) return url
    return await imageFileToDataUrl(new File([blob], "image", { type: blob.type }), maxSize)
  } catch {
    return url
  }
}
