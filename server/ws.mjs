// WebSocket nach RFC 6455, nur Node-Bordmittel. Zuständig: Rahmen lesen und schreiben, Herzschlag, Grenzen.
import { createHash } from 'node:crypto';
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', LEER = Buffer.alloc(0), utf = new TextDecoder('utf-8', { fatal: true });
export const annahme = key => createHash('sha1').update(key + GUID).digest('base64');
export const OP = { WEITER: 0, TEXT: 1, BINAER: 2, ENDE: 8, PING: 9, PONG: 10 };
export class WsFehler extends Error { constructor(code, text) { super(text); this.code = code; } }
// Ein Rahmen vom Server zum Browser (unmaskiert). maske: nur für Tests und Klienten
export function rahmen(op, daten = LEER, { fin = true, maske = null } = {}) {
  const n = daten.length, k = n < 126 ? 0 : n < 65536 ? 2 : 8, h = Buffer.allocUnsafe(2 + k + (maske ? 4 : 0)); h[0] = (fin ? 128 : 0) | op; h[1] = (maske ? 128 : 0) | (k === 0 ? n : k === 2 ? 126 : 127); if (k === 2) h.writeUInt16BE(n, 2); else if (k === 8) h.writeBigUInt64BE(BigInt(n), 2);
  if (!maske) return Buffer.concat([h, daten]); maske.copy(h, 2 + k); const d = Buffer.from(daten); for (let i = 0; i < n; i++) d[i] ^= maske[i & 3]; return Buffer.concat([h, d]);
}
// Zerlegt den Bytestrom in Nachrichten. push(chunk) liefert [{op, daten}], wirft WsFehler bei Verstoss
export class Leser {
  constructor({ max = 65536, maskiert = true } = {}) { this.max = max; this.maskiert = maskiert; this.b = LEER; this.teile = []; this.art = 0; this.lang = 0; }
  push(c) {
    this.b = this.b.length ? Buffer.concat([this.b, c]) : c; const aus = [];
    for (; ;) {
      const b = this.b; if (b.length < 2) break; const fin = b[0] & 128, op = b[0] & 15, mk = b[1] & 128; let n = b[1] & 127, o = 2; if (b[0] & 112) throw new WsFehler(1002, 'Reservierte Bits gesetzt'); if (!!mk !== this.maskiert) throw new WsFehler(1002, 'Maskierung falsch'); if (op > 10 || (op > 2 && op < 8)) throw new WsFehler(1002, 'Unbekannte Art');
      if (op >= 8 && (!fin || n > 125)) throw new WsFehler(1002, 'Steuerrahmen zu lang oder geteilt'); if (n === 126) { if (b.length < 4) break; n = b.readUInt16BE(2); o = 4; if (n < 126) throw new WsFehler(1002, 'Länge nicht kürzest kodiert'); } else if (n === 127) { if (b.length < 10) break; const g = b.readBigUInt64BE(2); if (g > BigInt(this.max)) throw new WsFehler(1009, 'Nachricht zu gross'); n = Number(g); o = 10; if (n < 65536) throw new WsFehler(1002, 'Länge nicht kürzest kodiert'); }
      if (op < 8 && this.lang + n > this.max) throw new WsFehler(1009, 'Nachricht zu gross'); const m = o; if (mk) o += 4; if (b.length < o + n) break; const d = Buffer.from(b.subarray(o, o + n)); if (mk) for (let i = 0; i < n; i++) d[i] ^= b[m + (i & 3)]; this.b = b.subarray(o + n);
      if (op >= 8) { aus.push({ op, daten: d }); continue; } if (op === 0 ? !this.art : this.art) throw new WsFehler(1002, 'Fortsetzung passt nicht'); if (op) this.art = op; this.teile.push(d); this.lang += n; if (this.teile.length > 256) throw new WsFehler(1008, 'Zu viele Teile');
      if (fin) { const g = this.teile.length > 1 ? Buffer.concat(this.teile) : d, a = this.art; this.teile = []; this.art = 0; this.lang = 0; if (a === OP.TEXT) { let t; try { t = utf.decode(g); } catch { throw new WsFehler(1007, 'Kein gültiges UTF-8'); } aus.push({ op: a, daten: g, text: t }); } else aus.push({ op: a, daten: g }); }
    } return aus;
  }
}
// Verbindung zu einem Browser. an.text(t), an.binaer(buffer), an.zu(code, grund)
export class Verbindung {
  constructor(sock, an, { max = 65536, herz = 4000, stau = 4 << 20 } = {}) {
    this.s = sock; this.an = an; this.offen = true; this.stau = stau; this.rx = this.tx = 0; this.leser = new Leser({ max }); this.lebt = Date.now(); this.rtt = 0; sock.setNoDelay(true); sock.setTimeout(0);
    sock.on('data', c => { this.lebt = Date.now(); this.rx += c.length; if (this.offen) this.lies(c); });
    sock.on('error', () => this.weg(1006, 'Verbindung abgerissen')); sock.on('close', () => this.weg(1006, 'Verbindung abgerissen')); sock.on('end', () => sock.end());
    this.uhr = setInterval(() => { if (Date.now() - this.lebt > herz * 3) { this.weg(1006, 'Keine Antwort'); sock.destroy(); return; } const p = Buffer.allocUnsafe(8); p.writeDoubleBE(Date.now()); this.roh(rahmen(OP.PING, p)); }, herz); this.uhr.unref?.();
  }
  lies(c) {
    try { for (const m of this.leser.push(c)) { if (!this.offen) break; if (m.op === OP.PING) this.roh(rahmen(OP.PONG, m.daten)); else if (m.op === OP.PONG) { if (m.daten.length === 8) this.rtt = Math.max(0, Date.now() - m.daten.readDoubleBE(0)); } else if (m.op === OP.ENDE) this.zu(m.daten.length >= 2 ? m.daten.readUInt16BE(0) : 1005, '', true); else if (m.op === OP.TEXT) this.an.text?.(m.text); else this.an.binaer?.(m.daten); } }
    catch (e) { const w = e instanceof WsFehler; if (!w) console.error('Netz:', e); this.zu(w ? e.code : 1011, w ? e.message : 'Interner Fehler'); }
  }
  roh(b) { if (this.s.destroyed || !this.s.writable) return false; if (this.s.writableLength > this.stau) { this.weg(1013, 'Leitung zu langsam'); this.s.destroy(); return false; } this.tx += b.length; this.s.write(b); return true; }
  text(t) { return this.offen && this.roh(rahmen(OP.TEXT, Buffer.from(t))); }
  json(o) { return this.text(JSON.stringify(o)); }
  binaer(b) { return this.offen && this.roh(rahmen(OP.BINAER, b)); }
  zu(code = 1000, grund = '', antwort) { if (!this.offen) return; const g = Buffer.from(grund).subarray(0, 120), c = code === 1005 || code === 1006 ? 1000 : code, d = Buffer.concat([Buffer.from([c >> 8, c & 255]), g]); this.roh(rahmen(OP.ENDE, d)); this.weg(code, grund); this.s.end(); if (!antwort) setTimeout(() => this.s.destroy(), 1500).unref?.(); }
  weg(code, grund) { if (!this.offen) return; this.offen = false; clearInterval(this.uhr); this.an.zu?.(code, grund); }
}
// Handschlag prüfen und beantworten. Liefert false und schliesst bei Fehlern
export function handschlag(req, sock) {
  const h = req.headers, k = h['sec-websocket-key'] || ''; if (req.method !== 'GET' || !/websocket/i.test(h.upgrade || '') || !/upgrade/i.test(h.connection || '') || h['sec-websocket-version'] !== '13' || Buffer.from(k, 'base64').length !== 16) { sock.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); return false; }
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${annahme(k)}\r\n\r\n`); return true;
}
