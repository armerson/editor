import { describe, expect, it } from 'vitest';
import { sheetName } from '../lib/lineupNames';

describe('line-up card names', () => {
  it('shows first initial and surname', () => {
    expect(sheetName('Alex Gibbons')).toBe('A. Gibbons');
    expect(sheetName('ben mcelderry')).toBe('B. mcelderry');
    expect(sheetName("Conor O'Flaherty")).toBe("C. O'Flaherty");
  });

  it('leaves names already in that style alone, tidying the dot and spaces', () => {
    expect(sheetName('J. Gillis')).toBe('J. Gillis');
    expect(sheetName('J Gillis')).toBe('J. Gillis');
    expect(sheetName('  C.   Ruddy ')).toBe('C. Ruddy');
  });

  it('keeps the captain and other notes', () => {
    expect(sheetName('Aaron McAuley (C)')).toBe('A. McAuley (C)');
    expect(sheetName('D. Morgan (C)')).toBe('D. Morgan (C)');
    expect(sheetName('Sam Lee (GK)')).toBe('S. Lee (GK)');
  });

  it('handles surnames with particles, middle names and single names', () => {
    expect(sheetName('Kevin de Bruyne')).toBe('K. de Bruyne');
    expect(sheetName('Ruud van der Berg')).toBe('R. van der Berg');
    expect(sheetName('Mary Jane Smith')).toBe('M. Smith');
    expect(sheetName('Ronaldo')).toBe('Ronaldo');
    expect(sheetName('')).toBe('');
  });
});

describe('card team names', () => {
  it('drops a trailing FC, and only that', async () => {
    const { cardTeamName } = await import('../lib/lineupNames');
    expect(cardTeamName('Ambassadors FC')).toBe('Ambassadors');
    expect(cardTeamName('Glenavy F.C.')).toBe('Glenavy');
    expect(cardTeamName('Bessbrook United')).toBe('Bessbrook United');
    expect(cardTeamName('FC')).toBe('FC');
    expect(cardTeamName('FC United of Manchester')).toBe('FC United of Manchester');
    expect(cardTeamName(undefined)).toBe('');
  });
});

describe('outro scorers', () => {
  it('groups each side by scorer, counts braces, skips unnamed goals', async () => {
    const { scorersBySide } = await import('../lib/lineupNames');
    expect(scorersBySide([
      { side: 'home', scorerName: 'J. Calvert' }, { side: 'away', scorerName: 'C. Ruddy' },
      { side: 'home', scorerName: 'j. calvert ' }, { side: 'home', scorerName: 'Unknown' }, { side: 'home' },
    ])).toEqual({ home: ['J. Calvert ×2'], away: ['C. Ruddy'] });
    expect(scorersBySide(undefined)).toEqual({ home: [], away: [] });
  });
});
