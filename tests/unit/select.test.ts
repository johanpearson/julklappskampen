import { describe, expect, it } from 'vitest';
import { selectIds } from '../../src/questions/select';

const ids = ['a', 'b', 'c', 'd', 'e'];
describe('selectIds', () => {
  it('drar unika frågor', () => {
    expect(new Set(selectIds(ids, [], 5, Math.random)).size).toBe(5);
  });
  it('undviker använda frågor', () => {
    for (let i = 0; i < 50; i++) expect(selectIds(ids, ['a', 'b'], 3, Math.random).sort()).toEqual(['c', 'd', 'e']);
  });
  it('återanvänder de äldsta först när banken tar slut', () => {
    expect(selectIds(ids, ['c', 'a', 'b', 'd'], 3, Math.random)).toEqual(['e', 'c', 'a']);
  });
  it('hoppar över frågor som redan ingår i omgången', () => {
    expect(selectIds(ids, ['a'], 5, Math.random, ['b', 'c'])).not.toContain('b');
  });
});
