import type { Clip, ClipRole } from "../types"
import { FoldSection, MoreOptions } from "./ui"
import { ClipTrimControls } from "./ClipTrimControls"
import { isClipZoomed } from "../../../Renderer/src/lib/clipZoom"
import { inputClass } from "./uiClasses"
import { ClipZoomControls } from "./ClipZoomControls"
import { ClipSoundControls } from "./ClipSoundControls"
import { ClipFramingControls } from "./ClipFramingControls"
import { framingObjectPosition } from "../../../Renderer/src/lib/clipFraming"

type Props = {
  clip: Clip
  goalCount: number
  onUpdate: (patch: Partial<Clip>) => void
  onDelete: () => void
  /** Tailwind aspect class of the reel (for the zoom frames). */
  aspectClass: string
  /** Where the player is in this clip's video, or null when it isn't in the player. */
  currentTime: number | null
  /** Play this clip from just before a time. */
  onListen: (time: number) => void
  /** Whether a goal in this clip is set to replay. */
  hasReplay: boolean
  /** The reel's width ÷ height (for framing a cropped clip). */
  frameAspect: number
  /** Set this clip's trim (seconds of its video). */
  onTrim: (trimStart: number, trimEnd: number) => void
}

const ROLE_STYLE: Record<ClipRole, string> = {
  intro: "bg-blue-500/20 text-blue-400 border border-blue-500/40",
  outro: "bg-purple-500/20 text-purple-400 border border-purple-500/40",
  normal: "bg-yellow-500/20 text-yellow-400 border border-yellow-500/40",
}

/** The selected clip: the everyday options, with the rest folded away. */
export function ClipSettingsPanel({ clip, goalCount, onUpdate, onDelete, aspectClass, currentTime, onListen, hasReplay, frameAspect, onTrim }: Props) {
  const isNormal = !clip.role || clip.role === "normal"
  const moments = clip.mutedMoments?.length ?? 0
  const soundSummary = clip.muteAudio ? "Muted"
    : `${Math.round((clip.volume ?? 1) * 100)}%${moments ? ` · ${moments} muted moment${moments === 1 ? "" : "s"}` : ""}`
  const zoomed = isClipZoomed(clip.zoom)
  const pictureSummary = [
    zoomed ? (clip.zoom!.mode === "push" ? `Slowly zoom in ${clip.zoom!.scale.toFixed(1)}×` : `Zoom ${clip.zoom!.scale.toFixed(1)}×`) : "No zoom",
    clip.framing ? (clip.framing.x < 0.45 || clip.framing.y < 0.45 ? "slid left/up" : clip.framing.x > 0.55 || clip.framing.y > 0.55 ? "slid right/down" : "") : "",
    isClipZoomed(clip.replayZoom) ? "replay zoom" : "",
  ].filter(Boolean).join(" · ")
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-neutral-200">{clip.name}</h3>
          {goalCount > 0 && <p className="text-xs text-neutral-500">⚽ {goalCount} goal{goalCount === 1 ? "" : "s"}</p>}
        </div>
        <button type="button" onClick={onDelete}
          className="shrink-0 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-400 hover:bg-red-500/20">Remove</button>
      </div>
      <ClipTrimControls clip={clip} currentTime={currentTime} onTrim={onTrim} />

      <FoldSection title="Sound" summary={soundSummary}>
        <ClipSoundControls muted={clip.muteAudio ?? false} onMuted={(muteAudio) => onUpdate({ muteAudio })}
          volume={clip.volume} moments={clip.mutedMoments} duration={clip.duration} currentTime={currentTime}
          onVolume={(volume) => onUpdate({ volume })} onMoments={(mutedMoments) => onUpdate({ mutedMoments })} onListen={onListen} />
      </FoldSection>

      <FoldSection title="Picture" summary={pictureSummary}>
        {clip.sourceAspect && Math.abs(clip.sourceAspect - frameAspect) > 0.04 && (
          <ClipFramingControls framing={clip.framing} sourceAspect={clip.sourceAspect} frameAspect={frameAspect} thumbnail={clip.thumbnail}
            aspectClass={aspectClass} onChange={(framing) => onUpdate({ framing })} />
        )}
        <ClipZoomControls zoom={clip.zoom} thumbnail={clip.thumbnail} aspectClass={aspectClass} onChange={(zoom) => onUpdate({ zoom })} objectPosition={framingObjectPosition(clip.framing)} />
        {hasReplay && isNormal && (
          <div className="border-t border-neutral-800 pt-2">
            <ClipZoomControls label="Zoom in on the goal replay" zoom={clip.replayZoom} thumbnail={clip.thumbnail} aspectClass={aspectClass}
              onChange={(replayZoom) => onUpdate({ replayZoom })} objectPosition={framingObjectPosition(clip.framing)} />
          </div>
        )}
      </FoldSection>

      <MoreOptions>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-400">Use as</span>
          {(["normal", "intro", "outro"] as ClipRole[]).map((r) => (
            <button key={r} type="button" onClick={() => onUpdate({ role: r })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${(clip.role ?? "normal") === r ? ROLE_STYLE[r] : "border border-neutral-700 bg-neutral-800 text-neutral-500 hover:border-neutral-600"}`}>
              {r === "normal" ? "Highlight" : r === "intro" ? "Opening clip" : "Closing clip"}
            </button>
          ))}
        </div>
        {isNormal && (
          <>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={clip.showScoreboard} onChange={(e) => onUpdate({ showScoreboard: e.target.checked })} className="h-3.5 w-3.5 rounded accent-yellow-500" />
              <span className="text-xs text-neutral-300">Show the scoreboard on this clip</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={clip.showScorerAfterGoal} onChange={(e) => onUpdate({ showScorerAfterGoal: e.target.checked })} className="h-3.5 w-3.5 rounded accent-yellow-500" />
              <span className="text-xs text-neutral-300">Show the scorer's name after a goal</span>
            </label>
            <div className="flex items-center gap-3">
              <label className="text-xs text-neutral-400" htmlFor="minute-marker">Match minute</label>
              <input id="minute-marker" type="text" value={clip.minuteMarker} onChange={(e) => onUpdate({ minuteMarker: e.target.value })}
                placeholder="e.g. 64'" className={`${inputClass} w-24`} />
            </div>
          </>
        )}
      </MoreOptions>
    </div>
  )
}
