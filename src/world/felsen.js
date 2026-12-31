// Felsformationen mit Bogen, Überhang und Höhle als Distanzfelder. Nur Daten und Formeln: gleich im Browser, im Wegnetz-Bau und in Tests.
import { VoxKoerper, rausch, streu } from '../engine/voxel.js';
const hyp = Math.hypot, sm = (a, b, k) => { const h = Math.max(0, Math.min(1, .5 + .5 * (a - b) / k)); return b + (a - b) * h + k * h * (1 - h); }, sn = (a, b, k) => -sm(-a, -b, k), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ell = (x, y, z, a, b, c) => { const k = hyp(x / a, y / b, z / c); return k < 1e-4 ? -Math.min(a, b, c) : k * (k - 1) / hyp(x / (a * a), y / (b * b), z / (c * c)); };
const kaps = (x, y, z, a, b, r) => { const px = x - a[0], py = y - a[1], pz = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hyp(px - bx * t, (py - by * t) * .85, pz - bz * t) - r; };
// Öffnung: Ellipse in der Wandebene, nach aussen aufgeweitet
const tor = (x, y, z, cx, cy, a, b, f = .03) => { const w = 1 + z * z * f * .1, u = (x - cx) / (a * w), v = (y - cy) / (b * w), k = hyp(u, v); return k < 1e-4 ? -a : k * (k - 1) / (hyp(u / a, v / b) || 1e-4); };
const wand = (x, y, z, w, t, top, tp = .16) => sm(sm(Math.abs(x) - w + Math.max(0, y) * .12, y - top, 2.2), Math.abs(z) - t + Math.max(0, y) * tp, 1.8);
const F = {
  // Tor über die Strasse: zwei ungleiche Pfeiler, Joch dazwischen
  tor: (x, y, z, s) => { const top = 14.5 + rausch(x * .13, s, 3) * 3.4 - (x / 15) ** 2 * 4 + (x < 0 ? 1.4 : 0); return sm(sn(wand(x, y, z, 15.5, 5.4, top), ell(x + 11.5, y - 1, z + 2.5, 7, 6.5, 5.6), 2), -tor(x, y, z, .6, 0, 6.3, 9.6, .22), .9); },
  // Naturbrücke quer über das Wadi, oben begehbar
  bruecke: (x, y, z, s) => { const top = 7.6 + rausch(x * .1, s, 1) * .5 - (x / 26) ** 2 * 1.2, w = 3.6 + (x / 26) ** 2 * 3; return sm(sm(Math.abs(x) - 26, y - top, 1), sm(Math.abs(z + Math.sin(x * .12) * 1.2) - w - Math.max(0, -y) * .1, -tor(x, y, z, 1.5, -1.5, 13.5, 6.3, .2), 1.3), 1); },
  // Pilzfelsen: weicher Sockel vom Wind ausgeschliffen, harte Kappe
  pilz: (x, y, z) => { let d = 1e9; for (const [a, b, r, h] of [[0, 0, 1, 9.4], [9.5, 3.5, .72, 6.6], [-6.5, 7, .52, 4.4]]) { const X = x - a, Z = z - b, f = y / h, R = (3.9 - 2.1 * ss(.02, .34, f) + 3.4 * ss(.44, .62, f) - 2.2 * ss(.86, 1.05, f)) * r; d = sn(d, sm((hyp(X * .9, Z * 1.1) - R) * .72, y - h, .9), .5); } return d; },
  // Abri: Wand mit tiefer Höhlung und vorkragendem Dach
  abri: (x, y, z, s) => { const top = 10.5 + rausch(x * .14, s, 7) * 2.4 - (x / 13) ** 2 * 2.6; return sm(sn(wand(x, y, z + 1, 14, 6.4, top, .06), ell(x - 9, y, z + 2, 8, 5, 7), 1.6), -ell(x + 1.5, y - 1.2, z - 6.8, 8.6, 5, 7.4), .8); },
  // Durchgehende Höhle in einem gedrungenen Felsblock
  hoehle: (x, y, z) => sm(sn(ell(x, y - 1.5, z, 12.5, 8.6, 9.4), ell(x - 7, y - 5, z + 2, 6, 6.2, 5.6), 2), -sn(kaps(x, y, z, [-15, 1.3, 3], [-1, 1.2, -1], 2.25), kaps(x, y, z, [-1, 1.2, -1], [4, 1.4, 14], 2.45), .8), .6),
  // Felsrippe mit zwei Fenstern
  rippe: (x, y, z, s) => { const Z = z + Math.sin(x * .16 + s) * 1.3, top = 11.5 + rausch(x * .16, s, 2) * 4 - (x / 17) ** 2 * 4.5; return sm(sm(wand(x, y, Z, 17.5, 3.6, top, .13), -tor(x, y, Z, -5, 0, 3.6, 5.6, .5), .7), -tor(x, y, Z, 6.5, 6, 2.5, 2.3, .6), .7); },
};
// Lage: Mitte, Drehung (Durchgang entlang der lokalen Z-Achse), halbe Ausdehnung x/z, Höhe
export const FELSEN = [
  { art: 'tor', name: 'Tor von Naruun', x: -113, z: -55, yaw: .55, w: 18, t: 8.5, h: 19, k: 1 },
  { art: 'tor', name: 'Osttor', x: 232, z: -224, yaw: 1.36, w: 18, t: 8.5, h: 19, k: 5 },
  { art: 'bruecke', name: 'Naturbrücke', x: -73, z: 131, yaw: .1, w: 27.5, t: 9, h: 10, k: 2 },
  { art: 'pilz', name: 'Pilzfelsen', x: 62, z: 118, yaw: .4, w: 14.5, t: 12.5, h: 11, k: 3 },
  { art: 'abri', name: 'Schattendach', x: 218, z: 62, yaw: 2.4, w: 18.5, t: 10, h: 14, k: 4 },
  { art: 'hoehle', name: 'Höhlenfels', x: -128, z: 306, yaw: 2.2, w: 15, t: 12, h: 13, k: 6 },
  { art: 'rippe', name: 'Fensterrippe', x: -262, z: -52, yaw: 1.1, w: 20, t: 7, h: 16, k: 7 },
  { art: 'abri', name: 'Radarfuss', x: 22, z: -176, yaw: .3, w: 18.5, t: 10, h: 14, k: 8 },
  { art: 'rippe', name: 'Südrippe', x: 32, z: 214, yaw: -.35, w: 20, t: 7, h: 16, k: 9 },
];
const S = .42;
export function baueFelsen(zer, liste = FELSEN) {
  const ph = zer.ph; return liste.map(f => {
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw); let lo = 1e9, su = 0, n = 0; for (let a = -1; a <= 1; a += .25) for (let b = -1; b <= 1; b += .5) { const h = ph.height(f.x + a * f.w * c + b * f.t * s, f.z - a * f.w * s + b * f.t * c); lo = Math.min(lo, h); su += h; n++; }
    const ref = f.art === 'bruecke' ? ph.height(f.x, f.z) + 5 : f.art === 'tor' ? ph.height(f.x, f.z) : su / n - .3, y0 = Math.min(lo, ref) - 1.4, y1 = ref + f.h, N = [Math.ceil(2 * f.w / S) + 1, Math.ceil((y1 - y0) / S) + 1, Math.ceil(2 * f.t / S) + 1], d0 = new Float32Array(N[0] * N[1] * N[2]), form = F[f.art]; let q = 0;
    // Schichten: harte Bänke stehen vor, weiche treten zurück; dazu senkrechte Klüfte
    for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) {
      const x = (i - (N[0] - 1) / 2) * S, y = y0 + j * S - ref, z = (k - (N[2] - 1) / 2) * S; let d = form(x, y, z, f.k); if (d < 2.6 && d > -3) {
        const X = f.x + x * c + z * s, Z = f.z - x * s + z * c, Y = y0 + j * S; d += rausch(X * .19, Y * .16, Z * .19) * .95 + rausch(X * .52 + 9, Y * .4, Z * .52) * .4;
        const v = (Y + X * .035 + rausch(X * .07, 5, Z * .07) * 1.3) / 1.25, b = Math.floor(v), t = v - b, h0 = streu(b, 11, 3), h1 = streu(b + 1, 11, 3), hart = h0 + (h1 - h0) * ss(.82, 1, t); d -= (hart - .5) * 1.05 + (Math.sin(Math.min(1, t * 1.1) * Math.PI) - .6) * .16;
        const r1 = Math.abs(rausch(X * .17 + 40, Y * .02, Z * .17)), r2 = Math.abs(rausch(X * .31 - 20, Y * .04, Z * .31 + 7)); d += .75 * (1 - ss(0, .085, r1)) + .4 * (1 - ss(0, .07, r2));
      } if (f.art === 'bruecke' && y > 5) d = Math.max(d, y - 7.6 - rausch(x * .3, 3, z * .3) * .25); if (i === 0 || i === N[0] - 1 || k === 0 || k === N[2] - 1 || j === N[1] - 1) d = Math.max(d, S * .5); d0[q++] = d;
    }
    return zer.dazu(new VoxKoerper({ x: f.x, y: (y0 + y0 + (N[1] - 1) * S) / 2, z: f.z, yaw: f.yaw, n: N, s: [S, S, S], d0, art: 'fels', mat: 'stone', lip: .72, name: f.name, ref }));
  });
}
