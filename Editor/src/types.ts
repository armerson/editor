import type { CardBackgroundStyle, ClipFraming, ClipZoom, MutedMoment, ScoreboardStyle } from "../../Renderer/src/types/reel"

/** Background behind the intro, line-ups, stats and outro cards. */
export type CardBackgroundState = {
  style: CardBackgroundStyle
  color: string
  /** data: (picked on this device) or https: address; "" when none. */
  imageUrl: string
  dim: number
}
export const DEFAULT_CARD_BACKGROUND: CardBackgroundState = { style: "dark", color: "", imageUrl: "", dim: 0.65 }
// ── Core domain types ─────────────────────────────────────────────────────────

/** Controls whether a clip shows scoreboard/scorer/goal overlay. */
export type ClipRole = "normal" | "intro" | "outro"

export type IntroData = {
  teamName: string
  opponent: string
  matchDate: string
  ageGroup: string
  /** Competition / tournament name, e.g. "Premier League" or "FA Cup" */
  competition: string
  /** Home club badge URL (replaces legacy clubBadgeUrl). */
  homeBadgeUrl: string
  /** Away club badge URL. Optional — may be empty. */
  awayBadgeUrl: string
  durationSeconds: number
}

export type OutroData = {
  enabled: boolean
  /** Final score string shown on outro card, e.g. "2 – 1" */
  finalScore: string
  /** Up to 8 sponsor logo URLs */
  sponsorLogoUrls: string[]
  durationSeconds: number
}

export type ScoreboardData = {
  homeTeamName: string
  awayTeamName: string
  homeScore: number
  awayScore: number
  /** Look of the scoreboard; missing means "classic" (older projects). */
  style?: ScoreboardStyle
  /** Club colour for the broadcast and minimal looks (#rrggbb). */
  accentColor?: string
}

export type GoalEvent = {
  id: string
  clipId: string
  timeInClip: number
  side: "home" | "away"
  scorerName: string
  /** Show a replay of this goal after its clip (see Renderer/src/lib/replays.ts). */
  replay?: boolean
}

/** Runtime clip — may have blob or http URL */
export type Clip = {
  id: string
  name: string
  /** What the editor plays: a local blob: address, or an uploaded https: one. */
  url: string
  /** Uploaded copy for the render server, made only when "Render on server" is used. */
  remoteUrl?: string
  thumbnail: string
  duration: number
  trimStart: number
  trimEnd: number
  showScoreboard: boolean
  minuteMarker: string
  showScorerAfterGoal: boolean
  /** Defaults to "normal". intro/outro clips never show scoreboard, scorer or GOAL button. */
  role?: ClipRole
  /** When true the clip's original audio track is silenced in the final render. */
  muteAudio?: boolean
  /** Zoom on part of the picture (Renderer/src/lib/clipZoom.ts). */
  zoom?: ClipZoom
  /** Zoom for this clip's goal replays; without it a replay holds `zoom`. */
  replayZoom?: ClipZoom
  /** Which part shows when the reel's shape crops the clip; and the clip's width ÷ height. */
  framing?: ClipFraming
  sourceAspect?: number
  /** The clip's own sound 0–1 (default 1), and moments silenced in it. */
  volume?: number
  mutedMoments?: MutedMoment[]
}

/** Output format preset sent to the renderer */
export type AspectRatioPreset = "landscape" | "square" | "vertical"

/** Serialisable project JSON — sent to backend for rendering */
export type ProjectData = {
  version: number
  projectTitle: string
  presetId?: AspectRatioPreset
  clips: Array<{
    id: string
    name: string
    thumbnail?: string
    duration: number
    trimStart: number
    trimEnd: number
    showScoreboard: boolean
    minuteMarker: string
    showScorerAfterGoal: boolean
    /** Defaults to "normal" if absent (backward compat). */
    role?: ClipRole
    /** When true the clip's original audio track is silenced in the final render. */
    muteAudio?: boolean
    zoom?: ClipZoom
    replayZoom?: ClipZoom
    framing?: ClipFraming
    sourceAspect?: number
    volume?: number
    mutedMoments?: MutedMoment[]
    src?: string
  }>
  intro: IntroData
  outro?: OutroData
  scoreboard: ScoreboardData
  goals: GoalEvent[]
  /** Line-ups card (see lib/matchCards.ts lineupsForProject). */
  lineups?: unknown
  /** Match stats card (see lib/matchCards.ts statsForProject). */
  stats?: unknown
  /** Background behind the cards (cardBackgroundFromProject reads it). */
  cardBackground?: unknown
  lowerThird?: {
    defaultShowScoreboard: boolean
    defaultShowScorerAfterGoal: boolean
  }
  music: {
    musicFileName: string
    musicVolume: number
    musicStartInReel: number
    musicStartInTrack: number
    musicEndInReel: number | ""
    fadeOutDuration: number
    clipAudioOn: boolean
    musicUrl?: string
  }
  transitions?: Array<{ type?: string; durationSeconds?: number }>
  /** Goal replays: slow motion unless slowMotion is false. */
  replay?: { slowMotion: boolean; length?: "short" | "normal" | "long" }
  /** "Made with QuickCut" on the outro card. */
  credit?: boolean
  glowUp?: boolean
}

// ── Club profile ──────────────────────────────────────────────────────────────

/** Persistent club identity saved across projects. Match-specific fields (opponent, date, score) are excluded. */
export type ClubProfile = {
  id: string
  name: string
  savedAt: number
  // Intro fields
  teamName: string
  homeBadgeUrl: string
  ageGroup: string
  introDurationSeconds: number
  // Scoreboard
  scoreboardHomeTeamName: string
  scoreboardStyle?: ScoreboardStyle
  scoreboardAccent?: string
  cardBackground?: CardBackgroundState
  // Outro
  outroEnabled: boolean
  sponsorLogoUrls: string[]
  outroDurationSeconds: number
}

// ── Render state ──────────────────────────────────────────────────────────────

export type RenderStatus = "idle" | "submitting" | "queued" | "rendering" | "done" | "error"

export type RenderState = {
  status: RenderStatus
  jobId: string | null
  progress: number
  downloadUrl: string | null
  error: string | null
}
