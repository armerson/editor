import { describe, expect, it } from 'vitest';
import { projectJsonToHighlightReelData, scoreboardStyle, validColor } from '../data/projectAdapter';
import { textOn } from '../components/ScoreboardStyles';

const project = (scoreboard: Record<string, unknown>) => ({
  clips: [{ id: 'a', src: 'https://x/a.mp4', trimStart: 0, trimEnd: 5 }],
  intro: { teamName: 'Home', homeBadgeUrl: 'data:image/png;base64,AA', awayBadgeUrl: '' },
  scoreboard: { homeTeamName: 'Home', awayTeamName: 'Away', homeScore: 0, awayScore: 0, ...scoreboard },
});

describe('scoreboard styles', () => {
  it('passes the look, club colour and badges to the scoreboard', () => {
    const sb = projectJsonToHighlightReelData(project({ style: 'broadcast', accentColor: '#1d4ed8' })).scoreboard;
    expect(sb).toMatchObject({ style: 'broadcast', accentColor: '#1d4ed8', homeBadgeUrl: 'data:image/png;base64,AA' });
    expect(sb?.awayBadgeUrl).toBeUndefined();
  });

  it('falls back to classic for older projects and unknown looks', () => {
    expect(projectJsonToHighlightReelData(project({})).scoreboard?.style).toBeUndefined();
    expect(scoreboardStyle('neon')).toBeUndefined();
    expect(scoreboardStyle('minimal')).toBe('minimal');
  });

  it('only accepts hex colours', () => {
    expect(validColor('#abc')).toBe('#abc');
    expect(validColor(' #A1B2C3 ')).toBe('#A1B2C3');
    expect(validColor('red; background: url(x)')).toBeUndefined();
    expect(validColor(42)).toBeUndefined();
  });

  it('picks readable text on the club colour', () => {
    expect(textOn('#facc15')).toBe('#000');
    expect(textOn('#1d4ed8')).toBe('#fff');
    expect(textOn('#fff')).toBe('#000');
    expect(textOn('#000000')).toBe('#fff');
  });
});
