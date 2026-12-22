import type { Game, Phase, Settings } from './state';
import { finaleStep, HOST } from './state';

export interface ViewPlayer {
  id: string;
  name: string;
  style: number;
  local: boolean;
  connected: boolean;
  answered: boolean;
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
  round: number;
  total: number;
  serial: number;
  elapsed: number;
  remaining: number | null;
  question?: { text: string; unit: string };
  myGuess?: number | null;
  reveal?: { answer: number; rows: { id: string; guess: number | null; points: number }[] };
  finale?: { order: { id: string; points: number; lottery: boolean }[]; step: number };
  picked?: string[];
}

export function viewFor(game: Game, me: string, now: number): View {
  const s = game.state;
  const v: View = {
    code: s.code, phase: s.phase, practice: s.practice, me, settings: s.settings, timed: game.seconds !== null,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, style: p.style, local: p.local, connected: p.connected || p.id === HOST, answered: game.isLocked(p.id),
    })),
    round: s.round, total: s.questionIds.length, serial: s.serial,
    elapsed: now - s.phaseStart,
    remaining: s.deadline === null ? null : Math.max(0, s.deadline - now),
  };
  if (s.phase === 'question' || s.phase === 'reveal') {
    const q = game.question();
    v.question = { text: q.text, unit: q.unit };
    if (s.phase === 'question') v.myGuess = s.guesses[s.round][me] ?? s.drafts[me] ?? null;
    else v.reveal = { answer: q.answer, rows: game.rows(s.round).map(({ id, guess, points }) => ({ id, guess, points })) };
  }
  if (s.phase === 'finale' || s.phase === 'list') {
    v.finale = { order: s.order.map(({ id, points, lottery }) => ({ id, points, lottery })), step: finaleStep(s.order.length) };
    v.picked = s.picked;
  }
  return v;
}
