import { Peer } from 'peerjs';
import { DEAD_MS, DEAD_RELAY_MS, PING_MS, peerId, peerOptions, randomToken, type ToGuest, type ToHost } from './protocol';
import { BROKERS, DIRECT_MS, Relay, type Channel } from './relay';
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
  private conn: Channel | null = null;
  /** Har vi hört något av spelledaren på den här anslutningen? */
  private alive = false;
  /** Direktkontakt gick inte: använd reservvägen med en gång nästa gång också. */
  private viaServer = false;
  private relays: { relay: Relay; channel: Channel }[] = [];
  private rev = 0;
  private lockedAt = 0;
  private probedAt = 0;
  /** PeerJS-servern känner inte till rummet. */
  private noRoom = false;
  private directTimer = 0;
  private heard = 0;
  private timer: number;
  private attempt = 0;
  private attemptAt = 0;
  private retryAt = Infinity;
  private joined: boolean;
  private closed = false;
  private mine: boolean | undefined;
  private pending: { t: 'draft' | 'lock'; serial: number; value: number | null; ms: number } | null = null;
  /** När den aktuella frågan började visas, enligt den här mobilens klocka. */
  private shown = { serial: -1, at: 0 };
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

  draft(value: number | null) { this.answer('draft', value); }
  lock(value: number) { this.answer('lock', value); }
  picked() { if (this.view?.phase === 'pick') this.send({ t: 'picked', serial: this.view.serial }); }
  private answer(t: 'draft' | 'lock', value: number | null) {
    if (this.view?.phase !== 'question') return;
    this.pending = { t, serial: this.view.serial, value, ms: Date.now() - this.shown.at };
    this.lockedAt = Date.now();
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
    clearTimeout(this.directTimer);
    const p = this.peer, rs = this.relays;
    window.setTimeout(() => { p?.destroy(); rs.forEach((r) => r.relay.close()); }, 300);
  }

  private fail(text: string) { this.stop(); this.setStatus({ kind: 'fatal', text }); }

  private send(m: ToHost) { if (this.conn?.open) try { this.conn.send(m); } catch { /* check() återansluter */ } }
  private helloAt = 0;
  private hello() { this.helloAt = Date.now(); this.send({ t: 'hello', token: this.seat.token, name: this.seat.name, mine: this.mine }); }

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
      if (now - this.lastPing > (this.viaServer ? 2 : 1) * PING_MS) { this.lastPing = now; this.send({ t: 'ping' }); }
      // Tyst för länge, eller öppen kanal men ingen vy: börja om.
      const waiting = this.status.kind === 'connecting' || this.status.kind === 'lost';
      const stuck = waiting && now - this.attemptAt > (this.viaServer ? 9000 : 6000);
      if (waiting && this.viaServer && now - this.helloAt > 1800) this.hello();
      // Via server kan ett meddelande försvinna: skicka om tills spelledaren har låst gissningen.
      if (this.viaServer && this.pending?.t === 'lock' && now - this.lockedAt > 1500) { this.lockedAt = now; this.send(this.pending); }
      if (now - this.heard > (this.viaServer ? DEAD_RELAY_MS : DEAD_MS) || stuck) this.again(0);
      return;
    }
    if (this.relays.length && now - this.probedAt > 1500) {
      this.probedAt = now;
      for (const r of this.relays) r.channel.send({ t: 'probe' });
    }
    if (now >= this.retryAt) this.connect();
    else if (!this.joined && this.noRoom && this.relays.some((r) => r.relay.open) && now - this.attemptAt > 8000) {
      this.fail(`Hittar inget spel med koden ${this.code}. Kontrollera koden och att spelledarens mobil är upplåst.`);
    } else if (now - this.attemptAt > 12000) {
      this.again(0);
    }
  }

  /** Släpper allt och försöker igen om en stund. */
  private again(delay: number) {
    if (this.closed) return;
    if (!this.alive) this.viaServer = false; // prova direkt igen
    this.reset();
    if (!this.joined && this.attempt >= 3) return this.fail('Det gick inte att nå spelledarens mobil. Ladda om sidan på båda mobilerna, eller byt nätverk.');
    this.retryAt = Date.now() + delay;
    if (this.joined) this.setStatus({ kind: 'lost', text: 'Tappade kontakten med spelledarens mobil. Ansluter igen …' });
  }

  private reset() {
    clearTimeout(this.directTimer);
    this.peer?.destroy();
    this.relays.forEach((r) => r.relay.close());
    this.relays = [];
    this.conn = this.peer = null;
    this.alive = this.noRoom = false;
  }

  /** Försöker direkt först och via server om det drar ut på tiden. Den väg som öppnas först används. */
  private connect() {
    if (this.closed) return;
    this.reset();
    this.attempt++;
    this.attemptAt = Date.now();
    this.retryAt = Infinity;
    if (this.viaServer) return this.connectRelay();
    this.directTimer = window.setTimeout(() => this.connectRelay(), DIRECT_MS);
    this.connectDirect();
  }

  private use(c: Channel) {
    this.conn = c;
    this.heard = this.attemptAt = Date.now();
    this.hello();
  }

  /** Frågar efter spelledaren på alla servrar och använder den som svarar först. */
  private connectRelay() {
    if (this.relays.length || this.alive || this.conn) return;
    this.relays = BROKERS.map((url) => {
      const relay: Relay = new Relay(url, this.code, 'guest', (from, m) => {
        if (from !== 'host' || !this.relays.includes(entry)) return;
        const msg = m as ToGuest;
        if (!this.conn && msg.t === 'here') {
          this.viaServer = true;
          for (const r of this.relays) if (r !== entry) r.relay.close();
          this.relays = [entry];
          this.use(entry.channel);
        } else if (this.conn === entry.channel && msg.t !== 'here') this.receive(msg);
      }, () => {
        // Kom servern tillbaka efter ett kort avbrott ber vi om läget igen.
        if (this.conn === entry.channel) this.hello(); else this.probedAt = 0;
      });
      const entry = { relay, channel: relay.channel('host') };
      return entry;
    });
  }

  private connectDirect() {
    const peer = new Peer(peerOptions());
    this.peer = peer;
    const current = () => this.peer === peer && !this.closed;
    peer.on('open', () => {
      if (!current()) return;
      const conn = peer.connect(peerId(this.code), { reliable: true, serialization: 'json' });
      conn.on('open', () => { if (!current()) return; if (this.conn) conn.close(); else this.use(conn); });
      conn.on('data', (d) => { if (current() && this.conn === conn) this.receive(d as ToGuest); });
      conn.on('close', () => { if (!current()) return; if (this.conn === conn) this.again(300); else this.connectRelay(); });
    });
    peer.on('error', (e) => {
      if (!current() || this.alive) return;
      if (e.type === 'peer-unavailable') this.noRoom = true;
      this.connectRelay();
    });
  }

  private receive(m: ToGuest) {
    this.heard = Date.now();
    this.alive = true;
    if (m.t === 'here') return;
    if (m.t === 'who') return this.hello();
    if (m.t === 'ping') { if (this.viaServer && m.rev > this.rev) this.send({ t: 'sync' }); return; }
    if (m.t === 'ask') return this.setStatus({ kind: 'ask', name: m.name });
    if (m.t === 'no') {
      if (m.reason === 'kicked' || m.reason === 'ended') drop('seat.' + this.code);
      return this.fail(NO[m.reason]);
    }
    const fresh = this.status.kind !== 'ok';
    if (this.viaServer) this.send({ t: 'ack', rev: m.rev });
    if (this.viaServer && !fresh && m.rev < this.rev) return; // gammal vy som kom i fel ordning
    this.rev = m.rev;
    if (m.view.phase === 'question' && m.view.serial !== this.shown.serial) this.shown = { serial: m.view.serial, at: Date.now() - m.view.elapsed };
    this.view = m.view;
    this.joined = true;
    this.attempt = 0;
    this.seat.at = Date.now();
    save('seat.' + this.code, this.seat);
    // Skicka om det som kan ha gått förlorat när anslutningen bröts.
    const p = this.pending;
    const done = m.view.players.find((x) => x.id === m.view.me)?.answered;
    if (p && (done || m.view.phase !== 'question' || m.view.serial !== p.serial)) this.pending = null;
    else if (p && fresh) this.send(p);
    this.setStatus({ kind: 'ok' });
  }
}
