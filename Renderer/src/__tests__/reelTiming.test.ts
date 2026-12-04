// Regression tests for reel timing: the scoreboard and scorer captions depend
// on these frames matching what the editor preview shows.
import { describe, expect, it } from "vitest";
import { buildAbsoluteGoals, buildClipStartFrames, getClipDurationSeconds } from "../lib/reelTiming";

const fps = 30;

describe("clip durations", () => {
  it("prefers the measured duration, then the trim window, then 5 s", () => {
    expect(getClipDurationSeconds({ durationSeconds: 7.5, trimStart: 1, trimEnd: 3 })).toBe(7.5);
    expect(getClipDurationSeconds({ trimStart: 2, trimEnd: 8 })).toBe(6);
    expect(getClipDurationSeconds({ trimEnd: 4 })).toBe(4);
    expect(getClipDurationSeconds({})).toBe(5);
  });
});

describe("reel layout", () => {
  const intro = [{ id: "i", durationSeconds: 2 }];
  const normal = [{ id: "a", durationSeconds: 4 }, { id: "b", durationSeconds: 3 }];
  const outro = [{ id: "o", durationSeconds: 1 }];

  it("orders intro clips, intro card, normal clips, outro card, outro clips", () => {
    const r = buildClipStartFrames({ introRoleClips: intro, normalClips: normal, outroRoleClips: outro, introDurationFrames: 90, outroDurationFrames: 60, fps });
    expect(r.allOrderedClips.map((c) => c.id)).toEqual(["i", "a", "b", "o"]);
    // i: 0..60, intro card 60..150, a: 150..270, b: 270..360, outro card 360..420, o: 420
    expect(r.clipStartFrames).toEqual([0, 150, 270, 420]);
    expect(r.normalClipsStartFrame).toBe(150);
  });

  it("keeps each clip's own fields (the renderer needs src and audio flags)", () => {
    const withSrc = [{ id: "a", durationSeconds: 1, src: "a.mp4", muteAudio: true }];
    const r = buildClipStartFrames({ introRoleClips: [], normalClips: withSrc, outroRoleClips: [], introDurationFrames: 0, outroDurationFrames: 0, fps });
    expect(r.allOrderedClips[0].src).toBe("a.mp4");
    expect(r.allOrderedClips[0].muteAudio).toBe(true);
  });
});

describe("goal timing", () => {
  it("places goals at their reel frame, allowing for each clip's trim", () => {
    const clips = [{ id: "a", trimStart: 10, trimEnd: 20 }, { id: "b", trimStart: 0, trimEnd: 5 }];
    const goals = [
      { clipId: "b", timeInClip: 2, side: "away" as const },
      { clipId: "a", timeInClip: 12.5, side: "home" as const, scorerName: "Sam" },
      { clipId: "missing", timeInClip: 1, side: "home" as const },
    ];
    const out = buildAbsoluteGoals({ goals, clips, clipStartFrames: [90, 390], fps });
    expect(out.map((g) => [g.clipId, g.atFrame])).toEqual([["a", 90 + 75], ["b", 390 + 60]]);
  });
});
