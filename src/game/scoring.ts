export interface Winner {
  id: string;
  /** Vad som avgjorde om flera var lika nära: snabbast låst svar, i sista hand lotten. */
  tie?: 'speed' | 'lot';
}

const EPS = 1e-9;
const same = (a: number, b: number) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Den som är närmast vinner. Vid lika avstånd vinner den som låste in snabbast (`times`, ms).
 * Den som aldrig låste räknas som långsammast. Lotten avgör bara om även tiden är lika.
 * Null om ingen svarat.
 */
export function pickWinner(answer: number, guesses: Record<string, number | null>, times: Record<string, number>, random: () => number): Winner | null {
  const rows = Object.entries(guesses).flatMap(([id, g]) => (g === null ? [] : [{ id, diff: Math.abs(g - answer), ms: times[id] ?? Infinity }]));
  if (!rows.length) return null;
  const best = Math.min(...rows.map((r) => r.diff));
  const closest = rows.filter((r) => same(r.diff, best));
  if (closest.length === 1) return { id: closest[0].id };
  const quickest = Math.min(...closest.map((r) => r.ms));
  const first = closest.filter((r) => r.ms === quickest);
  if (first.length === 1) return { id: first[0].id, tie: 'speed' };
  return { id: first[Math.min(first.length - 1, Math.floor(random() * first.length))].id, tie: 'lot' };
}
