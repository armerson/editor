import { beforeEach, describe, expect, it } from "vitest"
import { createTag, newProject } from "../model"

// Minimal localStorage for the test environment.
const store = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 } as Storage

const { ANALYSIS_KEY, deleteAnalysis, listAnalyses, loadAnalysis, protectedAnalysisKeys, saveAnalysis } = await import("../storage")

describe("project persistence", () => {
  beforeEach(() => store.clear())
  it("saves several analyses, lists newest first and reopens the last one", () => {
    const a = { ...newProject("First"), updatedAt: 1 }
    const b = { ...newProject("Second"), updatedAt: 2 }
    saveAnalysis(a); saveAnalysis(b)
    expect(listAnalyses().map((e) => e.title)).toEqual(["Second", "First"])
    expect(loadAnalysis()?.title).toBe("Second")
    deleteAnalysis(b.id)
    expect(listAnalyses().map((e) => e.title)).toEqual(["First"])
  })
  it("moves the old single saved analysis into the list", () => {
    const old = newProject("Old")
    store.set(ANALYSIS_KEY, JSON.stringify(old))
    expect(loadAnalysis()?.title).toBe("Old")
    expect(store.has(ANALYSIS_KEY)).toBe(false)
  })
  it("protects every saved analysis's videos and voice-overs from clean-up", () => {
    const p = newProject()
    p.sources.push({ id: "v1", name: "m.mp4", size: 1, duration: 60 })
    p.tags.push({ ...createTag(p, p.sources[0], 10, "goals"), commentary: { id: "a1", seconds: 4 } })
    saveAnalysis(p)
    saveAnalysis({ ...newProject(), sources: [{ id: "v2", name: "n.mp4", size: 2, duration: 60 }] })
    expect(protectedAnalysisKeys().sort()).toEqual(["analysis:audio:a1", "analysis:v1", "analysis:v2"])
  })
})
