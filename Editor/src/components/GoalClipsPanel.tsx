// Every goal in reel order with the running score, for quick corrections,
// plus the goal-clip settings (trim window, replays).
import type { Clip, GoalEvent, ScoreboardData } from "../types"
import type { EditorSettings } from "../lib/settings"
import { MoreOptions, NumberInput } from "./ui"
import { replaySeconds } from "../../../Renderer/src/lib/replays"

type Props = {
  settings: EditorSettings
  setSettings: (patch: Partial<EditorSettings>) => void
  goals: GoalEvent[]
  clips: Clip[]
  scoreboard: ScoreboardData
  onTrimAll: () => void
  onUpdateGoal: (goalId: string, patch: Partial<GoalEvent>) => void
  onDeleteGoal: (goalId: string) => void
  onSelectClip: (clipId: string) => void
}

const small = "w-14 rounded-md border border-neutral-700 bg-neutral-800 px-1.5 py-0.5 text-xs text-white"

export function GoalClipsPanel({ settings, setSettings, goals, clips, scoreboard, onTrimAll, onUpdateGoal, onDeleteGoal, onSelectClip }: Props) {
  const clipIndex = new Map(clips.map((c, i) => [c.id, i]))
  const ordered = goals
    .filter((g) => clipIndex.has(g.clipId))
    .sort((a, b) => clipIndex.get(a.clipId)! - clipIndex.get(b.clipId)! || a.timeInClip - b.timeInClip)
  const home = scoreboard.homeTeamName || "Home"
  const away = scoreboard.awayTeamName || "Away"
  // Running score after each goal.
  const running = ordered.reduce<{ h: number; a: number }[]>((acc, g) => {
    const prev = acc[acc.length - 1] ?? { h: scoreboard.homeScore, a: scoreboard.awayScore }
    return [...acc, g.side === "home" ? { ...prev, h: prev.h + 1 } : { ...prev, a: prev.a + 1 }]
  }, [])
  const final = running[running.length - 1] ?? { h: scoreboard.homeScore, a: scoreboard.awayScore }

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-neutral-200">
          Goals <span className="ml-1 tabular-nums text-neutral-400">{home} {final.h} – {final.a} {away}</span>
        </h3>
        <button type="button" onClick={onTrimAll} disabled={ordered.length === 0}
          className="rounded-lg border border-neutral-600 px-2.5 py-1 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">Trim all clips around goals</button>
      </div>

      {ordered.length === 0 ? (
        <p className="text-xs text-neutral-500">Play a clip and press ⚽ GOAL (or G) at the moment the ball goes in.</p>
      ) : (
        <ol className="mb-3 space-y-1">
          {ordered.map((g, i) => {
            const { h, a } = running[i]
            return (
              <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-neutral-800/60 px-2 py-1 text-xs">
                <span className="w-10 shrink-0 font-semibold tabular-nums text-neutral-200">{h}–{a}</span>
                <button type="button" onClick={() => onUpdateGoal(g.id, { side: g.side === "home" ? "away" : "home" })} title="Wrong team? Switch it"
                  className="shrink-0 rounded-full bg-yellow-500/15 px-2 py-0.5 text-[10px] font-semibold text-yellow-400 hover:bg-yellow-500/30">
                  {g.side === "home" ? home : away} ⇄
                </button>
                <input value={g.scorerName} aria-label="Scorer"
                  onChange={(e) => onUpdateGoal(g.id, { scorerName: e.target.value })}
                  onBlur={(e) => { if (!e.target.value.trim()) onUpdateGoal(g.id, { scorerName: "Unknown" }) }}
                  className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-neutral-200 focus:border-neutral-600 focus:bg-neutral-700 focus:outline-none" />
                <label className="flex shrink-0 cursor-pointer items-center gap-1 text-[10px] text-neutral-400">
                  <input type="checkbox" checked={!!g.replay} onChange={(e) => onUpdateGoal(g.id, { replay: e.target.checked })} className="h-3 w-3 accent-yellow-500" /> Replay
                </label>
                <button type="button" onClick={() => onSelectClip(g.clipId)} className="shrink-0 text-[10px] text-neutral-400 underline hover:text-white">Clip {clipIndex.get(g.clipId)! + 1}</button>
                <button type="button" onClick={() => onDeleteGoal(g.id)} aria-label="Remove goal" className="shrink-0 rounded px-1 text-neutral-500 hover:text-red-400">×</button>
              </li>
            )
          })}
        </ol>
      )}

      <MoreOptions label="Goal clip settings">
      <div className="flex flex-col gap-2 text-xs text-neutral-400">
        <span className="flex items-center gap-1.5">
          Keep <NumberInput value={settings.goalBefore} min={1} max={30} step={1} className={small} buttons={false} onChange={(goalBefore) => setSettings({ goalBefore })} />s before
          and <NumberInput value={settings.goalAfter} min={0} max={30} step={1} className={small} buttons={false} onChange={(goalAfter) => setSettings({ goalAfter })} />s after each goal
        </span>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={settings.autoTrim} onChange={(e) => setSettings({ autoTrim: e.target.checked })} className="h-3.5 w-3.5 accent-yellow-500" /> Trim when I mark a goal
        </label>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={settings.replaySlowMotion} onChange={(e) => setSettings({ replaySlowMotion: e.target.checked })} className="h-3.5 w-3.5 accent-yellow-500" /> Slow-motion replays
        </label>
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Replay length">
          <span>Replay length</span>
          {(["short", "normal", "long"] as const).map((len) => {
            const on = settings.replayLength === len
            const secs = Math.round(replaySeconds({ slowMotion: settings.replaySlowMotion, length: len }))
            return (
              <button key={len} type="button" role="radio" aria-checked={on} onClick={() => setSettings({ replayLength: len })}
                className={`rounded-md px-2 py-1 text-[11px] font-medium ${on ? "border border-yellow-500/40 bg-yellow-500/20 text-yellow-300" : "border border-neutral-700 bg-neutral-800 text-neutral-400 hover:border-neutral-600"}`}>
                {len === "short" ? "Short" : len === "normal" ? "Normal" : "Long"} · {secs}s
              </button>
            )
          })}
        </div>
      </div>
      </MoreOptions>
    </div>
  )
}
