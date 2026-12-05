// Analysis projects are saved in this browser (autosave), one entry each,
// with a small index for the "My analyses" list. Source videos and
// voice-overs are kept in IndexedDB ("analysis:<id>", "analysis:audio:<id>")
// so projects reopen without copying video into them. Nothing is uploaded.
import { idbGet, idbSave } from "../idb"
import { parseAnalysisProject, type AnalysisProject } from "./model"

/** Phase-1 single-project key, moved into the library on first load. */
export const ANALYSIS_KEY = "quickcut-analysis-project"
const INDEX_KEY = "quickcut-analysis-index"
const CURRENT_KEY = "quickcut-analysis-current"
const projectKey = (id: string) => `quickcut-analysis:${id}`

export const sourceKey = (sourceId: string) => `analysis:${sourceId}`
export const audioKey = (id: string) => `analysis:audio:${id}`

export type AnalysisEntry = { id: string; title: string; updatedAt: number; moments: number }

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); return true } catch { return false } }

export function listAnalyses(): AnalysisEntry[] {
  try {
    const list = JSON.parse(read(INDEX_KEY) ?? "[]") as AnalysisEntry[]
    return Array.isArray(list) ? [...list].sort((a, b) => b.updatedAt - a.updatedAt) : []
  } catch { return [] }
}

function migrateSingle() {
  const old = parseAnalysisProject(read(ANALYSIS_KEY))
  if (!old) return
  if (!listAnalyses().some((e) => e.id === old.id)) saveAnalysis(old)
  try { localStorage.removeItem(ANALYSIS_KEY) } catch { /* ignore */ }
}

export function loadAnalysisById(id: string): AnalysisProject | null {
  return parseAnalysisProject(read(projectKey(id)))
}

/** The analysis last worked on. */
export function loadAnalysis(): AnalysisProject | null {
  migrateSingle()
  const id = read(CURRENT_KEY) ?? listAnalyses()[0]?.id
  return id ? loadAnalysisById(id) : null
}

export function saveAnalysis(p: AnalysisProject): boolean {
  if (!write(projectKey(p.id), JSON.stringify(p))) return false
  const entry: AnalysisEntry = { id: p.id, title: p.title, updatedAt: p.updatedAt, moments: p.tags.length }
  write(INDEX_KEY, JSON.stringify([entry, ...listAnalyses().filter((e) => e.id !== p.id)]))
  write(CURRENT_KEY, p.id)
  return true
}

export function deleteAnalysis(id: string) {
  try { localStorage.removeItem(projectKey(id)) } catch { /* ignore */ }
  write(INDEX_KEY, JSON.stringify(listAnalyses().filter((e) => e.id !== id)))
  if (read(CURRENT_KEY) === id) { try { localStorage.removeItem(CURRENT_KEY) } catch { /* ignore */ } }
}

export const storeSourceFile = (sourceId: string, file: File) => idbSave(sourceKey(sourceId), file)
export const loadSourceFile = (sourceId: string) => idbGet(sourceKey(sourceId)).catch(() => undefined)

/** Storage keys any saved analysis still needs (protected from "Free up space"). */
export function protectedAnalysisKeys(): string[] {
  migrateSingle()
  return listAnalyses().flatMap(({ id }) => {
    const p = loadAnalysisById(id)
    return p ? [...p.sources.map((s) => sourceKey(s.id)), ...p.tags.flatMap((t) => (t.commentary ? [audioKey(t.commentary.id)] : []))] : []
  })
}
