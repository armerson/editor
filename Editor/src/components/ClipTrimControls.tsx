import type { Clip } from "../types"

type Props = {
  clip: Clip
  /** Where the player is in this clip's video, or null when it isn't in the player. */
  currentTime: number | null
  onTrim: (trimStart: number, trimEnd: number) => void
}

const MIN_LENGTH = 0.5
const NUDGE = 0.1

const clock = (t: number) => {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(1).padStart(4, "0")}`
}

const btn = "rounded-md border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-bold text-neutral-200 hover:bg-neutral-700 disabled:opacity-40"

/** Trim precisely: set the start or end at the player's position, or nudge by a tenth of a second. */
export function ClipTrimControls({ clip, currentTime, onTrim }: Props) {
  const start = (t: number) => onTrim(Math.max(0, Math.min(t, clip.trimEnd - MIN_LENGTH)), clip.trimEnd)
  const end = (t: number) => onTrim(clip.trimStart, Math.min(clip.duration, Math.max(t, clip.trimStart + MIN_LENGTH)))
  const here = currentTime != null
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-neutral-300">Trim</span>
        <span className="text-[11px] tabular-nums text-neutral-500">{clock(clip.trimEnd - clip.trimStart)} used of {clock(clip.duration)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {([
          ["Start", clip.trimStart, start, here ? () => start(currentTime) : null, "⟵ Start here"],
          ["End", clip.trimEnd, end, here ? () => end(currentTime) : null, "End here ⟶"],
        ] as const).map(([label, value, set, setHere, hereLabel]) => (
          <div key={label} className="space-y-1.5 rounded-lg bg-neutral-950/60 p-2">
            <div className="flex items-center justify-between gap-1">
              <button type="button" aria-label={`${label} earlier`} className={btn} onClick={() => set(value - NUDGE)}>−</button>
              <span className="text-center text-[11px] tabular-nums text-neutral-200">{label}<br />{clock(value)}</span>
              <button type="button" aria-label={`${label} later`} className={btn} onClick={() => set(value + NUDGE)}>+</button>
            </div>
            <button type="button" disabled={!setHere} onClick={() => setHere?.()}
              className="w-full rounded-md border border-yellow-500/40 bg-yellow-500/15 py-1 text-[11px] font-medium text-yellow-300 hover:bg-yellow-500/25 disabled:cursor-not-allowed disabled:opacity-40">
              {hereLabel}
            </button>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-neutral-500">
        {here ? "Pause the video where you want it to start or end, then tap the button." : "Tap this clip on the timeline to play it, then pause where you want to cut."}
      </p>
    </div>
  )
}
