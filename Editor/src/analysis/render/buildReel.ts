// Turns tagged moments (a playlist, a player's moments, one clip...) into
// the input of the AnalysisReel composition. Pure, so it's tested.
import { clipPieces, piecesSeconds, type AnalysisProject, type Drawing, type Piece, type Tag } from "../model"

export type ReelSegment = {
  id: string
  src: string
  pieces: Piece[]
  /** Seconds of video for this clip (after freezes and slow motion). */
  seconds: number
  drawings: Drawing[]
  title: string
  note: string
  category?: { name: string; color: string }
  commentarySrc?: string
  /** Zoom for the whole clip (video and drawings together). */
  zoom?: { scale: number; x: number; y: number }
}

export type AnalysisReelProps = {
  segments: ReelSegment[]
  /** Seconds of title card before each clip (0 = none). */
  titleSeconds: number
  fade: boolean
  branding?: { name?: string; badge?: string }
  heading?: string
}

export const REEL_FPS = 30
export const TITLE_SECONDS = 2.5
export const FADE_FRAMES = 8

export type ReelItem = { tag: Tag; title?: string; note?: string }

export function buildReel(project: AnalysisProject, items: ReelItem[], opts: {
  srcFor: (sourceId: string) => string | undefined
  commentaryFor?: (tag: Tag) => string | undefined
  titles: boolean
  fade: boolean
  branding?: { name?: string; badge?: string }
  heading?: string
}): { props: AnalysisReelProps; missing: string[] } {
  const missing: string[] = []
  const segments: ReelSegment[] = []
  for (const { tag, title, note } of items) {
    const src = opts.srcFor(tag.sourceId)
    if (!src) { missing.push(tag.sourceId); continue }
    const pieces = clipPieces(tag.sourceId, tag.start, tag.end, project.freezes, project.slowMos)
    const cat = project.categories.find((c) => c.id === tag.categoryId)
    segments.push({
      id: tag.id,
      src,
      pieces,
      seconds: piecesSeconds(pieces),
      drawings: project.drawings.filter((d) => d.sourceId === tag.sourceId && d.end >= tag.start && d.start <= tag.end),
      title: title?.trim() || [cat?.name, tag.players.join(", ")].filter(Boolean).join(" · "),
      note: (note ?? tag.note ?? "").trim(),
      category: cat ? { name: cat.name, color: cat.color } : undefined,
      commentarySrc: opts.commentaryFor?.(tag),
      ...(tag.zoom && tag.zoom.scale > 1.001 ? { zoom: tag.zoom } : {}),
    })
  }
  return { props: { segments, titleSeconds: opts.titles ? TITLE_SECONDS : 0, fade: opts.fade, branding: opts.branding, heading: opts.heading }, missing: [...new Set(missing)] }
}

/** Frames each segment takes (title card + clip). */
export const segmentFrames = (s: ReelSegment, titleSeconds: number) => Math.ceil(titleSeconds * REEL_FPS) + Math.max(1, Math.ceil(s.seconds * REEL_FPS))

export const reelFrames = (p: AnalysisReelProps) => Math.max(1, p.segments.reduce((n, s) => n + segmentFrames(s, p.titleSeconds), 0))
