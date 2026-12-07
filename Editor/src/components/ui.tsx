// Small shared form pieces for the editor's side panels.
import { useState, type ReactNode } from "react"
import { inputClass } from "./uiClasses"
import { commitNumber, stepNumber } from "../lib/numberField"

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

/**
 * A side-panel section. With `summary` it folds: closed, it shows its title
 * and a one-line summary (tap to open); `right` (e.g. an on/off switch) stays
 * usable either way. Open/closed is remembered for this visit.
 */
export function Panel({ title, right, children, summary, defaultOpen = true }: { title: string; right?: ReactNode; children: ReactNode; summary?: string; defaultOpen?: boolean }) {
  const key = `quickcut-panel-open:${title}`
  const [open, setOpen] = useState<boolean>(() => {
    if (summary === undefined) return true
    try { const v = sessionStorage.getItem(key); return v === null ? defaultOpen : v === "1" } catch { return defaultOpen }
  })
  const toggle = () => setOpen((o) => {
    try { sessionStorage.setItem(key, o ? "0" : "1") } catch { /* private mode */ }
    return !o
  })
  if (summary === undefined) {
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
  return (
    <div className={`rounded-xl border border-neutral-800 bg-neutral-900 ${open ? "mb-4 p-4" : "mb-2 px-4 py-3"}`}>
      <div className={`flex items-center justify-between gap-3 ${open ? "mb-3" : ""}`}>
        <button type="button" onClick={toggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span className={`inline-block text-xs text-neutral-500 transition-transform ${open ? "rotate-90" : ""}`}>▸</span>
          <h2 className="shrink-0 text-sm font-semibold text-neutral-200">{title}</h2>
          {!open && summary && <span className="truncate text-xs text-neutral-500">{summary}</span>}
        </button>
        {right}
      </div>
      {open && children}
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
/**
 * A number box that keeps what's typed until you finish (leave the box or
 * press Enter), then keeps it within min–max. Applying every keystroke made
 * the box snap back when cleared and cap half-typed numbers, so on phones it
 * wouldn't take the number typed. − and + buttons step it, easier on a phone.
 */
export function NumberInput({ value, min, max, step = 0.5, onChange, className = inputClass, buttons = true }: { value: number; min: number; max?: number; step?: number; onChange: (v: number) => void; className?: string; buttons?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    if (text === null) return
    const v = commitNumber(text, value, min, max)
    setText(null)
    if (v !== value) onChange(v)
  }
  const input = (
    <input type="text" inputMode="decimal" value={text ?? String(value)} className={className}
      onFocus={(e) => { setText(String(value)); e.currentTarget.select() }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur() }} />
  )
  if (!buttons) return input
  const btn = "shrink-0 rounded-md border border-neutral-700 bg-neutral-800 px-2.5 text-sm font-bold text-neutral-200 hover:bg-neutral-700 disabled:opacity-40"
  return (
    <div className="flex items-stretch gap-1">
      <button type="button" aria-label="Less" className={btn} disabled={value <= min} onClick={() => onChange(stepNumber(value, -step, min, max))}>−</button>
      <div className="min-w-0 flex-1">{input}</div>
      <button type="button" aria-label="More" className={btn} disabled={max != null && value >= max} onClick={() => onChange(stepNumber(value, step, min, max))}>+</button>
    </div>
  )
}

/** A light folding section inside a panel: title and one-line summary, tap to open. Open/closed is remembered for this visit. */
export function FoldSection({ title, summary, children, defaultOpen = false }: { title: string; summary: string; children: ReactNode; defaultOpen?: boolean }) {
  const key = `quickcut-fold-open:${title}`
  const [open, setOpen] = useState<boolean>(() => {
    try { const v = sessionStorage.getItem(key); return v === null ? defaultOpen : v === "1" } catch { return defaultOpen }
  })
  const toggle = () => setOpen((o) => {
    try { sessionStorage.setItem(key, o ? "0" : "1") } catch { /* private mode */ }
    return !o
  })
  return (
    <div className="mt-2 border-t border-neutral-800 pt-2">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-2 py-0.5 text-left">
        <span className={`inline-block text-[10px] text-neutral-500 transition-transform ${open ? "rotate-90" : ""}`}>▸</span>
        <span className="text-xs font-semibold text-neutral-200">{title}</span>
        <span className="ml-auto truncate text-[11px] text-neutral-500">{summary}</span>
      </button>
      {open && <div className="mt-2 space-y-2">{children}</div>}
    </div>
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
