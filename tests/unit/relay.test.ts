import { describe, expect, it } from 'vitest';
import { packet, unpack } from '../../src/net/mqtt';
import { roomKeys, seal, unseal } from '../../src/net/relay';

describe('MQTT-paket', () => {
  it.each([0, 1, 127, 128, 5000, 20000])('klarar längd %i, delat och ihopslaget', (n) => {
    const p = packet(0x30, new Uint8Array(n).fill(7));
    const two = new Uint8Array([...p, ...p]);
    expect(unpack(two).packets.map((x) => x.body.length)).toEqual([n, n]);
    const cut = unpack(two.subarray(0, two.length - 1));
    expect(cut.packets).toHaveLength(1);
    expect(cut.rest).toHaveLength(p.length - 1);
  });
});
describe('kryptering', () => {
  it('går bara att läsa med samma rumskod', async () => {
    const a = await roomKeys('BCDF'), b = await roomKeys('BCDG');
    const box = await seal(a.key, { name: 'Åsa' });
    expect(new TextDecoder().decode(box)).not.toContain('name');
    expect(await unseal(a.key, box)).toEqual({ name: 'Åsa' });
    await expect(unseal(b.key, box)).rejects.toThrow();
    expect(a.topic).not.toBe(b.topic);
    expect(a.topic).not.toContain('BCDF');
  });
});
