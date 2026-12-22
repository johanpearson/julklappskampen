import '@fontsource/shrikhand/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/fx.css';
import { backdrop, setScene } from './fx/backdrop';
import { keepAwake } from './fx/device';
import { startSnow } from './fx/snow';
import { setShow, sfx, soundOn, toggleSound } from './fx/sound';
import type { View } from './game/view';
import { GuestSession, savedSeat } from './net/guest';
import { HostSession, savedGame } from './net/host';
import { cleanCode, validCode } from './net/protocol';
import type { Session } from './net/session';
import { drop, save } from './net/storage';
import { btn, h } from './ui/dom';
import { doneScreen } from './ui/done';
import { lobbyScreen } from './ui/lobby';
import { pickScreen } from './ui/pick';
import { questionScreen } from './ui/question';
import { revealScreen } from './ui/reveal';
import type { Ctx, Screen } from './ui/screen';
import { startScreen } from './ui/start';

document.documentElement.dataset.build = import.meta.env.VITE_BUILD ?? 'lokal';
drop('wifi'); // rensar uppgifter från en äldre version med wifi-hjälp
const root = document.getElementById('app')!;
const toast = h('div', { class: 'toast', role: 'status', hidden: true });
const practiceMark = h('div', { class: 'practice-mark', hidden: true }, 'Provläge: låtsasfrågor');
const sound = btn('', () => { toggleSound(); drawSound(); }, 'sound');
function drawSound() {
  const on = soundOn();
  sound.setAttribute('aria-label', on ? 'Stäng av ljudet' : 'Sätt på ljudet');
  sound.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l6 5V4L7 9z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="${on ? 'M16 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13' : 'm16 9 6 6m0-6-6 6'}"/></svg>`;
}
drawSound();
document.body.append(toast, practiceMark, sound);
startSnow();
backdrop();

let screen: Screen | null = null;
let key = '';
let session: Session | null = null;
let error: string | null = null;
let toastTimer = 0;

const hashCode = () => { const c = cleanCode(location.hash.slice(1)); return validCode(c) ? c : null; };
const setHash = (c: string) => history.replaceState(null, '', location.pathname + location.search + (c && '#' + c));

function show(k: string, make: () => Screen) {
  if (k !== key) {
    screen?.destroy?.();
    key = k;
    screen = make();
    root.replaceChildren(screen.el);
    window.scrollTo(0, 0);
  }
  return screen!;
}

function setToast(text: string) {
  window.clearTimeout(toastTimer);
  if (!text) { toast.hidden = true; return; }
  // Korta avbrott behöver ingen se.
  toastTimer = window.setTimeout(() => { toast.replaceChildren(text, ...(session instanceof GuestSession ? [btn('Till startsidan', leave, 'toast-btn')] : [])); toast.hidden = false; }, toast.hidden ? 1500 : 0);
}

function attach(s: Session) {
  session = s;
  error = null;
  s.subscribe(render);
  render();
}

function leave() {
  session?.leave();
  session = null;
  setHash('');
  render();
}

const makers: Record<View['phase'], (c: Ctx, v: View) => Screen> = {
  lobby: lobbyScreen, question: questionScreen, reveal: revealScreen, pick: pickScreen, done: doneScreen,
};

function render() {
  if (session?.status.kind === 'fatal') { error = session.status.text; session = null; key = ''; }
  const st = session?.status;
  setToast(st?.kind === 'lost' ? st.text : '');
  practiceMark.hidden = !session?.view?.practice;
  document.body.toggleAttribute('data-practice', !practiceMark.hidden);
  keepAwake(!!session);
  setShow(session instanceof HostSession);
  setScene(session?.view?.phase ?? 'start');
  if (!session) { showStart(); return; }

  if (st?.kind === 'ask' && session instanceof GuestSession) {
    const guest = session;
    show('ask', () => ({
      el: h('main', { class: 'screen center-col' }, h('h1', { class: 'title' }, `Är du samma ${st.name}?`),
        h('p', { class: 'lead' }, `${st.name} var med i spelet men tappade kontakten.`),
        btn('Ja, det är jag', () => guest.claim(true), 'btn main big'), btn('Nej, jag är en ny spelare', () => guest.claim(false), 'btn second')),
    }));
    return;
  }
  const v = session.view;
  if (!v) {
    show('connecting', () => ({
      el: h('main', { class: 'screen center-col' }, h('div', { class: 'spinner' }), h('p', { class: 'title' }, 'Ansluter …'), btn('Avbryt', leave, 'btn quiet')),
    }));
    return;
  }
  const host = session instanceof HostSession ? session : null;
  if (host && location.hash !== '#' + v.code) setHash(v.code);
  const ctx: Ctx = { session, host, leave };
  if (v.phase === 'question' && v.round === 1 && key === 'lobby') sfx.start();
  const k = v.phase === 'lobby' || v.phase === 'done' ? v.phase : `${v.phase}:${v.serial}`;
  show(k, () => makers[v.phase](ctx, v)).update?.(v);
}

function showStart() {
  const snap = savedGame();
  show('start:' + (error ?? ''), () => startScreen({
    code: hashCode(), saved: snap?.state.code ?? null, error,
    create: (name, practice) => { save('name', name); attach(HostSession.create(name, practice)); },
    join: (name, code) => { save('name', name); setHash(code); attach(new GuestSession(code, name)); },
    resume: () => { if (snap) attach(HostSession.resume(snap)); },
    forget: () => setHash(''),
  }));
}

function boot() {
  const code = hashCode();
  const snap = savedGame();
  if (code && snap?.state.code === code) return attach(HostSession.resume(snap));
  const seat = code && savedSeat(code);
  if (code && seat) return attach(new GuestSession(code, seat.name));
  render();
}

window.addEventListener('hashchange', () => { if (hashCode() !== session?.view?.code) location.reload(); });
boot();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then(async () => {
      const reg = await navigator.serviceWorker.ready;
      const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.includes('/assets/') || u.endsWith('.svg'));
      reg.active?.postMessage({ type: 'keep', urls: [location.origin + import.meta.env.BASE_URL, ...new Set(files)] });
    }).catch(() => { /* fungerar ändå, bara inte utan nät */ });
  });
}
