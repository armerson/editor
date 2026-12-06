// Editor preferences remembered on this device (not part of a project).
export type EditorSettings = {
  /** Seconds kept before the first goal in a clip when trimming around goals. */
  goalBefore: number
  /** Seconds kept after the last goal in a clip. */
  goalAfter: number
  /** Trim a clip around the goal as soon as a goal is marked. */
  autoTrim: boolean
  /** New goals get a replay. */
  replayByDefault: boolean
  /** Replays in slow motion (otherwise normal speed). Saved with the project too. */
  replaySlowMotion: boolean
  /** How much of the clip each goal replay shows. */
  replayLength: "short" | "normal" | "long"
  /** "Made with QuickCut" on the outro card. On unless the club turns it off. */
  credit: boolean
}

export const DEFAULT_SETTINGS: EditorSettings = { goalBefore: 6, goalAfter: 3, autoTrim: true, replayByDefault: true, replaySlowMotion: true, replayLength: "normal", credit: true }

const KEY = "quickcut-editor-settings"

export function loadSettings(): EditorSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<EditorSettings>
    return { ...DEFAULT_SETTINGS, ...raw }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: EditorSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ }
}
