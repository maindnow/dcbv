// Backt das Terrain: Form, hydraulische Erosion, Strassen, Hoehenkarte (16 Bit), Materialmasken, Relief fuer die Karte.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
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
console.time('form'); const H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = form(i - HALF, j - HALF); console.timeEnd('form');
// Feld: Abstand zu einem Pfad, nur in der Naehe gerechnet
function pathField(path, rad) { const D = new Float32Array(N * N).fill(1e3), T = new Float32Array(N * N); for (let s = 0; s < path.length - 1; s++) { const a = path[s], b = path[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz; const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - rad + HALF)), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0]) + rad + HALF)), z0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - rad + HALF)), z1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1]) + rad + HALF)); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i - HALF, z = j - HALF, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z), k = j * N + i; if (d < D[k]) { D[k] = d; T[k] = s + t; } } } return [D, T]; }
const [WD] = pathField(WADI, 60);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // Wadi und Oase einschneiden
  const k = j * N + i, x = i - HALF, z = j - HALF, n = fbm(x * .03, z * .03, 3) * 9, w = 15 + 5 * noise(x * .01, z * .01);
  const c = ss(w + 11, w - 4, WD[k] + n); H[k] = mix(H[k], Math.min(H[k], 9.1 + fbm(x * .05, z * .05, 3) * 1.6), c);
  const o = Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz) + n * .018; H[k] = mix(H[k], Math.min(H[k], 5.2 + o * 2.2), ss(1.35, .85, o));
}
console.time('erosion'); const flow = new Float32Array(N * N), dep = new Float32Array(N * N);
for (let d = 0; d < 420000; d++) {
  let x = rnd() * (N - 3) + 1, y = rnd() * (N - 3) + 1, dx = 0, dy = 0, sp = 1, wa = 1, se = 0;
  for (let s = 0; s < 42; s++) {
    const X = x | 0, Y = y | 0, u = x - X, v = y - Y, k = Y * N + X, a = H[k], b = H[k + 1], c = H[k + N], e = H[k + N + 1];
    const gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u, h = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
    dx = dx * .25 - gx * .75; dy = dy * .25 - gy * .75; const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l;
    const nx = x + dx, ny = y + dy; if (nx < 1 || ny < 1 || nx > N - 3 || ny > N - 3) break;
    const X2 = nx | 0, Y2 = ny | 0, u2 = nx - X2, v2 = ny - Y2, q = Y2 * N + X2, h2 = H[q] * (1 - u2) * (1 - v2) + H[q + 1] * u2 * (1 - v2) + H[q + N] * (1 - u2) * v2 + H[q + N + 1] * u2 * v2, dh = h2 - h;
    const cap = Math.max(-dh * sp * wa * 5, .012); let am;
    if (se > cap || dh > 0) { am = dh > 0 ? Math.min(dh, se) : (se - cap) * .25; se -= am; dep[k] += am; } else { am = -Math.min((cap - se) * .22, -dh); se -= am; }
    H[k] += am * (1 - u) * (1 - v); H[k + 1] += am * u * (1 - v); H[k + N] += am * (1 - u) * v; H[k + N + 1] += am * u * v; flow[k] += wa;
    sp = Math.sqrt(Math.max(0, sp * sp - dh * 4)); wa *= .97; x = nx; y = ny;
  }
}
console.timeEnd('erosion');
const at = (x, z) => { const i = Math.max(0, Math.min(N - 2, Math.floor(x + HALF))), j = Math.max(0, Math.min(N - 2, Math.floor(z + HALF))), u = Math.min(1, Math.max(0, x + HALF - i)), v = Math.min(1, Math.max(0, z + HALF - j)), k = j * N + i; return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + N] * (1 - u) * v + H[k + N + 1] * u * v; };
for (const p of PADS) if (p.r) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - HALF, z = j - HALF, d = Math.hypot(x - p.x, z - p.z) + noise(x * .05, z * .05) * 5; if (d < p.r + p.f + 5) { const k = j * N + i; H[k] = mix(H[k], p.h + noise(x * .07, z * .07) * .22, ss(p.r + p.f, p.r, d)); } }
const RD = new Float32Array(N * N).fill(1e3);
for (const [ri, r] of ROADS.entries()) { // Strassenprofil glaetten und einbetten
  let prof = r.p.map(([x, z]) => at(x, z)); const isBridge = r.p.map(([x, z]) => ri === 0 && x > -122 && x < -56);
  for (let n = 0; n < 60; n++) prof = prof.map((v, i) => i && i < prof.length - 1 ? (prof[i - 1] + v * 2 + prof[i + 1]) / 4 : v);
  const [D, T] = pathField(r.p, 22);
  for (let k = 0; k < N * N; k++) if (D[k] < 20) { const t = T[k], a = t | 0; if (isBridge[a]) continue; const h = mix(prof[a], prof[Math.min(prof.length - 1, a + 1)], t - a); H[k] = mix(H[k], h - .12 * ss(r.w, 0, D[k]) * 0 - (Math.abs(D[k] - 1.05) < .5 ? .05 : 0), ss(r.w + 13, r.w + .8, D[k])); RD[k] = Math.min(RD[k], D[k] / r.w); }
}
console.time('ao'); const AO = new Float32Array(N * N).fill(1);
for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) { let s = 0; const h = H[j * N + i]; for (let a = 0; a < 8; a++) { let m = 0; const c = Math.cos(a * .785), e = Math.sin(a * .785); for (const r of [2, 5, 11, 24]) { const X = Math.round(i + c * r), Y = Math.round(j + e * r); if (X >= 0 && Y >= 0 && X < N && Y < N) m = Math.max(m, (H[Y * N + X] - h) / r); } s += m / Math.sqrt(1 + m * m); } AO[j * N + i] = Math.max(0, 1 - s / 8 * 1.15); }
console.timeEnd('ao');
const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
function png(file, w, h, px) { // RGB 8 Bit, Filter "Up"
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = y ? 2 : 0; for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = px[y * w * 3 + x] - (y ? px[(y - 1) * w * 3 + x] : 0) & 255; }
  const ch = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I[8] = 8; I[9] = 2;
  writeFileSync(OUT + file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', I), ch('IDAT', deflateSync(raw, { level: 9 })), ch('IEND', Buffer.alloc(0))]));
}
const enc = h => Math.max(0, Math.min(65535, Math.round((h - HMIN) / (HMAX - HMIN) * 65535)));
const hp = new Uint8Array(N * N * 3), sp = new Uint8Array(N * N * 3), rp = new Uint8Array(N * N * 3), c255 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, e = enc(H[k]), x = i - HALF, z = j - HALF; hp[k * 3] = e >> 8; hp[k * 3 + 1] = e & 255; hp[k * 3 + 2] = c255(AO[k]);
  const o = Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz) + fbm(x * .05, z * .05, 3) * .5, veg = ss(2.1, 1.0, o);
  sp[k * 3] = c255(Math.min(1, Math.log1p(flow[k]) / 5)); sp[k * 3 + 1] = c255(ss(1.45, .75, RD[k])); sp[k * 3 + 2] = c255(veg);
  const dx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / 2, dz = (H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i]) / 2, l = 1 / Math.hypot(dx, 1, dz), s = Math.max(0, (dx * .5 + .7 + dz * .5) * l), sl = 1 - l;
  let c = [214, 184, 138]; const rk = ss(.12, .4, sl); c = c.map((v, q) => mix(v, [150, 104, 72][q], rk)); c = c.map((v, q) => mix(v, [96, 118, 66][q], veg * .65)); c = c.map((v, q) => mix(v, [238, 218, 180][q], ss(1.1, .8, RD[k]) * .8)); if (H[k] < WATER_Y) c = [58, 112, 118];
  const cont = Math.abs(H[k] / 10 - Math.round(H[k] / 10)) < .012 / Math.max(.08, l) * .8 ? .86 : 1; for (let q = 0; q < 3; q++) rp[k * 3 + q] = Math.max(0, Math.min(255, c[q] * (.45 + s * .72) * (.55 + .45 * AO[k]) * cont));
}
png('height.png', N, N, hp); png('splat.png', N, N, sp); png('relief.png', N, N, rp);
{ const M = 257, o = new Uint8Array(M * M * 3); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i - 128) * 24, z = (j - 128) * 24; const v = Math.max(0, Math.min(65535, Math.round((form(x, z) - HMIN) / 400 * 65535))); o[(j * M + i) * 3] = v >> 8; o[(j * M + i) * 3 + 1] = v & 255; } png('outer.png', M, M, o); }
console.log('Bereich', H.reduce((a, b) => Math.min(a, b)), H.reduce((a, b) => Math.max(a, b)), 'Bruecke', at(-118, 262), at(-90, 262), at(-60, 262), 'Oase', at(-20, 20), 'Radar', at(60, -300));
