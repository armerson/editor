// Turning the editor's state into the saved / rendered project JSON, and back.
import { isClipZoomed } from "../../../Renderer/src/lib/clipZoom"
import { cleanFraming, cleanSourceAspect } from "../../../Renderer/src/lib/clipFraming"
import { cleanClipVolume, cleanMutedMoments } from "../../../Renderer/src/lib/clipAudio"
import type { ProjectJson } from "../../../Renderer/src/data/projectAdapter"
import type { AspectRatioPreset, CardBackgroundState, Clip, GoalEvent, IntroData, OutroData, ProjectData, ScoreboardData } from "../types"
import { DEFAULT_CARD_BACKGROUND } from "../types"
import { lineupsForProject, statsForProject, type LineupsState, type StatsState } from "./matchCards"

export const DEFAULT_INTRO: IntroData = {
  teamName: "",
  opponent: "",
  matchDate: "",
  ageGroup: "",
  competition: "",
  homeBadgeUrl: "",
  awayBadgeUrl: "",
  durationSeconds: 3,
}

export const DEFAULT_OUTRO: OutroData = {
  enabled: true,
  finalScore: "",
  sponsorLogoUrls: [],
  durationSeconds: 5,
}

export type MusicState = {
  track: { name: string; url: string } | null
  volume: number
  startInReel: number
  startInTrack: number
  endInReel: number | ""
  fadeOutDuration: number
  clipAudioOn: boolean
}

export type EditorState = {
  projectTitle: string
  aspectRatio: AspectRatioPreset
  clips: Clip[]
  intro: IntroData
  introEnabled: boolean
  outro: OutroData
  scoreboard: ScoreboardData
  goals: GoalEvent[]
  music: MusicState
  /** Goal replays in slow motion (true) or at normal speed. */
  replaySlowMotion: boolean
  replayLength?: "short" | "normal" | "long"
  /** "Made with QuickCut" on the outro card. */
  credit?: boolean
  glowUp?: boolean
  /** Line-ups card after the intro. */
  lineups?: LineupsState
  /** Match stats card before the outro. */
  stats?: StatsState
  /** Background behind the intro, line-ups, stats and outro cards. */
  cardBackground?: CardBackgroundState
}

/**
 * If `url` is a proxy-wrapped URL (e.g. http://localhost:3000/proxy?src=<encoded>),
 * return the direct underlying URL so render payloads never depend on the proxy.
 */
export function unwrapProxyUrl(url: string): string {
  if (!url) return url
  try {
    const u = new URL(url)
    if (u.pathname === "/proxy") {
      const src = u.searchParams.get("src")
      if (src) return decodeURIComponent(src)
    }
  } catch {
    // Not a valid URL
  }
  return url
}

/** Addresses that survive a reload: uploaded (http/https) or embedded (data:). */
export const isLasting = (url: string | undefined | null): url is string =>
  !!url && (url.startsWith("http") || url.startsWith("data:"))

const lasting = (url: string) => (url.startsWith("http") ? unwrapProxyUrl(url) : url)

/** The uploaded address of a clip, if it has one. */
export const remoteOf = (c: Pick<Clip, "url" | "remoteUrl">): string | undefined =>
  c.remoteUrl ?? (c.url.startsWith("http") ? c.url : undefined)

/** The project as saved and as sent to the render server (no session-only blob: addresses). */
export function buildProjectSnapshot(s: EditorState): ProjectData {
  return {
    version: 1,
    projectTitle: s.projectTitle,
    presetId: s.aspectRatio,
    clips: s.clips.map((c) => ({
      id: c.id,
      name: c.name,
      duration: c.duration,
      trimStart: c.trimStart,
      trimEnd: c.trimEnd,
      showScoreboard: c.showScoreboard,
      minuteMarker: c.minuteMarker,
      showScorerAfterGoal: c.showScorerAfterGoal,
      role: c.role ?? "normal",
      muteAudio: c.muteAudio ?? false,
      ...(isClipZoomed(c.zoom) ? { zoom: c.zoom } : {}),
      ...(isClipZoomed(c.replayZoom) ? { replayZoom: c.replayZoom } : {}),
      ...(cleanFraming(c.framing) ? { framing: cleanFraming(c.framing) } : {}),
      ...(cleanSourceAspect(c.sourceAspect) ? { sourceAspect: cleanSourceAspect(c.sourceAspect) } : {}),
      ...(cleanClipVolume(c.volume) !== undefined ? { volume: cleanClipVolume(c.volume) } : {}),
      ...(cleanMutedMoments(c.mutedMoments) ? { mutedMoments: cleanMutedMoments(c.mutedMoments) } : {}),
      ...(remoteOf(c) ? { src: unwrapProxyUrl(remoteOf(c)!) } : {}),
      // Thumbnails are small data URLs, needed in the clip list after a restore.
      ...(c.thumbnail ? { thumbnail: c.thumbnail } : {}),
    })),
    intro: {
      ...s.intro,
      homeBadgeUrl: isLasting(s.intro.homeBadgeUrl) ? lasting(s.intro.homeBadgeUrl) : "",
      awayBadgeUrl: isLasting(s.intro.awayBadgeUrl) ? lasting(s.intro.awayBadgeUrl) : "",
      // durationSeconds: 0 tells the renderer to skip the intro card.
      durationSeconds: s.introEnabled ? s.intro.durationSeconds : 0,
    },
    outro: {
      ...s.outro,
      finalScore: outroScore(s),
      sponsorLogoUrls: s.outro.sponsorLogoUrls.filter(isLasting).map(lasting),
      durationSeconds: s.outro.enabled ? s.outro.durationSeconds : 0,
    },
    scoreboard: { ...s.scoreboard },
    goals: [...s.goals],
    lowerThird: { defaultShowScoreboard: true, defaultShowScorerAfterGoal: true },
    music: {
      musicFileName: s.music.track?.name ?? "",
      musicVolume: s.music.volume,
      musicStartInReel: s.music.startInReel,
      musicStartInTrack: s.music.startInTrack,
      musicEndInReel: s.music.endInReel,
      fadeOutDuration: s.music.fadeOutDuration,
      clipAudioOn: s.music.clipAudioOn,
      ...(s.music.track?.url?.startsWith("http") ? { musicUrl: unwrapProxyUrl(s.music.track.url) } : {}),
    },
    transitions: s.clips.map(() => ({ type: "cut", durationSeconds: 0 })),
    replay: { slowMotion: s.replaySlowMotion, ...(s.replayLength && s.replayLength !== "normal" ? { length: s.replayLength } : {}) },
    credit: s.credit ?? false,
    ...(s.glowUp ? { glowUp: true } : {}),
    ...(s.lineups ? { lineups: lineupsForProject(s.lineups) } : {}),
    ...(s.stats ? { stats: statsForProject(s.stats) } : {}),
    // Saved files keep only lasting addresses (data:/https:), never a blob: one.
    ...cardBackgroundForProject(s.cardBackground, (u) => (isLasting(u) ? lasting(u) : "")),
  }
}

/**
 * The cards' background for the project file, or nothing for the original
 * dark look. `addr` turns the photo's address into the one to save or render.
 */
function cardBackgroundForProject(bg: CardBackgroundState | undefined, addr: (url: string) => string) {
  if (!bg) return {}
  if (bg.style === "colour" && bg.color) return { cardBackground: { style: "colour", color: bg.color } }
  if (bg.style === "photo" && bg.imageUrl) {
    const url = bg.imageUrl.startsWith("data:") || bg.imageUrl.startsWith("http") || bg.imageUrl.startsWith("blob:") ? addr(bg.imageUrl) : ""
    return url ? { cardBackground: { style: "photo", imageUrl: url, dim: bg.dim } } : {}
  }
  return {}
}

/** Editor state from a saved project's cardBackground (older projects: dark). */
export function cardBackgroundFromProject(raw: unknown): CardBackgroundState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const color = typeof r.color === "string" && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : ""
  const imageUrl = typeof r.imageUrl === "string" ? r.imageUrl : ""
  const dim = typeof r.dim === "number" && Number.isFinite(r.dim) ? Math.min(0.9, Math.max(0.3, r.dim)) : DEFAULT_CARD_BACKGROUND.dim
  if (r.style === "colour" && color) return { ...DEFAULT_CARD_BACKGROUND, style: "colour", color }
  if (r.style === "photo" && imageUrl) return { ...DEFAULT_CARD_BACKGROUND, style: "photo", imageUrl, dim }
  return { ...DEFAULT_CARD_BACKGROUND }
}

/**
 * The same project for rendering on this device: local files keep their blob:
 * addresses (nothing is uploaded), uploaded ones their https: ones.
 */
export function buildDeviceProject(s: EditorState): ProjectJson {
  const snap = buildProjectSnapshot(s)
  const local = (url: string) => (url.startsWith("http") ? unwrapProxyUrl(url) : url)
  const byId = new Map(s.clips.map((c) => [c.id, c.url]))
  return {
    ...snap,
    clips: snap.clips.map((c) => {
      const url = byId.get(c.id) ?? ""
      return { ...c, src: url ? local(url) : undefined }
    }),
    intro: {
      ...snap.intro,
      homeBadgeUrl: s.intro.homeBadgeUrl ? local(s.intro.homeBadgeUrl) : "",
      awayBadgeUrl: s.intro.awayBadgeUrl ? local(s.intro.awayBadgeUrl) : "",
    },
    outro: { ...snap.outro, sponsorLogoUrls: s.outro.sponsorLogoUrls.filter(Boolean).map(local) },
    music: { ...snap.music, ...(s.music.track?.url ? { musicUrl: local(s.music.track.url) } : {}) },
    ...cardBackgroundForProject(s.cardBackground, local),
  } as unknown as ProjectJson
}

/** Parses saved project JSON; null when it isn't a project. */
export function parseProject(raw: string | null): ProjectData | null {
  if (!raw) return null
  try {
    const project = JSON.parse(raw) as ProjectData
    return project?.version && Array.isArray(project.clips) ? project : null
  } catch {
    return null
  }
}

/** A file name from the project title. */
export function safeFileName(title: string, fallback = "highlight"): string {
  return title.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-") || fallback
}

/** "Home 2 - 1 Away" from the start score plus the recorded goals. */
export function finalScore(scoreboard: ScoreboardData, goals: GoalEvent[]): { home: number; away: number } {
  return {
    home: scoreboard.homeScore + goals.filter((g) => g.side === "home").length,
    away: scoreboard.awayScore + goals.filter((g) => g.side === "away").length,
  }
}

/**
 * The outro's score: what the user typed, or else the score from the marked
 * goals (only when there are goals or both teams are named).
 */
export function outroScore(s: Pick<EditorState, "outro" | "scoreboard" | "goals">): string {
  if (s.outro.finalScore.trim()) return s.outro.finalScore
  const named = !!(s.scoreboard.homeTeamName.trim() && s.scoreboard.awayTeamName.trim())
  if (!named && s.goals.length === 0) return ""
  const { home, away } = finalScore(s.scoreboard, s.goals)
  return `${home} – ${away}`
}

export function shareCaption(s: Pick<EditorState, "scoreboard" | "goals" | "projectTitle">): string {
  const { home, away } = finalScore(s.scoreboard, s.goals)
  return s.scoreboard.homeTeamName && s.scoreboard.awayTeamName
    ? `${s.scoreboard.homeTeamName} ${home} - ${away} ${s.scoreboard.awayTeamName}`
    : s.projectTitle
}
