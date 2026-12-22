import { formatNumber } from '../game/number';
import type { View } from '../game/view';
import { btn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

export function revealScreen(ctx: Ctx, v: View): Screen {
  const { answer, rows } = v.reveal!;
  const unit = v.question!.unit;
  const player = (id: string) => v.players.find((p) => p.id === id)!;
  const best = Math.max(1, ...rows.map((r) => r.points));

  type Item = { value: number; row: (typeof rows)[number] | null };
  const items: Item[] = [
    ...rows.filter((r) => r.guess !== null).map((r) => ({ value: r.guess!, row: r })),
    { value: answer, row: null },
  ].sort((a, b) => a.value - b.value || (a.row ? 1 : -1));
  // Raderna får växa med avståndet mellan talen, dämpat så att en vild gissning inte trycker ihop resten.
  const gaps = items.map((it, i) => (i ? Math.sqrt(it.value - items[i - 1].value) : 0));
  const sum = gaps.reduce((a, b) => a + b, 0) || 1;

  const line = h('div', { class: 'line' }, ...items.flatMap((it, i) => {
    const gap = i ? [h('i', { class: 'gap', style: `flex-grow:${(gaps[i] / sum).toFixed(4)}` })] : [];
    if (!it.row) return [...gap, h('div', { class: 'answer', 'data-testid': 'answer' }, h('small', {}, 'Rätt svar'), h('strong', {}, formatNumber(answer)), h('span', {}, unit))];
    const p = player(it.row.id);
    return [...gap, h('div', { class: 'guess-row' + (it.row.points === best ? ' winner' : '') + (p.id === v.me ? ' me' : '') },
      h('span', { class: 'val' }, formatNumber(it.value)), h('i', { class: 'dot' }), parcel(p.style), h('span', { class: 'who' }, p.name), h('b', { class: 'pts' }, `+${it.row.points}`))];
  }));
  const silent = rows.filter((r) => r.guess === null).map((r) => player(r.id).name);

  return {
    el: h('main', { class: 'screen reveal' + (items.length > 9 ? ' dense' : '') },
      h('p', { class: 'reveal-q' }, v.question!.text), line,
      silent.length ? h('p', { class: 'muted center' }, `Inget svar: ${silent.join(', ')}`) : null,
      ctx.host ? btn(v.round + 1 < v.total ? 'Nästa fråga' : 'Till finalen', () => ctx.host!.next('reveal', v.serial), 'btn second') : null),
  };
}
