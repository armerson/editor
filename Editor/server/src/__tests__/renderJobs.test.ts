// Render jobs belong to whoever started them.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { beforeAll, describe, expect, it } from "vitest"

let store: typeof import("../renderJobStore")

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quickcut-jobs-"))
  process.env.SQLITE_DB_PATH = path.join(dir, "jobs.db")
  store = await import("../renderJobStore")
})

describe("render job ownership", () => {
  it("only the owner can see a job", () => {
    const job = store.createJob("coach@example.org")
    expect(store.canViewJob(job.jobId, "coach@example.org")).toBe(true)
    expect(store.canViewJob(job.jobId, "someone@example.org")).toBe(false)
    expect(store.canViewJob(job.jobId, null)).toBe(false)
    expect(store.canViewJob("no-such-job", "coach@example.org")).toBe(false)
  })

  it("beta-token jobs are shared by beta testers; jobs without an owner stay readable", () => {
    const beta = store.createJob("beta")
    expect(store.canViewJob(beta.jobId, "beta")).toBe(true)
    expect(store.canViewJob(beta.jobId, "coach@example.org")).toBe(false)
    const open = store.createJob(null)
    expect(store.canViewJob(open.jobId, "anyone@example.org")).toBe(true)
  })
})
