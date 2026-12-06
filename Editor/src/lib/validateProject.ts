import type { ProjectData } from "../types"

/**
 * Validate a project before export.
 *
 * Returns an array of human-readable error messages.
 * An empty array means the project is safe to export.
 */
export function validateProjectForExport(project: ProjectData): string[] {
  const errors: string[] = []

  if (!project.clips || project.clips.length === 0) {
    errors.push("Add at least one clip before exporting.")
    // still continue to look for other issues in case we want to show more detail
  }

  project.clips.forEach((clip, index) => {
    const hasSrc = typeof clip.src === "string" && clip.src.trim().length > 0
    if (!hasSrc) {
      const label = clip.name || `Clip ${index + 1}`
      errors.push(
        `Clip ${index + 1} (${label}): its video isn't on this device. Tap the clip on the timeline, then "Choose ${label} again".`
      )
    }
  })

  const musicFileName = project.music?.musicFileName?.trim()
  const musicUrl = project.music?.musicUrl?.trim()
  if (musicFileName && !musicUrl) {
    errors.push("The music file isn't on this device. Choose the track again under Music.")
  }

  return errors
}

