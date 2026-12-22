export interface Winner {
  id: string;
  /** Sant om flera var lika nära och lotten avgjorde. */
  lottery: boolean;
}

const EPS = 1e-9;
const same = (a: number, b: number) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));

/** Den som är närmast vinner. Lika avstånd lottas. Null om ingen svarat. */
export function pickWinner(answer: number, guesses: Record<string, number | null>, random: () => number): Winner | null {
  const rows = Object.entries(guesses).flatMap(([id, g]) => (g === null ? [] : [{ id, diff: Math.abs(g - answer) }]));
  if (!rows.length) return null;
  const best = Math.min(...rows.map((r) => r.diff));
  const closest = rows.filter((r) => same(r.diff, best));
  const i = closest.length > 1 ? Math.min(closest.length - 1, Math.floor(random() * closest.length)) : 0;
  return { id: closest[i].id, lottery: closest.length > 1 };
}
