import type { Clip, ClipRole, GoalEvent, ScoreboardData } from "../types"
import { formatTime } from "../lib/format"
import { inputClass } from "./uiClasses"

type Props = {
  clip: Clip
  goals: GoalEvent[]
  scoreboard: ScoreboardData
  onUpdate: (patch: Partial<Clip>) => void
  onDelete: () => void
  onUpdateGoal: (goalId: string, patch: Partial<GoalEvent>) => void
  onDeleteGoal: (goalId: string) => void
}

const ROLE_STYLE: Record<ClipRole, string> = {
  intro: "bg-blue-500/20 text-blue-400 border border-blue-500/40",
  outro: "bg-purple-500/20 text-purple-400 border border-purple-500/40",
  normal: "bg-yellow-500/20 text-yellow-400 border border-yellow-500/40",
}

export function ClipSettingsPanel({ clip, goals, scoreboard, onUpdate, onDelete, onUpdateGoal, onDeleteGoal }: Props) {
  const isNormal = !clip.role || clip.role === "normal"
  const clipGoals = goals.filter((g) => g.clipId === clip.id).sort((a, b) => a.timeInClip - b.timeInClip)
  const teamName = (side: "home" | "away") => (side === "home" ? scoreboard.homeTeamName || "Home" : scoreboard.awayTeamName || "Away")

  return (
    <div className="mx-auto mt-4 w-full max-w-2xl rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <h3 className="truncate text-sm font-semibold text-neutral-200">{clip.name}</h3>
          <span className="rounded-md bg-neutral-800 px-2 py-0.5 text-xs text-neutral-400">{formatTime(clip.trimEnd - clip.trimStart)}</span>
        </div>
        <button type="button" onClick={onDelete}
          className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-400 hover:bg-red-500/20">Delete</button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span className="shrink-0 text-xs text-neutral-400">Clip role</span>
        <div className="flex gap-1">
          {(["normal", "intro", "outro"] as ClipRole[]).map((r) => (
            <button key={r} type="button" onClick={() => onUpdate({ role: r })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${(clip.role ?? "normal") === r ? ROLE_STYLE[r] : "border border-neutral-700 bg-neutral-800 text-neutral-500 hover:border-neutral-600"}`}>
              {r}
            </button>
          ))}
        </div>
        {!isNormal && <span className="text-[10px] text-neutral-500">Scoreboard &amp; goals disabled</span>}
      </div>

      <label className="mb-3 flex cursor-pointer items-center justify-between gap-3">
        <span className="text-xs text-neutral-300">Mute clip audio</span>
        <input type="checkbox" checked={clip.muteAudio ?? false} onChange={(e) => onUpdate({ muteAudio: e.target.checked })} className="h-3.5 w-3.5 rounded accent-yellow-500" />
      </label>

      {isNormal && (
        <div className="mt-4 space-y-2 border-t border-neutral-800 pt-4">
          <h4 className="text-xs font-semibold text-neutral-300">Scoreboard</h4>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={clip.showScoreboard} onChange={(e) => onUpdate({ showScoreboard: e.target.checked })} className="h-3.5 w-3.5 rounded accent-yellow-500" />
            <span className="text-xs text-neutral-300">Show scoreboard on this clip</span>
          </label>
          <div className="flex items-center gap-3">
            <label className="text-xs text-neutral-400" htmlFor="minute-marker">Minute</label>
            <input id="minute-marker" type="text" value={clip.minuteMarker} onChange={(e) => onUpdate({ minuteMarker: e.target.value })}
              placeholder="e.g. 64'" className={`${inputClass} w-24`} />
          </div>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={clip.showScorerAfterGoal} onChange={(e) => onUpdate({ showScorerAfterGoal: e.target.checked })} className="h-3.5 w-3.5 rounded accent-yellow-500" />
            <span className="text-xs text-neutral-300">Show scorer name after goal</span>
          </label>
        </div>
      )}

      {isNormal && clipGoals.length > 0 && (
        <div className="mt-4 border-t border-neutral-800 pt-4">
          <h4 className="mb-2 text-xs font-semibold text-neutral-300">Goals in this clip</h4>
          <ul className="space-y-1.5">
            {clipGoals.map((goal) => (
              <li key={goal.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5">
                <span className="shrink-0 text-xs tabular-nums text-neutral-400">{goal.timeInClip.toFixed(1)}s</span>
                <button type="button" title="Switch team" onClick={() => onUpdateGoal(goal.id, { side: goal.side === "home" ? "away" : "home" })}
                  className="shrink-0 rounded-full bg-yellow-500/20 px-2 py-0.5 text-[10px] font-semibold text-yellow-400 hover:bg-yellow-500/30">
                  {teamName(goal.side)} ⇄
                </button>
                <input type="text" value={goal.scorerName} aria-label="Scorer name"
                  onChange={(e) => onUpdateGoal(goal.id, { scorerName: e.target.value })}
                  onBlur={(e) => { const v = e.target.value.trim() || "Unknown"; if (v !== goal.scorerName) onUpdateGoal(goal.id, { scorerName: v }) }}
                  className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-neutral-200 focus:border-neutral-600 focus:bg-neutral-700 focus:outline-none"
                  placeholder="Scorer name" />
                <label className="flex shrink-0 cursor-pointer items-center gap-1 text-[10px] text-neutral-400" title="Show a replay after this clip">
                  <input type="checkbox" checked={!!goal.replay} onChange={(e) => onUpdateGoal(goal.id, { replay: e.target.checked })} className="h-3 w-3 accent-yellow-500" />
                  Replay
                </label>
                <button type="button" onClick={() => onDeleteGoal(goal.id)}
                  className="shrink-0 rounded p-1 text-neutral-500 hover:bg-neutral-700 hover:text-red-400" aria-label="Remove goal">×</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
