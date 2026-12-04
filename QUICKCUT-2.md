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
3. **Highlights workflow.** Split `App.tsx` (project state, persistence,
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

## 3. Principles

Standalone and club-neutral; speed over feature count; local-first processing
and storage; no compulsory subscription for basic editing; protect private
(especially youth) footage; keep club branding and sponsors; review software
and music licences; no generic video editor; no new infrastructure.

## 4. Running the checks

```
cd Renderer && npm test && npx tsc --noEmit
cd Editor && npx eslint . && npm run build
cd Editor/server && npm test && npm run build
```
