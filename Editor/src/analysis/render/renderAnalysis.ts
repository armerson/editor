// Makes the coaching video on this device (no upload), like the highlights renderer.
import type React from "react"
import { renderMediaOnWeb } from "@remotion/web-renderer"
import { ensureAacEncoder } from "../../localRender/renderLocal"
import { AnalysisReel } from "./AnalysisReel"
import { REEL_FPS, reelFrames, type AnalysisReelProps } from "./buildReel"

export type AnalysisQuality = "720p" | "1080p"

export async function renderAnalysisOnDevice(props: AnalysisReelProps, opts: { quality: AnalysisQuality; signal?: AbortSignal; onProgress?: (p: number) => void }) {
  await ensureAacEncoder()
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
