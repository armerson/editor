// A small, quiet card about another of our tools. Never blocks anything;
// closing one hides it on this device.
import { useState } from "react"
import type { Promotion } from "../lib/promotions"

const HIDDEN_KEY = "quickcut-hidden-promos"
const hidden = (): string[] => { try { return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]") } catch { return [] } }

type Props = { promo: Promotion; label?: string; dismissible?: boolean }

export function PromoCard({ promo, label, dismissible = true }: Props) {
  const [gone, setGone] = useState(() => dismissible && hidden().includes(promo.id))
  if (gone) return null
  const hide = () => {
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...new Set([...hidden(), promo.id])])) } catch { /* private mode */ }
    setGone(true)
  }
  return (
    <aside className="relative flex gap-3 rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 text-left" aria-label={promo.title}>
      <span aria-hidden className="text-xl leading-none">{promo.icon}</span>
      <div className="min-w-0 flex-1 pr-4">
        {label && <p className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</p>}
        <p className="text-sm font-semibold text-neutral-200">{promo.title}</p>
        <p className="mt-0.5 text-xs text-neutral-400">{promo.blurb}</p>
        {promo.url ? (
          <a href={promo.url} {...(promo.url.startsWith("/") ? {} : { target: "_blank", rel: "noreferrer" })} className="mt-1.5 inline-block text-xs font-semibold text-yellow-400 hover:underline">{promo.cta ?? "Find out more"} →</a>
        ) : (
          <span className="mt-1.5 inline-block rounded-full bg-neutral-800 px-2 py-0.5 text-[10px] font-semibold text-neutral-400">Coming soon</span>
        )}
      </div>
      {dismissible && (
        <button type="button" onClick={hide} aria-label={`Hide ${promo.title}`} className="absolute right-2 top-1.5 text-neutral-600 hover:text-neutral-300">×</button>
      )}
    </aside>
  )
}
