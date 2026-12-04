import { useEffect, useMemo, useRef, useState } from "react"
import type { ChangeEvent, DragEvent } from "react"
import { useAuth } from "./context/AuthContext"
import { AccountMenu } from "./components/AccountMenu"
import { UpgradeModal } from "./components/UpgradeModal"
import { RenderLimitError, getRenderStatus, startRender } from "./lib/renderApi"
import { isFirebaseConfigured, uploadMediaToStorage } from "./firebase"
import { idbSave, idbGet, idbDelete } from "./idb"
import { validateProjectForExport } from "./lib/validateProject"
import type { AspectRatioPreset, Clip, ClipRole, ClubProfile, GoalEvent, IntroData, OutroData, ProjectData, RenderState, ScoreboardData } from "./types"
import { ClubProfilePanel } from "./components/ClubProfilePanel"
import { useClubProfiles } from "./hooks/useClubProfiles"
import { CardPreview, ScoreboardPreview } from "./components/ReelOverlays"
import { projectJsonToHighlightReelData } from "../../Renderer/src/data/projectAdapter"
import { scoreAt } from "./lib/score"
import { AspectRatioPicker } from "./components/AspectRatioPicker"
import { ValidationPanel } from "./components/ValidationPanel"
import { RenderPanel } from "./components/RenderPanel"
import { DeviceRenderPanel } from "./components/DeviceRenderPanel"
import { TimelineTrack } from "./components/TimelineTrack"
import { GoalDialog } from "./components/GoalDialog"
import { ClipList } from "./components/ClipList"
import { MatchPanel } from "./components/MatchPanel"
import { OutroPanel } from "./components/OutroPanel"
import { ClipSettingsPanel } from "./components/ClipSettingsPanel"
import { MusicPanel } from "./components/MusicPanel"
import { GoalClipsPanel } from "./components/GoalClipsPanel"
import { arrayMove } from "@dnd-kit/sortable"
import { withReplays } from "../../Renderer/src/lib/replays"
import { buildReelPlan, clipAtReelTime, clipReelSeconds, isNormalRole, type PlaybackClip } from "./lib/reelPlan"
import {
  DEFAULT_INTRO, DEFAULT_OUTRO, buildDeviceProject, buildProjectSnapshot, outroScore, parseProject,
  remoteOf, safeFileName, shareCaption, type EditorState, type MusicState,
} from "./lib/projectFile"
import { formatTime } from "./lib/format"
import { imageFileToDataUrl, importConcurrency, isVideoFile, mapLimit, readVideoFile, revokeIfBlobUrl, sortVideoFiles } from "./lib/media"
import { loadSettings, saveSettings, type EditorSettings } from "./lib/settings"

// Storage keys are unchanged from QuickCut 1 so saved projects still load.
const PROJECT_STORAGE_KEY = "ambassadors-fc-highlight-editor-project"
const DRAFT_STORAGE_KEY = "ambassadors-fc-highlight-editor-draft"
const MUSIC_IDB_KEY = "__music__"
const TOAST_MS = 3000

const ASPECT_RATIO_CLASS: Record<AspectRatioPreset, string> = {
  landscape: "aspect-video",
  square: "aspect-square",
  vertical: "aspect-[9/16]",
}

const DEFAULT_MUSIC: MusicState = { track: null, volume: 0.7, startInReel: 0, startInTrack: 0, endInReel: "", fadeOutDuration: 1, clipAudioOn: true }
const IDLE_RENDER: RenderState = { status: "idle", jobId: null, progress: 0, downloadUrl: null, error: null }

export default function App() {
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
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>("landscape")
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
  const [currentReelTime, setCurrentReelTime] = useState(0)
  const [toastText, setToastText] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768)
  const [autoSaveStatus, setAutoSaveStatus] = useState<"saved" | "pending" | null>(null)
  const [draftBanner, setDraftBanner] = useState<"visible" | "dismissed" | null>(null)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768)
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [renderState, setRenderState] = useState<RenderState>(IDLE_RENDER)
  const [uploadNote, setUploadNote] = useState<string | null>(null)
  const { incrementRendersUsed, refreshUser } = useAuth()
  const { profiles: clubProfiles, addProfile: addClubProfile, deleteProfile: deleteClubProfile } = useClubProfiles()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const imageTargetRef = useRef<{ kind: "badge"; side: "home" | "away" } | { kind: "sponsor"; index: number } | null>(null)
  const musicInputRef = useRef<HTMLInputElement | null>(null)
  const devicePanelRef = useRef<HTMLDivElement | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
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
  const rafIdRef = useRef(0)
  // Latest values for the animation-frame loop, without re-subscribing it.
  const live = useRef({ isPlayingReel, showIntroCard, showOutroCard, music, totalDuration: 0, outroSeconds: 0 })

  // ── Derived ─────────────────────────────────────────────────────────────────
  const editorState: EditorState = { projectTitle, aspectRatio, clips, intro, introEnabled, outro, scoreboard, goals, music, replaySlowMotion: settings.replaySlowMotion }
  const effectiveIntroDuration = introEnabled ? intro.durationSeconds : 0
  const effectiveOutroDuration = outro.enabled ? outro.durationSeconds : 0
  const playbackClips = useMemo(
    () => withReplays(clips, goals, { slowMotion: settings.replaySlowMotion }) as PlaybackClip[],
    [clips, goals, settings.replaySlowMotion],
  )
  const plan = useMemo(() => buildReelPlan(playbackClips, effectiveIntroDuration, effectiveOutroDuration), [playbackClips, effectiveIntroDuration, effectiveOutroDuration])
  const { introRoleClips, normalClips, outroRoleClips, order: reelPlaybackOrder, startTimes: reelClipStartTimes, totalDuration: totalReelDuration } = plan
  live.current = { isPlayingReel, showIntroCard, showOutroCard, music, totalDuration: totalReelDuration, outroSeconds: effectiveOutroDuration }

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

  const deviceProject = buildDeviceProject(editorState)
  const deviceValidationErrors = validateProjectForExport(deviceProject as unknown as ProjectData)
  // What the renderer will draw (intro, outro, scoreboard), for the preview.
  const reelData = projectJsonToHighlightReelData(deviceProject, { videoBasePath: "/" })
  const serverBusy = renderState.status === "submitting" || renderState.status === "queued" || renderState.status === "rendering"
  const fileName = safeFileName(projectTitle)

  // ── Small helpers ───────────────────────────────────────────────────────────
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
    })))
    // Old projects used clubBadgeUrl for the home badge.
    const rawIntro = project.intro as IntroData & { clubBadgeUrl?: string }
    setIntro({ ...DEFAULT_INTRO, ...rawIntro, homeBadgeUrl: rawIntro.homeBadgeUrl ?? rawIntro.clubBadgeUrl ?? "", awayBadgeUrl: rawIntro.awayBadgeUrl ?? "", durationSeconds: rawIntro.durationSeconds || DEFAULT_INTRO.durationSeconds })
    if (project.outro) setOutro({ ...DEFAULT_OUTRO, ...project.outro, enabled: (project.outro.durationSeconds ?? 1) > 0, durationSeconds: project.outro.durationSeconds || DEFAULT_OUTRO.durationSeconds })
    setScoreboard(project.scoreboard)
    setGoals(project.goals)
    if (project.replay) setSettings({ replaySlowMotion: project.replay.slowMotion })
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
  const handleRestoreDraft = async () => {
    const project = parseProject(localStorage.getItem(DRAFT_STORAGE_KEY))
    setDraftBanner("dismissed")
    if (!project) return
    await applyProjectToState(project)
    toast("Draft restored")
  }

  const handleExportProject = () => {
    const project = buildProjectSnapshot(editorState)
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }))
    const a = document.createElement("a")
    a.href = url; a.download = `${safeFileName(project.projectTitle, "highlight-project")}.json`; a.click()
    URL.revokeObjectURL(url)
    toast("Project exported")
  }

  // On start: offer to carry on with the last session's work.
  useEffect(() => {
    const project = parseProject(localStorage.getItem(DRAFT_STORAGE_KEY))
    if (project && project.clips.length > 0) setDraftBanner("visible")
  }, [])

  // Autosave the draft 2 s after the last change, and when the page is hidden.
  const saveDraftRef = useRef(() => {})
  saveDraftRef.current = () => { if (draftBanner !== "visible") setAutoSaveStatus(writeStorage(DRAFT_STORAGE_KEY) ? "saved" : null) }
  useEffect(() => {
    if (draftBanner === "visible") return // don't overwrite the draft before it's restored or dismissed
    setAutoSaveStatus("pending")
    const tid = window.setTimeout(() => saveDraftRef.current(), 2000)
    return () => window.clearTimeout(tid)
  }, [clips, intro, introEnabled, outro, scoreboard, goals, music, projectTitle, aspectRatio, settings.replaySlowMotion, draftBanner])
  useEffect(() => {
    const onHide = () => saveDraftRef.current()
    window.addEventListener("pagehide", onHide)
    return () => window.removeEventListener("pagehide", onHide)
  }, [])

  // Ctrl/Cmd+S saves; G marks a goal.
  const shortcutRef = useRef({ save: handleSaveProject, goal: () => {}, dialogOpen: false })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); shortcutRef.current.save(); return }
      if (e.key !== "g" && e.key !== "G") return
      const el = e.target as HTMLElement
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable || shortcutRef.current.dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault() // otherwise the "g" lands in the scorer box that opens
      shortcutRef.current.goal()
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  // ── Club branding ───────────────────────────────────────────────────────────
  const handleSaveClubProfile = (name: string) => {
    // Session-only (blob:) images can't be kept; badges added now are stored in the profile.
    const keep = (u: string) => !!u && !u.startsWith("blob:")
    addClubProfile({
      name,
      teamName: intro.teamName,
      homeBadgeUrl: keep(intro.homeBadgeUrl) ? intro.homeBadgeUrl : "",
      ageGroup: intro.ageGroup,
      introDurationSeconds: intro.durationSeconds,
      scoreboardHomeTeamName: scoreboard.homeTeamName,
      outroEnabled: outro.enabled,
      sponsorLogoUrls: outro.sponsorLogoUrls.filter(keep),
      outroDurationSeconds: outro.durationSeconds,
    })
    toast(`Branding "${name}" saved`)
  }

  const handleApplyClubProfile = (profile: ClubProfile) => {
    setIntro((prev) => ({ ...prev, teamName: profile.teamName, homeBadgeUrl: profile.homeBadgeUrl, ageGroup: profile.ageGroup, durationSeconds: profile.introDurationSeconds }))
    setScoreboard((prev) => ({ ...prev, homeTeamName: profile.scoreboardHomeTeamName || profile.teamName }))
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
  async function addVideoFiles(input: File[]) {
    const files = sortVideoFiles(input.filter(isVideoFile))
    if (files.length === 0) { toast("Those aren't video files"); return }
    setImporting({ done: 0, total: files.length })
    let done = 0
    const newClips = await mapLimit(files, importConcurrency(), async (file): Promise<Clip> => {
      const { thumbnail, duration } = await readVideoFile(file)
      const id = crypto.randomUUID()
      // Keep the file in this browser so the project survives a reload
      // (one at a time after the import, so it doesn't compete with playback).
      saveQueue.current = saveQueue.current.then(() => idbSave(id, file)).catch((err) => console.error("[clips] couldn't store on device", err))
      setImporting({ done: ++done, total: files.length })
      const d = Math.max(0, duration)
      return { id, name: file.name, url: URL.createObjectURL(file), thumbnail, duration: d, trimStart: 0, trimEnd: d, showScoreboard: true, minuteMarker: "", showScorerAfterGoal: true, role: "normal", muteAudio: false }
    })
    setClips((prev) => [...prev, ...newClips])
    setSelectedClipId((id) => id ?? newClips[0]?.id ?? null)
    setImporting(null)
    if (window.innerWidth < 768) setSidebarOpen(false) // show the preview and timeline on phones
    toast(newClips.length === 1 ? "Clip added" : `${newClips.length} clips added in name order`)
  }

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
    setIsPlayingReel(false); setShowIntroCard(false); setShowOutroCard(false)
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
  shortcutRef.current = { save: handleSaveProject, goal: handleGoalClick, dialogOpen: !!pendingGoal }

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
      const url = await imageFileToDataUrl(file)
      if (target.kind === "badge") {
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
    if (introRoleClips.length > 0 && nextIdx === introRoleClips.length && introEnabled && effectiveIntroDuration > 0) {
      const first = reelPlaybackOrder[nextIdx]
      if (first) loadInto(inactiveVideo(), first, { muted: true })
      setShowIntroCard(true); setSelectedClipId(null); return
    }
    // Outro card between normal clips and outro-role clips
    if (outroRoleClips.length > 0 && nextIdx === introRoleClips.length + normalClips.length && outro.enabled && outro.durationSeconds > 0) {
      loadInto(inactiveVideo(), outroRoleClips[0], { muted: true })
      outroStartTimeRef.current = performance.now(); setShowOutroCard(true); setSelectedClipId(null); return
    }
    const next = reelPlaybackOrder[nextIdx]
    if (!next) {
      if (outro.enabled && outro.durationSeconds > 0) { outroStartTimeRef.current = performance.now(); setShowOutroCard(true); setSelectedClipId(null) }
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
    if (!isPlayingReel) return
    const idx = reelPlaybackOrder.findIndex((c) => c.id === selectedClip.id)
    if (idx !== -1) setCurrentReelTime((reelClipStartTimes[idx] ?? 0) + Math.max(0, vt - selectedClip.trimStart) / (selectedClip.playbackRate || 1))
    if (vt >= selectedClip.trimEnd) { v.pause(); doTransition(idx + 1) }
  }

  const handleVideoEnded = () => {
    if (!isPlayingReel || !selectedClip) return
    doTransition(reelPlaybackOrder.findIndex((c) => c.id === selectedClip.id) + 1)
  }

  const handlePlayReel = () => {
    if (reelPlaybackOrder.length === 0 && !introEnabled && !outro.enabled) return
    activePrimaryRef.current = true; videoRef.current = primaryRef.current; setActivePrimary(true)
    const firstClip = reelPlaybackOrder[0]
    if (firstClip) loadInto(primaryRef.current, firstClip)
    const showIntroNow = introRoleClips.length === 0 && introEnabled
    const secondClip = reelPlaybackOrder[1]
    if (secondClip) loadInto(bufferRef.current, secondClip, { muted: true })
    setShowIntroCard(showIntroNow); setShowOutroCard(false); setIsPlayingReel(true)
    setIntroSelected(false); setOutroSelected(false)
    setSelectedClipId(showIntroNow ? null : (firstClip?.id ?? null)); setCurrentReelTime(0)
    reelStartTimeRef.current = performance.now(); musicStartedThisReelRef.current = false
  }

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
      if (l.showOutroCard) setCurrentReelTime(l.totalDuration - l.outroSeconds + (performance.now() - outroStartTimeRef.current) / 1000)
      const audio = audioRef.current
      if (audio && l.music.track && !musicStartedThisReelRef.current && elapsed >= l.music.startInReel) {
        musicStartedThisReelRef.current = true
        audio.currentTime = Math.max(0, l.music.startInTrack)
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
      setShowIntroCard(false)
      if (afterIntro && isNormalRole(afterIntro)) setSelectedClipId(afterIntro.id)
      else if (outro.enabled && outro.durationSeconds > 0) { outroStartTimeRef.current = performance.now(); setShowOutroCard(true) }
      else if (afterIntro) setSelectedClipId(afterIntro.id)
      else setIsPlayingReel(false)
    }, effectiveIntroDuration * 1000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingReel, showIntroCard])

  useEffect(() => {
    if (!isPlayingReel || !showOutroCard) return
    const t = window.setTimeout(() => {
      setShowOutroCard(false)
      if (outroRoleClips[0]) setSelectedClipId(outroRoleClips[0].id)
      else setIsPlayingReel(false)
    }, effectiveOutroDuration * 1000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingReel, showOutroCard])

  // After a card, play whichever clip is now selected in the active video.
  useEffect(() => {
    if (!isPlayingReel || showIntroCard || showOutroCard || !selectedClip) return
    const v = videoRef.current
    if (v && v.paused) {
      if (v.src !== selectedClip.url || Math.abs(v.currentTime - selectedClip.trimStart) > 0.3) loadInto(v, selectedClip)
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

  return (
    <div className="flex min-h-screen flex-col bg-neutral-950 text-white"
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setDragActive(true) } }}
      onDragLeave={(e) => { if (e.relatedTarget === null) setDragActive(false) }}
      onDrop={handleDrop}>
      {music.track && <audio ref={audioRef} key={music.track.url} src={music.track.url} loop className="hidden" />}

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

      {/* Header */}
      <header className="relative z-20 shrink-0 border-b border-neutral-800 px-6 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="shrink-0 rounded-lg bg-black p-1">
              <img src="/logo.png" alt="QuickCut Match" className="h-10 w-auto md:h-16" />
            </div>
            <input type="text" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} aria-label="Project title"
              className="hidden min-w-0 max-w-[240px] border-0 border-b border-transparent bg-transparent px-0 text-sm text-neutral-400 focus:border-neutral-600 focus:outline-none md:block"
              placeholder="Project title" />
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {toastText ? <span className="text-xs text-neutral-300" role="status">{toastText}</span>
              : !isMobile && autoSaveStatus === "saved" ? <span className="text-xs text-neutral-600">● saved on this device</span>
              : !isMobile && autoSaveStatus === "pending" ? <span className="text-xs text-neutral-700">saving…</span> : null}
            <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-2 hover:bg-neutral-800 md:hidden" title="Open settings" aria-label="Open settings">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            {!isMobile && <button type="button" onClick={handleSaveProject} className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm hover:bg-neutral-800">Save</button>}
            {!isMobile && <button type="button" onClick={handleLoadProject} className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm hover:bg-neutral-800">Load</button>}
            {!isMobile && (
              <button type="button" onClick={handleExportProject}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm text-neutral-300 hover:bg-neutral-800">Export JSON</button>
            )}
            <AccountMenu onUpgrade={() => setShowUpgradeModal(true)} />
            <button type="button" onClick={() => devicePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="rounded-lg bg-emerald-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-emerald-400">Make video</button>
          </div>
        </div>
      </header>

      {draftBanner === "visible" && (
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-yellow-600/30 bg-yellow-500/10 px-6 py-2.5">
          <span className="text-sm text-yellow-300">Carry on where you left off? Your last reel is saved on this device.</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => void handleRestoreDraft()} className="rounded-lg bg-yellow-500 px-3 py-1 text-xs font-semibold text-black hover:bg-yellow-400">Restore</button>
            <button type="button" onClick={() => setDraftBanner("dismissed")} className="rounded-lg border border-neutral-700 px-3 py-1 text-xs text-neutral-400 hover:bg-neutral-800">Start fresh</button>
          </div>
        </div>
      )}

      {isMobile && sidebarOpen && <div className="fixed inset-0 z-30 bg-black/60" onClick={() => setSidebarOpen(false)} />}

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className={["z-40 border-r border-neutral-800 bg-neutral-950",
            isMobile ? `fixed inset-y-0 left-0 w-72 transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}` : "relative shrink-0 transition-[width] duration-200"].join(" ")}
          style={isMobile ? undefined : { width: sidebarOpen ? 288 : 40 }}>
          <button type="button" onClick={() => setSidebarOpen((v) => !v)} title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"} aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="absolute -right-3 top-4 z-20 hidden h-6 w-6 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 text-neutral-400 shadow hover:text-white md:flex">
            <svg className="h-3 w-3" viewBox="0 0 16 16" aria-hidden><path d={sidebarOpen ? "M10.5 3.5 5.5 8l5 4.5" : "M5.5 3.5 10.5 8l-5 4.5"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" /></svg>
          </button>

          {!sidebarOpen && (
            <div className="flex h-full flex-col items-center gap-3 pb-4 pt-12">
              <button type="button" onClick={() => { setSidebarOpen(true); fileInputRef.current?.click() }} title="Add clips" aria-label="Add clips"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-500 text-black hover:bg-yellow-400">+</button>
            </div>
          )}

          <div className={`h-full overflow-y-auto p-4 ${sidebarOpen ? "" : "hidden"}`}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-400">Clips</h2>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setSidebarOpen(false)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-400 hover:text-white md:hidden" title="Close" aria-label="Close">×</button>
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={!!importing}
                  className="rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-yellow-400 disabled:opacity-60">
                  {importing ? `Adding ${importing.done}/${importing.total}…` : "+ Add clips"}
                </button>
              </div>
            </div>
            <input ref={fileInputRef} type="file" accept="video/*" multiple className="hidden" onChange={handleFilesSelected} />
            <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handleImageSelected(e)} />
            <input ref={musicInputRef} type="file" accept="audio/*" className="hidden" onChange={handleMusicUpload} />

            <div className="mb-6"><ClipList clips={clips} selectedId={settingsClip?.id ?? null} onSelect={(id) => stopAndSelect({ clipId: id })} /></div>

            <ClubProfilePanel profiles={clubProfiles} currentTeamName={intro.teamName} onSave={handleSaveClubProfile} onApply={handleApplyClubProfile} onDelete={deleteClubProfile} />
            <MatchPanel intro={intro} setIntro={setIntro} introEnabled={introEnabled} setIntroEnabled={setIntroEnabled}
              scoreboard={scoreboard} setScoreboard={setScoreboard} onPickBadge={(side) => pickImage({ kind: "badge", side })} />
            <OutroPanel outro={outro} setOutro={setOutro} computedScore={computedScore}
              preview={reelData.outro ? <CardPreview kind="outro" data={reelData} presetId="landscape" playing={false} /> : null}
              onPickSponsor={(index) => pickImage({ kind: "sponsor", index })} onRemoveSponsor={handleRemoveSponsorLogo} />

            {isMobile && (
              <div className="flex gap-2 border-t border-neutral-800 px-4 py-3">
                <button type="button" onClick={handleSaveProject} className="flex-1 rounded-lg border border-neutral-700 bg-neutral-900 py-2 text-sm hover:bg-neutral-800">Save</button>
                <button type="button" onClick={handleLoadProject} className="flex-1 rounded-lg border border-neutral-700 bg-neutral-900 py-2 text-sm hover:bg-neutral-800">Load</button>
                <button type="button" onClick={() => { setSidebarOpen(false); handlePlayReel() }} disabled={clips.length === 0} className="flex-1 rounded-lg border border-neutral-700 bg-neutral-900 py-2 text-sm hover:bg-neutral-800 disabled:opacity-40">▶ Play</button>
              </div>
            )}
          </div>
        </aside>

        {/* Main */}
        <section className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="p-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <AspectRatioPicker value={aspectRatio} onChange={setAspectRatio} />
              <div className="flex items-center gap-2">
                <span className="text-xs tabular-nums text-neutral-500">{formatTime(currentReelTime)} / {formatTime(totalReelDuration)}</span>
                <button type="button" disabled={clips.length === 0}
                  onClick={() => (isPlayingReel ? stopAndSelect({ clipId: settingsClip?.id ?? null }) : handlePlayReel())}
                  className="rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-40">
                  {isPlayingReel ? "■ Stop" : "▶ Play reel"}
                </button>
              </div>
            </div>

            {/* Preview: fills the frame like the final video */}
            <div className="mx-auto w-full max-w-2xl">
              <div className={`relative mx-auto w-full overflow-hidden rounded-xl border border-neutral-700 bg-black ${ASPECT_RATIO_CLASS[aspectRatio]} ${aspectRatio === "vertical" ? "max-w-xs" : aspectRatio === "square" ? "max-w-md" : ""}`}>
                {([["primary", primaryRef, true], ["buffer", bufferRef, false]] as const).map(([key, ref, isPrimary]) => {
                  const active = activePrimary === isPrimary
                  return (
                    <video key={key}
                      ref={(el) => { ref.current = el; if (activePrimaryRef.current === isPrimary) videoRef.current = el }}
                      preload="auto" playsInline
                      controls={active && !!selectedClip?.url && !isPlayingReel}
                      muted={!active || !selectedClip || clipMuted(selectedClip)}
                      className="absolute inset-0 h-full w-full object-cover"
                      style={{ opacity: active && videoVisible ? 1 : 0, pointerEvents: active ? "auto" : "none", transition: "opacity 0.08s linear" }}
                      onTimeUpdate={() => { if (activePrimaryRef.current === isPrimary) handleVideoTimeUpdate() }}
                      onError={(e) => {
                        if (activePrimaryRef.current !== isPrimary || !e.currentTarget.getAttribute("src")) return
                        const code = e.currentTarget.error?.code
                        setPlayError(code === 4 ? "This browser can't play this clip's video format." : code === 3 ? "This clip couldn't be decoded. The phone may be out of video memory: close other tabs and try again." : "This clip couldn't be loaded. Try adding the file again.")
                      }}
                      onEnded={() => { if (activePrimaryRef.current === isPrimary) handleVideoEnded() }} />
                  )
                })}

                {isPlayingReel && showIntroCard && introEnabled && <CardPreview kind="intro" data={reelData} presetId={aspectRatio} />}
                {isPlayingReel && showOutroCard && outro.enabled && reelData.outro && <CardPreview kind="outro" data={reelData} presetId={aspectRatio} />}
                {!isPlayingReel && introSelected && introEnabled && <CardPreview kind="intro" data={reelData} presetId={aspectRatio} playing={false} frame={reelData.intro.durationSeconds * 30 - 20} />}
                {!isPlayingReel && outroSelected && outro.enabled && reelData.outro && <CardPreview kind="outro" data={reelData} presetId={aspectRatio} playing={false} />}

                {!selectedClip?.url && !isPlayingReel && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-neutral-500">
                    {selectedClip ? (
                      <><p className="text-sm">This clip's video isn't on this device.</p><p className="text-xs text-neutral-600">Add the file again to play it.</p></>
                    ) : (
                      <><p className="text-sm">Add clips to get started</p><p className="text-xs text-neutral-600">Pick several at once, or drop them here. They stay on this device.</p></>
                    )}
                  </div>
                )}

                {playError && !isPlayingReel && (
                  <div className="absolute inset-x-3 bottom-3 z-20 rounded-lg bg-red-950/90 px-3 py-2 text-xs text-red-100" role="alert">{playError}</div>
                )}
                {selectedClip?.replayOf && videoVisible && (
                  <div className="pointer-events-none absolute right-3 top-3 z-10 rounded bg-yellow-500/90 px-2 py-1 text-[10px] font-extrabold tracking-widest text-black">REPLAY</div>
                )}
                {selectedClip?.url && isNormalClip && !selectedClip.replayOf && !overlayHidden && (
                  <button type="button" onClick={handleGoalClick} title="Mark a goal here (G)"
                    className="absolute right-3 top-3 z-10 rounded-lg bg-yellow-500 px-3 py-1.5 text-xs font-bold text-black shadow-lg hover:bg-yellow-400">⚽ GOAL</button>
                )}
                {selectedClip?.url && isNormalClip && selectedClip.showScoreboard && !overlayHidden && reelData.scoreboard && !introSelected && !outroSelected && (() => {
                  const now = scoreAt({ scoreboard, goals, order: reelPlaybackOrder.map((c) => c.id), clipId: selectedClip.id, timeInClip: videoCurrentTime })
                  const scorer = selectedClip.showScorerAfterGoal ? now.scorer : null
                  return <ScoreboardPreview presetId={aspectRatio} {...reelData.scoreboard} visible homeScore={now.home} awayScore={now.away}
                    clockOrPeriod={selectedClip.minuteMarker || undefined} scorerName={scorer?.scorerName} scorerSide={scorer?.side} />
                })()}
                {outro.sponsorLogoUrls[0] && selectedClip?.url && isNormalClip && !overlayHidden && (
                  <div className="pointer-events-none absolute bottom-2.5 right-2.5 flex items-center justify-center rounded-md bg-black/45 px-1.5 py-1">
                    <img src={outro.sponsorLogoUrls[0]} alt="Sponsor" className="h-10 max-w-[110px] object-contain" />
                  </div>
                )}
              </div>
            </div>

            {/* Timeline */}
            <div className="mx-auto mt-3 w-full max-w-2xl">
              <div className="mb-1.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-neutral-200">Timeline</h2>
                <p className="text-xs text-neutral-500">{clips.length === 0 ? "Add clips to build your reel" : "Drag to reorder · handles to trim · click to add ⚽ · G key"}</p>
              </div>
              <TimelineTrack clips={clips} goals={goals} selectedClipId={settingsClip?.id ?? null}
                introSelected={introSelected} outroSelected={outroSelected}
                currentReelTime={currentReelTime}
                introDurationSeconds={effectiveIntroDuration} outroDurationSeconds={effectiveOutroDuration}
                clipStarts={clipStarts} replaySecondsByClip={replaySecondsByClip} totalDuration={totalReelDuration}
                onSelectClip={(id) => stopAndSelect({ clipId: id })} onSelectIntro={() => stopAndSelect({ intro: true })} onSelectOutro={() => stopAndSelect({ outro: true })}
                onTrimIntro={(d) => setIntro((p) => ({ ...p, durationSeconds: Math.max(1, Math.min(10, d)) }))}
                onTrimOutro={(d) => setOutro((p) => ({ ...p, durationSeconds: Math.max(2, Math.min(20, d)) }))}
                onReorder={(from, to) => setClips((prev) => arrayMove(prev, from, to))}
                onTrimClip={updateClipTrim} onAddGoalAtReelTime={handleAddGoalAtReelTime} />
            </div>

            <GoalClipsPanel settings={settings} setSettings={setSettings} goals={goals} clips={clips} scoreboard={scoreboard}
              onTrimAll={trimAllGoalClips} onUpdateGoal={updateGoal} onDeleteGoal={(id) => setGoals((prev) => prev.filter((g) => g.id !== id))}
              onSelectClip={(id) => stopAndSelect({ clipId: id })} />

            {introSelected && introEnabled && (
              <div className="mx-auto mt-4 w-full max-w-2xl rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-xs text-neutral-400">
                <span className="font-semibold text-neutral-200">Intro card</span> · {intro.durationSeconds.toFixed(1)}s. Edit the match details in the side panel, or drag the intro's edge on the timeline.
              </div>
            )}

            {settingsClip && !introSelected && !outroSelected && (
              <ClipSettingsPanel clip={settingsClip} goals={goals} scoreboard={scoreboard}
                onUpdate={(patch) => updateClip(settingsClip.id, patch)} onDelete={() => handleDeleteClip(settingsClip.id)}
                onUpdateGoal={updateGoal} onDeleteGoal={(id) => setGoals((prev) => prev.filter((g) => g.id !== id))} />
            )}

            <div className="mx-auto mt-4 w-full max-w-2xl">
              <ValidationPanel errors={deviceValidationErrors} />
            </div>

            <div ref={devicePanelRef} className="mx-auto mt-4 w-full max-w-2xl">
              <DeviceRenderPanel getProject={() => buildDeviceProject(editorState)} presetId={aspectRatio}
                disabled={deviceValidationErrors.length > 0} disabledReason={deviceValidationErrors.join(" · ")}
                fileName={fileName} caption={shareCaption(editorState)}
                onBeforeRender={() => {
                  // Free the preview's video decoders for the video maker.
                  stopAndSelect({ clipId: settingsClip?.id ?? null })
                  for (const v of [primaryRef.current, bufferRef.current]) if (v) { v.pause(); v.removeAttribute("src"); v.load() }
                }}
                onAfterRender={() => { if (selectedClip) loadInto(primaryRef.current, selectedClip) }} />
            </div>

            {/* Server render: fallback for devices that can't make the video */}
            <div className="mx-auto mt-4 w-full max-w-2xl space-y-2">
              {renderState.status === "idle" && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-800 px-4 py-3">
                  <p className="text-xs text-neutral-500">Device too slow or unsupported? The server can make it instead. This uploads your clips and uses a render from your allowance.</p>
                  <button type="button" onClick={() => void handleRenderOnServer()} disabled={serverBusy || deviceValidationErrors.length > 0}
                    className="rounded-lg border border-neutral-600 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40">Render on server</button>
                </div>
              )}
              {uploadNote && <p className="text-xs text-neutral-400" role="status">{uploadNote}</p>}
              {renderState.status !== "idle" && (
                <RenderPanel renderState={renderState} fileName={fileName}
                  defaultCaption={[shareCaption(editorState), intro.matchDate ? `📅 ${intro.matchDate}` : "", intro.ageGroup ? `⚽ ${intro.ageGroup}` : ""].filter(Boolean).join(" · ") + "\n#MatchHighlights #Football"}
                  onReset={() => setRenderState(IDLE_RENDER)} />
              )}
            </div>
          </div>

          <MusicPanel music={music} setMusic={setMusic} onPickFile={() => musicInputRef.current?.click()} onRemove={handleRemoveMusic}
            onLibraryTrack={(track) => { revokeIfBlobUrl(music.track?.url); setMusic({ track }) }} />
        </section>
      </main>

      {showUpgradeModal && <UpgradeModal onClose={() => setShowUpgradeModal(false)} />}
    </div>
  )
}
