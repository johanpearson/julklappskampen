import { describe, expect, it } from 'vitest';
import { pickWinner } from '../../src/game/scoring';

const never = () => { throw new Error('lottning ska inte behövas'); };

describe('pickWinner', () => {
  it('närmast vinner, oavsett håll', () => {
    expect(pickWinner(100, { a: 150, b: 90, c: 111 }, never)).toEqual({ id: 'b', lottery: false });
  });
  it('uteblivet svar kan inte vinna', () => {
    expect(pickWinner(10, { a: null, b: 99999 }, never)).toEqual({ id: 'b', lottery: false });
  });
  it('ingen vinner om ingen svarat', () => {
    expect(pickWinner(10, { a: null, b: null }, never)).toBeNull();
    expect(pickWinner(10, {}, never)).toBeNull();
  });
  it('lottar vid lika avstånd, och alla närmaste kan vinna', () => {
    const g = { a: 90, b: 110, c: 200 };
    expect(pickWinner(100, g, () => 0)).toEqual({ id: 'a', lottery: true });
    expect(pickWinner(100, g, () => 0.99)).toEqual({ id: 'b', lottery: true });
  });
  it('jämställer avstånd som bara skiljer på flyttalsfel', () => {
    expect(pickWinner(0.2, { a: 0.1, b: 0.3 }, () => 0.99)).toEqual({ id: 'b', lottery: true });
  });
});
