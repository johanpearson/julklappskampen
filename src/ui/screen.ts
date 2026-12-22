import type { View } from '../game/view';
import type { HostSession } from '../net/host';
import type { Session } from '../net/session';

export interface Ctx {
  session: Session;
  /** Finns bara på spelledarens mobil. */
  host: HostSession | null;
  leave: () => void;
}

export interface Screen {
  el: HTMLElement;
  update?(view: View): void;
  destroy?(): void;
}
