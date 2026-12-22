export function buzz(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* stöds inte */ }
}

let wanted = false;
let lock: WakeLockSentinel | null = null;

/** Håller skärmen tänd medan man är med i ett spel. */
export function keepAwake(on: boolean) {
  if (wanted === on) return;
  wanted = on;
  if (on) void request();
  else { void lock?.release().catch(() => {}); lock = null; }
}
async function request() {
  if (!wanted || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock?.request('screen') ?? null; } catch { /* nekas till exempel vid låg batterinivå */ }
}
document.addEventListener('visibilitychange', () => void request());
// iOS kräver ibland ett tryck först.
addEventListener('click', () => void request(), { passive: true });
