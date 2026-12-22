import { load, save } from '../net/storage';

/** All ljuddesign är syntetiserad med Web Audio, inga ljudfiler. */
let ctx: AudioContext | null = null;
let master: GainNode;
let noiseBuf: AudioBuffer;
let on = load('sound', true);
/** Showljuden spelas på en mobil, annars låter ett helt rum i otakt. */
let show = false;

export const soundOn = () => on;
export const setShow = (v: boolean) => { show = v; };
export function toggleSound() {
  on = !on;
  save('sound', on);
  if (ctx) master.gain.value = on ? .5 : 0;
  if (on) sfx.lock();
  return on;
}

function unlock() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = on ? .5 : 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}
// iOS kan pausa ljudet när mobilen låsts, så vi väcker det vid varje tryck.
for (const e of ['pointerup', 'keydown', 'click']) addEventListener(e, unlock, { passive: true, capture: true });

const ready = () => on && ctx?.state === 'running';

function tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number) {
  const t = ctx!.currentTime + at;
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + .008);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + .02);
}
function noise(at: number, dur: number, vol: number, from: number, to: number, q = 1) {
  const t = ctx!.currentTime + at;
  const s = ctx!.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx!.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx!.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + .02);
}
/** Klocka: grundton med inharmoniska övertoner. */
const bell = (f: number, at: number, vol = .2, dur = 1.1) =>
  [[1, 1], [2.76, .45], [5.4, .2]].forEach(([m, v]) => tone(f * m, at, dur / Math.sqrt(m), vol * v));

const own = (fn: () => void) => () => { if (ready()) fn(); };
const stage = (fn: () => void) => () => { if (show && ready()) fn(); };
const NOTE = { G4: 392, C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };

export const sfx = {
  // Spelarens egna ljud
  key: own(() => tone(620, 0, .05, .08, 'triangle')),
  lock: own(() => { noise(0, .06, .3, 2400, 900); bell(NOTE.C6, .03, .16, .6); }),
  myTurn: own(() => [NOTE.G5, NOTE.C6, NOTE.E6, NOTE.G6].forEach((f, i) => bell(f, i * .11, .22))),
  // Showljud
  join: stage(() => { tone(190, 0, .16, .4, 'sine', 90); [NOTE.C6, NOTE.E6].forEach((f, i) => bell(f, .08 + i * .09, .14, .7)); }),
  start: stage(() => [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => { bell(f, i * .09, .16); tone(f / 2, i * .09, .2, .1, 'triangle'); })),
  heart: stage(() => { tone(72, 0, .14, .55, 'sine', 48); tone(66, .17, .16, .4, 'sine', 44); tone(1400, 0, .03, .05, 'square'); }),
  whoosh: stage(() => noise(0, .24, .22, 500, 2600, 2)),
  drum: stage(() => { for (let i = 0; i < 22; i++) noise(i * .045, .05, .06 + i * .008, 260, 180, 1.2); }),
  slam: stage(() => { tone(130, 0, .5, .9, 'sine', 38); noise(0, .25, .5, 900, 120); [NOTE.C5, NOTE.E5, NOTE.G5].forEach((f) => bell(f, .04, .12, 1.4)); }),
  win: stage(() => [NOTE.G5, NOTE.C6, NOTE.E6].forEach((f, i) => bell(f, i * .08, .17))),
  shake: stage(() => { for (let i = 0; i < 6; i++) noise(i * .09, .05, .16, 1800, 900, 3); }),
  pop: stage(() => { tone(240, 0, .12, .6, 'sine', 900); noise(0, .3, .35, 1200, 5000); [NOTE.C6, NOTE.E6, NOTE.G6].forEach((f, i) => bell(f, .05 + i * .05, .1, .8)); }),
  fanfare: stage(() => {
    ([[NOTE.G4, 0], [NOTE.C5, .14], [NOTE.E5, .28], [NOTE.G5, .42], [NOTE.E5, .62], [NOTE.G5, .76]] as const).forEach(([f, t]) => { tone(f, t, .3, .16, 'sawtooth'); tone(f / 2, t, .3, .14, 'triangle'); });
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f) => { tone(f, .95, 1.3, .1, 'sawtooth'); bell(f * 2, .95, .1, 1.6); });
  }),
};
