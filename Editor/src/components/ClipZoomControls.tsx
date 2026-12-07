import type { PointerEvent } from "react"
import type { ClipZoom } from "../../../Renderer/src/types/reel"
import { MAX_CLIP_ZOOM, clipZoomBox, clipZoomView, isClipZoomed } from "../../../Renderer/src/lib/clipZoom"

type Props = {
  zoom: ClipZoom | undefined
  /** A frame of the clip (data: URL). */
  thumbnail: string
  /** Tailwind aspect class of the reel, so the frames are cropped as in the video. */
  aspectClass: string
  onChange: (zoom: ClipZoom | undefined) => void
  /** Tick-box text; defaults to the clip's own zoom. */
  label?: string
  /** The clip's framing as CSS object-position, so the frames show what the video will. */
  objectPosition?: string
}

const DEFAULT_ZOOM: ClipZoom = { scale: 1.8, x: 0.5, y: 0.5 }

/** Zoom on part of a highlight clip: how far, where (tap the frame), and whether it eases in. */
export function ClipZoomControls({ zoom, thumbnail, aspectClass, onChange, label = "Zoom in on this clip", objectPosition }: Props) {
  const on = isClipZoomed(zoom)
  const z = on ? zoom : DEFAULT_ZOOM
  const view = clipZoomView(z)

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
    onChange({ ...z, x, y })
  }

  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-xs text-neutral-300">{label}</span>
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked ? z : undefined)} className="h-4 w-4 rounded accent-yellow-500" />
      </label>

      {on && (
        <>
          <div className="flex items-center gap-3">
            <span className="w-10 text-xs text-neutral-400">Zoom</span>
            <input type="range" min={1.1} max={MAX_CLIP_ZOOM} step={0.1} value={z.scale} aria-label={`${label}: amount`}
              onChange={(e) => onChange({ ...z, scale: Number(e.target.value) })} className="flex-1 accent-yellow-500" />
            <span className="w-9 text-right text-xs tabular-nums text-neutral-300">{z.scale.toFixed(1)}×</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="mb-1 text-[11px] text-neutral-500">Tap where to zoom</p>
              <div role="button" tabIndex={0} aria-label={`${label}: choose where`} onPointerDown={pick}
                onPointerMove={(e) => { if (e.buttons) pick(e) }}
                className={`relative w-full touch-none cursor-crosshair overflow-hidden rounded-md border border-neutral-700 bg-black ${aspectClass}`}>
                {thumbnail && <img src={thumbnail} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-60" style={{ objectPosition }} />}
                <div className="pointer-events-none absolute border-2 border-yellow-400 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]"
                  style={{ left: `${view.left * 100}%`, top: `${view.top * 100}%`, width: `${view.width * 100}%`, height: `${view.height * 100}%` }} />
              </div>
            </div>
            <div>
              <p className="mb-1 text-[11px] text-neutral-500">In the video</p>
              <div className={`relative w-full overflow-hidden rounded-md border border-neutral-700 bg-black ${aspectClass}`}>
                {thumbnail && <img src={thumbnail} alt="Zoomed view" draggable={false} className="absolute max-w-none object-cover" style={{ ...clipZoomBox({ ...z, mode: undefined }), objectPosition }} />}
              </div>
            </div>
          </div>

          <div className="flex gap-2" role="radiogroup" aria-label={`${label}: style`}>
            {([[false, "Zoomed throughout"], [true, "Slowly zoom in"]] as const).map(([push, label]) => {
              const active = (z.mode === "push") === push
              return (
                <button key={label} type="button" role="radio" aria-checked={active}
                  onClick={() => onChange({ ...z, mode: push ? "push" : undefined })}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${active ? "border border-yellow-500/40 bg-yellow-500/20 text-yellow-400" : "border border-neutral-700 bg-neutral-800 text-neutral-500 hover:border-neutral-600"}`}>
                  {label}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-neutral-500">Press ▶ Play reel to see it move.</p>
        </>
      )}
    </div>
  )
}
