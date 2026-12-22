import { describe, expect, it } from 'vitest';
import { finalOrder, scoreRound } from '../../src/game/scoring';

const pts = (answer: number, guesses: Record<string, number | null>) =>
  Object.fromEntries(scoreRound(answer, guesses).map((r) => [r.id, r.points]));

describe('scoreRound', () => {
  it('ger 1 poäng plus 1 per spelare som var längre ifrån', () => {
    expect(pts(100, { a: 100, b: 90, c: 150, d: 500 })).toEqual({ a: 4, b: 3, c: 2, d: 1 });
  });
  it('ger lika poäng för lika avstånd, även åt olika håll', () => {
    expect(pts(100, { a: 90, b: 110, c: 200 })).toEqual({ a: 2, b: 2, c: 1 });
  });
  it('ger 0 för uteblivet svar, som räknas som längst ifrån', () => {
    expect(pts(10, { a: 5, b: null, c: 1000 })).toEqual({ a: 3, b: 0, c: 2 });
  });
  it('ger alla 0 när ingen svarat', () => {
    expect(pts(10, { a: null, b: null })).toEqual({ a: 0, b: 0 });
  });
  it('jämställer avstånd som bara skiljer på flyttalsfel', () => {
    expect(pts(0.2, { a: 0.1, b: 0.3 })).toEqual({ a: 1, b: 1 });
  });
  it('normaliserar avvikelsen mot rundans sämsta gissning', () => {
    const r = scoreRound(100, { a: 100, b: 150, c: 300, d: null });
    expect(r.map((x) => x.norm)).toEqual([0, 0.25, 1, 1]);
  });
  it('klarar att alla gissar exakt rätt', () => {
    expect(scoreRound(7, { a: 7, b: 7, c: null }).map((x) => x.norm)).toEqual([0, 0, 1]);
  });
});

describe('finalOrder', () => {
  const never = () => { throw new Error('lottning ska inte behövas'); };
  it('sorterar på totalpoäng', () => {
    const order = finalOrder(['a', 'b', 'c'], [scoreRound(10, { a: 1, b: 10, c: 8 })], never);
    expect(order.map((o) => o.id)).toEqual(['b', 'c', 'a']);
  });
  it('avgör lika poäng med minsta normaliserade avvikelse', () => {
    const rounds = [
      scoreRound(1000, { a: 1000, b: 1900, c: 2000 }), // a 3p, b 2p (0,9), c 1p
      scoreRound(10, { a: 0, b: 9, c: 10 }),           // a 1p (1), b 2p (0,1), c 3p
    ];
    // alla har 4 poäng: a 0+1, b 0,9+0,1, c 1+0 -> exakt lika, lottning
    const o = finalOrder(['a', 'b', 'c'], rounds, () => 0.5);
    expect(new Set(o.map((x) => x.id)).size).toBe(3);
    expect(o.every((x) => x.points === 4)).toBe(true);
    const closer = [rounds[0], scoreRound(10, { a: 0, b: 9.5, c: 10 })];
    expect(finalOrder(['a', 'b', 'c'], closer, () => 0.5)[0].id).toBe('b');
  });
  it('lottar entydigt vid total likhet, och alla kan vinna', () => {
    const rounds = [scoreRound(10, { a: 9, b: 11 })];
    const seq = (v: number[]) => () => v.shift()!;
    expect(finalOrder(['a', 'b'], rounds, seq([0.1, 0.9])).map((o) => o.id)).toEqual(['a', 'b']);
    expect(finalOrder(['a', 'b'], rounds, seq([0.9, 0.1])).map((o) => o.id)).toEqual(['b', 'a']);
  });
  it('markerar när lotten avgjorde', () => {
    const o = finalOrder(['a', 'b', 'c'], [scoreRound(10, { a: 9, b: 11, c: 10 })], Math.random);
    expect(o.find((x) => x.id === 'c')!.lottery).toBe(false);
    expect(o.filter((x) => x.lottery).length).toBe(2);
  });
  it('räknar en missad runda som uteblivet svar', () => {
    const o = finalOrder(['a', 'sen'], [scoreRound(10, { a: 9 })], never);
    expect(o.map((x) => [x.id, x.points])).toEqual([['a', 1], ['sen', 0]]);
  });
});
