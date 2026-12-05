// Line-ups and match stats: typing them in, importing them, and saving them.
import type { LineupPlayer, MatchStatRow } from "../../../Renderer/src/types/reel"

export type LineupsState = {
  enabled: boolean
  /** One player per line, e.g. "7 Sam Jones". Lines after the 11th are subs. */
  homeText: string
  awayText: string
  homeFormation: string
  awayFormation: string
  durationSeconds: number
}

export type StatRowState = { label: string; home: string; away: string; unit?: string }

export type StatsState = {
  enabled: boolean
  rows: StatRowState[]
  /** Credit on the card, e.g. "Stats: Veo". */
  source: string
  durationSeconds: number
}

export const DEFAULT_LINEUPS: LineupsState = { enabled: false, homeText: "", awayText: "", homeFormation: "", awayFormation: "", durationSeconds: 6 }

export const DEFAULT_STAT_ROWS: StatRowState[] = [
  { label: "Possession", home: "", away: "", unit: "%" },
  { label: "Shots", home: "", away: "" },
  { label: "Shots on target", home: "", away: "" },
  { label: "Corners", home: "", away: "" },
  { label: "Fouls", home: "", away: "" },
  { label: "Passes", home: "", away: "" },
  { label: "Pass accuracy", home: "", away: "", unit: "%" },
]

export const DEFAULT_STATS: StatsState = { enabled: false, rows: DEFAULT_STAT_ROWS.map((r) => ({ ...r })), source: "", durationSeconds: 7 }

// ── Line-ups ──────────────────────────────────────────────────────────────────

/** "7 Sam Jones", "#7 Sam Jones", "7. Sam Jones", "Sam Jones 7" or just "Sam Jones". */
export function parseLineupText(text: string): LineupPlayer[] {
  const out: LineupPlayer[] = []
  for (const raw of text.split(/\r?\n|;/)) {
    const line = raw.replace(/\s+/g, " ").trim()
    if (!line) continue
    let m = line.match(/^#?(\d{1,3})[.):\-\s]+(.+)$/)
    if (m) { out.push({ number: m[1], name: m[2].trim() }); continue }
    m = line.match(/^(.+?)\s+#?(\d{1,3})$/)
    if (m) { out.push({ number: m[2], name: m[1].trim() }); continue }
    out.push({ name: line })
  }
  return out.slice(0, 25)
}

export const lineupText = (players: LineupPlayer[] | undefined): string =>
  (players ?? []).map((p) => (p.number ? `${p.number} ${p.name}` : p.name)).join("\n")

// ── Stats import ──────────────────────────────────────────────────────────────

type Pair = { own: number; opponent: number }

/** Which Veo report figures go on the card, in order. Several key names are tried for each. */
const VEO_STATS: { label: string; keys: string[]; unit?: string; scale?: "percent" | "km" }[] = [
  { label: "Possession", keys: ["possession"], unit: "%", scale: "percent" },
  { label: "Shots", keys: ["total_shots", "attempts", "shots"] },
  { label: "Shots on target", keys: ["shots_on_target", "attempts_on_target", "on_target"] },
  { label: "Corners", keys: ["corners"] },
  { label: "Free kicks", keys: ["free_kicks"] },
  { label: "Fouls", keys: ["fouls"] },
  { label: "Passes", keys: ["passes"] },
  { label: "Pass accuracy", keys: ["pass_accuracy"], unit: "%", scale: "percent" },
  { label: "Distance", keys: ["distance_total_meters"], unit: "km", scale: "km" },
]

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null)

/** Own/opponent pair from either the Veo tool's summary ({own, opponent}) or Veo's raw report ({full_time: {own, opponent}}). */
function pair(metric: unknown): Pair | null {
  if (!metric || typeof metric !== "object") return null
  const m = metric as Record<string, unknown>
  const src = (m.full_time && typeof m.full_time === "object" ? m.full_time : m) as Record<string, unknown>
  const own = num(src.own)
  const opponent = num(src.opponent)
  return own == null || opponent == null ? null : { own, opponent }
}

/** Every metric in the report's sections, flattened by key (first one found wins). */
function veoMetrics(json: Record<string, unknown>): Map<string, Pair> {
  const root = (json.stats && typeof json.stats === "object" ? json.stats : json) as Record<string, unknown>
  const found = new Map<string, Pair>()
  for (const section of ["overview", "attacking", "defensive", "passing", "physical"]) {
    let block = root[section] as Record<string, unknown> | undefined
    if (!block || typeof block !== "object") continue
    if (block.key_stats && typeof block.key_stats === "object") block = block.key_stats as Record<string, unknown>
    for (const [key, metric] of Object.entries(block)) {
      const p = pair(metric)
      if (p && !found.has(key)) found.set(key, p)
    }
  }
  return found
}

const round1 = (n: number) => Math.round(n * 10) / 10

export type StatsImport = { rows: StatRowState[]; source: string }

/**
 * Reads stats from a file: a Veo match report (as Veo sends it, or as the
 * club's Veo tool summarises it), or QuickCut's own `quickcut.match-stats.v1`
 * ({ rows: [{ label, home, away, unit }] }). Veo's "own" team is your team.
 * Returns null when nothing usable is found.
 */
export function importStats(json: unknown): StatsImport | null {
  if (!json || typeof json !== "object") return null
  const j = json as Record<string, unknown>

  if (Array.isArray(j.rows)) {
    const rows: StatRowState[] = []
    for (const r of j.rows.slice(0, 12)) {
      const rec = (r ?? {}) as Record<string, unknown>
      const home = num(rec.home)
      const away = num(rec.away)
      if (typeof rec.label !== "string" || !rec.label.trim() || home == null || away == null) continue
      rows.push({ label: rec.label.trim().slice(0, 30), home: String(home), away: String(away), ...(typeof rec.unit === "string" && rec.unit ? { unit: rec.unit.slice(0, 4) } : {}) })
    }
    return rows.length ? { rows, source: typeof j.source === "string" ? j.source.slice(0, 40) : "" } : null
  }

  const metrics = veoMetrics(j)
  const rows: StatRowState[] = []
  for (const stat of VEO_STATS) {
    const key = stat.keys.find((k) => metrics.has(k))
    if (!key) continue
    let { own, opponent } = metrics.get(key)!
    // Veo gives some rates as 0–1 and some as 0–100.
    if (stat.scale === "percent" && own <= 1 && opponent <= 1) { own *= 100; opponent *= 100 }
    if (stat.scale === "km") { own /= 1000; opponent /= 1000 }
    rows.push({ label: stat.label, home: String(round1(own)), away: String(round1(opponent)), ...(stat.unit ? { unit: stat.unit } : {}) })
  }
  return rows.length ? { rows, source: "Stats: Veo" } : null
}

// ── Saving ────────────────────────────────────────────────────────────────────

/** The project-file form (what the renderer reads); kept even when turned off so nothing typed is lost. */
export function lineupsForProject(l: LineupsState) {
  return {
    enabled: l.enabled,
    home: parseLineupText(l.homeText),
    away: parseLineupText(l.awayText),
    homeFormation: l.homeFormation.trim(),
    awayFormation: l.awayFormation.trim(),
    durationSeconds: l.durationSeconds,
  }
}

export function statsForProject(s: StatsState) {
  return { enabled: s.enabled, rows: s.rows.map((r) => ({ ...r })), source: s.source.trim(), durationSeconds: s.durationSeconds }
}

/** Back from a saved project (older projects have neither). */
export function lineupsFromProject(raw: unknown): LineupsState {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_LINEUPS }
  const r = raw as Record<string, unknown>
  const str = (v: unknown) => (typeof v === "string" ? v : "")
  return {
    enabled: r.enabled !== false,
    homeText: lineupText(Array.isArray(r.home) ? (r.home as LineupPlayer[]) : []),
    awayText: lineupText(Array.isArray(r.away) ? (r.away as LineupPlayer[]) : []),
    homeFormation: str(r.homeFormation),
    awayFormation: str(r.awayFormation),
    durationSeconds: num(r.durationSeconds) ?? DEFAULT_LINEUPS.durationSeconds,
  }
}

export function statsFromProject(raw: unknown): StatsState {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_STATS, rows: DEFAULT_STAT_ROWS.map((r) => ({ ...r })) }
  const r = raw as Record<string, unknown>
  const rows = Array.isArray(r.rows)
    ? (r.rows as MatchStatRow[]).filter((x) => x && typeof x.label === "string").map((x) => ({ label: x.label, home: x.home == null ? "" : String(x.home), away: x.away == null ? "" : String(x.away), ...(x.unit ? { unit: x.unit } : {}) }))
    : DEFAULT_STAT_ROWS.map((x) => ({ ...x }))
  return {
    enabled: r.enabled !== false,
    rows,
    source: typeof r.source === "string" ? r.source : "",
    durationSeconds: num(r.durationSeconds) ?? DEFAULT_STATS.durationSeconds,
  }
}
