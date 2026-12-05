// The review dashboard's numbers: only counts of the moments the coach
// tagged. Nothing is estimated or invented; the report says so.
import { halfOf, type AnalysisProject, type Tag } from "./model"

export type CategoryCount = { id: string; name: string; color: string; total: number; first: number; second: number }
export type PlayerSummary = { name: string; total: number; positive: number; improve: number; tags: Tag[] }

export type Summary = {
  total: number
  /** True when every tagged video has a half-time point, so halves can be compared. */
  halvesKnown: boolean
  byCategory: CategoryCount[]
  positive: Tag[]
  improve: Tag[]
  players: PlayerSummary[]
  withNotes: number
}

const POSITIVE = "positive"
const IMPROVE = "improve"

export function summarise(p: AnalysisProject): Summary {
  const tagged = new Set(p.tags.map((t) => t.sourceId))
  const halvesKnown = tagged.size > 0 && [...tagged].every((id) => p.halfTime[id] != null)
  const byCategory = p.categories.map((c) => {
    const mine = p.tags.filter((t) => t.categoryId === c.id)
    return {
      id: c.id, name: c.name, color: c.color, total: mine.length,
      first: mine.filter((t) => halfOf(t, p.halfTime) === 1).length,
      second: mine.filter((t) => halfOf(t, p.halfTime) === 2).length,
    }
  }).filter((c) => c.total > 0)
  const players = p.players.map((name) => {
    const tags = p.tags.filter((t) => t.players.includes(name)).sort((a, b) => a.time - b.time)
    return { name, total: tags.length, positive: tags.filter((t) => t.categoryId === POSITIVE).length, improve: tags.filter((t) => t.categoryId === IMPROVE).length, tags }
  }).filter((x) => x.total > 0)
  return {
    total: p.tags.length,
    halvesKnown,
    byCategory,
    positive: p.tags.filter((t) => t.categoryId === POSITIVE).sort((a, b) => a.time - b.time),
    improve: p.tags.filter((t) => t.categoryId === IMPROVE).sort((a, b) => a.time - b.time),
    players,
    withNotes: p.tags.filter((t) => t.note.trim()).length,
  }
}

const csvCell = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** One row per tagged moment, for spreadsheets. */
export function tagsCsv(p: AnalysisProject): string {
  const cat = new Map(p.categories.map((c) => [c.id, c.name]))
  const src = new Map(p.sources.map((s) => [s.id, s.name]))
  const rows = [["video", "moment_seconds", "clip_start_seconds", "clip_end_seconds", "category", "players", "half", "coach_note", "voice_over"]]
  for (const t of [...p.tags].sort((a, b) => (a.sourceId === b.sourceId ? a.time - b.time : a.sourceId.localeCompare(b.sourceId)))) {
    rows.push([src.get(t.sourceId) ?? "", t.time.toFixed(2), t.start.toFixed(2), t.end.toFixed(2), cat.get(t.categoryId) ?? "Uncategorised", t.players.join("; "), String(halfOf(t, p.halfTime) ?? ""), t.note, t.commentary ? "yes" : "no"])
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n"
}

/** Structured report: what was counted, kept apart from what the coach wrote. */
export function reportJson(p: AnalysisProject) {
  const s = summarise(p)
  const cat = new Map(p.categories.map((c) => [c.id, c.name]))
  return {
    format: "quickcut-analysis-report",
    version: 1,
    title: p.title,
    generatedAt: new Date().toISOString(),
    countedFromTags: {
      note: "Counts of moments tagged by the coach. Not automatically detected match statistics.",
      totalMoments: s.total,
      byCategory: s.byCategory.map(({ name, total, first, second }) => ({ category: name, total, ...(s.halvesKnown ? { firstHalf: first, secondHalf: second } : {}) })),
      byPlayer: s.players.map(({ name, total, positive, improve }) => ({ player: name, total, positiveExamples: positive, areasForImprovement: improve })),
    },
    enteredByCoach: { observations: p.observations, trainingPriorities: p.priorities.map((x) => x.trim()).filter(Boolean) },
    moments: p.tags.map((t) => ({ video: p.sources.find((x) => x.id === t.sourceId)?.name, time: t.time, start: t.start, end: t.end, category: cat.get(t.categoryId) ?? "Uncategorised", players: t.players, note: t.note })),
  }
}
