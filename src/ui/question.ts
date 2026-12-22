import { buzz } from '../fx/device';
import { animate } from '../fx/motion';
import { sfx } from '../fx/sound';
import { formatNumber, groupTyping, parseGuess } from '../game/number';
import { HOST } from '../game/state';
import type { View } from '../game/view';
import { btn, confirmBtn, h } from './dom';
import { parcel } from './parcel';
import type { Ctx, Screen } from './screen';

export function questionScreen(ctx: Ctx, first: View): Screen {
  const { session, host } = ctx;
  const q = first.question!;
  const duration = (first.settings.seconds ?? 0) * 1000;
  let view = first;
  let endsAt: number | null = null;
  let sentAtEnd = false;
  /** Vems tur det är på den här mobilen, och om rätt person bekräftat att den håller den. */
  let seat = '';
  let confirmed = '';
  let mode = '';

  const secs = h('span', { class: 'secs' });
  const candle = h('div', { class: 'candle' }, h('i', { class: 'halo' }), h('i', { class: 'flame' }), h('i', { class: 'wick' }), h('i', { class: 'wax' }));
  const clock = h('div', { class: 'clock', role: 'timer' }, h('div', { class: 'candle-box' }, candle), h('i', { class: 'holder' }), secs);
  let burning: Animation | null = null;
  let lastSec = -1;
  const answered = h('p', { class: 'answered', 'aria-live': 'polite' });
  const minis = h('div', { class: 'minis' });
  const area = h('section', { class: 'answer-area' });
  const paper = h('article', { class: 'paper' }, h('h1', { class: 'q-text' }, q.text), h('p', { class: 'q-unit' }, 'Svara i ', h('b', {}, q.unit)));

  const tools = host && h('div', { class: 'host-tools' },
    confirmBtn('Byt fråga', 'Säker? Tryck igen', () => { if (!host.swap()) answered.textContent = 'Det gick inte att byta fråga.'; }, 'btn quiet small'),
    confirmBtn('Vänta inte längre', 'Säker? Tryck igen', () => host.closeNow(), 'btn quiet small'),
  );

  function entry(start: number | null) {
    const hint = h('p', { class: 'error', role: 'alert' });
    const input = h('input', {
      id: 'guess', class: 'guess', inputmode: 'none', autocomplete: 'off', 'aria-label': `Din gissning i ${q.unit}`, placeholder: 'Din gissning', enterkeyhint: 'done',
    });
    if (start !== null) input.value = formatNumber(start);
    const lockBtn = h('button', { class: 'btn main lock' }, 'Lås in');
    const who = seat;
    const changed = () => {
      const atEnd = input.selectionStart === input.value.length;
      const v = groupTyping(input.value);
      if (v !== input.value) { input.value = v; if (atEnd) input.setSelectionRange(v.length, v.length); }
      hint.textContent = '';
      input.classList.toggle('long', v.length > 9);
      session.draft(who, parseGuess(v));
    };
    input.addEventListener('input', changed);
    const press = (k: string) => {
      input.value = k === '⌫' ? input.value.replace(/\s/g, '').slice(0, -1) : input.value + (k === ',' && !input.value ? '0,' : k);
      input.setSelectionRange(input.value.length, input.value.length);
      changed();
      sfx.key();
    };
    const pad = h('div', { class: 'pad' }, ...['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map((k) =>
      h('button', {
        type: 'button', class: 'key', 'aria-label': k === '⌫' ? 'Sudda' : k === ',' ? 'Komma' : k,
        // pointerdown ger direkt respons, click täcker tangentbord och skärmläsare
        onpointerdown: (e: PointerEvent) => { e.preventDefault(); press(k); },
        onclick: (e: MouseEvent) => { if (e.detail === 0) press(k); },
      }, k)));
    area.replaceChildren(h('form', {
      class: 'entry', novalidate: true, onsubmit: (e: Event) => {
        e.preventDefault();
        const v = parseGuess(input.value);
        if (v === null) { hint.textContent = 'Skriv en siffra först.'; return; }
        sfx.lock();
        buzz(35);
        session.lock(who, v);
        if (!host) { lockBtn.disabled = true; lockBtn.textContent = 'Skickar …'; pad.inert = input.readOnly = true; }
      },
    }, h('label', { class: 'guess-wrap' }, input, h('span', { class: 'guess-unit' }, q.unit)), hint, pad, lockBtn));
    if (matchMedia('(hover: hover)').matches) input.focus();
  }

  function locked() {
    const mine = view.myGuess;
    area.replaceChildren(h('div', { class: 'locked' },
      h('p', { class: 'title' }, 'Inlåst!'),
      !view.players.some((p) => p.local) || !host ? h('p', { class: 'lead' }, 'Din gissning: ', h('b', {}, `${formatNumber(mine ?? 0)} ${q.unit}`)) : null,
      h('p', { class: 'muted' }, 'Väntar på de andra.')));
  }

  function resting() {
    area.replaceChildren(h('div', { class: 'locked' },
      h('p', { class: 'title' }, 'Du har din klapp!'),
      h('p', { class: 'lead' }, 'Luta dig tillbaka och heja på de andra.')));
  }

  function handover(id: string) {
    const p = view.players.find((x) => x.id === id)!;
    area.replaceChildren(h('div', { class: 'handover' }, parcel(p.style, 'xl'),
      h('p', { class: 'title' }, `Lämna över till ${p.name}`),
      h('p', { class: 'muted' }, 'Alla andra tittar bort.'),
      btn(`Jag är ${p.name}`, () => { confirmed = id; render(); }, 'btn main big')));
  }

  function render() {
    const by = (id: string) => view.players.find((p) => p.id === id);
    const locals = view.players.filter((p) => p.local && !p.out);
    // De som gissar på den här mobilen och är kvar i tävlingen
    const seats = (host ? [HOST, ...locals.map((p) => p.id)] : [view.me]).filter((id) => !by(id)?.out);
    seat = seats.find((id) => !by(id)?.answered) ?? '';
    const next = !seat ? (by(view.me)?.out ? 'resting' : 'locked') : host && locals.length && confirmed !== seat ? 'hand:' + seat : 'entry:' + seat;
    if (next === mode) return;
    mode = next;
    el.classList.toggle('handing', next.startsWith('hand'));
    if (next === 'locked') locked();
    else if (next === 'resting') resting();
    else if (next.startsWith('hand')) handover(seat);
    else entry(seat === view.me ? view.myGuess ?? null : null);
  }

  const el = h('main', { class: 'screen question' },
    h('div', { class: 'q-top' }, h('span', { class: 'pill' }, `Omgång ${first.round} av ${first.total}`), h('div', { class: 'q-count' }, minis, answered)),
    h('div', { class: 'q-mid' }, clock, paper), area, tools || null);

  const timer = window.setInterval(() => {
    if (endsAt === null) return;
    const left = endsAt - Date.now();
    secs.textContent = String(Math.max(0, Math.min(Math.ceil(left / 1000), duration / 1000)));
    const s = Math.ceil(left / 1000);
    if (s !== lastSec) {
      lastSec = s;
      el.classList.toggle('urgent', s <= 10 && s > 0);
      el.classList.toggle('frantic', s <= 5 && s > 0);
      if (s <= 10 && s > 0) { sfx.heart(); if (seat) buzz(s <= 5 ? [35, 90, 35] : 25); }
    }
    // Tiden är ute: skicka det som hunnit skrivas in.
    if (left <= 0 && !sentAtEnd) {
      sentAtEnd = true;
      const input = area.querySelector<HTMLInputElement>('#guess');
      if (input && seat) { session.draft(seat, parseGuess(input.value)); input.readOnly = true; }
    }
  }, 200);

  return {
    el,
    update(v) {
      view = v;
      endsAt = v.remaining === null ? null : Date.now() + v.remaining;
      clock.hidden = endsAt === null;
      if (endsAt !== null && !burning) {
        burning = animate(candle, [{ transform: 'translateY(0)' }, { transform: 'translateY(86%)' }], { duration: Math.max(duration, 1000), fill: 'both' });
      }
      if (burning && v.remaining !== null) burning.currentTime = Math.max(0, duration - v.remaining);
      const left = v.players.filter((p) => !p.out);
      answered.textContent = `${left.filter((p) => p.answered).length} av ${left.length} har svarat`;
      minis.replaceChildren(...left.map((p) => parcel(p.style, 'mini' + (p.answered ? ' done' : ''))));
      render();
    },
    destroy() { clearInterval(timer); burning?.cancel(); },
  };
}
