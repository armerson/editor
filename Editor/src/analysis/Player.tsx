// The analysis video player: large preview, compact controls, frame steps,
// 0.25×–2× speed, quick skips, fullscreen and a scrubber with coloured
// markers for tagged moments. The parent drives it through `api`.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react"
import { formatClock } from "./model"
import { MAX_ZOOM, NO_ZOOM, detectFps, isZoomed, panZoom, zoomAt, zoomStyle, type Zoom } from "./view"

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const
/** Frame rate assumed until the real one is measured during playback. */
const DEFAULT_FPS = 30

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
  /** View zoom (drawings sit inside the zoomed layer, so they stay on target). */
  zoom?: Zoom
  onZoom?: (z: Zoom) => void
  /** Drag to pan / tap to play. Off while drawing. */
  gestures?: boolean
  /** The video's frame rate, if known; reported once measured. */
  fps?: number
  onFps?: (fps: number) => void
}

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number
  cancelVideoFrameCallback?: (id: number) => void
}

export const Player = forwardRef<PlayerApi, Props>(function Player({ src, markers, range, onTime, onMarker, overlay, empty, zoom = NO_ZOOM, onZoom, gestures = true, fps, onFps }, ref) {
  const video = useRef<HTMLVideoElement | null>(null)
  const frame = useRef<HTMLDivElement | null>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeedState] = useState(1)

  const api: PlayerApi = {
    seek: (t) => { const v = video.current; if (v) v.currentTime = Math.max(0, Math.min(v.duration || t, t)) },
    step: (n) => {
      const v = video.current
      if (!v) return
      v.pause()
      // Land in the middle of the target frame, so the browser shows exactly that frame.
      const f = fps ?? DEFAULT_FPS
      const frameNo = Math.floor(v.currentTime * f + 1e-6) + n
      v.currentTime = Math.max(0, Math.min(v.duration || 0, (frameNo + 0.5) / f))
    },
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

  // Frame-accurate time while playing (where the browser supports it), and
  // the real frame rate from the gaps between frames.
  const live = useRef({ onTime, onFps, fps })
  useEffect(() => { live.current = { onTime, onFps, fps } })
  useEffect(() => {
    const v = video.current as VideoWithFrames | null
    if (!v?.requestVideoFrameCallback) return
    let handle = 0
    let last = -1
    const gaps: number[] = []
    let reported = false
    const tick = (_: number, meta: { mediaTime: number }) => {
      if (last >= 0 && !v.paused && v.playbackRate === 1) gaps.push(meta.mediaTime - last)
      last = meta.mediaTime
      if (!reported && !live.current.fps && gaps.length >= 20) {
        const f = detectFps(gaps)
        if (f) { reported = true; live.current.onFps?.(f) }
      }
      if (!v.paused) live.current.onTime(meta.mediaTime, v.duration || 0)
      handle = v.requestVideoFrameCallback!(tick)
    }
    handle = v.requestVideoFrameCallback(tick)
    return () => v.cancelVideoFrameCallback?.(handle)
  }, [src])

  // Pinch / wheel zoom, drag to pan, tap to play.
  const box = useRef<HTMLDivElement | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ start: Zoom; x: number; y: number; dist?: number; moved: boolean } | null>(null)
  const rel = (x: number, y: number) => { const r = box.current!.getBoundingClientRect(); return { x: (x - r.left) / r.width, y: (y - r.top) / r.height } }
  const zoomRef = useRef(zoom)
  useEffect(() => { zoomRef.current = zoom })
  useEffect(() => {
    const el = box.current
    if (!el || !onZoom) return
    const onWheel = (e: WheelEvent) => {
      if (!gestures) return
      e.preventDefault()
      onZoom(zoomAt(zoomRef.current, e.deltaY < 0 ? 1.15 : 1 / 1.15, rel(e.clientX, e.clientY)))
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [src, gestures, onZoom])

  const onDown = (e: React.PointerEvent) => {
    if (!gestures || !src) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
    const pts = [...pointers.current.values()]
    if (pts.length === 1) gesture.current = { start: zoom, x: e.clientX, y: e.clientY, moved: false }
    else if (pts.length === 2) gesture.current = { start: zoom, x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2, dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), moved: true }
  }
  const onMove = (e: React.PointerEvent) => {
    if (!gesture.current || !pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    const pts = [...pointers.current.values()]
    const r = box.current!.getBoundingClientRect()
    if (pts.length >= 2 && g.dist) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      onZoom?.(zoomAt(g.start, d / g.dist, rel(g.x, g.y)))
    } else if (pts.length === 1) {
      const dx = e.clientX - g.x, dy = e.clientY - g.y
      if (Math.hypot(dx, dy) > 6) g.moved = true
      if (g.moved && isZoomed(g.start)) onZoom?.(panZoom(g.start, dx / r.width, dy / r.height))
    }
  }
  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) {
      if (g && !g.moved) api.toggle()
      gesture.current = null
    }
  }

  const pct = (t: number) => (duration > 0 ? `${(t / duration) * 100}%` : "0%")
  const scrubTo = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    api.seek(((clientX - r.left) / r.width) * duration)
  }

  return (
    <div>
      <div ref={frame} className="relative w-full select-none overflow-hidden rounded-xl [-webkit-touch-callout:none] border border-neutral-800 bg-black [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
        <div ref={box} className="relative aspect-video w-full overflow-hidden"
          style={{ touchAction: isZoomed(zoom) ? "none" : "pan-y" }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="absolute inset-0" style={zoomStyle(zoom)}>
          {src ? (
            <video ref={video} src={src} playsInline preload="auto" className="absolute inset-0 h-full w-full object-contain"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget
                setDuration(v.duration || 0); v.playbackRate = speed
                // iPhone Safari shows black until a paused video seeks: show the first frame.
                if (v.currentTime === 0) v.currentTime = 0.001
              }}
              onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0) }}
              onSeeked={(e) => { setTime(e.currentTarget.currentTime); onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0) }}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center">{empty}</div>
          )}
          {src && overlay}
          </div>
          {isZoomed(zoom) && <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">{zoom.scale.toFixed(1)}×</span>}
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
        {fps && <span className="text-[10px] text-neutral-600" title="Frame rate (measured)">{Number.isInteger(fps) ? fps : fps.toFixed(2)} fps</span>}
        <div className="ml-auto flex items-center gap-1.5">
          <select value={speed} onChange={(e) => api.setSpeed(Number(e.target.value))} aria-label="Playback speed"
            className="rounded-md border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-xs text-neutral-200">
            {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
          {onZoom && (
            <span className="flex items-center gap-0.5" role="group" aria-label="Zoom">
              <button type="button" onClick={() => onZoom(zoomAt(zoom, 1 / 1.5, { x: 0.5, y: 0.5 }))} disabled={!isZoomed(zoom)} className={btn} aria-label="Zoom out" title="Zoom out (or pinch / scroll)">−</button>
              <button type="button" onClick={() => onZoom(NO_ZOOM)} disabled={!isZoomed(zoom)} className={`${btn} min-w-11 tabular-nums`} title="Show the whole picture">{isZoomed(zoom) ? `${zoom.scale.toFixed(1)}×` : "1×"}</button>
              <button type="button" onClick={() => onZoom(zoomAt(zoom, 1.5, { x: 0.5, y: 0.5 }))} disabled={zoom.scale >= MAX_ZOOM} className={btn} aria-label="Zoom in" title="Zoom in (or pinch / scroll); drag to move around">+</button>
            </span>
          )}
          <button type="button" onClick={() => api.fullscreen()} className={btn} title="Fullscreen (F)" aria-label="Fullscreen">⛶</button>
        </div>
      </div>
    </div>
  )
})

const btn = "rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-neutral-200 hover:bg-neutral-800"
