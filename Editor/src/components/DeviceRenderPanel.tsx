// "Make video on this device": renders the reel in the browser (no upload, no
// render server, no render quota) with the same composition as the server.
// The server render stays available as a fallback.
import { useEffect, useRef, useState } from "react"
import { promotionFor } from "../lib/promotions"
import { PromoCard } from "./PromoCard"
import type { ProjectJson } from "../../../Renderer/src/data/projectAdapter"
import type { LocalQuality, LocalRenderProgress, LocalSupport } from "../localRender/renderLocal"

type Props = {
  /** The project with clips' local (blob:) or uploaded (https:) addresses. */
  getProject: () => ProjectJson
  presetId: string
  disabled: boolean
  disabledReason?: string
  fileName: string
  caption?: string
  /** Called before rendering so the page can free its preview videos (phones have few decoders). */
  onBeforeRender?: () => void
  onAfterRender?: () => void
}

type State =
  | { status: "idle" }
  | { status: "rendering"; progress: LocalRenderProgress; startedAt: number }
  | { status: "done"; url: string; blob: Blob; seconds: number; renderSeconds: number }
  | { status: "error"; message: string }

function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (/delayRender|timeout|Extracting frame/i.test(raw)) {
    return "This device took too long to read one of the clips (large camera files are slow on phones). Close other apps and tabs, try 720p, or trim the clips shorter."
  }
  return raw.length > 300 ? raw.slice(0, 300) + "…" : raw || "The video couldn't be made on this device."
}

// The renderer is loaded only when someone makes a video (it's large).
const loadRenderer = () => import("../localRender/renderLocal")

export function DeviceRenderPanel({ getProject, presetId, disabled, disabledReason, fileName, caption, onBeforeRender, onAfterRender }: Props) {
  // 1080p suits social media; a device that can't make it drops to 720p.
  const [quality, setQuality] = useState<LocalQuality>("1080p")
  const [support, setSupport] = useState<LocalSupport | null>(null)
  // 4K is offered only where this browser can encode it (e.g. desktop Chrome).
  const [can4k, setCan4k] = useState(false)
  const [state, setState] = useState<State>({ status: "idle" })
  const [now, setNow] = useState(() => Date.now())
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    let live = true
    setSupport(null)
    loadRenderer().then((m) => m.checkLocalRender(presetId, quality)).then((s) => {
      if (!live) return
      if (!s.ok && quality === "1080p") { setQuality("720p"); return }
      setSupport(s)
    })
      .catch(() => { if (live) setSupport({ ok: false, reason: "Couldn't load the video maker. Refresh the page (your reel comes back) and try again." }) })
    return () => { live = false }
  }, [presetId, quality])

  useEffect(() => {
    let live = true
    loadRenderer().then((m) => m.checkLocalRender(presetId, "4K"))
      .then((s) => { if (!live) return; setCan4k(s.ok); if (!s.ok) setQuality((q) => (q === "4K" ? "1080p" : q)) })
      .catch(() => { if (live) setCan4k(false) })
    return () => { live = false }
  }, [presetId])

  // Elapsed-time clock while rendering.
  useEffect(() => {
    if (state.status !== "rendering") return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [state.status])

  // Free the finished video's memory when it's replaced or the panel goes.
  useEffect(() => () => { if (state.status === "done") URL.revokeObjectURL(state.url) }, [state])

  async function start() {
    const controller = new AbortController()
    abort.current = controller
    const startedAt = Date.now()
    setNow(startedAt)
    setState({ status: "rendering", progress: { stage: "preparing", progress: 0, framesDone: 0, totalFrames: 0 }, startedAt })
    onBeforeRender?.()
    try {
      const { renderReelOnDevice } = await loadRenderer()
      const result = await renderReelOnDevice(getProject(), {
        quality,
        signal: controller.signal,
        onProgress: (progress) => setState((s) => (s.status === "rendering" ? { ...s, progress } : s)),
      })
      setState({ status: "done", url: URL.createObjectURL(result.blob), blob: result.blob, seconds: result.durationInFrames / result.fps, renderSeconds: result.renderMs / 1000 })
    } catch (err) {
      if (controller.signal.aborted) { setState({ status: "idle" }); return }
      setState({ status: "error", message: friendlyError(err) })
    } finally {
      abort.current = null
      onAfterRender?.()
    }
  }

  async function share() {
    if (state.status !== "done") return
    const file = new File([state.blob], `${fileName}.mp4`, { type: "video/mp4" })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: caption })
        return
      }
    } catch { return /* cancelled */ }
    download()
  }

  function download() {
    if (state.status !== "done") return
    const a = document.createElement("a")
    a.href = state.url
    a.download = `${fileName}.mp4`
    a.click()
  }

  const elapsed = state.status === "rendering" ? Math.max(0, Math.round((now - state.startedAt) / 1000)) : 0
  const pct = state.status === "rendering" ? Math.round(state.progress.progress * 100) : 0
  const blocked = disabled || !support?.ok

  return (
    <div className="rounded-xl border border-neutral-700 bg-neutral-900 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-neutral-200">Make video on this device</p>
          <p className="text-xs text-neutral-500">No upload and no render limit. Keep this tab open while it works.</p>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Quality">
          {(can4k ? (["720p", "1080p", "4K"] as const) : (["720p", "1080p"] as const)).map((q) => (
            <button key={q} type="button" disabled={state.status === "rendering"} onClick={() => setQuality(q)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${quality === q ? "bg-emerald-500 text-black" : "border border-neutral-600 text-neutral-300 hover:bg-neutral-800"}`}>{q}</button>
          ))}
        </div>
      </div>

      {state.status === "rendering" ? (
        <div className="space-y-2">
          <div className="relative h-6 w-full overflow-hidden rounded-lg bg-neutral-700">
            <div className="h-full rounded-lg bg-emerald-500 transition-all duration-500" style={{ width: `${Math.max(3, pct)}%` }} />
            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold tabular-nums text-white">
              {state.progress.stage === "preparing" ? "Preparing…" : state.progress.stage === "finishing" ? "Finishing…" : `${pct}%`}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")} elapsed{state.progress.totalFrames ? ` · frame ${state.progress.framesDone} of ${state.progress.totalFrames}` : ""}</span>
            <button type="button" onClick={() => abort.current?.abort()} className="rounded-lg border border-neutral-600 px-3 py-1 hover:bg-neutral-800">Cancel</button>
          </div>
          <PromoCard promo={promotionFor("rendering")} label="While you wait" />
        </div>
      ) : (
        <button type="button" disabled={blocked} onClick={() => void start()}
          title={disabled ? disabledReason : !support?.ok ? support?.reason : undefined}
          className={`w-full rounded-lg px-4 py-2 text-sm font-semibold ${blocked ? "cursor-not-allowed bg-neutral-700 text-neutral-500" : "bg-emerald-500 text-black hover:bg-emerald-400"}`}>
          {support === null ? "Checking this device…" : `Make ${quality} video`}
        </button>
      )}

      {quality === "4K" && state.status === "idle" && (
        <p className="mt-2 text-xs text-neutral-400">4K takes about four times as long and makes a much bigger file. Worth it for YouTube when your clips are 4K; Instagram and TikTok show 1080p anyway.</p>
      )}
      {support && !support.ok && state.status === "idle" && (
        <p className="mt-2 text-xs text-amber-300">{support.reason} You can still use “Render Video” to make it on the server.</p>
      )}
      {state.status === "error" && (
        <p role="alert" className="mt-2 rounded-lg bg-red-950/50 px-3 py-2 text-xs text-red-200">{state.message} Try 720p, or use “Render Video” to make it on the server.</p>
      )}
      {state.status === "done" && (
        <div className="mt-3 space-y-2">
          <video src={state.url} controls className="w-full rounded-lg border border-neutral-700 bg-black" style={{ maxHeight: 280 }} />
          <p className="text-xs text-neutral-400">{Math.round(state.seconds)}s video made in {Math.round(state.renderSeconds)}s · {(state.blob.size / 1e6).toFixed(1)} MB</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => void share()} className="flex-1 rounded-lg bg-[#25D366] px-3 py-2 text-sm font-semibold text-black">Share (WhatsApp…)</button>
            <button type="button" onClick={download} className="flex-1 rounded-lg border border-neutral-600 px-3 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-800">Download MP4</button>
          </div>
          <PromoCard promo={promotionFor("done")} label="Also from us" />
        </div>
      )}
    </div>
  )
}
