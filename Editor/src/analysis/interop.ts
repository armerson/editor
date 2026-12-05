// Optional connections with other tools (ClubOS fixtures and squads, Veo or
// other analysis exports, Football Studio, Training Board, Graphics Studio).
// Plain, documented formats (docs/INTEGRATIONS.md). Nothing here needs a
// sign-in; imports only ever add to the analysis on this device.
import { CATEGORY_COLOURS, clipWindow, type AnalysisProject, type Category, type Tag } from "./model"

export type MatchContext = {
  format: "quickcut.match-context.v1"
  title?: string
  fixture?: { home?: string; away?: string; date?: string; competition?: string; kickoffVideoTime?: number }
  squad?: { name: string; number?: number | string }[]
}

export type ImportedEvent = { time: number; category: string; players?: string[]; note?: string; start?: number; end?: number }
export type EventsFile = { format: "quickcut.events.v1"; video?: string; events: ImportedEvent[] }

/** "12:34", "1:02:03", "754.5" or 754.5 → seconds. */
export function parseTime(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null
  if (typeof v !== "string") return null
  const s = v.trim()
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s)
  const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/)
  if (!m) return null
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = "", q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = false; else cur += c }
    else if (c === '"') q = true
    else if (c === ",") { out.push(cur); cur = "" }
    else cur += c
  }
  out.push(cur)
  return out.map((x) => x.trim())
}

const HEAD = {
  time: ["time", "timestamp", "moment", "moment_seconds", "seconds", "start time", "video time", "clip time"],
  category: ["category", "tag", "type", "event", "label", "name"],
  players: ["player", "players", "player name"],
  note: ["note", "notes", "comment", "comments", "description", "coach_note"],
  start: ["start", "clip_start_seconds", "clip start"],
  end: ["end", "clip_end_seconds", "clip end"],
}

/** CSV with a header row (e.g. a Veo or spreadsheet export, or QuickCut's own CSV). */
export function parseEventsCsv(text: string): ImportedEvent[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return []
  const head = splitCsvLine(lines[0]).map((h) => h.toLowerCase())
  const col = (names: string[]) => head.findIndex((h) => names.includes(h))
  const ti = col(HEAD.time), ci = col(HEAD.category), pi = col(HEAD.players), ni = col(HEAD.note), si = col(HEAD.start), ei = col(HEAD.end)
  if (ti < 0) return []
  return lines.slice(1).flatMap((l) => {
    const c = splitCsvLine(l)
    const time = parseTime(c[ti])
    if (time == null) return []
    const start = si >= 0 ? parseTime(c[si]) : null
    const end = ei >= 0 ? parseTime(c[ei]) : null
    return [{ time, category: (ci >= 0 ? c[ci] : "") || "Imported", players: pi >= 0 && c[pi] ? c[pi].split(/[;|]/).map((x) => x.trim()).filter(Boolean) : [], note: ni >= 0 ? c[ni] : "", ...(start != null ? { start } : {}), ...(end != null ? { end } : {}) }]
  })
}

export type Detected =
  | { kind: "context"; data: MatchContext }
  | { kind: "events"; events: ImportedEvent[] }
  | { kind: "unknown" }

/** Works out what a file is: match context JSON, events JSON, QuickCut report JSON, or events CSV. */
export function detectImport(name: string, text: string): Detected {
  if (/\.csv$/i.test(name) || (!text.trim().startsWith("{") && !text.trim().startsWith("["))) {
    const events = parseEventsCsv(text)
    return events.length ? { kind: "events", events } : { kind: "unknown" }
  }
  try {
    const j = JSON.parse(text)
    if (j?.format === "quickcut.match-context.v1") return { kind: "context", data: j }
    const raw = j?.format === "quickcut.events.v1" ? j.events : j?.format === "quickcut-analysis-report" ? j.moments : Array.isArray(j) ? j : null
    if (Array.isArray(raw)) {
      const events = raw.flatMap((e: Record<string, unknown>) => {
        const time = parseTime(e.time ?? e.timestamp ?? e.seconds)
        if (time == null) return []
        const players = Array.isArray(e.players) ? (e.players as unknown[]).map(String) : typeof e.player === "string" ? [e.player] : []
        return [{ time, category: String(e.category ?? e.type ?? e.tag ?? "Imported"), players, note: typeof e.note === "string" ? e.note : "", ...(typeof e.start === "number" ? { start: e.start } : {}), ...(typeof e.end === "number" ? { end: e.end } : {}) }]
      })
      return events.length ? { kind: "events", events } : { kind: "unknown" }
    }
  } catch { /* not JSON */ }
  return { kind: "unknown" }
}

/** Applies a match context: title and squad (first names only for youth is the coach's choice). */
export function applyContext(p: AnalysisProject, c: MatchContext): AnalysisProject {
  const f = c.fixture
  const title = c.title?.trim() || (f?.home && f?.away ? `${f.home} v ${f.away}${f.date ? ` · ${f.date}` : ""}` : p.title)
  const squad = (c.squad ?? []).map((s) => (s.number != null && s.number !== "" ? `${s.number} ${s.name}` : s.name).trim()).filter(Boolean)
  return { ...p, title, players: [...new Set([...p.players, ...squad])] }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "")

/** Finds the category an imported label belongs to (by name), or makes a new one. */
export function categoryFor(categories: Category[], label: string): { categories: Category[]; id: string } {
  const n = norm(label)
  const hit = categories.find((c) => norm(c.name) === n || norm(c.id) === n || (n.length > 3 && (norm(c.name).startsWith(n) || n.startsWith(norm(c.id)))))
  if (hit) return { categories, id: hit.id }
  const id = `imported-${n || "event"}`
  const existing = categories.find((c) => c.id === id)
  if (existing) return { categories, id }
  return { categories: [...categories, { id, name: label.trim() || "Imported", color: CATEGORY_COLOURS[categories.length % CATEGORY_COLOURS.length] }], id }
}

/**
 * Adds imported events to a video as tags. `offset` is added to every time
 * (e.g. the video time of kick-off when the events are timed from kick-off).
 * Events already tagged at the same time and category are skipped.
 */
export function importEvents(p: AnalysisProject, sourceId: string, events: ImportedEvent[], offset = 0): { project: AnalysisProject; added: number } {
  const source = p.sources.find((s) => s.id === sourceId)
  if (!source) return { project: p, added: 0 }
  let categories = p.categories
  const tags: Tag[] = []
  for (const e of events) {
    const r = categoryFor(categories, e.category)
    categories = r.categories
    const time = e.time + offset
    if (source.duration && (time < 0 || time > source.duration)) continue
    if ([...p.tags, ...tags].some((t) => t.sourceId === sourceId && t.categoryId === r.id && Math.abs(t.time - time) < 0.5)) continue
    const win = e.start != null && e.end != null && e.end > e.start ? { start: e.start + offset, end: e.end + offset } : clipWindow(time, p.before, p.after, source.duration)
    tags.push({ id: crypto.randomUUID(), sourceId, time, start: Math.max(0, win.start), end: Math.min(source.duration || win.end, win.end), categoryId: r.id, players: e.players ?? [], note: e.note ?? "", createdAt: Date.now() })
  }
  const players = [...new Set([...p.players, ...tags.flatMap((t) => t.players)])]
  return { project: { ...p, categories, tags: [...p.tags, ...tags], players }, added: tags.length }
}
