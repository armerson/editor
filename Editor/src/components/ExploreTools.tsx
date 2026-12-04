import { PROMOTIONS } from "../lib/promotions"
import { PromoCard } from "./PromoCard"

/** "Explore our tools": every tool, always shown (cards here can't be hidden). */
export function ExploreTools() {
  return (
    <section aria-labelledby="explore-tools" className="mt-6">
      <h2 id="explore-tools" className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">Explore our tools</h2>
      <div className="space-y-2">
        {PROMOTIONS.map((p) => <PromoCard key={p.id} promo={p} dismissible={false} />)}
      </div>
    </section>
  )
}
