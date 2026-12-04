// Two workspaces: Highlights (the original fast reel maker) and Analysis.
// Both stay mounted once opened, so switching never loses work.
import { lazy, Suspense, useState } from "react"
import App from "./App"

const AnalysisWorkspace = lazy(() => import("./analysis/AnalysisWorkspace").then((m) => ({ default: m.AnalysisWorkspace })))

type Workspace = "highlights" | "analysis"
const KEY = "quickcut-workspace"

export function Shell() {
  const [ws, setWs] = useState<Workspace>(() => {
    // ?workspace=analysis (e.g. from the "Try it" card) opens Analysis.
    const asked = new URLSearchParams(window.location.search).get("workspace")
    if (asked === "analysis" || asked === "highlights") return asked
    try { return localStorage.getItem(KEY) === "analysis" ? "analysis" : "highlights" } catch { return "highlights" }
  })
  const [analysisOpened, setAnalysisOpened] = useState(ws === "analysis")
  const go = (w: Workspace) => {
    setWs(w)
    if (w === "analysis") setAnalysisOpened(true)
    try { localStorage.setItem(KEY, w) } catch { /* private mode */ }
  }
  const tab = (w: Workspace, label: string) => (
    <button type="button" onClick={() => go(w)} aria-pressed={ws === w}
      className={`rounded-md px-3 py-1 text-xs font-semibold ${ws === w ? "bg-neutral-200 text-black" : "text-neutral-400 hover:text-neutral-200"}`}>{label}</button>
  )
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <div className="flex items-center justify-center gap-1 border-b border-neutral-900 bg-black px-2 py-1.5" role="tablist" aria-label="Workspace">
        {tab("highlights", "Highlights")}
        {tab("analysis", "Analysis")}
      </div>
      <div hidden={ws !== "highlights"}><App active={ws === "highlights"} /></div>
      {analysisOpened && (
        <div hidden={ws !== "analysis"}>
          <Suspense fallback={<p className="p-6 text-center text-sm text-neutral-500">Loading analysis…</p>}>
            <AnalysisWorkspace active={ws === "analysis"} />
          </Suspense>
        </div>
      )}
    </div>
  )
}
