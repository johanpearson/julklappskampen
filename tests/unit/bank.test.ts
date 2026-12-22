import { expect, it } from 'vitest';
import { allIds, getQuestion, withRelated } from '../../src/questions/bank';
import { ENCODED } from '../../src/questions/bank.data';

// Skriver aldrig ut innehåll: bara id:n på det som är fel.
const bad = (ok: (q: ReturnType<typeof getQuestion>) => boolean) => [...allIds(false), ...allIds(true)].filter((id) => !ok(getQuestion(id)));

it('banken är lagom stor och kodad', () => {
  expect(allIds(false).length).toBeGreaterThanOrEqual(38);
  expect(Object.entries(ENCODED).filter(([, v]) => !/^[A-Za-z0-9+/]+=*$/.test(v)).map(([k]) => k)).toEqual([]);
});
it('alla poster är kompletta och lagom långa', () => {
  expect(bad((q) => q.text.includes('?') && q.text.length <= 130 && !/[|\ufffd]/.test(q.text))).toEqual([]);
  expect(bad((q) => q.unit.length > 0 && q.unit.length <= 18)).toEqual([]);
  expect(bad((q) => Number.isFinite(q.answer) && q.answer > 0)).toEqual([]);
});
it('inga dubbletter', () => {
  expect(new Set([...allIds(false), ...allIds(true)].map((id) => getQuestion(id).text)).size).toBe(allIds(false).length + allIds(true).length);
});
it('frågor om samma sak utesluter varandra, och grupperna finns i banken', () => {
  expect(withRelated(['q45', 'q05']).sort()).toEqual(['q05', 'q44', 'q45']);
  expect(withRelated([])).toEqual([]);
  expect(withRelated(allIds(false)).filter((id) => !allIds(false).includes(id))).toEqual([]);
});
