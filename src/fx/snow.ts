import { reduced } from './motion';

interface Flake { x: number; y: number; z: number; r: number; vx: number; vy: number; sway: number; phase: number }

/** Snö i tre djuplager. Fingret blåser undan flingorna. */
export function startSnow() {
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const g = canvas.getContext('2d');
  if (!g) return;
  let w = 0, ht = 0, scale = 1, raf = 0, last = 0;
  let flakes: Flake[] = [];
  let px = -999, py = -999, pvx = 0, pvy = 0, force = 0;

  // Färdigritade flingor: mjuka långt fram, skarpa i mitten, små längst bak.
  const sprite = (soft: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const s = c.getContext('2d')!;
    const grad = s.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, '#fffaf0');
    grad.addColorStop(1 - soft, 'rgba(255,250,240,.85)');
    grad.addColorStop(1, 'rgba(255,250,240,0)');
    s.fillStyle = grad;
    s.fillRect(0, 0, 48, 48);
    return c;
  };
  const sprites = [sprite(.3), sprite(.35), sprite(.9)];
  const alpha = [.45, .8, .38];

  const make = (y = Math.random() * ht): Flake => {
    const n = Math.random();
    const z = n < .55 ? 0 : n < .9 ? 1 : 2;
    const r = [1.3, 2.6, 8][z] * (.7 + Math.random() * .7);
    return { x: Math.random() * w, y, z, r, vx: 0, vy: 0, sway: 8 + Math.random() * 14, phase: Math.random() * 7 };
  };
  function resize() {
    const nw = innerWidth, nh = innerHeight;
    // Adressfältet i mobilen ändrar höjden hela tiden: väx vid behov men börja inte om.
    if (nw === w && nh <= ht) return;
    w = nw; ht = nh;
    scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = w * scale;
    canvas.height = ht * scale;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${ht}px`;
    flakes = Array.from({ length: Math.min(110, Math.round(w * ht / 4200)) }, () => make());
    if (reduced()) draw(0, 0);
  }
  function draw(dt: number, t: number) {
    g!.setTransform(scale, 0, 0, scale, 0, 0);
    g!.clearRect(0, 0, w, ht);
    for (const f of flakes) {
      if (dt) {
        const reach = 60 + f.z * 35;
        const dx = f.x - px, dy = f.y - py, d2 = dx * dx + dy * dy;
        if (force > .01 && d2 < reach * reach) {
          const d = Math.sqrt(d2) || 1, k = (1 - d / reach) * force * (1 + f.z);
          f.vx += (dx / d * 420 + pvx * .5) * k * dt * 4;
          f.vy += (dy / d * 420 + pvy * .5) * k * dt * 4;
        }
        const drag = Math.exp(-2.2 * dt);
        f.vx *= drag; f.vy *= drag;
        f.x += (f.vx + Math.sin(t / 1400 + f.phase) * f.sway) * dt;
        f.y += (f.vy + [22, 44, 82][f.z]) * dt;
        if (f.y > ht + 20) Object.assign(f, make(-20), { z: f.z, r: f.r });
        else if (f.y < -40) f.y = -20;
        if (f.x < -20) f.x = w + 19; else if (f.x > w + 20) f.x = -19;
      }
      g!.globalAlpha = alpha[f.z];
      g!.drawImage(sprites[f.z], f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    force *= Math.exp(-3 * dt);
  }
  function loop(t: number) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.05, (t - last) / 1000);
    last = t;
    draw(dt, t);
  }
  const run = () => {
    cancelAnimationFrame(raf);
    if (document.hidden || reduced()) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  };
  const touch = (e: PointerEvent) => {
    pvx = e.type === 'pointerdown' ? 0 : (e.clientX - px) * 20;
    pvy = e.type === 'pointerdown' ? 0 : (e.clientY - py) * 20;
    px = e.clientX; py = e.clientY; force = 1;
  };
  addEventListener('pointerdown', touch, { passive: true });
  addEventListener('pointermove', touch, { passive: true });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', run);
  resize();
  run();
}
