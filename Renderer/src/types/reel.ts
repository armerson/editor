/**
 * Types for highlight reel render data.
 * Designed to match editor export JSON so you can pass your editor output directly.
 */

/** Intro card shown at the start of the reel */
export type IntroCardData = {
  title: string;
  subtitle?: string;
  durationSeconds: number;
  /** Home team badge URL — shown beside the home team name */
  homeBadgeUrl?: string;
  /** Away team badge URL — shown beside the away team name */
  awayBadgeUrl?: string;
  /**
   * Legacy single-badge field — kept for backward compatibility.
   * If set and homeBadgeUrl is absent, this is used as the home badge.
   * @deprecated Use homeBadgeUrl instead.
   */
  imageUrl?: string;
  /** Optional background color hex */
  backgroundColor?: string;
  /** Away team / opponent name — preferred over parsing from subtitle */
  opponent?: string;
  /** Final score string e.g. "2 – 1" */
  score?: string;
  /** Match date string */
  matchDate?: string;
  /** Age group / competition label e.g. "U16 Girls" */
  ageGroup?: string;
  /** Competition / tournament name e.g. "Premier League" or "FA Cup Round 3" */
  competition?: string;
  /** Sponsor logo URL — shown at the bottom of the intro card and as a corner overlay on clips */
  sponsorLogoUrl?: string;
};

/** Role of a clip in the reel */
export type ClipRole = 'normal' | 'intro' | 'outro';

/** A single video clip with optional trim (in seconds) */
export type ClipData = {
  /** Stable ID from the editor project JSON (used to associate goals with clips). */
  id?: string;
  /** URL or path to the video file (staticFile() or full URL) */
  src: string;
  /** Trim start in seconds from the beginning of the source video */
  trimStart?: number;
  /** Trim end in seconds; clip plays from trimStart to trimEnd */
  trimEnd?: number;
  /** Duration to show this clip in the reel (seconds). If omitted, uses (trimEnd - trimStart) or full clip length */
  durationSeconds?: number;
  /** Optional label for timeline / debugging */
  name?: string;
  /**
   * Clip role. 'intro' and 'outro' clips never show scoreboard, scorer text, or
   * receive goal events. Defaults to 'normal' when absent.
   */
  role?: ClipRole;
  /**
   * When true the clip's original audio is silenced in the render,
   * regardless of the global clipAudioOn setting.
   */
  muteAudio?: boolean;
  /** Whether the scoreboard should be visible while this clip plays (defaults to true if undefined). */
  showScoreboard?: boolean;
  /** Label for the current match time/period while this clip plays, e.g. "12'" or "2nd half 34'". */
  minuteMarker?: string;
  /** Whether to show the scorer callout overlay after goals that occur in this clip (defaults to true if undefined). */
  showScorerAfterGoal?: boolean;
  /** Playback speed: 0.5 for slow motion. The clip's reel length is trim / rate. */
  playbackRate?: number;
  /** Set on goal replay segments: the id of the clip being replayed (see lib/replays.ts). */
  replayOf?: string;
  /** Zoom on part of the picture (see lib/clipZoom.ts). */
  zoom?: ClipZoom;
  /** Zoom for this clip's goal replays; without it a replay holds `zoom`. */
  replayZoom?: ClipZoom;
  /** Where the clip sits when the reel's shape crops it (lib/clipFraming.ts). */
  framing?: ClipFraming;
  /** The clip's own width ÷ height, needed to place it by `framing`. */
  sourceAspect?: number;
  /** The clip's own sound, 0–1 (default 1). See lib/clipAudio.ts. */
  volume?: number;
  /** Moments silenced in the clip's sound, e.g. a swear word. */
  mutedMoments?: MutedMoment[];
};

/** 0–1 across (x) and down (y): which part of a cropped clip shows; 0.5 is the middle. */
export type ClipFraming = { x: number; y: number };

/** A silenced stretch of a clip's sound, in seconds of the clip's video. */
export type MutedMoment = { start: number; end: number };

/**
 * Zoom on a clip: scale (1–3) around a point, 0–1 across and down the picture
 * as shown in the reel. "push" starts on the full picture and eases in to the
 * zoom over the clip; otherwise the clip is zoomed throughout.
 */
export type ClipZoom = { scale: number; x: number; y: number; mode?: 'push' };

export type GoalSide = 'home' | 'away';

/** A goal event as authored in the editor project JSON. */
export type GoalEvent = {
  id?: string;
  /** References the clip that contains this goal. */
  clipId: string;
  /** Time (seconds) into the clip where the goal occurs. */
  timeInClip: number;
  side: GoalSide;
  scorerName?: string;
  /** Show a replay of this goal after its clip. */
  replay?: boolean;
};

/** Global music track played across the whole reel */
export type MusicTrackData = {
  /** URL or path to the audio file */
  src: string;
  /** Volume 0–1 */
  volume?: number;
  /** Source-track offset in seconds (skips this many seconds into the audio file before playing) */
  trimStart?: number;
  /** Reel-timeline start in seconds (music begins this many seconds into the reel; default 0) */
  startInReel?: number;
  /** Reel-timeline end in seconds (music stops at this point in the reel; default: end of reel) */
  endInReel?: number;
  /** Seconds over which music fades to silence before endInReel (or end of reel) */
  fadeOutDuration?: number;
  /** If true, play original clip audio (unmute clips). Default false. */
  clipAudioOn?: boolean;
  /** If true, loop the music to fill the reel */
  loop?: boolean;
};

/**
 * Scoreboard look. 'classic' is the original dark box (the default, so older
 * projects render unchanged); 'broadcast' is a TV-style bar with badges and
 * the club colour; 'minimal' is a small pill that covers as little of the
 * pitch as possible (good for vertical video).
 */
export type ScoreboardStyle = 'classic' | 'broadcast' | 'minimal';
export const SCOREBOARD_STYLES: ScoreboardStyle[] = ['classic', 'broadcast', 'minimal'];

/** Scoreboard overlay (e.g. team names, score, clock) */
export type ScoreboardOverlayData = {
  visible?: boolean;
  /** Look of the scoreboard (default 'classic'). */
  style?: ScoreboardStyle;
  /** Club colour (CSS hex), used by the broadcast and minimal styles. */
  accentColor?: string;
  /** Badges shown by the broadcast style (data: or https: addresses). */
  homeBadgeUrl?: string;
  awayBadgeUrl?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  homeScore?: number;
  awayScore?: number;
  /** e.g. "Q3 4:32" or "45'" */
  clockOrPeriod?: string;
  /** Custom label */
  label?: string;
  /** Optional: show a scorer callout when a goal happens. */
  scorerName?: string;
  scorerSide?: GoalSide;
  /** Seconds since the goal while the scorer line flashes "GOAL!" (components/ScorerLabel.tsx). */
  goalFlash?: number;
};

/** Lower-thirds overlay (e.g. player name, title) */
export type LowerThirdsOverlayData = {
  visible?: boolean;
  title?: string;
  subtitle?: string;
  /** Optional image URL */
  imageUrl?: string;
};

/** Outro card shown at the end of the reel */
export type OutroCardData = {
  /** Final score string, e.g. "2 – 1" */
  finalScore?: string;
  /** Up to 8 sponsor logo URLs */
  sponsorLogoUrls?: string[];
  /** Duration in seconds */
  durationSeconds: number;
};

/** One player on the line-ups card. */
export type LineupPlayer = { number?: string; name: string };

/** Line-ups card, shown straight after the intro card. */
export type LineupsCardData = {
  home: LineupPlayer[];
  away: LineupPlayer[];
  /** e.g. "4-4-2", shown under each team name when set. */
  homeFormation?: string;
  awayFormation?: string;
  durationSeconds: number;
};

/** One line of the match stats card; your team is home (left). */
export type MatchStatRow = {
  label: string;
  home: number;
  away: number;
  /** Shown after the number, e.g. "%" or " km". */
  unit?: string;
};

/** Match stats card, shown just before the outro card. */
export type MatchStatsCardData = {
  rows: MatchStatRow[];
  /** Small credit line, e.g. "Stats: Veo". */
  source?: string;
  durationSeconds: number;
};

/** Full highlight reel input — matches editor export shape */
export type HighlightReelData = {
  /**
   * Where the reel is rendered. "browser" (rendering on the user's device with
   * @remotion/web-renderer) uses @remotion/media's Video and Audio; anything
   * else uses OffthreadVideo / Audio as the render server always has.
   */
  mediaMode?: 'server' | 'browser';
  /** Intro card shown first */
  intro: IntroCardData;
  /** Outro card shown last */
  outro?: OutroCardData;
  /** Line-ups card after the intro card (optional). */
  lineups?: LineupsCardData;
  /** Match stats card before the outro card (optional). */
  stats?: MatchStatsCardData;
  /** Background behind the intro, line-ups, stats and outro cards (default: dark). */
  cardBackground?: CardBackgroundData;
  /** Ordered list of video clips */
  clips: ClipData[];
  /** Goal events (used for cumulative scoreboard) */
  goals?: GoalEvent[];
  /** Optional global music track */
  music?: MusicTrackData;
  /** Optional scoreboard overlay (can be shown per-clip later; here we have one global config) */
  scoreboard?: ScoreboardOverlayData;
  /** Optional lower-thirds overlay config */
  lowerThirds?: LowerThirdsOverlayData;
  /** Show "Made with QuickCut" on the outro card. */
  credit?: boolean;
  /** Brighter, richer clips (lib/glowUp.ts). */
  glowUp?: boolean;
  /** Goal replay settings (slow motion by default). */
  replay?: { slowMotion?: boolean; length?: 'short' | 'normal' | 'long' };
  /** Optional FPS override (default 30) */
  fps?: number;
};

/**
 * Background shared by the intro, line-ups, stats and outro cards.
 * 'dark' is the original look; 'colour' is a darkened club-colour gradient;
 * 'photo' is a picture (a ground, a team photo) darkened so text stays readable.
 */
export type CardBackgroundStyle = 'dark' | 'colour' | 'photo';
export type CardBackgroundData = {
  style: CardBackgroundStyle;
  /** #rrggbb, for 'colour'. */
  color?: string;
  /** data:, https: or (on the device) blob: address, for 'photo'. */
  imageUrl?: string;
  /** How much to darken a photo, 0.3–0.9 (default 0.65). */
  dim?: number;
};
