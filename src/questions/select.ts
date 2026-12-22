/**
 * Drar `count` slumpade fråge-id:n. Oanvända först; tar de slut återanvänds
 * de som användes för längst sedan (`used` är i användningsordning).
 */
export function selectIds(all: string[], used: string[], count: number, random: () => number, exclude: string[] = []): string[] {
  const pool = all.filter((id) => !exclude.includes(id));
  const fresh = pool.filter((id) => !used.includes(id));
  for (let i = fresh.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
  }
  const recycled = used.filter((id) => pool.includes(id));
  return [...fresh, ...recycled].slice(0, count);
}
