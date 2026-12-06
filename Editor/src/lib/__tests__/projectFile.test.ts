import { describe, expect, it } from "vitest"
import { projectJsonToHighlightReelData } from "../../../../Renderer/src/data/projectAdapter"
import { buildDeviceProject, buildProjectSnapshot, cardBackgroundFromProject, DEFAULT_INTRO, DEFAULT_OUTRO, parseProject, safeFileName, shareCaption, type EditorState } from "../projectFile"

const state = (over: Partial<EditorState> = {}): EditorState => ({
  projectTitle: "Cup Final!",
  aspectRatio: "landscape",
  clips: [{ id: "c1", name: "a.mp4", url: "blob:x/1", thumbnail: "", duration: 10, trimStart: 1, trimEnd: 5, showScoreboard: true, minuteMarker: "", showScorerAfterGoal: true }],
  intro: { ...DEFAULT_INTRO, homeBadgeUrl: "data:image/png;base64,AA", awayBadgeUrl: "blob:x/b" },
  introEnabled: true,
  outro: { ...DEFAULT_OUTRO, sponsorLogoUrls: ["blob:x/s", "https://cdn/s.png"] },
  scoreboard: { homeTeamName: "Home", awayTeamName: "Away", homeScore: 0, awayScore: 0 },
  goals: [{ id: "g", clipId: "c1", timeInClip: 3, side: "home", scorerName: "Sam" }],
  music: { track: null, volume: 0.7, startInReel: 0, startInTrack: 0, endInReel: "", fadeOutDuration: 1, clipAudioOn: true },
  replaySlowMotion: true,
  ...over,
})

describe("project file", () => {
  it("saves only addresses that survive a reload", () => {
    const snap = buildProjectSnapshot(state())
    expect(snap.clips[0].src).toBeUndefined()
    expect(snap.intro.homeBadgeUrl).toMatch(/^data:/)
    expect(snap.intro.awayBadgeUrl).toBe("")
    expect(snap.outro?.sponsorLogoUrls).toEqual(["https://cdn/s.png"])
  })

  it("keeps local files for rendering on the device", () => {
    const p = buildDeviceProject(state()) as { clips: { src?: string }[]; intro: { awayBadgeUrl: string } }
    expect(p.clips[0].src).toBe("blob:x/1")
    expect(p.intro.awayBadgeUrl).toBe("blob:x/b")
  })

  it("marks a disabled intro and outro with zero duration", () => {
    const snap = buildProjectSnapshot(state({ introEnabled: false, outro: { ...DEFAULT_OUTRO, enabled: false } }))
    expect(snap.intro.durationSeconds).toBe(0)
    expect(snap.outro?.durationSeconds).toBe(0)
  })

  it("round-trips through parseProject and rejects junk", () => {
    expect(parseProject(JSON.stringify(buildProjectSnapshot(state())))?.projectTitle).toBe("Cup Final!")
    expect(parseProject("{}")).toBeNull()
    expect(parseProject("not json")).toBeNull()
  })

  it("names files and captions from the match", () => {
    expect(safeFileName("Cup Final!")).toBe("Cup-Final")
    expect(shareCaption(state())).toBe("Home 1 - 0 Away")
  })
})

describe("clip zoom", () => {
  it("saves a clip's zoom and the renderer reads it; an unzoomed clip saves none", () => {
    const zoom = { scale: 2, x: 0.3, y: 0.7, mode: "push" as const }
    const zoomed = state({ clips: [{ ...state().clips[0], zoom }] })
    const snap = buildProjectSnapshot(zoomed)
    expect(snap.clips[0].zoom).toEqual(zoom)
    expect(parseProject(JSON.stringify(snap))?.clips[0].zoom).toEqual(zoom)
    const reel = projectJsonToHighlightReelData(buildDeviceProject(zoomed) as never, { videoBasePath: "/" })
    expect(reel.clips[0].zoom).toEqual(zoom)
    expect(buildProjectSnapshot(state()).clips[0].zoom).toBeUndefined()
    expect(buildProjectSnapshot(state({ clips: [{ ...state().clips[0], zoom: { scale: 1, x: 0.5, y: 0.5 } }] })).clips[0].zoom).toBeUndefined()
  })
})

describe("clip sound and replay zoom", () => {
  it("saves volume, muted moments and replay zoom, and the renderer reads them", () => {
    const extra = { volume: 0.4, mutedMoments: [{ start: 3, end: 4 }], replayZoom: { scale: 2, x: 0.6, y: 0.4 }, framing: { x: 0.2, y: 0.5 }, sourceAspect: 16 / 9 }
    const s = state({ clips: [{ ...state().clips[0], ...extra }] })
    const snap = buildProjectSnapshot(s)
    expect(snap.clips[0]).toMatchObject(extra)
    expect(parseProject(JSON.stringify(snap))?.clips[0]).toMatchObject(extra)
    const reel = projectJsonToHighlightReelData(buildDeviceProject(s) as never, { videoBasePath: "/" })
    expect(reel.clips[0]).toMatchObject(extra)
    const plain = buildProjectSnapshot(state({ clips: [{ ...state().clips[0], volume: 1, mutedMoments: [] }] })).clips[0]
    expect(plain.volume).toBeUndefined()
    expect(plain.mutedMoments).toBeUndefined()
  })
})

describe("uploads and replays", () => {
  it("sends the uploaded copy to the server but keeps the local file for the device", () => {
    const s = state()
    s.clips[0] = { ...s.clips[0], remoteUrl: "https://store/c1.mp4" }
    expect(buildProjectSnapshot(s).clips[0].src).toBe("https://store/c1.mp4")
    expect((buildDeviceProject(s) as { clips: { src?: string }[] }).clips[0].src).toBe("blob:x/1")
  })

  it("saves the scoreboard look and colour, and older projects load without them", () => {
    const snap = buildProjectSnapshot(state({ scoreboard: { homeTeamName: "Home", awayTeamName: "Away", homeScore: 0, awayScore: 0, style: "minimal", accentColor: "#123456" } }))
    expect(snap.scoreboard).toMatchObject({ style: "minimal", accentColor: "#123456" })
    expect(buildProjectSnapshot(state()).scoreboard.style).toBeUndefined()
  })

  it("saves the card background, keeping only lasting photo addresses", () => {
    const bg = (b: object) => buildProjectSnapshot(state({ cardBackground: { style: "dark", color: "", imageUrl: "", dim: 0.65, ...b } } as never)).cardBackground
    expect(bg({ style: "colour", color: "#2547c6" })).toEqual({ style: "colour", color: "#2547c6" })
    expect(bg({ style: "photo", imageUrl: "data:image/webp;base64,AA", dim: 0.5 })).toEqual({ style: "photo", imageUrl: "data:image/webp;base64,AA", dim: 0.5 })
    expect(bg({ style: "photo", imageUrl: "blob:http://x/1" })).toBeUndefined()
    expect(bg({ style: "dark" })).toBeUndefined()
    expect(cardBackgroundFromProject({ style: "photo", imageUrl: "data:image/webp;base64,AA", dim: 0.5 })).toMatchObject({ style: "photo", dim: 0.5 })
    expect(cardBackgroundFromProject(undefined).style).toBe("dark")
  })

  it("saves the replay length, and older projects load as normal", () => {
    const short = buildProjectSnapshot(state({ replayLength: "short" }))
    expect(short.replay).toEqual({ slowMotion: true, length: "short" })
    expect(projectJsonToHighlightReelData(buildDeviceProject(state({ replayLength: "long" })) as never, { videoBasePath: "/" }).replay?.length).toBe("long")
    expect(buildProjectSnapshot(state()).replay).toEqual({ slowMotion: true })
  })

  it("saves glow up, and the renderer reads it", () => {
    expect(buildProjectSnapshot(state({ glowUp: true })).glowUp).toBe(true)
    expect(buildProjectSnapshot(state()).glowUp).toBeUndefined()
    expect(projectJsonToHighlightReelData(buildDeviceProject(state({ glowUp: true })) as never, { videoBasePath: "/" }).glowUp).toBe(true)
  })

  it("saves the replay setting", () => {
    expect(buildProjectSnapshot(state({ replaySlowMotion: false })).replay).toEqual({ slowMotion: false })
  })
})
