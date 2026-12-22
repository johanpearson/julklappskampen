import qrcode from 'qrcode-generator';

/** QR-koden som rutnät, sant är mörkt. Texten kodas som UTF-8. */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  // Biblioteket tar ett tecken per byte, så vi gör UTF-8 av texten själva.
  qr.addData(String.fromCharCode(...new TextEncoder().encode(text)), 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
}

export function qrSvg(text: string, label: string): SVGSVGElement {
  const m = qrMatrix(text);
  const n = m.length;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${n + 6} ${n + 6}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.innerHTML = `<path fill="#fff4df" d="M0 0h${n + 6}v${n + 6}H0z"/><path fill="#1c0d2e" d="${d}"/>`;
  return svg;
}
