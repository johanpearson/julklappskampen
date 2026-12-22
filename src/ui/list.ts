import { buzz } from '../fx/device';
import { sfx } from '../fx/sound';
import type { View } from '../game/view';
import { btn, confirmBtn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

export function listScreen(ctx: Ctx, first: View): Screen {
  const { host } = ctx;
  const place = first.finale!.order.findIndex((o) => o.id === first.me) + 1;
  const now = h('p', { class: 'now title', 'aria-live': 'polite' });
  let turn = '';
  const rows = h('ol', { class: 'order' });
  return {
    el: h('main', { class: 'screen list' + (host ? '' : ' guest-view') },
      h('header', { class: 'my-place' }, h('p', {}, 'Du väljer som nummer'), h('strong', {}, String(place))),
      now,
      host ? h('p', { class: 'muted center' }, 'Tryck på ett namn när klappen är vald.') : null,
      rows,
      host ? btn('Ny omgång med samma spelare', () => host.reset(), 'btn second') : null,
      confirmBtn(host ? 'Avsluta spelet' : 'Lämna spelet', 'Säker? Tryck igen', ctx.leave)),
    update(v) {
      const picked = v.picked ?? [];
      const order = v.finale!.order;
      const cur = order.find((o) => !picked.includes(o.id));
      const nameOf = (id: string) => v.players.find((p) => p.id === id)?.name ?? '';
      if (cur && cur.id !== turn) { if (cur.id === v.me) { sfx.myTurn(); buzz([120, 80, 200]); } turn = cur.id; }
      now.classList.toggle('mine', cur?.id === v.me);
      now.textContent = !cur ? 'Alla har valt. God jul!' : cur.id === v.me ? 'Nu är det din tur!' : `Nu väljer ${nameOf(cur.id)}`;
      rows.replaceChildren(...order.map((o, i) => {
        const p = v.players.find((x) => x.id === o.id);
        const done = picked.includes(o.id);
        const inner = [
          h('span', { class: 'n' }, String(i + 1)), parcel(p?.style ?? 0), h('span', { class: 'who' }, nameOf(o.id), o.lottery && h('small', {}, 'lotten avgjorde')),
          h('span', { class: 'pts' }, `${o.points} p`), h('span', { class: 'check', 'aria-hidden': 'true' }, done ? '✓' : ''),
        ];
        const cls = 'order-row' + (done ? ' done' : '') + (o === cur ? ' current' : '') + (o.id === v.me ? ' me' : '');
        return h('li', {}, host
          ? h('button', { type: 'button', class: cls, 'aria-pressed': done ? 'true' : 'false', onclick: () => host.togglePicked(o.id) }, ...inner)
          : h('div', { class: cls }, ...inner));
      }));
    },
  };
}
