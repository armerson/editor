import { describe, expect, it } from 'vitest';
import { cleanClipVolume, cleanMutedMoments, clipVolumeAt, isMutedAt, momentAround } from '../lib/clipAudio';

describe('clip audio', () => {
  it('keeps a reduced volume, drops full volume and junk', () => {
    expect(cleanClipVolume(0.4)).toBe(0.4);
    expect(cleanClipVolume(1)).toBeUndefined();
    expect(cleanClipVolume(3)).toBeUndefined();
    expect(cleanClipVolume(-1)).toBe(0);
    expect(cleanClipVolume('0.5')).toBeUndefined();
  });

  it('cleans muted moments: sorted, valid, not too long', () => {
    expect(cleanMutedMoments([{ start: 5, end: 6 }, { start: 1, end: 2 }, { start: 3, end: 2 }, { start: 'x', end: 1 }, null]))
      .toEqual([{ start: 1, end: 2 }, { start: 5, end: 6 }]);
    expect(cleanMutedMoments([{ start: 0, end: 60 }])).toEqual([{ start: 0, end: 10 }]);
    expect(cleanMutedMoments([])).toBeUndefined();
    expect(cleanMutedMoments('nope')).toBeUndefined();
  });

  it('silences only inside a muted moment, otherwise plays at the clip volume', () => {
    const moments = [{ start: 2, end: 3 }];
    expect(isMutedAt(moments, 1.99)).toBe(false);
    expect(isMutedAt(moments, 2)).toBe(true);
    expect(isMutedAt(moments, 3)).toBe(false);
    expect(clipVolumeAt(0.5, moments, 2.5)).toBe(0);
    expect(clipVolumeAt(0.5, moments, 4)).toBe(0.5);
    expect(clipVolumeAt(undefined, undefined, 4)).toBe(1);
  });

  it('a new moment is centred on the tap and stays inside the video', () => {
    expect(momentAround(5)).toEqual({ start: 4.5, end: 5.5 });
    expect(momentAround(0.2)).toEqual({ start: 0, end: 1 });
    expect(momentAround(9.9, 1, 10)).toEqual({ start: 9, end: 10 });
    expect(momentAround(5, 2)).toEqual({ start: 4, end: 6 });
  });
});
