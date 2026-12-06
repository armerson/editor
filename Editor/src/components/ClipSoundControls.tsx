import type { MutedMoment } from "../../../Renderer/src/types/reel"
import { MAX_MUTED_MOMENTS, MAX_MUTED_MOMENT_SECONDS, momentAround } from "../../../Renderer/src/lib/clipAudio"

type Props = {
  /** The clip's sound switched off entirely. */
  muted: boolean
  onMuted: (muted: boolean) => void
  volume: number | undefined
  moments: MutedMoment[] | undefined
  /** Length of the clip's video, seconds. */
  duration: number
  /** Where the player is in this clip's video, or null when another clip is in the player. */
  currentTime: number | null
  onVolume: (volume: number | undefined) => void
  onMoments: (moments: MutedMoment[] | undefined) => void
  /** Play from just before a time, to check a muted moment. */
  onListen: (time: number) => void
}

const LENGTHS = [0.5, 1, 2] as const
const NUDGE = 0.25

const clock = (t: number) => {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(1).padStart(4, "0")}`
}

const btn = "rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1 text-[11px] text-neutral-300 hover:border-neutral-500"

/** The clip's own sound: how loud, and moments silenced (e.g. a swear word). */
export function ClipSoundControls({ muted, onMuted, volume, moments = [], duration, currentTime, onVolume, onMoments, onListen }: Props) {
  const percent = Math.round((volume ?? 1) * 100)
  const save = (next: MutedMoment[]) => onMoments(next.length ? [...next].sort((a, b) => a.start - b.start) : undefined)
  const change = (i: number, m: MutedMoment) => save(moments.map((x, j) => (j === i ? m : x)))
  const resize = (m: MutedMoment, length: number) => momentAround((m.start + m.end) / 2, Math.min(length, MAX_MUTED_MOMENT_SECONDS), duration)
  const shift = (m: MutedMoment, by: number) => {
    const length = m.end - m.start
    const start = Math.max(0, Math.min(duration - length, m.start + by))
    return { start, end: start + length }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <button type="button" aria-pressed={muted} aria-label={muted ? "Turn this clip's sound on" : "Mute this clip"} onClick={() => onMuted(!muted)}
          className={`shrink-0 rounded-md border px-2 py-1 text-sm ${muted ? "border-red-500/40 bg-red-500/10" : "border-neutral-700 bg-neutral-800 hover:border-neutral-500"}`}>{muted ? "🔇" : "🔊"}</button>
        <input type="range" min={0} max={100} step={5} value={muted ? 0 : percent} disabled={muted} aria-label="Clip volume"
          onChange={(e) => onVolume(Number(e.target.value) >= 100 ? undefined : Number(e.target.value) / 100)} className="flex-1 accent-yellow-500 disabled:opacity-40" />
        <span className="w-12 text-right text-xs tabular-nums text-neutral-300">{muted ? "Muted" : `${percent}%`}</span>
      </div>
      {muted ? null : (<>

      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-neutral-300">Mute a moment (e.g. a swear word)</span>
          <button type="button" disabled={currentTime == null || moments.length >= MAX_MUTED_MOMENTS}
            onClick={() => currentTime != null && save([...moments, momentAround(currentTime, 1, duration)])}
            className="shrink-0 rounded-md border border-yellow-500/40 bg-yellow-500/15 px-2.5 py-1 text-xs font-medium text-yellow-300 hover:bg-yellow-500/25 disabled:cursor-not-allowed disabled:opacity-40">
            🔇 Mute 1 second here
          </button>
        </div>
        <p className="mt-1 text-[11px] text-neutral-500">
          {currentTime == null ? "Tap this clip on the timeline to play it, then pause on the word." : "Pause the video on the word, then tap the button. ▶ plays it back to check."}
        </p>
        {moments.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {moments.map((m, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5 rounded-md bg-neutral-950/60 px-2 py-1.5">
                <span className="w-24 text-xs tabular-nums text-neutral-200">🔇 {clock(m.start)}</span>
                <button type="button" className={btn} aria-label="Earlier" onClick={() => change(i, shift(m, -NUDGE))}>◀</button>
                <button type="button" className={btn} aria-label="Later" onClick={() => change(i, shift(m, NUDGE))}>▶</button>
                {LENGTHS.map((len) => {
                  const on = Math.abs(m.end - m.start - len) < 0.01
                  return (
                    <button key={len} type="button" aria-pressed={on} onClick={() => change(i, resize(m, len))}
                      className={on ? "rounded-md border border-yellow-500/40 bg-yellow-500/20 px-2 py-1 text-[11px] text-yellow-300" : btn}>
                      {len === 0.5 ? "½" : len}s
                    </button>
                  )
                })}
                <button type="button" className={btn} onClick={() => onListen(m.start)}>Listen</button>
                <button type="button" aria-label="Remove muted moment" onClick={() => save(moments.filter((_, j) => j !== i))}
                  className="ml-auto rounded-md px-2 py-1 text-xs text-red-400 hover:bg-red-500/10">✕</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      </>)}
    </div>
  )
}
