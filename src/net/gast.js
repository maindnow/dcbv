// Mitspieler: spiegelt die Runde des Gastgebers. Eigene Figur und eigenes Fahrzeug werden sofort vorausgerechnet
// und sanft abgeglichen, alles andere läuft 100 ms versetzt und dadurch glatt.
import { Game } from '../game/game.js';
import { Unit, moveUnit, handleWeapon, neutral } from '../game/units.js';
import * as P from './paket.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), F = P.F, H = P.TAKT, hyp = Math.hypot;
export const VERZUG = 100;
export class Gast extends Game {
  // o: wie Game, dazu {start (Nachricht des Gastgebers), senden(bytes), uhr()}
  constructor(o) {
    super({ ...o, bots: 0 }); this.gast = true; this.netz = this; this.senden = o.senden; this.uhr = o.uhr || (() => performance.now()); this.ping = 0; this.letzt = this.uhr(); this.waffen = P.waffenListe(this.data); this.nid = new Map(); this.U = new Int32Array(P.MAXN * P.NU); this.V = new Int32Array(this.vehicles.length * P.NV); this.GZ = new Int32Array(P.NG); this.bilder = []; this.folge = []; this.versatz = null; this.voll = false; this.n = 0; this.rest = 0; this.epoche = -1; this.spur = []; this.offen = []; this.raus = []; this.ab = 1; this.merkF = {}; this.fehler = { x: 0, y: 0, z: 0 }; this.wahr = null; this.stand = null; this.abw = []; this.marken = []; this.pingT = 0; this.stat = { korrektur: 0, sprung: 0, abweichung: 0 };
    for (const v of this.vehicles) { v.damage = v.explode = v.idleCheck = v.runOver = v.release = () => { }; v.reset = () => { v.dead = 9; }; v.toggleHook = () => { this.bitte({ e: 'haken' }); return !!v.hooked || v.canHook(); }; } this.leise = Object.assign(Object.create(this), { sfx() { }, fx: null, netz: null });
    const S = o.start; this.figurenAn(S.figuren); this.me = this.nid.get(S.ich); this.me.isMe = true; this.me.bot = false; this.listeAn(S.liste); for (const e of S.spreng || []) this.sprengen?.(e, true);
  }
  // ---- Nachrichten vom Gastgeber
  binaer(b) { const l = new P.Leser(b); l.o = 1; const a = l.u8(); if (a === P.ART.ZUSTAND) this.zustandAn(l); else if (a === P.ART.EIGEN) this.eigenAn(P.eigenL(l)); else if (a === P.ART.JSON) this.ereignis(l.json()); }
  zustandAn(l) {
    const voll = l.u8(), t = l.u32(); if (voll) { this.U.fill(0); this.V.fill(0); this.GZ.fill(0); this.voll = true; this.bilder.length = 0; } if (!this.voll) return; P.anwenden(l, this.U, P.NU); P.anwenden(l, this.V, P.NV); P.anwenden(l, this.GZ, P.NG); P.rundeAn(this.GZ, this, { flagge: (f, a) => this.flagge(f, a, voll), ende: w => this.hooks.onEnd?.(w) });
    const n = this.uhr(), v = t - n; (this.vs ||= []).push(v); if (this.vs.length > 40) this.vs.shift(); const z = Math.max(...this.vs); if (this.versatz === null || Math.abs(z - this.versatz) > 250) { this.versatz = z; this.vs = [v]; } else this.versatz += (z - this.versatz) * .1;
    this.bilder.push({ t, U: this.U.slice(), V: this.V.slice() }); if (this.bilder.length > 30) this.bilder.shift();
    for (let i = l.vu(); i--;) { const s = P.schussL(l); if (this.nid.get(s.von) !== this.me) this.plan(t - s.alter, () => this.fremdSchuss(s)); } for (let i = l.vu(); i--;) { const k = P.knallL(l); if (this.nid.get(k.von) !== this.me) this.plan(t - k.alter, () => this.fremdKnall(k)); }
  }
  plan(t, f) { const L = this.folge; let i = L.length; while (i && L[i - 1].t > t) i--; L.splice(i, 0, { t, f }); }
  get zeit() { return this.versatz === null ? 0 : this.uhr() + this.versatz - VERZUG; }
  ereignis(m) {
    const me = this.me, U = i => this.nid.get(i); switch (m.e) {
      case 'figuren': this.figurenAn(m.l); break; case 'weg': { const u = U(m.u); if (u) { if (u.veh) this.frei(u); this.units.splice(this.units.indexOf(u), 1); this.nid.delete(m.u); this.U.fill(0, m.u * P.NU, (m.u + 1) * P.NU); } break; } case 'liste': this.listeAn(m.l); break;
      case 'treffer': if (m.k === 'kill') me.k++; this.ui.hitmarker(m.k); if (m.k !== 'head') this.sfx(m.k === 'kill' ? 'kill_confirm' : 'hitmarker', null, .8); break; case 'toast': this.ui.toast(m.t, m.k); break; case 'punkte': me.score += m.n; this.ui.score(m.t, m.n); break; case 'schaden': me.lastHurt = this.time; this.hooks.onHurt?.(m.n, U(m.by), null); break;
      case 'tod': { const u = U(m.u); if (!u) break; const f = () => this.tod(u, U(m.by), m.n); u === me ? f() : this.plan(m.t, f); break; } case 'spreng': this.plan(m.t, () => this.sprengen?.(m.s)); break; case 'pong': this.ping = lerp(this.ping || this.uhr() - m.t, this.uhr() - m.t, .3); break;
    }
  }
  figurenAn(L) { for (const k of L) { let u = this.nid.get(k.i); if (!u) { u = new Unit(k.n, k.t, { deadT: 99 }); u.nid = k.i; this.nid.set(k.i, u); this.units.push(u); } u.name = k.n; u.team = k.t; u.bot = !!k.b; if (u === this.me) { u.bot = false; this.neuLoad = k; if (u.alive) continue; } u.equip(this.data, this.data.classes[k.c] ? k.c : Object.keys(this.data.classes)[0], k.l); } }
  listeAn(L) { for (const [i, k, d, s] of L || []) { const u = this.nid.get(i); if (u) { u.k = k; u.d = d; u.score = s; } } }
  tod(u, by, name) { const v = u.veh; if (v) { if (u === this.me) Game.prototype.leave.call(this, u, true); else this.frei(u); } u.alive = false; u.hp = 0; u.deadT = 0; u.respawn = 5; this.ui.killfeed({ killer: by ? by.name : name, killerTeam: by?.team || u.team, weapon: name, victim: u.name, victimTeam: u.team }); this.hooks.onKill?.(u, by, name); }
  flagge(f, alt, still) { if (still) return; if (f.owner) { this.ui.toast(`${f.name}: ${this.data.map.teams[f.owner].name}`, f.owner === this.me.team ? 'good' : 'bad'); this.sfx(f.owner === this.me.team ? 'flag_capture' : 'flag_lost', null, .8); } else this.hooks.onNeutral?.(f); this.hooks.onFlag?.(f, alt); }
  // ---- Bitten an den Gastgeber: dieselben Aufrufe wie im Einzelspiel
  bitte(o) { this.senden(P.json(0, P.ART.BITTE, o)); }
  einsatz({ team, classId, loadout, spawnId }) { this.bitte({ e: 'einsatz', team, classId, loadout, spawnId }); }
  enter(u, v, i) { if (u === this.me) this.bitte({ e: 'ein', v: this.vehicles.indexOf(v), s: i }); return false; }
  leave(u) { if (u === this.me) this.bitte({ e: 'aus' }); }
  switchSeat(u, i) { if (u === this.me && u.veh && i < u.veh.seats.length && i !== u.seat) this.bitte({ e: 'sitz', s: i }); }
  markiert(e) { this.marken.push(e.nid); }
  hurt() { } kill() { } blast() { } crew() { } points() { }
  // ---- Schüsse
  schuss(o) { // jeder Schuss des örtlichen Rechners; eigene gehen an den Gastgeber
    if (o.fremd || o.by !== this.me) return; const sitz = !!o.skip, z = this.me.zielPt; o.spread = Math.round((o.spread || 0) * 1000) / 1000; this.raus.push({ waffe: this.waffen.indexOf(o.w.id), sitz, keim: o.keim, streu: Math.min(65535, Math.round(o.spread * 1000)), x: o.x, y: o.y, z: o.z, dx: o.dx, dy: o.dy, dz: o.dz, weit: sitz && z ? hyp(z.x - o.x, z.y - o.y, z.z - o.z) : 400 });
  }
  knall(p) { return !p.fremd; } // fremde Knalle meldet der Gastgeber
  frueher(q, ms, o) { return o; }
  fremdSchuss(s) {
    const u = this.nid.get(s.von), id = this.waffen[s.waffe]; if (!u || !id) return; const d = { x: s.dx, y: s.dy, z: s.dz }, ver = s.sitz ? u.veh : null, w = s.sitz ? this.vw[id] : u.inv[id]?.s || { id, ...this.data.weapons[id] }; if (!w) return; const o = { x: s.x, y: s.y, z: s.z, dx: d.x, dy: d.y, dz: d.z, w, by: u, spread: s.streu, keim: s.keim, tracer: s.spur, skip: ver, lock: this.vehicles[s.ziel] || null, inherit: s.erbt, fremd: true, pid: s.pid }; u.lastShot = this.time; u.shots++; let m = o;
    if (!s.sitz) { m = { x: s.x + d.x * .6 + Math.cos(u.yaw) * .12, y: s.y - .16 + d.y * .6, z: s.z + d.z * .6 - Math.sin(u.yaw) * .12 }; o.mx = m.x; o.my = m.y; o.mz = m.z; } else if (ver && !w.projectile) { const n = ver.node(ver.role(u.seat)[4] || 'muzzle'); if (hyp(n.x - s.x, n.y - s.y, n.z - s.z) < 12) { o.mx = n.x; o.my = n.y; o.mz = n.z; m = n; } } this.arms.shoot(o);
    if (w.type === 'grenade') { u.throwT = .9; this.sfx('grenade_pin', u.p, .7); return; } const h = w.projectile; if (s.sitz) { this.fx.muzzle(m.x, m.y, m.z, d.x, d.y, d.z, h === 'shell' ? 4 : h ? 1.6 : 1.5); this.sfx(w.sound, m, 1, 16); if (h === 'shell') { this.fx.dust(m.x, this.ph.height(m.x, m.z), m.z, d.x * 3, d.z * 3, 1.6); this.shakeAt(m, .5); } } else { this.fx.muzzle(m.x, m.y, m.z, d.x, d.y, d.z, w.type === 'pistol' ? .7 : w.type === 'launcher' ? 2 : 1, w.silent); this.sfx(w.sound, m, 1, w.silent ? 4 : 14); }
  }
  fremdKnall(k) { const id = this.waffen[k.waffe], w = this.vw[id] || this.data.weapons[id]; if (!w) return; const L = this.arms.list, i = L.findIndex(p => p.fremd && p.pid === k.pid); if (i >= 0) { L[i] = L[L.length - 1]; L.pop(); } this.arms.boom({ w: { ...w, id }, by: null, name: w.name, pid: 0 }, k.x, k.y, k.z, k.wasser); }
  // ---- Eigener Stand
  eigenAn(e) {
    const u = this.me; this.stand = e; if (!this.voll) return; if (e.alive || !u.alive) u.respawn = e.respawn; if (e.epoche !== this.epoche) return this.uebernehmen(e); if (!e.alive || !u.alive) return; if (e.hp < u.hp - .5) u.lastHurt = this.time; u.hp = e.hp;
    if (e.veh < 0) { if (e.ack > 0) this.abgleichen(e); } else if (e.fahrer && e.ack > 0) { const v = u.veh; this.fzAbgleich(v, e, e.ack); if (v?.hooked) { const L = this.vehicles.indexOf(v.hooked); if (L >= 0) this.fzAbgleich(v.hooked, this.rohF(L), e.ack); } } else if (e.veh >= 0 && !e.fahrer && u.veh) { const s = u.veh.wst[u.seat]; if (s && e.mag !== 255 && Math.abs(e.mag - s.mag) > 2) { s.mag = e.mag; s.rl = e.rl; } }
  }
  uebernehmen(e) { // neuer Abschnitt: Einstieg, Sitzwechsel, Aussteigen, Einsatz, Tod
    const u = this.me, war = u.veh, platz = u.seat, lebte = u.alive; this.epoche = e.epoche; this.spur.length = this.offen.length = this.raus.length = 0; this.ab = this.n + 1; this.rest = 0; this.fehler.x = this.fehler.y = this.fehler.z = 0; this.abw.length = 0; u.hp = e.hp; if (!e.alive) { this.wahr = null; if (lebte) { if (war) Game.prototype.leave.call(this, u, true); u.alive = false; u.deadT = 0; } return; } u.alive = true; u.deadT = 0; const V = e.veh >= 0 ? this.vehicles[e.veh] : null;
    if (!lebte) { const k = this.neuLoad; if (k) u.equip(this.data, k.c, k.l); u.stamina = 1; u.pitch = 0; u.chute = false; u.ads = 0; u.dmgBy.clear(); }
    if (V && (war !== V || platz !== e.seat)) { const wechsel = war === V, a = V.aim[e.seat]; if (war) { if (war.seats[platz] === u) war.seats[platz] = null; } const b = V.seats[e.seat]; if (b && b !== u) { b.veh = null; b.seat = -1; } V.seats[e.seat] = u; u.veh = V; u.seat = e.seat; V.team = u.team; u.ads = 0; u.rl = 0; u.stance = 'stand'; u.yaw = V.body.yaw() + (wechsel ? a.yaw : 0); u.pitch = wechsel ? a.pitch : 0; const s = V.wst[e.seat]; if (e.mag !== 255) s.mag = e.mag; s.rl = e.rl; s.heat = e.heat; s.over = e.over; s.cd = 0; if (e.fahrer) this.fzNeu(V, e); this.hooks.onEnter?.(V, e.seat, wechsel); }
    else if (!V) { if (war) { if (war.seats[platz] === u) war.seats[platz] = null; u.veh = null; u.seat = -1; u.pitch = clamp(u.pitch, -.6, .6); u.draw = .4; this.hooks.onLeave?.(war); } this.wahr = { p: { ...e.p }, v: { ...e.v } }; this.setzen(u, e); if (!lebte) { const f = this.flags.filter(q => q.owner !== u.team).sort((a, b) => hyp(a.x - u.p.x, a.z - u.p.z) - hyp(b.x - u.p.x, b.z - u.p.z))[0]; u.yaw = f ? Math.atan2(-(f.x - u.p.x), -(f.z - u.p.z)) : 0; } }
    if (!lebte) this.hooks.onSpawn?.(u);
  }
  setzen(u, e) { Object.assign(u.p, e.p); Object.assign(u.v, e.v); u.ground = e.ground; u.chute = e.chute; u.swim = e.swim; u.stamina = e.stamina; u.ads = e.ads; u.eye = e.eye; }
  sichern(u) { return { p: { ...u.p }, v: { ...u.v }, ground: u.ground, chute: u.chute, swim: u.swim, stamina: u.stamina, ads: u.ads, eye: u.eye }; }
  // Ein fester Schritt der eigenen Figur
  gehe(u, s, g) { const y = u.yaw, p = u.pitch, r = u.rl, d = u.draw; u.yaw = s.yaw * P.WINKEL; u.rl = s.bits & P.T.LADEN ? .1 : 0; u.draw = s.bits & P.T.ZIEHEN ? .1 : 0; const a = u.active; u.active = s.active; moveUnit(g, u, P.befehl(s, this._b ||= {}), H); u.yaw = y; u.pitch = p; u.rl = r; u.draw = d; u.active = a; }
  abgleichen(e) {
    const L = this.spur; while (L.length && L[0].n < e.ack) L.shift(); const h = L[0]; if (!h || h.n !== e.ack || !this.wahr) return; const d = hyp(h.s.p.x - e.p.x, h.s.p.y - e.p.y, h.s.p.z - e.p.z); this.stat.abweichung = d; if (d < .02 && hyp(h.s.v.x - e.v.x, h.s.v.y - e.v.y, h.s.v.z - e.v.z) < .2 && h.s.ground === e.ground) return;
    const u = this.me, zeig = { ...u.p }, alt = { ...this.wahr.p }, land = u.land, spr = u.sprint, stT = u.stepT, st = u.stance, hh = u.h; this.setzen(u, e); h.s = this.sichern(u); for (let i = 1; i < L.length; i++) { this.gehe(u, L[i].e, this.leise); L[i].s = this.sichern(u); } const n = u.p; this.wahr = { p: { ...n }, v: { ...u.v } }; const f = this.fehler; if (d > 4) { f.x = f.y = f.z = 0; this.stat.sprung++; } else { f.x += alt.x - n.x; f.y += alt.y - n.y; f.z += alt.z - n.z; this.stat.korrektur++; } if (this.vorP) { this.vorP.x += n.x - alt.x; this.vorP.y += n.y - alt.y; this.vorP.z += n.z - alt.z; } Object.assign(u.p, zeig); u.land = land; u.sprint = spr; u.stepT = stT; u.stance = st; u.h = hh;
  }
  // ---- Eigenes Fahrzeug: weiche Korrektur gegen den eigenen Verlauf zur selben Schrittnummer
  fzNeu(v, e) { const b = v.body; Object.assign(b.p, e.p); b.q = [...e.q]; Object.assign(b.v, e.v); Object.assign(b.w, e.w); b.basis(); v.rotor = e.rotor; v.throttle = e.throttle; v.steer = e.steer; v.rest = false; this.fzSpur(v); }
  fzSpur(v) { v.nz = { L: [], K: { p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], q: [0, 0, 0] }, R: { p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], q: [0, 0, 0] } }; }
  fzMerken(v) { const b = v.body, N = v.nz, K = N.K; N.L.push({ n: this.n + this.rest / H, p: [b.p.x, b.p.y, b.p.z], v: [b.v.x, b.v.y, b.v.z], w: [b.w.x, b.w.y, b.w.z], q: [...b.q], K: { p: [...K.p], v: [...K.v], w: [...K.w], q: [...K.q] } }); if (N.L.length > 240) N.L.shift(); }
  fzAbgleich(v, e, ack) {
    const N = v?.nz, L = N?.L; if (!L?.length || ack < L[0].n) return; while (L.length > 2 && L[1].n <= ack) L.shift(); const a = L[0], b = L[1]; if (!b || ack < a.n) return; const k = clamp((ack - a.n) / Math.max(1e-6, b.n - a.n), 0, 1), M = (x, y) => x.map((c, i) => lerp(c, y[i], k)), E = { p: [e.p.x, e.p.y, e.p.z], v: [e.v.x, e.v.y, e.v.z], w: [e.w.x, e.w.y, e.w.z] };
    const h = M(a.q, b.q), l = 1 / hyp(...h), q = drehung(e.q, h.map(x => x * l)), f = { p: null, v: null, w: null, q }; for (const s of ['p', 'v', 'w']) f[s] = E[s].map((c, i) => c - lerp(a[s][i], b[s][i], k)); const weit = hyp(...f.p); this.stat.fz = weit; if (weit > 12 || hyp(...q) > 1.2) { this.stat.sprung++; this.fzNeu(v, { ...e, rotor: e.rotor ?? v.rotor, throttle: e.throttle ?? v.throttle, steer: e.steer ?? v.steer }); return; }
    for (const s of ['p', 'v', 'w', 'q']) N.R[s] = f[s].map((c, i) => c - (N.K[s][i] - lerp(a.K[s][i], b.K[s][i], k))); if (e.rotor !== undefined) v.rotor += (e.rotor - v.rotor) * .2;
  }
  fzKorrektur(v, dt) { const N = v.nz, b = v.body, k = 1 - Math.exp(-7 * dt), x = s => N.R[s].map((c, i) => { const d = c * k; N.R[s][i] -= d; N.K[s][i] += d; return d; }); let d = x('p'); b.p.x += d[0]; b.p.y += d[1]; b.p.z += d[2]; d = x('v'); b.v.x += d[0]; b.v.y += d[1]; b.v.z += d[2]; d = x('w'); b.w.x += d[0]; b.w.y += d[1]; b.w.z += d[2]; d = x('q'); const [X, Y, Z, S] = b.q, q = b.q; q[0] += .5 * (d[0] * S + d[1] * Z - d[2] * Y); q[1] += .5 * (d[1] * S + d[2] * X - d[0] * Z); q[2] += .5 * (d[2] * S + d[0] * Y - d[1] * X); q[3] -= .5 * (d[0] * X + d[1] * Y + d[2] * Z); const l = 1 / hyp(...q); for (let i = 0; i < 4; i++) q[i] *= l; b.basis(); }
  rohF(i) { const V = this.V, o = i * P.NV; return { p: { x: V[o] / 512, y: V[o + 1] / 512, z: V[o + 2] / 512 }, q: [V[o + 3], V[o + 4], V[o + 5], V[o + 6]].map(x => x / 16384), v: { x: V[o + 7] / 32, y: V[o + 8] / 32, z: V[o + 9] / 32 }, w: { x: V[o + 10] / 128, y: V[o + 11] / 128, z: V[o + 12] / 128 } }; }
  // ---- Bildtakt
  update() {
    const t = this.uhr(), dt = clamp((t - this.letzt) / 1000, 0, .25); this.letzt = t; if (dt <= 0) return; this.time += dt; this.fx.begin(); if (!this.over) this.left = Math.max(0, this.left - dt); const tr = this.zeit; while (this.folge.length && this.folge[0].t <= tr) { try { this.folge.shift().f(); } catch (e) { console.error('Netz:', e); } } this.spiegeln(tr, dt); this.selbst(dt); this.arms.update(dt); if ((this.pingT -= dt) <= 0) { this.pingT = 1; this.bitte({ e: 'ping', t: this.uhr() }); }
    if (this.marken.length) { this.bitte({ e: 'marke', l: this.marken.splice(0) }); }
  }
  selbst(dt) {
    const u = this.me, c = u.cmd, v = u.veh; if (!u.alive || this.epoche < 0) return; u.repairing = false; const M = this.merkF; if (c && !v) for (const k of ['fire', 'grenade', 'reload', 'jump']) M[k] ||= c[k]; if (v) M.fire = M.grenade = M.reload = M.jump = false; this.rest += dt; const bits = s => (s.fire && 1) | (s.aim && 2) | (s.jump && 4) | (s.crouch && 8) | (s.sprint && 16) | (u.rl > 0 && 32) | (u.draw > 0 && 64) | (s.ctl?.brake && 128);
    if (!v && this.wahr) { Object.assign(u.p, this.wahr.p); Object.assign(u.v, this.wahr.v); } let halt = false;
    while (this.rest >= H && !halt) { this.rest -= H; this.n++; const q = { ...(c || NEU), ...(v ? null : M) }; if (this.over) q.fire = q.aim = false; const s = P.schritt(q, u, bits(q)); this.offen.push(s); if (v) continue; this.vorP = { ...u.p }; this.gehe(u, s, this); this.spur.push({ n: this.n, e: s, s: this.sichern(u) }); if (this.spur.length > 200) this.spur.shift(); if (!this.over) handleWeapon(this, u, q, H); M.fire = M.grenade = M.reload = M.jump = false; }
    if (!v && this.wahr) { this.wahr = { p: { ...u.p }, v: { ...u.v } }; const f = this.fehler, e = Math.exp(-11 * dt), k = this.rest / H, a = this.vorP || u.p; f.x *= e; f.y *= e; f.z *= e; u.p.x = lerp(a.x, u.p.x, k) + f.x; u.p.y = lerp(a.y, u.p.y, k) + f.y; u.p.z = lerp(a.z, u.p.z, k) + f.z; u.speed = hyp(u.v.x, u.v.z); }
    if (v) this.fahren(v, u, dt); if (this.offen.length >= 2 || this.raus.length) { this.senden(P.eingabe({ epoche: this.epoche, fahrzeug: !!v, ab: this.ab, zeit: Math.max(0, this.zeit), schritte: this.offen.splice(0, 60), zielPt: v ? u.zielPt : null, schuesse: this.raus.splice(0, 24) })); this.ab = this.n + 1 - this.offen.length; }
  }
  fahren(v, u, dt) {
    if (u.seat === 0 && v.alive) { if (!v.nz) this.fzSpur(v); v.ctl = u.cmd?.ctl || neutral(); const M = v.hooked ? [v, v.hooked] : [v]; for (const q of M) { if (!q.nz) this.fzSpur(q); this.fzKorrektur(q, dt); const s = q.seats; q.alive = true; q.update(dt); q.seats = s; } this.stossen(v); for (const q of M) this.fzMerken(q); } this.seatUpdate(v, dt, u); this.lockUpdate(v, dt);
  }
  stossen(v) { for (const o of this.vehicles) { if (o === v || o === v.hooked || hyp(o.pos.x - v.pos.x, o.pos.z - v.pos.z) > 12) continue; const b = o.body, s = { p: { ...b.p }, v: { ...b.v } }; Game.prototype.collideVehicles.call({ vehicles: [v, o], sfx() { } }); Object.assign(b.p, s.p); Object.assign(b.v, s.v); } }
  frei(u) { const v = u.veh; if (v && v.seats[u.seat] === u) v.seats[u.seat] = null; u.veh = null; u.seat = -1; }
  // Andere Figuren und Fahrzeuge zwischen zwei Zuständen
  spiegeln(tr, dt) {
    const B = this.bilder; if (!B.length) return; let i = B.length - 1; while (i > 0 && B[i].t > tr) i--; if (i > 0) { B.splice(0, i); i = 0; } const a = B[0], b = B[1] || a, k = b === a ? 0 : clamp((tr - a.t) / (b.t - a.t), 0, 1), me = this.me; this.weiter = b === a ? Math.min(100, Math.max(0, tr - a.t)) / 1000 : 0; this.vehicles.forEach((v, j) => this.fzSpiegeln(v, a.V, b.V, j * P.NV, k, dt));
    for (const u of this.units) {
      if (u === me) { if (!u.alive) u.deadT = (u.deadT || 0) + dt, u.respawn -= dt; continue; } const o = u.nid * P.NU, A = a.U, C = b.U, f = A[o + 5], lebt = !!(f & F.LEBT) && (u.alive || !(u.deadT < 1)), c = A[o + 6], w = c >> 3 & 63, st = (c >> 9) - 1; if (!lebt) { if (u.alive) { this.frei(u); u.alive = false; u.deadT = 0; u.deathAnim = f & F.TOD2 ? 'death_2' : 'death_1'; } u.deadT = (u.deadT || 0) + dt; } else if (!u.alive) { u.alive = true; u.deadT = 0; u.hp = 100; u.stepT = 0; }
      const x = A[o] / 64, y = A[o + 1] / 64, z = A[o + 2] / 64, q = Math.abs(C[o] - A[o]) + Math.abs(C[o + 2] - A[o + 2]) > 64 * 6 || !!(C[o + 5] & F.LEBT) !== !!(f & F.LEBT) ? 0 : k, ox = u.p.x, oz = u.p.z, V = lebt && w ? this.vehicles[w - 1] : null; if (V !== u.veh || st !== u.seat) { this.frei(u); if (V && (!V.seats[st] || V.seats[st] !== me)) { u.veh = V; u.seat = st; V.seats[st] = u; } } if (!lebt) u.deathAnim = f & F.TOD2 ? 'death_2' : 'death_1';
      if (u.veh) { const p = u.veh.pos; u.p.x = p.x; u.p.y = p.y - u.veh.cy; u.p.z = p.z; Object.assign(u.v, u.veh.body.v); } else { u.p.x = x + (C[o] / 64 - x) * q; u.p.y = y + (C[o + 1] / 64 - y) * q; u.p.z = z + (C[o + 2] / 64 - z) * q; const g = 1 - Math.exp(-14 * dt), s = (b.t - a.t) / 1000; if (s > 0) { const e = q ? 1 / s : 0; u.v.x += ((C[o] - A[o]) / 64 * e - u.v.x) * g; u.v.y = (C[o + 1] - A[o + 1]) / 64 * e; u.v.z += ((C[o + 2] - A[o + 2]) / 64 * e - u.v.z) * g; } u.speed = hyp(u.v.x, u.v.z); }
      const ya = A[o + 3] / 8192; u.yaw = wrap(ya + wrap(C[o + 3] / 8192 - ya) * k); u.pitch = lerp(A[o + 4], C[o + 4], k) / 64; u.ground = !!(f & F.BODEN); u.swim = !!(f & F.WASSER); u.stance = u.swim ? 'swim' : f & F.DUCK ? 'crouch' : 'stand'; u.h = u.stance === 'stand' ? 1.8 : u.stance === 'crouch' ? 1.28 : .5; u.eye = u.stance === 'crouch' ? 1.12 : 1.66; u.chute = !!(f & F.SCHIRM); u.sprint = !!(f & F.SPRINT); u.ads = f & F.ZIELT ? 1 : 0; if (!(u.rl > 0) && f & F.LADEN && lebt) this.sfx('reload_mag_in', u.p, .5); u.rl = f & F.LADEN ? 1 : 0; u.throwT = f & F.WURF ? .6 : Math.min(.3, Math.max(0, u.throwT - dt)); u.markiert = !!(f & F.MARKE); u.spotted = f & F.GESEHEN ? .3 : 0; if ((c & 7) < u.slots.length) u.active = c & 7;
      if (lebt && !u.veh && u.ground && u.speed > 1) { u.stepT += Math.min(1, hyp(u.p.x - ox, u.p.z - oz)); if (u.stepT > (u.sprint ? 2.5 : u.stance === 'crouch' ? 1.6 : 2.05)) { u.stepT = 0; const n = this.ph.water(u.p.x, u.p.z) - u.p.y > .1; this.ph.ground(u.p.x, u.p.z, u.p.y + .5); const box = this.ph.groundBox; this.sfx('step_' + (n ? 'water' : box ? (box.mat === 'metal' ? 'metal' : 'stone') : 'sand'), u.p, u.stance === 'crouch' ? .25 : .8, 4); if (u.sprint && !box) this.fx.dust(u.p.x, u.p.y, u.p.z, u.v.x * .1, u.v.z * .1, .25); } }
    }
  }
  fzSpiegeln(v, A, C, o, k, dt) {
    const f = A[o + 14], lebt = !!(f & 1), b = v.body, me = this.me; v.hp = A[o + 13]; v.team = f & 2 ? 'garde' : 'kestrel'; const hk = A[o + 19] ? this.vehicles[A[o + 19] - 1] : null; if (v.hooked !== hk) { this.sfx(hk ? 'hook_attach' : 'hook_release', v.pos, 1); if (v.hooked) { v.hooked.hookedBy = null; v.hooked.nz = null; } v.hooked = hk; if (hk) hk.hookedBy = v; }
    if (v.alive && !lebt) { v.alive = false; const p = v.pos; if (v.gesehen) { this.fx.explosion(p.x, p.y + .3, p.z, v.kind === 'tank' ? 1.7 : 1.4); this.sfx('explosion_big', p, 1.2, 14); this.shakeAt(p, 1.3); v.burnT = 16; } v.setBurn(true); if (v.gesehen) this.hooks.onWrack?.(v); v.nz = null; } else if (!v.alive && lebt) { v.alive = true; v.setBurn(false); v.wst.forEach((s, i) => { const w = this.vw[v.weaponOf(i)]; s.mag = w?.mag; s.heat = 0; s.over = false; s.rl = 0; }); } v.gesehen = true;
    const fahre = me.veh === v && me.seat === 0 && me.alive, last = me.veh?.hooked === v && me.seat === 0 && me.alive; if (!(fahre || last) || !lebt) {
      v.nz = null; const sp = Math.abs(C[o] - A[o]) + Math.abs(C[o + 1] - A[o + 1]) + Math.abs(C[o + 2] - A[o + 2]) > 512 * 12, q = sp ? 0 : k, L = i => A[o + i] + (C[o + i] - A[o + i]) * q, e = this.weiter; b.v.x = L(7) / 32; b.v.y = L(8) / 32; b.v.z = L(9) / 32; b.w.x = L(10) / 128; b.w.y = L(11) / 128; b.w.z = L(12) / 128; b.p.x = L(0) / 512 + b.v.x * e; b.p.y = L(1) / 512 + b.v.y * e; b.p.z = L(2) / 512 + b.v.z * e;
      let s = 0; for (let i = 3; i < 7; i++) s += A[o + i] * C[o + i]; s = s < 0 ? -1 : 1; const Q = [3, 4, 5, 6].map(i => A[o + i] + (C[o + i] * s - A[o + i]) * q), l = 1 / (hyp(...Q) || 1); for (let i = 0; i < 4; i++) b.q[i] = Q[i] * l; if (!A[o + 3] && !A[o + 4] && !A[o + 5] && !A[o + 6]) b.q = [0, 0, 0, 1]; b.basis(); v.rotor = L(15) / 100; v.throttle = L(16) / 50; v.steer = L(17) / 200; v.ctl = v.ctl || neutral(); v.ctl.f = A[o + 18] / 10; this.fzBild(v, dt);
    }
    v.def.seats.forEach((S, i) => { if (v.seats[i] === me) return; const a = v.aim[i], y = A[o + 20 + i * 2] / 4096; a.yaw = wrap(y + wrap(C[o + 20 + i * 2] / 4096 - y) * k); a.pitch = lerp(A[o + 21 + i * 2], C[o + 21 + i * 2], k) / 4096; }); if (!(fahre || last) || !lebt) v.sync(dt); for (const s of v.wst) { if (v !== me.veh) { s.heat = 0; } }
  }
  // Räder, Ketten, Staub und Rauch der gespiegelten Fahrzeuge
  fzBild(v, dt) {
    const b = v.body, d = b.dir(0, 0, -1, {}), vf = b.v.x * d.x + b.v.y * d.y + b.v.z * d.z, ph = this.ph, m = hyp(b.v.x, b.v.z); v.speed = v.kind === 'heli' ? m : vf; if (!v.alive) { v.burnT -= dt; if (v.burnT > 0 && Math.random() < dt * 14) this.fx.fire(b.p.x, b.p.y + .3, b.p.z, 1.2); } else if (v.hp < v.def.hp * .35 && Math.random() < dt * 9) this.fx.trail(b.p.x, b.p.y + .9, b.p.z, 1.4);
    if (v.kind === 'heli') { v.agl = b.p.y - v.cy - ph.ground(b.p.x, b.p.z, b.p.y); if (v.rotor > .5 && v.agl < 16 && Math.random() < dt * 34 * (1 - v.agl / 16)) { const a = Math.random() * 6.28, q = 3 + Math.random() * 3.5, x = b.p.x + Math.cos(a) * q, z = b.p.z + Math.sin(a) * q; this.fx.dust(x, ph.height(x, z), z, Math.cos(a) * 11, Math.sin(a) * 11, 1.5); } return; }
    if (m < .05 && v.steht) return; v.steht = m < .05; if (v.kind === 'tank') { v.trL = (v.trL || 0) + (vf - b.w.y * -1.25) * dt; v.trR = (v.trR || 0) + (vf - b.w.y * 1.25) * dt; } const rest = v.kind === 'car' ? .26 : .24; for (const w of v.wheels) { const p = b.point(w.x, w.y - v.cy, w.z, _p), g = ph.ground(p.x, p.z, p.y + .7), c = clamp(rest + w.r - (p.y - g), 0, rest * 2.2); w.c = lerp(w.c, c, 1 - Math.exp(-20 * dt)); w.spin = vf / w.r; if (c > 0 && Math.abs(vf) > 3 && Math.random() < dt * Math.abs(vf) * .5) this.fx.dust(p.x, g, p.z, b.v.x * .25, b.v.z * .25, v.kind === 'tank' ? 1.05 : .55 + Math.min(1, Math.abs(vf) / 22)); }
  }
}
// Drehvektor von h nach e (Weltachsen)
export function drehung(e, h) { const [a, b, c, d] = [-h[0], -h[1], -h[2], h[3]], [x, y, z, w] = e; let X = w * a + x * d + y * c - z * b, Y = w * b - x * c + y * d + z * a, Z = w * c + x * b - y * a + z * d, W = w * d - x * a - y * b - z * c; if (W < 0) { X = -X; Y = -Y; Z = -Z; W = -W; } const s = hyp(X, Y, Z); if (s < 1e-8) return [0, 0, 0]; const t = 2 * Math.atan2(s, W) / s; return [X * t, Y * t, Z * t]; }
const NEU = { x: 0, y: 0 }, _p = {};
