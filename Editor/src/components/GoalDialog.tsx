import { useState } from "react"

type Props = {
  timeInClip: number
  homeName: string
  awayName: string
  /** Players' names already used in this project, offered as quick picks. */
  recentScorers?: string[]
  autoTrim: boolean
  onAutoTrimChange: (v: boolean) => void
  trimBefore: number
  trimAfter: number
  replay: boolean
  onReplayChange: (v: boolean) => void
  onSubmit: (goal: { side: "home" | "away"; scorerName: string }) => void
  onCancel: () => void
}

export function GoalDialog({ timeInClip, homeName, awayName, recentScorers = [], autoTrim, onAutoTrimChange, trimBefore, trimAfter, replay, onReplayChange, onSubmit, onCancel }: Props) {
  const [side, setSide] = useState<"home" | "away">("home")
  const [name, setName] = useState("")
  const submit = (scorer = name) => onSubmit({ side, scorerName: scorer.trim() || "Unknown" })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Who scored?">
      <div className="w-full max-w-sm rounded-xl border border-neutral-700 bg-neutral-900 p-5 shadow-xl">
        <h3 className="mb-1 text-lg font-semibold">Who scored?</h3>
        <p className="mb-4 text-xs text-neutral-400">Goal at {timeInClip.toFixed(1)}s in this clip</p>
        <div className="mb-4 flex gap-2">
          {(["home", "away"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setSide(s)}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${side === s ? "border-yellow-500 bg-yellow-500/20 text-yellow-400" : "border-neutral-600 bg-neutral-800 text-neutral-400 hover:bg-neutral-700"}`}>
              {s === "home" ? homeName || "Home" : awayName || "Away"}
            </button>
          ))}
        </div>
        <div className="mb-3">
          <label className="mb-1 block text-xs text-neutral-400" htmlFor="goal-scorer">Scorer name</label>
          <input id="goal-scorer" type="text" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="e.g. J. Smith" autoFocus
            className="w-full rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500"
            onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") onCancel() }} />
          {recentScorers.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {recentScorers.slice(0, 6).map((n) => (
                <button key={n} type="button" onClick={() => submit(n)}
                  className="rounded-full border border-neutral-600 px-2 py-0.5 text-[11px] text-neutral-300 hover:border-yellow-500 hover:text-yellow-400">{n}</button>
              ))}
            </div>
          )}
        </div>
        <label className="mb-2 flex cursor-pointer items-start gap-2">
          <input type="checkbox" checked={autoTrim} onChange={(e) => onAutoTrimChange(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-yellow-500" />
          <span className="text-xs text-neutral-400">
            Trim clip to{" "}
            <span className="tabular-nums text-neutral-300">
              {Math.max(0, timeInClip - trimBefore).toFixed(1)}s – {(timeInClip + trimAfter).toFixed(1)}s
            </span>{" "}around the goal
          </span>
        </label>
        <label className="mb-4 flex cursor-pointer items-start gap-2">
          <input type="checkbox" checked={replay} onChange={(e) => onReplayChange(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-yellow-500" />
          <span className="text-xs text-neutral-400">Show a replay after the clip</span>
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-neutral-600 bg-neutral-800 px-4 py-2 text-sm hover:bg-neutral-700">Cancel</button>
          <button type="button" onClick={() => submit()} className="flex-1 rounded-lg bg-yellow-500 px-4 py-2 text-sm font-semibold text-black hover:bg-yellow-400">Record goal</button>
        </div>
      </div>
    </div>
  )
}
