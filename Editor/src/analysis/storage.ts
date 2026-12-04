// Analysis projects are saved in this browser (autosave); source videos are
// kept in IndexedDB under "analysis:<sourceId>" so they can be reopened
// without copying them into the project. Nothing is uploaded.
import { idbGet, idbSave } from "../idb"
import { parseAnalysisProject, type AnalysisProject } from "./model"

export const ANALYSIS_KEY = "quickcut-analysis-project"
export const sourceKey = (sourceId: string) => `analysis:${sourceId}`
export const audioKey = (id: string) => `analysis:audio:${id}`

export function loadAnalysis(): AnalysisProject | null {
  try { return parseAnalysisProject(localStorage.getItem(ANALYSIS_KEY)) } catch { return null }
}

export function saveAnalysis(p: AnalysisProject): boolean {
  try { localStorage.setItem(ANALYSIS_KEY, JSON.stringify(p)); return true } catch { return false }
}

export const storeSourceFile = (sourceId: string, file: File) => idbSave(sourceKey(sourceId), file)
export const loadSourceFile = (sourceId: string) => idbGet(sourceKey(sourceId)).catch(() => undefined)

/** Storage keys the saved analysis project still needs (protected from "Free up space"). */
export function protectedAnalysisKeys(): string[] {
  const p = loadAnalysis()
  return [...(p?.sources ?? []).map((s) => sourceKey(s.id)), ...(p?.tags ?? []).flatMap((t) => (t.commentary ? [audioKey(t.commentary.id)] : []))]
}
