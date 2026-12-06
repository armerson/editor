import type { ClipFraming } from "../../../Renderer/src/types/reel"
import { cropAxis, framingObjectPosition } from "../../../Renderer/src/lib/clipFraming"

type Props = {
  framing: ClipFraming | undefined
  sourceAspect: number | undefined
  /** The reel's width ÷ height. */
  frameAspect: number
  thumbnail: string
  aspectClass: string
  onChange: (framing: ClipFraming | undefined) => void
}

/** Slide a cropped clip (e.g. a wide clip in 9:16) so the action is in shot. */
export function ClipFramingControls({ framing, sourceAspect, frameAspect, thumbnail, aspectClass, onChange }: Props) {
  const axis = cropAxis(sourceAspect, frameAspect)
  if (!axis) return null
  const f = framing ?? { x: 0.5, y: 0.5 }
  const value = Math.round((axis === "x" ? f.x : f.y) * 100)
  const set = (v: number) => {
    const next = axis === "x" ? { ...f, x: v / 100 } : { ...f, y: v / 100 }
    onChange(Math.abs(next.x - 0.5) < 0.005 && Math.abs(next.y - 0.5) < 0.005 ? undefined : next)
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-neutral-300">{axis === "x" ? "Slide the picture left or right" : "Slide the picture up or down"}</span>
        {framing && <button type="button" onClick={() => onChange(undefined)} className="text-[11px] text-neutral-400 underline hover:text-neutral-200">Centre</button>}
      </div>
      <div className="flex items-center gap-3">
        <div className={`relative w-16 shrink-0 overflow-hidden rounded-md border border-neutral-700 bg-black ${aspectClass}`}>
          {thumbnail && <img src={thumbnail} alt="In the video" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: framingObjectPosition(f) }} />}
        </div>
        <span className="text-[11px] text-neutral-500">{axis === "x" ? "Left" : "Top"}</span>
        <input type="range" min={0} max={100} step={1} value={value} aria-label={axis === "x" ? "Picture position, left to right" : "Picture position, top to bottom"}
          onChange={(e) => set(Number(e.target.value))} className="flex-1 accent-yellow-500" />
        <span className="text-[11px] text-neutral-500">{axis === "x" ? "Right" : "Bottom"}</span>
      </div>
    </div>
  )
}
