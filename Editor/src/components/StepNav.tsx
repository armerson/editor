// The four steps of making a reel. Tabs along the bottom on phones, above
// the step panel on bigger screens.
export type Step = "clips" | "match" | "goals" | "video"

const STEPS: { id: Step; label: string; icon: string }[] = [
  { id: "clips", label: "Clips", icon: "🎞" },
  { id: "match", label: "Match", icon: "🛡" },
  { id: "goals", label: "Goals", icon: "⚽" },
  { id: "video", label: "Video", icon: "⬇" },
]

type Props = { step: Step; onChange: (s: Step) => void; badges?: Partial<Record<Step, string | number>> }

export function StepNav({ step, onChange, badges = {} }: Props) {
  const tab = (s: (typeof STEPS)[number], i: number, phone: boolean) => {
    const active = s.id === step
    return (
      <button key={s.id} type="button" onClick={() => onChange(s.id)} aria-current={active ? "step" : undefined}
        className={phone
          ? `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-yellow-400" : "text-neutral-400"}`
          : `flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold ${active ? "bg-yellow-500 text-black" : "text-neutral-400 hover:bg-neutral-800"}`}>
        <span aria-hidden className={phone ? "text-base leading-none" : ""}>{phone ? s.icon : `${i + 1}.`}</span>
        {s.label}
        {badges[s.id] != null && badges[s.id] !== "" && <span className={`rounded-full px-1.5 text-[10px] ${active && !phone ? "bg-black/20" : "bg-neutral-700 text-neutral-200"}`}>{badges[s.id]}</span>}
      </button>
    )
  }
  return (
    <>
      <nav aria-label="Steps" className="mb-3 hidden gap-1 rounded-xl border border-neutral-800 bg-neutral-900 p-1 md:flex">
        {STEPS.map((s, i) => tab(s, i, false))}
      </nav>
      <nav aria-label="Steps" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-neutral-800 bg-neutral-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {STEPS.map((s, i) => tab(s, i, true))}
      </nav>
    </>
  )
}
