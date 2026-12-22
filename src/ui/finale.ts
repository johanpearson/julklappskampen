import { burst } from '../fx/confetti';
import { buzz } from '../fx/device';
import { animate, reduced } from '../fx/motion';
import { sfx } from '../fx/sound';
import { FINALE_INTRO_MS } from '../game/state';
import type { View } from '../game/view';
import { btn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

const BOW = `<svg viewBox="0 0 120 60"><path class="loop l" d="M60 46C30 50 2 38 8 16s44-8 52 30z"/><path class="loop r" d="M60 46c30 4 58-8 52-30S68 8 60 46z"/><circle cx="60" cy="44" r="10"/></svg>`;

export function finaleScreen(ctx: Ctx, v: View): Screen {
  const { order, step } = v.finale!;
  const player = (id: string) => v.players.find((p) => p.id === id);
  const began = Date.now() - v.elapsed;
  const running: Animation[] = [];
  const timers: number[] = [];
  let shown = -1;

  const bow = h('div', { class: 'bow' });
  bow.innerHTML = BOW;
  const string = h('i', { class: 'string' });
  const lid = h('div', { class: 'lid' }, bow);
  const box = h('div', { class: 'box' }, h('div', { class: 'box-body' }, string), lid);
  const num = h('strong', { class: 'place-num' });
  const who = h('p', { class: 'place-who' });
  const result = h('div', { class: 'result', 'aria-live': 'polite' }, num, who);
  const title = h('h1', { class: 'finale-title' }, 'Dags att öppna!');
  const stage = h('div', { class: 'stage' }, h('div', { class: 'beam' }), result, box);
  const lane = h('ol', { class: 'lane' });

  const run = (el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => { const a = animate(el, frames, { fill: 'both', ...opts }); if (a) running.push(a); };
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));

  function wrapUp() { running.splice(0).forEach((a) => a.cancel()); result.classList.remove('on', 'mine'); }

  function chip(k: number) {
    const place = order.length - k;
    const o = order[place - 1];
    lane.prepend(h('li', { class: o.id === v.me ? 'me' : '' }, h('b', {}, String(place)), parcel(player(o.id)?.style ?? 0), player(o.id)?.name ?? ''));
  }

  function open(k: number) {
    const place = order.length - k;
    const o = order[place - 1];
    const mine = o.id === v.me;
    wrapUp();
    title.classList.add('gone');
    const T = step;
    const pop = T * .46;
    num.textContent = String(place);
    who.replaceChildren(...(mine ? ['Du väljer som ', h('b', {}, `nummer ${place}`)] : [h('b', {}, player(o.id)?.name ?? ''), ` väljer som nummer ${place}`]));
    if (k) run(box, [{ transform: 'translateY(-60vh) rotate(-8deg)' }, { transform: 'translateY(0) rotate(2deg) scale(1.06,.9)', offset: .75 }, { transform: 'none' }], { duration: T * .16, easing: 'ease-in', fill: 'none' });
    // Paketet skakar allt hårdare
    const shake = Array.from({ length: 13 }, (_, i) => ({ transform: i === 12 ? 'none' : `translateX(${(i % 2 ? 1 : -1) * (2 + i)}px) rotate(${(i % 2 ? 1 : -1) * (.6 + i * .35)}deg)` }));
    run(box, shake, { duration: T * .24, delay: T * .16, fill: 'none' });
    later(sfx.shake, T * .16);
    // Snöret lossnar
    run(bow, [{ transform: 'translateX(-50%)' }, { transform: 'translateX(-50%) scale(1.15,.7)', offset: .4 }, { transform: 'translateX(-50%) translateY(34px) scale(.2,.1)', opacity: 0 }], { duration: T * .1, delay: pop - T * .1 });
    run(string, [{ transform: 'none', opacity: 1 }, { transform: 'scaleX(3) translateY(20px)', opacity: 0 }], { duration: T * .1, delay: pop - T * .08 });
    // Locket flyger
    run(lid, [{ transform: 'none' }, { transform: `translate(${k % 2 ? 34 : -34}vw,-52vh) rotate(${k % 2 ? 150 : -150}deg)`, opacity: 1, offset: .8 }, { transform: `translate(${k % 2 ? 40 : -40}vw,-60vh) rotate(${k % 2 ? 190 : -190}deg)`, opacity: 0 }], { duration: Math.min(700, T * .4), delay: pop, easing: 'cubic-bezier(.2,.7,.5,1)' });
    run(result, [{ transform: 'translateY(46%) scale(.1)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: 'translateY(-7%) scale(1.12)', opacity: 1, offset: .6 }, { transform: 'none', opacity: 1 }], { duration: Math.min(620, T * .34), delay: pop, easing: 'cubic-bezier(.2,.8,.3,1)' });
    run(box, [{ transform: 'none' }, { transform: 'scale(1.12,.82)', offset: .3 }, { transform: 'none' }], { duration: 260, delay: pop, fill: 'none' });
    later(() => {
      result.classList.add('on');
      result.classList.toggle('mine', mine);
      const r = box.getBoundingClientRect();
      const last = place === 1;
      burst(r.left + r.width / 2, r.top + 10, mine || last ? 130 : 45, mine || last ? 1.25 : .9);
      sfx.pop();
      if (last) later(sfx.fanfare, 200);
      if (mine) { sfx.myTurn(); buzz([90, 60, 90, 60, 220]); }
      chip(k);
    }, reduced() ? 0 : pop);
  }

  const timer = window.setInterval(() => {
    const k = Math.min(order.length - 1, Math.floor((Date.now() - began - FINALE_INTRO_MS) / step));
    if (k < 0 || k === shown) return;
    // Kom tillbaka mitt i finalen: fyll på det som redan visats.
    for (let i = shown + 1; i < k; i++) if (lane.children.length <= i) chip(i);
    shown = k;
    open(k);
  }, 60);

  run(box, [{ transform: 'translateY(-90vh) rotate(-14deg)' }, { transform: 'translateY(0) rotate(3deg) scale(1.1,.84)', offset: .55 }, { transform: 'translateY(-34px) rotate(-2deg)', offset: .75 }, { transform: 'none' }], { duration: 900, easing: 'ease-in' });
  later(sfx.drum, 300);

  return {
    el: h('main', { class: 'screen finale' }, title, stage, lane,
      ctx.host ? btn('Hoppa över', () => ctx.host!.next('finale', v.serial), 'btn quiet') : null),
    destroy() { clearInterval(timer); timers.forEach(clearTimeout); running.forEach((a) => a.cancel()); },
  };
}
