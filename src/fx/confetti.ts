import { reduced } from './motion';

const COLORS = ['#ffb627', '#e8283f', '#fff4df', '#9fe3cf', '#f27ba5'];
interface Bit { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; h: number; c: string; life: number; round: boolean }

let canvas: HTMLCanvasElement | null = null;
let bits: Bit[] = [];
let raf = 0;
let last = 0;

/** Skjuter konfetti uppåt från en punkt i fönstret. */
export function burst(x: number, y: number, count = 70, power = 1) {
  if (reduced()) return;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
  }
  if (!raf) {
    const s = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * s;
    canvas.height = innerHeight * s;
    canvas.getContext('2d')!.setTransform(s, 0, 0, s, 0, 0);
  }
  for (let i = 0; i < count && bits.length < 260; i++) {
    const dir = -Math.PI / 2 + (Math.random() - .5) * 1.7;
    const v = (380 + Math.random() * 620) * power;
    const streamer = Math.random() < .2;
    bits.push({
      x, y, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, a: Math.random() * 7, va: (Math.random() - .5) * 14,
      w: streamer ? 4 : 7 + Math.random() * 6, h: streamer ? 24 : 6 + Math.random() * 5, c: COLORS[i % COLORS.length], life: 2.6 + Math.random(), round: Math.random() < .2,
    });
  }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
}

function step(t: number) {
  const g = canvas!.getContext('2d')!;
  const dt = Math.min(.04, (t - last) / 1000);
  last = t;
  g.clearRect(0, 0, innerWidth, innerHeight);
  const drag = Math.exp(-1.7 * dt);
  bits = bits.filter((b) => b.life > 0 && b.y < innerHeight + 40);
  for (const b of bits) {
    b.vx *= drag;
    b.vy = b.vy * drag + 720 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.life -= dt;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.a);
    g.scale(1, Math.cos(b.a * 1.7)); // papperet vänder sig i luften
    g.globalAlpha = Math.min(1, b.life * 2);
    g.fillStyle = b.c;
    if (b.round) { g.beginPath(); g.arc(0, 0, b.w / 2, 0, 7); g.fill(); } else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    g.restore();
  }
  if (bits.length) raf = requestAnimationFrame(step);
  else { raf = 0; g.clearRect(0, 0, innerWidth, innerHeight); }
}
