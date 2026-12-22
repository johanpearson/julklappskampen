import { describe, expect, it } from 'vitest';
import { formatNumber, groupTyping, parseGuess } from '../../src/game/number';

describe('parseGuess', () => {
  it.each([
    ['42', 42], ['3,5', 3.5], ['3.5', 3.5], ['12 500', 12500], ['12\u00a0500', 12500],
    ['12\u202f500,25', 12500.25], ['1.234.567', 1234567], ['1.500', 1500], ['0,5', 0.5], ['0.500', 0.5],
    ['-4', -4], ['\u22124', -4], [' 7 ', 7], [',5', 0.5], ['5,', 5],
  ])('tolkar %s', (s, n) => expect(parseGuess(s)).toBe(n));
  it.each(['', ' ', 'abc', '1,2,3', ',', '-', '12x', '9'.repeat(20)])('avvisar "%s"', (s) => expect(parseGuess(s)).toBeNull());
});
describe('formatering', () => {
  it('använder svenskt format', () => {
    expect(formatNumber(1234567.5)).toBe('1\u00a0234\u00a0567,5');
    expect(formatNumber(1850)).toBe('1\u00a0850');
  });
  it('grupperar medan man skriver utan att tappa kommat', () => {
    expect(groupTyping('12500')).toBe('12\u00a0500');
    expect(groupTyping('12500,')).toBe('12\u00a0500,');
    expect(groupTyping('0,05')).toBe('0,05');
    expect(groupTyping('12a')).toBe('12');
  });
});
