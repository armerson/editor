// Match details another app (e.g. a club website) can send to the Highlights
// workspace: teams, badges, starting XIs, date, competition, sponsors and the
// club colour. Format `quickcut.highlights-context.v1` (docs/INTEGRATIONS.md).
// Everything is optional; only what's sent is changed. "team" is always the
// coach's own side (QuickCut's home side), whether they played home or away.

export type HighlightsSide = {
  name?: string
  /** Badge: data:image/… or https: address. */
  badge?: string
  lineup?: { number?: number | string; name: string }[]
  formation?: string
}

export type HighlightsContext = {
  format?: string
  team?: HighlightsSide
  opponent?: HighlightsSide
  /** yyyy-mm-dd, or display text such as "Sat 6 Dec". */
  date?: string
  competition?: string
  ageGroup?: string
  /** Up to 8 logos for the outro (data:image/… or https:). */
  sponsors?: string[]
  /** Club colour, #rrggbb. */
  accentColor?: string
}

/** What to change in the editor; fields left out stay as they are. */
export type HighlightsPatch = {
  intro: Partial<{ teamName: string; opponent: string; matchDate: string; competition: string; ageGroup: string; homeBadgeUrl: string; awayBadgeUrl: string }>
  scoreboard: Partial<{ homeTeamName: string; awayTeamName: string; accentColor: string }>
  lineups?: Partial<{ enabled: boolean; homeText: string; awayText: string; homeFormation: string; awayFormation: string }>
  sponsorLogoUrls?: string[]
}

const MAX_IMAGE_CHARS = 2_000_000
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")

/** An image address QuickCut will show: an image data: URL (not too big) or https:. */
export function safeImage(v: unknown): string {
  if (typeof v !== "string") return ""
  const s = v.trim()
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(s) && s.length <= MAX_IMAGE_CHARS) return s
  if (/^https:\/\/[^\s"'()<>]+$/i.test(s) && s.length <= 2000) return s
  return ""
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "2026-12-06" → "6 Dec 2026" (QuickCut's date style); other text is kept as typed. */
export function displayDate(v: unknown): string {
  const s = text(v, 40)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return s
  const month = MONTHS[Number(m[2]) - 1]
  return month ? `${Number(m[3])} ${month} ${m[1]}` : s
}

function lineup(side: HighlightsSide | undefined): string {
  if (!side || !Array.isArray(side.lineup)) return ""
  return side.lineup
    .slice(0, 23)
    .map((p) => {
      const name = text(p?.name, 40)
      const num = p?.number != null && /^\d{1,3}$/.test(String(p.number).trim()) ? String(p.number).trim() : ""
      return name ? (num ? `${num} ${name}` : name) : ""
    })
    .filter(Boolean)
    .join("\n")
}

/** Checks a received message's payload; null when it has nothing QuickCut can use. */
export function parseHighlightsContext(raw: unknown): HighlightsPatch | null {
  if (!raw || typeof raw !== "object") return null
  const c = raw as HighlightsContext
  const team = c.team && typeof c.team === "object" ? c.team : undefined
  const opp = c.opponent && typeof c.opponent === "object" ? c.opponent : undefined
  const patch: HighlightsPatch = { intro: {}, scoreboard: {} }

  const teamName = text(team?.name, 60)
  const oppName = text(opp?.name, 60)
  if (teamName) { patch.intro.teamName = teamName; patch.scoreboard.homeTeamName = teamName }
  if (oppName) { patch.intro.opponent = oppName; patch.scoreboard.awayTeamName = oppName }
  const homeBadge = safeImage(team?.badge)
  const awayBadge = safeImage(opp?.badge)
  if (homeBadge) patch.intro.homeBadgeUrl = homeBadge
  if (awayBadge) patch.intro.awayBadgeUrl = awayBadge
  const date = displayDate(c.date)
  if (date) patch.intro.matchDate = date
  const competition = text(c.competition, 60)
  if (competition) patch.intro.competition = competition
  const ageGroup = text(c.ageGroup, 30)
  if (ageGroup) patch.intro.ageGroup = ageGroup
  if (typeof c.accentColor === "string" && /^#[0-9a-f]{6}$/i.test(c.accentColor.trim())) patch.scoreboard.accentColor = c.accentColor.trim()

  const homeText = lineup(team)
  const awayText = lineup(opp)
  if (homeText || awayText) {
    patch.lineups = { enabled: true }
    if (homeText) patch.lineups.homeText = homeText
    if (awayText) patch.lineups.awayText = awayText
    const hf = text(team?.formation, 12)
    const af = text(opp?.formation, 12)
    if (hf) patch.lineups.homeFormation = hf
    if (af) patch.lineups.awayFormation = af
  }

  if (Array.isArray(c.sponsors)) {
    const logos = c.sponsors.map(safeImage).filter(Boolean).slice(0, 8)
    if (logos.length) patch.sponsorLogoUrls = logos
  }

  const changed = Object.keys(patch.intro).length + Object.keys(patch.scoreboard).length + (patch.lineups ? 1 : 0) + (patch.sponsorLogoUrls ? 1 : 0)
  return changed ? patch : null
}

/** One line for the coach saying what arrived. */
export function describePatch(p: HighlightsPatch): string {
  const bits: string[] = []
  if (p.intro.teamName || p.intro.opponent) bits.push("teams")
  if (p.intro.homeBadgeUrl || p.intro.awayBadgeUrl) bits.push("badges")
  if (p.lineups) bits.push("line-ups")
  if (p.intro.matchDate || p.intro.competition) bits.push("match details")
  if (p.sponsorLogoUrls) bits.push("sponsors")
  if (p.scoreboard.accentColor) bits.push("club colour")
  return bits.length > 1 ? `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}` : bits[0] ?? "details"
}
