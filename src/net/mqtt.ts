/** Minimal MQTT 3.1.1 över WebSocket: prenumerera på ett ämne och publicera med QoS 0. */
const enc = new TextEncoder();
const dec = new TextDecoder();
const KEEPALIVE_S = 30;

const str = (s: string) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };

export function packet(head: number, body: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const len: number[] = [];
  let n = body.length;
  do { let b = n & 127; n >>= 7; if (n) b |= 128; len.push(b); } while (n);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = head;
  out.set(len, 1);
  out.set(body, 1 + len.length);
  return out;
}

/** Plockar ut hela paket ur bufferten. Paket kan komma delade eller flera på en gång. */
export function unpack(buf: Uint8Array): { packets: { head: number; body: Uint8Array }[]; rest: Uint8Array } {
  const packets = [];
  let p = 0;
  while (p + 2 <= buf.length) {
    let len = 0, i = p + 1, shift = 0, b;
    do { b = buf[i++]; if (b === undefined) return { packets, rest: buf.subarray(p) }; len |= (b & 127) << shift; shift += 7; } while (b & 128);
    if (i + len > buf.length) break;
    packets.push({ head: buf[p], body: buf.subarray(i, i + len) });
    p = i + len;
  }
  return { packets, rest: buf.subarray(p) };
}

export class Mqtt {
  /** Ansluten och prenumererad. */
  open = false;
  private ws: WebSocket | null = null;
  private buf: Uint8Array = new Uint8Array();
  private pinger = 0;
  private retryTimer = 0;
  private retry = 0;
  private closed = false;

  constructor(private url: string, private topic: string, private onMessage: (body: Uint8Array) => void, private onOpen: () => void) { this.connect(); }

  publish(topic: string, body: Uint8Array) {
    if (this.open) this.put(packet(0x30, [...str(topic), ...body]));
  }

  /** Bygger om anslutningen, till exempel när mobilen har sovit. */
  refresh() { if (!this.closed) { this.retry = 0; this.connect(); } }

  close() { this.closed = true; this.drop(); }

  private put(b: Uint8Array<ArrayBuffer>) { if (this.ws?.readyState === 1) this.ws.send(b); }

  private drop() {
    clearInterval(this.pinger);
    clearTimeout(this.retryTimer);
    this.open = false;
    this.buf = new Uint8Array();
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch { /* redan stängd */ }
  }

  private connect() {
    this.drop();
    let ws: WebSocket;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { return this.later(); }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    const id = 'jk' + Math.random().toString(36).slice(2, 14);
    ws.onopen = () => this.put(packet(0x10, [...str('MQTT'), 4, 2, 0, KEEPALIVE_S, ...str(id)]));
    ws.onclose = () => { if (this.ws === ws) { this.drop(); this.later(); } };
    ws.onmessage = (e) => {
      if (this.ws !== ws || !(e.data instanceof ArrayBuffer)) return;
      const add = new Uint8Array(e.data);
      const all = new Uint8Array(this.buf.length + add.length);
      all.set(this.buf);
      all.set(add, this.buf.length);
      const { packets, rest } = unpack(all);
      this.buf = rest;
      for (const { head, body } of packets) this.handle(head, body);
    };
  }

  private later() { if (!this.closed) this.retryTimer = window.setTimeout(() => this.connect(), Math.min(8000, 800 * 2 ** this.retry++)); }

  private handle(head: number, body: Uint8Array) {
    const type = head >> 4;
    if (type === 2) {
      if (body[1] !== 0) return this.ws?.close();
      this.put(packet(0x82, [0, 1, ...str(this.topic), 0]));
      this.pinger = window.setInterval(() => this.put(packet(0xc0, [])), KEEPALIVE_S * 600);
    } else if (type === 9) {
      if (body[2] === 0x80) return this.ws?.close();
      this.open = true;
      this.retry = 0;
      this.onOpen();
    } else if (type === 3) {
      const n = (body[0] << 8) | body[1];
      if (dec.decode(body.subarray(2, 2 + n)) === this.topic) this.onMessage(body.subarray(2 + n + ((head & 6) ? 2 : 0)));
    }
  }
}
