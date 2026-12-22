export interface RoundRow {
  id: string;
  guess: number | null;
  /** Avstånd till rätt svar, null när svar saknas. */
  diff: number | null;
  /** Avståndet normaliserat mot rundans sämsta gissning, 0 till 1. */
  norm: number;
  points: number;
}

export interface Placing {
  id: string;
  points: number;
  norm: number;
  /** Sant om lotten avgjorde platsen. */
  lottery: boolean;
}

const EPS = 1e-9;
const same = (a: number, b: number) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));

export function scoreRound(answer: number, guesses: Record<string, number | null>): RoundRow[] {
  const rows = Object.entries(guesses).map(([id, guess]) => ({
    id, guess, diff: guess === null ? null : Math.abs(guess - answer),
  }));
  const worst = Math.max(0, ...rows.map((r) => r.diff ?? 0));
  return rows.map((r) => {
    if (r.diff === null) return { ...r, norm: 1, points: 0 };
    const d = r.diff;
    const beaten = rows.filter((o) => o.diff === null || (o.diff > d && !same(o.diff, d))).length;
    return { ...r, norm: worst === 0 ? 0 : d / worst, points: 1 + beaten };
  });
}

/** Entydig turordning: poäng, sedan minsta normaliserade avvikelse, sedan lott. */
export function finalOrder(ids: string[], rounds: RoundRow[][], random: () => number): Placing[] {
  const tied = (a: { points: number; norm: number }, b: { points: number; norm: number }) =>
    a.points === b.points && Math.abs(a.norm - b.norm) <= EPS;
  const totals = ids.map((id) => {
    let points = 0;
    let norm = 0;
    for (const round of rounds) {
      const row = round.find((r) => r.id === id);
      points += row?.points ?? 0;
      norm += row?.norm ?? 1;
    }
    return { id, points, norm, lot: 0, lottery: false };
  });
  for (const t of totals) {
    t.lottery = totals.some((o) => o !== t && tied(o, t));
    if (t.lottery) t.lot = random();
  }
  // Att jämföra lotten räcker: är två lotter mot förmodan lika avgör ursprungsordningen (stabil sortering).
  totals.sort((a, b) => b.points - a.points || (tied(a, b) ? a.lot - b.lot : a.norm - b.norm));
  return totals.map(({ id, points, norm, lottery }) => ({ id, points, norm, lottery }));
}
