import { burst } from '../fx/confetti';
import { buzz } from '../fx/device';
import { animate, reduced } from '../fx/motion';
import { sfx } from '../fx/sound';
import type { View } from '../game/view';
import { btn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

const BOW = `<svg viewBox="0 0 120 60"><path class="loop l" d="M60 46C30 50 2 38 8 16s44-8 52 30z"/><path class="loop r" d="M60 46c30 4 58-8 52-30S68 8 60 46z"/><circle cx="60" cy="44" r="10"/></svg>`;

/** Så länge tar det innan paketet öppnas. */
const POP = 1250;

/** Vinnaren öppnar paketet och hämtar sin klapp. Fasen väntar tills någon säger att klappen är vald. */
export function pickScreen(ctx: Ctx, v: View): Screen {
  const { order } = v;
  const place = order.length;
  const { id } = order[place - 1];
  const mine = id === v.me;
  const last = place >= v.players.length;
  const winner = v.players.find((p) => p.id === id);
  const late = v.elapsed > POP || reduced();
  const running: Animation[] = [];
  const timers: number[] = [];

  const bow = h('div', { class: 'bow' });
  bow.innerHTML = BOW;
  const string = h('i', { class: 'string' });
  const lid = h('div', { class: 'lid' }, bow);
  const box = h('div', { class: 'box' }, h('div', { class: 'box-body' }, string), lid);
  const result = h('div', { class: 'result' + (mine ? ' mine' : ''), 'aria-live': 'polite' },
    h('strong', { class: 'place-num' }, String(place)),
    h('p', { class: 'place-who' }, ...(mine
      ? [h('b', {}, last ? 'Sista klappen är din!' : 'Du vann!'), last ? 'Den har väntat på dig hela tiden.' : 'Gå och välj din klapp.']
      : [h('b', {}, winner?.name ?? ''), last ? ' får den sista klappen' : ' vann och väljer klapp'])));
  const stage = h('div', { class: 'stage' }, h('div', { class: 'beam' }), result, box);
  const lane = h('ol', { class: 'lane', 'aria-label': 'Har fått klapp' }, ...order.slice(0, -1).map((o, i) => {
    const p = v.players.find((x) => x.id === o.id);
    return h('li', { class: o.id === v.me ? 'me' : '' }, h('b', {}, String(i + 1)), parcel(p?.style ?? 0), p?.name ?? '');
  }));

  // Både vinnaren och spelledaren kan gå vidare.
  const go = ctx.host || mine
    ? btn(mine ? 'Jag har valt!' : 'Klappen är vald', () => { go!.disabled = true; ctx.session.picked(); window.setTimeout(() => { go!.disabled = false; }, 3000); }, 'btn main big')
    : null;

  const run = (el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => { const a = animate(el, frames, { fill: 'both', ...opts }); if (a) running.push(a); };
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const side = place % 2 ? 1 : -1;

  if (late) {
    lid.hidden = string.hidden = true;
    result.classList.add('on');
  } else {
    run(box, [{ transform: 'translateY(-80vh) rotate(-12deg)' }, { transform: 'translateY(0) rotate(2deg) scale(1.08,.86)', offset: .7 }, { transform: 'none' }], { duration: 420, easing: 'ease-in', fill: 'none' });
    // Paketet skakar allt hårdare
    const shake = Array.from({ length: 13 }, (_, i) => ({ transform: i === 12 ? 'none' : `translateX(${(i % 2 ? 1 : -1) * (2 + i)}px) rotate(${(i % 2 ? 1 : -1) * (.6 + i * .35)}deg)` }));
    run(box, shake, { duration: 640, delay: 420, fill: 'none' });
    later(sfx.shake, 420);
    // Snöret lossnar
    run(bow, [{ transform: 'translateX(-50%)' }, { transform: 'translateX(-50%) scale(1.15,.7)', offset: .4 }, { transform: 'translateX(-50%) translateY(34px) scale(.2,.1)', opacity: 0 }], { duration: 280, delay: POP - 280 });
    run(string, [{ transform: 'none', opacity: 1 }, { transform: 'scaleX(3) translateY(20px)', opacity: 0 }], { duration: 280, delay: POP - 220 });
    // Locket flyger och placeringen skjuter ut
    run(lid, [{ transform: 'none' }, { transform: `translate(${side * 34}vw,-52vh) rotate(${side * 150}deg)`, opacity: 1, offset: .8 }, { transform: `translate(${side * 40}vw,-60vh) rotate(${side * 190}deg)`, opacity: 0 }], { duration: 700, delay: POP, easing: 'cubic-bezier(.2,.7,.5,1)' });
    run(result, [{ transform: 'translateY(46%) scale(.1)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: 'translateY(-7%) scale(1.12)', opacity: 1, offset: .6 }, { transform: 'none', opacity: 1 }], { duration: 620, delay: POP, easing: 'cubic-bezier(.2,.8,.3,1)' });
    run(box, [{ transform: 'none' }, { transform: 'scale(1.12,.82)', offset: .3 }, { transform: 'none' }], { duration: 260, delay: POP, fill: 'none' });
    later(() => {
      result.classList.add('on');
      const r = box.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + 10, mine ? 130 : 70, mine ? 1.25 : 1);
      sfx.pop();
      if (mine) { sfx.myTurn(); buzz([90, 60, 90, 60, 220]); }
    }, POP);
  }

  return {
    el: h('main', { class: 'screen finale' }, stage, lane, go),
    destroy() { timers.forEach(clearTimeout); running.forEach((a) => a.cancel()); },
  };
}
