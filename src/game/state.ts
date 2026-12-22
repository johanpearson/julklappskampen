import type { Question } from '../questions/types';
import { finalOrder, scoreRound, type Placing, type RoundRow } from './scoring';

export type Phase = 'lobby' | 'question' | 'reveal' | 'finale' | 'list';

export interface Player {
  id: string;
  name: string;
  /** Vilket presentpapper spelaren har. */
  style: number;
  /** Gissar på spelledarens telefon. */
  local: boolean;
  connected: boolean;
  lostAt: number;
}

export interface Settings {
  count: number;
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
  round: number;
  /** Räknas upp vid varje ny eller utbytt fråga. */
  serial: number;
  /** När nuvarande fas tar slut, null om den inte är tidsstyrd. */
  deadline: number | null;
  phaseStart: number;
  /** Låsta gissningar per runda. */
  guesses: Record<string, number | null>[];
  drafts: Record<string, number | null>;
  order: Placing[];
  picked: string[];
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
export const FINALE_INTRO_MS = 1800;
export const FINALE_MAX_MS = 19500;

export const finaleStep = (n: number) => Math.min(3200, Math.floor((FINALE_MAX_MS - FINALE_INTRO_MS - 1500) / Math.max(1, n)));
export const finaleLength = (n: number) => FINALE_INTRO_MS + n * finaleStep(n) + 1500;

export const cleanName = (raw: string) => raw.replace(/\s+/g, ' ').trim().slice(0, 16);
const fold = (s: string) => s.toLocaleLowerCase('sv');

export class Game {
  constructor(public state: GameState, private deps: Deps) {}

  static create(code: string, hostName: string, practice: boolean, now: number, deps: Deps): Game {
    const g = new Game({
      code, practice, phase: 'lobby', settings: { count: 3, seconds: 30 }, players: [], questionIds: [], round: 0,
      serial: 0, deadline: null, phaseStart: now, guesses: [], drafts: {}, order: [], picked: [], touched: now,
    }, deps);
    g.addPlayer(HOST, hostName, false);
    return g;
  }

  player(id: string) { return this.state.players.find((p) => p.id === id); }

  get hasLocals() { return this.state.players.some((p) => p.local); }

  /** Tidsgränsen är avstängd när någon gissar på spelledarens telefon. */
  get seconds() { return this.hasLocals ? null : this.state.settings.seconds; }

  /** En frånkopplad spelare med samma namn, som kan vara samma person på nytt. */
  findLost(name: string) {
    const n = fold(cleanName(name));
    return this.state.players.find((p) => !p.local && p.id !== HOST && !p.connected && fold(p.name) === n);
  }

  canJoin(): 'ok' | 'full' | 'late' {
    if (this.state.phase === 'finale' || this.state.phase === 'list') return 'late';
    return this.state.players.length >= MAX_PLAYERS ? 'full' : 'ok';
  }

  addPlayer(id: string, rawName: string, local: boolean): Player {
    const base = cleanName(rawName) || 'Gäst';
    const taken = new Set(this.state.players.map((p) => fold(p.name)));
    let name = base;
    for (let i = 2; taken.has(fold(name)); i++) name = `${base} ${i}`;
    const styles = new Set(this.state.players.map((p) => p.style));
    let style = 0;
    while (styles.has(style)) style++;
    const p: Player = { id, name, style, local, connected: true, lostAt: 0 };
    this.state.players.push(p);
    return p;
  }

  removePlayer(id: string, now: number) {
    if (id === HOST) return;
    this.state.players = this.state.players.filter((p) => p.id !== id);
    for (const g of this.state.guesses) delete g[id];
    delete this.state.drafts[id];
    this.maybeClose(now);
  }

  setConnected(id: string, on: boolean, now: number) {
    const p = this.player(id);
    if (!p || p.local || p.connected === on) return false;
    p.connected = on;
    p.lostAt = on ? 0 : now;
    return true;
  }

  start(now: number): boolean {
    const s = this.state;
    if (s.phase !== 'lobby' || s.players.length < 2) return false;
    s.questionIds = this.deps.draw(s.practice, s.settings.count, []);
    if (!s.questionIds.length) return false;
    s.guesses = [];
    s.round = 0;
    this.openQuestion(now);
    return true;
  }

  private openQuestion(now: number) {
    const s = this.state;
    s.phase = 'question';
    s.serial++;
    s.phaseStart = now;
    s.guesses[s.round] = {};
    s.drafts = {};
    s.deadline = this.seconds === null ? null : now + this.seconds * 1000 + INTRO_MS;
    this.deps.onUsed(s.questionIds[s.round]);
  }

  swapQuestion(now: number): boolean {
    const s = this.state;
    if (s.phase !== 'question') return false;
    const [next] = this.deps.draw(s.practice, 1, s.questionIds);
    if (!next) return false;
    s.questionIds[s.round] = next;
    this.openQuestion(now);
    return true;
  }

  isLocked(id: string) { return this.state.phase === 'question' && id in this.state.guesses[this.state.round]; }

  draft(id: string, serial: number, value: number | null) {
    const s = this.state;
    if (s.phase !== 'question' || serial !== s.serial || !this.player(id) || this.isLocked(id)) return;
    s.drafts[id] = value;
  }

  lock(id: string, serial: number, value: number | null, now: number): boolean {
    const s = this.state;
    if (s.phase !== 'question' || serial !== s.serial || value === null || !this.player(id) || this.isLocked(id)) return false;
    s.guesses[s.round][id] = value;
    this.maybeClose(now);
    return true;
  }

  private maybeClose(now: number) {
    if (this.state.phase !== 'question') return;
    const waiting = this.state.players.some((p) => {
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
    const g = s.guesses[s.round];
    for (const p of s.players) if (!(p.id in g)) g[p.id] = s.drafts[p.id] ?? null;
    s.drafts = {};
    s.phase = 'reveal';
    s.phaseStart = now;
    s.deadline = now + REVEAL_MS;
  }

  question(): Question { return this.deps.question(this.state.questionIds[this.state.round]); }

  rows(round: number): RoundRow[] {
    const g = this.state.guesses[round] ?? {};
    const full = Object.fromEntries(this.state.players.map((p) => [p.id, g[p.id] ?? null]));
    return scoreRound(this.deps.question(this.state.questionIds[round]).answer, full);
  }

  /** Spelledaren hoppar vidare från avslöjande eller final. */
  next(now: number) {
    const s = this.state;
    if (s.phase === 'reveal') {
      if (s.round + 1 < s.questionIds.length) {
        s.round++;
        this.openQuestion(now);
      } else {
        const rounds = s.questionIds.map((_, i) => this.rows(i));
        s.order = finalOrder(s.players.map((p) => p.id), rounds, this.deps.random);
        s.picked = [];
        s.phase = 'finale';
        s.phaseStart = now;
        s.deadline = now + finaleLength(s.players.length);
      }
    } else if (s.phase === 'finale') {
      s.phase = 'list';
      s.phaseStart = now;
      s.deadline = null;
    }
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
    for (const p of s.players) if (!p.local && p.id !== HOST) { p.connected = false; p.lostAt = now; }
    if (s.deadline !== null) s.deadline = Math.max(s.deadline, now + RESUME_MS);
  }

  togglePicked(id: string) {
    const s = this.state;
    if (s.phase !== 'list') return;
    s.picked = s.picked.includes(id) ? s.picked.filter((x) => x !== id) : [...s.picked, id];
  }

  /** Ny omgång med samma spelare. */
  reset(now: number) {
    Object.assign(this.state, { phase: 'lobby', questionIds: [], guesses: [], drafts: {}, order: [], picked: [], round: 0, deadline: null, phaseStart: now });
  }
}
