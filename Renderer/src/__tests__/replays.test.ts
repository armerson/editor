import { describe, expect, it } from 'vitest';
import { withReplays } from '../lib/replays';
import { projectJsonToHighlightReelData } from '../data/projectAdapter';
import { getHighlightReelDurationInFrames } from '../compositions/HighlightReel';

const clips = [
  { id: 'a', trimStart: 10, trimEnd: 20 },
  { id: 'b', trimStart: 0, trimEnd: 5, role: 'outro' },
];

describe('withReplays', () => {
  it('adds a slow-motion replay after the clip, inside its trim', () => {
    const out = withReplays(clips, [{ id: 'g', clipId: 'a', timeInClip: 19, replay: true }]);
    expect(out.map((c) => c.id)).toEqual(['a', 'a~replay~g', 'b']);
    expect(out[1]).toMatchObject({ trimStart: 16, trimEnd: 20, playbackRate: 0.5, replayOf: 'a' });
  });

  it('ignores goals without replay, outside the trim, or on intro/outro clips', () => {
    expect(withReplays(clips, [{ clipId: 'a', timeInClip: 12 }])).toHaveLength(2);
    expect(withReplays(clips, [{ clipId: 'a', timeInClip: 30, replay: true }])).toHaveLength(2);
    expect(withReplays(clips, [{ clipId: 'b', timeInClip: 2, replay: true }])).toHaveLength(2);
  });

  it('plays at normal speed when slow motion is off', () => {
    const out = withReplays(clips, [{ clipId: 'a', timeInClip: 15, replay: true }], { slowMotion: false });
    expect(out[1].playbackRate).toBe(1);
  });

  it('lengthens the rendered reel by the slowed replay', () => {
    const project = {
      intro: { durationSeconds: 0 },
      clips: [{ id: 'a', src: 'a.mp4', trimStart: 10, trimEnd: 20 }],
      goals: [{ id: 'g', clipId: 'a', timeInClip: 15, side: 'home', replay: true }],
    };
    const data = projectJsonToHighlightReelData(project);
    expect(data.clips).toHaveLength(2);
    expect(data.clips[1].durationSeconds).toBe(9);
    // 10 s clip + 4.5 s window at half speed = 19 s.
    expect(getHighlightReelDurationInFrames({ ...data, presetId: 'landscape' } as never)).toBe(19 * 30);
  });

  it("a zoomed clip's replay holds the full zoom instead of restarting a slow zoom-in", () => {
    const zoom = { scale: 2.5, x: 0.2, y: 0.3, mode: 'push' as const };
    const out = withReplays([{ id: 'a', trimStart: 0, trimEnd: 10, zoom }], [{ id: 'g', clipId: 'a', timeInClip: 5, replay: true }]);
    expect(out[0].zoom).toEqual(zoom);
    expect(out[1].replayOf).toBe('a');
    expect(out[1].zoom).toEqual({ scale: 2.5, x: 0.2, y: 0.3 });
    const plain = withReplays([{ id: 'b', trimStart: 0, trimEnd: 10 }], [{ id: 'g', clipId: 'b', timeInClip: 5, replay: true }]);
    expect((plain[1] as { zoom?: unknown }).zoom).toBeUndefined();
  });

  it('a replay uses its own replay zoom when the clip has one', () => {
    const replayZoom = { scale: 2, x: 0.7, y: 0.4, mode: 'push' as const };
    const out = withReplays([{ id: 'a', trimStart: 0, trimEnd: 10, replayZoom }], [{ id: 'g', clipId: 'a', timeInClip: 5, replay: true }]);
    expect((out[0] as { zoom?: unknown }).zoom).toBeUndefined();
    expect((out[1] as { zoom?: unknown }).zoom).toEqual(replayZoom);
  });

  it('replay length: short shows less of the clip, long more', async () => {
    const { replaySeconds } = await import('../lib/replays');
    const clip = [{ id: 'a', trimStart: 0, trimEnd: 20 }];
    const goal = [{ id: 'g', clipId: 'a', timeInClip: 10, replay: true }];
    const short = withReplays(clip, goal, { length: 'short' })[1]!;
    const long = withReplays(clip, goal, { length: 'long' })[1]!;
    const normal = withReplays(clip, goal, {})[1]!;
    expect([short.trimStart, short.trimEnd]).toEqual([8.5, 11]);
    expect([normal.trimStart, normal.trimEnd]).toEqual([7, 11.5]);
    expect([long.trimStart, long.trimEnd]).toEqual([5, 12]);
    expect(replaySeconds({ length: 'short' })).toBe(5);
    expect(replaySeconds({})).toBe(9);
    expect(replaySeconds({ length: 'short', slowMotion: false })).toBe(2.5);
  });
});
