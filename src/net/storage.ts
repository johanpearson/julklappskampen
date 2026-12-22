/** localStorage som aldrig kastar (privat läge, full disk). */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem('jk.' + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem('jk.' + key, JSON.stringify(value)); } catch { /* fortsätt utan att spara */ }
}
export function drop(key: string) {
  try { localStorage.removeItem('jk.' + key); } catch { /* inget att ta bort */ }
}
