// Bauteile fuer dichte Orte: Waende mit echten Oeffnungen, gebrochenen Kanten und leichter Boeschung, Balken, Laeden, Boegen, Treppen, Stoffbahnen, Kabel.
// Bild und Kollision sind getrennt: gezeichnet wird nur, was man sehen kann; Kollision bleibt bei gedrehten Quadern je Wandstueck.
// aLayer traegt im Bruchteil (0 bis .49) die Alterung: Abplatzungen und Staub, siehe fassade.js
import { L } from './layers.js'; import { DX, DZ } from './wfc.js';
export const UVK = { [L.plaster]: .5, [L.stucco]: .5, [L.blocks]: .5, [L.planks]: .62, [L.cloth]: 1.7, [L.slab]: .38, [L.iron]: .45, [L.steel]: .5, [L.concrete]: .5, [L.painted]: .4 };
export const TIEF = .36, HOCH = 3.1, DECKE = .22;
const r1 = Math.SQRT1_2, glatt = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, misch = (a, b, t) => a + (b - a) * t;
const hs = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function rausch(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k); let v = 0; for (let n = 0; n < 8; n++) v += hs(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2)) * (n & 1 ? a : 1 - a) * (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c); return v * 2 - 1; }
export class Rahmen { // Ort und Drehung eines Hauses; lokale Achsen x, y, z
  constructor(x, z, yaw = 0) { Object.assign(this, { x, z, yaw, c: Math.cos(yaw), s: Math.sin(yaw) }); }
  p(a, y, f) { return [this.x + a * this.c + f * this.s, y, this.z - a * this.s + f * this.c]; }
  n(a, y, f) { return [a * this.c + f * this.s, y, -a * this.s + f * this.c]; }
}
// Wandseite einer Zelle: u nach rechts (von aussen gesehen), w nach aussen, 0 = Zellgrenze
export class Seite {
  constructor(R, cx, cz, d, halb = 2) { Object.assign(this, { R, cx, cz, d, halb, nx: DX[d], nz: DZ[d], tx: DZ[d], tz: -DX[d] }); this.yaw = R.yaw + Math.atan2(this.nx, this.nz); this.lauf = cx * this.tx + cz * this.tz; }
  p(u, y, w) { const f = this.halb + w; return this.R.p(this.cx + this.tx * u + this.nx * f, y, this.cz + this.tz * u + this.nz * f); }
  n(u, y, w) { return this.R.n(this.tx * u + this.nx * w, y, this.tz * u + this.nz * w); }
}
// Gitterflaeche ueber Stuetzstellen us (nach rechts) und ys (nach oben), von vorne gesehen; f -> [ort, normale]
export function gitter(B, us, ys, f, lay, tint, alter, uvf) {
  const k0 = B.pos.length / 3, W = us.length; for (const y of ys) for (const u of us) { const [p, n] = f(u, y), a = alter ? Math.max(0, Math.min(.97, alter(u, y))) : 0, q = uvf(u, y, p); B.pos.push(p[0], p[1], p[2]); B.nor.push(n[0], n[1], n[2]); B.uv.push(q[0], q[1]); B.lay.push(lay + a * .49); B.tint.push(tint[0], tint[1], tint[2]); }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = k0 + j * W + i, b = a + 1, c = a + W + 1, d = a + W; B.idx.push(a, b, c, a, c, d); }
}
export const teile = (a, b, s) => { const n = Math.max(1, Math.round((b - a) / s)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
const SEITEN = [[[1, 0, 0], [0, 0, -1], [0, 1, 0], 'r'], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 'l'], [[0, 1, 0], [1, 0, 0], [0, 0, -1], 'o'], [[0, -1, 0], [1, 0, 0], [0, 0, 1], 'u'], [[0, 0, 1], [1, 0, 0], [0, 1, 0], 'v'], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 'h']];
// Leichter Quader ohne Fase, Maserung entlang der laengsten Seite. o: neig (um X), roll (um Z), ohne: Flaechen weglassen (r l o u v h), solid
export function klotz(B, x, y, z, sx, sy, sz, yaw, lay, tint, o = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(o.neig || 0), sp = Math.sin(o.neig || 0), cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0), k = o.uv || UVK[lay] || .5, off = Math.abs(x * 1.7 + z * 2.3 + y) % 5, H = [sx / 2, sy / 2, sz / 2], lang = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2, la = lay + (o.alter || 0) * .49;
  const D = (a, e, f) => { const a1 = a * cr - e * sr, e1 = a * sr + e * cr, e2 = e1 * cp - f * sp, f2 = e1 * sp + f * cp; return [a1 * c + f2 * s, e2, -a1 * s + f2 * c]; };
  for (const [n, u, v, t] of SEITEN) {
    if (o.ohne?.includes(t)) continue; const hu = Math.abs(u[0]) * H[0] + Math.abs(u[2]) * H[2], hv = Math.abs(v[1]) * H[1] + Math.abs(v[2]) * H[2], hn = Math.abs(n[0]) * H[0] + Math.abs(n[1]) * H[1] + Math.abs(n[2]) * H[2], laengs = Math.abs(u[lang]) > .5, P = [], U = [];
    for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = D(n[0] * hn + u[0] * a * hu + v[0] * e * hv, n[1] * hn + u[1] * a * hu + v[1] * e * hv, n[2] * hn + u[2] * a * hu + v[2] * e * hv); P.push([x + q[0], y + q[1], z + q[2]]); U.push(...(laengs ? [(e * hv + off) * k, (a * hu + off) * k] : [(a * hu + off) * k, (e * hv + off) * k])); }
    B.quad(...P, D(...n), la, tint, U);
  }
  if (o.solid) B.ph.addBox(x, y, z, Math.abs(H[0] * cr) + Math.abs(H[1] * sr), Math.abs(H[1] * cr * cp) + Math.abs(H[0] * sr) + Math.abs(H[2] * sp), H[2] * cp + H[1] * Math.abs(sp), yaw, o.mat || 'wood', { lay, tint, uvk: k, fest: o.fest });
}
export const anWand = (B, S, u, y, w, su, sy, sw, lay, tint, o = {}) => { const p = S.p(u, y, w); klotz(B, p[0], p[1], p[2], su, sy, sw, S.yaw, lay, tint, o); };
const BOESCH = .013;
// Ein Wandstueck u0..u1, y0..y1 mit Aussenhaut, Innenhaut und eigenem Kollisionsquader. A: Stil {lay, tint, innen, innenTint, wetter, off}; yb: Fusshoehe der Wand
function wandStueck(B, S, u0, u1, y0, y1, A, yb, o) {
  if (u1 - u0 < .03 || y1 - y0 < .03) return; const D = o.tief || TIEF, k = UVK[A.lay], lean = y => -(y - yb) * BOESCH, h = S.halb, L0 = o.eckL && u0 < -h + .02, R0 = o.eckR && u1 > h - .02, ua = L0 ? -h + .1 : u0, ub = R0 ? h - .1 : u1, us0 = S.lauf + A.off;
  const ys = teile(y0, y1, 1.15); if (y0 < yb + .05 && y1 > yb + .8) ys.splice(1, 0, yb + .42);
  const nrm = (u, y) => { const p = S.p(u, y, 0), a = rausch(p[0] * .8 + 9, y * .8, p[2] * .8) * .1, b = rausch(p[0] * .8, y * .8 + 31, p[2] * .8) * .08, l = 1 / Math.hypot(a, 1, b); return S.n(a * l, b * l, l); };
  const alt = (u, y) => A.wetter + (o.oben ? glatt(o.oben - .5, o.oben, y) * .22 : 0) + glatt(yb + .8, yb - .1, y) * .6 + rausch(u * .7 + S.cx, y * .5, S.cz + S.d) * .16;
  if (!o.keinAussen) { if (ub - ua > .02) gitter(B, teile(ua, ub, 1.2), ys, (u, y) => [S.p(u, y, lean(y)), nrm(u, y)], A.lay, A.tint, alt, (u, y) => [(u + us0) * k, y * k]);
    for (const e of [L0 ? -1 : 0, R0 ? 1 : 0]) if (e) { const w = h - .1, a = [0, Math.PI / 8, Math.PI / 4]; gitter(B, e > 0 ? a : a.map(v => -v).reverse(), ys, (q, y) => { const s = Math.sin(Math.abs(q)), c = Math.cos(q), l = lean(y); return [S.p(e * (w + s * .1 + l), y, -.1 + c * .1 + l), S.n(e * s, 0, c)]; }, A.lay, A.tint.map(v => v * 1.06), (q, y) => alt(0, y) + .12, (q, y) => [(e * w + q * .1 + us0) * k, y * k]); } }
  if (!o.keinInnen) { const ki = UVK[A.innen], ia = Math.max(u0, o.il ?? -9), ib = Math.min(u1, o.ir ?? 9); if (ib - ia > .02) gitter(B, [ib, ia], teile(y0, y1, 1.6), (u, y) => [S.p(u, y, -D), S.n(0, 0, -1)], A.innen, A.innenTint, () => A.wetter * .4, (u, y) => [(-u + A.off) * ki, y * ki]); }
  if (o.kappeR && u1 >= (o.bisR ?? h) - .01) gitter(B, [0, 1], [y0, y1], (q, y) => [S.p(u1, y, -q * D), S.n(1, 0, 0)], A.lay, A.tint, () => A.wetter, (q, y) => [q * D * k, y * k]);
  if (o.kappeL && u0 <= (o.vonL ?? -h) + .01) gitter(B, [1, 0], [y0, y1], (q, y) => [S.p(u0, y, -q * D), S.n(-1, 0, 0)], A.lay, A.tint, () => A.wetter, (q, y) => [-q * D * k, y * k]);
  const m = S.p((u0 + u1) / 2, 0, -D / 2); B.ph.addBox(m[0], (y0 + y1) / 2, m[2], (u1 - u0) / 2, (y1 - y0) / 2, D / 2, S.yaw, 'stone', { lay: A.lay, tint: A.tint, uvk: k, ...o.extra });
}
// Laibung mit gebrochener Aussenkante
function laibung(B, S, q, A, yb, D) {
  const { u0, u1, y0, y1 } = q, k = UVK[A.lay], l = y => -(y - yb) * BOESCH, f = .035, hell = A.tint.map(v => v * 1.06), al = A.lay + Math.min(.45, (A.wetter + .15) * .49), T = D - f;
  const paar = (tief, fase, n, a, b) => { B.quad(...tief, S.n(...n), al, A.tint, [0, a, T, a, T, b, 0, b].map(v => v * k)); B.quad(...fase, S.n(n[0] * r1, n[1] * r1, r1), al, hell, [0, a, f, a, f, b, 0, b].map(v => v * k)); }, P = S.p.bind(S);
  paar([P(u0, y0, l(y0) - f), P(u0, y0, -D), P(u0, y1, -D), P(u0, y1, l(y1) - f)], [P(u0 - f, y0, l(y0)), P(u0, y0, l(y0) - f), P(u0, y1, l(y1) - f), P(u0 - f, y1, l(y1))], [1, 0, 0], y0, y1);
  paar([P(u1, y0, -D), P(u1, y0, l(y0) - f), P(u1, y1, l(y1) - f), P(u1, y1, -D)], [P(u1, y0, l(y0) - f), P(u1 + f, y0, l(y0)), P(u1 + f, y1, l(y1)), P(u1, y1, l(y1) - f)], [-1, 0, 0], y0, y1);
  if (y0 > yb + .1) paar([P(u0, y0, l(y0) - f), P(u1, y0, l(y0) - f), P(u1, y0, -D), P(u0, y0, -D)], [P(u0, y0 - f, l(y0)), P(u1, y0 - f, l(y0)), P(u1, y0, l(y0) - f), P(u0, y0, l(y0) - f)], [0, 1, 0], u0, u1);
  paar([P(u0, y1, -D), P(u1, y1, -D), P(u1, y1, l(y1) - f), P(u0, y1, l(y1) - f)], [P(u0, y1, l(y1) - f), P(u1, y1, l(y1) - f), P(u1, y1 + f, l(y1)), P(u0, y1 + f, l(y1))], [0, -1, 0], u0, u1);
}
// Wand mit Oeffnungen [{u, w, y0, y1}]: links, unten, oben und rechts je eigene Stuecke
export function wand(B, S, y0, y1, A, yb, ops, o = {}) {
  const h = S.halb, D = o.tief || TIEF, a0 = o.vonL ?? -h, b0 = o.bisR ?? h, O = { ...o, il: o.eckL ? -h + D : a0, ir: o.eckR ? h - D : b0 }, st = (a, b, u, v) => wandStueck(B, S, a, b, u, v, A, yb, O); let cur = a0;
  for (const q of ops.slice().sort((a, b) => a.u - b.u)) { q.u0 = q.u - q.w / 2; q.u1 = q.u + q.w / 2; st(cur, q.u0, y0, y1); st(q.u0, q.u1, y0, q.y0); st(q.u0, q.u1, q.y1, y1); laibung(B, S, q, A, yb, D); cur = q.u1; } st(cur, b0, y0, y1);
}
// Bogen in einer rechteckigen Oeffnung (nur Bild, kleiner als Kopfhoehe)
export function bogenfuellung(B, S, q, A, yb, D = TIEF) {
  const R = q.w / 2, k = UVK[A.lay], h = R * (q.stich ?? .62), n = 5, y1 = q.y1, l = -(y1 - yb) * BOESCH - .004, P = i => { const a = i / n * Math.PI / 2; return [R * Math.cos(a), y1 - h + h * Math.sin(a)]; }, al = A.lay + A.wetter * .49;
  for (const e of [1, -1]) for (let i = 0; i < n; i++) {
    const [a, b] = P(i), [c, d] = P(i + 1), V = [[a, b], [a, y1], [c, y1], [c, d]].map(([u, y]) => [q.u + e * u, y]); // e = 1: von vorne gegen den Uhrzeiger
    for (const [w, s] of [[l, 1], [-D + .004, -1]]) { const T = e * s > 0 ? V : V.slice().reverse(); B.quad(...T.map(([u, y]) => S.p(u, y, w)), S.n(0, 0, s), al, s > 0 ? A.tint : A.innenTint, T.flatMap(([u, y]) => [(u + S.lauf + A.off) * k, y * k])); }
    const m = (i + .5) / n * Math.PI / 2, I = [S.p(q.u + e * a, b, l), S.p(q.u + e * c, d, l), S.p(q.u + e * c, d, -D), S.p(q.u + e * a, b, -D)], U = [0, a * k, 0, c * k, D * k, c * k, D * k, a * k]; if (e < 0) B.quad(I[0], I[3], I[2], I[1], S.n(Math.cos(m), -Math.sin(m), 0), al, A.tint, [U[0], U[1], U[6], U[7], U[4], U[5], U[2], U[3]]); else B.quad(...I, S.n(-Math.cos(m), -Math.sin(m), 0), al, A.tint, U);
  }
}
const EISEN = [.42, .38, .35];
// Fenster: zurueckgesetzter Rahmen, Sprossen oder Eisengitter, Sturz, Bank, Laeden offen, angelehnt oder zu
export function fenster(B, S, q, A, rnd) {
  const F = B.fein, w = q.w, h = q.y1 - q.y0, m = (q.y0 + q.y1) / 2, holz = A.holz, t = -.18, bar = (u, y, su, sy, lay = L.planks, tint = holz, tw = t, sw = .06) => anWand(F, S, q.u + u, y, tw, su, sy, sw, lay, tint, { ohne: sy > .3 ? 'ouh' : 'rlh' });
  bar(-w / 2 + .03, m, .07, h); bar(w / 2 - .03, m, .07, h); bar(0, q.y1 - .03, w - .12, .07); bar(0, q.y0 + .03, w - .12, .07);
  anWand(F, S, q.u, q.y1 + .06, -.03, w + .36, .13, .14, L.planks, holz.map(v => v * .8), { ohne: 'h' }); anWand(F, S, q.u, q.y0 - .035, .02, w + .2, .07, .14, L.planks, holz, { ohne: 'h' });
  if (rnd() < .45) { const n = Math.max(3, Math.round(w / .15)); for (let i = 1; i < n; i++) bar(-w / 2 + w * i / n, m, .022, h - .04, L.iron, EISEN, -.09, .022); for (const e of [-.22, .22]) bar(0, m + e * h, w, .03, L.iron, EISEN, -.09, .026); } else { bar(0, m, .05, h - .12); bar(0, m + h * .14, w - .12, .045); }
  const la = rnd(), farbe = A.laden, dunkel = farbe.map(v => v * .78), W = w / 2 - .01, lad = e => { // Laden an der Kante e, manchmal halb offen
    if (rnd() < .3) { const g = .5 + rnd() * 1.1, p = S.p(q.u + e * (w / 2 + Math.cos(g) * W / 2), m, .02 + Math.sin(g) * W / 2); klotz(F, p[0], p[1], p[2], W, h, .045, S.yaw - e * g, L.planks, farbe); return; }
    const u = q.u + e * (w / 2 + W / 2 + .05); anWand(F, S, u, m, .035, W, h, .05, L.planks, farbe, { ohne: 'h' }); for (const y of [-.32, .32]) anWand(F, S, u, m + y * h, .072, W - .02, .08, .03, L.planks, dunkel, { ohne: 'h' }); };
  if (la < .5) { lad(-1); if (rnd() < .85) lad(1); } else if (la < .64) { anWand(F, S, q.u, m, -.1, w - .02, h - .02, .05, L.planks, farbe); for (const y of [-.3, .3]) anWand(F, S, q.u, m + y * h, -.06, w - .06, .09, .03, L.planks, dunkel, { ohne: 'h' }); const p = S.p(q.u, m, -.12); B.ph.addBox(p[0], p[1], p[2], w / 2, h / 2, .05, S.yaw, 'wood', { fest: true }); }
}
export function tuer(B, S, q, A, rnd) {
  const F = B.fein, w = q.w, h = q.y1 - q.y0, holz = A.holz, t = -.2, m = (q.y0 + q.y1) / 2; for (const e of [-1, 1]) anWand(F, S, q.u + e * (w / 2 - .025), m, t, .06, h, .12, L.planks, holz); if (!q.bogen) anWand(F, S, q.u, q.y1 - .03, t, w - .1, .07, .12, L.planks, holz);
  anWand(F, S, q.u, q.y1 + .09, -.02, w + .5, .17, .16, L.planks, holz.map(v => v * .75), { ohne: 'h' });
  if (w < 1.6 && rnd() < .8) { const e = rnd() < .5 ? 1 : -1, g = 1.35 + rnd() * .3, W = w - .16, p = S.p(q.u + e * (w / 2 - .06 - Math.cos(g) * W / 2), m - .03, -.26 - Math.sin(g) * W / 2), yaw = S.yaw + e * g; klotz(F, p[0], p[1], p[2], W, h - .12, .05, yaw, L.planks, A.laden); for (const y of [-.32, 0, .32]) klotz(F, p[0], p[1] + y * h, p[2], W - .04, .1, .08, yaw, L.planks, A.laden.map(v => v * .75)); }
}
// Balkenkoepfe unter dem Dach
export function balken(B, S, y, u0, u1, A, rnd) { const n = Math.max(2, Math.round((u1 - u0) / .82)); for (let i = 0; i < n; i++) { if (rnd() < .06) continue; const l = .3 + rnd() * .14; anWand(B.fein, S, u0 + (u1 - u0) * (i + .5) / n + (rnd() - .5) * .08, y + (rnd() - .5) * .03, l / 2 - .08, .12 + rnd() * .03, .13, l + .1, L.planks, A.holz.map(v => v * (.75 + rnd() * .3)), { ohne: 'h' }); } }
// Brustwehr mit unruhiger, gerundeter Krone; hoch(u) = Hoehe ueber Dach. o: vonL, bisR, eckL, eckR, weiterL, weiterR, tief
export function brustwehr(B, S, y0, hoch, A, yb, o = {}) {
  const D = o.tief || .27, a0 = o.vonL ?? -S.halb, b0 = o.bisR ?? S.halb, f = .06; if (b0 - a0 < .1) return; const us = teile(a0, b0, o.fein || .7), k = UVK[A.lay], lw = -(y0 - yb) * BOESCH, H = us.map(u => { const p = S.p(u, 0, 0); return Math.max(.12, hoch(u) + rausch(p[0] * 1.3, 5, p[2] * 1.3) * .055); }), us0 = S.lauf + A.off;
  const R = [[0, 0, 0, 1, 0], [1, 0, .15, .99, .8], [2, -f, .92, .4, .88], [2, -D + f, .92, -.4, .88 + D], [1, -D, .15, -.99, .96 + D], [0, -D, 0, -1, 1.7 + D]], hoehe = (i, t) => t === 0 ? 0 : t === 1 ? H[i] - f : H[i];
  const k0 = B.pos.length / 3, W = us.length; R.forEach(([t, w, ny, nw, v]) => us.forEach((u, i) => { const ee = (o.eckL && i === 0 ? .05 : o.eckR && i === W - 1 ? -.05 : 0) * (w > -D / 2 ? 1 : 0), p = S.p(u + ee, y0 + hoehe(i, t), w + lw), n = S.n(0, ny, nw), heb = t ? 1.06 : 1; B.pos.push(...p); B.nor.push(...n); B.uv.push((u + us0) * k, (y0 + (t === 0 ? (v > 1 ? v + 0 : 0) : t === 1 ? hoehe(i, 1) + (v > .9 ? D : 0) : H[i] + v - .88 + f) - (t === 0 && v > 1 ? v - D : 0)) * k); B.lay.push(A.lay + Math.min(.45, (A.wetter + (t ? .3 : .08)) * .49)); B.tint.push(...A.tint.map(c => c * heb)); }));
  for (let j = o.keinAussen ? 1 : 0; j < 5; j++) for (let i = 0; i < W - 1; i++) { const a = k0 + j * W + i, b = a + 1, c = a + W + 1, d = a + W; B.idx.push(a, b, c, a, c, d); }
  for (const [e, u, an, h] of [[1, b0, !o.eckR && !o.weiterR, H[W - 1]], [-1, a0, !o.eckL && !o.weiterL, H[0]]]) if (an) { const P = [S.p(u, y0, lw), S.p(u, y0, lw - D), S.p(u, y0 + h - .03, lw - D), S.p(u, y0 + h - .03, lw)], U = [[0, 0], [D, 0], [D, h], [0, h]]; if (e < 0) { P.reverse(); U.reverse(); } B.quad(...P, S.n(e, 0, 0), A.lay, A.tint, U.flat().map(v => v * k)); }
  const m = S.p((a0 + b0) / 2, 0, -D / 2 + lw), hm = H.reduce((a, b) => a + b, 0) / W; return B.ph.addBox(m[0], y0 + hm / 2, m[2], (b0 - a0) / 2, hm / 2, D / 2, S.yaw, 'stone', { lay: A.lay, tint: A.tint, uvk: k, ...o.extra });
}
// Waagrechte Flaeche in Rahmen R, Rechteck x0..x1, z0..z1; o: unten (Decke), alter, uv, fein
export function boden(B, R, x0, x1, z0, z1, y, lay, tint, o = {}) { if (x1 - x0 < .02 || z1 - z0 < .02) return; const k = o.uv || UVK[lay], xs = teile(x0, x1, o.fein || 2), zs = teile(z0, z1, o.fein || 2), up = o.unten ? -1 : 1; gitter(B, xs, o.unten ? zs : zs.reverse(), (a, f) => { const p = R.p(a, y, f); if (!o.wellig) return [p, [0, up, 0]]; const u = rausch(p[0] * .6, 3, p[2] * .6) * .08, v = rausch(p[0] * .6 + 7, 3, p[2] * .6) * .08; return [p, [u, 1, v]]; }, lay, tint, () => o.alter || 0, (a, f) => [(a + (o.off || 0)) * k, (f + (o.off || 0)) * k]); }
// Treppe in Rahmen R ab (a, f) entlang (dx, dz); voll = Mauerwerk bis in den Boden, dicke = freitragende Laufplatte
export function treppe(B, R, a, f, dx, dz, breite, y0, n, hoehe, tritt, lay, tint, voll = 0, dicke = 0) { for (let i = 0; i < n; i++) { const h = hoehe * (i + 1), s = (i + .5) * tritt, p = R.p(a + dx * s, 0, f + dz * s), H = dicke || h + voll; B.box(p[0], y0 + h - H / 2, p[2], dx ? tritt + .012 : breite, H, dx ? breite : tritt + .012, R.yaw, lay, { tint: tint.map(v => v * (.94 + (i * 7 % 5) * .03)), bevel: 0, uv: UVK[lay], noBottom: !dicke, solid: false });
  for (let q = 0; q < 3; q++) { const s2 = (i + (q + .5) / 3) * tritt, h2 = hoehe * (i + (q + 1) / 3), H2 = dicke || h2 + voll, p2 = R.p(a + dx * s2, 0, f + dz * s2); B.ph.addBox(p2[0], y0 + h2 - H2 / 2, p2[2], (dx ? tritt / 3 + .01 : breite) / 2, H2 / 2, (dx ? breite : tritt / 3 + .01) / 2, R.yaw, 'stone', { fest: true }); } } } // Kollision dreimal feiner: sonst steht die uebernaechste Stufe im Koerperradius
// Durchhaengendes Tuch zwischen vier Ecken (a b vorne, d c hinten), von beiden Seiten sichtbar
export function tuch(B, [a, b, c, d], haengt, tint, o = {}) {
  const n = o.n || 6, m = o.m || 5, k = UVK[L.cloth], P = (u, v) => { const q = i => misch(misch(a[i], b[i], u), misch(d[i], c[i], u), v), s = 4 * u * (1 - u), t = 4 * v * (1 - v); return [q(0), q(1) - haengt * (o.quer ? s : s * .55 + t * .45) + rausch(q(0) * 1.7, q(2) * 1.7 + q(1), 4) * .05, q(2)]; }, lu = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), lv = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), E = .03;
  for (const e of [1, -1]) gitter(B, e > 0 ? teile(0, 1, 1 / n) : teile(0, 1, 1 / n).reverse(), teile(0, 1, 1 / m), (u, v) => { const x = P(Math.min(1, u + E), v), x0 = P(Math.max(0, u - E), v), y = P(u, Math.min(1, v + E)), y0 = P(u, Math.max(0, v - E)), A = x.map((q, i) => q - x0[i]), C = y.map((q, i) => q - y0[i]), N = [A[1] * C[2] - A[2] * C[1], A[2] * C[0] - A[0] * C[2], A[0] * C[1] - A[1] * C[0]], l = e / (Math.hypot(...N) || 1); return [P(u, v), N.map(q => q * l)]; }, L.cloth, tint, () => .2, (u, v) => [u * lu * k, v * lv * k]);
}
// Leitung, dreikantig, durchhaengend
export function kabel(B, a, b, haengt, r = .013, n = 9, tint = [.2, .19, .18]) { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, q = [-dz / l, 0, dx / l], P = t => [misch(a[0], b[0], t), misch(a[1], b[1], t) - haengt * 4 * t * (1 - t), misch(a[2], b[2], t)], g = i => { const w = i / 3 * 6.2832; return [q[0] * Math.cos(w), Math.sin(w), q[2] * Math.cos(w)]; }; for (let e = 0; e < 3; e++) { const A = g(e), C = g(e + 1), N = A.map((v, i) => v + C[i]); gitter(B, teile(0, 1, 1 / n), [0, 1], (t, s) => { const p = P(t), w = s ? C : A; return [[p[0] + w[0] * r, p[1] + w[1] * r, p[2] + w[2] * r], N]; }, L.concrete, tint, null, (t, s) => [t * l * .5, s * .03]); } }
