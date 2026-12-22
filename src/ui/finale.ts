import { FINALE_INTRO_MS } from '../game/state';
import type { View } from '../game/view';
import { btn, h } from './dom';
import type { Ctx, Screen } from './screen';

export function finaleScreen(ctx: Ctx, v: View): Screen {
  const { order, step } = v.finale!;
  const name = (id: string) => v.players.find((p) => p.id === id)?.name ?? '';
  const stage = h('div', { class: 'stage' });
  const began = Date.now() - v.elapsed;
  let shown = -1;
  const timer = window.setInterval(() => {
    const k = Math.min(order.length - 1, Math.floor((Date.now() - began - FINALE_INTRO_MS) / step));
    if (k < 0 || k === shown) return;
    shown = k;
    const place = order.length - k;
    const id = order[place - 1].id;
    stage.replaceChildren(h('strong', { class: 'place-num' }, String(place)),
      h('p', { class: 'title' }, id === v.me ? `Du väljer som nummer ${place}` : name(id)));
  }, 100);
  return {
    el: h('main', { class: 'screen finale' }, h('h1', { class: 'title' }, 'Turordningen'), stage,
      ctx.host ? btn('Hoppa över', () => ctx.host!.next('finale', v.serial), 'btn quiet') : null),
    destroy() { clearInterval(timer); },
  };
}
