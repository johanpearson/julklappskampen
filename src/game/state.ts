import type { Question } from '../questions/types';
import { pickWinner, type Winner } from './scoring';

export type Phase = 'lobby' | 'question' | 'reveal' | 'pick' | 'done';

export interface Player {
  id: string;
  name: string;
  /** Vilket presentpapper spelaren har. */
  style: number;
  connected: boolean;
  lostAt: number;
}

export interface Settings {
  seconds: number | null;
}

export interface GameState {
  code: string;
  phase: Phase;
  practice: boolean;
  settings: Settings;
  players: Player[];
  /** Bara id:n. Frågetext och svar slås upp i den kodade banken när de behövs. */
  questionIds: string[];
  /** Räknas upp vid varje ny eller utbytt fråga och varje ny vinnare. */
  serial: number;
  /** När nuvarande fas tar slut, null om den inte är tidsstyrd. */
  deadline: number | null;
  phaseStart: number;
  /** Låsta gissningar på den aktuella frågan. */
  guesses: Record<string, number | null>;
  drafts: Record<string, number | null>;
  /** Hur snabbt var och en låste in, i ms från att frågan visades. */
  times: Record<string, number>;
  /** Vinnaren av den aktuella frågan, bestäms när den stängs. */
  winner: Winner | null;
  /** De som vunnit och därmed är ute, i turordning. */
  order: Winner[];
  touched: number;
}

export interface Deps {
  random: () => number;
  question: (id: string) => Question;
  /** Drar frågor. `exclude` är frågor som redan ingår i omgången. */
  draw: (practice: boolean, count: number, exclude: string[]) => string[];
  onUsed: (id: string) => void;
}

export const HOST = 'host';
export const MAX_PLAYERS = 20;
export const REVEAL_MS = 8000;
export const INTRO_MS = 1000;
/** Marginal så att halvskrivna gissningar hinner fram när tiden är ute. */
export const GRACE_MS = 1200;
export const LOST_MS = 12000;
export const RESUME_MS = 6000;
export const cleanName = (raw: string) => raw.replace(/\s+/g, ' ').trim().slice(0, 16);
const fold = (s: string) => s.toLocaleLowerCase('sv');

export class Game {
  constructor(public state: GameState, private deps: Deps) {}

  static create(code: string, hostName: string, practice: boolean, now: number, deps: Deps): Game {
    const g = new Game({
      code, practice, phase: 'lobby', settings: { seconds: 30 }, players: [], questionIds: [],
      serial: 0, deadline: null, phaseStart: now, guesses: {}, drafts: {}, times: {}, winner: null, order: [], touched: now,
    }, deps);
    g.addPlayer(HOST, hostName);
    return g;
  }

  player(id: string) { return this.state.players.find((p) => p.id === id); }

  isOut(id: string) { return this.state.order.some((o) => o.id === id); }

  /** De som fortfarande tävlar om en klapp. */
  get active() { return this.state.players.filter((p) => !this.isOut(p.id)); }

  /** En frånkopplad spelare med samma namn, som kan vara samma person på nytt. */
  findLost(name: string) {
    const n = fold(cleanName(name));
    return this.state.players.find((p) => p.id !== HOST && !p.connected && fold(p.name) === n);
  }

  canJoin(): 'ok' | 'full' | 'late' {
    if (this.state.phase === 'done') return 'late';
    return this.state.players.length >= MAX_PLAYERS ? 'full' : 'ok';
  }

  addPlayer(id: string, rawName: string): Player {
    const base = cleanName(rawName) || 'Gäst';
    const taken = new Set(this.state.players.map((p) => fold(p.name)));
    let name = base;
    for (let i = 2; taken.has(fold(name)); i++) name = `${base} ${i}`;
    const styles = new Set(this.state.players.map((p) => p.style));
    let style = 0;
    while (styles.has(style)) style++;
    const p: Player = { id, name, style, connected: true, lostAt: 0 };
    this.state.players.push(p);
    return p;
  }

  removePlayer(id: string, now: number) {
    if (id === HOST) return;
    this.state.players = this.state.players.filter((p) => p.id !== id);
    this.state.order = this.state.order.filter((o) => o.id !== id);
    delete this.state.guesses[id];
    delete this.state.drafts[id];
    this.maybeClose(now);
  }

  setConnected(id: string, on: boolean, now: number) {
    const p = this.player(id);
    if (!p || p.connected === on) return false;
    p.connected = on;
    p.lostAt = on ? 0 : now;
    return true;
  }

  start(now: number): boolean {
    const s = this.state;
    if (s.phase !== 'lobby' || s.players.length < 2) return false;
    s.questionIds = [];
    s.order = [];
    return this.nextQuestion(now);
  }

  private nextQuestion(now: number): boolean {
    const s = this.state;
    const id = this.drawOne();
    if (!id) return false;
    s.questionIds.push(id);
    this.openQuestion(now);
    return true;
  }

  /** Undviker allt som redan varit med i spelet, men tar hellre en gammal fråga än ingen alls. */
  private drawOne(): string | undefined {
    const { practice, questionIds } = this.state;
    return this.deps.draw(practice, 1, questionIds)[0] ?? this.deps.draw(practice, 1, questionIds.slice(-1))[0];
  }

  private openQuestion(now: number) {
    const s = this.state;
    s.phase = 'question';
    s.serial++;
    s.phaseStart = now;
    s.guesses = {};
    s.drafts = {};
    s.times = {};
    s.winner = null;
    s.deadline = s.settings.seconds === null ? null : now + s.settings.seconds * 1000 + INTRO_MS;
    this.deps.onUsed(this.question().id);
  }

  swapQuestion(now: number): boolean {
    const s = this.state;
    return s.phase === 'question' && this.nextQuestion(now);
  }

  isLocked(id: string) { return this.state.phase === 'question' && id in this.state.guesses; }

  private canGuess(id: string) { return !!this.player(id) && !this.isOut(id) && !this.isLocked(id); }

  draft(id: string, serial: number, value: number | null) {
    const s = this.state;
    if (s.phase !== 'question' || serial !== s.serial || !this.canGuess(id)) return;
    s.drafts[id] = value;
  }

  /** `ms` är tiden som gästens egen mobil mätte, så att långsamt nät inte straffar någon. */
  lock(id: string, serial: number, value: number | null, now: number, ms?: number): boolean {
    const s = this.state;
    if (s.phase !== 'question' || serial !== s.serial || value === null || !this.canGuess(id)) return false;
    s.guesses[id] = value;
    const max = Math.max(0, now - s.phaseStart);
    (s.times ??= {})[id] = typeof ms === 'number' && ms >= 0 ? Math.min(ms, max) : max;
    this.maybeClose(now);
    return true;
  }

  private maybeClose(now: number) {
    if (this.state.phase !== 'question') return;
    const waiting = this.active.some((p) => {
      if (this.isLocked(p.id)) return false;
      if (p.connected || this.state.deadline === null) return true;
      return now - p.lostAt < LOST_MS;
    });
    if (!waiting) this.closeQuestion(now);
  }

  /** Stänger frågan. Den som inte låst in får det hen hunnit skriva. */
  closeQuestion(now: number) {
    const s = this.state;
    if (s.phase !== 'question') return;
    for (const p of this.active) if (!(p.id in s.guesses)) s.guesses[p.id] = s.drafts[p.id] ?? null;
    s.winner = pickWinner(this.question().answer, s.guesses, s.times ?? {}, this.deps.random);
    s.drafts = {};
    s.phase = 'reveal';
    s.phaseStart = now;
    s.deadline = now + REVEAL_MS;
  }

  question(): Question { return this.deps.question(this.state.questionIds[this.state.questionIds.length - 1]); }

  /** Går vidare från avslöjandet, eller när vinnaren har valt sin klapp. */
  next(now: number) {
    const s = this.state;
    if (s.phase === 'reveal') {
      // Svarade ingen blir det en ny fråga med samma spelare.
      if (s.winner) this.award(s.winner, now);
      else this.nextQuestion(now);
    } else if (s.phase === 'pick') {
      const left = this.active;
      if (left.length > 1) this.nextQuestion(now);
      else if (left.length) this.award({ id: left[0].id }, now); // sista klappen behöver ingen fråga
      else { s.phase = 'done'; s.phaseStart = now; }
    }
  }

  private award(w: Winner, now: number) {
    const s = this.state;
    s.order.push(w);
    s.phase = 'pick';
    s.serial++;
    s.phaseStart = now;
    s.deadline = null; // man får ta den tid man behöver vid granen
  }

  /** Driver tidsstyrda övergångar. Returnerar true om något ändrades. */
  tick(now: number): boolean {
    const s = this.state;
    const before = s.phase + s.serial;
    if (s.phase === 'question') {
      if (s.deadline !== null && now >= s.deadline + GRACE_MS) this.closeQuestion(now);
      else this.maybeClose(now);
    } else if (s.deadline !== null && now >= s.deadline) this.next(now);
    return before !== s.phase + s.serial;
  }

  /** Efter omladdning eller sömn: ge gästerna tid att ansluta igen innan klockan slår. */
  resume(now: number) {
    const s = this.state;
    for (const p of s.players) if (p.id !== HOST) { p.connected = false; p.lostAt = now; }
    if (s.deadline !== null) s.deadline = Math.max(s.deadline, now + RESUME_MS);
  }

  /** Nytt spel med samma spelare. */
  reset(now: number) {
    Object.assign(this.state, { phase: 'lobby', questionIds: [], guesses: {}, drafts: {}, times: {}, winner: null, order: [], deadline: null, phaseStart: now });
  }
}
