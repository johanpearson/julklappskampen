import { Mqtt } from './mqtt';
import { randomToken } from './protocol';

/** Det vi behöver av en anslutning, direkt eller via server. */
export interface Channel {
  readonly open: boolean;
  send(m: unknown): unknown;
  close(): void;
}

/** Så länge får den direkta anslutningen på sig innan reservvägen tar över. */
export const DIRECT_MS = 3000;

/** Publika MQTT-servrar, gratis och utan konto. Spelledaren lyssnar på alla, gästen tar den som svarar först. */
export const BROKERS: string[] = import.meta.env.VITE_RELAY_URLS?.split(',') ?? ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export async function roomKeys(code: string) {
  const raw = new TextEncoder().encode('julklappskampen:' + code);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('klapp'), iterations: 100_000 },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { topic: 'julklappskampen/' + Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join(''), key };
}
type Keys = Awaited<ReturnType<typeof roomKeys>>;

export async function seal(key: CryptoKey, m: unknown): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(m))));
  const out = new Uint8Array(12 + box.length);
  out.set(iv);
  out.set(box, 12);
  return out;
}
export async function unseal(key: CryptoKey, b: Uint8Array): Promise<unknown> {
  const c = new Uint8Array(b);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.slice(0, 12) }, key, c.slice(12))));
}

/**
 * Reservväg när mobilerna inte når varandra direkt, till exempel på wifi som skiljer enheter åt.
 * Allt krypteras med en nyckel från rumskoden, så att servern bara ser oläslig data.
 */
export class Relay {
  readonly id = randomToken();
  private mqtt: Mqtt | null = null;
  private keys: Keys | null = null;
  private closed = false;
  // Köer bevarar ordningen trots att krypteringen är asynkron.
  private outbox: Promise<unknown> = Promise.resolve();
  private inbox: Promise<unknown> = Promise.resolve();

  /** `as` är 'host' för spelledaren. `onMessage` får avsändarens id. */
  constructor(url: string, code: string, as: 'host' | 'guest', onMessage: (from: string, m: unknown) => void, onOpen: () => void) {
    const me = as === 'host' ? 'host' : this.id;
    // Utan säker anslutning (http) saknas kryptering, och då avstår vi från reservvägen.
    if (!crypto.subtle) return;
    void roomKeys(code).then((keys) => {
      if (this.closed) return;
      this.keys = keys;
      this.mqtt = new Mqtt(url, `${keys.topic}/${me}`, (b) => {
        const copy = b.slice();
        this.inbox = this.inbox.then(async () => {
          const d = await unseal(keys.key, copy) as { from?: unknown; m?: unknown };
          if (!this.closed && typeof d.from === 'string' && d.m && typeof d.m === 'object') onMessage(d.from, d.m);
        }).catch(() => { /* inte vårt meddelande */ });
      }, onOpen);
    }).catch(() => { /* ingen reservväg */ });
  }

  get open() { return !!this.mqtt?.open; }

  channel(to: string): Channel {
    const isOpen = () => this.open;
    return {
      get open() { return isOpen(); },
      send: (m) => {
        const k = this.keys;
        if (!k) return;
        this.outbox = this.outbox.then(async () => this.mqtt?.publish(`${k.topic}/${to}`, await seal(k.key, { from: to === 'host' ? this.id : 'host', m }))).catch(() => {});
      },
      close() { /* anslutningen delas av alla gäster */ },
    };
  }

  refresh() { this.mqtt?.refresh(); }
  close() { this.closed = true; this.mqtt?.close(); }
}
