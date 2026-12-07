# QuickCut 2.0: audit and plan

QuickCut is a football **highlights reel generator**: pick a club and team,
add clips, mark goals and scorers, and the scoreboard updates itself. Speed
and simplicity come first; it is not a general video editor. Analysis is an
optional, separate tab for coaches.

Work happens on the `quickcut-2` branch. **Do not use a `claude/` branch name**:
`.github/workflows/auto-merge-claude.yml` merges any `claude/**` branch
straight into `main` (with `-X theirs`), which would ship unfinished work.

## 1. Audit (December 2026)

| Area | Finding | Status |
| --- | --- | --- |
| Layout | `Editor/` (React 19 + Vite web app), `Editor/server/` (Express + Remotion render server, SQLite jobs and accounts, deployed to Railway via the root `Dockerfile`), `Renderer/` (Remotion composition, React 18, also deployed to Remotion Lambda by a workflow), `Backend/` (old prototype) | `Backend/` removed (it only printed "deprecated" and exited) |
| Size | `Editor/src/App.tsx` is ~1,900 lines: state, persistence, timeline, preview and render all in one component | Refactor in phase 3 |
| Versions | Editor React 19, Renderer React 18; Remotion `^4.0.0` in Renderer vs `^4.0.435` in the server | Align in phase 2 with the web renderer |
| Type safety | Renderer did not type-check (timing helper lost the clip type; null-safety gaps) | Fixed |
| Lint | 3 errors (ref written during render, two fast-refresh exports) | Fixed |
| Tests | None | Added: reel timing (Renderer) and render-job ownership (server) |
| Auth: JWT secret | Fell back to the public string `dev-secret-change-in-prod` when `JWT_SECRET` was unset, so anyone could forge sign-ins | Fixed: random secret per run when unset (sign-ins reset on restart), warning logged |
| Auth: beta token | `VITE_BETA_TOKEN` was used as a fallback, which builds the token into the public app for every visitor | Fixed: never read from the build; testers enter it or open a `?bypass=` link (the parameter is removed from the address straight away) |
| Render jobs | Anyone with a job id could read any job | Fixed: jobs record their owner (account email, or "beta" for the shared token); only the owner can follow them; older jobs without an owner stay readable |
| Rendered files | `/renders/<uuid>.mp4` is public to anyone with the link (unguessable id) | Acceptable for sharing; review with local rendering (phase 2 removes most server renders) |
| Footage privacy | Clips are uploaded to Firebase Storage for server rendering; storage rules are not in the repository | **Check in the Firebase console** that clips are not publicly listable; phase 2 makes upload optional (local rendering needs none) |
| Registration | Anyone can register a free account (2 renders/month) | Product decision; unchanged |
| CORS | Defaults to `*` (tokens are bearer headers, not cookies) | Set `CORS_ORIGIN` to the app's address in Railway |
| Logging | Firebase config printed to the browser console | Removed |
| Cost | Railway render server, optional Remotion Lambda, Firebase Storage | Phase 2 moves rendering to the device; server stays as a fallback until local rendering is proven |

## 2. Phases

Each phase is tested and verified before the next. The working server
renderer is not removed until local rendering has been proven.

1. **Audit, security, cleanup** *(done; see above)*.
2. **Local rendering** *(done; see section 2a)*. Reuse the approach proven in the
   Ambassadors FC Graphics Studio (`apps/graphics-studio/src/video/` in
   `armerson/ambassadors-fc-website`): `@remotion/web-renderer`
   (`renderMediaOnWeb`, `canRenderMediaOnWeb`) with WebCodecs, H.264 video and
   AAC audio via Mediabunny's encoder where the browser lacks one, MP4 out.
   720p and 1080p; progress, cancel, clear errors; no upload needed.
   Benchmark a realistic 2–3 minute reel (10–20 clips) on a laptop and a
   phone. Keep "Render on server" as a fallback button.
3. **Highlights workflow** *(done; see section 2b)*. Split `App.tsx` (project state, persistence,
   timeline, preview, render) without changing behaviour; then batch import,
   auto-trim around marked goals, quick score corrections, goal replays and
   optional slow motion, scoreboard styles, saved club branding, landscape /
   square / vertical, autosave and recovery, native share (WhatsApp).
   Target: a complete reel ready to export in under five minutes.
4. **Analysis tab** (separate and optional): full-match and clip import,
   precise scrubbing, frame stepping, slow motion, freeze frames, arrows and
   paths, player circles and spotlights, highlighted areas, text and timed
   annotations, microphone commentary and voiceovers, tagged moments
   (attacking, defending, transition, pressing, set pieces, individual
   development, positives, areas to improve), grouped into short coaching
   review videos. Reuses the same player, clips and renderer.
5. **Integration interfaces.** Documented JSON imports for match details,
   club profiles, goals and event timestamps (Veo exports, COMET fixtures and
   results, club websites, Match/Training Board, Graphics Studio, Post Queue,
   local AI analysis). No undocumented APIs, no Ambassadors FC account needed.
6. **Verification and documentation.** Regression tests for timing,
   scoreboard, cropping and exports; preview-versus-render checks; user guide.

## 2a. Phase 2 results

- **"Make video on this device"** panel above the server button: 720p or
  1080p, support check, progress with elapsed time and frame count, Cancel,
  preview, Share (native share sheet, e.g. WhatsApp) and Download MP4. Clips
  stay as local files: nothing is uploaded. The renderer loads only when used.
  "Render Video" (server) is unchanged as the fallback.
- Same composition as the server: `Renderer/src` is imported by the Editor
  (`Editor/src/localRender/renderLocal.ts`). `mediaMode: "browser"` switches
  clips and music to `@remotion/media` (`Video`/`Audio`); the server keeps
  `OffthreadVideo`/`Audio`.
- Remotion pinned to **4.0.544** everywhere (Renderer, Editor, server);
  Renderer moved to React 19. Server bundle and render re-checked on 4.0.544.
- Encoding: H.264 + AAC MP4 via WebCodecs and Mediabunny, with Mediabunny's
  WebAssembly AAC encoder loaded only where the browser has none.
  `hardwareAcceleration: "no-preference"` (hardware where available, software
  otherwise; "prefer-hardware" fails on machines without an encoder).
- The "Cannot render yet" box now checks the on-device project (local clips
  count); the server button still requires uploads.
- **Benchmark** (`Editor/bench.html?clips=15&seconds=12&quality=720p&audio=1`,
  clips in `Editor/public/bench/`, not committed): a 3-minute reel (15 clips,
  music, scoreboard, intro/outro) rendered at 720p in **3 min 16 s** (0.95×
  real time) on a 4-core cloud machine with **software encoding only**, 68 MB.
  Laptops and phones with hardware encoders should be faster; still to be
  measured on real devices. A 12-second reel in the app took 8 s.
- Still to do: measure on a phone; decide when the server renderer can be
  retired (not before local rendering is proven on club devices).

## 2b. Phase 3 results

- **`App.tsx` split** (1,935 → ~950 lines, most of it the preview player and layout). Pure logic moved to tested modules:
  `lib/reelPlan.ts` (play order, start times, reel time → clip),
  `lib/projectFile.ts` (save/render JSON, final score, captions),
  `lib/media.ts` (thumbnails, natural sort, image shrinking), `lib/settings.ts`.
  Panels are components: `GoalDialog`, `GoalClipsPanel`, `ClipList`,
  `ClipSettingsPanel`, `MatchPanel`, `OutroPanel`, `MusicPanel`, `ui`.
  The preview player (two video elements) stays in `App.tsx`.
- **Preview fixed**: a leftover debug "crop" box (red/green borders, fixed
  200×300 window) wrapped the preview and unmounted the main video during
  reel playback. Removed with `CropOverlay`/`VideoWithCrop`; the preview now
  fills the frame (`object-fit: cover`) exactly as the renderer does.
- **Batch import**: pick or drag-and-drop many files; they're added in natural
  name order (`clip 2` before `clip 10`), three at a time, with progress.
- **Local-first footage**: clips are kept in the browser (IndexedDB) and are
  no longer uploaded when added. They upload only if "Render on server" is
  chosen. Badges and sponsor logos are shrunk and stored in the project as
  data URLs, so saved club branding keeps them without any upload.
- **Goals**: G no longer types "g" into the scorer box; recent scorers are
  one tap; marking a goal trims the clip to a configurable window (default
  6 s before, 3 s after, covering every goal in the clip); "Trim all clips
  around goals" does the whole reel. A goals list shows every goal in order
  with the running score, a team switch (⇄), scorer edit and delete.
- **Score corrections**: the outro's final score now defaults to the score
  from the goals (typed scores still win, with a warning and a one-tap fix
  when they disagree). Scoreboard "start score" is labelled as such.
- **Replays**: each goal can have a replay after its clip (slow motion by
  default, 3 s before to 1.5 s after the goal). One shared function,
  `Renderer/src/lib/replays.ts`, builds them for the preview, the device
  render and the server render, so all three match. Replays show a REPLAY
  badge, are muted and never change the score.
- **Recovery**: autosave every 2 s and when the page is hidden; restoring
  replays clips from the device copy, so a reload keeps the footage.
- Club-neutral defaults (no Ambassadors name pre-filled). Storage keys are
  unchanged, so QuickCut 1 projects and drafts still load.
- Not done in this phase: scoreboard styles (one style for now) and a
  measured five-minute run-through by a coach.

## 2b+. Scoreboard looks, line-ups and match stats (December 2026)

- **Scoreboard looks** (Match → Scoreboard look): Classic (default; older
  projects unchanged), TV (broadcast bar with badges, clock and the score on
  the club colour) and Minimal (small pill, good for vertical). Look and club
  colour save with the project and with club branding. Colours are checked as
  hex so a project file can't inject CSS.
- **Line-ups card** after the intro: both badges, team names, optional
  formations, starting XI with shirt numbers, subs after the 11th. Typed or
  pasted one player per line in the Match step; fits 11 + subs in landscape,
  square and vertical.
- **Match stats card** before the outro: your team v opponent with bars, in
  the club colour. Typed, or imported from a Veo match report
  (`docs/INTEGRATIONS.md`, `quickcut.match-stats.v1`).
- Timing: the intro slot is intro card + line-ups and the outro slot is stats
  + outro card (`Renderer/src/components/CardSlots.tsx`, `cardFrames`). The
  editor preview, device render and server render all take their lengths from
  `cardFrames`, so they match; projects without the new cards are exactly as
  long as before (tested).
- Server fallback fix: the render server's schema dropped fields it didn't
  list, so server renders lost goal replays, the QuickCut credit and the new
  fields. They're now in `Editor/server/src/projectSchema.ts` (tested).
- **Card background** (Match → Card background): one background behind the
  intro, line-ups, stats and outro: Dark (default; older projects unchanged),
  Club colour (darkened gradient) or Photo (darkened, adjustable; stored as a
  ~1600px WebP data URL in the project, so server renders need no upload).
  Saved with club branding (`Renderer/src/components/CardBackground.tsx`).
- Fix: in square and vertical the intro card's badges were sized for
  landscape and ran off both sides; they now fit the frame width.
- Not yet checked on a real phone.

## 2c. Simpler UI (agreed December 2026, done)

Done: four steps (bottom tabs on phones, a column beside the preview on
computers), "More options" folds, no clip list, last club branding applied
to new reels, one "Make video" with other options folded, timeline that
fits itself with a "Zoom in to trim" toggle. The original list:

1. Four steps (Clips → Match → Goals → Make video), as bottom tabs on
   phones; each shows only what it needs. Drop the phone side panel.
2. "More options" for rarely used settings: Save/Load/Export JSON (move to
   a small menu; autosave covers most use), clip role, music start/end/fade
   (keep track + volume visible), scoreboard start score and separate
   scoreboard names (auto-filled from Team/Opponent), minute marker, scorer
   toggles, goal before/after seconds and slow-motion setting.
3. Remove the separate clip list; the timeline shows every clip.
4. Remember the last club branding and apply it to new reels.
5. One finish button: "Make video" (720p default on phones); 1080p and
   "Render on server" tucked underneath; problems box only when blocking.
6. Timeline fits itself; replace the zoom slider with "zoom to clip".

## 2d. Product direction (agreed December 2026)

- **Free highlights for everyone**, no account, nothing uploaded. Keep the
  server renderer, Firebase and Railway as a fallback for a few weeks; add a
  server-render counter, and if it's rarely used: move music search to a
  Vercel function, remove server rendering, Firebase and accounts, and shut
  down Railway.
- **Analysis is free** too (decided with the Video Analysis Studio brief;
  this replaces the earlier "paid extra" idea), as part of the wider ClubOS
  football software. See section 2e.
- Before charging: check Remotion's licence terms for paid use, and music
  licences.
- **Launch checklist**: simpler UI (2c), iPhone testing, optional "Made with
  QuickCut" end card (on by default), installable app (PWA), privacy and
  safeguarding page, one-page site with a 30 s demo reel. Google Play later
  ($25); Apple App Store only once demand is proven ($99/year).
- Pitch: "Match highlights in 5 minutes, on your phone. Free. Your footage
  never leaves your device." Start with Ambassadors teams, then opposing
  clubs, leagues, the county FA, and Veo/club volunteer groups.
- Owner to-do (settings): Railway JWT_SECRET and CORS_ORIGIN, Firebase
  Storage rules, Vercel failure emails, consider removing
  .github/workflows/auto-merge-claude.yml.
- Launch items done: installable app (icons, manifest, offline helper that
  always loads the newest version when online and opens offline),
  optional "Made with QuickCut" outro credit (Video → Other options; on by
  default), "Free up space" for stored clips, privacy and safeguarding page
  (`/privacy.html`). Still to do: iPhone testing, one-page site and demo reel,
  and deciding whether to drop the beta sign-in screen for a free launch.
- Small follow-ups: "clear old footage" (IndexedDB copies of big files fill
  phones), tell coaches to download short clips from Veo.

## 2e. Video Analysis Studio

A second workspace beside Highlights (switch at the top; both stay open so
nothing is lost). Code in `Editor/src/analysis/`; the Highlights workflow is
unchanged. Model and storage are plain data (`model.ts`, tested):
tags hold times against a source video; videos are never copied into the
project file. Source videos are kept in this browser (IndexedDB,
`analysis:<id>`), protected from "Free up space", and relinked by name and
size if missing.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Playback (0.25–2×, frame steps, ±5 s / ±1 s skips, fullscreen incl. iPhone native), scrubber with colour-coded markers, one-tap tagging (9 default categories + custom, keys 1–9), clip window before/after, adjustable start/end (buttons and `[` `]`), players, notes, category/player filters, half-time point, autosave, export/import, relinking | **Done** |
| 2 | Drawings (arrow, dashed run, curve with bend handle, player ring, spotlight with dimming, defensive line, shaded zone, pen, text, numbers; 7 colours; undo/redo incl. Ctrl+Z/Y; move, recolour, delete incl. Delete key; shown for 2/4/8 s or the whole clip), freeze frames (adjustable length), slow-motion stretches (0.5×/0.25×), "coaching playback" that plays them as they'll export | **Done** |
| 3 | Voice-over per clip (records the mic while the clip plays with its freezes and slow motion; kept on the device), playlists (drag order, titles, notes, title cards, fade or cut), exact preview with Remotion's player, export on the device (720p/1080p; a playlist, a player's moments, the moments shown, or one clip) with drawings, freezes, slow motion, voice-over and club badge; annotated PNG stills | **Done** |
| 4 | Review tab: counts of tagged moments by category (labelled as counts of the coach's tags, not automatic statistics), 1st/2nd half when half-time is set, positives and improvements, per player; coach's observations and training priorities kept separate; printable report, CSV (one row per moment) and structured JSON; "My analyses" list (several saved analyses, switch/delete; old single save migrated) | **Done** |
| 5 | Documented formats and messages (`docs/INTEGRATIONS.md`): match details and squads (`quickcut.match-context.v1`, for ClubOS), events from Veo/spreadsheets/other tools (`quickcut.events.v1` or CSV, with a kick-off offset, category matching, de-duplication), review JSON/CSV and PNG stills out; `postMessage` bridge with separate per-site permissions for adding and reading; no sign-in or ClubOS dependency | **Done** |

Drawings are SVG on a 1600×900 frame with points stored 0–1 (`DrawingLayer.tsx`, no hooks), so the exporter draws them with the same component. Keyframed movement and automatic tracking are not built (manual positioning, per the brief).

The coaching video is `render/AnalysisReel.tsx` (Remotion); `buildReel` and `clipPieces` (tested) turn moments into play/freeze pieces, and the same composition is used for the preview and the export. Verified: a 10 s clip with a 3 s freeze and a 2.5 s title exported at exactly 15.5 s, holding on the right frame with the arrow in place.

### Improvements after phase 5 (ideas from Hudl, LongoMatch, Kinovea)

- **Zoom and pan** (`view.ts`, tested): pinch, scroll wheel or −/+ up to 4×,
  drag to move around (tap still plays/pauses). Drawings sit inside the
  zoomed layer, so they stay on target and can be drawn while zoomed.
  "Use this zoom" saves it on a clip; the exported video zooms the same way
  (same CSS in `AnalysisReel`), checked frame against editor.
- **Lanes**: one row per category under the player, showing where moments
  cluster; tap a block to open it, a name to filter, the row to seek.
- **Exact frames**: the real frame rate is measured during playback
  (`requestVideoFrameCallback`; 23.976–60 fps snapped to standard rates) and
  shown beside the time; frame steps land in the middle of the right frame;
  freezes snap to a frame; coaching playback checks every frame instead of
  four times a second.

- **Follow player**: select a ring, spotlight, number or label and tap
  "🎯 Follow player"; step forward (0.5 s / 1 s buttons) and drag it back
  onto the player; it glides between the positions (keyframes in
  `Drawing.keys`, `drawingAt`/`setKeyAt`, tested). Positions show as white
  marks on the scrubber; remove one, or stop following. The export uses the
  same positions (checked: 0.20 at 0:26 and 0.65 at 0:29 in editor and video).
  Movement between positions is a smooth curve (cubic Hermite through every
  position, timed by when they were set), not straight lines.
- **Trace** (the main way to follow, as coaches found it most accurate):
  select a ring, tap "✍️ Trace the player", hold a finger on the player;
  the clip plays at ½× (or ¼×) while the finger is down and the ring
  records a position about every 0.1 s; lifting pauses. "Step by step" and
  "Try automatic" remain as alternatives. Tracing is trackpad-style: the
  finger goes down anywhere near the player (below or beside, never on
  them), the ring doesn't jump, and it moves as the finger moves, keeping
  the starting gap (a dashed line shows it). While tracing, the ring is
  drawn as a thin see-through outline so the player stays visible.
  To fix a slip, go back a little and trace that bit again: while the
  finger is down, older positions it passes are replaced (`traceKeyAt`).
- **Link** (⟷): drag from one marked player (ring, spotlight or number) to
  another. The line joins them and follows both as they move (`links` on
  the drawing; `resolveLinks` places it each frame, in preview and export).
  It's hidden while either player isn't on screen, and is only tapped near
  the line so it never blocks drawings underneath; a player under the
  finger wins the tap over a link starting there. Deleting a player (or
  "Clear these") also removes its links (`withoutDrawings`).
- **Name tags**: a selected ring or spotlight can carry a name (`label`,
  e.g. "#7 Josh"; squad names offered as chips), shown as a broadcast-style
  tag under the player that moves with them, in preview and export.
- **First-time tips** (`FirstTips.tsx`): a four-step "How it works" card on
  the first visit to Analysis (remembered in localStorage); reopen it from
  the "How it works" link.
- **Player ring style**: broadcast-like (glow, gradient floor fill, crisp
  ring, white inner ring, slowly turning dashed outer ring driven by video
  time so the export matches).
- **Auto-follow** (`tracker.ts`, `Follower`, tested), rebuilt after real
  Veo testing: follows the player's **body above the ring, in colour**,
  reading a small window at **full resolution every frame**; **measures the
  camera's panning** from the ground and removes it, so the player's own
  running line predicts where they'll be; when a **same-kit look-alike**
  overlaps it keeps to that line until they separate; judges matches against
  the surrounding grass (blur from fast pans) and **only learns from clear
  matches**; stops and says "lost" rather than guessing. On synthetic
  Veo-like clips (`scripts/tracking-clip-*.cjs`, checked by
  `trackOffline.test.ts`): easy clip 48/48 positions within 3 px; hard clip
  (small players, same-kit team-mate crossing, opponent in front, fast camera
  swings, heavy compression) 41/46 on target in the browser, previously 6/47.
- **Auto-follow, round 2** (December 2026), after reviewing NanoTrack,
  VitTrack (OpenCV Zoo), YOLOX, ByteTrack, trackflow and
  YOLO-ByteTrack-ONNX-Web:
  - **Starts from the player's measured size** (`playerFit.ts`): the first
    frame around the ring is split into grass and not-grass, and the patch
    nearest the ring is the player. Both trackers had followed passing
    team-mates when the ring was drawn bigger than the player (a 19 px ring
    assumes a 38 px body; the hard clip's players are ~20 px). The ring keeps
    its offset from the feet as drawn.
  - **Motion gate and speed cap** (from SORT/ByteTrack): a match further away
    than a sprint allows is refused, and one bad frame can no longer set an
    impossible running speed (it had sent the ring off at 256 px/s). While
    unsure the guessed speed fades and the search widens.
  - **Every frame, one at a time** (seeking), not playback, so busy phones
    can't skip frames.
  - Results, hard clip: offline across ring sizes 16–24 px, 232–233 of 234
    frames on target and 0 wrong (was 75–212, lost at 4 of 6 sizes). In the
    app (Chromium): 39/39 positions on target, 5–6 px, 8.2 s for 8 s of video.
  - **VitTrack** (`vitTrack.ts`, `vitFollow.ts`; Apache-2.0 code and weights,
    0.7 MB; a port of OpenCV's TrackerVit matching it to ~3 px) runs on the
    device with ONNX Runtime Web (WebAssembly, loaded only when used; served
    from `/ort/` and `/models/`). With the same fitted start it scored 40/40
    in the app, but took 12.7 s and downloads ~3.6 MB, so it is **not the
    default**: `?tracker=vit` turns it on to compare on real footage. WebGPU
    was measured and left out (no gain for a model this small; 2.2 s a frame
    on a software adapter). It must see every frame (every 2nd: lost in 2 s).
  - Not used: YOLO11/12 weights (AGPL-3.0); NanoTrack (weights trained only
    on GOT-10k, a non-commercial dataset, and no lost-player score); YOLOX-Nano
    + ByteTrack (players on wide Veo shots are too small at 416 px without
    slow tiling). All synthetic so far: **to be checked on real Veo clips.**

### Tests and checks

48 unit tests in `Editor/src` (clip timing, freeze/slow-motion pieces,
annotation positioning and hit-testing, drawing visibility, project
persistence and migration, review counts and exports, imports), plus the
Renderer and server suites. Browser runs (desktop and Android-sized
Chromium) covered every phase end to end, including an exported coaching
video checked frame by frame. **Not yet tested on a real iPhone or Android
phone**: do that before telling coaches it's ready.

### Limitations

- Frame rate is measured once the video has played for a moment (until then 30 fps is assumed); browsers without `requestVideoFrameCallback` (older Firefox) keep 30 fps.
- Auto-follow is simple tracking: it can lose players in crowds, when players cross or wear the same kit close together, or in very fast camera swings. It stops and asks the coach to put the ring back rather than guessing. Real-footage accuracy still needs checking with Veo clips.
- Voice-over is recorded per clip in one take (re-record to change it).
- Very long full-match files may be slow to keep on a phone; trimming in Veo
  first helps. Browsers may limit storage; "Free up space" protects anything
  a saved analysis uses.
- Embedded in an iframe on another site, browsers may give QuickCut separate
  storage: open it in a window instead.

### Future opportunities

Side-by-side compare; arrows that follow two players; voice-over
editing; sharing a review link inside ClubOS with permissions; importing
Veo's own event export directly once its format is published; reading
squads straight from ClubOS with the coach's permission.

Keyboard: space play/pause · ←/→ 5 s (Shift: 1 s) · `,` `.` one frame ·
1–9 tag · `[` `]` set the selected clip's start/end · F fullscreen.

Libraries reviewed: native `<video>` covers playback and frame stepping
(1/30 s); drawings will be plain SVG (no canvas library needed); dnd-kit
(already used) for playlists; export reuses `@remotion/web-renderer`.
No new dependencies so far.

## 3. Principles

Standalone and club-neutral; speed over feature count; local-first processing
and storage; no compulsory subscription for basic editing; protect private
(especially youth) footage; keep club branding and sponsors; review software
and music licences; no generic video editor; no new infrastructure.

## 4. Running the checks

```
cd Renderer && npm test && npx tsc --noEmit
cd Editor && npm test && npx eslint . && npm run build
cd Editor/server && npm test && npm run build
```
