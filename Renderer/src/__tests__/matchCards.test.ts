import { describe, expect, it } from 'vitest';
import { parseLineups, parseStats, projectJsonToHighlightReelData } from '../data/projectAdapter';
import { cardFrames } from '../components/CardSlots';
import { formatStat, splitSquad } from '../components/MatchCards';
import { getHighlightReelDurationInFrames } from '../compositions/HighlightReel';

describe('line-ups and stats from the project file', () => {
  it('keeps named players, trims long text, and skips an empty or switched-off card', () => {
    const l = parseLineups({ home: [{ number: 7, name: '  Sam  ' }, { name: '' }, { name: 'x'.repeat(80) }], away: [], durationSeconds: 99 });
    expect(l?.home).toEqual([{ number: '7', name: 'Sam' }, { name: 'x'.repeat(40) }]);
    expect(l?.durationSeconds).toBe(30);
    expect(parseLineups({ home: [], away: [] })).toBeUndefined();
    expect(parseLineups({ enabled: false, home: [{ name: 'Sam' }] })).toBeUndefined();
    expect(parseLineups('junk')).toBeUndefined();
  });

  it('keeps only complete stat rows', () => {
    const s = parseStats({ rows: [
      { label: 'Possession', home: '54', away: 46, unit: '%' },
      { label: 'Shots', home: '', away: 3 },
      { label: '', home: 1, away: 1 },
      { label: 'Fouls', home: -1, away: 2 },
      { label: 'Corners', home: 0, away: 0 },
    ] });
    expect(s?.rows).toEqual([{ label: 'Possession', home: 54, away: 46, unit: '%' }, { label: 'Corners', home: 0, away: 0 }]);
    expect(s?.durationSeconds).toBe(7);
    expect(parseStats({ rows: [{ label: 'Shots', home: '', away: '' }] })).toBeUndefined();
  });
});

describe('card slots', () => {
  const project = (extra: Record<string, unknown>) => ({
    clips: [{ id: 'a', src: 'https://x/a.mp4', trimStart: 0, trimEnd: 10 }],
    intro: { teamName: 'Home', opponent: 'Away', durationSeconds: 3 },
    outro: { durationSeconds: 5 },
    ...extra,
  });

  it('adds line-ups after the intro and stats before the outro', () => {
    const data = projectJsonToHighlightReelData(project({
      lineups: { home: [{ name: 'Sam' }], away: [], durationSeconds: 6 },
      stats: { rows: [{ label: 'Shots', home: 5, away: 3 }], durationSeconds: 7 },
    }));
    expect(cardFrames(data, 30)).toMatchObject({ introCard: 90, lineups: 180, intro: 270, stats: 210, outroCard: 150, outro: 360 });
    expect(getHighlightReelDurationInFrames(data)).toBe(270 + 300 + 360);
  });

  it('leaves older projects exactly as long as before', () => {
    const data = projectJsonToHighlightReelData(project({}));
    expect(cardFrames(data, 30)).toMatchObject({ intro: 90, outro: 150 });
    expect(getHighlightReelDurationInFrames(data)).toBe(90 + 300 + 150);
  });

  it('shows line-ups and stats even with the intro and outro cards off', () => {
    const data = projectJsonToHighlightReelData(project({
      intro: { durationSeconds: 0 }, outro: { durationSeconds: 0 },
      lineups: { home: [{ name: 'Sam' }], away: [], durationSeconds: 4 },
      stats: { rows: [{ label: 'Shots', home: 5, away: 3 }], durationSeconds: 4 },
    }));
    expect(cardFrames(data, 30)).toMatchObject({ introCard: 0, intro: 120, outroCard: 0, outro: 120 });
  });
});

describe('card helpers', () => {
  it('formats numbers with their unit', () => {
    expect(formatStat(54, '%')).toBe('54%');
    expect(formatStat(4.56, 'km')).toBe('4.6 km');
    expect(formatStat(12)).toBe('12');
  });

  it('lists players after the 11th as subs', () => {
    const squad = Array.from({ length: 14 }, (_, i) => ({ name: `P${i + 1}` }));
    const { starters, subs } = splitSquad(squad);
    expect(starters).toHaveLength(11);
    expect(subs.map((p) => p.name)).toEqual(['P12', 'P13', 'P14']);
  });
});

describe('stat bars', () => {
  it('make the leader full length and the other in proportion', async () => {
    const { statBarLengths } = await import('../components/MatchCards');
    const b = statBarLengths(8, 11);
    expect(b.away).toBe(1);
    expect(b.home).toBeCloseTo(0.727, 3);
    expect(statBarLengths(5, 5)).toEqual({ home: 1, away: 1 });
    expect(statBarLengths(0, 0)).toEqual({ home: 0, away: 0 });
    expect(statBarLengths(3, 0)).toEqual({ home: 1, away: 0 });
  });
});
