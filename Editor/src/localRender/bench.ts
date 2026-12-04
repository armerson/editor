// Developer benchmark for device rendering (bench.html). Builds a realistic
// reel from the test clips in public/bench (made with ffmpeg; not committed),
// loaded as local files (blob URLs) exactly like clips a coach adds.
import type { ProjectJson } from "../../../Renderer/src/data/projectAdapter"
import { checkLocalRender, renderReelOnDevice, type LocalQuality } from "./renderLocal"

const q = new URLSearchParams(location.search)
const clipCount = Number(q.get("clips") ?? 12)
const seconds = Number(q.get("seconds") ?? 15)
const quality = (q.get("quality") === "1080p" ? "1080p" : "720p") as LocalQuality
const withAudio = q.get("audio") !== "0"
const out = document.getElementById("out")!
const log = (s: string) => { out.textContent += `\n${s}` }

declare global { interface Window { __bench?: Record<string, unknown> } }

async function main() {
  out.textContent = `clips=${clipCount} × ${seconds}s, ${quality}`
  const support = await checkLocalRender("landscape", quality)
  log(`support: ${JSON.stringify(support)}`)
  if (!support.ok) { window.__bench = { error: support.reason }; return }
  const files = await Promise.all([1, 2, 3].map(async (i) => URL.createObjectURL(await (await fetch(`/bench/clip${i}.mp4`)).blob())))
  const music = URL.createObjectURL(await (await fetch("/bench/music.m4a")).blob())
  const clips = Array.from({ length: clipCount }, (_, i) => ({ id: `c${i}`, name: `clip${i}.mp4`, src: files[i % 3], trimStart: 0, trimEnd: seconds, duration: 15, role: "normal" as const }))
  const project = {
    version: 1, projectTitle: "Bench", presetId: "landscape",
    intro: { teamName: "Example FC", opponent: "Town", matchDate: "Sat 6 Dec", ageGroup: "U14", competition: "League", homeBadgeUrl: "", awayBadgeUrl: "", durationSeconds: 3 },
    outro: { enabled: true, finalScore: "3 – 1", sponsorLogoUrls: [], durationSeconds: 3 },
    clips,
    scoreboard: { homeTeamName: "Example FC", awayTeamName: "Town", homeScore: 0, awayScore: 0 },
    goals: clips.slice(0, 4).map((c, i) => ({ id: `g${i}`, clipId: c.id, timeInClip: 5, side: i === 2 ? "away" : "home", scorerName: `Player ${i + 1}` })),
    music: withAudio ? { musicUrl: music, musicVolume: 0.4, clipAudioOn: true, fadeOutDuration: 2 } : {}, lowerThird: { defaultShowScoreboard: true, defaultShowScorerAfterGoal: true }, transitions: [],
  } as unknown as ProjectJson
  let last = 0
  const t0 = performance.now()
  const result = await renderReelOnDevice(project, {
    quality,
    onProgress: (p) => { const pct = Math.floor(p.progress * 10); if (pct > last) { last = pct; log(`${pct * 10}% after ${((performance.now() - t0) / 1000).toFixed(1)}s`) } },
  })
  const reelSeconds = result.durationInFrames / result.fps
  window.__bench = { quality, clipCount, reelSeconds, renderSeconds: result.renderMs / 1000, sizeMB: +(result.blob.size / 1e6).toFixed(1), width: result.width, height: result.height, realtimeFactor: +(reelSeconds / (result.renderMs / 1000)).toFixed(2) }
  log(JSON.stringify(window.__bench))
  const a = document.createElement("a"); a.href = URL.createObjectURL(result.blob); a.download = "bench.mp4"; a.textContent = "Download"; document.body.append(a)
}
main().catch((e) => { window.__bench = { error: String(e?.message ?? e) }; log(`ERROR ${e?.stack ?? e}`) })
