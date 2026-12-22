import { buzz } from '../fx/device';
import { reduced } from '../fx/motion';
import { sfx } from '../fx/sound';
import { formatNumber } from '../game/number';
import type { View } from '../game/view';
import { btn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

export function revealScreen(ctx: Ctx, v: View): Screen {
  const { answer, rows, winner } = v.reveal!;
  const unit = v.question!.unit;
  const player = (id: string) => v.players.find((p) => p.id === id)!;

  type Item = { value: number; row: (typeof rows)[number] | null };
  const items: Item[] = [
    ...rows.filter((r) => r.guess !== null).map((r) => ({ value: r.guess!, row: r })),
    { value: answer, row: null },
  ].sort((a, b) => a.value - b.value || (a.row ? 1 : -1));
  // Raderna får växa med avståndet mellan talen, dämpat så att en vild gissning inte trycker ihop resten.
  const gaps = items.map((it, i) => (i ? Math.sqrt(it.value - items[i - 1].value) : 0));
  const sum = gaps.reduce((a, b) => a + b, 0) || 1;

  // Tidslinje: gissningarna flyger in, trumvirvel, svaret slår ner, vinnaren lyses upp.
  const flyFrom = 450;
  const each = Math.min(260, 1700 / rows.length);
  const slamAt = 3000;
  const flyOrder = items.filter((i) => i.row).map((_, i, a) => (i * 7 + 3) % a.length);
  const unique = new Set(flyOrder).size === flyOrder.length;
  let n = 0;
  const line = h('div', { class: 'line' }, ...items.flatMap((it, i) => {
    const gap = i ? [h('i', { class: 'gap', style: `flex-grow:${(gaps[i] / sum).toFixed(4)}` })] : [];
    if (!it.row) return [...gap, h('div', { class: 'answer', 'data-testid': 'answer' }, h('small', {}, 'Rätt svar'), h('strong', {}, formatNumber(answer)), h('span', {}, unit))];
    const p = player(it.row.id);
    const k = unique ? flyOrder[n] : n;
    n++;
    return [...gap, h('div', { class: 'guess-row' + (it.row.id === winner?.id ? ' winner' : '') + (p.id === v.me ? ' me' : ''), style: `--d:${Math.round(flyFrom + k * each)}ms;--from:${k % 2 ? 110 : -110}vw` },
      h('span', { class: 'val' }, formatNumber(it.value)), h('i', { class: 'dot' }), parcel(p.style), h('span', { class: 'who' }, p.name), it.row.id === winner?.id && h('b', { class: 'pts' }, winner.tie === 'speed' ? 'Snabbast!' : winner.tie ? 'Lotten!' : 'Närmast!'))];
  }));
  const silent = rows.filter((r) => r.guess === null).map((r) => player(r.id).name);

  const timers: number[] = [];
  const late = v.elapsed > 1500 || reduced();
  if (!late) {
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, Math.max(0, ms - v.elapsed)));
    for (let i = 0; i < n; i++) at(flyFrom + i * each, sfx.whoosh);
    at(slamAt - 1000, sfx.drum);
    at(slamAt, () => { sfx.slam(); buzz(60); });
    at(slamAt + 650, () => {
      if (winner) sfx.win();
      if (winner?.id === v.me) buzz([50, 50, 120]);
    });
  }

  return {
    destroy() { timers.forEach(clearTimeout); },
    el: h('main', { class: 'screen reveal' + (items.length > 9 ? ' dense' : '') + (late ? ' settled' : '') },
      h('p', { class: 'reveal-q' }, v.question!.text), line,
      winner?.tie ? h('p', { class: 'verdict' }, winner.tie === 'speed' ? `Lika nära! ${player(winner.id).name} låste in snabbast.` : 'Lika nära och lika snabbt! Lotten avgjorde.') : null,
      !winner ? h('p', { class: 'verdict' }, 'Ingen svarade. Då blir det en ny fråga.') : null,
      silent.length ? h('p', { class: 'muted center' }, `Inget svar: ${silent.join(', ')}`) : null,
      ctx.host ? btn(winner ? 'Till klappen' : 'Ny fråga', () => ctx.host!.next('reveal', v.serial), 'btn second') : null),
  };
}
