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
});
