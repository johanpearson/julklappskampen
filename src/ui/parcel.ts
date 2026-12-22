import type { ViewPlayer } from '../game/view';
import { h } from './dom';

export const STYLES = 20;

/** Spelarens egna lilla paket. Mönstret är samma genom hela spelet. */
export function parcel(style: number, cls = '') {
  return h('span', { class: `parcel p${style % STYLES} ${cls}`, 'aria-hidden': 'true' });
}

export function playerTag(p: ViewPlayer, ...extra: (Node | string | false)[]) {
  return h('div', { class: 'tag' + (p.connected ? '' : ' away'), 'data-id': p.id }, parcel(p.style), h('span', { class: 'tag-name' }, p.name), ...extra);
}
