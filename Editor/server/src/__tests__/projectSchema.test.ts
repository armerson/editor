import { describe, expect, it } from "vitest"
import { ProjectSchema } from "../projectSchema"

const base = {
  version: 1,
  projectTitle: "t",
  clips: [{ id: "a", name: "a.mp4", src: "https://x/a.mp4", duration: 10, trimStart: 0, trimEnd: 5, showScoreboard: true, minuteMarker: "", showScorerAfterGoal: true }],
  intro: { teamName: "Home", opponent: "Away", matchDate: "", ageGroup: "", durationSeconds: 3 },
  scoreboard: { homeTeamName: "Home", awayTeamName: "Away", homeScore: 0, awayScore: 0, style: "broadcast", accentColor: "#123456" },
  goals: [{ id: "g", clipId: "a", timeInClip: 2, side: "home", scorerName: "Sam", replay: true }],
  music: { musicFileName: "", musicVolume: 1, musicStartInReel: 0, musicStartInTrack: 0, musicEndInReel: "", fadeOutDuration: 1, clipAudioOn: true },
  replay: { slowMotion: false },
  credit: true,
  lineups: { enabled: true, home: [{ number: "7", name: "Sam" }], away: [] },
  stats: { enabled: true, rows: [{ label: "Shots", home: 5, away: 3 }] },
  cardBackground: { style: "photo", imageUrl: "data:image/webp;base64,AA", dim: 0.6 },
}

describe("project schema", () => {
  it("keeps every field the renderer reads, so server renders match the device", () => {
    const parsed = ProjectSchema.safeParse(base)
    expect(parsed.success).toBe(true)
    const p = parsed.data!
    expect(p.scoreboard).toMatchObject({ style: "broadcast", accentColor: "#123456" })
    expect(p.goals[0].replay).toBe(true)
    expect(p.replay).toEqual({ slowMotion: false })
    expect(p.credit).toBe(true)
    expect(p.lineups).toEqual(base.lineups)
    expect(p.stats).toEqual(base.stats)
    expect(p.cardBackground).toEqual(base.cardBackground)
  })

  it("keeps a clip's volume, muted moments and replay zoom", () => {
    const extra = { volume: 0.3, mutedMoments: [{ start: 1, end: 2 }], replayZoom: { scale: 1.5, x: 0.5, y: 0.5 }, framing: { x: 0.1, y: 0.5 }, sourceAspect: 1.78 }
    expect(ProjectSchema.parse({ ...base, clips: [{ ...base.clips[0], ...extra }] }).clips[0]).toMatchObject(extra)
    expect(ProjectSchema.safeParse({ ...base, clips: [{ ...base.clips[0], volume: 2 }] }).success).toBe(false)
  })

  it("keeps a clip's zoom, and refuses an impossible one", () => {
    const zoom = { scale: 2, x: 0.3, y: 0.6, mode: "push" as const }
    const withZoom = { ...base, clips: [{ ...base.clips[0], zoom }] }
    expect(ProjectSchema.parse(withZoom).clips[0].zoom).toEqual(zoom)
    const tooFar = { ...base, clips: [{ ...base.clips[0], zoom: { scale: 2, x: 1.5, y: 0.5 } }] }
    expect(ProjectSchema.safeParse(tooFar).success).toBe(false)
  })
})
