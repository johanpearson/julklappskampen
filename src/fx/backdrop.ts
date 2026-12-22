import type { Phase } from '../game/state';

/** Ljusslingan i taket och byn i snön längst ner. */
export function backdrop() {
  const colors = ['#ffb627', '#e8283f', '#9fe3cf', '#f27ba5'];
  const xs = Array.from({ length: 11 }, (_, i) => 8 + i * 37.4);
  const y = (x: number) => 14 + 17 * Math.sin(((x % 130) / 130) * Math.PI);
  const wire = Array.from({ length: 79 }, (_, i) => `${i ? 'L' : 'M'}${i * 5} ${y(i * 5).toFixed(1)}`).join('');
  const el = document.createElement('div');
  el.className = 'backdrop';
  el.setAttribute('aria-hidden', 'true');
  const house = (x: number, yy: number, s: number, c: string) => `<g transform="translate(${x} ${yy}) scale(${s})">
    <path fill="${c}" d="M0 0h40v26H0z"/><path fill="#fff4df" d="M-5 2 20-17 45 2l-3 3L20-11-2 5z"/><path fill="#fff4df" d="M0 0h3v26H0zM37 0h3v26h-3z"/>
    <path class="win" fill="#ffd977" d="M8 7h9v9H8zM23 7h9v9h-9z"/><path stroke="${c}" stroke-width="1.4" d="M12.500 7v9M8 11.500h9M27.500 7v9M23 11.500h9"/></g>`;
  const fir = (x: number, yy: number, s: number) => `<path transform="translate(${x} ${yy}) scale(${s})" fill="#2a1140" d="M0-46 12-26H6l12 18H7L22 12h-44L-7-8h-11L-6-26h-6z"/>`;
  el.innerHTML = `<svg class="lights" viewBox="0 0 390 56" preserveAspectRatio="xMidYMin slice"><path d="${wire}" fill="none" stroke="#0f0619" stroke-width="2"/>
    ${xs.map((x, i) => `<g transform="translate(${x} ${y(x).toFixed(1)})"><path fill="#0f0619" d="M-3-2h6v6h-6z"/><g class="bulb" style="animation-delay:${(i % 4) * -.6}s"><circle cy="10" r="13" fill="${colors[i % 4]}" opacity=".22"/><ellipse cy="10" rx="5" ry="7" fill="${colors[i % 4]}"/></g></g>`).join('')}</svg>
    <svg class="village" viewBox="0 0 390 170" preserveAspectRatio="xMidYMax slice">
    <path fill="#4b1f58" d="M0 92c60-40 118-34 176-8s126 18 214-26v112H0z"/>${fir(28, 84, .8)}${fir(352, 72, .9)}${fir(318, 82, .65)}${fir(150, 78, .55)}
    <path fill="#6d3a78" d="M0 128c70-34 150-24 214-6s120 10 176-14v62H0z"/>${house(70, 90, 1, '#a81c34')}${house(226, 98, .85, '#a81c34')}${fir(136, 112, 1)}${fir(292, 118, 1.1)}${fir(18, 128, 1.1)}
    <path fill="#8d5a94" d="M0 152c90-22 200-10 390-4v22H0z"/></svg>`;
  document.body.prepend(el);
}
export function setScene(phase: Phase | 'start') { document.body.dataset.scene = phase; }
