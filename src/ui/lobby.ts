import { sfx } from '../fx/sound';
import type { View } from '../game/view';
import { HOST, MAX_PLAYERS } from '../game/state';
import { joinUrl } from '../net/protocol';
import { drop, load, save } from '../net/storage';
import { wifiPayload, type Wifi } from '../net/wifi';
import { btn, confirmBtn, h } from './dom';
import { playerTag } from './parcel';
import { qrSvg } from './qr';
import type { Ctx, Screen } from './screen';

export function lobbyScreen(ctx: Ctx, first: View): Screen {
  const { host } = ctx;
  const list = h('div', { class: 'tags', 'aria-live': 'polite' });
  const tags = new Map<string, HTMLElement>();
  const heading = h('h2', { class: 'count-title' });

  let firstDraw = true;
  function players(v: View) {
    for (const [id, el] of tags) if (!v.players.some((p) => p.id === id)) { el.remove(); tags.delete(id); }
    for (const p of v.players) {
      const old = tags.get(p.id);
      if (old) { old.classList.toggle('away', !p.connected); continue; }
      const el = playerTag(p,
        p.id === v.me && h('small', {}, 'du'),
        p.local && h('small', {}, 'utan mobil'),
        !!host && p.id !== HOST && confirmBtn('×', 'Ta bort?', () => host.remove(p.id), 'x'),
      );
      el.querySelector('.x')?.setAttribute('aria-label', `Ta bort ${p.name}`);
      tags.set(p.id, el);
      list.append(el);
      if (!firstDraw) sfx.join();
      el.classList.add('land');
      el.style.setProperty('--tilt', `${((tags.size * 37) % 7) - 3}deg`);
    }
    firstDraw = false;
    heading.textContent = v.players.length === 1 ? 'Väntar på spelare' : `${v.players.length} spelare är med`;
  }

  if (!host) {
    const info = h('p', { class: 'muted center' });
    return {
      el: h('main', { class: 'screen lobby guest' },
        h('div', { class: 'grow center-col' },
          h('h1', { class: 'title' }, 'Du är med!'),
          h('p', { class: 'lead' }, 'Spelet startar när spelledaren trycker på knappen.'),
          info,
        ),
        heading, list,
        confirmBtn('Lämna spelet', 'Säker? Tryck igen', ctx.leave),
      ),
      update(v) {
        players(v);
        info.textContent = `${v.total || v.settings.count} ${v.settings.count === 1 ? 'fråga' : 'frågor'}, ${v.timed ? `${v.settings.seconds} sekunder per fråga` : 'ingen tidsgräns'}`;
      },
    };
  }

  // --- Spelledarens lobby ---
  let wifi = load<Wifi | null>('wifi', null);
  let step: 1 | 2 = wifi ? 1 : 2;
  let shown = '';
  const poster = h('section', { class: 'poster' });

  function drawPoster(code: string) {
    const key = `${code}${step}${wifi?.ssid}${wifi?.password}`;
    if (key === shown) return;
    shown = key;
    const url = joinUrl(code);
    const showStep = (n: 1 | 2) => () => { step = n; drawPoster(code); };
    poster.replaceChildren(...[
      wifi ? h('div', { class: 'steps', role: 'group', 'aria-label': 'Välj QR-kod' },
        btn('1. Anslut till wifi', showStep(1), 'step', { 'aria-pressed': step === 1 }),
        btn('2. Gå med i spelet', showStep(2), 'step', { 'aria-pressed': step === 2 }),
      ) : h('p', { class: 'poster-title' }, 'Skanna och gå med'),
      h('div', { class: 'qr' }, step === 1 && wifi
        ? qrSvg(wifiPayload(wifi), 'QR-kod för wifi')
        : qrSvg(url, 'QR-kod för att gå med i spelet')),
      ...(step === 1 && wifi
        ? [h('p', { class: 'poster-hint' }, 'Redan på wifi? Hoppa till steg 2.'), btn('Visa steg 2', showStep(2), 'btn second small')]
        : [h('p', { class: 'room' }, h('small', {}, 'Rumskod '), h('strong', { 'data-testid': 'code' }, code)),
          h('p', { class: 'poster-hint url' }, url.replace(/^https?:\/\//, '').replace(/#.*/, ''))]),
    ]);
  }

  const start = btn('Starta spelet', () => { if (!host.start()) startHint.textContent = 'Ni behöver vara minst två spelare.'; }, 'btn main big');
  const startHint = h('p', { class: 'muted center' });

  // Spelare utan mobil
  const localName = h('input', { class: 'field', maxlength: 16, placeholder: 'Namn', 'aria-label': 'Namn på spelare utan mobil', autocapitalize: 'words' });
  const localForm = h('form', {
    class: 'row', onsubmit: (e: Event) => {
      e.preventDefault();
      if (!localName.value.trim()) return localName.focus();
      host.addLocal(localName.value);
      localName.value = '';
    },
  }, localName, h('button', { class: 'btn second small' }, 'Lägg till'));
  const locals = h('details', { class: 'panel' }, h('summary', {}, 'Lägg till spelare utan mobil'),
    h('p', { class: 'muted' }, 'De gissar på din mobil. Då finns ingen tidsgräns.'), localForm);

  // Inställningar
  const minus = btn('−', () => host.settings({ count: Math.max(1, cur.settings.count - 1) }), 'round', { 'aria-label': 'Färre frågor' });
  const plus = btn('+', () => host.settings({ count: Math.min(10, cur.settings.count + 1) }), 'round', { 'aria-label': 'Fler frågor' });
  const count = h('output', { class: 'big-num' });
  const times = ([[15, '15 s'], [30, '30 s'], [60, '60 s'], [null, 'Ingen']] as const).map(([sec, label]) =>
    ({ sec, el: btn(label, () => host.settings({ seconds: sec }), 'seg') }));
  const practice = h('input', { type: 'checkbox', role: 'switch', id: 'practice', class: 'switch', onchange: () => host.practice(practice.checked) });
  const timeNote = h('p', { class: 'muted' }, 'Tidsgränsen är avstängd när någon spelar utan mobil.');
  const summary = h('summary', {});
  const settings = h('details', { class: 'panel' }, summary,
    h('div', { class: 'setting' }, h('span', {}, 'Antal frågor'), h('div', { class: 'stepper' }, minus, count, plus)),
    h('div', { class: 'setting col' }, h('span', {}, 'Tid per fråga'), h('div', { class: 'segs', role: 'group', 'aria-label': 'Tid per fråga' }, ...times.map((t) => t.el))),
    timeNote,
    h('label', { class: 'setting', for: 'practice' }, h('span', {}, 'Provläge', h('small', {}, 'Låtsasfrågor. De riktiga sparas.')), practice),
  );

  // Wifi-hjälp
  const ssid = h('input', { id: 'ssid', class: 'field', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 32 });
  const pass = h('input', { id: 'wpass', class: 'field', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 63 });
  ssid.value = wifi?.ssid ?? '';
  pass.value = wifi?.password ?? '';
  const wifiPanel = h('details', { class: 'panel' }, h('summary', {}, 'Wifi-hjälp för gästerna'),
    h('form', {
      class: 'stack', onsubmit: (e: Event) => {
        e.preventDefault();
        wifi = ssid.value ? { ssid: ssid.value, password: pass.value } : null;
        if (wifi) save('wifi', wifi); else drop('wifi');
        step = wifi ? 1 : 2;
        drawPoster(cur.code);
        wifiPanel.open = false;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
      h('label', { for: 'ssid', class: 'label' }, 'Wifi-namn'), ssid,
      h('label', { for: 'wpass', class: 'label' }, 'Lösenord'), pass,
      h('p', { class: 'muted' }, 'Sparas bara på den här mobilen. Den som skannar wifi-koden kan se lösenordet.'),
      h('button', { class: 'btn second small' }, 'Visa wifi-koden'),
      btn('Ta bort uppgifterna', () => { ssid.value = pass.value = ''; wifi = null; drop('wifi'); step = 2; drawPoster(cur.code); wifiPanel.open = false; }, 'btn quiet small'),
    ));

  let cur = first;
  return {
    el: h('main', { class: 'screen lobby' }, poster, heading, list,
      h('div', { class: 'start-bar' }, start, startHint),
      locals, settings, wifiPanel,
      confirmBtn('Avsluta spelet', 'Säker? Tryck igen', ctx.leave)),
    update(v) {
      cur = v;
      players(v);
      drawPoster(v.code);
      const s = v.settings;
      count.textContent = String(s.count);
      minus.disabled = s.count <= 1;
      plus.disabled = s.count >= 10;
      for (const t of times) { t.el.setAttribute('aria-pressed', String(v.timed ? t.sec === s.seconds : t.sec === null)); t.el.disabled = v.players.some((p) => p.local); }
      timeNote.hidden = !v.players.some((p) => p.local);
      practice.checked = v.practice;
      start.classList.toggle('waiting', v.players.length < 2);
      if (v.players.length > 1) startHint.textContent = '';
      localForm.hidden = v.players.length >= MAX_PLAYERS;
      summary.textContent = `Inställningar: ${s.count} ${s.count === 1 ? 'fråga' : 'frågor'}, ${v.timed ? `${s.seconds} sekunder` : 'ingen tidsgräns'}`;
    },
  };
}
