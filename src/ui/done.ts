import { burst } from '../fx/confetti';
import { sfx } from '../fx/sound';
import type { View } from '../game/view';
import { btn, confirmBtn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

export function doneScreen(ctx: Ctx, v: View): Screen {
  const { host } = ctx;
  const place = v.order.findIndex((o) => o.id === v.me) + 1;
  const timer = window.setTimeout(() => {
    if (v.elapsed > 3000) return;
    sfx.fanfare();
    burst(innerWidth / 2, innerHeight * .6, 130, 1.25);
  }, 250);
  return {
    el: h('main', { class: 'screen list' },
      h('p', { class: 'now title' }, 'Alla har fått sin klapp. God jul!'),
      place ? h('header', { class: 'my-place' }, h('p', {}, 'Du valde som nummer'), h('strong', {}, String(place))) : null,
      h('ol', { class: 'order' }, ...v.order.map((o, i) => {
        const p = v.players.find((x) => x.id === o.id);
        return h('li', { class: 'order-row' + (o.id === v.me ? ' current' : '') },
          h('span', { class: 'n' }, String(i + 1)), parcel(p?.style ?? 0), h('span', { class: 'who' }, p?.name ?? '', o.tie && h('small', {}, o.tie === 'speed' ? 'snabbast' : 'lotten avgjorde')));
      })),
      host ? btn('Spela igen med samma spelare', () => host.reset(), 'btn second') : null,
      confirmBtn(host ? 'Avsluta spelet' : 'Lämna spelet', 'Säker? Tryck igen', ctx.leave)),
    destroy() { clearTimeout(timer); },
  };
}
