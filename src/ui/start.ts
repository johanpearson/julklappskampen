import { cleanCode, CODE_LENGTH, validCode } from '../net/protocol';
import { load } from '../net/storage';
import { btn, h } from './dom';
import type { Screen } from './screen';

interface Opts {
  code: string | null;
  saved: string | null;
  error: string | null;
  create: (name: string, practice: boolean) => void;
  join: (name: string, code: string) => void;
  resume: () => void;
  forget: () => void;
}

export function startScreen(o: Opts): Screen {
  const err = h('p', { class: 'error', role: 'alert' }, o.error ?? '');
  const name = h('input', {
    id: 'name', class: 'field', maxlength: 16, autocomplete: 'given-name', autocapitalize: 'words', enterkeyhint: 'go', placeholder: 'Ditt namn',
  });
  name.value = load('name', '');
  const withName = (fn: (n: string) => void) => () => {
    const n = name.value.trim();
    if (!n) { err.textContent = 'Skriv ditt namn först.'; name.focus(); return; }
    fn(n);
  };
  const code = h('input', {
    id: 'code', class: 'field code-field', maxlength: CODE_LENGTH + 2, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    enterkeyhint: 'go', placeholder: 'KOD', oninput: () => { code.value = cleanCode(code.value); },
  });
  const goCode = withName((n) => {
    if (!validCode(code.value)) { err.textContent = `Koden är ${CODE_LENGTH} bokstäver och står på spelledarens mobil.`; code.focus(); return; }
    o.join(n, code.value);
  });
  const actions = h('div', { class: 'stack' });
  const form = h('form', {
    class: 'stack', novalidate: true,
    onsubmit: (e: Event) => { e.preventDefault(); (actions.querySelector('.btn.main') as HTMLElement | null)?.click(); },
  }, h('label', { for: 'name', class: 'label' }, 'Vad heter du?'), name, actions, err);

  function menu() {
    actions.replaceChildren(
      btn('Skapa spel', withName((n) => o.create(n, false)), 'btn main'),
      btn('Gå med', () => { joinForm(); code.focus(); }, 'btn second'),
      btn('Prova i provläge med låtsasfrågor', withName((n) => o.create(n, true)), 'btn quiet'),
    );
  }
  function joinForm() {
    actions.replaceChildren(
      h('label', { for: 'code', class: 'label' }, 'Rumskod'), code,
      btn('Gå med i spelet', goCode, 'btn main'),
      btn('Tillbaka', menu, 'btn quiet'),
    );
  }
  function invited(c: string) {
    actions.replaceChildren(
      btn('Gå med i spelet', withName((n) => o.join(n, c)), 'btn main big'),
      btn(`Inte rum ${c}? Till startsidan`, () => { o.forget(); menu(); }, 'btn quiet'),
    );
  }
  if (o.code) invited(o.code); else menu();

  return {
    el: h('main', { class: 'screen start' },
      h('header', { class: 'sign' },
        h('h1', { class: 'logo' }, h('span', {}, 'Julklapps'), h('span', {}, 'kampen')),
      ),
      h('p', { class: 'lead' }, 'Gissa närmast. Välj klapp först.'),
      o.saved && !o.code ? h('div', { class: 'resume' }, btn(`Fortsätt spelet ${o.saved}`, o.resume, 'btn second')) : null,
      form,
    ),
  };
}
