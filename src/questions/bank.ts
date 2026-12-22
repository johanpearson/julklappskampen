import type { Question } from './types';
import { ENCODED } from './bank.data';
import { PRACTICE } from './practice';

/** Avkodar en post. Innehållet får aldrig loggas eller skrivas ut, se CLAUDE.md. */
export function decode(id: string, encoded: string): Question {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const [text, unit, answer] = new TextDecoder().decode(bytes).split('|');
  return { id, text, unit, answer: Number(answer) };
}

export const allIds = (practice: boolean): string[] => (practice ? PRACTICE.map((q) => q.id) : Object.keys(ENCODED));

export function getQuestion(id: string): Question {
  const p = PRACTICE.find((q) => q.id === id);
  if (p) return p;
  if (!(id in ENCODED)) throw new Error('Okänd fråga');
  return decode(id, ENCODED[id]);
}
