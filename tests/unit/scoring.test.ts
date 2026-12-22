import { describe, expect, it } from 'vitest';
import { pickWinner } from '../../src/game/scoring';

const never = () => { throw new Error('lottning ska inte behövas'); };

describe('pickWinner', () => {
  it('närmast vinner, oavsett håll och tid', () => {
    expect(pickWinner(100, { a: 150, b: 90, c: 111 }, { a: 1, b: 900, c: 2 }, never)).toEqual({ id: 'b' });
  });
  it('uteblivet svar kan inte vinna', () => {
    expect(pickWinner(10, { a: null, b: 99999 }, {}, never)).toEqual({ id: 'b' });
  });
  it('ingen vinner om ingen svarat', () => {
    expect(pickWinner(10, { a: null, b: null }, {}, never)).toBeNull();
    expect(pickWinner(10, {}, {}, never)).toBeNull();
  });
  it('vid lika avstånd vinner den som låste in snabbast', () => {
    expect(pickWinner(100, { a: 90, b: 110, c: 200 }, { a: 5000, b: 4999, c: 1 }, never)).toEqual({ id: 'b', tie: 'speed' });
  });
  it('den som bara hann skriva förlorar mot den som låste', () => {
    expect(pickWinner(100, { a: 100, b: 100 }, { b: 29000 }, never)).toEqual({ id: 'b', tie: 'speed' });
  });
  it('lottar bara om även tiden är lika, och alla kan vinna', () => {
    const g = { a: 90, b: 110, c: 200 };
    expect(pickWinner(100, g, { a: 7, b: 7 }, () => 0)).toEqual({ id: 'a', tie: 'lot' });
    expect(pickWinner(100, g, {}, () => 0.99)).toEqual({ id: 'b', tie: 'lot' });
  });
  it('jämställer avstånd som bara skiljer på flyttalsfel', () => {
    expect(pickWinner(0.2, { a: 0.1, b: 0.3 }, { a: 2, b: 1 }, never)).toEqual({ id: 'b', tie: 'speed' });
  });
});
