// Make the coaching video on this device: exact preview (Remotion player,
// same composition), 720p/1080p, progress, cancel, share and download.
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { REEL_FPS, reelFrames, type AnalysisReelProps } from "./render/buildReel"

const PreviewPlayer = lazy(async () => {
  const [{ Player }, { AnalysisReel }] = await Promise.all([import("@remotion/player"), import("./render/AnalysisReel")])
  function Preview({ props }: { props: AnalysisReelProps }) {
    return <Player component={AnalysisReel} inputProps={props} durationInFrames={reelFrames(props)} compositionWidth={1920} compositionHeight={1080} fps={REEL_FPS} controls style={{ width: "100%", aspectRatio: "16 / 9" }} acknowledgeRemotionLicense />
  }
  return { default: Preview }
})

type Props = { reel: AnalysisReelProps | null; problem?: string; fileName: string; onBefore?: () => void }
type State = { s: "idle" } | { s: "rendering"; progress: number; started: number } | { s: "done"; url: string; blob: Blob; seconds: number } | { s: "error"; message: string }

export function ExportPanel({ reel, problem, fileName, onBefore }: Props) {
  const [quality, setQuality] = useState<"720p" | "1080p">("720p")
  const [preview, setPreview] = useState(false)
  const [state, setState] = useState<State>({ s: "idle" })
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => { if (state.s === "done") URL.revokeObjectURL(state.url) }, [state])
  const seconds = reel ? reelFrames(reel) / REEL_FPS : 0

  async function make() {
    if (!reel) return
    onBefore?.()
    setPreview(false)
    const ctrl = new AbortController()
    abort.current = ctrl
    setState({ s: "rendering", progress: 0, started: Date.now() })
    try {
      const { renderAnalysisOnDevice } = await import("./render/renderAnalysis")
      const r = await renderAnalysisOnDevice(reel, { quality, signal: ctrl.signal, onProgress: (progress) => setState((st) => (st.s === "rendering" ? { ...st, progress } : st)) })
      setState({ s: "done", url: URL.createObjectURL(r.blob), blob: r.blob, seconds: r.seconds })
    } catch (err) {
      if (ctrl.signal.aborted) { setState({ s: "idle" }); return }
      const raw = err instanceof Error ? err.message : String(err)
      setState({ s: "error", message: /delayRender|timeout/i.test(raw) ? "This device took too long to read the match video. Try 720p, shorter clips, or close other apps." : raw.slice(0, 300) })
    }
  }

  async function share() {
    if (state.s !== "done") return
    const file = new File([state.blob], `${fileName}.mp4`, { type: "video/mp4" })
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return } } catch { return }
    download()
  }
  function download() {
    if (state.s !== "done") return
    const a = document.createElement("a"); a.href = state.url; a.download = `${fileName}.mp4`; a.click()
  }

  const blocked = !reel || reel.segments.length === 0 || !!problem
  return (
    <div className="space-y-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-neutral-400">{reel?.segments.length ?? 0} clip{reel?.segments.length === 1 ? "" : "s"} · {Math.round(seconds)} s</span>
        <div className="ml-auto flex gap-1" role="group" aria-label="Quality">
          {(["720p", "1080p"] as const).map((q) => (
            <button key={q} type="button" disabled={state.s === "rendering"} onClick={() => setQuality(q)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold ${quality === q ? "bg-emerald-500 text-black" : "border border-neutral-700 text-neutral-300"}`}>{q}</button>
          ))}
        </div>
      </div>
      {problem && <p className="text-xs text-amber-300">{problem}</p>}
      {state.s === "rendering" ? (
        <div className="space-y-1.5">
          <div className="relative h-6 overflow-hidden rounded-lg bg-neutral-700">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.max(3, Math.round(state.progress * 100))}%` }} />
            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">{Math.round(state.progress * 100)}%</span>
          </div>
          <button type="button" onClick={() => abort.current?.abort()} className="rounded-lg border border-neutral-600 px-3 py-1 text-xs">Cancel</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" disabled={blocked} onClick={() => setPreview((v) => !v)} className="flex-1 rounded-lg border border-neutral-700 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">{preview ? "Hide preview" : "Preview"}</button>
          <button type="button" disabled={blocked} onClick={() => void make()} className="flex-1 rounded-lg bg-emerald-500 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40">Make {quality} video</button>
        </div>
      )}
      {preview && reel && <Suspense fallback={<p className="text-xs text-neutral-500">Loading preview…</p>}><PreviewPlayer props={reel} /></Suspense>}
      {state.s === "error" && <p role="alert" className="rounded-lg bg-red-950/50 px-3 py-2 text-xs text-red-200">{state.message}</p>}
      {state.s === "done" && (
        <div className="space-y-2">
          <video src={state.url} controls className="w-full rounded-lg bg-black" />
          <div className="flex gap-2">
            <button type="button" onClick={() => void share()} className="flex-1 rounded-lg bg-[#25D366] py-2 text-sm font-semibold text-black">Share</button>
            <button type="button" onClick={download} className="flex-1 rounded-lg border border-neutral-600 py-2 text-sm font-semibold">Download MP4</button>
          </div>
          <p className="text-[11px] text-neutral-500">Made on this device: nothing was uploaded. Only share player feedback with the players and parents it's meant for.</p>
        </div>
      )}
    </div>
  )
}
