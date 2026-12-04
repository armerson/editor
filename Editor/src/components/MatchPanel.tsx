import type { Dispatch, SetStateAction } from "react"
import type { IntroData, ScoreboardData } from "../types"
import { Field, MoreOptions, NumberInput, Panel, Toggle } from "./ui"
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

/** Match details: teams, badges, date and competition. Feeds the intro card and scoreboard. */
export function MatchPanel({ intro, setIntro, introEnabled, setIntroEnabled, scoreboard, setScoreboard, onPickBadge }: Props) {
  // Team and opponent also name the scoreboard, unless it was renamed separately.
  const setText = (key: "teamName" | "opponent" | "matchDate" | "ageGroup" | "competition", value: string) => {
    setIntro((p) => ({ ...p, [key]: value }))
    if (key === "teamName") setScoreboard((s) => (s.homeTeamName === intro.teamName ? { ...s, homeTeamName: value } : s))
    if (key === "opponent") setScoreboard((s) => (s.awayTeamName === intro.opponent ? { ...s, awayTeamName: value } : s))
  }
  const badge = (side: "home" | "away") => {
    const url = side === "home" ? intro.homeBadgeUrl : intro.awayBadgeUrl
    return (
      <button type="button" onClick={() => onPickBadge(side)} title={`${side === "home" ? "Home" : "Away"} badge`}
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-neutral-600 bg-neutral-800 text-[9px] text-neutral-500 hover:border-yellow-500">
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : "Badge"}
      </button>
    )
  }

  return (
    <Panel title="Match">
      <div className="space-y-2.5">
        <div className="flex items-end gap-2">
          {badge("home")}
          <Field label="Your team"><input type="text" value={intro.teamName} onChange={(e) => setText("teamName", e.target.value)} placeholder="Your club" className={inputClass} /></Field>
        </div>
        <div className="flex items-end gap-2">
          {badge("away")}
          <Field label="Opponent"><input type="text" value={intro.opponent} onChange={(e) => setText("opponent", e.target.value)} placeholder="Opposition" className={inputClass} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Date"><input type="text" value={intro.matchDate} onChange={(e) => setText("matchDate", e.target.value)} placeholder="11 Mar 2026" className={inputClass} /></Field>
          <Field label="Competition"><input type="text" value={intro.competition} onChange={(e) => setText("competition", e.target.value)} placeholder="League or cup" className={inputClass} /></Field>
        </div>
        <MoreOptions>
          <div className="flex items-center justify-between"><span className="text-xs text-neutral-300">Intro card</span><Toggle on={introEnabled} onChange={setIntroEnabled} label="Intro card" /></div>
          <Field label="Age group"><input type="text" value={intro.ageGroup} onChange={(e) => setText("ageGroup", e.target.value)} placeholder="U12" className={inputClass} /></Field>
          <Field label="Intro length (s)"><NumberInput value={intro.durationSeconds} min={1} max={10} onChange={(v) => setIntro((p) => ({ ...p, durationSeconds: v }))} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Scoreboard home name"><input type="text" value={scoreboard.homeTeamName} placeholder="Home" className={inputClass} onChange={(e) => setScoreboard((s) => ({ ...s, homeTeamName: e.target.value }))} /></Field>
            <Field label="Scoreboard away name"><input type="text" value={scoreboard.awayTeamName} placeholder="Away" className={inputClass} onChange={(e) => setScoreboard((s) => ({ ...s, awayTeamName: e.target.value }))} /></Field>
            <Field label="Home score at start"><NumberInput value={scoreboard.homeScore} min={0} step={1} onChange={(v) => setScoreboard((s) => ({ ...s, homeScore: Math.round(v) }))} /></Field>
            <Field label="Away score at start"><NumberInput value={scoreboard.awayScore} min={0} step={1} onChange={(v) => setScoreboard((s) => ({ ...s, awayScore: Math.round(v) }))} /></Field>
          </div>
          <p className="text-[10px] text-neutral-500">Start score: only if the first clip begins mid-match. Goals you mark add to it.</p>
        </MoreOptions>
      </div>
    </Panel>
  )
}
