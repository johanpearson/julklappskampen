export interface Wifi { ssid: string; password: string }

const esc = (s: string) => s.replace(/[\\;,:"]/g, '\\$&');

/** Texten i en wifi-QR. Får bara ritas på spelledarens skärm, aldrig skickas eller loggas. */
export function wifiPayload({ ssid, password }: Wifi): string {
  return password ? `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;` : `WIFI:T:nopass;S:${esc(ssid)};;`;
}
