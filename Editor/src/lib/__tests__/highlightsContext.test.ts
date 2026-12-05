import { describe, expect, it } from "vitest"
import { describePatch, displayDate, parseHighlightsContext, safeImage } from "../highlightsContext"

describe("highlights context from another site", () => {
  it("fills teams, badges, line-ups, details, sponsors and colour", () => {
    const p = parseHighlightsContext({
      format: "quickcut.highlights-context.v1",
      team: { name: "Ambassadors FC", badge: "data:image/png;base64,AAA", formation: "4-4-2", lineup: [{ number: 1, name: "Ryan Lyttle" }, { number: "7", name: "Daniel  Greer" }, { name: "Sub Person" }, { name: "" }] },
      opponent: { name: "Bessbrook United", badge: "https://www.ambassadorsfc.org/assets/badges/bessbrookunited.png" },
      date: "2026-12-06",
      competition: "Alan Wilson Cup",
      sponsors: ["data:image/webp;base64,BB", "javascript:alert(1)", "https://x.org/a.png"],
      accentColor: "#2547C6",
    })!
    expect(p.intro).toEqual({
      teamName: "Ambassadors FC", opponent: "Bessbrook United", homeBadgeUrl: "data:image/png;base64,AAA",
      awayBadgeUrl: "https://www.ambassadorsfc.org/assets/badges/bessbrookunited.png", matchDate: "6 Dec 2026", competition: "Alan Wilson Cup",
    })
    expect(p.scoreboard).toEqual({ homeTeamName: "Ambassadors FC", awayTeamName: "Bessbrook United", accentColor: "#2547C6" })
    expect(p.lineups).toEqual({ enabled: true, homeText: "1 Ryan Lyttle\n7 Daniel Greer\nSub Person", homeFormation: "4-4-2" })
    expect(p.sponsorLogoUrls).toEqual(["data:image/webp;base64,BB", "https://x.org/a.png"])
    expect(describePatch(p)).toBe("teams, badges, line-ups, match details, sponsors and club colour")
  })

  it("changes only what was sent, and ignores junk", () => {
    expect(parseHighlightsContext({ competition: "League" })).toEqual({ intro: { competition: "League" }, scoreboard: {} })
    expect(parseHighlightsContext({ accentColor: "red" })).toBeNull()
    expect(parseHighlightsContext("hello")).toBeNull()
    expect(parseHighlightsContext({ team: { lineup: "not a list" } })).toBeNull()
  })

  it("only accepts image data: and https: addresses", () => {
    expect(safeImage("http://x.org/a.png")).toBe("")
    expect(safeImage("data:text/html;base64,AA")).toBe("")
    expect(safeImage("https://x.org/a b.png")).toBe("")
    expect(safeImage("data:image/svg+xml;utf8,<svg/>")).toBe("data:image/svg+xml;utf8,<svg/>")
    expect(safeImage(`data:image/png;base64,${"A".repeat(2_000_001)}`)).toBe("")
  })

  it("shows ISO dates the QuickCut way", () => {
    expect(displayDate("2026-03-11")).toBe("11 Mar 2026")
    expect(displayDate("Sat 6 Dec")).toBe("Sat 6 Dec")
  })
})
