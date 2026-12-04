// Our other tools, shown as small cards while a video is made, when it's
// finished, and in "Explore our tools". Edit this list to change them; give
// a tool a `url` when it has a public page (no url shows "Coming soon").
export type Promotion = {
  id: string
  title: string
  blurb: string
  icon: string
  url?: string
  cta?: string
}

export const PROMOTIONS: Promotion[] = [
  {
    id: "analysis",
    title: "QuickCut Analysis",
    blurb: "Free match analysis: tag moments as you watch, add coaching notes, and review clips with your players. Footage stays on your device.",
    icon: "🎯",
    url: "/?workspace=analysis",
    cta: "Try it",
  },
  {
    id: "tournaments",
    title: "Tournament manager",
    blurb: "Run your tournament online: fixtures, live scores and tables on one page for teams and parents.",
    icon: "🏆",
    url: "https://events.ambassadorsfc.org",
    cta: "Take a look",
  },
]

/** A different tool each time, so the cards don't repeat on the same screen. */
export const promotionFor = (slot: "rendering" | "done") => PROMOTIONS[slot === "rendering" ? 0 : 1 % PROMOTIONS.length]
