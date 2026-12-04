import { describe, expect, it } from "vitest"
import { clipPieces, newPlaylist, piecesSeconds, sourceTimeAt } from "../model"

const F = (time: number, seconds = 3) => ({ id: "f" + time, sourceId: "s", time, seconds })
const S = (start: number, end: number, rate = 0.5) => ({ id: "m" + start, sourceId: "s", start, end, rate })

describe("clip pieces (rendering timing)", () => {
  it("plays a plain clip straight through", () => {
    const p = clipPieces("s", 10, 20, [], [])
    expect(p).toEqual([{ kind: "play", from: 10, to: 20, rate: 1 }])
    expect(piecesSeconds(p)).toBe(10)
  })
  it("holds on a freeze and slows down inside slow motion", () => {
    const p = clipPieces("s", 10, 20, [F(12)], [S(15, 17)])
    expect(p).toEqual([
      { kind: "play", from: 10, to: 12, rate: 1 },
      { kind: "hold", at: 12, seconds: 3 },
      { kind: "play", from: 12, to: 15, rate: 1 },
      { kind: "play", from: 15, to: 17, rate: 0.5 },
      { kind: "play", from: 17, to: 20, rate: 1 },
    ])
    expect(piecesSeconds(p)).toBe(2 + 3 + 3 + 4 + 3)
  })
  it("ignores freezes and slow motion outside the clip or on other videos", () => {
    const p = clipPieces("s", 10, 20, [F(5), { ...F(12), sourceId: "x" }], [S(0, 4)])
    expect(p).toHaveLength(1)
  })
  it("clips slow motion that crosses the clip edge", () => {
    const p = clipPieces("s", 10, 20, [], [S(8, 12)])
    expect(p[0]).toEqual({ kind: "play", from: 10, to: 12, rate: 0.5 })
  })
  it("maps video time back to the source for drawings", () => {
    const p = clipPieces("s", 10, 20, [F(12)], [S(15, 17)])
    expect(sourceTimeAt(p, 1)).toBe(11)
    expect(sourceTimeAt(p, 3.5)).toBe(12) // during the freeze
    expect(sourceTimeAt(p, 9)).toBe(15.5) // 1 s into slow motion = 0.5 s of video
    expect(sourceTimeAt(p, 100)).toBe(20)
  })
  it("makes playlists from tags", () => {
    const l = newPlaylist("Pressing", ["a", "b"], (id) => `Moment ${id}`)
    expect(l.items.map((i) => i.title)).toEqual(["Moment a", "Moment b"])
    expect(l.transition).toBe("fade")
  })
})
