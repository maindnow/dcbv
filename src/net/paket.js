// Paketformat zwischen Gastgeber und Mitspielern: kompakte Bytes, Zustände als Unterschied zum letzten Stand.
// Erstes Byte jeder Nachricht ist die Platznummer (setzt/liest der Server), zweites die Art.
export const ART = { ZUSTAND: 1, EIGEN: 2, JSON: 3, EINGABE: 17, BITTE: 18 };
export const TAKT = 1 / 60, SENDEN = 1 / 20, MAXN = 64;
const enc = new TextEncoder(), dec = new TextDecoder();
export class Schreiber {
  constructor(n = 2048) { this.b = new Uint8Array(n); this.d = new DataView(this.b.buffer); this.o = 0; }
  platz(n) { if (this.o + n <= this.b.length) return; const b = new Uint8Array(Math.max(this.b.length * 2, this.o + n)); b.set(this.b); this.b = b; this.d = new DataView(b.buffer); }
  u8(v) { this.platz(1); this.b[this.o++] = v; return this; }
  i8(v) { return this.u8(v & 255); }
  u16(v) { this.platz(2); this.d.setUint16(this.o, v, true); this.o += 2; return this; }
  i16(v) { this.platz(2); this.d.setInt16(this.o, v, true); this.o += 2; return this; }
  u32(v) { this.platz(4); this.d.setUint32(this.o, v, true); this.o += 4; return this; }
  f32(v) { this.platz(4); this.d.setFloat32(this.o, v, true); this.o += 4; return this; }
  f64(v) { this.platz(8); this.d.setFloat64(this.o, v, true); this.o += 8; return this; }
  vu(v) { this.platz(5); v >>>= 0; while (v > 127) { this.b[this.o++] = v & 127 | 128; v >>>= 7; } this.b[this.o++] = v; return this; }
  vi(v) { return this.vu(v << 1 ^ v >> 31); }
  v3(p) { return this.f32(p.x).f32(p.y).f32(p.z); }
  text(s) { const t = enc.encode(s); this.platz(t.length); this.b.set(t, this.o); this.o += t.length; return this; }
  fertig() { return this.b.slice(0, this.o); }
  leer() { this.o = 0; return this; }
}
export class Leser {
  constructor(b) { this.b = b instanceof Uint8Array ? b : new Uint8Array(b); this.d = new DataView(this.b.buffer, this.b.byteOffset, this.b.length); this.o = 0; }
  get rest() { return this.b.length - this.o; }
  u8() { return this.d.getUint8(this.o++); }
  i8() { return this.d.getInt8(this.o++); }
  u16() { const v = this.d.getUint16(this.o, true); this.o += 2; return v; }
  i16() { const v = this.d.getInt16(this.o, true); this.o += 2; return v; }
  u32() { const v = this.d.getUint32(this.o, true); this.o += 4; return v; }
  f32() { const v = this.d.getFloat32(this.o, true); this.o += 4; return v; }
  f64() { const v = this.d.getFloat64(this.o, true); this.o += 8; return v; }
  vu() { let v = 0, s = 0, b; do { b = this.u8(); v |= (b & 127) << s; s += 7; } while (b & 128 && s < 35); return v >>> 0; }
  vi() { const v = this.vu(); return v >>> 1 ^ -(v & 1); }
  v3(o = {}) { o.x = this.f32(); o.y = this.f32(); o.z = this.f32(); return o; }
  json() { return JSON.parse(dec.decode(this.b.subarray(this.o))); }
}
export const json = (platz, art, o) => new Schreiber(256).u8(platz).u8(art).text(JSON.stringify(o)).fertig();
// ---- Zustand: Zahlenreihen je Figur und Fahrzeug, gesendet werden nur geänderte Felder
export const NU = 7, NV = 30, NG = 5 + 3 * 8, NF = 40;
export const F = { LEBT: 1, DUCK: 2, BODEN: 4, WASSER: 8, SCHIRM: 16, LADEN: 32, WURF: 64, SPRINT: 128, GESEHEN: 256, MARKE: 512, TOD2: 1024, ZIELT: 2048 };
const r = Math.round, norm = a => Math.atan2(Math.sin(a), Math.cos(a));
export function figur(u, vi, a, o) { // u -> a[o..o+NU)
  if (!u.veh) { a[o] = r(u.p.x * 64); a[o + 1] = r(u.p.y * 64); a[o + 2] = r(u.p.z * 64); a[o + 3] = r(norm(u.yaw) * 8192); a[o + 4] = r(u.pitch * 64); }
  a[o + 5] = (u.alive && F.LEBT) | (u.stance === 'crouch' && F.DUCK) | (u.ground && F.BODEN) | (u.swim && F.WASSER) | (u.chute && F.SCHIRM) | (u.rl > 0 && F.LADEN) | (u.throwT > .3 && F.WURF) | (u.sprint && F.SPRINT) | (u.spotted > 0 && F.GESEHEN) | (u.markiert && F.MARKE) | (u.deathAnim === 'death_2' && F.TOD2) | (u.ads > .5 && F.ZIELT); a[o + 6] = u.active | (vi + 1) << 3 | (u.seat + 1) << 9;
}
export const OV = { P: 0, Q: 3, V: 7, W: 10, HP: 13, FL: 14, ROT: 15, THR: 16, STEER: 17, CF: 18, HAKEN: 19, AIM: 20 };
export function fahrzeug(v, hi, a, o) {
  const b = v.body, q = b.q, s = a[o + 3] * q[0] + a[o + 4] * q[1] + a[o + 5] * q[2] + a[o + 6] * q[3] < 0 ? -16384 : 16384; a[o] = r(b.p.x * 512); a[o + 1] = r(b.p.y * 512); a[o + 2] = r(b.p.z * 512); for (let i = 0; i < 4; i++) a[o + 3 + i] = r(q[i] * s); a[o + 7] = r(b.v.x * 32); a[o + 8] = r(b.v.y * 32); a[o + 9] = r(b.v.z * 32); a[o + 10] = r(b.w.x * 128); a[o + 11] = r(b.w.y * 128); a[o + 12] = r(b.w.z * 128);
  a[o + 13] = Math.ceil(Math.max(0, v.hp)); a[o + 14] = (v.alive && 1) | (v.team === 'garde' && 2); a[o + 15] = r(v.rotor * 100); a[o + 16] = r(v.throttle * 50); a[o + 17] = r(v.steer * 200); a[o + 18] = r((v.ctl?.f || 0) * 10); a[o + 19] = hi + 1; for (let i = 0; i < 5; i++) { const m = v.aim[i]; a[o + 20 + i * 2] = m ? r(norm(m.yaw) * 4096) : 0; a[o + 21 + i * 2] = m ? r(m.pitch * 4096) : 0; }
}
const SEITE = [null, 'kestrel', 'garde'], ENDE = [null, 'kestrel', 'garde', 'draw'];
export function runde(g, a) { a[0] = g.tickets.kestrel; a[1] = g.tickets.garde; a[2] = Math.ceil(g.left); a[3] = Math.max(0, ENDE.indexOf(g.over)); a[4] = g.flags.length; g.flags.forEach((f, i) => { a[5 + i * 3] = Math.max(0, SEITE.indexOf(f.owner)); a[6 + i * 3] = r(f.progress * 100); a[7 + i * 3] = f.contested ? 1 : 0; }); }
export function rundeAn(a, g, an) { g.tickets.kestrel = a[0]; g.tickets.garde = a[1]; g.left = a[2]; g.flags.forEach((f, i) => { const o = f.owner, n = SEITE[a[5 + i * 3]]; f.progress = a[6 + i * 3] / 100; f.contested = !!a[7 + i * 3]; f.owner = n; if (o !== n) an.flagge(f, o); }); const e = ENDE[a[3]]; if (e && !g.over) { g.over = e; an.ende(e); } }
// Mehrere Einträge gleicher Breite n: Nummer+1, Feldmaske, Unterschiede. 0 beendet
export function unterschied(w, alt, neu, n) {
  for (let k = 0, i = 0; k < neu.length; k += n, i++) { let m = 0; for (let j = 0; j < n; j++) if (neu[k + j] !== alt[k + j]) m |= 1 << j; if (!m) continue; w.vu(i + 1).vu(m); for (let j = 0; j < n; j++) if (m >>> j & 1) { w.vi(neu[k + j] - alt[k + j] | 0); alt[k + j] = neu[k + j]; } } w.u8(0);
}
export function anwenden(l, a, n) { for (let i; (i = l.vu());) { const k = (i - 1) * n, m = l.vu(); if (k + n > a.length) throw new Error('Zustand passt nicht'); for (let j = 0; j < n; j++) if (m >>> j & 1) a[k + j] += l.vi(); } }
// ---- Schüsse und Knalle, die andere Rechner nur zeigen
const ort = (w, p) => w.u16(Math.max(0, Math.min(65535, r((p.x + 1024) * 32)))).u16(Math.max(0, Math.min(65535, r((p.y + 256) * 32)))).u16(Math.max(0, Math.min(65535, r((p.z + 1024) * 32))));
const ortL = l => ({ x: l.u16() / 32 - 1024, y: l.u16() / 32 - 256, z: l.u16() / 32 - 1024 });
export function schuss(w, s) { // {von,waffe,sitz,spur,ziel,erbt,keim,streu,x,y,z,dx,dy,dz,pid,alter}
  w.u8(s.von).u8(s.waffe).u8((s.sitz && 1) | (s.spur && 2) | (s.ziel >= 0 && 4) | (s.erbt && 8) | (s.pid && 16)).u8(Math.min(255, s.alter)); ort(w, s); w.i16(r(s.dx * 32767)).i16(r(s.dy * 32767)).i16(r(s.dz * 32767)).u16(s.keim).u8(Math.min(255, r(s.streu * 20))); if (s.ziel >= 0) w.u8(s.ziel); if (s.erbt) w.i16(r(s.erbt.x * 64)).i16(r(s.erbt.y * 64)).i16(r(s.erbt.z * 64)); if (s.pid) w.u16(s.pid);
}
export function schussL(l) { const s = { von: l.u8(), waffe: l.u8() }, f = l.u8(); s.alter = l.u8(); Object.assign(s, ortL(l)); s.dx = l.i16() / 32767; s.dy = l.i16() / 32767; s.dz = l.i16() / 32767; s.keim = l.u16(); s.streu = l.u8() / 20; s.sitz = !!(f & 1); s.spur = !!(f & 2); s.ziel = f & 4 ? l.u8() : -1; s.erbt = f & 8 ? { x: l.i16() / 64, y: l.i16() / 64, z: l.i16() / 64 } : null; s.pid = f & 16 ? l.u16() : 0; return s; }
export function knall(w, k) { w.u8(k.von).u8(k.waffe | (k.wasser ? 128 : 0)).u8(Math.min(255, k.alter)); ort(w, k); w.u16(k.pid); }
export function knallL(l) { const von = l.u8(), a = l.u8(), alter = l.u8(); return { von, waffe: a & 127, wasser: !!(a & 128), alter, ...ortL(l), pid: l.u16() }; }
// ---- Eingaben des Mitspielers: feste Schritte zu 1/60 s, laufend nummeriert
export const T = { FEUER: 1, ZIEL: 2, SPRUNG: 4, DUCK: 8, SPRINT: 16, LADEN: 32, ZIEHEN: 64, BREMSE: 128, WURF: 256 };
const by = v => Math.max(-127, Math.min(127, r((v || 0) * 127)));
// Rundet so, wie es beim Gastgeber ankommt: beide Seiten rechnen mit denselben Zahlen
export function schritt(c, u, bits) { const k = c.ctl || {}; return { bits, active: u.active, x: by(c.x), y: by(c.y), yaw: r(norm(u.yaw) * 10430), pitch: r(u.pitch * 10430), f: by(k.f), r: by(k.r), up: by(k.up), gier: by(k.yaw), px: by(k.px), py: by(k.py) }; }
export const WINKEL = 1 / 10430;
export const befehl = (s, c = {}) => { c.x = s.x / 127; c.y = s.y / 127; c.fire = !!(s.bits & 1); c.aim = !!(s.bits & 2); c.jump = !!(s.bits & 4); c.crouch = !!(s.bits & 8); c.sprint = !!(s.bits & 16); c.reload = c.grenade = false; const k = c.ctl ||= {}; k.f = s.f / 127; k.r = s.r / 127; k.up = s.up / 127; k.yaw = s.gier / 127; k.px = s.px / 127; k.py = s.py / 127; k.brake = !!(s.bits & 128); return c; };
export function eingabe(e) { // {epoche, fahrzeug, ab, schritte, zeit, zielPt, schuesse}
  const w = new Schreiber(512).u8(0).u8(ART.EINGABE).u8(e.epoche).u8((e.fahrzeug && 1) | (e.zielPt && 2)).u32(e.ab).u32(e.zeit >>> 0).u8(e.schritte.length); for (const s of e.schritte) { w.u16(s.bits | s.active << 9).i16(s.yaw).i16(s.pitch); if (e.fahrzeug) w.i8(s.f).i8(s.r).i8(s.up).i8(s.gier).i8(s.px).i8(s.py); else w.i8(s.x).i8(s.y); }
  if (e.zielPt) w.v3(e.zielPt); w.u8(e.schuesse.length); for (const s of e.schuesse) w.u8(s.waffe).u8(s.sitz ? 1 : 0).u16(s.keim).u16(s.streu).v3(s).f32(s.dx).f32(s.dy).f32(s.dz).f32(s.weit); return w.fertig();
}
export function eingabeL(l) {
  const e = { epoche: l.u8() }, f = l.u8(); e.fahrzeug = !!(f & 1); e.ab = l.u32(); e.zeit = l.u32(); const n = l.u8(); if (n > 60) throw new Error('Zu viele Schritte'); e.schritte = []; for (let i = 0; i < n; i++) { const b = l.u16(), s = { bits: b & 511, active: b >> 9 & 7, yaw: l.i16(), pitch: l.i16(), x: 0, y: 0, f: 0, r: 0, up: 0, gier: 0, px: 0, py: 0 }; if (e.fahrzeug) { s.f = l.i8(); s.r = l.i8(); s.up = l.i8(); s.gier = l.i8(); s.px = l.i8(); s.py = l.i8(); } else { s.x = l.i8(); s.y = l.i8(); } e.schritte.push(s); }
  e.zielPt = f & 2 ? fin(l.v3()) : null; const m = l.u8(); if (m > 24) throw new Error('Zu viele Schüsse'); e.schuesse = []; for (let i = 0; i < m; i++) { const s = { waffe: l.u8(), sitz: l.u8() === 1, keim: l.u16(), streu: l.u16() }; l.v3(s); s.dx = l.f32(); s.dy = l.f32(); s.dz = l.f32(); s.weit = l.f32(); fin(s); const q = Math.hypot(s.dx, s.dy, s.dz); if (!(q > .5 && q < 2) || !Number.isFinite(s.weit)) throw new Error('Richtung ungültig'); s.dx /= q; s.dy /= q; s.dz /= q; e.schuesse.push(s); } return e;
}
function fin(p) { if (!Number.isFinite(p.x + p.y + p.z)) throw new Error('Zahl ungültig'); return p; }
// ---- Eigener Zustand: genau, nur für den einen Mitspieler
export function eigen(platz, t, epoche, ack, u, vi) {
  const w = new Schreiber(200), v = u.veh, fahrer = v && u.seat === 0; w.u8(platz).u8(ART.EIGEN).u32(t >>> 0).u8(epoche).f64(ack).u8((u.alive && 1) | (u.ground && 2) | (u.chute && 4) | (u.swim && 8) | (fahrer && 16) | (v && 32)).f32(u.hp).f32(u.respawn); if (!u.alive) return w.fertig();
  if (!v) { for (const p of [u.p, u.v]) w.f64(p.x).f64(p.y).f64(p.z); return w.f64(u.stamina).f64(u.ads).f64(u.eye).fertig(); }
  const s = v.wst[u.seat]; w.u8(vi).u8(u.seat).u8(s.mag ?? 255).u8(s.over ? 1 : 0).f32(s.rl).f32(s.heat); if (fahrer) { const b = v.body; w.v3(b.p); for (const q of b.q) w.f32(q); w.v3(b.v).v3(b.w).f32(v.rotor).f32(v.throttle).f32(v.steer); } return w.fertig();
}
export function eigenL(l) {
  const e = { t: l.u32(), epoche: l.u8(), ack: l.f64() }, f = l.u8(); e.alive = !!(f & 1); e.ground = !!(f & 2); e.chute = !!(f & 4); e.swim = !!(f & 8); e.fahrer = !!(f & 16); e.hp = l.f32(); e.respawn = l.f32(); e.veh = -1; if (!e.alive) return e; const v3 = () => ({ x: l.f64(), y: l.f64(), z: l.f64() });
  if (!(f & 32)) { e.p = v3(); e.v = v3(); e.stamina = l.f64(); e.ads = l.f64(); e.eye = l.f64(); return e; } e.veh = l.u8(); e.seat = l.u8(); e.mag = l.u8(); e.over = !!l.u8(); e.rl = l.f32(); e.heat = l.f32(); if (e.fahrer) { e.p = l.v3(); e.q = [l.f32(), l.f32(), l.f32(), l.f32()]; e.v = l.v3(); e.w = l.v3(); e.rotor = l.f32(); e.throttle = l.f32(); e.steer = l.f32(); } return e;
}
// Prüfsumme über Spieldaten: beide Seiten müssen dieselben Werte (Mods) benutzen
export function pruefsumme(data) { const s = JSON.stringify(['weapons', 'attachments', 'vehicles', 'classes', 'map'].map(k => data[k])); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
export const waffenListe = data => [...Object.keys(data.weapons), ...Object.keys(data.vehicles.weapons)];
