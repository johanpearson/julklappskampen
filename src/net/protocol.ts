import type { PeerOptions } from 'peerjs';
import type { View } from '../game/view';

export type ToHost =
  | { t: 'hello'; token: string; name: string; mine?: boolean }
  /** `ms` är hur länge frågan hade visats på gästens mobil. */
  | { t: 'draft' | 'lock'; serial: number; value: number | null; ms?: number }
  /** Vinnaren har valt sin klapp. */
  | { t: 'picked'; serial: number }
  /** Via server: finns spelledaren här? */
  | { t: 'probe' }
  /** En vy har försvunnit på vägen, skicka den igen. */
  | { t: 'sync' }
  /** Kvitto på en vy som kom via server. */
  | { t: 'ack'; rev: number }
  | { t: 'bye' }
  | { t: 'ping' };

export type ToGuest =
  | { t: 'view'; view: View; rev: number }
  /** Namnet tillhör någon som tappat kontakten. Är det samma person? */
  | { t: 'ask'; name: string }
  | { t: 'no'; reason: 'full' | 'late' | 'kicked' | 'ended' }
  | { t: 'here' }
  /** Spelledaren har laddat om och känner inte igen avsändaren. */
  | { t: 'who' }
  /** `rev` är numret på den senaste vyn, så att gästen märker om den missat något. */
  | { t: 'ping'; rev: number };

export const PING_MS = 2000;
export const DEAD_MS = 7000;
/** Via server är livstecknen glesare och kan försvinna, så där har vi mer tålamod. */
export const DEAD_RELAY_MS = 14000;

/** Utan vokaler och utan tecken som är lätta att blanda ihop. */
const ALPHABET = 'BCDFGHJKLMNPRSTVXZ';
export const CODE_LENGTH = 4;

export function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(n, (x) => ALPHABET[x % ALPHABET.length]).join('');
}
export const cleanCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
export const validCode = (c: string) => c.length === CODE_LENGTH && [...c].every((x) => ALPHABET.includes(x));

export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export const peerId = (code: string) => `julklappskampen-${code}`;

export function peerOptions(): PeerOptions {
  const port = import.meta.env.VITE_PEER_PORT;
  const local = port ? { host: location.hostname, port: Number(port), path: '/', secure: false } : {};
  return { debug: 0, ...local };
}

export function joinUrl(code: string) {
  return `${location.origin}${location.pathname}#${code}`;
}
