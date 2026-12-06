import { z } from "zod"

export const ProjectSchema = z.object({
  version: z.number(),
  projectTitle: z.string(),
  presetId: z.enum(["landscape", "square", "vertical"]).optional(),
  clips: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        duration: z.number(),
        trimStart: z.number(),
        trimEnd: z.number(),
        showScoreboard: z.boolean(),
        minuteMarker: z.string(),
        showScorerAfterGoal: z.boolean(),
        /** "normal" if absent — backward compat */
        role: z.enum(["normal", "intro", "outro"]).optional(),
        /** When true the clip's original audio is silenced in the render. */
        muteAudio: z.boolean().optional(),
        /** Zoom on part of the picture: scale 1–3 around a point (0–1). */
        zoom: z
          .object({
            scale: z.number().min(1).max(3),
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
            mode: z.literal("push").optional(),
          })
          .optional(),
        /** Zoom for this clip's goal replays (same shape as zoom). */
        replayZoom: z
          .object({
            scale: z.number().min(1).max(3),
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
            mode: z.literal("push").optional(),
          })
          .optional(),
        /** Which part of a cropped clip shows (0–1), and the clip's width ÷ height. */
        framing: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
        sourceAspect: z.number().positive().max(10).optional(),
        /** The clip's own sound 0–1, and moments silenced (seconds in its video). */
        volume: z.number().min(0).max(1).optional(),
        mutedMoments: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) })).max(50).optional(),
        src: z.string().url().optional(),
        thumbnail: z.string().url().optional(),
      })
    )
    .min(1),
  intro: z.object({
    teamName: z.string(),
    opponent: z.string(),
    score: z.string().optional(),
    matchDate: z.string(),
    ageGroup: z.string(),
    /** Competition / tournament name, e.g. "Premier League". */
    competition: z.string().optional(),
    /** Sponsor logo URL — legacy field, kept for backward compat. */
    sponsorLogoUrl: z.string().optional(),
    /** Legacy single-badge field — kept for backward compat. Renderer should prefer homeBadgeUrl. */
    clubBadgeUrl: z.string().optional(),
    /** Home club badge (new). Takes precedence over clubBadgeUrl. */
    homeBadgeUrl: z.string().optional(),
    /** Away club badge (new). May be absent. */
    awayBadgeUrl: z.string().optional(),
    durationSeconds: z.number(),
  }),
  outro: z.object({
    enabled: z.boolean().optional(),
    finalScore: z.string().optional(),
    sponsorLogoUrls: z.array(z.string()).optional(),
    durationSeconds: z.number(),
  }).optional(),
  scoreboard: z.object({
    homeTeamName: z.string(),
    awayTeamName: z.string(),
    homeScore: z.number(),
    awayScore: z.number(),
    /** Scoreboard look; the renderer checks the value. */
    style: z.string().max(20).optional(),
    accentColor: z.string().max(20).optional(),
  }),
  goals: z.array(
    z.object({
      id: z.string(),
      clipId: z.string(),
      timeInClip: z.number(),
      side: z.enum(["home", "away"]),
      scorerName: z.string(),
      replay: z.boolean().optional(),
    })
  ),
  music: z.object({
    musicFileName: z.string(),
    musicVolume: z.number(),
    musicStartInReel: z.number(),
    musicStartInTrack: z.number(),
    musicEndInReel: z.union([z.number(), z.literal("")]),
    fadeOutDuration: z.number(),
    clipAudioOn: z.boolean(),
    musicUrl: z.string().url().optional(),
  }),
  lowerThird: z
    .object({
      defaultShowScoreboard: z.boolean().optional(),
      defaultShowScorerAfterGoal: z.boolean().optional(),
    })
    .optional(),
  // Zod drops keys it doesn't list, so everything the renderer reads must be
  // here or a server render silently loses it. The renderer's projectAdapter
  // checks and limits the contents of these.
  replay: z.object({ slowMotion: z.boolean().optional(), length: z.enum(["short", "normal", "long"]).optional() }).optional(),
  credit: z.boolean().optional(),
  glowUp: z.boolean().optional(),
  /** Line-ups card (parseLineups in Renderer/src/data/projectAdapter.ts). */
  lineups: z.unknown().optional(),
  /** Match stats card (parseStats in Renderer/src/data/projectAdapter.ts). */
  stats: z.unknown().optional(),
  /** Cards' background (parseCardBackground in Renderer/src/data/projectAdapter.ts). */
  cardBackground: z.unknown().optional(),
})

export type Project = z.infer<typeof ProjectSchema>
