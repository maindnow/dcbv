// Sprengbare Bauteile als Voxelkörper: Distanzfeld im Raster, glatte Haut durch Surface Nets, neu vernetzt werden nur berührte Blöcke.
// Verfahren nach godot_voxel (SDF-Blöcke, max() als Ausschnitt, lose Stücke abtrennen); eigene Umsetzung ohne Grafik, läuft auch in Node.
import { L } from '../world/layers.js';
export const BLOCK = 16;
const G0 = -9, LEHM = new Set([L.plaster, L.stucco, L.blocks, L.ziegel, L.lehm].filter(v => v !== undefined)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// Rauschen nur aus Ganzzahlen: gleiche Werte auf jedem Rechner
export function streu(x, y, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 506952113); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
export function rausch(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c), l = (p, q, t) => p + (q - p) * t; return l(l(l(streu(i, j, k), streu(i + 1, j, k), u), l(streu(i, j + 1, k), streu(i + 1, j + 1, k), u), v), l(l(streu(i, j, k + 1), streu(i + 1, j, k + 1), u), l(streu(i, j + 1, k + 1), streu(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; }

export class VoxKoerper {
  // o: Mitte x,y,z; yaw; n Proben und s Abstand je Achse; d0 Distanz je Probe (negativ = innen); art 'fels' | 'wand'
  constructor(o) {
    Object.assign(this, { yaw: 0, mat: 'stone', lip: .95 }, o); const [nx, ny, nz] = this.n; this.N = nx * ny * nz; this.c = Math.cos(this.yaw); this.s_ = Math.sin(this.yaw); this.d = Float32Array.from(this.d0); this.g = null; this.a = null; this.h = this.n.map((n, i) => (n - 1) / 2 * this.s[i]); this.bn = this.n.map(n => Math.ceil(n / BLOCK)); this.bloecke = Array.from({ length: this.bn[0] * this.bn[1] * this.bn[2] }, (_, i) => ({ i, neu: true, m: null })); this.stand = 0;
  }
  innen(x, y, z, o = _l) { const dx = x - this.x, dz = z - this.z; o[0] = dx * this.c - dz * this.s_; o[1] = y - this.y; o[2] = dx * this.s_ + dz * this.c; return o; }
  aussen(x, y, z, o = {}) { o.x = this.x + x * this.c + z * this.s_; o.y = this.y + y; o.z = this.z - x * this.s_ + z * this.c; return o; }
  probe(f, lx, ly, lz) { // dreilinear; ausserhalb: Abstand zum Raster dazu
    const [nx, ny, nz] = this.n, u = (lx + this.h[0]) / this.s[0], v = (ly + this.h[1]) / this.s[1], w = (lz + this.h[2]) / this.s[2], U = clamp(u, 0, nx - 1.0001), V = clamp(v, 0, ny - 1.0001), W = clamp(w, 0, nz - 1.0001), i = U | 0, j = V | 0, k = W | 0, a = U - i, b = V - j, c = W - k, q = (k * ny + j) * nx + i, Y = nx, Z = nx * ny;
    const e = (f[q] * (1 - a) + f[q + 1] * a) * (1 - b) + (f[q + Y] * (1 - a) + f[q + Y + 1] * a) * b, g = (f[q + Z] * (1 - a) + f[q + Z + 1] * a) * (1 - b) + (f[q + Z + Y] * (1 - a) + f[q + Z + Y + 1] * a) * b, r = e + (g - e) * c; if (u > U - 1e-3 && u < U + 1e-3 && v > V - 1e-3 && v < V + 1e-3 && w > W - 1e-3 && w < W + 1e-3) return r; return r + Math.hypot((u - U) * this.s[0], (v - V) * this.s[1], (w - W) * this.s[2]);
  }
  wert(x, y, z) { const l = this.innen(x, y, z); return this.probe(this.d, l[0], l[1], l[2]); }
  neigung(x, y, z, o = {}) { const l = this.innen(x, y, z, _m), [a, b, c] = l, ex = this.s[0] * .6, ey = this.s[1] * .6, ez = this.s[2] * .6, f = this.d; const gx = (this.probe(f, a + ex, b, c) - this.probe(f, a - ex, b, c)) / ex, gy = (this.probe(f, a, b + ey, c) - this.probe(f, a, b - ey, c)) / ey, gz = (this.probe(f, a, b, c + ez) - this.probe(f, a, b, c - ez)) / ez, m = 1 / (Math.hypot(gx, gy, gz) || 1); o.x = (gx * this.c + gz * this.s_) * m; o.y = gy * m; o.z = (-gx * this.s_ + gz * this.c) * m; return o; }
  // Strahl: Kugelschritte durch das Distanzfeld, nur innerhalb des Rasters. Ergebnis Strecke oder -1
  strahl(ox, oy, oz, dx, dy, dz, max) {
    const O = this.innen(ox, oy, oz, _o), D = [dx * this.c - dz * this.s_, dy, dx * this.s_ + dz * this.c]; let t0 = 0, t1 = max; for (let k = 0; k < 3; k++) { const H = this.h[k]; if (Math.abs(D[k]) < 1e-9) { if (Math.abs(O[k]) > H) return -1; continue; } let a = (-H - O[k]) / D[k], b = (H - O[k]) / D[k]; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return -1; }
    const W = t => this.probe(this.d, O[0] + D[0] * t, O[1] + D[1] * t, O[2] + D[2] * t), mn = Math.min(...this.s) * .22; let t = t0, tv = t0; for (let i = 0; i < 300 && t <= t1; i++) { const v = W(t); if (v < .004) { if (i === 0) return t; let a = tv, b = t; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; W(m) < .004 ? b = m : a = m; } return b; } tv = t; t += Math.max(mn, v * this.lip); } return -1;
  }
  // höchste begehbare Fläche unter yMax
  boden(x, z, yMax) { const l = this.innen(x, 0, z, _o), top = this.h[1], lx = l[0], lz = l[2]; if (Math.abs(lx) > this.h[0] || Math.abs(lz) > this.h[2]) return -1e9; let y = Math.min(top, yMax - this.y), drin = true; const st = this.s[1] * .3; for (let i = 0; i < 400 && y > -top; i++) { const v = this.probe(this.d, lx, y, lz); if (drin) { if (v < 0) { y -= Math.max(st, -v * .6); continue; } drin = false; } if (v < .008) return this.y + y; y -= Math.max(.01, v * this.lip * (v < st ? .6 : 1)); } return -1e9; }
  // Schnitt mit Kugel; Rand rauh, Lehm bricht steinweise. Rückgabe: ausgebrochene Proben
  schnitt(e, r) {
    const [nx, ny] = this.n, [sx, sy, sz] = this.s, l = this.innen(e.x, e.y, e.z, _o), saum = r > .3 ? r * .45 + .08 : r * .4, R = r * 1.3 + saum, lo = [0, 1, 2].map(i => Math.max(0, Math.floor((l[i] - R + this.h[i]) / this.s[i]))), hi = [0, 1, 2].map(i => Math.min(this.n[i] - 1, Math.ceil((l[i] + R + this.h[i]) / this.s[i]))); if (lo.some((v, i) => v > hi[i])) return null;
    if (!this.g) { this.g = new Float32Array(this.N).fill(G0); this.a = new Float32Array(this.N); } const wand = this.art === 'wand', f = wand ? 2.6 / Math.max(.5, r) : 1.3 / Math.max(.6, r), aus = []; let da = false;
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const x = i * sx - this.h[0], y = j * sy - this.h[1], z = k * sz - this.h[2], D = Math.hypot(x - l[0], y - l[1], z - l[2]); if (D > R) continue; const wx = this.x + x * this.c + z * this.s_, wy = this.y + y, wz = this.z - x * this.s_ + z * this.c; let n = rausch(wx * f, wy * f, wz * f) * .17; if (wand && r > .3) { const q = Math.floor(wy / .16); n += (streu(Math.floor(((this.h[0] > this.h[2] ? x : z) + (q & 1) * .16) / .32), q, Math.floor(this.x + this.z)) - .5) * .2; }
      const v = r * (1 + n) - D, q = (k * ny + j) * nx + i, A = clamp(1 + v / saum, 0, 1); if (A > this.a[q]) { this.a[q] = A; da = true; } if (v > this.g[q]) { this.g[q] = v; const alt = this.d[q], w = Math.max(this.d0[q], v); if (w > alt) { this.d[q] = w; da = true; if (alt < 0 && w >= 0) aus.push(q); } }
    }
    if (!da) return null; this.schmutz(lo, hi); return aus;
  }
  schmutz(lo, hi) { this.stand++; const b0 = lo.map(v => Math.max(0, Math.floor((v - 2) / BLOCK))), b1 = hi.map((v, i) => Math.min(this.bn[i] - 1, Math.floor((v + 2) / BLOCK))); for (let k = b0[2]; k <= b1[2]; k++) for (let j = b0[1]; j <= b1[1]; j++) for (let i = b0[0]; i <= b1[0]; i++) this.bloecke[(k * this.bn[1] + j) * this.bn[0] + i].neu = true; }
  ort(q, o = {}) { const nx = this.n[0], ny = this.n[1]; return this.aussen(q % nx * this.s[0] - this.h[0], (q / nx | 0) % ny * this.s[1] - this.h[1], (q / (nx * ny) | 0) * this.s[2] - this.h[2], o); }
  // Stücke ohne Halt finden und herausnehmen
  lose(halt) {
    const [nx, ny, nz] = this.n, F = new Uint8Array(this.N), st = [], d = this.d, Z = nx * ny; const flut = z => { const L = []; while (st.length) { const q = st.pop(); L.push(q); const i = q % nx, j = (q / nx | 0) % ny, k = q / Z | 0; if (i && !F[q - 1] && d[q - 1] < 0) { F[q - 1] = z; st.push(q - 1); } if (i < nx - 1 && !F[q + 1] && d[q + 1] < 0) { F[q + 1] = z; st.push(q + 1); } if (j && !F[q - nx] && d[q - nx] < 0) { F[q - nx] = z; st.push(q - nx); } if (j < ny - 1 && !F[q + nx] && d[q + nx] < 0) { F[q + nx] = z; st.push(q + nx); } if (k && !F[q - Z] && d[q - Z] < 0) { F[q - Z] = z; st.push(q - Z); } if (k < nz - 1 && !F[q + Z] && d[q + Z] < 0) { F[q + Z] = z; st.push(q + Z); } } return L; };
    const wand = this.art === 'wand'; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < (wand ? ny : 1); j++) { const q = (k * ny + j) * nx + i; if (d[q] >= 0 || F[q]) continue; if (wand && !(j <= 1 || nx > 6 && (i <= 1 || i >= nx - 2) || nz > 6 && (k <= 1 || k >= nz - 2))) continue; if (halt(this, i, j, k)) { F[q] = 1; st.push(q); } } flut(1);
    const out = []; for (let q = 0; q < this.N; q++) if (d[q] < 0 && !F[q]) { F[q] = 2; st.push(q); out.push(flut(2)); } if (!out.length) return out; if (!this.g) { this.g = new Float32Array(this.N).fill(G0); this.a = new Float32Array(this.N); }
    const res = out.map(T => ({ proben: T, stueck: T.length > 5 ? this.stueck(T) : null })); for (const T of out) { const lo = [1e9, 1e9, 1e9], hi = [0, 0, 0]; for (const q of T) { this.g[q] = Math.max(this.g[q], .05); d[q] = Math.max(d[q], .05); this.a[q] = 1; [q % nx, (q / nx | 0) % ny, q / Z | 0].forEach((v, c) => { lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }); } this.schmutz(lo, hi); } return res;
  }
  // Abgelöstes Stück als eigener kleiner Körper (nur zum Vernetzen)
  stueck(T) {
    const [nx, ny] = this.n, lo = [1e9, 1e9, 1e9], hi = [0, 0, 0], I = q => [q % nx, (q / nx | 0) % ny, q / (nx * ny) | 0]; for (const q of T) I(q).forEach((v, c) => { lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }); const n = lo.map((v, c) => hi[c] - v + 3), d0 = new Float32Array(n[0] * n[1] * n[2]).fill(Math.min(...this.s) * .5), a = new Float32Array(d0.length).fill(1);
    for (const q of T) { const p = I(q), w = ((p[2] - lo[2] + 1) * n[1] + p[1] - lo[1] + 1) * n[0] + p[0] - lo[0] + 1; d0[w] = this.d[q]; a[w] = this.a?.[q] ?? 0; } const m = this.aussen(...lo.map((v, c) => (v + hi[c]) / 2 * this.s[c] - this.h[c])), k = new VoxKoerper({ ...m, yaw: this.yaw, n, s: this.s, d0, art: 'stueck', von: this.art, lay: this.lay, tint: this.tint, uvk: this.uvk }); k.a = a; k.vol = T.length * this.s[0] * this.s[1] * this.s[2]; return k;
  }
  heil() { if (!this.g) return; this.d.set(this.d0); this.g = this.a = null; this.stand++; for (const b of this.bloecke) b.neu = true; }
  // Surface Nets für einen Block. Ergebnis {pos,nor,a,ao,idx} in Weltrichtung relativ zur Mitte
  vernetze(b) {
    const [nx, ny, nz] = this.n, [sx, sy, sz] = this.s, d = this.d, Z = nx * ny, B = BLOCK, bi = b.i % this.bn[0], bj = (b.i / this.bn[0] | 0) % this.bn[1], bk = b.i / (this.bn[0] * this.bn[1]) | 0, i0 = bi * B, j0 = bj * B, k0 = bk * B, W = B + 1, map = KARTE, flach = this.art === 'wand', wand = flach || this.von === 'wand', pos = [], nor = [], at = [], ao = [], idx = [], c = this.c, s = this.s_, [hx, hy, hz] = this.h, V = [], neu = new Map(); map.fill(-1); b.neu = false;
    const ecke = (i, j, k) => { // Zelle -> Punkt; Zellen beginnen eins vor dem Block
      const m = ((k - k0 + 1) * W + j - j0 + 1) * W + i - i0 + 1; if (map[m] >= 0) return map[m]; const q = (k * ny + j) * nx + i; let x = 0, y = 0, z = 0, n = 0; const e = (p, r, ax, X, Y, Q) => { const a = d[p], w = d[r]; if ((a < 0) === (w < 0)) return; const t = a / (a - w); x += X + (ax === 0 ? t : 0); y += Y + (ax === 1 ? t : 0); z += Q + (ax === 2 ? t : 0); n++; };
      for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) { e(q + u * nx + w * Z, q + u * nx + w * Z + 1, 0, 0, u, w); e(q + u + w * Z, q + u + w * Z + nx, 1, u, 0, w); e(q + u + w * nx, q + u + w * nx + Z, 2, u, w, 0); }
      n ||= 1; x = i + x / n; y = j + y / n; z = k + z / n; if (flach) { if (i === 0) x = .5; else if (i === nx - 2) x = nx - 1.5; if (j === 0) y = .5; else if (j === ny - 2) y = ny - 1.5; if (k === 0) z = .5; else if (k === nz - 2) z = nz - 1.5; } V.push(x * sx - hx, y * sy - hy, z * sz - hz); return map[m] = V.length / 3 - 1; };
    const punkt = (e, fn) => { const x = V[e * 3], y = V[e * 3 + 1], z = V[e * 3 + 2]; let gx, gy, gz; if (fn) [gx, gy, gz] = fn; else { const F = wand && this.g ? this.g : d, ex = sx * .7, ey = sy * .7, ez = sz * .7; gx = (this.probe(F, x + ex, y, z) - this.probe(F, x - ex, y, z)) / ex; gy = (this.probe(F, x, y + ey, z) - this.probe(F, x, y - ey, z)) / ey; gz = (this.probe(F, x, y, z + ez) - this.probe(F, x, y, z - ez)) / ez; const l = 1 / (Math.hypot(gx, gy, gz) || 1); gx *= l; gy *= l; gz *= l; }
      let o = 1; if (!wand) for (const [r, w] of AO) o *= 1 - w * clamp(1 - this.probe(d, x + gx * r, y + gy * r, z + gz * r) / r * 1.15, 0, 1); pos.push(x * c + z * s, y, -x * s + z * c); nor.push(gx * c + gz * s, gy, -gx * s + gz * c); at.push(this.a ? this.probe(this.a, x, y, z) : 0); ao.push(o); return pos.length / 3 - 1; };
    const I1 = Math.min(nx - 1, i0 + B), J1 = Math.min(ny - 1, j0 + B), K1 = Math.min(nz - 1, k0 + B); for (let k = k0; k < K1; k++) for (let j = j0; j < J1; j++) for (let i = i0; i < I1; i++) {
      const q = (k * ny + j) * nx + i, a = d[q] < 0; for (let ax = 0; ax < 3; ax++) {
        const w = d[q + (ax === 0 ? 1 : ax === 1 ? nx : Z)] < 0; if (a === w) continue; let Q; if (ax === 0) { if (!j || !k) continue; Q = [ecke(i, j - 1, k - 1), ecke(i, j, k - 1), ecke(i, j, k), ecke(i, j - 1, k)]; } else if (ax === 1) { if (!i || !k) continue; Q = [ecke(i - 1, j, k - 1), ecke(i - 1, j, k), ecke(i, j, k), ecke(i, j, k - 1)]; } else { if (!i || !j) continue; Q = [ecke(i - 1, j - 1, k), ecke(i, j - 1, k), ecke(i, j, k), ecke(i - 1, j, k)]; } if (!a) Q.reverse();
        let P; if (wand) { const p = ax === 0 ? i : ax === 1 ? j : k; let fn = null; if (flach && (a ? p === this.n[ax] - 2 : p === 0)) { fn = [0, 0, 0]; fn[ax] = a ? 1 : -1; } P = Q.map(e => punkt(e, fn)); } else P = Q.map(e => { let r = neu.get(e); if (r === undefined) neu.set(e, r = punkt(e)); return r; }); idx.push(P[0], P[1], P[2], P[0], P[2], P[3]);
      }
    } return b.m = { pos: new Float32Array(pos), nor: new Float32Array(nor), a: new Float32Array(at), ao: new Float32Array(ao), idx: new Uint32Array(idx) };
  }
  // Alle Blöcke zusammen; vernetzt nur neu, was sich geändert hat. Liefert auch die Liste der geänderten Blöcke
  netz() { const neu = []; for (const b of this.bloecke) if (b.neu) { this.vernetze(b); neu.push(b); } let n = 0, m = 0; for (const b of this.bloecke) { n += b.m.pos.length / 3; m += b.m.idx.length; } const r = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), a: new Float32Array(n), ao: new Float32Array(n), idx: new Uint32Array(m), neu }; n = m = 0; for (const { m: q } of this.bloecke) { r.pos.set(q.pos, n * 3); r.nor.set(q.nor, n * 3); r.a.set(q.a, n); r.ao.set(q.ao, n); for (let i = 0; i < q.idx.length; i++) r.idx[m + i] = q.idx[i] + n; n += q.pos.length / 3; m += q.idx.length; } return r; }
}
const _l = [0, 0, 0], _m = [0, 0, 0], _o = [0, 0, 0], AO = [[.5, .3], [1.3, .35], [3, .4]], KARTE = new Int32Array((BLOCK + 1) ** 3);

// Lehmquader -> Voxelkörper mit bündigen Aussenflächen
export const brechbar = b => !b.vox && !b.fest && LEHM.has(b.lay) && b.hy > .2 && Math.min(b.hx, b.hz) <= .45;
export function wandAus(b) {
  const S = .125, H = [b.hx, b.hy, b.hz], n = H.map(h => Math.max(3, Math.round(2 * h / S)) + 2), s = H.map((h, i) => 2 * h / (n[i] - 2)), d0 = new Float32Array(n[0] * n[1] * n[2]); let q = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const x = Math.abs((i - (n[0] - 1) / 2) * s[0]) - b.hx, y = Math.abs((j - (n[1] - 1) / 2) * s[1]) - b.hy, z = Math.abs((k - (n[2] - 1) / 2) * s[2]) - b.hz; d0[q++] = Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0); }
  return new VoxKoerper({ x: b.x, y: b.y, z: b.z, yaw: b.yaw, n, s, d0, art: 'wand', mat: b.mat, lay: b.lay, tint: b.tint, uvk: b.uvk, quader: b });
}

// Zerstörung der ganzen Welt: Ereignisse {x,y,z,r,art} anwenden, protokollieren, heilen. max() ist vertauschbar, darum ist die Reihenfolge egal.
export class Zerstoerung {
  constructor(ph) { this.ph = ph; ph.zer = this; this.koerper = []; this.log = []; this.nach = null; this.vorWand = null; this.an = true; }
  rund(e) { const r = v => Math.round(v * 100) / 100; return { x: r(e.x), y: r(e.y), z: r(e.z), r: r(e.r), art: e.art }; }
  dazu(k) { this.koerper.push(k); this.ph.addVox(k); return k; }
  // Trifft eine kleine Wirkung (schwere Kugel) überhaupt etwas Sprengbares?
  trifft(e) { return this.an && this.ph.query(e.x, e.z, e.r, _q).some(b => Math.abs(b.y - e.y) < b.hy + e.r && (brechbar(b) || b.vox?.art === 'wand')); }
  spreng(e, still) {
    const ph = this.ph, res = { koerper: [], teile: [], brocken: [], vol: 0 }; this.log.push(e); if (this.an) {
      const klein = e.art === 'kugel', da = []; for (const b of ph.query(e.x, e.z, e.r * 1.35, []).sort((a, b) => a.x - b.x || a.z - b.z || a.y - b.y)) { if (Math.abs(b.y - e.y) > b.hy + e.r * 1.35) continue; if (!b.vox) { if (!brechbar(b) || ph.boxAbstand(b, e.x, e.y, e.z) > e.r * 1.1) continue; const k = wandAus(b); this.vorWand?.(b, k); ph.removeBox(b); this.dazu(k); da.push(k); } else if (!(klein && b.vox.art === 'fels')) da.push(b.vox); }
      for (const k of da) { const a = k.schnitt(e, k.art === 'fels' ? e.r * .85 : e.r); if (!a) continue; res.koerper.push(k); for (let i = 0, st = Math.max(1, a.length / (klein ? 2 : 26)); i < a.length; i += st) res.teile.push({ ...k.ort(a[i | 0]), k }); res.vol += a.length * k.s[0] * k.s[1] * k.s[2]; }
      if (!klein) for (const k of res.koerper) if (!this.nach) for (const l of k.lose(this.halt)) { if (l.stueck) res.brocken.push(l.stueck); else res.teile.push({ ...k.ort(l.proben[0]), k, lose: true }); }
    } this.nach?.(e, res, still); return res;
  }
  // Halt haben Randproben, hinter denen Boden oder ein anderes Bauteil liegt; nur von oben hält nichts
  halt = (k, i, j, z) => { if (k.art === 'fels') return true; const o = (a, n) => n > 6 ? a <= 1 ? -1 : a >= n - 2 ? 1 : 0 : 0; for (const v of [[o(i, k.n[0]), 0, 0], [0, j <= 1 ? -1 : 0, 0], [0, 0, o(z, k.n[2])]]) { if (!v[0] && !v[1] && !v[2]) continue; const w = k.aussen((i + v[0] * 1.4) * k.s[0] - k.h[0], (j + v[1] * 1.4) * k.s[1] - k.h[1], (z + v[2] * 1.4) * k.s[2] - k.h[2], _w); if (this.ph.fest(w.x, w.y, w.z, k)) return true; } return false; };
  // Neue Runde: Felsen auffüllen, Wände wieder zu einfachen Quadern machen. Liefert { fels, wand }
  heil() { this.log.length = 0; const fels = [], wand = []; this.koerper = this.koerper.filter(k => { if (k.quader) { this.ph.removeBox(k.box); this.ph.zurueck(k.quader); wand.push(k); return false; } if (k.g) { k.heil(); fels.push(k); } return true; }); return { fels, wand }; }
}
const _w = {}, _q = [];
