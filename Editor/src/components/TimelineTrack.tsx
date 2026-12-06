import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import type { DragEndEvent } from "@dnd-kit/core"
import {
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Fragment, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react"
import type { Clip, ClipRole, GoalEvent } from "../types"

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

// ── Drag handle icon ──────────────────────────────────────────────────────────

function GripIcon() {
  return (
    <svg
      className="h-3 w-3 shrink-0 text-neutral-500"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden
    >
      <circle cx="5" cy="4" r="1.2" />
      <circle cx="5" cy="8" r="1.2" />
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="11" cy="4" r="1.2" />
      <circle cx="11" cy="8" r="1.2" />
      <circle cx="11" cy="12" r="1.2" />
    </svg>
  )
}

// ── Single sortable clip cell ─────────────────────────────────────────────────

const ROLE_BADGE: Record<Exclude<ClipRole, "normal">, { label: string; cls: string }> = {
  intro: { label: "IN", cls: "bg-blue-500/80 text-white" },
  outro: { label: "OUT", cls: "bg-purple-500/80 text-white" },
}

// ── Snapping ──────────────────────────────────────────────────────────────────

/** Seconds within which a dragged trim handle will snap to a target value. */
const SNAP_THRESHOLD_S = 0.3

function snapToTargets(value: number, targets: number[]): number {
  for (const t of targets) {
    if (Math.abs(value - t) <= SNAP_THRESHOLD_S) return t
  }
  return value
}

// ── Trim handle ───────────────────────────────────────────────────────────────

type TrimHandleProps = {
  side: "left" | "right"
  clip: Clip
  pxPerSec: number
  /** Goal times (in clip seconds) used as extra snap targets. */
  goalTimesInClip: number[]
  onTrim: (clipId: string, trimStart: number, trimEnd: number) => void
  /** While dragging: show this time of the clip's video in the player. */
  onPreview?: (clipId: string, time: number) => void
  /** The handle was grabbed: select this clip. */
  onGrab?: (clipId: string) => void
}

const trimClock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`

// The handle follows the finger and shows the time; the player shows that
// frame; the trim is applied on release (changing it live re-laid the
// timeline under the finger, so the left handle seemed not to move).
function TrimHandle({ side, clip, pxPerSec, goalTimesInClip, onTrim, onPreview, onGrab }: TrimHandleProps) {
  const dragRef = useRef<{ startX: number; startTrim: number; value: number } | null>(null)
  const frame = useRef(0)
  const [live, setLive] = useState<{ offset: number; time: number } | null>(null)

  const valueAt = (clientX: number) => {
    const d = dragRef.current!
    const raw = d.startTrim + (clientX - d.startX) / pxPerSec
    if (side === "left") return Math.max(0, Math.min(snapToTargets(raw, [0, ...goalTimesInClip]), clip.trimEnd - 0.5))
    return Math.max(clip.trimStart + 0.5, Math.min(clip.duration, snapToTargets(raw, [clip.duration, ...goalTimesInClip])))
  }

  return (
    <div
      style={{ touchAction: "none", transform: live ? `translateX(${live.offset}px)` : undefined }}
      className={`absolute top-0 bottom-0 z-20 flex w-4 items-center justify-center [@media(pointer:coarse)]:w-7 ${
        side === "left" ? "left-0" : "right-0"
      } cursor-ew-resize`}
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        const startTrim = side === "left" ? clip.trimStart : clip.trimEnd
        dragRef.current = { startX: e.clientX, startTrim, value: startTrim }
        setLive({ offset: 0, time: startTrim })
        onGrab?.(clip.id)
        onPreview?.(clip.id, startTrim)
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return
        const clientX = e.clientX
        // At most one update per screen frame keeps dragging smooth on phones.
        cancelAnimationFrame(frame.current)
        frame.current = requestAnimationFrame(() => {
          const d = dragRef.current
          if (!d) return
          const value = valueAt(clientX)
          d.value = value
          setLive({ offset: (value - d.startTrim) * pxPerSec, time: value })
          onPreview?.(clip.id, value)
        })
      }}
      onPointerUp={(e) => {
        const d = dragRef.current
        dragRef.current = null
        cancelAnimationFrame(frame.current)
        e.currentTarget.releasePointerCapture(e.pointerId)
        setLive(null)
        if (d && Math.abs(d.value - d.startTrim) > 0.001) {
          if (side === "left") onTrim(clip.id, d.value, clip.trimEnd)
          else onTrim(clip.id, clip.trimStart, d.value)
        }
      }}
      onPointerCancel={() => { dragRef.current = null; setLive(null) }}
      // Reordering listens for mouse and touch presses (not pointer ones), so
      // stop those too, or a trim drag also drags the whole clip.
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className={`h-3/4 rounded-full border border-black/40 shadow ${live ? "w-1.5 bg-yellow-300" : "w-1 bg-yellow-400/90"}`} />
      {live && (
        <span className={`pointer-events-none absolute top-0.5 whitespace-nowrap rounded bg-black/85 px-1 text-[10px] font-bold tabular-nums text-yellow-300 ${side === "left" ? "left-0" : "right-0"}`}>
          {trimClock(live.time)}
        </span>
      )}
    </div>
  )
}

// ── Single sortable clip cell ─────────────────────────────────────────────────

type ClipCellProps = {
  clip: Clip
  isSelected: boolean
  hasGoals: boolean
  widthPx: number
  pxPerSec: number
  goalTimesInClip: number[]
  /** Where the clip sits in the reel, for tap-to-jump. */
  reelStart?: number
  onSelect: (id: string) => void
  onTrim: (clipId: string, trimStart: number, trimEnd: number) => void
  onTrimPreview?: (clipId: string, time: number) => void
}

function ClipCell({ clip, isSelected, hasGoals, widthPx, pxPerSec, goalTimesInClip, reelStart, onSelect, onTrim, onTrimPreview }: ClipCellProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: clip.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    width: widthPx,
    minWidth: Math.min(56, widthPx),
    opacity: isDragging ? 0.5 : 1,
  }

  const trimmedDuration = clip.trimEnd - clip.trimStart

  return (
    <button
      ref={setNodeRef}
      style={style}
      type="button"
      onClick={(e) => { e.stopPropagation(); onSelect(clip.id) }}
      className={`group relative flex shrink-0 flex-col overflow-hidden rounded-lg border transition-colors ${
        isSelected
          ? "border-yellow-500 ring-1 ring-yellow-500/40"
          : "border-neutral-700 hover:border-neutral-500"
      } bg-neutral-900`}
      {...attributes}
      {...listeners}
      {...seekAttrs(reelStart, trimmedDuration)}
    >
      {/* Role badge (intro / outro only) */}
      {clip.role && clip.role !== "normal" && ROLE_BADGE[clip.role] && (
        <span
          className={`absolute left-1 top-1 z-10 rounded px-1 text-[8px] font-bold leading-none ${ROLE_BADGE[clip.role].cls}`}
        >
          {ROLE_BADGE[clip.role].label}
        </span>
      )}

      {/* Thumbnail */}
      <div className="relative h-8 w-full overflow-hidden bg-neutral-800">
        {clip.thumbnail ? (
          <div role="img" aria-label={clip.name} className="h-full w-full"
            style={{ backgroundImage: `url(${clip.thumbnail})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }} />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <svg className="h-5 w-5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
            </svg>
          </div>
        )}
        {/* Upload-status indicator: orange dot if no src http URL */}
        {!clip.url.startsWith("http") && (
          <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-orange-400 ring-1 ring-neutral-900" title="Not yet uploaded" />
        )}
      </div>

      {/* Label row */}
      <div className="flex items-center justify-between gap-1 px-1.5 py-1">
        <div className="flex min-w-0 items-center gap-1">
          <GripIcon />
          <span className="truncate text-[10px] font-medium text-neutral-300">{clip.name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1 text-[10px] tabular-nums text-neutral-500">
          {hasGoals && <span title="Has goals">⚽</span>}
          {formatTime(trimmedDuration)}
        </div>
      </div>

      {/* Trim handles — only visible on hover/selection */}
      <TrimHandle side="left" clip={clip} pxPerSec={pxPerSec} goalTimesInClip={goalTimesInClip} onTrim={onTrim} onPreview={onTrimPreview} onGrab={onSelect} />
      <TrimHandle side="right" clip={clip} pxPerSec={pxPerSec} goalTimesInClip={goalTimesInClip} onTrim={onTrim} onPreview={onTrimPreview} onGrab={onSelect} />
    </button>
  )
}

// ── Timeline track ────────────────────────────────────────────────────────────

type GoalMarker = GoalEvent & { reelTimeSec: number }

function buildGoalMarkers(
  goals: GoalEvent[],
  clips: Clip[],
  introDurationSeconds: number
): GoalMarker[] {
  let clipStart = introDurationSeconds
  const clipStartTimes: Map<string, { start: number; trimStart: number }> = new Map()

  for (const clip of clips) {
    clipStartTimes.set(clip.id, { start: clipStart, trimStart: clip.trimStart })
    clipStart += Math.max(0, clip.trimEnd - clip.trimStart)
  }

  return goals.flatMap((g) => {
    const info = clipStartTimes.get(g.clipId)
    if (!info) return []
    const reelTimeSec = info.start + (g.timeInClip - info.trimStart)
    return [{ ...g, reelTimeSec }]
  })
}

// ── Intro duration handle ─────────────────────────────────────────────────────

type IntroTrimHandleProps = {
  introDurationSeconds: number
  pxPerSec: number
  onTrimIntro: (newDuration: number) => void
}

function IntroTrimHandle({ introDurationSeconds, pxPerSec, onTrimIntro }: IntroTrimHandleProps) {
  const dragRef = useRef<{ startX: number; startDuration: number } | null>(null)

  return (
    <div
      className="absolute top-0 bottom-0 right-0 z-20 flex w-2.5 items-center justify-center cursor-ew-resize"
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = { startX: e.clientX, startDuration: introDurationSeconds }
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return
        const dSec = (e.clientX - dragRef.current.startX) / pxPerSec
        const clamped = Math.max(1, Math.min(10, dragRef.current.startDuration + dSec))
        onTrimIntro(clamped)
      }}
      onPointerUp={(e) => {
        dragRef.current = null
        e.currentTarget.releasePointerCapture(e.pointerId)
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="h-full w-0.5 rounded-full bg-yellow-400/80" />
    </div>
  )
}

// ── Outro duration handle ─────────────────────────────────────────────────────

type OutroTrimHandleProps = {
  outroDurationSeconds: number
  pxPerSec: number
  onTrimOutro: (newDuration: number) => void
}

function OutroTrimHandle({ outroDurationSeconds, pxPerSec, onTrimOutro }: OutroTrimHandleProps) {
  const dragRef = useRef<{ startX: number; startDuration: number } | null>(null)

  return (
    <div
      className="absolute top-0 bottom-0 left-0 z-20 flex w-2.5 items-center justify-center cursor-ew-resize"
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = { startX: e.clientX, startDuration: outroDurationSeconds }
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return
        const dSec = (e.clientX - dragRef.current.startX) / pxPerSec
        // Dragging left expands (negative dSec = larger duration), dragging right shrinks
        const clamped = Math.max(2, Math.min(20, dragRef.current.startDuration - dSec))
        onTrimOutro(clamped)
      }}
      onPointerUp={(e) => {
        dragRef.current = null
        e.currentTarget.releasePointerCapture(e.pointerId)
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="h-full w-0.5 rounded-full bg-yellow-400/80" />
    </div>
  )
}

// ── Timeline track props ──────────────────────────────────────────────────────

type Props = {
  clips: Clip[]
  goals: GoalEvent[]
  selectedClipId: string | null
  introSelected: boolean
  outroSelected: boolean
  currentReelTime: number
  introDurationSeconds: number
  outroDurationSeconds: number
  onSelectClip: (id: string) => void
  onSelectIntro: () => void
  onSelectOutro: () => void
  onTrimIntro: (newDuration: number) => void
  onTrimOutro: (newDuration: number) => void
  onReorder: (from: number, to: number) => void
  onTrimClip: (clipId: string, trimStart: number, trimEnd: number) => void
  /** While a trim handle is dragged: show that time of the clip in the player. */
  onTrimPreview?: (clipId: string, time: number) => void
  /** If provided, clicking the timeline background at a time position opens the
   *  goal dialog at that reel position. */
  onAddGoalAtReelTime?: (reelTimeSec: number) => void
  /** Reel start time of each clip (from lib/reelPlan), so markers match playback. */
  clipStarts?: Map<string, number>
  /** Seconds of goal replays shown after each clip. */
  replaySecondsByClip?: Map<string, number>
  /** Whole reel length including replays. */
  totalDuration?: number
  /** The reel is playing: a tap anywhere jumps playback there (rather than stopping to edit). */
  playing?: boolean
  /** Play the reel from this point (seconds). The time ruler calls it at any time. */
  onSeekReel?: (reelTimeSec: number) => void
}

/** The reel time under a tap: the tapped segment's start plus how far across it. */
function seekTimeAt(e: ReactMouseEvent): number | null {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-seek-start]")
  if (!el) return null
  const r = el.getBoundingClientRect()
  const f = r.width > 0 ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0
  return Number(el.dataset.seekStart) + f * Number(el.dataset.seekLen)
}

/** Marks a segment of the strip with where it sits in the reel, for tap-to-jump. */
const seekAttrs = (start: number | undefined, len: number) =>
  start == null ? {} : { "data-seek-start": start.toFixed(3), "data-seek-len": Math.max(0, len).toFixed(3) }

const MAX_TIMELINE_PX = 12000

export function TimelineTrack({
  clips,
  goals,
  selectedClipId,
  introSelected,
  outroSelected,
  currentReelTime,
  introDurationSeconds,
  outroDurationSeconds,
  onSelectClip,
  onSelectIntro,
  onSelectOutro,
  onTrimIntro,
  onTrimOutro,
  onReorder,
  onTrimClip,
  onTrimPreview,
  onAddGoalAtReelTime,
  clipStarts,
  replaySecondsByClip,
  totalDuration,
  playing = false,
  onSeekReel,
}: Props) {
  // Fits the whole reel by default; "Zoom in" shows about 12 s across for fine trimming.
  const [zoomed, setZoomed] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [viewWidth, setViewWidth] = useState(640)
  const hasClips = clips.length > 0
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setViewWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasClips])

  const sensors = useSensors(
    // Mouse: drag after 8 px. Touch: a swipe scrolls the timeline; press and
    // hold about a third of a second to pick a clip up and reorder it.
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } })
  )

  // Map clipId → goal times (in clip seconds) for snapping and ClipCell badge
  const goalTimesByClip = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const g of goals) {
      const existing = m.get(g.clipId) ?? []
      existing.push(g.timeInClip)
      m.set(g.clipId, existing)
    }
    return m
  }, [goals])

  // Split clips by role for display ordering
  const introRoleClips = clips.filter((c) => c.role === 'intro')
  const normalClips = clips.filter((c) => !c.role || c.role === 'normal')
  const outroRoleClips = clips.filter((c) => c.role === 'outro')

  const introDuration = introDurationSeconds
  const outroDuration = outroDurationSeconds
  const clipsTrimmedDuration = clips.reduce(
    (s, c) => s + Math.max(0, c.trimEnd - c.trimStart),
    0
  )
  const totalReelDuration = totalDuration ?? introDuration + clipsTrimmedDuration + outroDuration
  // Keep the strip a size phones can scroll smoothly (long Veo clips get very wide).
  const reelSeconds = Math.max(1, totalReelDuration)
  const fitPxPerSec = Math.max(1, (viewWidth - 4) / reelSeconds)
  const effectivePxPerSec = zoomed
    ? Math.min(Math.max(fitPxPerSec * 2, viewWidth / 12), Math.max(fitPxPerSec, MAX_TIMELINE_PX / reelSeconds))
    : fitPxPerSec
  // Zooming in jumps to the selected clip.
  const selectedStart = selectedClipId ? clipStarts?.get(selectedClipId) : undefined
  useEffect(() => {
    if (zoomed && selectedStart != null && scrollRef.current) scrollRef.current.scrollLeft = Math.max(0, selectedStart * effectivePxPerSec - 24)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomed])
  const timelineWidthPx = Math.max(totalReelDuration * effectivePxPerSec, 320)
  // Where the intro and outro cards sit in the reel (for tap-to-jump).
  const lastIntroClip = introRoleClips[introRoleClips.length - 1]
  const introCardStart = lastIntroClip ? (clipStarts?.get(lastIntroClip.id) ?? 0) + (lastIntroClip.trimEnd - lastIntroClip.trimStart) : 0
  const firstOutroStart = outroRoleClips[0] ? clipStarts?.get(outroRoleClips[0].id) : undefined
  const outroCardStart = (firstOutroStart ?? totalReelDuration) - outroDuration

  const goalMarkers = clipStarts
    ? goals.flatMap((g) => {
        const start = clipStarts.get(g.clipId)
        const clip = clips.find((c) => c.id === g.clipId)
        return start == null || !clip ? [] : [{ ...g, reelTimeSec: start + (g.timeInClip - clip.trimStart) }]
      })
    : buildGoalMarkers(goals, clips, introDuration)

  // Time ruler ticks
  const step = totalReelDuration <= 15 ? 2 : totalReelDuration <= 45 ? 5 : 10
  const ticks: number[] = []
  for (let t = 0; t <= Math.ceil(totalReelDuration); t += step) ticks.push(t)

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    // Find indices within normalClips, then map to full clips array index
    const oldNormalIndex = normalClips.findIndex((c) => c.id === active.id)
    const newNormalIndex = normalClips.findIndex((c) => c.id === over.id)
    if (oldNormalIndex !== -1 && newNormalIndex !== -1) {
      const oldIndex = clips.findIndex((c) => c.id === active.id)
      const newIndex = clips.findIndex((c) => c.id === over.id)
      if (oldIndex !== -1 && newIndex !== -1) onReorder(oldIndex, newIndex)
    }
  }

  if (clips.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-700 bg-neutral-900 p-4 text-sm text-neutral-400">
        Your uploaded clips will appear here.
      </div>
    )
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-neutral-500">
          {onSeekReel ? (playing ? "Tap the timeline to jump to any point" : "Tap the time bar to play from there") : ""}
        </span>
        <button type="button" onClick={() => setZoomed((z) => !z)}
          className="rounded-md border border-neutral-700 px-2 py-0.5 text-[11px] text-neutral-300 hover:bg-neutral-800">
          {zoomed ? "Show whole reel" : "Zoom in to trim"}
        </button>
      </div>

      <div ref={scrollRef} className="overflow-x-auto overscroll-x-contain pb-2" style={{ touchAction: "pan-x pan-y" }}>
      <div
        className={`relative${onAddGoalAtReelTime ? " cursor-crosshair" : ""}`}
        style={{ width: timelineWidthPx, minWidth: "100%" }}
        onClickCapture={(e) => {
          // While the reel plays, a tap jumps there instead of stopping to edit.
          if (!playing || !onSeekReel) return
          const t = seekTimeAt(e)
          if (t == null) return
          e.stopPropagation(); e.preventDefault()
          onSeekReel(t)
        }}
        onClick={(e) => {
          if (!onAddGoalAtReelTime || totalReelDuration <= 0) return
          const rect = e.currentTarget.getBoundingClientRect()
          const offsetX = e.clientX - rect.left
          const reelTimeSec = (offsetX / timelineWidthPx) * totalReelDuration
          onAddGoalAtReelTime(Math.max(0, Math.min(reelTimeSec, totalReelDuration)))
        }}
      >
        {/* Time ruler: tap to play the reel from there */}
        <div className={`relative mb-1 h-6 border-b border-neutral-700 bg-neutral-950${onSeekReel ? " cursor-pointer hover:bg-neutral-900" : ""}`}
          title={onSeekReel ? "Tap to play the reel from here" : undefined}
          {...seekAttrs(onSeekReel ? 0 : undefined, totalReelDuration)}
          onClick={(e) => {
            if (!onSeekReel) return
            e.stopPropagation()
            const t = seekTimeAt(e)
            if (t != null) onSeekReel(t)
          }}>
          {ticks.map((t) => (
            <div
              key={t}
              className="absolute bottom-0 flex flex-col items-start"
              style={{ left: (t / totalReelDuration) * timelineWidthPx }}
            >
              <span className="pl-0.5 text-[10px] text-neutral-500">{formatTime(t)}</span>
              <div className="h-1.5 w-px bg-neutral-600" />
            </div>
          ))}
        </div>

        {/* Segments row */}
        <div className="relative flex gap-px">
          {/* Non-DnD intro-role clips (before intro block) */}
          {introRoleClips.map((clip) => {
            const trimmedDuration = Math.max(0, clip.trimEnd - clip.trimStart)
            const widthPx =
              totalReelDuration > 0
                ? Math.max(56, (trimmedDuration / totalReelDuration) * timelineWidthPx)
                : 80
            const hasGoals = goals.some((g) => g.clipId === clip.id)
            return (
              <button
                key={clip.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectClip(clip.id) }}
                {...seekAttrs(clipStarts?.get(clip.id), trimmedDuration)}
                style={{ width: widthPx, minWidth: Math.min(56, widthPx) }}
                className={`group relative flex shrink-0 flex-col overflow-hidden rounded-lg border transition-colors ${
                  selectedClipId === clip.id
                    ? "border-yellow-500 ring-1 ring-yellow-500/40"
                    : "border-neutral-700 hover:border-neutral-500"
                } bg-neutral-900`}
              >
                {ROLE_BADGE['intro'] && (
                  <span className={`absolute left-1 top-1 z-10 rounded px-1 text-[8px] font-bold leading-none ${ROLE_BADGE['intro'].cls}`}>
                    {ROLE_BADGE['intro'].label}
                  </span>
                )}
                <div className="relative h-8 w-full overflow-hidden bg-neutral-800">
                  {clip.thumbnail ? (
                    <div role="img" aria-label={clip.name} className="h-full w-full" style={{ backgroundImage: `url(${clip.thumbnail})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }} />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <svg className="h-5 w-5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1 px-1.5 py-1">
                  <span className="truncate text-[10px] font-medium text-neutral-300">{clip.name}</span>
                  <div className="flex shrink-0 items-center gap-1 text-[10px] tabular-nums text-neutral-500">
                    {hasGoals && <span title="Has goals">⚽</span>}
                    {(trimmedDuration / 60 >= 1 ? Math.floor(trimmedDuration / 60) + ":" : "") + Math.floor(trimmedDuration % 60).toString().padStart(2, "0")}
                  </div>
                </div>
              </button>
            )
          })}

          {/* Intro block */}
          {introDuration > 0 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onSelectIntro() }}
              {...seekAttrs(introCardStart, introDuration)}
              className={`group relative flex shrink-0 flex-col overflow-hidden rounded-lg border transition-colors ${
                introSelected
                  ? "border-yellow-500 ring-1 ring-yellow-500/40"
                  : "border-blue-800 hover:border-blue-600"
              } bg-blue-950/60`}
              style={{ width: Math.max(32, (introDuration / totalReelDuration) * timelineWidthPx) }}
            >
              <div className="flex h-8 w-full items-center justify-center bg-blue-900/30">
                <span className="text-[10px] font-bold tracking-wide text-blue-300">INTRO</span>
              </div>
              <div className="flex items-center justify-center px-1.5 py-1">
                <span className="text-[10px] tabular-nums text-blue-400">{introDuration.toFixed(1)}s</span>
              </div>
              <IntroTrimHandle
                introDurationSeconds={introDuration}
                pxPerSec={effectivePxPerSec}
                onTrimIntro={onTrimIntro}
              />
            </button>
          )}

          {/* Sortable normal clips */}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={normalClips.map((c) => c.id)}
              strategy={horizontalListSortingStrategy}
            >
              <div className="flex gap-px">
                {normalClips.map((clip) => {
                  const trimmedDuration = Math.max(0, clip.trimEnd - clip.trimStart)
                  const widthPx =
                    totalReelDuration > 0
                      ? Math.max(56, (trimmedDuration / totalReelDuration) * timelineWidthPx)
                      : 80
                  const hasGoals = goals.some((g) => g.clipId === clip.id)
                  const replaySeconds = replaySecondsByClip?.get(clip.id) ?? 0
                  return (
                    <Fragment key={clip.id}>
                    <ClipCell
                      clip={clip}
                      isSelected={selectedClipId === clip.id}
                      hasGoals={hasGoals}
                      widthPx={widthPx}
                      pxPerSec={effectivePxPerSec}
                      goalTimesInClip={goalTimesByClip.get(clip.id) ?? []}
                      reelStart={clipStarts?.get(clip.id)}
                      onSelect={onSelectClip}
                      onTrim={onTrimClip}
                      onTrimPreview={onTrimPreview}
                    />
                    {replaySeconds > 0 && (
                      <div title={`Goal replay · ${replaySeconds.toFixed(1)}s`}
                        {...seekAttrs(clipStarts?.has(clip.id) ? clipStarts.get(clip.id)! + trimmedDuration : undefined, replaySeconds)}
                        className="flex shrink-0 items-center justify-center rounded-lg border border-yellow-700/60 bg-yellow-500/10 text-[9px] font-bold tracking-wide text-yellow-400"
                        style={{ width: Math.max(28, (replaySeconds / totalReelDuration) * timelineWidthPx) }}>
                        ↺
                      </div>
                    )}
                    </Fragment>
                  )
                })}
              </div>
            </SortableContext>
          </DndContext>

          {/* Outro block */}
          {outroDuration > 0 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onSelectOutro() }}
              {...seekAttrs(outroCardStart, outroDuration)}
              className={`relative flex shrink-0 flex-col overflow-hidden rounded-lg border transition-colors ${
                outroSelected
                  ? "border-yellow-500 ring-1 ring-yellow-500/40"
                  : "border-purple-800 hover:border-purple-600"
              } bg-purple-950/60`}
              style={{ width: Math.max(32, (outroDuration / totalReelDuration) * timelineWidthPx) }}
            >
              <div className="flex h-8 w-full items-center justify-center bg-purple-900/30">
                <span className="text-[10px] font-bold tracking-wide text-purple-300">OUTRO</span>
              </div>
              <div className="flex items-center justify-center px-1.5 py-1">
                <span className="text-[10px] tabular-nums text-purple-400">{outroDuration.toFixed(1)}s</span>
              </div>
              <OutroTrimHandle
                outroDurationSeconds={outroDuration}
                pxPerSec={effectivePxPerSec}
                onTrimOutro={onTrimOutro}
              />
            </button>
          )}

          {/* Non-DnD outro-role clips (after outro block) */}
          {outroRoleClips.map((clip) => {
            const trimmedDuration = Math.max(0, clip.trimEnd - clip.trimStart)
            const widthPx =
              totalReelDuration > 0
                ? Math.max(56, (trimmedDuration / totalReelDuration) * timelineWidthPx)
                : 80
            const hasGoals = goals.some((g) => g.clipId === clip.id)
            return (
              <button
                key={clip.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectClip(clip.id) }}
                {...seekAttrs(clipStarts?.get(clip.id), trimmedDuration)}
                style={{ width: widthPx, minWidth: Math.min(56, widthPx) }}
                className={`group relative flex shrink-0 flex-col overflow-hidden rounded-lg border transition-colors ${
                  selectedClipId === clip.id
                    ? "border-yellow-500 ring-1 ring-yellow-500/40"
                    : "border-neutral-700 hover:border-neutral-500"
                } bg-neutral-900`}
              >
                {ROLE_BADGE['outro'] && (
                  <span className={`absolute left-1 top-1 z-10 rounded px-1 text-[8px] font-bold leading-none ${ROLE_BADGE['outro'].cls}`}>
                    {ROLE_BADGE['outro'].label}
                  </span>
                )}
                <div className="relative h-8 w-full overflow-hidden bg-neutral-800">
                  {clip.thumbnail ? (
                    <div role="img" aria-label={clip.name} className="h-full w-full" style={{ backgroundImage: `url(${clip.thumbnail})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }} />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <svg className="h-5 w-5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1 px-1.5 py-1">
                  <span className="truncate text-[10px] font-medium text-neutral-300">{clip.name}</span>
                  <div className="flex shrink-0 items-center gap-1 text-[10px] tabular-nums text-neutral-500">
                    {hasGoals && <span title="Has goals">⚽</span>}
                    {(trimmedDuration / 60 >= 1 ? Math.floor(trimmedDuration / 60) + ":" : "") + Math.floor(trimmedDuration % 60).toString().padStart(2, "0")}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Goal markers */}
        {goalMarkers.map((gm) => {
          const leftPx = totalReelDuration > 0
            ? (gm.reelTimeSec / totalReelDuration) * timelineWidthPx
            : 0
          return (
            <div
              key={gm.id}
              className="pointer-events-none absolute bottom-0 z-20"
              style={{ left: leftPx - 8, top: 0 }}
              title={`⚽ ${gm.scorerName} (${gm.side}) @ ${gm.reelTimeSec.toFixed(1)}s`}
            >
              <div className="flex flex-col items-center">
                <div className="rounded bg-yellow-500/90 px-1 py-0.5 text-[9px] font-bold text-black leading-none whitespace-nowrap">
                  ⚽
                </div>
                <div className="h-full w-px bg-yellow-500/60" style={{ height: 40 }} />
              </div>
            </div>
          )
        })}

        {/* Playhead */}
        {totalReelDuration > 0 && (
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-yellow-500 shadow-[0_0_6px_rgba(234,179,8,0.8)]"
            style={{
              left: Math.min(
                (currentReelTime / totalReelDuration) * timelineWidthPx,
                timelineWidthPx - 2
              ),
            }}
          >
            <div className="absolute -left-1.5 top-0 h-2 w-3 border-b-4 border-l-4 border-r-4 border-b-yellow-500 border-l-transparent border-r-transparent" />
          </div>
        )}
      </div>
    </div>
    </div>
  )
}

