// One background for the intro, line-ups, stats and outro cards: the original
// dark look, a darkened club colour, or a photo (darkened so text stays readable).
import type { Dispatch, ReactNode, SetStateAction } from "react"
import type { CardBackgroundStyle } from "../../../Renderer/src/types/reel"
import { DEFAULT_ACCENT } from "../../../Renderer/src/components/ScoreboardStyles"
import type { CardBackgroundState } from "../types"
import { Panel } from "./ui"

type Props = {
  background: CardBackgroundState
  setBackground: Dispatch<SetStateAction<CardBackgroundState>>
  /** The scoreboard's club colour, used when "Club colour" is first picked. */
  suggestedColor?: string
  onPickPhoto: () => void
  /** A still of one of the cards with this background. */
  preview?: ReactNode
}

const STYLES: { id: CardBackgroundStyle; label: string }[] = [
  { id: "dark", label: "Dark" },
  { id: "colour", label: "Club colour" },
  { id: "photo", label: "Photo" },
]

export function CardBackgroundPanel({ background, setBackground, suggestedColor, onPickPhoto, preview }: Props) {
  const set = (patch: Partial<CardBackgroundState>) => setBackground((b) => ({ ...b, ...patch }))
  const choose = (style: CardBackgroundStyle) => {
    if (style === "photo" && !background.imageUrl) { onPickPhoto(); return }
    set({ style, ...(style === "colour" && !background.color ? { color: suggestedColor || DEFAULT_ACCENT } : {}) })
  }
  const color = background.color || suggestedColor || DEFAULT_ACCENT

  return (
    <Panel title="Card background" defaultOpen={false} summary={background.style === "colour" ? "Club colour" : background.style === "photo" ? "Photo" : "Dark"}>
      <p className="mb-2.5 text-[10px] text-neutral-500">Behind the intro, line-ups, stats and outro. Saved with club branding.</p>
      <div className="flex gap-1.5" role="radiogroup" aria-label="Card background">
        {STYLES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={background.style === s.id} onClick={() => choose(s.id)}
            className={`flex-1 rounded-lg border px-2 py-1.5 text-xs ${background.style === s.id ? "border-yellow-500 bg-yellow-500/10 text-yellow-300" : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"}`}>
            {s.label}
          </button>
        ))}
      </div>

      {background.style === "colour" && (
        <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
          <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full border border-white/30" style={{ background: color }}>
            <input type="color" aria-label="Background colour" value={color} onChange={(e) => set({ color: e.target.value })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </span>
          Tap to change the colour (it's darkened so the writing stands out)
        </label>
      )}

      {background.style === "photo" && (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center gap-2">
            {background.imageUrl && <img src={background.imageUrl} alt="" className="h-10 w-16 shrink-0 rounded object-cover" />}
            <button type="button" onClick={onPickPhoto} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800">
              {background.imageUrl ? "Change photo…" : "Choose photo…"}
            </button>
            {background.imageUrl && (
              <button type="button" onClick={() => set({ style: "dark", imageUrl: "" })} className="text-xs text-neutral-500 hover:text-red-400">Remove</button>
            )}
          </div>
          <label className="block">
            <span className="mb-1 flex justify-between text-[10px] font-medium text-neutral-400">
              <span>Darken</span><span>{Math.round(background.dim * 100)}%</span>
            </span>
            <input type="range" min={30} max={90} step={5} value={Math.round(background.dim * 100)} aria-label="Darken photo"
              onChange={(e) => set({ dim: Number(e.target.value) / 100 })} className="w-full accent-yellow-500" />
          </label>
          <p className="text-[10px] text-neutral-500">A wide photo works best (your ground, or the team). For youth teams, check you have permission for any players shown.</p>
        </div>
      )}

      {preview && background.style !== "dark" && (
        <div className="relative mt-3 aspect-video overflow-hidden rounded-lg border border-neutral-800">{preview}</div>
      )}
    </Panel>
  )
}
