import type { Dispatch, ReactNode, SetStateAction } from "react"
import type { OutroData } from "../types"
import { Field, MoreOptions, NumberInput, Panel, Toggle } from "./ui"
import { inputClass } from "./uiClasses"
import { starSponsor } from "../lib/sponsors"

type Props = {
  outro: OutroData
  setOutro: Dispatch<SetStateAction<OutroData>>
  /** The outro as the video draws it. */
  preview: ReactNode
  /** Final score worked out from the goals, e.g. "2 – 1". */
  computedScore: string
  onPickSponsor: (index: number) => void
  onRemoveSponsor: (index: number) => void
}

export function OutroPanel({ outro, setOutro, preview, computedScore, onPickSponsor, onRemoveSponsor }: Props) {
  const norm = (v: string) => v.replace(/\s/g, "").replace(/[–—]/g, "-")
  const scoreDiffers = computedScore !== "" && outro.finalScore.trim() !== "" && norm(outro.finalScore) !== norm(computedScore)
  return (
    <Panel title="Final score & sponsors" defaultOpen={false}
      summary={`${outro.finalScore.trim() || computedScore || "No score"} · ${outro.sponsorLogoUrls.length} sponsor${outro.sponsorLogoUrls.length === 1 ? "" : "s"}`}>
      <div className={`space-y-3 ${outro.enabled ? "" : "opacity-60"}`}>
        <Field label="Final score">
          <input type="text" value={outro.finalScore} onChange={(e) => setOutro((p) => ({ ...p, finalScore: e.target.value }))}
            placeholder={computedScore || "2 – 1"} className={inputClass} />
        </Field>
        {computedScore === "" ? null : outro.finalScore.trim() === "" ? (
          <p className="text-[10px] text-neutral-500">Left blank, the outro shows {computedScore} from the goals you marked.</p>
        ) : scoreDiffers ? (
          <p className="text-[10px] text-amber-300">
            The goals you marked make it {computedScore}.{" "}
            <button type="button" className="underline" onClick={() => setOutro((p) => ({ ...p, finalScore: "" }))}>Use {computedScore}</button>
          </p>
        ) : null}
        <div>
          <span className="mb-2 block text-[10px] font-medium text-neutral-400">Sponsors ({outro.sponsorLogoUrls.length} of 8)</span>
          <div className="grid grid-cols-2 gap-2">
            {outro.sponsorLogoUrls.map((url, i) => (
              <div key={i} className={`flex items-center gap-2 rounded-lg border p-1.5 ${i === 0 ? "border-yellow-500/60 bg-yellow-500/10" : "border-neutral-700 bg-neutral-800"}`}>
                <button type="button" aria-pressed={i === 0}
                  aria-label={i === 0 ? `Sponsor ${i + 1} shows in the corner` : `Show sponsor ${i + 1} in the corner`}
                  title={i === 0 ? "Shows in the corner during clips" : "Show this one in the corner during clips"}
                  onClick={() => setOutro((p) => ({ ...p, sponsorLogoUrls: starSponsor(p.sponsorLogoUrls, i) }))}
                  className={`text-lg leading-none ${i === 0 ? "text-yellow-400" : "text-neutral-500 hover:text-yellow-300"}`}>{i === 0 ? "★" : "☆"}</button>
                <img src={url} alt={`Sponsor ${i + 1}`} className="h-8 w-12 rounded object-contain" />
                <div className="flex flex-col gap-0.5">
                  <button type="button" onClick={() => onPickSponsor(i)} className="text-[9px] text-neutral-400 hover:text-white">Change</button>
                  <button type="button" onClick={() => onRemoveSponsor(i)} className="text-[9px] text-neutral-500 hover:text-red-400">Remove</button>
                </div>
              </div>
            ))}
            {outro.sponsorLogoUrls.length < 8 && (
              <button type="button" onClick={() => onPickSponsor(outro.sponsorLogoUrls.length)}
                className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-neutral-700 p-1.5 py-3 text-[11px] text-neutral-400 hover:border-neutral-500 hover:text-neutral-200">+ Add logo</button>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-neutral-500">★ The starred logo also shows in the corner during the clips. Tap ☆ on another to switch.</p>
        </div>
        <MoreOptions>
          <div className="flex items-center justify-between"><span className="text-xs text-neutral-300">Outro card</span><Toggle on={outro.enabled} onChange={(enabled) => setOutro((v) => ({ ...v, enabled }))} label="Outro card" /></div>
          <Field label="Outro length (s)">
            <NumberInput value={outro.durationSeconds} min={2} max={20} step={1} onChange={(v) => setOutro((p) => ({ ...p, durationSeconds: v }))} />
          </Field>
        </MoreOptions>
        <div className="overflow-hidden rounded-lg border border-neutral-700">
          <p className="mb-1 px-2 pt-2 text-[9px] text-neutral-500">Outro preview</p>
          <div className="relative aspect-video w-full bg-black">{preview}</div>
        </div>
      </div>
    </Panel>
  )
}
