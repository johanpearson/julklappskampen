import type { View } from '../game/view';

export type Status =
  | { kind: 'connecting' | 'ok' }
  | { kind: 'lost'; text: string }
  /** Går inte att fortsätta: visas på startsidan. */
  | { kind: 'fatal'; text: string }
  | { kind: 'ask'; name: string };

export abstract class Session {
  view: View | null = null;
  status: Status = { kind: 'connecting' };
  private listeners = new Set<() => void>();

  subscribe(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  protected emit() { for (const fn of [...this.listeners]) fn(); }
  protected setStatus(s: Status) { this.status = s; this.emit(); }

  abstract draft(seat: string, value: number | null): void;
  abstract lock(seat: string, value: number): void;
  /** Vinnaren meddelar att klappen är vald. */
  abstract picked(): void;
  /** Lämnar spelet och släpper anslutningen. */
  abstract leave(): void;
}
