import type { Game, Phase, Settings } from './state';
import type { Winner } from './scoring';
import { HOST } from './state';

export interface ViewPlayer {
  id: string;
  name: string;
  style: number;
  local: boolean;
  connected: boolean;
  answered: boolean;
  /** Har vunnit och är ute. */
  out: boolean;
}

/** Det en enskild mobil får veta. Svar och andras gissningar finns bara med efter avslöjandet. */
export interface View {
  code: string;
  phase: Phase;
  practice: boolean;
  me: string;
  settings: Settings;
  timed: boolean;
  players: ViewPlayer[];
  /** En omgång per spelare. Den sista klappen delas ut utan fråga. */
  round: number;
  total: number;
  serial: number;
  elapsed: number;
  remaining: number | null;
  question?: { text: string; unit: string };
  myGuess?: number | null;
  reveal?: { answer: number; rows: { id: string; guess: number | null }[]; winner: Winner | null };
  /** Vinnarna hittills, i turordning. I fasen `pick` är den sista den som hämtar klapp nu. */
  order: Winner[];
}

export function viewFor(game: Game, me: string, now: number): View {
  const s = game.state;
  const v: View = {
    code: s.code, phase: s.phase, practice: s.practice, me, settings: s.settings, timed: game.seconds !== null,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, style: p.style, local: p.local, connected: p.connected || p.id === HOST, answered: game.isLocked(p.id), out: game.isOut(p.id),
    })),
    round: Math.min(s.players.length, s.order.length + (s.phase === 'pick' || s.phase === 'done' ? 0 : 1)), total: s.players.length, order: s.order, serial: s.serial,
    elapsed: now - s.phaseStart,
    remaining: s.deadline === null ? null : Math.max(0, s.deadline - now),
  };
  if (s.phase === 'question' || s.phase === 'reveal') {
    const q = game.question();
    v.question = { text: q.text, unit: q.unit };
    if (s.phase === 'question') v.myGuess = s.guesses[me] ?? s.drafts[me] ?? null;
    else v.reveal = { answer: q.answer, rows: Object.entries(s.guesses).map(([id, guess]) => ({ id, guess })), winner: s.winner };
  }
  return v;
}
