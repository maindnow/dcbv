// Backt das Terrain: Form, hydraulische Erosion (Abflussnetz + Tropfen), Hangrutschung, Strassen, Hoehenkarte (16 Bit), Masken, Feinnormalen, Relief.
// Gerechnet wird auf 2049² (0.5 m); das Spiel bekommt 1025² (1 m) als Hoehe und die 0.5-m-Neigung als Normalenbild. Braucht python3 mit Pillow fuer WebP.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os';
import { SIZE, HALF, N, FLOOR, WATER_Y, HMIN, HMAX, WADI, ROADS, PADS, MESAS, OASIS, mulberry } from '../../src/world/layout.js';
const OUT = new URL('../../public/assets/world/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const rnd = mulberry(77), P = new Uint8Array(512); { const a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = rnd() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const G = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); const g = (i, j) => { const q = G[P[P[X + i & 255] + (Y + j & 255)] & 7]; return q[0] * (fx - i) + q[1] * (fy - j); }; const a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5; };
const fbm = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += noise(x, y) * a; x = x * 2.03 + 11.3; y = y * 2.03 - 7.1; a *= .5; } return s; };
const ridge = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += (1 - Math.abs(noise(x, y))) * a; x = x * 2.1 + 3.7; y = y * 2.1 + 9.2; a *= .5; } return s; };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const strata = (h, x, z) => { const s = 7.5, w = h / s + noise(x * .012, z * .012) * .35, f = w - Math.floor(w); return (Math.floor(w) + ss(.18, .82, f) * .72 + f * .28 - noise(x * .012, z * .012) * .35) * s; };

function form(x, z) {
  const wx = x + fbm(x * .0065, z * .0065, 4) * 96, wz = z + fbm(x * .0065 + 40, z * .0065, 4) * 96;
  let h = FLOOR + fbm(x * .0045 + 3, z * .0045, 4) * 7 + 1;
  const dune = Math.abs(noise(x * .013 + z * .006, z * .022)) * 3.2; h += dune * ss(-.1, .3, noise(x * .004 + 9, z * .004));
  let m = 0;
  for (const q of MESAS) {
    const a = q.x * .7 + q.z, ca = Math.cos(a), sa = Math.sin(a), ex = 1 + .32 * Math.sin(a * 3.1), ux = wx - q.x, uz = wz - q.z, d = Math.hypot((ux * ca + uz * sa) * ex, (uz * ca - ux * sa) / ex), gully = ridge(x * .03, z * .03, 3) * 11 - 6;
    const cliff = ss(q.r + 13, q.r - 9, d + gully), talus = ss(q.r + 52, q.r, d + gully * .5) ** 2 * .3;
    m = Math.max(m, q.h * Math.max(cliff * .98, talus));
  }
  const rib = ss(.2, .46, noise(x * .009 + 31, z * .009 + 5) + .35 * noise(x * .04, z * .04)) * (5 + 9 * Math.abs(noise(x * .017 + 60, z * .017))); m = Math.max(m, rib);
  const edge = Math.max(Math.abs(wx), Math.abs(wz)), far = Math.hypot(x, z);
  const rim = ss(455, 575, edge + ridge(x * .012, z * .012, 4) * 40 - 26 + noise(x * .006 + 8, z * .006) * 38), mts = ss(560, 1500, far);
  m = Math.max(m, rim * (44 + 26 * noise(x * .003, z * .003)) + mts * ridge(x * .0016 + 5, z * .0016, 5) * 150);
  return h + (m > .5 ? strata(m, x, z) + fbm(x * .06, z * .06, 3) * 2.4 * Math.min(1, m / 10) : m);
}
// ---------- Wasser ----------
// Abflussnetz: Zellen von oben nach unten, Wasser und Schwemmgut laufen auf alle tieferen Nachbarn; steil und nass traegt ab, flach lagert ab (Rinnen, Faecher, Becken)
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]];
function ordnung(h) { const n = h.length, B = 1 << 18; let lo = 1e9, hi = -1e9; for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; } const c = new Uint32Array(B + 1), q = new Uint32Array(n), k = (B - 1) / (hi - lo || 1); for (let i = 0; i < n; i++) c[(q[i] = (hi - h[i]) * k) + 1]++; for (let i = 0; i < B; i++) c[i + 1] += c[i]; const o = new Uint32Array(n); for (let i = 0; i < n; i++) o[c[q[i]]++] = i; return o; }
function abfluss(h, n, cell, o) { // Rueckgabe: Abfluss; h wird veraendert, dep/wear summiert
  const A = new Float32Array(n * n), Q = new Float32Array(n * n), w = new Float64Array(8), D = NB.map(([a, b, l]) => [b * n + a, l * cell]), max = o.max;
  for (let it = 0; it < o.it; it++) {
    const ord = ordnung(h); A.fill(cell * cell); Q.fill(0);
    for (const k of ord) {
      const x = k % n, y = k / n | 0; if (x < 1 || y < 1 || x > n - 2 || y > n - 2) continue; let sum = 0, st = 0; const hk = h[k];
      for (let i = 0; i < 8; i++) { const s = (hk - h[k + D[i][0]]) / D[i][1]; if (s > 0) { w[i] = s ** 1.6; sum += w[i]; if (s > st) st = s; } else w[i] = 0; }
      if (!sum) { const e = Math.min(Q[k] / (cell * cell), o.sink); h[k] += e; o.dep[k] += e; Q[k] = 0; continue; }
      const cap = o.kc * A[k] ** .62 * Math.min(st, 1.4), d = cap - Q[k]; let e;
      if (d > 0) { e = Math.min(d * o.ke / (cell * cell) * (st > 1.1 ? .5 : 1), max * (.15 + Math.min(1, st * 2.2)), st * cell * .3); h[k] -= e; o.wear[k] += e; } else { e = Math.min(-d * o.kd / (cell * cell), o.sink); h[k] += e; o.dep[k] += e; e = -e; }
      const q = Q[k] + e * cell * cell; for (let i = 0; i < 8; i++) if (w[i]) { const f = w[i] / sum, j = k + D[i][0]; A[j] += A[k] * f; Q[j] += Math.max(0, q) * f; }
    }
  } return A;
}
// Hangrutschung: loses Material kommt unter dem Schuettwinkel zur Ruhe, Felswaende (hart) broeckeln nur
function rutsch(h, n, cell, it, tan, hart, schutt) { for (let r = 0; r < it; r++) for (let y = 1; y < n - 1; y++) for (let X = 1; X < n - 1; X++) { const x = r & 1 ? n - 1 - X : X, k = y * n + x; let b = 0, j = -1; for (const [a, c, l] of NB) { const q = (y + c) * n + x + a, s = (h[k] - h[q]) / (l * cell); if (s > b) { b = s; j = q; } } if (b > tan) { const m = Math.min((b - tan) * cell * .22, .4) * (hart ? 1 - hart[k] * .985 : 1); h[k] -= m; h[j] += m; schutt[j] += m; } } }
function tropfen(h, n, zahl, o, grob = false) { // grob: tiefe Runsen in Felswaende, fein: Rillen
  const tr = grob ? .25 : .35, kc = grob ? 5 : 4, mn = grob ? .012 : .006, ab = grob ? .22 : .2, mx = grob ? 9 : .05, fl = grob ? 4 : 5, vd = grob ? .97 : .975, ns = grob ? 42 : 64;
  for (let d = 0; d < zahl; d++) {
    let x = rnd() * (n - 5) + 2, y = rnd() * (n - 5) + 2, dx = 0, dy = 0, sp = 1, wa = 1, se = 0;
    for (let s = 0; s < ns; s++) {
      const X = x | 0, Y = y | 0, u = x - X, v = y - Y, k = Y * n + X, a = h[k], b = h[k + 1], c = h[k + n], e = h[k + n + 1], gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u, h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * tr - gx * (1 - tr); dy = dy * tr - gy * (1 - tr); const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l; const nx = x + dx, ny = y + dy; if (nx < 2 || ny < 2 || nx > n - 4 || ny > n - 4) break;
      const X2 = nx | 0, Y2 = ny | 0, u2 = nx - X2, v2 = ny - Y2, q = Y2 * n + X2, dh = h[q] * (1 - u2) * (1 - v2) + h[q + 1] * u2 * (1 - v2) + h[q + n] * (1 - u2) * v2 + h[q + n + 1] * u2 * v2 - h0, cap = Math.max(-dh * sp * wa * kc, mn); let am;
      if (se > cap || dh > 0) { am = dh > 0 ? Math.min(dh, se) : (se - cap) * .22; se -= am; o.dep[k] += am; } else { am = -Math.min((cap - se) * ab, -dh, mx); se -= am; o.wear[k] -= am; }
      h[k] += am * (1 - u) * (1 - v); h[k + 1] += am * u * (1 - v); h[k + n] += am * (1 - u) * v; h[k + n + 1] += am * u * v; o.flow[k] += wa; sp = Math.sqrt(Math.max(0, sp * sp - dh * fl)); wa *= vd; x = nx; y = ny;
    }
  }
}
const doppelt = (h, n) => { const m = n * 2 - 1, o = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = x >> 1, j = y >> 1, k = j * n + i, a = x & 1, b = y & 1; o[y * m + x] = a && b ? (h[k] + h[k + 1] + h[k + n] + h[k + n + 1]) / 4 : a ? (h[k] + h[k + 1]) / 2 : b ? (h[k] + h[k + n]) / 2 : h[k]; } return o; };
const weich = (a, n) => { const o = new Float32Array(a.length); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0; for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const X = x + c, Y = y + b; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const q = (2 - Math.abs(b)) * (2 - Math.abs(c)); s += a[Y * n + X] * q; w += q; } o[y * n + x] = s / w; } return o; };

console.time('form'); const F = 2049, C = .5, H0 = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H0[j * N + i] = form(i - HALF, j - HALF); console.timeEnd('form');
// Feld: Abstand zu einem Pfad, nur in der Naehe gerechnet
function pathField(path, rad, n, cell) { const D = new Float32Array(n * n).fill(1e3), T = new Float32Array(n * n); for (let s = 0; s < path.length - 1; s++) { const a = path[s], b = path[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, g = v => (v + HALF) / cell; const x0 = Math.max(0, Math.floor(g(Math.min(a[0], b[0]) - rad))), x1 = Math.min(n - 1, Math.ceil(g(Math.max(a[0], b[0]) + rad))), z0 = Math.max(0, Math.floor(g(Math.min(a[1], b[1]) - rad))), z1 = Math.min(n - 1, Math.ceil(g(Math.max(a[1], b[1]) + rad))); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i * cell - HALF, z = j * cell - HALF, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z), k = j * n + i; if (d < D[k]) { D[k] = d; T[k] = s + t; } } } return [D, T]; }
const [WD] = pathField(WADI, 60, N, 1);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // Wadi und Oase einschneiden
  const k = j * N + i, x = i - HALF, z = j - HALF, n = fbm(x * .03, z * .03, 3) * 9, w = 15 + 5 * noise(x * .01, z * .01);
  const c = ss(w + 11, w - 4, WD[k] + n); H0[k] = mix(H0[k], Math.min(H0[k], 9.1 + fbm(x * .05, z * .05, 3) * 1.6), c);
  const o = Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz) + n * .018; H0[k] = mix(H0[k], Math.min(H0[k], 5.2 + o * 2.2), ss(1.35, .85, o));
}
console.time('erosion 1 m'); const hart = new Float32Array(N * N); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; hart[k] = ss(.75, 1.4, Math.hypot(H0[k + 1] - H0[k - 1], H0[k + N] - H0[k - N]) / 2); }
const dep1 = new Float32Array(N * N), wear1 = new Float32Array(N * N), scree1 = new Float32Array(N * N); for (let k = 0; k < N * N; k++) H0[k] += noise(k % N * .19, (k / N | 0) * .19) * .12; // kleine Stoerung, damit sich Rinnen buendeln
tropfen(H0, N, 380000, { flow: new Float32Array(N * N), dep: dep1, wear: wear1 }, true); wear1.fill(0); dep1.fill(0);
let A1; for (let r = 0; r < 3; r++) { A1 = abfluss(H0, N, 1, { it: 6, kc: .085, ke: .6, kd: .3, max: .17, sink: .06, dep: dep1, wear: wear1 }); rutsch(H0, N, 1, 3, .74, hart, scree1); }
console.timeEnd('erosion 1 m');
console.time('erosion 0.5 m'); const H = doppelt(H0, N), flow = new Float32Array(F * F), dep = new Float32Array(F * F), wear = new Float32Array(F * F), scree = new Float32Array(F * F), hart2 = doppelt(hart, N); for (let k = 0; k < F * F; k++) H[k] += noise(k % F * .31, (k / F | 0) * .31) * .05;
tropfen(H, F, 1100000, { flow, dep, wear }); rutsch(H, F, C, 4, .75, hart2, scree); console.timeEnd('erosion 0.5 m');
const at = (x, z) => { const X = (x + HALF) / C, Z = (z + HALF) / C, i = Math.max(0, Math.min(F - 2, Math.floor(X))), j = Math.max(0, Math.min(F - 2, Math.floor(Z))), u = Math.min(1, Math.max(0, X - i)), v = Math.min(1, Math.max(0, Z - j)), k = j * F + i; return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + F] * (1 - u) * v + H[k + F + 1] * u * v; };
const eben = new Float32Array(F * F); // wie stark Bauplatz oder Strasse die Erosion ueberdeckt
for (const p of PADS) if (p.r) for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const x = i * C - HALF, z = j * C - HALF, d = Math.hypot(x - p.x, z - p.z) + noise(x * .05, z * .05) * 5; if (d < p.r + p.f + 5) { const k = j * F + i, w = ss(p.r + p.f, p.r, d); H[k] = mix(H[k], p.h + noise(x * .07, z * .07) * .22 + noise(x * .31, z * .31) * .05, w); eben[k] = Math.max(eben[k], w); } }
const RD = new Float32Array(F * F).fill(1e3);
for (const [ri, r] of ROADS.entries()) { // Strassenprofil glaetten und einbetten
  let prof = r.p.map(([x, z]) => at(x, z)); const isBridge = r.p.map(([x, z]) => ri === 0 && x > -122 && x < -56);
  for (let n = 0; n < 60; n++) prof = prof.map((v, i) => i && i < prof.length - 1 ? (prof[i - 1] + v * 2 + prof[i + 1]) / 4 : v);
  const [D, T] = pathField(r.p, 22, F, C), brk = isBridge.flatMap((b, i) => b ? [i] : []);
  for (let k = 0; k < F * F; k++) if (D[k] < 20) { const t = T[k], a = t | 0; if (isBridge[a]) continue; const h = mix(prof[a], prof[Math.min(prof.length - 1, a + 1)], t - a), w = ss(r.w + 13, r.w + .8, D[k]) * (brk.length ? ss(0, 2, Math.min(Math.abs(t - brk[0]), Math.abs(t - brk.at(-1) - 1))) : 1), berm = Math.exp(-(((D[k] - r.w - .9) / .8) ** 2)) * .11; H[k] = mix(H[k], h + berm, w); eben[k] = Math.max(eben[k], w); RD[k] = Math.min(RD[k], D[k] / r.w); }
}
// Spielhoehe: jeder zweite Punkt, vorher geglaettet, damit 1-m-Dreiecke die Flaeche im Mittel treffen
const HS = weich(H, F), HP = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) HP[j * N + i] = HS[j * 2 * F + i * 2];
console.time('ao'); const AO = new Float32Array(N * N).fill(1);
for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) { let s = 0; const h = HP[j * N + i]; for (let a = 0; a < 8; a++) { let m = 0; const c = Math.cos(a * .785), e = Math.sin(a * .785); for (const r of [2, 5, 11, 24]) { const X = Math.round(i + c * r), Y = Math.round(j + e * r); if (X >= 0 && Y >= 0 && X < N && Y < N) m = Math.max(m, (HP[Y * N + X] - h) / r); } s += m / Math.sqrt(1 + m * m); } AO[j * N + i] = Math.max(0, 1 - s / 8 * 1.15); }
console.timeEnd('ao');
const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
function png(file, w, h, px, ch = 3) { // 8 Bit je Kanal (1 oder 3 Kanaele), Filter "Up"
  const L = w * ch, raw = Buffer.alloc((L + 1) * h); for (let y = 0; y < h; y++) { raw[y * (L + 1)] = y ? 2 : 0; for (let x = 0; x < L; x++) raw[y * (L + 1) + 1 + x] = px[y * L + x] - (y ? px[(y - 1) * L + x] : 0) & 255; }
  const st = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I[8] = 8; I[9] = ch === 1 ? 0 : 2;
  writeFileSync(file[0] === '/' ? file : OUT + file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), st('IHDR', I), st('IDAT', deflateSync(raw, { level: 9 })), st('IEND', Buffer.alloc(0))]));
}
const webp = (file, w, h, px, ch, q) => { const t = tmpdir() + '/dcbv_' + process.pid + '.png'; png(t, w, h, px, ch); execFileSync('python3', ['-c', 'import sys,os;from PIL import Image;Image.MAX_IMAGE_PIXELS=None;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=int(sys.argv[3]),method=5);os.remove(sys.argv[1])', t, OUT + file, String(q)]); };
const enc = h => Math.max(0, Math.min(65535, Math.round((h - HMIN) / (HMAX - HMIN) * 65535)));
const hp = new Uint8Array(N * N * 3), sp = new Uint8Array(N * N * 3), rp = new Uint8Array(N * N * 3), c255 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
const FA = weich(flow, F), DE = weich(weich(dep, F), F), WE = weich(weich(wear, F), F), SC = weich(weich(scree, F), F), D1 = weich(dep1, N), W1 = weich(wear1, N), S1 = weich(weich(scree1, N), N), mk = new Uint8Array(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, f = j * 2 * F + i * 2, e = enc(HP[k]), x = i - HALF, z = j - HALF, frei = 1 - eben[f]; hp[k * 3] = e >> 8; hp[k * 3 + 1] = e & 255; hp[k * 3 + 2] = c255(AO[k]);
  const o = Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz) + fbm(x * .05, z * .05, 3) * .5, veg = ss(2.1, 1.0, o);
  sp[k * 3] = c255(Math.max(ss(3.2, 9.5, Math.log(A1[k])), Math.min(1, Math.log1p(FA[f] * .6) / 5) * .6) * frei); sp[k * 3 + 1] = c255(ss(1.45, .75, RD[f])); sp[k * 3 + 2] = c255(veg);
  mk[k * 3] = c255((1 - Math.exp(-(D1[k] * .8 + DE[f] * 1.1))) * frei); mk[k * 3 + 1] = c255((1 - Math.exp(-(W1[k] * .55 + WE[f] * 1.4))) * frei); mk[k * 3 + 2] = c255((1 - Math.exp(-(S1[k] * .5 + SC[f] * .9))) * frei); // Ablagerung, Abtrag, Hangschutt
  const dx = (HP[j * N + Math.min(N - 1, i + 1)] - HP[j * N + Math.max(0, i - 1)]) / 2, dz = (HP[Math.min(N - 1, j + 1) * N + i] - HP[Math.max(0, j - 1) * N + i]) / 2, l = 1 / Math.hypot(dx, 1, dz), s = Math.max(0, (dx * .5 + .7 + dz * .5) * l), sl = 1 - l;
  let c = [214, 184, 138]; const rk = ss(.12, .4, sl); c = c.map((v, q) => mix(v, [150, 104, 72][q], rk)); c = c.map((v, q) => mix(v, [96, 118, 66][q], veg * .65)); c = c.map((v, q) => mix(v, [238, 218, 180][q], ss(1.1, .8, RD[f]) * .8)); if (HP[k] < WATER_Y) c = [58, 112, 118];
  const cont = Math.abs(HP[k] / 10 - Math.round(HP[k] / 10)) < .012 / Math.max(.08, l) * .8 ? .86 : 1; for (let q = 0; q < 3; q++) rp[k * 3 + q] = Math.max(0, Math.min(255, c[q] * (.45 + s * .72) * (.55 + .45 * AO[k]) * cont));
}
png('height.png', N, N, hp); png('splat.png', N, N, sp); png('relief.png', N, N, rp); webp('masken.webp', N, N, mk, 3, 88);
// Feinnormalen 2048² (Bildpunkt i liegt bei x = i/2 - 512): graues Doppelbild nx | nz, damit WebP nichts an Schaerfe verliert
const normalen = (file, h, n, m, cell, q) => { const g = new Uint8Array(m * 2 * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const dx = (h[j * n + Math.min(n - 1, i + 1)] - h[j * n + Math.max(0, i - 1)]) / (2 * cell), dz = (h[Math.min(n - 1, j + 1) * n + i] - h[Math.max(0, j - 1) * n + i]) / (2 * cell), l = 1 / Math.hypot(dx, 1, dz); g[j * m * 2 + i] = c255(-dx * l * .5 + .5); g[j * m * 2 + m + i] = c255(-dz * l * .5 + .5); } webp(file, m * 2, m, g, 1, q); };
normalen('fein.webp', H, F, 2048, C, 78);
// Umland: 6-m-Gitter erodieren, als 385² (16 m) Hoehe und 1024² Normalen ablegen
console.time('umland'); { const n = 1025, cell = 6, h = new Float32Array(n * n), a = new Float32Array(n * n), b = new Float32Array(n * n), s = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = form((i - 512) * cell, (j - 512) * cell);
  for (let r = 0; r < 4; r++) { abfluss(h, n, cell, { it: 8, kc: .05, ke: .9, kd: .3, max: 1.1, sink: .5, dep: a, wear: b }); rutsch(h, n, cell, 3, .85, null, s); }
  const M = 385, o = new Uint8Array(M * M * 3), g = (x, z) => { const X = Math.min(n - 1.001, x / cell + 512), Z = Math.min(n - 1.001, z / cell + 512), i = X | 0, j = Z | 0, u = X - i, v = Z - j, k = j * n + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v; };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const v = Math.max(0, Math.min(65535, Math.round((g((i - 192) * 16, (j - 192) * 16) - HMIN) / 400 * 65535))); o[(j * M + i) * 3] = v >> 8; o[(j * M + i) * 3 + 1] = v & 255; } png('outer.png', M, M, o); normalen('fern.webp', h, n, 1024, cell, 76); } console.timeEnd('umland');
console.log('Bereich', HP.reduce((a, b) => Math.min(a, b)), HP.reduce((a, b) => Math.max(a, b)), 'Bruecke', at(-118, 262), at(-90, 262), at(-60, 262), 'Oase', at(-20, 20), 'Radar', at(60, -300));
