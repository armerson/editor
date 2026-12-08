// Makes the coaching video on this device (no upload), like the highlights renderer.
import type React from "react"
import { canRenderMediaOnWeb, renderMediaOnWeb } from "@remotion/web-renderer"
import { ensureAacEncoder } from "../../localRender/renderLocal"
import { AnalysisReel } from "./AnalysisReel"
import { REEL_FPS, reelFrames, type AnalysisReelProps } from "./buildReel"

export type AnalysisQuality = "720p" | "1080p"

export async function renderAnalysisOnDevice(props: AnalysisReelProps, opts: { quality: AnalysisQuality; signal?: AbortSignal; onProgress?: (p: number) => void }) {
  // Older phones (e.g. iPhones before iOS 16.4) can't make videos in the browser.
  if (typeof VideoEncoder === "undefined") throw new Error("This browser can't make videos on the device. Update your phone (iPhone: iOS 16.4 or later) or use a recent Chrome or Safari.")
  if (typeof AudioData === "undefined") throw new Error("This browser can't make videos with sound on the device. Update Safari or use Chrome.")
  await ensureAacEncoder()
  const size = opts.quality === "720p" ? { width: 1280, height: 720 } : { width: 1920, height: 1080 }
  const check = await canRenderMediaOnWeb({ ...size, container: "mp4", videoCodec: "h264", audioCodec: "aac" }).catch(() => null)
  if (check && !check.canRender) throw new Error(check.issues?.map((i) => i.message).join(" ") || `This device can't make ${opts.quality} MP4 videos. Try ${opts.quality === "1080p" ? "720p" : "another browser"}.`)
  const durationInFrames = reelFrames(props)
  const started = performance.now()
  const result = await renderMediaOnWeb({
    composition: { id: "AnalysisReel", component: AnalysisReel as unknown as React.ComponentType<Record<string, unknown>>, width: 1920, height: 1080, fps: REEL_FPS, durationInFrames },
    inputProps: props as unknown as Record<string, unknown>,
    scale: opts.quality === "720p" ? 2 / 3 : 1,
    container: "mp4",
    videoCodec: "h264",
    audioCodec: "aac",
    videoBitrate: "high",
    hardwareAcceleration: "no-preference",
    licenseKey: "free-license",
    delayRenderTimeoutInMilliseconds: 120_000,
    signal: opts.signal ?? null,
    onProgress: (p) => opts.onProgress?.(p.progress),
  })
  return { blob: await result.getBlob(), seconds: durationInFrames / REEL_FPS, renderMs: Math.round(performance.now() - started) }
}
