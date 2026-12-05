// Line-ups (after the intro) and match stats (before the outro): the two
// optional cards in the Match step. Data model and imports: lib/matchCards.ts.
import { useRef, useState, type Dispatch, type SetStateAction } from "react"
import { DEFAULT_STAT_ROWS, importStats, parseLineupText, type LineupsState, type StatsState } from "../lib/matchCards"
import { Field, MoreOptions, NumberInput, Panel, Toggle } from "./ui"
import { inputClass } from "./uiClasses"

const smallInput = "w-full rounded-md border border-neutral-700 bg-neutral-800 px-1.5 py-1 text-center text-xs text-white placeholder-neutral-600 focus:border-neutral-500 focus:outline-none"

type LineupsProps = {
  lineups: LineupsState
  setLineups: Dispatch<SetStateAction<LineupsState>>
  homeName: string
  awayName: string
}

/** Starting line-ups for both teams, typed or pasted one player per line. */
export function LineupsPanel({ lineups, setLineups, homeName, awayName }: LineupsProps) {
  const set = (patch: Partial<LineupsState>) => setLineups((l) => ({ ...l, ...patch }))
  // Typing a line-up turns the card on (once); the switch still turns it off.
  const setText = (key: "homeText" | "awayText", value: string) =>
    setLineups((l) => ({ ...l, [key]: value, enabled: l.enabled || (!l.homeText.trim() && !l.awayText.trim() && !!value.trim()) }))

  const team = (key: "homeText" | "awayText", formationKey: "homeFormation" | "awayFormation", name: string, fallback: string) => {
    const count = parseLineupText(lineups[key]).length
    return (
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="truncate text-[10px] font-medium text-neutral-400">{name || fallback}</span>
          <span className={`shrink-0 text-[10px] ${count > 11 ? "text-neutral-400" : count === 11 ? "text-green-400" : "text-neutral-500"}`}>
            {count > 11 ? `11 + ${count - 11} subs` : `${count}/11`}
          </span>
        </div>
        <textarea value={lineups[key]} onChange={(e) => setText(key, e.target.value)} rows={8}
          placeholder={"1 Alex Smith\n2 Sam Jones\n…"} className={`${inputClass} resize-y font-mono leading-5`} aria-label={`${name || fallback} line-up`} />
        <input type="text" value={lineups[formationKey]} onChange={(e) => set({ [formationKey]: e.target.value })}
          placeholder="Formation (e.g. 4-4-2)" className={`${inputClass} mt-1.5`} aria-label={`${name || fallback} formation`} />
      </div>
    )
  }

  return (
    <Panel title="Line-ups" right={<Toggle on={lineups.enabled} onChange={(v) => set({ enabled: v })} label="Line-ups card" />}>
      <p className="mb-2.5 text-[10px] text-neutral-500">
        Shown after the intro, with both badges. One player per line, shirt number first. Anyone after the 11th is listed as a sub.
        For youth teams, first names only is fine.
      </p>
      <div className="flex gap-2">
        {team("homeText", "homeFormation", homeName, "Your team")}
        {team("awayText", "awayFormation", awayName, "Opponent")}
      </div>
      <MoreOptions>
        <Field label="Card length (s)"><NumberInput value={lineups.durationSeconds} min={3} max={15} step={1} onChange={(v) => set({ durationSeconds: v })} /></Field>
      </MoreOptions>
    </Panel>
  )
}

type StatsProps = {
  stats: StatsState
  setStats: Dispatch<SetStateAction<StatsState>>
  homeName: string
  awayName: string
  toast: (msg: string) => void
}

/** Team stats (possession, shots…), typed in or imported from a Veo match report. */
export function StatsPanel({ stats, setStats, homeName, awayName, toast }: StatsProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pasted, setPasted] = useState("")
  const set = (patch: Partial<StatsState>) => setStats((s) => ({ ...s, ...patch }))
  const setRow = (i: number, patch: Partial<StatsState["rows"][number]>) =>
    setStats((s) => {
      const rows = s.rows.map((r, j) => (j === i ? { ...r, ...patch } : r))
      // Typing the first number turns the card on (once).
      const firstNumber = !s.rows.some((r) => r.home !== "" || r.away !== "") && (patch.home || patch.away)
      return { ...s, rows, enabled: s.enabled || !!firstNumber }
    })

  const applyImport = (text: string) => {
    let json: unknown
    try { json = JSON.parse(text) } catch { toast("That isn't a stats file (JSON) QuickCut can read"); return }
    const found = importStats(json)
    if (!found) { toast("No team stats found in that file"); return }
    setStats((s) => ({ ...s, enabled: true, rows: found.rows, source: found.source || s.source }))
    setPasted("")
    toast(`${found.rows.length} stats imported`)
  }

  const complete = stats.rows.filter((r) => r.label.trim() && r.home !== "" && r.away !== "").length

  return (
    <Panel title="Match stats" right={<Toggle on={stats.enabled} onChange={(v) => set({ enabled: v })} label="Match stats card" />}>
      <p className="mb-2.5 text-[10px] text-neutral-500">
        Shown before the outro. Fill in what you have; rows left blank are skipped. Import the match report from Veo to fill them in.
      </p>
      <div className="mb-2.5 flex gap-1.5">
        <button type="button" onClick={() => fileRef.current?.click()}
          className="flex-1 rounded-lg border border-yellow-600/60 bg-yellow-500/10 px-3 py-1.5 text-xs font-medium text-yellow-300 hover:bg-yellow-500/20">
          Import Veo stats…
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden"
          onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) applyImport(await f.text()) }} />
      </div>

      <div className="grid grid-cols-[1fr_3.5rem_3.5rem_1.25rem] items-center gap-1.5 text-[10px] text-neutral-400">
        <span>Stat</span>
        <span className="truncate text-center" title={homeName || "Your team"}>{homeName || "Yours"}</span>
        <span className="truncate text-center" title={awayName || "Opponent"}>{awayName || "Opp."}</span>
        <span />
        {stats.rows.map((r, i) => (
          <Row key={i} row={r} onChange={(p) => setRow(i, p)} onDelete={() => setStats((s) => ({ ...s, rows: s.rows.filter((_, j) => j !== i) }))} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <button type="button" onClick={() => setStats((s) => ({ ...s, rows: [...s.rows, { label: "", home: "", away: "" }] }))}
          disabled={stats.rows.length >= 12} className="text-xs text-yellow-400 hover:text-yellow-300 disabled:text-neutral-600">+ Add a stat</button>
        <span className="text-[10px] text-neutral-500">{complete} on the card{complete > 10 ? " (first 10 shown)" : ""}</span>
      </div>

      <MoreOptions>
        <Field label="Credit line"><input type="text" value={stats.source} onChange={(e) => set({ source: e.target.value })} placeholder="Stats: Veo" className={inputClass} /></Field>
        <Field label="Card length (s)"><NumberInput value={stats.durationSeconds} min={3} max={15} step={1} onChange={(v) => set({ durationSeconds: v })} /></Field>
        <Field label="Or paste a Veo report (JSON)">
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={3} className={`${inputClass} font-mono`} placeholder='{"stats": {"overview": {"possession": {"own": 54, "opponent": 46}}}}' />
        </Field>
        <div className="flex gap-2">
          <button type="button" disabled={!pasted.trim()} onClick={() => applyImport(pasted)}
            className="rounded-lg border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:text-neutral-600">Use pasted stats</button>
          <button type="button" onClick={() => set({ rows: DEFAULT_STAT_ROWS.map((r) => ({ ...r })), source: "" })}
            className="rounded-lg border border-neutral-700 px-3 py-1 text-xs text-neutral-400 hover:bg-neutral-800">Reset rows</button>
        </div>
      </MoreOptions>
    </Panel>
  )
}

function Row({ row, onChange, onDelete }: { row: StatsState["rows"][number]; onChange: (p: Partial<StatsState["rows"][number]>) => void; onDelete: () => void }) {
  // Numbers only (decimal point allowed); the unit ("%", "km") sits on the label.
  const clean = (v: string) => v.replace(",", ".").replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 7)
  return (
    <>
      <div className="flex min-w-0 items-center gap-1">
        <input type="text" value={row.label} onChange={(e) => onChange({ label: e.target.value })} placeholder="Stat" className={`${smallInput} text-left`} aria-label="Stat name" />
        {row.unit ? <span className="shrink-0 text-[10px] text-neutral-500">{row.unit.trim()}</span> : null}
      </div>
      <input type="text" inputMode="decimal" value={row.home} onChange={(e) => onChange({ home: clean(e.target.value) })} className={smallInput} aria-label={`${row.label || "Stat"}, your team`} />
      <input type="text" inputMode="decimal" value={row.away} onChange={(e) => onChange({ away: clean(e.target.value) })} className={smallInput} aria-label={`${row.label || "Stat"}, opponent`} />
      <button type="button" onClick={onDelete} title="Remove this stat" aria-label={`Remove ${row.label || "stat"}`} className="text-neutral-500 hover:text-red-400">×</button>
    </>
  )
}
