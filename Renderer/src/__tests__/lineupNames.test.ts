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
