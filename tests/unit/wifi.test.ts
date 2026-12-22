import { describe, expect, it } from 'vitest';
import { wifiPayload } from '../../src/net/wifi';

describe('wifiPayload', () => {
  it('följer formatet', () => {
    expect(wifiPayload({ ssid: 'Tomteboda', password: 'hemligt123' })).toBe('WIFI:T:WPA;S:Tomteboda;P:hemligt123;;');
  });
  it('escapar specialtecken', () => {
    expect(wifiPayload({ ssid: 'A;B,C:D', password: 'x"y\\z' })).toBe('WIFI:T:WPA;S:A\\;B\\,C\\:D;P:x\\"y\\\\z;;');
  });
  it('behåller mellanslag och svenska tecken', () => {
    expect(wifiPayload({ ssid: 'Mormors nät', password: ' å ä ' })).toBe('WIFI:T:WPA;S:Mormors nät;P: å ä ;;');
  });
  it('hanterar öppet nätverk', () => {
    expect(wifiPayload({ ssid: 'Gäst', password: '' })).toBe('WIFI:T:nopass;S:Gäst;;');
  });
});
