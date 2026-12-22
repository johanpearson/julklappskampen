import jsQR from 'jsqr';
import { expect, it } from 'vitest';
import { wifiPayload } from '../../src/net/wifi';
import { qrMatrix } from '../../src/ui/qr';

function read(text: string) {
  const m = qrMatrix(text);
  const scale = 4;
  const size = (m.length + 8) * scale;
  const px = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dark = m[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4];
    px.set([dark ? 0 : 255, dark ? 0 : 255, dark ? 0 : 255, 255], (y * size + x) * 4);
  }
  return jsQR(px, size, size)?.binaryData;
}

it.each([
  'https://example.org/julklappskampen/#BCDF',
  wifiPayload({ ssid: 'Mormors nät; "övre"', password: 'gröt:å\\lut,fisk' }),
])('QR-koden går att läsa av', (text) => {
  expect(new TextDecoder().decode(Uint8Array.from(read(text)!))).toBe(text);
});
