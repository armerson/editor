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
  /** Measured frame rate (e.g. 25 or 30), once known. */
  fps?: number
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
  /** Zoom used for this clip in the video (scale and point, 0–1). */
  zoom?: { scale: number; x: number; y: number }
  /** Recorded voice-over for this clip (audio kept on the device). */
  commentary?: { id: string; seconds: number }
}

export type PlaylistItem = { id: string; tagId: string; title: string; note: string }
export type Playlist = {
  id: string
  name: string
  items: PlaylistItem[]
  /** Fade through black between clips, or straight cuts. */
  transition: "fade" | "cut"
  /** A short title card (title and note) before each clip. */
  titles: boolean
}

/** A piece of an exported clip: play a stretch of video at a speed, or hold one frame. */
export type Piece =
  | { kind: "play"; from: number; to: number; rate: number }
  | { kind: "hold"; at: number; seconds: number }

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
  /** Telestration drawn over the video (phase 2). */
  drawings: Drawing[]
  /** Moments where the video holds still while the coach explains. */
  freezes: Freeze[]
  /** Stretches played in slow motion. */
  slowMos: SlowMo[]
  /** Coaching playlists (phase 3). */
  playlists: Playlist[]
  /** Written by the coach (phase 4): kept separate from anything counted. */
  observations: string
  priorities: string[]
  updatedAt: number
}

/** A point on the video frame: 0–1 across and down, so drawings fit any screen or export size. */
export type Point = { x: number; y: number }

export type DrawingKind = "arrow" | "curve" | "dashed" | "circle" | "spotlight" | "line" | "zone" | "freehand" | "text" | "number" | "link"

export type Drawing = {
  id: string
  sourceId: string
  kind: DrawingKind
  /** arrow/dashed/line: [from, to]; curve: [from, to, bend]; circle/spotlight: [centre, edge]; zone: corners; freehand: path; text/number: [position]; link: [a, b] (follows its players). */
  points: Point[]
  color: string
  text?: string
  /** Shown while the video is between these times (seconds into the source). */
  start: number
  end: number
  /**
   * "Follow player": positions at moments in the video. Between them the
   * drawing glides; before the first and after the last it stays put.
   */
  keys?: { t: number; points: Point[] }[]
  /** circle/spotlight: a name tag shown under the player (e.g. "#7 Josh"). */
  label?: string
  /** link: the two player drawings (rings, spotlights, numbers) it joins. */
  links?: [string, string]
}

export type Freeze = { id: string; sourceId: string; time: number; seconds: number }
export type SlowMo = { id: string; sourceId: string; start: number; end: number; rate: number }

export const DRAW_COLOURS = ["#facc15", "#ffffff", "#ef4444", "#3b82f6", "#22c55e", "#f97316", "#a855f7", "#ec4899", "#06b6d4", "#000000"]

/** How long a new drawing stays up once the video plays on (seconds). */
export const DEFAULT_DRAWING_SECONDS = 4

export function newDrawing(sourceId: string, kind: DrawingKind, points: Point[], color: string, time: number, text?: string): Drawing {
  return { id: uid(), sourceId, kind, points: points.map(clampPoint), color, text, start: Math.max(0, time), end: time + DEFAULT_DRAWING_SECONDS }
}

export const clampPoint = (p: Point): Point => ({ x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) })

/** Drawings on screen at `time` for a video. */
export const visibleDrawings = (drawings: Drawing[], sourceId: string, time: number) =>
  drawings.filter((d) => d.sourceId === sourceId && time >= d.start - 0.001 && time <= d.end + 0.001)

/** Moves a drawing, keeping it on the frame. */
export function moveDrawing(d: Drawing, dx: number, dy: number): Drawing {
  const xs = d.points.map((p) => p.x), ys = d.points.map((p) => p.y)
  const ddx = clamp(dx, -Math.min(...xs), 1 - Math.max(...xs))
  const ddy = clamp(dy, -Math.min(...ys), 1 - Math.max(...ys))
  return { ...d, points: d.points.map((p) => ({ x: p.x + ddx, y: p.y + ddy })) }
}

/** Bounding box (0–1), padded so thin lines and small labels are easy to tap. */
export function drawingBounds(d: Drawing, pad = 0.03): { x0: number; y0: number; x1: number; y1: number } {
  let pts = d.points
  if ((d.kind === "circle" || d.kind === "spotlight") && pts.length >= 2) {
    const r = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
    pts = [{ x: pts[0].x - r, y: pts[0].y - r }, { x: pts[0].x + r, y: pts[0].y + r }]
  }
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
  const extra = d.kind === "text" || d.kind === "number" ? 0.04 : 0
  return { x0: Math.min(...xs) - pad - extra, y0: Math.min(...ys) - pad - extra, x1: Math.max(...xs) + pad + extra * 3, y1: Math.max(...ys) + pad + extra }
}

/** Distance from a point to a line segment (0–1 units). */
function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy
  const k = l ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l, 0, 1) : 0
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy))
}

/** The top-most visible drawing under a point, if any. */
export function hitDrawing(drawings: Drawing[], p: Point): Drawing | undefined {
  for (let i = drawings.length - 1; i >= 0; i--) {
    if (drawings[i].kind === "link") continue
    const b = drawingBounds(drawings[i])
    if (p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) return drawings[i]
  }
  // Links last (they start on their players, who should win the tap), and
  // only near the line, as their box covers a big area.
  return [...drawings].reverse().find((d) => d.kind === "link" && d.points.length >= 2 && segmentDistance(p, d.points[0], d.points[1]) < 0.025)
}

/** A freeze the playhead has just crossed (from `prev` to `now`), if any. */
export function crossedFreeze(freezes: Freeze[], sourceId: string, prev: number, now: number): Freeze | undefined {
  if (now <= prev || now - prev > 1.5) return undefined // ignore seeks and jumps
  return freezes.find((f) => f.sourceId === sourceId && f.time > prev && f.time <= now)
}

/** Playback speed at `time`: the slow-motion rate inside a slow stretch, else 1. */
export function rateAt(slowMos: SlowMo[], sourceId: string, time: number): number {
  return slowMos.find((s) => s.sourceId === sourceId && time >= s.start && time < s.end)?.rate ?? 1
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
  return { version: ANALYSIS_VERSION, id: uid(), title, sources: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), tags: [], before: 5, after: 5, players: [], halfTime: {}, drawings: [], freezes: [], slowMos: [], playlists: [], observations: "", priorities: [], updatedAt: Date.now() }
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
      drawings: Array.isArray(p.drawings) ? p.drawings.filter((d) => d && Array.isArray(d.points) && d.points.length > 0) : [],
      freezes: Array.isArray(p.freezes) ? p.freezes : [],
      slowMos: Array.isArray(p.slowMos) ? p.slowMos : [],
      observations: typeof p.observations === "string" ? p.observations : "",
      priorities: Array.isArray(p.priorities) ? p.priorities.filter((x) => typeof x === "string") : [],
      playlists: Array.isArray(p.playlists) ? p.playlists.map((l) => ({ ...l, transition: l.transition === "cut" ? "cut" : "fade", titles: l.titles !== false, items: Array.isArray(l.items) ? l.items : [] })) : [],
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

/**
 * Splits a clip into what the video does: play stretches (normal or slow)
 * and freeze holds. Used by the exporter and preview, so both agree.
 */
export function clipPieces(sourceId: string, start: number, end: number, freezes: Freeze[], slowMos: SlowMo[]): Piece[] {
  const cuts = new Set<number>([start, end])
  for (const m of slowMos) if (m.sourceId === sourceId) for (const t of [m.start, m.end]) if (t > start && t < end) cuts.add(t)
  const holds = freezes.filter((f) => f.sourceId === sourceId && f.time >= start && f.time < end && f.seconds > 0)
  for (const f of holds) cuts.add(f.time)
  const times = [...cuts].sort((a, b) => a - b)
  const out: Piece[] = []
  for (let i = 0; i < times.length; i++) {
    const t = times[i]
    for (const f of holds.filter((h) => Math.abs(h.time - t) < 1e-6)) out.push({ kind: "hold", at: t, seconds: f.seconds })
    const next = times[i + 1]
    if (next != null && next - t > 1e-6) out.push({ kind: "play", from: t, to: next, rate: rateAt(slowMos, sourceId, (t + next) / 2) })
  }
  return out
}

/** Length of the pieces in the finished video (seconds). */
export const piecesSeconds = (pieces: Piece[]) => pieces.reduce((s, p) => s + (p.kind === "hold" ? p.seconds : (p.to - p.from) / p.rate), 0)

/** Source-video time shown `t` seconds into the pieces (for drawing visibility). */
export function sourceTimeAt(pieces: Piece[], t: number): number {
  let left = Math.max(0, t)
  for (const p of pieces) {
    const len = p.kind === "hold" ? p.seconds : (p.to - p.from) / p.rate
    if (left < len) return p.kind === "hold" ? p.at : p.from + left * p.rate
    left -= len
  }
  const last = pieces.at(-1)
  return last ? (last.kind === "hold" ? last.at : last.to) : 0
}

export function newPlaylist(name: string, tagIds: string[] = [], titleFor: (id: string) => string = () => ""): Playlist {
  return { id: uid(), name, transition: "fade", titles: true, items: tagIds.map((tagId) => ({ id: uid(), tagId, title: titleFor(tagId), note: "" })) }
}

/** A drawing where it is at `time` (follows its keyframes, if it has any). */
export function drawingAt(d: Drawing, time: number): Drawing {
  const keys = d.keys
  if (!keys?.length) return d
  if (time <= keys[0].t) return { ...d, points: keys[0].points }
  const last = keys[keys.length - 1]
  if (time >= last.t) return { ...d, points: last.points }
  const i = keys.findIndex((k) => k.t > time)
  const k0 = keys[Math.max(0, i - 2)], k1 = keys[i - 1], k2 = keys[i], k3 = keys[Math.min(keys.length - 1, i + 1)]
  const dt = k2.t - k1.t
  const u = (time - k1.t) / dt
  // Smooth curve through the positions (cubic Hermite with tangents from the
  // neighbouring positions and their timing). With two positions it's a
  // straight line; it always passes exactly through every position.
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2
  const slope = (a: number, b: number, ta: number, tb: number) => (tb > ta ? (b - a) / (tb - ta) : 0)
  return {
    ...d,
    points: k1.points.map((p1, j) => {
      const p2 = k2.points[j] ?? p1
      const p0 = k0.points[j] ?? p1, p3 = k3.points[j] ?? p2
      const axis = (c: "x" | "y") => {
        const m1 = k0 === k1 ? slope(p1[c], p2[c], k1.t, k2.t) : slope(p0[c], p2[c], k0.t, k2.t)
        const m2 = k3 === k2 ? slope(p1[c], p2[c], k1.t, k2.t) : slope(p1[c], p3[c], k1.t, k3.t)
        return h00 * p1[c] + h10 * dt * m1 + h01 * p2[c] + h11 * dt * m2
      }
      return clampPoint({ x: axis("x"), y: axis("y") })
    }),
  }
}

/** Keyframes closer than this are the same moment. */
const KEY_SNAP = 0.04

/** Sets the drawing's position at `time` (adds or replaces a keyframe), keeping keys in time order. */
export function setKeyAt(d: Drawing, time: number, points: Point[]): Drawing {
  const keys = (d.keys ?? []).filter((k) => Math.abs(k.t - time) > KEY_SNAP)
  keys.push({ t: time, points: points.map(clampPoint) })
  keys.sort((a, b) => a.t - b.t)
  return { ...d, keys, start: Math.min(d.start, keys[0].t), end: Math.max(d.end, keys[keys.length - 1].t) }
}

/** Removes the keyframe at `time`; with none left, the drawing stops following. */
export function removeKeyAt(d: Drawing, time: number): Drawing {
  const keys = (d.keys ?? []).filter((k) => Math.abs(k.t - time) > KEY_SNAP)
  return keys.length ? { ...d, keys } : { ...d, keys: undefined }
}

/**
 * Tracing: sets the position at `time` and drops older keys passed since the
 * previous trace point `from`, so tracing over a stretch again replaces it.
 */
export function traceKeyAt(d: Drawing, from: number, time: number, points: Point[]): Drawing {
  const keys = d.keys?.filter((k) => !(k.t > from + KEY_SNAP && k.t < time - KEY_SNAP))
  return setKeyAt({ ...d, keys }, time, points)
}

/** Kinds of drawing that mark a player, so a link can join them. */
export const LINKABLE: DrawingKind[] = ["circle", "spotlight", "number"]

/** A line joining two player drawings, shown for as long as either is. */
export function newLink(a: Drawing, b: Drawing, color: string, time: number): Drawing {
  return { ...newDrawing(a.sourceId, "link", [a.points[0], b.points[0]], color, time), links: [a.id, b.id], end: Math.max(a.end, b.end, time + DEFAULT_DRAWING_SECONDS) }
}

/**
 * Places links on the players they join (`drawings` already positioned for
 * the moment). A link whose players aren't both on screen is left out.
 */
export function resolveLinks(drawings: Drawing[]): Drawing[] {
  return drawings.flatMap((d) => {
    if (d.kind !== "link" || !d.links) return [d]
    const a = drawings.find((x) => x.id === d.links![0]), b = drawings.find((x) => x.id === d.links![1])
    return a && b ? [{ ...d, points: [a.points[0], b.points[0]] }] : []
  })
}

/** Removes drawings, and any links that joined them to another player. */
export function withoutDrawings(drawings: Drawing[], ids: Iterable<string>): Drawing[] {
  const gone = new Set(ids)
  return drawings.filter((d) => !gone.has(d.id) && !(d.links && d.links.some((id) => gone.has(id))))
}

export const hasKeyAt = (d: Drawing, time: number) => !!d.keys?.some((k) => Math.abs(k.t - time) <= KEY_SNAP)
