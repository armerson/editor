// Small shared form pieces for the editor's side panels.
import type { ReactNode } from "react"
import { inputClass } from "./uiClasses"

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <span className="text-[10px] text-neutral-400">{on ? "Enabled" : "Disabled"}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
        className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors ${on ? "bg-yellow-500" : "bg-neutral-600"}`}>
        <span className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
    </label>
  )
}

export function Panel({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-neutral-200">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-medium text-neutral-400">{label}</span>
      {children}
    </label>
  )
}

/** Number box that ignores non-numbers and clamps to [min, max]. */
export function NumberInput({ value, min, max, step = 0.5, onChange, className = inputClass }: { value: number; min: number; max?: number; step?: number; onChange: (v: number) => void; className?: string }) {
  return (
    <input type="number" min={min} max={max} step={step} value={value} className={className}
      onChange={(e) => {
        const v = parseFloat(e.target.value)
        if (Number.isFinite(v)) onChange(Math.max(min, max != null ? Math.min(max, v) : v))
      }} />
  )
}

/** Rarely needed settings, folded away. */
export function MoreOptions({ children, label = "More options" }: { children: ReactNode; label?: string }) {
  return (
    <details className="group mt-3 rounded-lg border border-neutral-800 bg-neutral-950/40">
      <summary className="cursor-pointer select-none list-none px-3 py-2 text-xs text-neutral-400 hover:text-neutral-200">
        <span className="inline-block transition-transform group-open:rotate-90">▸</span> {label}
      </summary>
      <div className="space-y-2.5 border-t border-neutral-800 p-3">{children}</div>
    </details>
  )
}
