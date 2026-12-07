import { describe, expect, it } from "vitest"
import { outputSize } from "../renderLocal"

describe("device render sizes", () => {
  it("scales the 1080p presets to 720p, 1080p and 4K, keeping even sizes", () => {
    expect(outputSize("landscape", "720p")).toMatchObject({ width: 1280, height: 720 })
    expect(outputSize("landscape", "1080p")).toMatchObject({ width: 1920, height: 1080, scale: 1 })
    expect(outputSize("landscape", "4K")).toMatchObject({ width: 3840, height: 2160, scale: 2 })
    expect(outputSize("vertical", "4K")).toMatchObject({ width: 2160, height: 3840 })
    expect(outputSize("square", "4K")).toMatchObject({ width: 2160, height: 2160 })
  })
})
