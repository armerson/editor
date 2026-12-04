// QuickCut Analysis: the project model. Everything here is plain data and
// pure functions (tested in __tests__/model.test.ts). Videos are never copied
// into the project: tags store times against a source video, which is kept
// on the device (IndexedDB) and can be relinked if it goes missing.

export const ANALYSIS_VERSION = 1

export type AnalysisSource = {
  id: string
  name: string
  /** File size in bytes: with the name, used to relink the right file. */
  size: number
  duration: number
}

export type Category = {
  id: string
  name: string
  color: string
  /** Built-in categories can be renamed or hidden but are never deleted, so old tags keep their meaning. */
  builtIn?: boolean
}

export type Tag = {
  id: string
  sourceId: string
  /** The tagged moment (seconds into the source video). */
  time: number
  /** Clip start and end (seconds into the source), adjustable. */
  start: number
  end: number
  categoryId: string
  players: string[]
  note: string
  createdAt: number
}

export type AnalysisProject = {
  version: number
  id: string
  title: string
  sources: AnalysisSource[]
  categories: Category[]
  tags: Tag[]
  /** Default clip window around a tag. */
  before: number
  after: number
  /** Squad names offered when tagging. */
  players: string[]
  /** Second half start per source (seconds), for half-by-half comparison. */
  halfTime: Record<string, number>
  updatedAt: number
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "goals", name: "Goals and chances", color: "#facc15", builtIn: true },
  { id: "attacking", name: "Attacking", color: "#f97316", builtIn: true },
  { id: "defending", name: "Defending", color: "#3b82f6", builtIn: true },
  { id: "pressing", name: "Pressing", color: "#ef4444", builtIn: true },
  { id: "transitions", name: "Transitions", color: "#a855f7", builtIn: true },
  { id: "setpieces", name: "Set pieces", color: "#14b8a6", builtIn: true },
  { id: "individual", name: "Individual performance", color: "#ec4899", builtIn: true },
  { id: "positive", name: "Positive examples", color: "#22c55e", builtIn: true },
  { id: "improve", name: "Areas for improvement", color: "#f43f5e", builtIn: true },
]

/** Colours offered for custom categories. */
export const CATEGORY_COLOURS = ["#facc15", "#f97316", "#ef4444", "#ec4899", "#a855f7", "#3b82f6", "#06b6d4", "#14b8a6", "#22c55e", "#84cc16", "#e5e5e5"]

const uid = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2))

export function newProject(title = "Match analysis"): AnalysisProject {
  return { version: ANALYSIS_VERSION, id: uid(), title, sources: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), tags: [], before: 5, after: 5, players: [], halfTime: {}, updatedAt: Date.now() }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The clip window around a moment, kept inside the video. */
export function clipWindow(time: number, before: number, after: number, duration: number): { start: number; end: number } {
  const d = duration > 0 ? duration : Number.POSITIVE_INFINITY
  const t = clamp(time, 0, d)
  return { start: Math.max(0, t - Math.max(0, before)), end: Math.min(d, t + Math.max(0, after)) }
}

export function createTag(project: AnalysisProject, source: AnalysisSource, time: number, categoryId: string): Tag {
  const { start, end } = clipWindow(time, project.before, project.after, source.duration)
  return { id: uid(), sourceId: source.id, time: clamp(time, 0, source.duration || time), start, end, categoryId, players: [], note: "", createdAt: Date.now() }
}

/** Move a tag's start or end, keeping start < end and both inside the video. */
export function setTagBound(tag: Tag, which: "start" | "end", value: number, duration: number): Tag {
  const d = duration > 0 ? duration : Number.POSITIVE_INFINITY
  const MIN = 0.5
  if (which === "start") return { ...tag, start: clamp(value, 0, Math.max(0, tag.end - MIN)) }
  return { ...tag, end: clamp(value, tag.start + MIN, d) }
}

export type TagFilter = { categoryIds?: string[]; player?: string; sourceId?: string }

export function filterTags(tags: Tag[], f: TagFilter): Tag[] {
  return tags
    .filter((t) => (!f.categoryIds?.length || f.categoryIds.includes(t.categoryId)) && (!f.player || t.players.includes(f.player)) && (!f.sourceId || t.sourceId === f.sourceId))
    .sort((a, b) => (a.sourceId === b.sourceId ? a.time - b.time : a.sourceId.localeCompare(b.sourceId)))
}

/** 1 or 2 when a half-time point is set for the tag's video; otherwise undefined. */
export function halfOf(tag: Tag, halfTime: Record<string, number>): 1 | 2 | undefined {
  const h = halfTime[tag.sourceId]
  if (h == null) return undefined
  return tag.time < h ? 1 : 2
}

export function addCategory(project: AnalysisProject, name: string, color: string): AnalysisProject {
  const clean = name.trim()
  if (!clean) return project
  return { ...project, categories: [...project.categories, { id: uid(), name: clean, color }] }
}

/** Custom categories can be removed; their tags are kept and shown as "Uncategorised". */
export function removeCategory(project: AnalysisProject, id: string): AnalysisProject {
  const cat = project.categories.find((c) => c.id === id)
  if (!cat || cat.builtIn) return project
  return { ...project, categories: project.categories.filter((c) => c.id !== id) }
}

export function formatClock(seconds: number, withFrames = false): string {
  const s = Math.max(0, seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  const base = `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(sec).padStart(2, "0")}`
  return withFrames ? `${base}.${String(Math.floor((s % 1) * 10))}` : base
}

/** Parses saved/imported project JSON; null when it isn't an analysis project. Fills defaults for older files. */
export function parseAnalysisProject(raw: string | null): AnalysisProject | null {
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Partial<AnalysisProject>
    if (!p || typeof p !== "object" || !Array.isArray(p.tags) || !Array.isArray(p.sources)) return null
    const base = newProject(p.title ?? "Match analysis")
    return {
      ...base,
      ...p,
      version: ANALYSIS_VERSION,
      categories: Array.isArray(p.categories) && p.categories.length ? p.categories : base.categories,
      players: Array.isArray(p.players) ? p.players : [],
      halfTime: p.halfTime && typeof p.halfTime === "object" ? p.halfTime : {},
      tags: p.tags.filter((t) => t && typeof t.time === "number" && typeof t.start === "number" && typeof t.end === "number").map((t) => ({ ...t, players: Array.isArray(t.players) ? t.players : [], note: t.note ?? "" })),
    } as AnalysisProject
  } catch {
    return null
  }
}

/** Finds the saved source a newly added file belongs to (same name and size). */
export function matchSource(sources: AnalysisSource[], file: { name: string; size: number }): AnalysisSource | undefined {
  return sources.find((s) => s.name === file.name && s.size === file.size)
}
