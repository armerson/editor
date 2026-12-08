// Render the highlight reel on this device: no upload, no render server.
//
// Uses the same Remotion composition as the server (Renderer/src) with
// @remotion/web-renderer, which decodes the clips and encodes H.264 + AAC MP4
// in the browser through WebCodecs (hardware accelerated where available) and
// Mediabunny. Clips can be local files (blob URLs): nothing leaves the device.
// The server renderer remains available as a fallback.
import type React from "react"
import { canRenderMediaOnWeb, renderMediaOnWeb } from "@remotion/web-renderer"
import { HighlightReel, getHighlightReelDurationInFrames, type HighlightReelProps } from "../../../Renderer/src/compositions/HighlightReel"
import { projectJsonToHighlightReelData, type ProjectJson } from "../../../Renderer/src/data/projectAdapter"
import { OUTPUT_PRESETS } from "../../../Renderer/src/presets/output"

export type LocalQuality = "720p" | "1080p" | "4K"
export type LocalRenderProgress = { stage: "preparing" | "rendering" | "finishing"; progress: number; framesDone: number; totalFrames: number }
export type LocalRenderResult = { blob: Blob; durationInFrames: number; fps: number; width: number; height: number; renderMs: number }

const FPS = 30

/** 4K gets YouTube's recommended rate (35 Mbit/s at 30 fps); the "high" preset alone gave about 9. */
const videoBitrateFor = (quality: LocalQuality) => (quality === "4K" ? 35_000_000 : "high" as const)

/** Output size for a project preset and quality: the 1080p presets scaled to 720p or up to 4K (2160p). */
export function outputSize(presetId: string | undefined, quality: LocalQuality) {
  const preset = OUTPUT_PRESETS[presetId && presetId in OUTPUT_PRESETS ? presetId : "landscape"]!
  const short = Math.min(preset.width, preset.height)
  const scale = quality === "720p" ? 720 / short : quality === "4K" ? 2160 / short : 1
  // H.264 needs even dimensions.
  const even = (n: number) => Math.round(n / 2) * 2
  return { presetId: preset.id, baseWidth: preset.width, baseHeight: preset.height, scale, width: even(preset.width * scale), height: even(preset.height * scale) }
}

/** The props the composition will render, from the editor's project (clip src may be blob: URLs). */
export function reelPropsForDevice(project: ProjectJson): HighlightReelProps {
  const data = projectJsonToHighlightReelData(project, { videoBasePath: "/" })
  return { ...data, presetId: typeof project.presetId === "string" ? project.presetId : "landscape", mediaMode: "browser" }
}

export type LocalSupport = { ok: true } | { ok: false; reason: string }

/** Whether this browser can render the reel locally (WebCodecs H.264 + AAC). */
export async function checkLocalRender(presetId: string | undefined, quality: LocalQuality): Promise<LocalSupport> {
  if (typeof window === "undefined" || typeof VideoEncoder === "undefined") {
    return { ok: false, reason: "This browser can't make videos on the device (no WebCodecs). Use a recent Chrome, Edge or Safari, or render on the server." }
  }
  // Older Safari has video WebCodecs but not AudioData, which the renderer
  // needs for the reel's sound: it would fail part-way through otherwise.
  if (typeof AudioData === "undefined") {
    return { ok: false, reason: "This browser can't make videos with sound on the device. Update Safari or use Chrome, or render on the server." }
  }
  const size = outputSize(presetId, quality)
  await ensureAacEncoder()
  try {
    const result = await canRenderMediaOnWeb({ width: size.width, height: size.height, container: "mp4", videoCodec: "h264", audioCodec: "aac", videoBitrate: videoBitrateFor(quality) })
    if (result.canRender) return { ok: true }
    return { ok: false, reason: result.issues?.map((i) => i.message).join(" ") || "This browser can't encode H.264 MP4 at this size." }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : "Couldn't check this browser's video support." }
  }
}

// Browsers without a built-in AAC encoder (e.g. Firefox, some Linux builds)
// get Mediabunny's WebAssembly one, loaded only when needed.
let aacReady: Promise<void> | null = null
export function ensureAacEncoder() {
  aacReady ??= (async () => {
    try {
      const { canEncodeAudio } = await import("mediabunny")
      if (await canEncodeAudio("aac")) return
      const { registerAacEncoder } = await import("@mediabunny/aac-encoder")
      registerAacEncoder()
    } catch {
      // Leave it to canRenderMediaOnWeb to report.
    }
  })()
  return aacReady
}

export async function renderReelOnDevice(
  project: ProjectJson,
  options: { quality: LocalQuality; signal?: AbortSignal; onProgress?: (p: LocalRenderProgress) => void },
): Promise<LocalRenderResult> {
  const started = performance.now()
  options.onProgress?.({ stage: "preparing", progress: 0, framesDone: 0, totalFrames: 0 })
  await ensureAacEncoder()
  const props = reelPropsForDevice(project)
  const fps = props.fps ?? FPS
  const durationInFrames = Math.max(1, getHighlightReelDurationInFrames(props))
  const size = outputSize(props.presetId, options.quality)

  const result = await renderMediaOnWeb({
    composition: {
      id: "HighlightReel",
      component: HighlightReel as unknown as React.ComponentType<Record<string, unknown>>,
      width: size.baseWidth,
      height: size.baseHeight,
      fps,
      durationInFrames,
    },
    inputProps: props as unknown as Record<string, unknown>,
    scale: size.scale,
    container: "mp4",
    videoCodec: "h264",
    audioCodec: "aac",
    videoBitrate: videoBitrateFor(options.quality),
    // "no-preference": the browser uses the hardware encoder when there is one
    // and falls back to software, instead of failing on devices without one.
    hardwareAcceleration: "no-preference",
    licenseKey: "free-license",
    delayRenderTimeoutInMilliseconds: 90_000,
    signal: options.signal ?? null,
    onProgress: (p) => options.onProgress?.({
      stage: p.progress >= 1 ? "finishing" : "rendering",
      progress: p.progress,
      framesDone: Math.round(p.progress * durationInFrames),
      totalFrames: durationInFrames,
    }),
  })
  const blob = await result.getBlob()
  return { blob, durationInFrames, fps, width: size.width, height: size.height, renderMs: Math.round(performance.now() - started) }
}
