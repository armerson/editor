import { useEffect, useMemo, useRef, useState } from "react"
import type { ChangeEvent, DragEvent } from "react"
import { useAuth } from "./context/AuthContext"
import { AccountMenu } from "./components/AccountMenu"
import { UpgradeModal } from "./components/UpgradeModal"
import { RenderLimitError, getRenderStatus, startRender } from "./lib/renderApi"
import { isFirebaseConfigured, uploadMediaToStorage } from "./firebase"
import { idbSave, idbGet, idbDelete } from "./idb"
import { validateProjectForExport } from "./lib/validateProject"
import type { AspectRatioPreset, CardBackgroundState, Clip, ClipRole, ClubProfile, GoalEvent, IntroData, OutroData, ProjectData, RenderState, ScoreboardData } from "./types"
import { DEFAULT_CARD_BACKGROUND } from "./types"
import { ClubProfilePanel } from "./components/ClubProfilePanel"
import { useClubProfiles } from "./hooks/useClubProfiles"
import { CardPreview, ScoreboardPreview } from "./components/ReelOverlays"
import { LineupsPanel, StatsPanel } from "./components/MatchCardsPanels"
import { describePatch, parseHighlightsContext, type HighlightsPatch } from "./lib/highlightsContext"
import { askSitePermission } from "./lib/sitePermission"
import { CardBackgroundPanel } from "./components/CardBackgroundPanel"
import { projectJsonToHighlightReelData } from "../../Renderer/src/data/projectAdapter"
import { cardFrames } from "../../Renderer/src/components/CardSlots"
import { DEFAULT_LINEUPS, DEFAULT_STATS, DEFAULT_STAT_ROWS, lineupsFromProject, statsFromProject, type LineupsState, type StatsState } from "./lib/matchCards"
import { scoreAt } from "./lib/score"
import { AspectRatioPicker } from "./components/AspectRatioPicker"
import { ValidationPanel } from "./components/ValidationPanel"
import { RenderPanel } from "./components/RenderPanel"
import { DeviceRenderPanel } from "./components/DeviceRenderPanel"
import { TimelineTrack } from "./components/TimelineTrack"
import { GoalDialog } from "./components/GoalDialog"
import { MatchPanel } from "./components/MatchPanel"
import { OutroPanel } from "./components/OutroPanel"
import { ClipSettingsPanel } from "./components/ClipSettingsPanel"
import { MusicPanel } from "./components/MusicPanel"
import { MoreOptions } from "./components/ui"
import { GoalClipsPanel } from "./components/GoalClipsPanel"
import { arrayMove } from "@dnd-kit/sortable"
import { withReplays } from "../../Renderer/src/lib/replays"
import { buildReelPlan, cardStarts, clipAtReelTime, clipReelSeconds, isNormalRole, reelPointAt, type PlaybackClip } from "./lib/reelPlan"
import {
  DEFAULT_INTRO, DEFAULT_OUTRO, buildDeviceProject, buildProjectSnapshot, outroScore, parseProject,
  remoteOf, safeFileName, shareCaption, type EditorState, type MusicState,
  cardBackgroundFromProject,
} from "./lib/projectFile"
import { formatTime } from "./lib/format"
import { StepNav, type Step } from "./components/StepNav"
import { StorageTidy } from "./components/StorageTidy"
import { ExploreTools } from "./components/ExploreTools"
import { PromoCard } from "./components/PromoCard"
import { promotionFor } from "./lib/promotions"
import { imageFileToDataUrl, shrinkImageUrl, importConcurrency, isVideoFile, mapLimit, readVideoFile, revokeIfBlobUrl, sortVideoFiles } from "./lib/media"
import { loadSettings, saveSettings, type EditorSettings } from "./lib/settings"
import { cleanClipZoom, clipZoomBox } from "../../Renderer/src/lib/clipZoom"
import { cleanFraming, cleanSourceAspect, framingObjectPosition } from "../../Renderer/src/lib/clipFraming"
import { GOAL_FLASH_SECONDS } from "../../Renderer/src/components/ScorerLabel"
import { GLOW_UP_FILTER } from "../../Renderer/src/lib/glowUp"
import { cleanClipVolume, cleanMutedMoments, isMutedAt } from "../../Renderer/src/lib/clipAudio"

// Storage keys are unchanged from QuickCut 1 so saved projects still load.
const PROJECT_STORAGE_KEY = "ambassadors-fc-highlight-editor-project"
const DRAFT_STORAGE_KEY = "ambassadors-fc-highlight-editor-draft"
const MUSIC_IDB_KEY = "__music__"
const LAST_BRANDING_KEY = "quickcut-last-branding"
const TOAST_MS = 3000

const ASPECT_RATIO_CLASS: Record<AspectRatioPreset, string> = {
  landscape: "aspect-video",
  square: "aspect-square",
  vertical: "aspect-[9/16]",
}

const DEFAULT_MUSIC: MusicState = { track: null, volume: 0.7, startInReel: 0, startInTrack: 0, endInReel: "", fadeOutDuration: 1, clipAudioOn: true }
const IDLE_RENDER: RenderState = { status: "idle", jobId: null, progress: 0, downloadUrl: null, error: null }

export default function App({ active = true }: { active?: boolean }) {
  // ── Project state ───────────────────────────────────────────────────────────
  const [clips, setClips] = useState<Clip[]>([])
  const [intro, setIntro] = useState<IntroData>(() => ({ ...DEFAULT_INTRO }))
  const [introEnabled, setIntroEnabled] = useState(true)
  const [outro, setOutro] = useState<OutroData>(() => ({ ...DEFAULT_OUTRO }))
  const [scoreboard, setScoreboard] = useState<ScoreboardData>({ homeTeamName: "", awayTeamName: "", homeScore: 0, awayScore: 0 })
  const [goals, setGoals] = useState<GoalEvent[]>([])
  const [music, setMusicState] = useState<MusicState>(DEFAULT_MUSIC)
  const setMusic = (patch: Partial<MusicState>) => setMusicState((m) => ({ ...m, ...patch }))
  const [projectTitle, setProjectTitle] = useState("Untitled Project")
  const [lineups, setLineups] = useState<LineupsState>(() => ({ ...DEFAULT_LINEUPS }))
  const [cardBackground, setCardBackground] = useState<CardBackgroundState>(() => ({ ...DEFAULT_CARD_BACKGROUND }))
  const [stats, setStats] = useState<StatsState>(() => ({ ...DEFAULT_STATS, rows: DEFAULT_STAT_ROWS.map((r) => ({ ...r })) }))
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>("landscape")
  const [glowUp, setGlowUp] = useState(false)
  // The timeline hint shows until the coach has used the timeline once (on this device).
  const [timelineUsed, setTimelineUsed] = useState<boolean>(() => { try { return localStorage.getItem("quickcut-timeline-used") === "1" } catch { return false } })
  const markTimelineUsed = () => {
    if (timelineUsed) return
    setTimelineUsed(true)
    try { localStorage.setItem("quickcut-timeline-used", "1") } catch { /* private mode */ }
  }
  const [settings, setSettingsState] = useState<EditorSettings>(loadSettings)
  const setSettings = (patch: Partial<EditorSettings>) => setSettingsState((s) => { const next = { ...s, ...patch }; saveSettings(next); return next })

  // ── UI state ────────────────────────────────────────────────────────────────
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null)
  const [introSelected, setIntroSelected] = useState(false)
  const [outroSelected, setOutroSelected] = useState(false)
  const [isPlayingReel, setIsPlayingReel] = useState(false)
  const [showIntroCard, setShowIntroCard] = useState(false)
  const [showOutroCard, setShowOutroCard] = useState(false)
  const [pendingGoal, setPendingGoal] = useState<{ clipId: string; timeInClip: number } | null>(null)
  const [videoCurrentTime, setVideoCurrentTime] = useState(0)
  // Which clip videoCurrentTime belongs to: it lags a clip change by a moment.
  const [videoTimeClipId, setVideoTimeClipId] = useState<string | null>(null)
  const [currentReelTime, setCurrentReelTime] = useState(0)
  const [toastText, setToastText] = useState<string | null>(null)
  const [step, setStep] = useState<Step>("clips")
  const [autoSaveStatus, setAutoSaveStatus] = useState<"saved" | "pending" | "failed" | null>(null)
  // "restoring" while the last reel is loaded back in (autosave waits), then
  // "restored" for the note that says so.
  const [draftBanner, setDraftBanner] = useState<"restoring" | "restored" | "dismissed" | null>(null)
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [renderState, setRenderState] = useState<RenderState>(IDLE_RENDER)
  const [uploadNote, setUploadNote] = useState<string | null>(null)
  const { incrementRendersUsed, refreshUser, signedIn, requestSignIn } = useAuth()
  const { profiles: clubProfiles, addProfile: addClubProfile, deleteProfile: deleteClubProfile } = useClubProfiles()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const imageTargetRef = useRef<{ kind: "badge"; side: "home" | "away" } | { kind: "sponsor"; index: number } | { kind: "background" } | null>(null)
  const musicInputRef = useRef<HTMLInputElement | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  // Clip files still being written to this browser's storage; leaving now would lose them.
  const [pendingSaves, setPendingSaves] = useState(0)
  const relinkInputRef = useRef<HTMLInputElement | null>(null)
  const relinkClipIdRef = useRef<string | null>(null)
  const [playError, setPlayError] = useState<string | null>(null)

  // ── Preview player refs (two video elements: one plays, one preloads) ───────
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const primaryRef = useRef<HTMLVideoElement | null>(null)
  const bufferRef = useRef<HTMLVideoElement | null>(null)
  const activePrimaryRef = useRef(true)
  const [activePrimary, setActivePrimary] = useState(true)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const reelStartTimeRef = useRef(0)
  const outroStartTimeRef = useRef(0)
  const musicStartedThisReelRef = useRef(false)
  // After skipping into a card, when it ends (performance.now() ms); null = show all of it.
  const cardEndsAtRef = useRef<number | null>(null)
  // Bumped on each skip, so a card already showing restarts its timer.
  const [seekNonce, setSeekNonce] = useState(0)
  const rafIdRef = useRef(0)
  // Latest values for the animation-frame loop, without re-subscribing it.
  const live = useRef({ isPlayingReel, showIntroCard, showOutroCard, music, totalDuration: 0, outroSeconds: 0, outroStart: 0 })

  // ── Derived ─────────────────────────────────────────────────────────────────
  const editorState: EditorState = { projectTitle, aspectRatio, clips, intro, introEnabled, outro, scoreboard, goals, music, replaySlowMotion: settings.replaySlowMotion, replayLength: settings.replayLength, credit: settings.credit, glowUp, lineups, stats, cardBackground }
  const deviceProject = buildDeviceProject(editorState)
  // What the renderer will draw (intro, line-ups, stats, outro, scoreboard), for the preview.
  const reelData = projectJsonToHighlightReelData(deviceProject, { videoBasePath: "/" })
  // The intro slot is the intro card + line-ups; the outro slot is match stats + the outro card.
  // Lengths come from the renderer's own cardFrames, so the preview and the video match.
  const slots = cardFrames(reelData, 30)
  const effectiveIntroDuration = slots.intro / 30
  const effectiveOutroDuration = slots.outro / 30
  const playbackClips = useMemo(
    () => withReplays(clips, goals, { slowMotion: settings.replaySlowMotion, length: settings.replayLength }) as PlaybackClip[],
    [clips, goals, settings.replaySlowMotion, settings.replayLength],
  )
  const plan = useMemo(() => buildReelPlan(playbackClips, effectiveIntroDuration, effectiveOutroDuration), [playbackClips, effectiveIntroDuration, effectiveOutroDuration])
  const { introRoleClips, normalClips, outroRoleClips, order: reelPlaybackOrder, startTimes: reelClipStartTimes, totalDuration: totalReelDuration } = plan
  const { outroStart: outroCardStart } = cardStarts(plan, effectiveOutroDuration)
  live.current = { isPlayingReel, showIntroCard, showOutroCard, music, totalDuration: totalReelDuration, outroSeconds: effectiveOutroDuration, outroStart: outroCardStart }

  const clipStarts = useMemo(() => new Map(reelPlaybackOrder.map((c, i) => [c.id, reelClipStartTimes[i]])), [reelPlaybackOrder, reelClipStartTimes])
  const replaySecondsByClip = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of reelPlaybackOrder) if (c.replayOf) m.set(c.replayOf, (m.get(c.replayOf) ?? 0) + clipReelSeconds(c))
    return m
  }, [reelPlaybackOrder])

  // During playback the selection can be a replay segment; settings always edit the real clip.
  const selectedClip: PlaybackClip | null = reelPlaybackOrder.find((c) => c.id === selectedClipId) ?? clips[0] ?? null
  const settingsClip = selectedClip ? clips.find((c) => c.id === (selectedClip.replayOf ?? selectedClip.id)) ?? null : null
  const isNormalClip = !!selectedClip && isNormalRole(selectedClip)
  const computedScore = outroScore({ outro: { ...outro, finalScore: "" }, scoreboard, goals })
  const recentScorers = [...new Set(goals.map((g) => g.scorerName).filter((n) => n && n !== "Unknown"))].reverse()

  const deviceValidationErrors = validateProjectForExport(deviceProject as unknown as ProjectData)
  const serverBusy = renderState.status === "submitting" || renderState.status === "queued" || renderState.status === "rendering"
  const fileName = safeFileName(projectTitle)

  // ── Small helpers ───────────────────────────────────────────────────────────
  // A club website (or another app that opened QuickCut) can send this
  // match's teams, badges, line-ups, sponsors and colour. The coach is asked
  // once per site. Format: lib/highlightsContext.ts, docs/INTEGRATIONS.md.
  const receiveContextRef = useRef<(patch: HighlightsPatch, origin: string) => void>(() => {})
  receiveContextRef.current = (patch, origin) => {
    void (async () => {
      const shrink = async (url: string | undefined) => (url ? await shrinkImageUrl(url) : url)
      const homeBadgeUrl = await shrink(patch.intro.homeBadgeUrl)
      const awayBadgeUrl = await shrink(patch.intro.awayBadgeUrl)
      const sponsors = patch.sponsorLogoUrls ? await Promise.all(patch.sponsorLogoUrls.map((u) => shrinkImageUrl(u))) : undefined
      setIntro((prev) => ({ ...prev, ...patch.intro, ...(homeBadgeUrl ? { homeBadgeUrl } : {}), ...(awayBadgeUrl ? { awayBadgeUrl } : {}) }))
      setScoreboard((prev) => ({ ...prev, ...patch.scoreboard }))
      if (patch.lineups) setLineups((prev) => ({ ...prev, ...patch.lineups }))
      if (sponsors) setOutro((prev) => ({ ...prev, sponsorLogoUrls: sponsors }))
      setStep("match")
      toast(`Added ${describePatch(patch)} from ${new URL(origin).host}`)
    })()
  }
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const m = ev.data as { type?: string; payload?: unknown }
      if (!m || m.type !== "quickcut:highlights-context" || ev.origin === window.location.origin) return
      const patch = parseHighlightsContext(m.payload)
      if (!patch) return
      if (!askSitePermission(ev.origin, "add", "add match details (teams, badges, line-ups, sponsors) to your highlights")) return
      receiveContextRef.current(patch, ev.origin)
    }
    window.addEventListener("message", onMessage)
    window.opener?.postMessage({ type: "quickcut:ready", version: 1, workspace: "highlights" }, "*")
    return () => window.removeEventListener("message", onMessage)
  }, [])

  const toast = (msg: string) => {
    setToastText(msg)
    window.setTimeout(() => setToastText((t) => (t === msg ? null : t)), TOAST_MS)
  }

  // ── Save, load and recovery ─────────────────────────────────────────────────
  async function applyProjectToState(project: ProjectData) {
    setProjectTitle(project.projectTitle)
    setAspectRatio((project.presetId as AspectRatioPreset | undefined) ?? "landscape")
    setIntroEnabled((project.intro.durationSeconds ?? 1) > 0)
    // Prefer the copy kept on this device (works offline); fall back to the upload.
    const localUrls = new Map<string, string>()
    await Promise.all(project.clips.map(async (c) => {
      try {
        const file = await idbGet(c.id)
        if (file) localUrls.set(c.id, URL.createObjectURL(file))
      } catch { /* not stored on this device */ }
    }))
    setClips(project.clips.map((c) => ({
      ...c,
      url: localUrls.get(c.id) ?? c.src ?? "",
      ...(c.src ? { remoteUrl: c.src } : {}),
      thumbnail: c.thumbnail ?? "",
      role: (c.role ?? "normal") as ClipRole,
      muteAudio: c.muteAudio ?? false,
      zoom: cleanClipZoom(c.zoom),
      replayZoom: cleanClipZoom(c.replayZoom),
      framing: cleanFraming(c.framing),
      sourceAspect: cleanSourceAspect(c.sourceAspect),
      volume: cleanClipVolume(c.volume),
      mutedMoments: cleanMutedMoments(c.mutedMoments),
    })))
    // Old projects used clubBadgeUrl for the home badge.
    const rawIntro = project.intro as IntroData & { clubBadgeUrl?: string }
    setIntro({ ...DEFAULT_INTRO, ...rawIntro, homeBadgeUrl: rawIntro.homeBadgeUrl ?? rawIntro.clubBadgeUrl ?? "", awayBadgeUrl: rawIntro.awayBadgeUrl ?? "", durationSeconds: rawIntro.durationSeconds || DEFAULT_INTRO.durationSeconds })
    if (project.outro) setOutro({ ...DEFAULT_OUTRO, ...project.outro, enabled: (project.outro.durationSeconds ?? 1) > 0, durationSeconds: project.outro.durationSeconds || DEFAULT_OUTRO.durationSeconds })
    setScoreboard(project.scoreboard)
    setGlowUp(project.glowUp === true)
    setGoals(project.goals)
    setLineups(lineupsFromProject(project.lineups))
    setStats(statsFromProject(project.stats))
    setCardBackground(cardBackgroundFromProject(project.cardBackground))
    if (project.replay) setSettings({ replaySlowMotion: project.replay.slowMotion, replayLength: project.replay.length ?? "normal" })
    let track: MusicState["track"] = project.music.musicUrl ? { name: project.music.musicFileName || "Track", url: project.music.musicUrl } : null
    if (!track && project.music.musicFileName) {
      const file = await idbGet(MUSIC_IDB_KEY).catch(() => undefined)
      if (file && file.name === project.music.musicFileName) track = { name: file.name, url: URL.createObjectURL(file) }
    }
    setMusicState({
      track,
      volume: project.music.musicVolume,
      startInReel: project.music.musicStartInReel,
      startInTrack: project.music.musicStartInTrack,
      endInReel: project.music.musicEndInReel,
      fadeOutDuration: project.music.fadeOutDuration,
      clipAudioOn: project.music.clipAudioOn,
    })
    setSelectedClipId(project.clips[0]?.id ?? null)
    setIsPlayingReel(false)
    setShowIntroCard(false)
    setPendingGoal(null)
  }

  const writeStorage = (key: string, okMessage?: string) => {
    try {
      localStorage.setItem(key, JSON.stringify(buildProjectSnapshot(editorState)))
      if (okMessage) toast(okMessage)
      return true
    } catch (err) {
      if (okMessage) toast(err instanceof DOMException && err.name === "QuotaExceededError" ? "Save failed: storage full (try removing unused clips)" : "Save failed")
      return false
    }
  }
  const handleSaveProject = () => writeStorage(PROJECT_STORAGE_KEY, "Project saved")
  const handleLoadProject = async () => {
    const project = parseProject(localStorage.getItem(PROJECT_STORAGE_KEY))
    if (!project) { toast("No saved project"); return }
    try { await applyProjectToState(project); toast("Project loaded") } catch { toast("Load failed") }
  }
  // Start afresh: the saved reel is deleted and the page reloads empty. The
  // flag stops the autosave on leaving the page from writing it straight back.
  const discardingDraftRef = useRef(false)
  const handleStartNewReel = () => {
    if (!window.confirm("Start a new reel? This clears the reel you're working on (your clips stay on this device).")) return
    discardingDraftRef.current = true
    try { localStorage.removeItem(DRAFT_STORAGE_KEY) } catch { /* private mode */ }
    window.location.reload()
  }

  const handleExportProject = () => {
    const project = buildProjectSnapshot(editorState)
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }))
    const a = document.createElement("a")
    a.href = url; a.download = `${safeFileName(project.projectTitle, "highlight-project")}.json`; a.click()
    URL.revokeObjectURL(url)
    toast("Project exported")
  }

  // On start: carry straight on with the last session's work (a refresh or a
  // closed tab loses nothing). The note above the editor offers a new reel.
  useEffect(() => {
    let project: ReturnType<typeof parseProject> = null
    try { project = parseProject(localStorage.getItem(DRAFT_STORAGE_KEY)) } catch { /* private mode */ }
    if (project && project.clips.length > 0) {
      setDraftBanner("restoring")
      applyProjectToState(project)
        .then(() => setDraftBanner("restored"))
        .catch(() => { setDraftBanner("dismissed"); toast("Your last reel couldn't be reopened") })
    } else applyLastBranding() // new reel: start with the club's usual badge, name and sponsors
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Autosave the draft 2 s after the last change, and when the page is hidden.
  const saveDraftRef = useRef(() => {})
  saveDraftRef.current = () => {
    if (draftBanner === "restoring" || discardingDraftRef.current) return
    setAutoSaveStatus(writeStorage(DRAFT_STORAGE_KEY) ? "saved" : "failed")
  }
  useEffect(() => {
    if (draftBanner === "restoring") return // don't overwrite the draft before it's back
    setAutoSaveStatus("pending")
    const tid = window.setTimeout(() => saveDraftRef.current(), 2000)
    return () => window.clearTimeout(tid)
  }, [clips, intro, introEnabled, outro, scoreboard, goals, music, projectTitle, aspectRatio, settings.replaySlowMotion, settings.replayLength, glowUp, lineups, stats, cardBackground, draftBanner])
  useEffect(() => {
    const onHide = () => saveDraftRef.current()
    window.addEventListener("pagehide", onHide)
    return () => window.removeEventListener("pagehide", onHide)
  }, [])

  // Switching to the Analysis workspace pauses everything here.
  useEffect(() => {
    if (active) return
    setIsPlayingReel(false)
    primaryRef.current?.pause(); bufferRef.current?.pause(); audioRef.current?.pause()
  }, [active])

  // Ctrl/Cmd+S saves; G marks a goal.
  const shortcutRef = useRef({ save: handleSaveProject, goal: () => {}, dialogOpen: false })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") { if (shortcutRef.current.dialogOpen) return; e.preventDefault(); shortcutRef.current.save(); return }
      if (e.key !== "g" && e.key !== "G") return
      const el = e.target as HTMLElement
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable || shortcutRef.current.dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault() // otherwise the "g" lands in the scorer box that opens
      shortcutRef.current.goal()
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])


  // ── Club branding ───────────────────────────────────────────────────────────
  const handleSaveClubProfile = (name: string) => {
    // Session-only (blob:) images can't be kept; badges added now are stored in the profile.
    const keep = (u: string) => !!u && !u.startsWith("blob:")
    const saved = addClubProfile({
      name,
      teamName: intro.teamName,
      homeBadgeUrl: keep(intro.homeBadgeUrl) ? intro.homeBadgeUrl : "",
      ageGroup: intro.ageGroup,
      introDurationSeconds: intro.durationSeconds,
      scoreboardHomeTeamName: scoreboard.homeTeamName,
      scoreboardStyle: scoreboard.style,
      scoreboardAccent: scoreboard.accentColor,
      cardBackground,
      outroEnabled: outro.enabled,
      sponsorLogoUrls: outro.sponsorLogoUrls.filter(keep),
      outroDurationSeconds: outro.durationSeconds,
    })
    rememberBranding(saved.id)
    toast(`Branding "${name}" saved`)
  }

  const rememberBranding = (id: string) => { try { localStorage.setItem(LAST_BRANDING_KEY, id) } catch { /* private mode */ } }
  const applyLastBranding = () => {
    let id: string | null = null
    try { id = localStorage.getItem(LAST_BRANDING_KEY) } catch { /* private mode */ }
    const profile = clubProfiles.find((p) => p.id === id)
    if (profile) handleApplyClubProfile(profile)
  }

  const handleApplyClubProfile = (profile: ClubProfile) => {
    rememberBranding(profile.id)
    setIntro((prev) => ({ ...prev, teamName: profile.teamName, homeBadgeUrl: profile.homeBadgeUrl, ageGroup: profile.ageGroup, durationSeconds: profile.introDurationSeconds }))
    setScoreboard((prev) => ({
      ...prev,
      homeTeamName: profile.scoreboardHomeTeamName || profile.teamName,
      // Older saved branding has no scoreboard look: keep the current one.
      ...(profile.scoreboardStyle ? { style: profile.scoreboardStyle } : {}),
      ...(profile.scoreboardAccent ? { accentColor: profile.scoreboardAccent } : {}),
    }))
    // Older saved branding has no card background: keep the current one.
    if (profile.cardBackground) setCardBackground(cardBackgroundFromProject(profile.cardBackground))
    setOutro((prev) => ({ ...prev, enabled: profile.outroEnabled, sponsorLogoUrls: profile.sponsorLogoUrls, durationSeconds: profile.outroDurationSeconds }))
    toast(`Branding "${profile.name}" applied`)
  }

  // ── Server render (fallback) ────────────────────────────────────────────────
  // Clips stay on the device until someone chooses the server: only then are
  // they uploaded (from the copies kept in this browser).
  async function uploadForServer(): Promise<EditorState> {
    if (!isFirebaseConfigured()) throw new Error("Server rendering isn't set up here. Use “Make video on this device”.")
    const updated: Clip[] = []
    const pending = clips.filter((c) => !remoteOf(c)).length
    let n = 0
    for (const c of clips) {
      if (remoteOf(c)) { updated.push(c); continue }
      n += 1
      setUploadNote(`Uploading clip ${n} of ${pending}…`)
      const file = await idbGet(c.id).catch(() => undefined)
      if (!file) throw new Error(`“${c.name}” isn't stored on this device any more. Add the file again.`)
      updated.push({ ...c, remoteUrl: await uploadMediaToStorage("clips", file, c.id) })
    }
    let track = music.track
    if (track && !track.url.startsWith("http")) {
      setUploadNote("Uploading music…")
      const file = await idbGet(MUSIC_IDB_KEY).catch(() => undefined)
      if (!file) throw new Error("The music file isn't stored on this device any more. Add it again.")
      track = { name: track.name, url: await uploadMediaToStorage("music", file, crypto.randomUUID()) }
    }
    setClips((prev) => prev.map((c) => updated.find((u) => u.id === c.id) ?? c))
    if (track !== music.track) setMusic({ track })
    setUploadNote(null)
    return { ...editorState, clips: updated, music: { ...music, track } }
  }

  const handleRenderOnServer = async () => {
    if (serverBusy || deviceValidationErrors.length > 0) return
    // Server renders need an account; making the video on this device doesn't.
    if (!signedIn) { toast("Sign in to make the video on our server"); requestSignIn(); return }
    setRenderState({ ...IDLE_RENDER, status: "submitting" })
    try {
      const project = buildProjectSnapshot(await uploadForServer())
      const problems = validateProjectForExport(project)
      if (problems.length) throw new Error(problems.join(" "))
      const { jobId } = await startRender(project)
      incrementRendersUsed()
      setRenderState({ ...IDLE_RENDER, status: "rendering", jobId })
    } catch (err) {
      setUploadNote(null)
      if (err instanceof RenderLimitError) { setShowUpgradeModal(true); setRenderState(IDLE_RENDER); return }
      setRenderState({ ...IDLE_RENDER, status: "error", error: err instanceof Error ? err.message : "Render start failed" })
    }
  }

  useEffect(() => {
    if (renderState.status !== "queued" && renderState.status !== "rendering") return
    const jobId = renderState.jobId
    if (!jobId) return
    let cancelled = false
    let tid: number | undefined
    const poll = async () => {
      try {
        const res = await getRenderStatus(jobId)
        if (cancelled) return
        if (res.status === "queued" || res.status === "rendering") {
          setRenderState((p) => ({ ...p, status: res.status, progress: res.progress ?? p.progress }))
          tid = window.setTimeout(poll, 2000)
          return
        }
        if (res.status === "done") {
          setRenderState({ status: "done", jobId, progress: 100, downloadUrl: res.downloadUrl ?? null, error: null })
          refreshUser()
          return
        }
        setRenderState((p) => ({ ...p, status: "error", downloadUrl: null, error: res.error ?? "Render failed" }))
      } catch (err) {
        if (!cancelled) setRenderState((p) => ({ ...p, status: "error", error: err instanceof Error ? err.message : "Status check failed" }))
      }
    }
    tid = window.setTimeout(poll, 2000)
    return () => { cancelled = true; if (tid !== undefined) window.clearTimeout(tid) }
  }, [renderState.status, renderState.jobId, refreshUser])

  // ── Adding clips (button or drag and drop; files stay on this device) ───────
  // Keep a clip's file in this browser so the reel survives a reload: one at a
  // time after the import, so it doesn't compete with playback.
  const keepOnDevice = (id: string, file: File) => {
    setPendingSaves((n) => n + 1)
    // Ask the browser not to clear these files when space runs low.
    void navigator.storage?.persist?.().catch(() => false)
    saveQueue.current = saveQueue.current
      .then(() => idbSave(id, file))
      .catch((err) => {
        console.error("[clips] couldn't store on device", err)
        toast(`Couldn't keep ${file.name} on this device (storage full?). Keep the file to add it again later.`)
      })
      .finally(() => setPendingSaves((n) => n - 1))
  }

  // Put a video back on a clip whose file isn't on this device, keeping its
  // trim, goals, zoom and sound settings.
  async function relinkClip(clipId: string, file: File) {
    const clip = clips.find((c) => c.id === clipId)
    if (!clip) return
    let duration = clip.duration
    let aspect = clip.sourceAspect
    try { const read = await readVideoFile(file); duration = read.duration; aspect = read.aspect ?? aspect } catch { /* keep the saved details */ }
    setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, url: URL.createObjectURL(file), ...(aspect ? { sourceAspect: aspect } : {}) } : c)))
    keepOnDevice(clipId, file)
    toast(Math.abs(duration - clip.duration) > 1
      ? `Video put back on ${clip.name}, but it's a different length: check the trim`
      : `Video put back on ${clip.name}`)
  }

  async function addVideoFiles(input: File[]) {
    const all = sortVideoFiles(input.filter(isVideoFile))
    if (all.length === 0) { toast("Those aren't video files"); return }
    // A file named like a clip whose video is missing goes back on that clip.
    const missing = clips.filter((c) => !c.url)
    const files: File[] = []
    for (const file of all) {
      const owner = missing.find((c) => c.name === file.name)
      if (owner) { missing.splice(missing.indexOf(owner), 1); await relinkClip(owner.id, file) } else files.push(file)
    }
    if (files.length === 0) return
    setImporting({ done: 0, total: files.length })
    let done = 0
    const newClips = await mapLimit(files, importConcurrency(), async (file): Promise<Clip> => {
      const { thumbnail, duration, aspect } = await readVideoFile(file)
      const id = crypto.randomUUID()
      keepOnDevice(id, file)
      setImporting({ done: ++done, total: files.length })
      const d = Math.max(0, duration)
      return { id, name: file.name, url: URL.createObjectURL(file), thumbnail, duration: d, trimStart: 0, trimEnd: d, showScoreboard: true, minuteMarker: "", showScorerAfterGoal: true, role: "normal", muteAudio: false, ...(aspect ? { sourceAspect: aspect } : {}) }
    })
    setClips((prev) => [...prev, ...newClips])
    setSelectedClipId((id) => id ?? newClips[0]?.id ?? null)
    setImporting(null)
    toast(newClips.length === 1 ? "Clip added" : `${newClips.length} clips added in name order`)
  }

  const handleRelinkSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (file && relinkClipIdRef.current) void relinkClip(relinkClipIdRef.current, file)
  }

  // Warn before leaving while clip files are still being kept on this device.
  useEffect(() => {
    if (pendingSaves <= 0) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "" }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [pendingSaves])

  const handleFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ""
    if (files.length) void addVideoFiles(files)
  }

  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length) void addVideoFiles(files)
  }

  const handleDeleteClip = (clipId: string) => {
    setClips((prev) => { revokeIfBlobUrl(prev.find((c) => c.id === clipId)?.url); return prev.filter((c) => c.id !== clipId) })
    idbDelete(clipId).catch(console.error)
    setGoals((prev) => prev.filter((g) => g.clipId !== clipId))
    setPendingGoal((prev) => (prev?.clipId === clipId ? null : prev))
    setSelectedClipId((prevId) => (prevId !== clipId ? prevId : clips.find((c) => c.id !== clipId)?.id ?? null))
  }

  const stopAndSelect = (sel: { clipId?: string | null; intro?: boolean; outro?: boolean }) => {
    setIsPlayingReel(false); setShowIntroCard(false); setShowOutroCard(false); cardEndsAtRef.current = null
    setSelectedClipId(sel.clipId ?? null); setIntroSelected(!!sel.intro); setOutroSelected(!!sel.outro)
    audioRef.current?.pause()
  }

  const updateClip = (clipId: string, patch: Partial<Clip>) => setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, ...patch } : c)))

  const updateClipTrim = (clipId: string, trimStart: number, trimEnd: number) => {
    setClips((prev) => prev.map((c) => {
      if (c.id !== clipId) return c
      const start = Math.max(0, Math.min(trimStart, c.duration, trimEnd))
      const end = Math.max(0, Math.min(trimEnd, c.duration), start)
      return { ...c, trimStart: start, trimEnd: end }
    }))
  }

  // ── Goals ───────────────────────────────────────────────────────────────────
  const handleGoalClick = () => {
    if (!selectedClip || !videoRef.current || selectedClip.replayOf || !isNormalClip) return
    setPendingGoal({ clipId: selectedClip.id, timeInClip: videoRef.current.currentTime })
  }
  shortcutRef.current = { save: handleSaveProject, goal: handleGoalClick, dialogOpen: !!pendingGoal || !active }

  const handleAddGoalAtReelTime = (reelSeconds: number) => {
    const hit = clipAtReelTime(plan, reelSeconds)
    if (!hit || hit.clip.replayOf || !isNormalRole(hit.clip)) return
    setPendingGoal({ clipId: hit.clip.id, timeInClip: hit.timeInClip })
  }

  const handleGoalSubmit = ({ side, scorerName }: { side: "home" | "away"; scorerName: string }) => {
    if (!pendingGoal) return
    const { clipId, timeInClip } = pendingGoal
    setGoals((prev) => [...prev, { id: crypto.randomUUID(), clipId, timeInClip, side, scorerName, replay: settings.replayByDefault }])
    if (settings.autoTrim) {
      // Keep every goal in this clip inside the trim.
      const clipGoalTimes = [...goals.filter((g) => g.clipId === clipId).map((g) => g.timeInClip), timeInClip]
      const clip = clips.find((c) => c.id === clipId)
      if (clip) updateClipTrim(clipId, Math.max(0, Math.min(...clipGoalTimes) - settings.goalBefore), Math.min(clip.duration, Math.max(...clipGoalTimes) + settings.goalAfter))
    }
    setPendingGoal(null)
  }

  /** Trim every clip that has goals to the goal window. */
  const trimAllGoalClips = () => {
    const count = clips.filter((c) => goals.some((g) => g.clipId === c.id)).length
    setClips((prev) => prev.map((c) => {
      const times = goals.filter((g) => g.clipId === c.id).map((g) => g.timeInClip)
      if (times.length === 0) return c
      const start = Math.max(0, Math.min(...times) - settings.goalBefore)
      const end = Math.min(c.duration, Math.max(...times) + settings.goalAfter)
      return end > start ? { ...c, trimStart: start, trimEnd: end } : c
    }))
    toast(count ? `Trimmed ${count} clip${count === 1 ? "" : "s"} around their goals` : "Mark some goals first")
  }

  const updateGoal = (goalId: string, patch: Partial<GoalEvent>) => setGoals((prev) => prev.map((g) => (g.id === goalId ? { ...g, ...patch } : g)))

  // ── Images and music (kept in the project; no upload needed) ────────────────
  const pickImage = (target: NonNullable<typeof imageTargetRef.current>) => {
    imageTargetRef.current = target
    imageInputRef.current?.click()
  }

  const handleImageSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    const target = imageTargetRef.current
    if (!file || !target) return
    try {
      // Backgrounds fill the frame, so keep more detail, but as a compact photo
      // (they're saved inside the project and its autosave).
      const url = target.kind === "background" ? await imageFileToDataUrl(file, 1600, 0.78) : await imageFileToDataUrl(file)
      if (target.kind === "background") {
        setCardBackground((prev) => ({ ...prev, style: "photo", imageUrl: url }))
      } else if (target.kind === "badge") {
        const field = target.side === "home" ? "homeBadgeUrl" : "awayBadgeUrl"
        setIntro((prev) => { revokeIfBlobUrl(prev[field]); return { ...prev, [field]: url } })
      } else {
        setOutro((prev) => {
          const next = [...prev.sponsorLogoUrls]
          revokeIfBlobUrl(next[target.index])
          next[target.index] = url
          return { ...prev, sponsorLogoUrls: next.filter(Boolean) }
        })
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "That image couldn't be read")
    }
  }

  const handleRemoveSponsorLogo = (index: number) => setOutro((prev) => {
    const next = [...prev.sponsorLogoUrls]
    revokeIfBlobUrl(next[index])
    next.splice(index, 1)
    return { ...prev, sponsorLogoUrls: next }
  })

  const handleMusicUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    idbSave(MUSIC_IDB_KEY, file).catch(console.error)
    revokeIfBlobUrl(music.track?.url)
    setMusic({ track: { name: file.name, url: URL.createObjectURL(file) } })
  }

  const handleRemoveMusic = () => {
    revokeIfBlobUrl(music.track?.url)
    setMusic({ track: null })
    idbDelete(MUSIC_IDB_KEY).catch(console.error)
  }

  // ── Reel preview playback ───────────────────────────────────────────────────
  const loadInto = (v: HTMLVideoElement | null, clip: PlaybackClip, opts: { muted?: boolean } = {}) => {
    if (!v) return
    if (v.src !== clip.url) v.src = clip.url
    v.currentTime = clip.trimStart
    v.playbackRate = clip.playbackRate || 1
    if (opts.muted != null) v.muted = opts.muted
  }
  const clipMuted = (c: PlaybackClip) => !music.clipAudioOn || (c.muteAudio ?? false)
  const inactiveVideo = () => (activePrimaryRef.current ? bufferRef.current : primaryRef.current)

  /** Swap to the preloaded video, then preload the clip after it. */
  const doTransition = (nextIdx: number) => {
    // Intro card between intro-role clips and normal clips
    if (introRoleClips.length > 0 && nextIdx === introRoleClips.length && effectiveIntroDuration > 0) {
      const first = reelPlaybackOrder[nextIdx]
      if (first) loadInto(inactiveVideo(), first, { muted: true })
      setShowIntroCard(true); setSelectedClipId(null); return
    }
    // Outro card between normal clips and outro-role clips
    if (outroRoleClips.length > 0 && nextIdx === introRoleClips.length + normalClips.length && effectiveOutroDuration > 0) {
      loadInto(inactiveVideo(), outroRoleClips[0], { muted: true })
      outroStartTimeRef.current = performance.now(); setShowOutroCard(true); setSelectedClipId(null); return
    }
    const next = reelPlaybackOrder[nextIdx]
    if (!next) {
      if (effectiveOutroDuration > 0) { outroStartTimeRef.current = performance.now(); setShowOutroCard(true); setSelectedClipId(null) }
      else setIsPlayingReel(false)
      return
    }
    const buf = inactiveVideo()
    if (buf) {
      // The buffer was preloaded with this clip; make sure it starts at the right place and speed.
      if (buf.src !== next.url || Math.abs(buf.currentTime - next.trimStart) > 0.3) loadInto(buf, next)
      buf.playbackRate = next.playbackRate || 1
      buf.muted = clipMuted(next)
      void buf.play().catch((err) => console.warn("[reel] play failed", err))
    }
    activePrimaryRef.current = !activePrimaryRef.current
    videoRef.current = activePrimaryRef.current ? primaryRef.current : bufferRef.current
    setActivePrimary(activePrimaryRef.current); setSelectedClipId(next.id)
    const afterNext = reelPlaybackOrder[nextIdx + 1]
    if (afterNext) loadInto(inactiveVideo(), afterNext, { muted: true })
  }

  const handleVideoTimeUpdate = () => {
    const v = videoRef.current
    if (!v || !selectedClip) return
    const vt = v.currentTime
    setVideoCurrentTime(vt)
    setVideoTimeClipId(selectedClip.id)
    if (!isPlayingReel) return
    const idx = reelPlaybackOrder.findIndex((c) => c.id === selectedClip.id)
    if (idx !== -1) setCurrentReelTime((reelClipStartTimes[idx] ?? 0) + Math.max(0, vt - selectedClip.trimStart) / (selectedClip.playbackRate || 1))
    if (vt >= selectedClip.trimEnd) { v.pause(); doTransition(idx + 1) }
  }

  const handleVideoEnded = () => {
    if (!isPlayingReel || !selectedClip) return
    doTransition(reelPlaybackOrder.findIndex((c) => c.id === selectedClip.id) + 1)
  }

  /** Play the reel from any point: a clip, a replay, or part-way into a card. */
  const playReelFrom = (reelSeconds: number) => {
    const point = reelPointAt(plan, reelSeconds, effectiveIntroDuration, effectiveOutroDuration)
    if (!point) return
    const primary = primaryRef.current
    const buffer = bufferRef.current
    primary?.pause(); buffer?.pause()
    audioRef.current?.pause()
    activePrimaryRef.current = true; videoRef.current = primary; setActivePrimary(true)
    setIntroSelected(false); setOutroSelected(false); setIsPlayingReel(true); setSeekNonce((n) => n + 1)
    // The music and the card clocks run from this.
    const t = point.kind === "clip" ? plan.startTimes[point.index] + (point.timeInClip - plan.order[point.index].trimStart) / (plan.order[point.index].playbackRate || 1) : reelSeconds
    reelStartTimeRef.current = performance.now() - Math.max(0, t) * 1000
    musicStartedThisReelRef.current = false
    setCurrentReelTime(Math.max(0, t))
    if (point.kind === "clip") {
      const clip = reelPlaybackOrder[point.index]
      cardEndsAtRef.current = null
      setShowIntroCard(false); setShowOutroCard(false); setSelectedClipId(clip.id)
      if (primary) {
        loadInto(primary, clip, { muted: clipMuted(clip) })
        primary.currentTime = point.timeInClip
        void primary.play().catch((err) => console.warn("[reel] play failed", err))
      }
      const next = reelPlaybackOrder[point.index + 1]
      if (next) loadInto(buffer, next, { muted: true })
      return
    }
    // A card: show it for what's left, with the clip after it ready.
    const total = point.kind === "intro" ? effectiveIntroDuration : effectiveOutroDuration
    cardEndsAtRef.current = performance.now() + Math.max(0, total - point.into) * 1000
    const after = point.kind === "intro" ? reelPlaybackOrder[introRoleClips.length] : outroRoleClips[0]
    if (after) loadInto(primary, after, { muted: true })
    setSelectedClipId(null)
    if (point.kind === "intro") { setShowIntroCard(true); setShowOutroCard(false) }
    else { outroStartTimeRef.current = performance.now() - point.into * 1000; setShowIntroCard(false); setShowOutroCard(true) }
  }

  const handlePlayReel = () => {
    if (reelPlaybackOrder.length === 0 && effectiveIntroDuration <= 0 && effectiveOutroDuration <= 0) return
    playReelFrom(0)
  }

  /** How long the card now showing stays up: what's left after a skip, else all of it. */
  const cardMs = (seconds: number) => (cardEndsAtRef.current != null ? Math.max(0, cardEndsAtRef.current - performance.now()) : seconds * 1000)

  // Outside playback, the music volume follows the slider.
  useEffect(() => {
    if (!isPlayingReel && audioRef.current) audioRef.current.volume = music.volume
  }, [music.volume, music.track, isPlayingReel])

  // Animation-frame loop: intro/outro card timing, music start and fade-out.
  useEffect(() => {
    if (!isPlayingReel) { audioRef.current?.pause(); return }
    const tick = () => {
      const l = live.current
      if (!l.isPlayingReel) return
      const elapsed = (performance.now() - reelStartTimeRef.current) / 1000
      if (l.showIntroCard) setCurrentReelTime(elapsed)
      if (l.showOutroCard) setCurrentReelTime(l.outroStart + (performance.now() - outroStartTimeRef.current) / 1000)
      const audio = audioRef.current
      if (audio && l.music.track && !musicStartedThisReelRef.current && elapsed >= l.music.startInReel) {
        musicStartedThisReelRef.current = true
        // Started late when the reel was skipped past the music's start.
        audio.currentTime = Math.max(0, l.music.startInTrack + elapsed - l.music.startInReel)
        audio.volume = l.music.volume
        void audio.play().catch(() => {})
      }
      if (audio && musicStartedThisReelRef.current) {
        const endSec = l.music.endInReel !== "" ? Number(l.music.endInReel) : l.totalDuration
        if (endSec > 0) {
          const dur = Math.max(l.music.fadeOutDuration, 0.001)
          const fadeStart = endSec - dur
          if (elapsed >= endSec) { if (!audio.paused) { audio.volume = 0; audio.pause() } }
          else if (elapsed >= fadeStart) audio.volume = Math.max(0, l.music.volume * (1 - (elapsed - fadeStart) / dur))
          else audio.volume = l.music.volume
        }
      }
      rafIdRef.current = requestAnimationFrame(tick)
    }
    rafIdRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafIdRef.current)
  }, [isPlayingReel])

  useEffect(() => {
    if (!isPlayingReel || !showIntroCard) return
    const afterIntro = reelPlaybackOrder[introRoleClips.length]
    const t = window.setTimeout(() => {
      cardEndsAtRef.current = null
      setShowIntroCard(false)
      if (afterIntro && isNormalRole(afterIntro)) setSelectedClipId(afterIntro.id)
      else if (effectiveOutroDuration > 0) { outroStartTimeRef.current = performance.now(); setShowOutroCard(true) }
      else if (afterIntro) setSelectedClipId(afterIntro.id)
      else setIsPlayingReel(false)
    }, cardMs(effectiveIntroDuration))
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingReel, showIntroCard, seekNonce])

  useEffect(() => {
    if (!isPlayingReel || !showOutroCard) return
    const t = window.setTimeout(() => {
      cardEndsAtRef.current = null
      setShowOutroCard(false)
      if (outroRoleClips[0]) setSelectedClipId(outroRoleClips[0].id)
      else setIsPlayingReel(false)
    }, cardMs(effectiveOutroDuration))
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingReel, showOutroCard, seekNonce])

  // After a card, play whichever clip is now selected in the active video.
  useEffect(() => {
    if (!isPlayingReel || showIntroCard || showOutroCard || !selectedClip) return
    const v = videoRef.current
    if (v && v.paused) {
      // (A clip skipped into part-way keeps its place.)
      if (v.src !== selectedClip.url || v.currentTime < selectedClip.trimStart - 0.3 || v.currentTime >= selectedClip.trimEnd) loadInto(v, selectedClip)
      v.playbackRate = selectedClip.playbackRate || 1
      v.muted = clipMuted(selectedClip)
      void v.play().catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingReel, showIntroCard, showOutroCard])

  // Not playing: show the selected clip in the primary video at its trim start.
  useEffect(() => {
    if (isPlayingReel) return
    if (!activePrimaryRef.current) { activePrimaryRef.current = true; videoRef.current = primaryRef.current; setActivePrimary(true) }
    // Release the second video so phones keep a decoder free for the preview.
    const buf = bufferRef.current
    if (buf && buf.getAttribute("src")) { buf.pause(); buf.removeAttribute("src"); buf.load() }
    setPlayError(null)
    if (selectedClip) loadInto(primaryRef.current, selectedClip)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingReel, selectedClip?.id, selectedClip?.trimStart, selectedClip?.trimEnd])

  useEffect(() => {
    if (isPlayingReel) return
    if (!selectedClip) { setCurrentReelTime(0); return }
    const idx = reelPlaybackOrder.findIndex((c) => c.id === selectedClip.id)
    if (idx === -1) { setCurrentReelTime(0); return }
    const inClip = Math.max(0, Math.min(videoCurrentTime - selectedClip.trimStart, selectedClip.trimEnd - selectedClip.trimStart))
    setCurrentReelTime((reelClipStartTimes[idx] ?? 0) + inClip / (selectedClip.playbackRate || 1))
  }, [isPlayingReel, selectedClip, videoCurrentTime, reelPlaybackOrder, reelClipStartTimes])

  // Warm the image cache so badges are ready when the intro card appears.
  useEffect(() => {
    for (const src of [intro.homeBadgeUrl, intro.awayBadgeUrl]) if (src) { const img = new Image(); img.src = src }
  }, [intro.homeBadgeUrl, intro.awayBadgeUrl])

  // ── Layout ──────────────────────────────────────────────────────────────────
  const overlayHidden = isPlayingReel && (showIntroCard || showOutroCard)
  const videoVisible = !!selectedClip?.url && !overlayHidden
  // Zoom shows while the reel plays (while editing, the video has its controls,
  // which zoom would push off-screen, so the clip settings show it instead).
  // Set straight on the playing video every frame from its own time: smooth,
  // and a new clip starts at its own zoom instead of animating from the last.
  // Play a clip from just before a muted moment, to check it.
  const listenFrom = (clip: Clip, t: number) => {
    const v = videoRef.current
    if (isPlayingReel || !v || !selectedClip || selectedClip.id !== clip.id || selectedClip.replayOf) return
    v.currentTime = Math.max(clip.trimStart, t - 1)
    void v.play().catch(() => {})
  }

  // The playing clip's own sound: its volume, silenced in its muted moments.
  // Set every frame from the video's own time, like the zoom below. (iPhones
  // ignore volume on video, so there only the muting is heard in the preview;
  // the finished video has both.)
  const soundClipRef = useRef<PlaybackClip | null>(null)
  soundClipRef.current = selectedClip
  const clipAudioOnRef = useRef(music.clipAudioOn)
  clipAudioOnRef.current = music.clipAudioOn
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const v = videoRef.current
      const c = soundClipRef.current
      if (v && c && !v.paused && v.src === c.url && clipAudioOnRef.current && !c.muteAudio) {
        const silent = isMutedAt(c.mutedMoments, v.currentTime)
        if (v.muted !== silent) v.muted = silent
        const level = c.volume ?? 1
        if (Math.abs(v.volume - level) > 0.001) v.volume = level
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const zoomClipRef = useRef<PlaybackClip | null>(null)
  zoomClipRef.current = isPlayingReel ? selectedClip : null
  useEffect(() => {
    if (!isPlayingReel) return
    const place = (v: HTMLVideoElement | null, box: ReturnType<typeof clipZoomBox>) => {
      if (!v) return
      v.style.left = box?.left ?? ""
      v.style.top = box?.top ?? ""
      v.style.width = box?.width ?? ""
      v.style.height = box?.height ?? ""
      // Tailwind's base styles cap videos at max-width: 100%, which would
      // stop the enlarged video at the frame's width and leave black at a side.
      v.style.maxWidth = box ? "none" : ""
      v.style.maxHeight = box ? "none" : ""
    }
    const videos = [primaryRef.current, bufferRef.current]
    let raf = 0
    const tick = () => {
      const c = zoomClipRef.current
      for (const v of videos) {
        place(v, v && v === videoRef.current && c && v.src === c.url ? clipZoomBox(c.zoom, (v.currentTime - c.trimStart) / Math.max(0.01, c.trimEnd - c.trimStart)) : undefined)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      for (const v of videos) place(v, undefined)
    }
  }, [isPlayingReel])
  const nextStep = (to: Step, label: string) => (
    <button type="button" onClick={() => { setStep(to); window.scrollTo({ top: 0, behavior: "smooth" }) }}
      className="mt-4 w-full rounded-lg border border-neutral-700 py-2.5 text-sm font-semibold text-neutral-200 hover:bg-neutral-800">{label} →</button>
  )

  return (
    <div className="flex min-h-screen flex-col bg-neutral-950 pb-20 text-white md:pb-0"
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setDragActive(true) } }}
      onDragLeave={(e) => { if (e.relatedTarget === null) setDragActive(false) }}
      onDrop={handleDrop}>
      {music.track && <audio ref={audioRef} key={music.track.url} src={music.track.url} loop className="hidden" />}
      <input ref={fileInputRef} type="file" accept="video/*" multiple className="hidden" onChange={handleFilesSelected} />
      <input ref={relinkInputRef} type="file" accept="video/*" className="hidden" onChange={handleRelinkSelected} />
      <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handleImageSelected(e)} />
      <input ref={musicInputRef} type="file" accept="audio/*" className="hidden" onChange={handleMusicUpload} />

      {dragActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-4 border-dashed border-yellow-500 bg-black/70">
          <p className="text-lg font-semibold text-yellow-400">Drop video files to add them</p>
        </div>
      )}

      {pendingGoal && (
        <GoalDialog timeInClip={pendingGoal.timeInClip} homeName={scoreboard.homeTeamName} awayName={scoreboard.awayTeamName}
          recentScorers={recentScorers}
          autoTrim={settings.autoTrim} onAutoTrimChange={(autoTrim) => setSettings({ autoTrim })}
          trimBefore={settings.goalBefore} trimAfter={settings.goalAfter}
          replay={settings.replayByDefault} onReplayChange={(replayByDefault) => setSettings({ replayByDefault })}
          onSubmit={handleGoalSubmit} onCancel={() => setPendingGoal(null)} />
      )}

      <header className="flex shrink-0 items-center gap-3 border-b border-neutral-800 px-4 py-2">
        <img src="/logo.png" alt="QuickCut Match" className="h-9 w-auto shrink-0 rounded bg-black p-0.5" />
        <input type="text" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} aria-label="Reel name"
          className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent px-0 text-sm text-neutral-300 focus:border-neutral-600 focus:outline-none"
          placeholder="Reel name" />
        <span className="hidden shrink-0 text-xs text-neutral-500 sm:inline" role="status">
          {toastText ?? (pendingSaves > 0 ? `Keeping ${pendingSaves} clip${pendingSaves === 1 ? "" : "s"} on this device… don't close yet` : autoSaveStatus === "saved" ? "● Saved on this device" : autoSaveStatus === "pending" ? "Saving…" : autoSaveStatus === "failed" ? "⚠ Not saved: this device's storage is full. Export the project file to keep it." : "")}
        </span>
        <AccountMenu onUpgrade={() => setShowUpgradeModal(true)} />
      </header>
      {toastText && <p className="px-4 pt-1 text-xs text-neutral-300 sm:hidden" role="status">{toastText}</p>}

      {draftBanner === "restored" && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-yellow-600/30 bg-yellow-500/10 px-4 py-2" role="status">
          <span className="text-sm text-yellow-300">Your last reel is back, just as you left it.</span>
          <div className="flex gap-2">
            <button type="button" onClick={handleStartNewReel} className="rounded-lg border border-neutral-700 px-3 py-1 text-xs text-neutral-400 hover:bg-neutral-800">Start a new reel</button>
            <button type="button" onClick={() => setDraftBanner("dismissed")} aria-label="Close" className="rounded-lg px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800">✕</button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 p-3 md:grid md:grid-cols-[minmax(0,1fr)_380px] md:items-start md:gap-6 md:p-5">
        {/* Preview and timeline */}
        <div className="md:sticky md:top-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AspectRatioPicker value={aspectRatio} onChange={setAspectRatio} />
              <button type="button" aria-pressed={glowUp} onClick={() => setGlowUp((g) => !g)}
                title="Brighter, richer colours for flat match footage"
                className={`whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${glowUp ? "border-yellow-400 bg-yellow-400/20 text-yellow-300" : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-neutral-500"}`}>
                ✨ Glow
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden whitespace-nowrap text-xs tabular-nums text-neutral-500 sm:inline">{formatTime(currentReelTime)} / {formatTime(totalReelDuration)}</span>
              <button type="button" disabled={clips.length === 0}
                onClick={() => (isPlayingReel ? stopAndSelect({ clipId: settingsClip?.id ?? null }) : handlePlayReel())}
                className="rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-40">
                {isPlayingReel ? "■ Stop" : "▶ Play reel"}
              </button>
            </div>
          </div>

          <div className={`relative mx-auto w-full overflow-hidden rounded-xl border border-neutral-700 bg-black ${ASPECT_RATIO_CLASS[aspectRatio]} ${aspectRatio === "vertical" ? "max-w-[16rem]" : aspectRatio === "square" ? "max-w-md" : ""}`}>
            {([["primary", primaryRef, true], ["buffer", bufferRef, false]] as const).map(([key, ref, isPrimary]) => {
              const active = activePrimary === isPrimary
              return (
                <video key={key}
                  ref={(el) => { ref.current = el; if (activePrimaryRef.current === isPrimary) videoRef.current = el }}
                  preload="auto" playsInline
                  controls={active && !!selectedClip?.url && !isPlayingReel}
                  muted={!active || !selectedClip || clipMuted(selectedClip)}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ opacity: active && videoVisible ? 1 : 0, pointerEvents: active ? "auto" : "none", transition: "opacity 0.08s linear", objectPosition: active && selectedClip ? framingObjectPosition(selectedClip.framing) : undefined, filter: glowUp ? GLOW_UP_FILTER : undefined }}
                  onLoadedMetadata={(e) => {
                    // Clips added before their shape was recorded learn it here (framing needs it).
                    const v = e.currentTarget
                    const c = clips.find((x) => x.url && x.url === v.currentSrc)
                    if (c && !c.sourceAspect && v.videoWidth && v.videoHeight) updateClip(c.id, { sourceAspect: v.videoWidth / v.videoHeight })
                  }}
                  onTimeUpdate={() => { if (activePrimaryRef.current === isPrimary) handleVideoTimeUpdate() }}
                  onError={(e) => {
                    if (activePrimaryRef.current !== isPrimary || !e.currentTarget.getAttribute("src")) return
                    const code = e.currentTarget.error?.code
                    setPlayError(code === 4 ? "This browser can't play this clip's video format." : code === 3 ? "This clip couldn't be decoded. The phone may be out of video memory: close other tabs and try again." : "This clip couldn't be loaded. Try adding the file again.")
                  }}
                  onEnded={() => { if (activePrimaryRef.current === isPrimary) handleVideoEnded() }} />
              )
            })}

            {isPlayingReel && showIntroCard && effectiveIntroDuration > 0 && <CardPreview kind="intro" data={reelData} presetId={aspectRatio} />}
            {isPlayingReel && showOutroCard && effectiveOutroDuration > 0 && <CardPreview kind="outro" data={reelData} presetId={aspectRatio} />}
            {!isPlayingReel && introSelected && effectiveIntroDuration > 0 && <CardPreview kind="intro" data={reelData} presetId={aspectRatio} playing={false} frame={slots.introCard > 0 ? slots.introCard - 20 : undefined} />}
            {!isPlayingReel && outroSelected && effectiveOutroDuration > 0 && <CardPreview kind="outro" data={reelData} presetId={aspectRatio} playing={false} />}

            {!selectedClip?.url && !isPlayingReel && !introSelected && !outroSelected && (
              <button type="button" onClick={() => {
                if (settingsClip) { relinkClipIdRef.current = settingsClip.id; relinkInputRef.current?.click() } else fileInputRef.current?.click()
              }} className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-neutral-400">
                {selectedClip ? (
                  <><span className="text-sm">This clip's video isn't on this device.</span><span className="rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black">Choose {settingsClip?.name ?? "the file"} again</span><span className="text-xs text-neutral-500">It goes back on this clip, keeping its goals, trim and zoom.</span></>
                ) : (
                  <><span className="rounded-lg bg-yellow-500 px-4 py-2 text-sm font-bold text-black">+ Add clips</span><span className="text-xs text-neutral-500">Pick several at once. They stay on this device.</span></>
                )}
              </button>
            )}

            {playError && !isPlayingReel && (
              <div className="absolute inset-x-3 bottom-3 z-20 rounded-lg bg-red-950/90 px-3 py-2 text-xs text-red-100" role="alert">{playError}</div>
            )}
            {selectedClip?.replayOf && videoVisible && (
              <div className={`pointer-events-none absolute right-3 z-10 rounded bg-yellow-500/90 px-2 py-1 text-[10px] font-extrabold tracking-widest text-black ${aspectRatio === "vertical" ? "top-[22%]" : "top-3"}`}>REPLAY</div>
            )}
            {selectedClip?.url && isNormalClip && !selectedClip.replayOf && !overlayHidden && !introSelected && !outroSelected && (
              <button type="button" onClick={handleGoalClick} title="Mark a goal here (G)"
                className={`absolute right-3 z-10 rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black shadow-lg hover:bg-yellow-400 ${aspectRatio === "vertical" ? "top-[22%]" : "top-3"}`}>⚽ GOAL</button>
            )}
            {selectedClip?.url && isNormalClip && selectedClip.showScoreboard && !overlayHidden && reelData.scoreboard && !introSelected && !outroSelected && (() => {
              // Until the player reports a time for this clip, it is at the clip's start
              // (the last clip's time would flash the next goal's scorer and score).
              const t = videoTimeClipId === selectedClip.id ? videoCurrentTime : selectedClip.trimStart
              const now = scoreAt({ scoreboard, goals, order: reelPlaybackOrder.map((c) => c.id), clipId: selectedClip.id, timeInClip: t })
              const scorer = selectedClip.showScorerAfterGoal ? now.scorer : null
              return <ScoreboardPreview presetId={aspectRatio} {...reelData.scoreboard} visible homeScore={now.home} awayScore={now.away}
                clockOrPeriod={selectedClip.minuteMarker || undefined} scorerName={scorer?.scorerName} scorerSide={scorer?.side}
                goalFlash={scorer && t - scorer.timeInClip < GOAL_FLASH_SECONDS ? Math.max(0, t - scorer.timeInClip) : undefined} />
            })()}
            {outro.sponsorLogoUrls[0] && selectedClip?.url && isNormalClip && !overlayHidden && !introSelected && !outroSelected && (
              <div className={`pointer-events-none absolute flex items-center justify-center rounded-md bg-black/45 px-1.5 py-1 ${aspectRatio === "vertical" ? "bottom-[26%] left-1/2 -translate-x-1/2" : "bottom-2.5 right-2.5"}`}>
                <img src={outro.sponsorLogoUrls[0]} alt="Sponsor" className="h-10 max-w-[110px] object-contain" />
              </div>
            )}
          </div>

          <div className="mt-3">
            <TimelineTrack clips={clips} goals={goals} selectedClipId={settingsClip?.id ?? null}
              introSelected={introSelected} outroSelected={outroSelected}
              currentReelTime={currentReelTime}
              introDurationSeconds={effectiveIntroDuration} outroDurationSeconds={effectiveOutroDuration}
              clipStarts={clipStarts} replaySecondsByClip={replaySecondsByClip} totalDuration={totalReelDuration}
              onSelectClip={(id) => { markTimelineUsed(); stopAndSelect({ clipId: id }); setStep("clips") }}
              onSelectIntro={() => { stopAndSelect({ intro: true }); setStep("match") }}
              onSelectOutro={() => { stopAndSelect({ outro: true }); setStep("match") }}
              onTrimIntro={(d) => setIntro((p) => ({ ...p, durationSeconds: Math.max(1, Math.min(10, d - slots.lineups / 30)) }))}
              onTrimOutro={(d) => setOutro((p) => ({ ...p, durationSeconds: Math.max(2, Math.min(20, d - slots.stats / 30)) }))}
              onReorder={(from, to) => { markTimelineUsed(); setClips((prev) => arrayMove(prev, from, to)) }}
              onTrimClip={(id, start, end) => { markTimelineUsed(); updateClipTrim(id, start, end) }} onAddGoalAtReelTime={handleAddGoalAtReelTime}
              playing={isPlayingReel} onSeekReel={playReelFrom}
              onTrimPreview={(clipId, time) => {
                // Show the frame being trimmed to (the handle selects its clip first).
                const v = videoRef.current
                if (isPlayingReel || !v) return
                const c = clips.find((x) => x.id === clipId)
                if (!c || v.src !== c.url) return
                v.pause()
                v.currentTime = time
              }} />
            {clips.length > 0 && !timelineUsed && <p className="mt-1 text-[11px] text-neutral-500">Tap a clip to play it · drag its yellow edges to trim · press and hold to move it</p>}
          </div>
        </div>

        {/* Steps */}
        <div className="mt-4 md:mt-0">
          <StepNav step={step} onChange={setStep} badges={{ clips: clips.length || "", goals: goals.length || "" }} />

          {step === "clips" && (
            <div className="space-y-4">
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={!!importing}
                className="w-full rounded-xl bg-yellow-500 py-3 text-sm font-bold text-black hover:bg-yellow-400 disabled:opacity-60">
                {importing ? `Adding ${importing.done} of ${importing.total}…` : clips.length ? "+ Add more clips" : "+ Add clips"}
              </button>
              {settingsClip ? (
                <ClipSettingsPanel clip={settingsClip} goalCount={goals.filter((g) => g.clipId === settingsClip.id).length}
                  onUpdate={(patch) => updateClip(settingsClip.id, patch)} onDelete={() => handleDeleteClip(settingsClip.id)}
                  aspectClass={ASPECT_RATIO_CLASS[aspectRatio]}
                  frameAspect={aspectRatio === "vertical" ? 9 / 16 : aspectRatio === "square" ? 1 : 16 / 9}
                  onTrim={(start, end) => updateClipTrim(settingsClip.id, start, end)}
                  currentTime={!isPlayingReel && selectedClip && !selectedClip.replayOf && selectedClip.id === settingsClip.id ? videoCurrentTime : null}
                  onListen={(t) => listenFrom(settingsClip, t)}
                  hasReplay={goals.some((g) => g.clipId === settingsClip.id && g.replay)} />
              ) : clips.length === 0 ? (
                <p className="text-xs text-neutral-500">Tip: download short highlight clips from Veo rather than long sections. They're quicker to add and to make into a video.</p>
              ) : null}
              <MusicPanel music={music} setMusic={setMusic} onPickFile={() => musicInputRef.current?.click()} onRemove={handleRemoveMusic}
                onLibraryTrack={(track) => { revokeIfBlobUrl(music.track?.url); setMusic({ track }) }} />
              {nextStep("match", "Next: match details")}
            </div>
          )}

          {step === "match" && (
            <div>
              <MatchPanel intro={intro} setIntro={setIntro} introEnabled={introEnabled} setIntroEnabled={setIntroEnabled}
                scoreboard={scoreboard} setScoreboard={setScoreboard} onPickBadge={(side) => pickImage({ kind: "badge", side })} />
              <LineupsPanel lineups={lineups} setLineups={setLineups} homeName={intro.teamName} awayName={intro.opponent} />
              <StatsPanel stats={stats} setStats={setStats} homeName={intro.teamName} awayName={intro.opponent} toast={toast} />
              <CardBackgroundPanel background={cardBackground} setBackground={setCardBackground} suggestedColor={scoreboard.accentColor}
                onPickPhoto={() => pickImage({ kind: "background" })}
                preview={effectiveIntroDuration > 0 || effectiveOutroDuration > 0
                  ? <CardPreview kind={effectiveIntroDuration > 0 ? "intro" : "outro"} data={reelData} presetId="landscape" playing={false} />
                  : null} />
              <OutroPanel outro={outro} setOutro={setOutro} computedScore={computedScore}
                preview={reelData.outro ? <CardPreview kind="outro" data={reelData} presetId="landscape" playing={false} /> : null}
                onPickSponsor={(index) => pickImage({ kind: "sponsor", index })} onRemoveSponsor={handleRemoveSponsorLogo} />
              <ClubProfilePanel profiles={clubProfiles} currentTeamName={intro.teamName} onSave={handleSaveClubProfile} onApply={handleApplyClubProfile} onDelete={deleteClubProfile} />
              {nextStep("goals", "Next: goals")}
            </div>
          )}

          {step === "goals" && (
            <div>
              <p className="mb-3 text-xs text-neutral-400">Tap a clip, play it, and press <b className="text-yellow-400">⚽ GOAL</b> as the ball goes in. Every goal and the score are listed here to check.</p>
              <GoalClipsPanel settings={settings} setSettings={setSettings} goals={goals} clips={clips} scoreboard={scoreboard}
                onTrimAll={trimAllGoalClips} onUpdateGoal={updateGoal} onDeleteGoal={(id) => setGoals((prev) => prev.filter((g) => g.id !== id))}
                onSelectClip={(id) => stopAndSelect({ clipId: id })} />
              {nextStep("video", "Next: make the video")}
            </div>
          )}

          {step === "video" && (
            <div className="space-y-4">
              <ValidationPanel errors={clips.length ? deviceValidationErrors : []} />
              <DeviceRenderPanel getProject={() => buildDeviceProject(editorState)} presetId={aspectRatio}
                disabled={deviceValidationErrors.length > 0} disabledReason={deviceValidationErrors.join(" · ")}
                fileName={fileName} caption={shareCaption(editorState)}
                onBeforeRender={() => {
                  // Free the preview's video decoders for the video maker.
                  stopAndSelect({ clipId: settingsClip?.id ?? null })
                  for (const v of [primaryRef.current, bufferRef.current]) if (v) { v.pause(); v.removeAttribute("src"); v.load() }
                }}
                onAfterRender={() => { if (selectedClip) loadInto(primaryRef.current, selectedClip) }} />
              {uploadNote && <p className="text-xs text-neutral-400" role="status">{uploadNote}</p>}
              {renderState.status !== "idle" && (
                <RenderPanel renderState={renderState} fileName={fileName}
                  defaultCaption={[shareCaption(editorState), intro.matchDate ? `📅 ${intro.matchDate}` : "", intro.ageGroup ? `⚽ ${intro.ageGroup}` : ""].filter(Boolean).join(" · ") + "\n#MatchHighlights #Football"}
                  onReset={() => setRenderState(IDLE_RENDER)} />
              )}
              {renderState.status === "done" && <PromoCard promo={promotionFor("done")} label="Also from us" />}
              <MoreOptions label="Other options">
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleSaveProject} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Save a copy</button>
                  <button type="button" onClick={() => void handleLoadProject()} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Open saved copy</button>
                  <button type="button" onClick={handleExportProject} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-800">Export project file</button>
                </div>
                <p className="text-[11px] text-neutral-500">Your reel already saves itself on this device as you work.</p>
                <label className="flex cursor-pointer items-center gap-2 border-t border-neutral-800 pt-2.5">
                  <input type="checkbox" checked={settings.credit} onChange={(e) => setSettings({ credit: e.target.checked })} className="h-3.5 w-3.5 accent-yellow-500" />
                  <span className="text-xs text-neutral-300">Show “Made with QuickCut” on the outro (helps other clubs find it)</span>
                </label>
                <StorageTidy keep={[...clips.map((c) => c.id), MUSIC_IDB_KEY]} onDone={toast} />
                <a href="/privacy.html" target="_blank" rel="noreferrer" className="block border-t border-neutral-800 pt-2.5 text-[11px] text-neutral-400 underline">Privacy and safeguarding</a>
                {renderState.status === "idle" && (
                  <div className="border-t border-neutral-800 pt-2.5">
                    <p className="mb-2 text-[11px] text-neutral-500">Device too slow or not supported? The server can make it instead. This uploads your clips and uses a render from your allowance.</p>
                    <button type="button" onClick={() => void handleRenderOnServer()} disabled={serverBusy || deviceValidationErrors.length > 0}
                      className="rounded-lg border border-neutral-600 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40">Render on server</button>
                  </div>
                )}
              </MoreOptions>
              <ExploreTools />
            </div>
          )}
        </div>
      </main>

      {showUpgradeModal && <UpgradeModal onClose={() => setShowUpgradeModal(false)} />}
    </div>
  )
}
