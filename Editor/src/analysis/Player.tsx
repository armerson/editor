// The analysis video player: large preview, compact controls, frame steps,
// 0.25×–2× speed, quick skips, fullscreen and a scrubber with coloured
// markers for tagged moments. The parent drives it through `api`.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react"
import { formatClock } from "./model"

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const
/** One frame at 30 fps: most phone and Veo footage. */
export const FRAME = 1 / 30

export type Marker = { id: string; time: number; color: string; label: string }
export type PlayerApi = {
  seek: (t: number) => void
  step: (frames: number) => void
  skip: (seconds: number) => void
  toggle: () => void
  pause: () => void
  play: () => void
  setSpeed: (s: number) => void
  /** The speed chosen in the speed menu. */
  speed: () => number
  fullscreen: () => void
  video: () => HTMLVideoElement | null
}

type Props = {
  src: string | null
  markers: Marker[]
  /** Highlighted clip range on the scrubber (the selected tag). */
  range?: { start: number; end: number; color: string } | null
  onTime: (t: number, duration: number) => void
  onMarker: (id: string) => void
  /** Drawn over the video (drawings, freeze-frame layer). */
  overlay?: ReactNode
  empty?: ReactNode
}

export const Player = forwardRef<PlayerApi, Props>(function Player({ src, markers, range, onTime, onMarker, overlay, empty }, ref) {
  const video = useRef<HTMLVideoElement | null>(null)
  const frame = useRef<HTMLDivElement | null>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeedState] = useState(1)

  const api: PlayerApi = {
    seek: (t) => { const v = video.current; if (v) v.currentTime = Math.max(0, Math.min(v.duration || t, t)) },
    step: (n) => { const v = video.current; if (!v) return; v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + n * FRAME)) },
    skip: (s) => { const v = video.current; if (v) v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + s)) },
    toggle: () => { const v = video.current; if (!v) return; if (v.paused) void v.play().catch(() => {}); else v.pause() },
    pause: () => video.current?.pause(),
    play: () => { void video.current?.play().catch(() => {}) },
    setSpeed: (s) => { setSpeedState(s); if (video.current) video.current.playbackRate = s },
    speed: () => speed,
    fullscreen: () => {
      const el = frame.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null
      const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
      if (document.fullscreenElement) { void document.exitFullscreen(); return }
      if (el?.requestFullscreen) void el.requestFullscreen().catch(() => v?.webkitEnterFullscreen?.())
      else if (el?.webkitRequestFullscreen) el.webkitRequestFullscreen()
      else v?.webkitEnterFullscreen?.() // iPhone: native player
    },
    video: () => video.current,
  }
  useImperativeHandle(ref, () => api)

  // Keep the chosen speed when the source changes.
  useEffect(() => { if (video.current) video.current.playbackRate = speed }, [src, speed])

  const pct = (t: number) => (duration > 0 ? `${(t / duration) * 100}%` : "0%")
  const scrubTo = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    api.seek(((clientX - r.left) / r.width) * duration)
  }

  return (
    <div>
      <div ref={frame} className="relative w-full overflow-hidden rounded-xl border border-neutral-800 bg-black [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
        <div className="relative aspect-video w-full">
          {src ? (
            <video ref={video} src={src} playsInline preload="auto" className="absolute inset-0 h-full w-full object-contain"
              onClick={() => api.toggle()}
              onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration || 0); e.currentTarget.playbackRate = speed }}
              onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0) }}
              onSeeked={(e) => { setTime(e.currentTarget.currentTime); onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0) }}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center">{empty}</div>
          )}
          {src && overlay}
        </div>
      </div>

      {/* Scrubber with tag markers */}
      <div className="relative mt-2 h-8 cursor-pointer touch-none select-none rounded-md bg-neutral-900" role="slider" aria-label="Video position"
        aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(time)} aria-valuetext={formatClock(time)} tabIndex={0}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrubTo(e.clientX, e.currentTarget) }}
        onPointerMove={(e) => { if (e.buttons) scrubTo(e.clientX, e.currentTarget) }}>
        {range && <div className="absolute inset-y-1 rounded-sm opacity-30" style={{ left: pct(range.start), width: `calc(${pct(range.end)} - ${pct(range.start)})`, background: range.color }} />}
        <div className="absolute inset-y-0 left-0 rounded-l-md bg-neutral-700/60" style={{ width: pct(time) }} />
        {markers.map((m) => (
          <button key={m.id} type="button" title={m.label} aria-label={m.label}
            onPointerDown={(e) => { e.stopPropagation(); onMarker(m.id) }}
            className="absolute top-0 h-full w-1.5 -translate-x-1/2 rounded-full" style={{ left: pct(m.time), background: m.color }} />
        ))}
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: pct(time) }} />
      </div>

      {/* Compact controls */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <button type="button" onClick={() => api.skip(-5)} className={btn} title="Back 5 s (←)" aria-label="Back 5 seconds">−5s</button>
        <button type="button" onClick={() => api.step(-1)} className={btn} title="Back one frame (,)" aria-label="Back one frame">◂|</button>
        <button type="button" onClick={() => api.toggle()} className={`${btn} min-w-14 bg-yellow-500 font-bold text-black hover:bg-yellow-400`} title="Play / pause (space)">{playing ? "❚❚" : "▶"}</button>
        <button type="button" onClick={() => api.step(1)} className={btn} title="Forward one frame (.)" aria-label="Forward one frame">|▸</button>
        <button type="button" onClick={() => api.skip(5)} className={btn} title="Forward 5 s (→)" aria-label="Forward 5 seconds">+5s</button>
        <span className="ml-1 tabular-nums text-neutral-400">{formatClock(time, true)} / {formatClock(duration)}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <select value={speed} onChange={(e) => api.setSpeed(Number(e.target.value))} aria-label="Playback speed"
            className="rounded-md border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-xs text-neutral-200">
            {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
          <button type="button" onClick={() => api.fullscreen()} className={btn} title="Fullscreen (F)" aria-label="Fullscreen">⛶</button>
        </div>
      </div>
    </div>
  )
})

const btn = "rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-neutral-200 hover:bg-neutral-800"
