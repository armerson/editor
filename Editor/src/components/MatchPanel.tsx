import type { Dispatch, SetStateAction } from "react"
import type { IntroData, ScoreboardData } from "../types"
import { Field, NumberInput, Panel, Toggle } from "./ui"
import { inputClass } from "./uiClasses"

type Props = {
  intro: IntroData
  setIntro: Dispatch<SetStateAction<IntroData>>
  introEnabled: boolean
  setIntroEnabled: (v: boolean) => void
  scoreboard: ScoreboardData
  setScoreboard: Dispatch<SetStateAction<ScoreboardData>>
  onPickBadge: (side: "home" | "away") => void
}

const TEXT_FIELDS = [
  { label: "Team name", key: "teamName", placeholder: "Your club" },
  { label: "Opponent", key: "opponent", placeholder: "Opposition" },
  { label: "Match date", key: "matchDate", placeholder: "11 Mar 2026" },
  { label: "Age group", key: "ageGroup", placeholder: "U12" },
  { label: "Competition", key: "competition", placeholder: "League or cup" },
] as const

/** Match details: intro card, badges and the scoreboard's team names. */
export function MatchPanel({ intro, setIntro, introEnabled, setIntroEnabled, scoreboard, setScoreboard, onPickBadge }: Props) {
  // Typing the team or opponent also names the scoreboard, unless it was set separately.
  const setText = (key: (typeof TEXT_FIELDS)[number]["key"], value: string) => {
    setIntro((p) => ({ ...p, [key]: value }))
    if (key === "teamName") setScoreboard((s) => (s.homeTeamName === intro.teamName ? { ...s, homeTeamName: value } : s))
    if (key === "opponent") setScoreboard((s) => (s.awayTeamName === intro.opponent ? { ...s, awayTeamName: value } : s))
  }

  return (
    <Panel title="Match & Intro" right={<Toggle on={introEnabled} onChange={setIntroEnabled} label="Intro card" />}>
      <div className="space-y-2.5">
        <div className={`space-y-2.5 ${introEnabled ? "" : "opacity-60"}`}>
          {TEXT_FIELDS.map(({ label, key, placeholder }) => (
            <Field key={key} label={label}>
              <input type="text" value={intro[key]} onChange={(e) => setText(key, e.target.value)} placeholder={placeholder} className={inputClass} />
            </Field>
          ))}
          <div className="grid grid-cols-2 gap-2">
            {(["home", "away"] as const).map((side) => {
              const url = side === "home" ? intro.homeBadgeUrl : intro.awayBadgeUrl
              return (
                <div key={side}>
                  <span className="mb-1 block text-[10px] font-medium text-neutral-400">{side === "home" ? "Home badge" : "Away badge"}</span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => onPickBadge(side)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-xs hover:bg-neutral-700">
                      {url ? "Change" : "Upload"}
                    </button>
                    {url && <img src={url} alt={`${side} badge`} className="h-8 w-8 rounded-full border border-neutral-600 object-cover" />}
                  </div>
                </div>
              )
            })}
          </div>
          <Field label="Intro duration (s)">
            <NumberInput value={intro.durationSeconds} min={1} max={10} onChange={(v) => setIntro((p) => ({ ...p, durationSeconds: v }))} />
          </Field>
        </div>
        <div className="border-t border-neutral-700 pt-3">
          <h3 className="mb-2 text-xs font-semibold text-neutral-300">Scoreboard</h3>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Home team">
              <input type="text" value={scoreboard.homeTeamName} placeholder="Home" className={inputClass}
                onChange={(e) => setScoreboard((s) => ({ ...s, homeTeamName: e.target.value }))} />
            </Field>
            <Field label="Away team">
              <input type="text" value={scoreboard.awayTeamName} placeholder="Away" className={inputClass}
                onChange={(e) => setScoreboard((s) => ({ ...s, awayTeamName: e.target.value }))} />
            </Field>
            <Field label="Home score at start">
              <NumberInput value={scoreboard.homeScore} min={0} step={1} onChange={(v) => setScoreboard((s) => ({ ...s, homeScore: Math.round(v) }))} />
            </Field>
            <Field label="Away score at start">
              <NumberInput value={scoreboard.awayScore} min={0} step={1} onChange={(v) => setScoreboard((s) => ({ ...s, awayScore: Math.round(v) }))} />
            </Field>
          </div>
          <p className="mt-1.5 text-[10px] text-neutral-500">Leave at 0–0 unless the first clip starts mid-match. Goals you mark add to it.</p>
        </div>
      </div>
    </Panel>
  )
}
