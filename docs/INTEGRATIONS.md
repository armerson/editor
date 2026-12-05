# QuickCut integrations

QuickCut works on its own: no account, no ClubOS sign-in, nothing uploaded.
Other tools can optionally exchange **plain files** or **browser messages**
with the Analysis workspace. Every message-based connection is approved by
the coach, site by site. Video never leaves the device through these
interfaces; only match details, tags, notes and player names do, and only
when the coach allows it.

Code: `Editor/src/analysis/interop.ts` (tested in `__tests__/interop.test.ts`).

## 1. Files (Analysis → settings → "Import match details or events…")

### Match details and squad: `quickcut.match-context.v1`

For ClubOS fixtures, teams and player records.

```json
{
  "format": "quickcut.match-context.v1",
  "title": "U14s v Rivals",
  "fixture": { "home": "Example FC", "away": "Rivals", "date": "2026-12-06", "competition": "League" },
  "squad": [{ "name": "Sam", "number": 4 }, { "name": "Jo" }]
}
```

Sets the analysis title (from `title`, or "home v away · date") and adds the
squad to the player list (existing names are kept). For youth teams send
first names only.

### Events: `quickcut.events.v1`

For Veo or other analysis exports, Football Studio and Training Board.

```json
{
  "format": "quickcut.events.v1",
  "video": "match.mp4",
  "events": [
    { "time": "12:34", "category": "Pressing", "players": ["Sam"], "note": "Trigger on the back pass" },
    { "time": 1830.5, "category": "Goals and chances", "start": 1822, "end": 1836 }
  ]
}
```

- `time`: seconds or `m:ss` / `h:mm:ss`. If event times count from kick-off
  rather than from the start of the video, the coach sets "Event times start
  at … s of this video" (or taps "Use current time (kick-off)") first.
- `category`: matched to an existing category by name (case and punctuation
  ignored); unknown labels become new categories.
- `start` / `end` (optional): the clip; otherwise the analysis's clip window
  (default 5 s before and after) is used.
- Events outside the video, or already tagged at the same time and category,
  are skipped.

A plain JSON array of the same event objects also works, and so does
QuickCut's own review JSON (below), so analyses can be passed between coaches.

### Events as CSV

Any CSV with a header row and a time column, e.g. a Veo or spreadsheet
export. Recognised headers (any case): time / timestamp / seconds /
moment_seconds; category / tag / type / event / label; player / players
(several separated by `;`); note / notes / comment / description; start / end.

### Team stats for the highlights reel: `quickcut.match-stats.v1`

Highlights → Match → Match stats → "Import Veo stats…" (or paste under More
options). Fills the stats card shown before the outro.

```json
{
  "format": "quickcut.match-stats.v1",
  "source": "Stats: Veo",
  "rows": [
    { "label": "Possession", "home": 54, "away": 46, "unit": "%" },
    { "label": "Shots", "home": 14, "away": 8 }
  ]
}
```

`home` is always the coach's team. The same button also reads a Veo match
report as it comes from Veo, or as the club's Veo tool returns it
(`veo_get_match_report` / `veo_get_combined_match_report`: `stats.<section>.<metric>`
with `{ "own", "opponent" }`, or Veo's `{ "full_time": { "own", "opponent" } }`).
"own" becomes your team. Possession, shots, shots on target, corners, free
kicks, fouls, passes, pass accuracy and distance are used when present;
rates given as 0–1 are shown as percentages. Up to 12 rows; 10 fit on the card.

Line-ups are typed or pasted in the Match step (one player per line, shirt
number first; after the 11th are subs). Veo only knows shirt numbers, so
names come from the coach.

## 2. Files out (Analysis → Review / Export)

| What | Format | For |
| --- | --- | --- |
| Review report | `quickcut-analysis-report` JSON: `countedFromTags` (counts of the coach's tags, never automatic statistics), `enteredByCoach` (observations, training priorities), `moments` | Player development reviews, ClubOS records |
| Moments | CSV, one row per moment | Spreadsheets |
| Analysis project | `.quickcut-analysis.json` (tags, notes, drawings, playlists; no video) | Another coach's QuickCut, backups |
| Annotated still | PNG, 1600×900 | Graphics Studio, Football Studio tactical boards, Training Board drills |
| Coaching video | MP4 (H.264 + AAC), 720p/1080p, made on the device | Sharing with players |

## 3. Browser messages (for apps that open QuickCut)

An app can open QuickCut in a window or iframe and talk to it with
`window.postMessage`. When the Analysis workspace loads in a window opened by
another page it sends `{ type: "quickcut:ready", version: 1 }` to the opener.

| Message to QuickCut | What happens |
| --- | --- |
| `{ type: "quickcut:context", payload: <match-context.v1> }` | Adds match details and squad |
| `{ type: "quickcut:events", payload: <events.v1>, offset?: seconds }` | Adds moments to the video on screen |
| `{ type: "quickcut:get-report" }` | Replies `{ type: "quickcut:report", payload: <report JSON> }` to the sender |

**Highlights.** The Highlights workspace (`?workspace=highlights`, the
default) sends `{ type: "quickcut:ready", version: 1, workspace: "highlights" }`
to its opener and accepts:

| Message to QuickCut | What happens |
| --- | --- |
| `{ type: "quickcut:highlights-context", payload: <highlights-context.v1> }` | Fills teams, badges, line-ups, date, competition, sponsors and club colour, and opens the Match step |

```json
{
  "format": "quickcut.highlights-context.v1",
  "team": { "name": "Example FC", "badge": "data:image/png;base64,…", "formation": "4-4-2",
            "lineup": [{ "number": 1, "name": "Alex Smith" }] },
  "opponent": { "name": "Rivals", "badge": "https://example.org/rivals.png" },
  "date": "2026-12-06",
  "competition": "League Cup",
  "ageGroup": "",
  "sponsors": ["data:image/png;base64,…"],
  "accentColor": "#2547c6"
}
```

`team` is always the coach's own side, home or away. Everything is optional
and only what's sent changes. Images must be `data:image/…` (under 2 MB) or
`https:`; QuickCut shrinks them and keeps them in the project, so send data
URLs if your images don't allow cross-site fetching (CORS). Up to 8 sponsors,
23 players a side (after the 11th are subs). For youth teams send first names
only.

The first message from a site shows the coach a permission question naming
the site; the answer is remembered on that device. Adding data and reading
the review are separate permissions. Browsers may give an iframe on another
site its own separate storage, so open QuickCut in a window (as below) to
work with the coach's saved analyses. Messages from sites the
coach refuses are ignored. Open QuickCut with `?workspace=analysis` to land
in the Analysis workspace.

```js
const qc = window.open("https://<quickcut-address>/?workspace=analysis")
window.addEventListener("message", (e) => {
  if (e.data?.type === "quickcut:ready") qc.postMessage({ type: "quickcut:context", payload: context }, "*")
  if (e.data?.type === "quickcut:report") saveReview(e.data.payload)
})
```

## 4. Not included (by design)

- No required ClubOS sign-in or dependency; QuickCut stays standalone.
- No automatic player tracking or detected statistics: counts are only ever
  of what the coach tagged, and are labelled that way.
- No upload of footage or personal information to analytics services.
