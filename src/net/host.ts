import { Peer, type DataConnection } from 'peerjs';
import { Game, HOST, type Deps, type GameState, type Settings } from '../game/state';
import { viewFor } from '../game/view';
import { allIds, getQuestion } from '../questions/bank';
import { selectIds } from '../questions/select';
import { DEAD_MS, DEAD_RELAY_MS, PING_MS, peerId, peerOptions, randomCode, randomToken, type ToGuest, type ToHost } from './protocol';
import { BROKERS, Relay, type Channel } from './relay';
import { Session } from './session';
import { drop, load, save } from './storage';

interface Snapshot { state: GameState; token: string; seats: Record<string, string>; via?: Via[] }
/** Gäst som går via server: vilken server, gästens adress där och spelarens id. */
type Via = [broker: number, from: string, id: string];
interface Link { conn: Channel; /** Gästens adress när den går via servern. */ relay?: string; broker?: number; timer?: number; acked?: number; id: string | null; heard: number }

const MAX_AGE = 12 * 3600 * 1000;

const deps: Deps = {
  random: Math.random,
  question: getQuestion,
  draw: (practice, count, exclude) => selectIds(allIds(practice), practice ? [] : load<string[]>('used', []), count, Math.random, exclude),
  onUsed: (id) => {
    if (id.startsWith('p')) return;
    save('used', [...load<string[]>('used', []).filter((x) => x !== id), id]);
  },
};

/** Nyckeln byttes när reglerna gjordes om, så att gamla sparade spel inte läses in. */
export function savedGame(): Snapshot | null {
  const s = load<Snapshot | null>('host2', null);
  return s?.state?.code && Date.now() - s.state.touched < MAX_AGE ? s : null;
}

export class HostSession extends Session {
  private peer: Peer | null = null;
  private links = new Set<Link>();
  private timers: number[] = [];
  private lastTick = Date.now();
  private retry = 0;
  private closed = false;
  private everOnline = false;
  private relays: Relay[] = [];
  private relayCode = '';

  private constructor(private game: Game, private token: string, private seats: Record<string, string>, private restore: Via[] = []) {
    super();
    this.timers.push(window.setInterval(() => this.tick(), 200), window.setInterval(() => this.ping(), PING_MS));
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.changed();
    this.listen();
    this.connect();
  }

  static create(name: string, practice: boolean) {
    return new HostSession(Game.create(randomCode(), name, practice, Date.now(), deps), randomToken(), {});
  }

  static resume(snap: Snapshot) {
    const game = new Game(snap.state, deps);
    game.resume(Date.now());
    const s = new HostSession(game, snap.token, snap.seats, snap.via);
    s.everOnline = true;
    return s;
  }

  // --- Spelledarens knappar ---
  start() { return this.act(() => this.game.start(Date.now())); }
  settings(s: Partial<Settings>) { this.act(() => Object.assign(this.game.state.settings, s)); }
  practice(on: boolean) { this.act(() => { if (this.game.state.phase === 'lobby') this.game.state.practice = on; }); }
  addLocal(name: string) { this.act(() => { if (this.game.canJoin() === 'ok') this.game.addPlayer('l' + randomToken().slice(0, 6), name, true); }); }
  remove(id: string) {
    for (const l of [...this.links]) if (l.id === id) { this.post(l, { t: 'no', reason: 'kicked' }); l.id = null; }
    for (const [t, p] of Object.entries(this.seats)) if (p === id) delete this.seats[t];
    this.act(() => this.game.removePlayer(id, Date.now()));
  }
  swap() { return this.act(() => this.game.swapQuestion(Date.now())); }
  closeNow() { this.act(() => this.game.closeQuestion(Date.now())); }
  /** `phase` och `serial` skyddar mot dubbeltryck. */
  next(phase: string, serial: number) {
    if (this.game.state.phase === phase && this.game.state.serial === serial) this.act(() => this.game.next(Date.now()));
  }
  picked() { this.next('pick', this.game.state.serial); }
  reset() { this.act(() => this.game.reset(Date.now())); }

  draft(seat: string, value: number | null) {
    this.game.draft(seat, this.game.state.serial, value);
    this.store();
  }
  lock(seat: string, value: number) {
    this.act(() => this.game.lock(seat, this.game.state.serial, value, Date.now()));
  }
  leave() {
    this.closed = true;
    this.timers.forEach(clearInterval);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    for (const l of this.links) this.post(l, { t: 'no', reason: 'ended' });
    const p = this.peer;
    window.setTimeout(() => { p?.destroy(); this.relays.forEach((r) => r.close()); }, 400); // låt beskedet hinna fram
    drop('host2');
  }

  private act<T>(fn: () => T): T { const r = fn(); this.changed(); return r; }

  private store() {
    this.game.state.touched = Date.now();
    const via = this.restore.length ? this.restore : [...this.links].flatMap((l): Via[] => (l.relay && l.id ? [[l.broker!, l.relay, l.id]] : []));
    save('host2', { via, state: this.game.state, token: this.token, seats: this.seats } satisfies Snapshot);
  }

  private changed() {
    this.store();
    // Även spelledarens egen skärm ritas från den filtrerade vyn.
    this.view = viewFor(this.game, HOST, Date.now());
    this.rev++;
    for (const l of this.links) this.sendView(l);
    this.emit();
  }

  /** Börjar på klockan så att numren fortsätter stiga efter en omladdning. */
  private rev = Date.now();
  private sendView(l: Link) {
    const send = () => { l.timer = undefined; if (l.id) this.post(l, { t: 'view', view: viewFor(this.game, l.id, Date.now()), rev: this.rev }); };
    if (!l.relay) return send();
    const sendUntilAcked = () => {
      send();
      l.timer = window.setTimeout(() => {
        l.timer = undefined;
        if (this.links.has(l) && l.id && (l.acked ?? 0) < this.rev) this.sendView(l);
      }, 1500);
    };
    // Publika servrar tål inte skurar: samla ihop ändringar som kommer tätt.
    clearTimeout(l.timer);
    l.timer = window.setTimeout(sendUntilAcked, 250);
  }

  private tick() {
    const now = Date.now();
    // Mobilen har sovit: låt gästerna komma tillbaka innan klockan slår.
    const slept = now - this.lastTick > 4000;
    this.lastTick = now;
    if (slept) {
      this.game.resume(now);
      for (const l of this.links) l.heard = now;
      // Signalanslutningen kan vara död utan att webbläsaren märkt det.
      if (this.peer && !this.peer.destroyed && !this.peer.disconnected) this.peer.disconnect();
      this.relays.forEach((r) => r.refresh());
      this.ping();
    }
    if (this.game.tick(now) || slept) this.changed();
  }

  private beat = 0;
  private ping() {
    const now = Date.now();
    this.beat++;
    let changed = false;
    for (const l of [...this.links]) {
      if (now - l.heard > (l.relay ? DEAD_RELAY_MS : DEAD_MS)) { this.unlink(l); changed = true; } else if (!l.relay || this.beat % 2) this.post(l, { t: 'ping', rev: this.rev });
    }
    const live = new Set([...this.links].map((l) => l.id));
    for (const p of this.game.state.players) if (this.game.setConnected(p.id, live.has(p.id) || p.id === HOST, now)) changed = true;
    if (changed) this.changed();
  }

  private post(l: Link, m: ToGuest) { if (l.conn.open) try { l.conn.send(m); } catch { /* pingen städar bort länken */ } }
  private unlink(l: Link) { this.links.delete(l); try { l.conn.close(); } catch { /* redan stängd */ } }

  // --- Anslutning ---
  private wake = () => {
    if (document.visibilityState !== 'visible' || this.closed) return;
    this.tick();
    if (!this.peer || this.peer.destroyed || this.peer.disconnected) this.schedule(0);
  };

  private reconnectTimer = 0;
  private schedule(delay = Math.min(5000, 600 * 2 ** this.retry)) {
    if (this.closed) return;
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
    this.retry++;
  }

  /** Lyssnar på reservvägen, för gäster som inte når hit direkt. */
  private listen() {
    const { code } = this.game.state;
    if (this.relayCode === code) return;
    this.relayCode = code;
    this.relays.forEach((r) => r.close());
    this.relays = BROKERS.map((url, broker) => {
      const relay: Relay = new Relay(url, code, 'host', (from, m) => {
        let link = [...this.links].find((l) => l.relay === from);
        if (!link) {
          const { t } = m as ToHost;
          if (t !== 'hello') { if (t !== 'bye') relay.channel(from).send({ t: t === 'probe' ? 'here' : 'who' }); return; }
          link = { conn: relay.channel(from), relay: from, broker, id: null, heard: 0 };
          this.links.add(link);
        }
        this.receive(link, m as ToHost);
      }, () => {
        if (this.status.kind === 'lost') this.setStatus({ kind: 'ok' });
        // Det som skickades under ett avbrott kan ha gått förlorat.
        if ([...this.links].some((l) => l.relay)) this.changed();
      });
      return relay;
    });
    // Efter omladdning: gäster som gick via server får läget direkt, utan att behöva höra av sig först.
    for (const [broker, from, id] of this.restore) {
      if (this.relays[broker] && this.game.player(id)) {
        this.links.add({ conn: this.relays[broker].channel(from), relay: from, broker, id, heard: Date.now() });
        this.game.setConnected(id, true, Date.now());
      }
    }
    this.restore = [];
  }

  private lost() {
    if (this.relays.some((r) => r.open)) return;
    this.setStatus({
      kind: 'lost',
      text: this.links.size
        ? 'Spelet rullar på, men nya spelare kan inte ansluta just nu. Försöker igen …'
        : 'Ingen kontakt med nätet. Försöker igen … Ni kan alltid spela på den här mobilen: lägg till spelare utan mobil.',
    });
  }

  private connect() {
    if (this.closed) return;
    const old = this.peer;
    if (old && !old.destroyed) {
      if (!old.disconnected) return;
      if (this.everOnline) { try { old.reconnect(); return; } catch { /* bygg om nedan */ } }
      old.destroy();
    }
    let peer: Peer;
    try {
      peer = new Peer(peerId(this.game.state.code), { ...peerOptions(), token: this.token });
    } catch {
      this.lost();
      return;
    }
    this.peer = peer;
    peer.on('open', () => {
      this.everOnline = true;
      this.retry = 0;
      this.setStatus({ kind: 'ok' });
    });
    peer.on('connection', (c) => this.accept(c));
    peer.on('disconnected', () => {
      if (this.peer !== peer || this.closed) return;
      this.lost();
      this.schedule();
    });
    peer.on('error', (e) => {
      if (this.peer !== peer || this.closed) return;
      if (e.type === 'unavailable-id' && !this.everOnline) {
        this.game.state.code = randomCode();
        peer.destroy();
        this.changed();
        this.listen();
        this.schedule(50);
      } else if (e.type === 'browser-incompatible') {
        this.setStatus({ kind: 'lost', text: 'Den här webbläsaren kan inte ansluta till andra mobiler. Använd Safari eller Chrome, eller spela på en enda telefon.' });
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(e.type)) {
        this.lost();
        this.schedule();
      }
    });
  }

  private accept(conn: DataConnection) {
    const link: Link = { conn, id: null, heard: Date.now() };
    this.links.add(link);
    conn.on('data', (d) => this.receive(link, d as ToHost));
    conn.on('close', () => {
      if (!this.links.delete(link) || !link.id) return;
      if ([...this.links].some((l) => l.id === link.id)) return;
      if (this.game.setConnected(link.id, false, Date.now())) this.changed();
    });
  }

  private receive(link: Link, m: ToHost) {
    link.heard = Date.now();
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') this.hello(link, m);
    else if (m.t === 'sync') this.sendView(link);
    else if (m.t === 'ack') link.acked = Number(m.rev) || 0;
    else if (m.t === 'bye') { const id = link.id; this.unlink(link); if (id && this.game.state.phase === 'lobby') this.remove(id); }
    else if (m.t === 'picked') { if (link.id && this.game.state.order.slice(-1)[0]?.id === link.id) this.next('pick', m.serial); }
    else if (!link.id || (m.t !== 'draft' && m.t !== 'lock')) return;
    else {
      const value = typeof m.value === 'number' && Number.isFinite(m.value) ? m.value : null;
      if (m.t === 'draft') { this.game.draft(link.id, m.serial, value); this.store(); }
      else if (this.game.lock(link.id, m.serial, value, Date.now())) this.changed();
    }
  }

  private hello(link: Link, m: Extract<ToHost, { t: 'hello' }>) {
    const token = String(m.token);
    const name = String(m.name ?? '');
    let id: string | undefined = this.seats[token];
    if (!id || !this.game.player(id)) {
      const lost = this.game.findLost(name);
      if (lost && m.mine === undefined) return this.post(link, { t: 'ask', name: lost.name });
      if (lost && m.mine) id = lost.id;
      else {
        const can = this.game.canJoin();
        if (can !== 'ok') return this.post(link, { t: 'no', reason: can });
        id = this.game.addPlayer('g' + randomToken().slice(0, 6), name, false).id;
      }
      this.seats[token] = id;
    }
    for (const l of [...this.links]) if (l !== link && l.id === id) this.unlink(l);
    link.id = id;
    this.game.setConnected(id, true, Date.now());
    this.changed();
  }
}
