import { Peer, type DataConnection } from 'peerjs';
import { DEAD_MS, PING_MS, peerId, peerOptions, randomToken, type ToGuest, type ToHost } from './protocol';
import { Session } from './session';
import { drop, load, save } from './storage';

interface Saved { token: string; name: string; at: number }

export const savedSeat = (code: string): Saved | null => {
  const s = load<Saved | null>('seat.' + code, null);
  return s && Date.now() - s.at < 12 * 3600 * 1000 ? s : null;
};

const NO = {
  full: 'Spelet är fullt. Be spelledaren lägga till dig på sin mobil.',
  late: 'Alla klappar är utdelade. Vänta tills spelledaren startar ett nytt spel och försök igen.',
  ended: 'Spelledaren har avslutat spelet. Tack för den här gången!',
  kicked: 'Spelledaren har tagit bort dig ur spelet. Gå med igen om det blev fel.',
};

export class GuestSession extends Session {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private heard = 0;
  private timer: number;
  private attempt = 0;
  private attemptAt = 0;
  private retryAt = Infinity;
  private joined: boolean;
  private closed = false;
  private mine: boolean | undefined;
  private pending: { t: 'draft' | 'lock'; serial: number; value: number | null } | null = null;
  private seat: Saved;

  constructor(private code: string, name: string) {
    super();
    const old = savedSeat(code);
    this.joined = !!old;
    this.seat = { token: old?.token ?? randomToken(), name, at: Date.now() };
    this.timer = window.setInterval(() => this.check(), 500);
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.connect();
  }

  draft(_seat: string, value: number | null) { this.answer('draft', value); }
  lock(_seat: string, value: number) { this.answer('lock', value); }
  picked() { if (this.view?.phase === 'pick') this.send({ t: 'picked', serial: this.view.serial }); }
  private answer(t: 'draft' | 'lock', value: number | null) {
    if (this.view?.phase !== 'question') return;
    this.pending = { t, serial: this.view.serial, value };
    this.send(this.pending);
  }

  /** Svar på frågan om man är spelaren som tappat kontakten. */
  claim(mine: boolean) {
    this.mine = mine;
    this.attemptAt = Date.now();
    this.setStatus({ kind: 'connecting' });
    this.hello();
  }

  leave() {
    this.send({ t: 'bye' });
    drop('seat.' + this.code);
    this.stop();
  }

  private stop() {
    this.closed = true;
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    const p = this.peer;
    window.setTimeout(() => p?.destroy(), 200);
  }

  private fail(text: string) { this.stop(); this.setStatus({ kind: 'fatal', text }); }

  private send(m: ToHost) { if (this.conn?.open) try { this.conn.send(m); } catch { /* check() återansluter */ } }
  private hello() { this.send({ t: 'hello', token: this.seat.token, name: this.seat.name, mine: this.mine }); }

  private wake = () => {
    if (document.visibilityState !== 'visible') return;
    this.send({ t: 'ping' });
    if (this.status.kind !== 'ok') this.retryAt = 0;
    else if (Date.now() - this.heard > PING_MS * 2) this.again(0);
  };

  private lastPing = 0;
  private check() {
    const now = Date.now();
    if (this.conn?.open) {
      if (now - this.lastPing > PING_MS) { this.lastPing = now; this.send({ t: 'ping' }); }
      // Tyst för länge, eller öppen kanal men ingen vy: börja om.
      const stuck = (this.status.kind === 'connecting' || this.status.kind === 'lost') && now - this.attemptAt > 6000;
      if (now - this.heard > DEAD_MS || stuck) this.again(0);
    } else if (now >= this.retryAt) this.connect();
    else if (now - this.attemptAt > 12000) {
      if (!this.joined && this.attempt >= 3) this.fail('Det gick inte att nå spelledarens mobil. Prova samma wifi, eller byt till mobildata.');
      else this.connect();
    }
  }

  /** Släpper allt och försöker igen om en stund. */
  private again(delay: number) {
    if (this.closed) return;
    this.conn = null;
    this.peer?.destroy();
    this.peer = null;
    this.retryAt = Date.now() + delay;
    if (this.joined) this.setStatus({ kind: 'lost', text: 'Tappade kontakten med spelledarens mobil. Ansluter igen …' });
  }

  private connect() {
    if (this.closed) return;
    this.attempt++;
    this.attemptAt = Date.now();
    this.retryAt = Infinity;
    this.peer?.destroy();
    this.conn = null;
    const peer = new Peer(peerOptions());
    this.peer = peer;
    const current = () => this.peer === peer && !this.closed;
    peer.on('open', () => {
      if (!current()) return;
      const conn = peer.connect(peerId(this.code), { reliable: true, serialization: 'json' });
      this.conn = conn;
      conn.on('open', () => { if (!current()) return; this.heard = Date.now(); this.hello(); });
      conn.on('data', (d) => { if (current()) this.receive(d as ToGuest); });
      conn.on('close', () => { if (current()) this.again(300); });
    });
    peer.on('error', (e) => {
      if (!current()) return;
      if (e.type === 'browser-incompatible') return this.fail('Den här webbläsaren kan inte ansluta. Öppna länken i Safari eller Chrome.');
      if (!this.joined && this.attempt >= (e.type === 'peer-unavailable' ? 2 : 3)) {
        return this.fail(e.type === 'peer-unavailable'
          ? `Hittar inget spel med koden ${this.code}. Kontrollera koden och att spelledarens mobil är upplåst.`
          : 'Det gick inte att ansluta. Kontrollera wifi eller mobildata och försök igen.');
      }
      if (!this.conn?.open) this.again(Math.min(4000, 700 * this.attempt));
    });
  }

  private receive(m: ToGuest) {
    this.heard = Date.now();
    if (m.t === 'ping') return;
    if (m.t === 'ask') return this.setStatus({ kind: 'ask', name: m.name });
    if (m.t === 'no') {
      if (m.reason === 'kicked' || m.reason === 'ended') drop('seat.' + this.code);
      return this.fail(NO[m.reason]);
    }
    const fresh = this.status.kind !== 'ok';
    this.view = m.view;
    this.joined = true;
    this.attempt = 0;
    this.seat.at = Date.now();
    save('seat.' + this.code, this.seat);
    // Skicka om det som kan ha gått förlorat när anslutningen bröts.
    const p = this.pending;
    if (p && (m.view.phase !== 'question' || m.view.serial !== p.serial)) this.pending = null;
    else if (p && fresh) this.send(p);
    this.setStatus({ kind: 'ok' });
  }
}
