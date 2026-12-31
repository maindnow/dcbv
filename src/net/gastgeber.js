// Gastgeber: hier läuft die ganze Simulation. Nimmt Eingaben der Mitspieler an, schickt Zustände und Ereignisse.
import { Unit, moveUnit } from '../game/units.js';
import { Brain } from '../game/bots.js';
import * as P from './paket.js';
const hat = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, RUHE = 2.5, MAXZEIT = 200;
export class Gastgeber {
  // o: {senden(bytes), info (Karte, Bots …), uhr()}
  constructor(o) { this.senden = o.senden; this.info = o.info || {}; this.uhr = o.uhr || (() => performance.now()); this.gaeste = new Map(); this.w = new P.Schreiber(8192); }
  // Neue Runde: alle Verbundenen wieder an Bord nehmen
  binde(g) {
    if (this.g) this.g.netz = null; this.g = g; g.netz = this; this.frei = P.MAXN - 1; g.units.forEach((u, i) => { u.nid = i; }); this.t0 = this.uhr() - 1; this.letzt = this.uhr(); this.sendT = 0; this.listT = 0; this.jT = 0; this.waffen = P.waffenListe(g.data); this.summe = P.pruefsumme(g.data); this.U = new Int32Array(P.MAXN * P.NU); this.Un = this.U.slice(); this.V = new Int32Array(g.vehicles.length * P.NV); this.Vn = this.V.slice(); this.G = new Int32Array(P.NG); this.Gn = this.G.slice(); this.schuesse = []; this.knalle = []; this.spreng = []; this.ring = []; this.pid = 0;
    const H = g.hooks, vor = (n, f) => { const a = H[n]; H[n] = (...x) => { a?.(...x); f(...x); }; }; vor('onKill', (u, by, name) => this.alle({ e: 'tod', u: u.nid, by: by ? by.nid : -1, n: name, t: this.jetzt })); vor('onSpreng', e => { this.spreng.push(e); this.alle({ e: 'spreng', s: e, t: this.jetzt }); });
    for (const n of ['spawn', 'enter', 'leave', 'switchSeat', 'kill']) { const f = g[n]; g[n] = (u, ...x) => { const v = u.veh, s = u.seat, l = u.alive, r = f.call(g, u, ...x); if (u.fern && (n === 'spawn' || u.veh !== v || u.seat !== s || u.alive !== l)) this.epoche(u); if (n === 'spawn') this.figuren([u]); return r; }; }
    const upd = g.update; g.schritt = dt => upd.call(g, dt); g.update = () => this.lauf(); for (const c of this.gaeste.values()) this.einsetzen(c); for (const c of this.gaeste.values()) this.start(c); return this;
  }
  loesen() { if (this.g) { this.g.netz = null; delete this.g.update; } this.g = null; }
  get jetzt() { return Math.round(this.uhr() - this.t0); }
  // Echte Zeit nachholen, auch wenn das Bild stockt oder der Reiter im Hintergrund ist
  lauf() { const t = this.uhr(), d = clamp((t - this.letzt) / 1000, 0, .4); this.letzt = t; if (d <= 0) return; const n = Math.max(1, Math.ceil(d * 25)); for (let i = 0; i < n; i++) this.tick(d / n); }
  tick(dt) {
    const g = this.g; for (const c of this.gaeste.values()) this.vorher(c, dt); g.schritt(dt); this.merken(); if ((this.sendT += dt) >= P.SENDEN - 1e-4) { this.sendT %= P.SENDEN; this.zustand(); } if ((this.listT += dt) > 1) { this.listT = 0; if (this.gaeste.size) this.alle({ e: 'liste', l: g.units.map(u => [u.nid, u.k, u.d, u.score]) }); }
  }
  // ---- Mitspieler kommen und gehen
  rein(id, name) { const c = { id, name, epoche: 0 }; this.gaeste.set(id, c); if (this.g) { this.einsetzen(c); this.g.ui.toast(`${name} spielt mit`, 'good'); this.start(c); } }
  raus(id) { const c = this.gaeste.get(id); if (!c) return; this.gaeste.delete(id); if (this.g && c.u) { this.abgeben(c.u); this.g.ui.toast(`${c.name} ist gegangen`, 'info'); } }
  einsetzen(c) { // übernimmt den Platz eines Bots
    const g = this.g, n = t => g.units.filter(u => !u.bot && u.team === t && u !== c.u).length, team = n('kestrel') > n('garde') ? 'garde' : 'kestrel', B = g.brains.filter(b => b.u.team === team).sort((a, b) => (a.u.alive ? 1 : 0) + (a.u.crewOf ? 2 : 0) - (b.u.alive ? 1 : 0) - (b.u.crewOf ? 2 : 0))[0]; let u;
    if (B) { u = B.u; g.brains.splice(g.brains.indexOf(B), 1); if (u.veh) g.leave(u, true); u.war = { name: u.name, i: B.i }; } else { u = new Unit(c.name, team, { bot: false }); g.units.push(u); let i = 0; while (g.units.some(q => q.nid === i)) i++; u.nid = i; u.classId = Object.keys(g.data.classes)[0]; }
    Object.assign(u, { name: c.name, bot: false, fern: c.id, alive: false, hp: 0, deadT: 99, respawn: 0, k: 0, d: 0, score: 0, crewOf: null, fest: false, aimAt: null, aimErr: 0, zielPt: null, spotted: 0, markiert: false }); c.u = u; this.strom(c); u.cmd = P.befehl(this.leer); this.epoche(u);
    u.draht = { hitmarker: k => this.an(c, { e: 'treffer', k }), toast: (t, k) => this.an(c, { e: 'toast', t, k }), score: (t, n) => this.an(c, { e: 'punkte', t, n }), schaden: (n, by) => this.an(c, { e: 'schaden', n: Math.round(n), by: by ? by.nid : -1 }) }; this.figuren([u]);
  }
  abgeben(u) { const g = this.g; u.draht = null; u.fern = 0; u.zielPt = null; if (u.war && g.brains) { u.bot = true; u.name = u.war.name; g.brains.push(new Brain(g, u, u.war.i)); if (!u.alive) u.respawn = 2; u.war = null; this.figuren([u]); } else { if (u.veh) g.leave(u, true); g.units.splice(g.units.indexOf(u), 1); for (const a of [this.U, this.Un]) a.fill(0, u.nid * P.NU, (u.nid + 1) * P.NU); this.alle({ e: 'weg', u: u.nid }); } }
  get leer() { return { bits: 0, active: 0, x: 0, y: 0, f: 0, r: 0, up: 0, gier: 0, px: 0, py: 0 }; }
  strom(c) { c.puffer = []; c.cur = null; c.letzte = 0; c.getan = 0; c.still = 0; c.s = null; }
  epoche(u) { const c = this.gaeste.get(u.fern); if (!c) return; c.epoche = c.epoche + 1 & 255; this.strom(c); u.zielPt = null; u.cmd = P.befehl(this.leer); u.trig = false; }
  start(c) { const g = this.g; this.an(c, { e: 'start', ich: c.u.nid, info: this.info, summe: this.summe, kisten: g.ph.boxes.length, t: this.jetzt, figuren: g.units.map(u => this.kopf(u)), liste: g.units.map(u => [u.nid, u.k, u.d, u.score]), spreng: this.spreng }); const w = new P.Schreiber(4096).u8(c.id).u8(P.ART.ZUSTAND).u8(1).u32(this.jetzt); P.unterschied(w, new Int32Array(this.U.length), this.U, P.NU); P.unterschied(w, new Int32Array(this.V.length), this.V, P.NV); P.unterschied(w, new Int32Array(P.NG), this.G, P.NG); this.senden(w.vu(0).vu(0).fertig()); c.bereit = true; }
  kopf(u) { return { i: u.nid, n: u.name, t: u.team, b: u.bot ? 1 : 0, c: u.classId, l: u.loadout || {} }; }
  figuren(L) { this.alle({ e: 'figuren', l: L.map(u => this.kopf(u)) }); }
  an(c, o) { this.senden(P.json(c.id, P.ART.JSON, o)); }
  alle(o) { if (this.gaeste.size) this.senden(P.json(0, P.ART.JSON, o)); }
  // ---- Eingaben
  binaer(id, b) { const c = this.gaeste.get(id); if (!c?.u || !this.g) return; const l = new P.Leser(b); l.o = 1; try { const a = l.u8(); if (a === P.ART.EINGABE) this.eingabe(c, P.eingabeL(l)); else if (a === P.ART.BITTE) this.bitte(c, l.json()); } catch (e) { c.fehler = (c.fehler || 0) + 1; if (c.fehler < 4) console.warn('Netz: Paket verworfen', e.message); } }
  eingabe(c, e) {
    if (e.epoche !== c.epoche || !c.u.alive || e.fahrzeug !== !!c.u.veh) return; let n = e.ab; for (const s of e.schritte) { s.n = n++; if (s.n > c.letzte) { c.puffer.push(s); c.letzte = s.n; } } if (c.cur === null && c.puffer.length) c.cur = c.puffer[0].n - RUHE; if (c.puffer.length > 120) c.puffer.splice(0, c.puffer.length - 120); c.u.zielPt = e.zielPt; c.still = 0; for (const s of e.schuesse) this.gastSchuss(c, s, e.zeit);
  }
  // Schrittuhr des Mitspielers: läuft gleichmässig mit der Gastgeberzeit, bleibt knapp hinter dem letzten Paket
  vorher(c, dt) {
    const u = c.u, g = this.g; if (!u) return; c.still += dt; if (!u.alive || c.cur === null) { if (u.veh && c.still > .5) u.cmd.ctl = P.befehl(this.leer).ctl; return; } const luft = c.letzte - c.cur; c.luft = (c.luft ?? RUHE + 1) + (luft - (c.luft ?? RUHE + 1)) * Math.min(1, dt * 3); if (luft > 18) { c.cur = c.letzte - RUHE; c.luft = RUHE + 1; } else if (luft > -30) c.cur += dt * 60 * (1 + clamp((c.luft - RUHE - 1) * .03, -.08, .08));
    let s; while (c.puffer.length && c.puffer[0].n <= c.cur + 1e-6) { s = c.puffer.shift(); if (u.veh) continue; this.gehen(u, s); c.getan = s.n; if (!u.alive || u.veh || c.cur === null) return; } if (u.veh) { if (s) { P.befehl(s, u.cmd); u.yaw = s.yaw * P.WINKEL; u.pitch = s.pitch * P.WINKEL; } if (c.still > .5) { u.cmd = P.befehl(this.leer); } }
  }
  gehen(u, s) {
    const g = this.g, dt = P.TAKT, c = P.befehl(s, u.cmd); u.yaw = s.yaw * P.WINKEL; u.pitch = clamp(s.pitch * P.WINKEL, -1.55, 1.55); if (s.active !== u.active && s.active < u.slots.length) u.active = s.active; u.rl = s.bits & P.T.LADEN ? .1 : 0; u.draw = s.bits & P.T.ZIEHEN ? .1 : 0; moveUnit(g, u, c, dt); if (!u.alive || g.over) return; for (const k in u.inv) u.inv[k].cd = Math.max(-1, (u.inv[k].cd || 0) - dt); u.throwT -= dt; const w = u.w?.s; if (w?.type === 'gadget' && c.fire && !(s.bits & P.T.ZIEHEN) && !u.sprint && !u.swim) g.gadget(u, w, dt, !u.trig); u.trig = c.fire;
  }
  // Schuss des Mitspielers: prüfen, dann mit Zeitausgleich fliegen lassen
  gastSchuss(c, s, zeit) {
    const g = this.g, u = c.u, id = this.waffen[s.waffe]; if (!u.alive || g.over || !id) return; const zurueck = clamp(this.jetzt - zeit, 0, MAXZEIT), o = { keim: s.keim, zurueck }; c.lag = zurueck;
    if (s.sitz) {
      const v = u.veh; if (!v) return; const S = v.def.seats[u.seat], q = v.wst[u.seat], zwei = S.weapon2 === id; if (!zwei && S.weapon !== id) return; const w = g.vw[id], gap = 60 / w.rpm; if ((zwei ? q.cd2 : q.cd) > gap * .5 || (w.mag && q.mag <= 0 && !(q.rl > 0 && q.rl < .4))) return; if (w.mag && q.mag <= 0) { q.mag = w.mag; q.rl = 0; } const d = { x: s.dx, y: s.dy, z: s.dz }; g.vorgabe = { d, o }; const L = clamp(s.weit, 6, 1500); if (u.seat === 0 && v.kind !== 'tank') u.zielPt = null; else u.zielPt = { x: s.x + s.dx * L, y: s.y + s.dy * L, z: s.z + s.dz * L };
      try { if (zwei) { q.cd2 = gap; const m = v.node(v.N.muzzle_coax ? 'muzzle_coax' : 'muzzle'); g.seatShot(v, u, w, m, d); } else g.fireSeat(v, u.seat, u, w, q); } finally { g.vorgabe = null; } return;
    }
    if (u.veh) return; const it = u.inv[id]; if (!it || it.s.type === 'gadget') return; const w = it.s, wurf = w.type === 'grenade'; if (wurf ? u.grenades <= 0 || u.throwT > .45 : (it.cdN || 0) > this.g.time + 30 / w.rpm) return; if (wurf) { u.grenades--; u.throwT = .9; } else it.cdN = this.g.time + 60 / w.rpm;
    const ex = u.p.x, ey = u.p.y + u.eye, ez = u.p.z; if (Math.hypot(s.x - ex, s.y - ey, s.z - ez) > 3 || !g.ph.clear(ex, ey, ez, s.x, s.y, s.z)) { s.x = ex; s.y = ey; s.z = ez; } const d = { x: s.dx, y: s.dy, z: s.dz }, m = { x: s.x + d.x * .75 + Math.cos(u.yaw) * .12, y: s.y - .16 + d.y * .75, z: s.z + d.z * .75 - Math.sin(u.yaw) * .12 }; g.vorgabe = { o }; u.shots++;
    g.arms.shoot({ x: s.x, y: s.y, z: s.z, dx: d.x, dy: d.y, dz: d.z, w, by: u, spread: Math.min(12, s.streu / 1000), mx: m.x, my: m.y, mz: m.z, tracer: u.shots % (w.type === 'lmg' ? 2 : 3) === 0 && !w.silent || w.type === 'sniper', inherit: wurf ? { x: u.v.x * .7, y: 0, z: u.v.z * .7 } : null }); g.vorgabe = null; u.lastShot = g.time; if (wurf) { g.sfx('grenade_pin', u.p, .7); return; } if (!w.silent) u.spotted = Math.max(u.spotted, 2); g.fx?.muzzle(m.x, m.y, m.z, d.x, d.y, d.z, w.type === 'pistol' ? .7 : w.type === 'launcher' ? 2 : 1, w.silent); g.sfx(w.sound, m, 1, w.silent ? 4 : 14);
  }
  bitte(c, m) {
    const g = this.g, u = c.u; if (m.e === 'ping') return this.an(c, { e: 'pong', t: m.t }); if (m.e === 'einsatz') { if (u.alive || u.respawn > .3 || g.over) return; if (m.team !== u.team && hat(g.data.map.teams, m.team) && !u.fest) this.seite(u, m.team); u.fest = true; const L = {}; for (const k of ['primary', 'secondary']) if (typeof m.loadout?.[k] === 'string') L[k] = m.loadout[k]; L.attachments = {}; for (const [k, a] of Object.entries(m.loadout?.attachments || {}).slice(0, 8)) if (hat(g.data.weapons, k) && a && typeof a === 'object') L.attachments[k] = Object.fromEntries(Object.entries(a).filter(([, x]) => hat(g.data.attachments, x)).slice(0, 6)); g.spawn(u, String(m.spawnId), hat(g.data.classes, m.classId) ? m.classId : u.classId, L); return; }
    if (!u.alive) return; const v = u.veh; if (m.e === 'ein') { if (v) return; const q = g.vehicles[m.v | 0]; if (q && g.near(u) === q) g.enter(u, q, Number.isInteger(m.s) && !q.seats[m.s] ? m.s : q.freeSeat()); else if (q && g.near(u)) g.enter(u, g.near(u)); } else if (m.e === 'aus') { if (v) g.leave(u); } else if (m.e === 'sitz') { if (v) g.switchSeat(u, clamp(m.s | 0, 0, v.seats.length - 1)); } else if (m.e === 'haken') { if (v && u.seat === 0 && v.def.hook) v.toggleHook(); }
    else if (m.e === 'marke') { let n = 0; for (const i of (m.l || []).slice(0, 40)) { const e = g.units.find(q => q.nid === i); if (e?.alive && e.team !== u.team) { if (!e.markiert) n++; e.spotted = 8; e.markiert = true; } } u.score += 10 * n; }
  }
  seite(u, team) { const g = this.g, b = g.brains.find(b => b.u.team === team); if (b) { if (b.u.veh) g.leave(b.u, true); Object.assign(b.u, { alive: false, deadT: 99, respawn: 1, team: u.team }); this.figuren([b.u]); } u.team = team; }
  // ---- Vergangenheit für den Zeitausgleich
  merken() { const t = this.jetzt, R = this.ring, l = R[R.length - 1]; if (l && t - l.t < 12) return; const e = R.length > 30 ? R.shift() : { m: new Map() }; e.t = t; for (const L of [this.g.units, this.g.vehicles]) for (const q of L) { const p = q.pos || q.p; let o = e.m.get(q); if (!o) e.m.set(q, o = {}); o.x = p.x; o.y = p.y; o.z = p.z; o.da = q.alive; } R.push(e); }
  // Verschiebt o um die Strecke, die q seit `ms` Millisekunden zurückgelegt hat
  frueher(q, ms, o) { const t = this.jetzt - ms, R = this.ring; let i = R.length - 1; while (i > 0 && R[i].t > t) i--; const a = R[i]?.m.get(q), b = R[Math.min(i + 1, R.length - 1)]?.m.get(q); if (!a?.da || !b) return o; const k = clamp((t - R[i].t) / Math.max(1, R[Math.min(i + 1, R.length - 1)].t - R[i].t), 0, 1), p = q.pos || q.p, dx = a.x + (b.x - a.x) * k - p.x, dy = a.y + (b.y - a.y) * k - p.y, dz = a.z + (b.z - a.z) * k - p.z; if (Math.hypot(dx, dy, dz) > 25) return o; o.x += dx; o.y += dy; o.z += dz; return o; }
  // ---- Meldungen aus der Simulation (src/game/arms.js)
  schuss(o) { if (!this.gaeste.size) return; const waffe = this.waffen.indexOf(o.w.id), v = o.skip; if (o.w.splash) o.pid = this.pid = this.pid % 65535 + 1; this.schuesse.push({ t: this.jetzt, von: o.by?.nid ?? 255, waffe, sitz: !!v, spur: o.tracer !== false, ziel: o.lock ? this.g.vehicles.indexOf(o.lock) : -1, erbt: o.inherit || null, keim: o.keim, streu: o.spread || 0, x: o.x, y: o.y, z: o.z, dx: o.dx, dy: o.dy, dz: o.dz, pid: o.pid || 0 }); }
  knall(p, x, y, z, wasser) { if (this.gaeste.size) this.knalle.push({ t: this.jetzt, von: p.by?.nid ?? 255, waffe: this.waffen.indexOf(p.w.id), wasser: !!wasser, x, y, z, pid: p.pid }); }
  markiert() { }
  // ---- Zustand verschicken
  zustand() {
    const g = this.g, t = this.jetzt, w = this.w.leer(); for (const u of g.units) P.figur(u, u.veh ? g.vehicles.indexOf(u.veh) : -1, this.Un, u.nid * P.NU); g.vehicles.forEach((v, i) => P.fahrzeug(v, v.hooked ? g.vehicles.indexOf(v.hooked) : -1, this.Vn, i * P.NV)); P.runde(g, this.Gn);
    w.u8(0).u8(P.ART.ZUSTAND).u8(0).u32(t); P.unterschied(w, this.U, this.Un, P.NU); P.unterschied(w, this.V, this.Vn, P.NV); P.unterschied(w, this.G, this.Gn, P.NG); w.vu(this.schuesse.length); for (const s of this.schuesse) { s.alter = t - s.t; P.schuss(w, s); } w.vu(this.knalle.length); for (const k of this.knalle) { k.alter = t - k.t; P.knall(w, k); } this.schuesse.length = this.knalle.length = 0; if (!this.gaeste.size) return; this.senden(w.fertig());
    for (const c of this.gaeste.values()) if (c.u) this.senden(P.eigen(c.id, t, c.epoche, c.cur === null ? -1 : c.u.veh ? c.cur : c.getan, c.u, c.u.veh ? g.vehicles.indexOf(c.u.veh) : -1));
  }
}
