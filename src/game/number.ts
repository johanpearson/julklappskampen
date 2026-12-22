/** Tolkar en gissning skriven på svenskt vis: decimalkomma och mellanslag mellan tusental. */
export function parseGuess(raw: string): number | null {
  let s = raw.replace(/\s/g, '').replace(/\u2212/g, '-');
  if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && Math.abs(n) <= 1e15 ? n : null;
}

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, '\u00a0');

export function formatNumber(n: number): string {
  const [int, dec] = String(Math.round(Math.abs(n) * 1e6) / 1e6).split('.');
  return (n < 0 ? '\u2212' : '') + group(int) + (dec ? ',' + dec : '');
}

/** Formaterar inmatningen medan man skriver. */
export function groupTyping(raw: string): string {
  const s = raw.replace(/\./g, ',').replace(/[^\d,]/g, '');
  const [int, ...rest] = s.split(',');
  const i = int.replace(/^0+(?=\d)/, '').slice(0, 13);
  return group(i) + (rest.length ? ',' + rest.join('').slice(0, 4) : '');
}
