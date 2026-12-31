// Eigene schlanke Physik: Hoehenfeld + gedrehte Quader (Yaw) im Raster, Strahlen, Figuren-Kapsel, Starrkoerper mit Radfedern.
import { HALF, N, WATER_Y } from '../world/layout.js';

const CELL = 8, GN = 160, GH = GN * CELL / 2;
export class Physics {
  constructor(H) { this.H = H; this.boxes = []; this.grid = Array.from({ length: GN * GN }, () => []); this.stamp = 0; }
  height(x, z) {
    const u = Math.max(0, Math.min(N - 1.001, x + HALF)), v = Math.max(0, Math.min(N - 1.001, z + HALF)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i, H = this.H;
    return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N] - H[k]) * b : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - a) + (H[k + 1] - H[k + N + 1]) * (1 - b);
  }
  normal(x, z, o = {}) { const e = .7, dx = this.height(x + e, z) - this.height(x - e, z), dz = this.height(x, z + e) - this.height(x, z - e), l = 1 / Math.hypot(dx, 2 * e, dz); o.x = -dx * l; o.y = 2 * e * l; o.z = -dz * l; return o; }
  // Quader: Mitte, halbe Masse, Drehung um Y, Material fuer Treffereffekte
  addBox(x, y, z, hx, hy, hz, yaw = 0, mat = 'stone', extra) {
    const b = { x, y, z, hx, hy, hz, c: Math.cos(yaw), s: Math.sin(yaw), yaw, mat, q: 0, id: this.boxes.length, ...extra }; this.boxes.push(b);
    const ex = Math.abs(b.c) * hx + Math.abs(b.s) * hz, ez = Math.abs(b.s) * hx + Math.abs(b.c) * hz; b.ex = ex; b.ez = ez;
    this._cells(x - ex, z - ez, x + ex, z + ez, c => c.push(b)); return b;
  }
  // Voxelkörper im selben Raster: Hüllquader mit Verweis .vox; bewegliche Quader (Kisten, Fässer) wandern mit moveBox
  addVox(k) { const b = this.addBox(k.x, k.y, k.z, k.h[0], k.h[1], k.h[2], k.yaw, k.mat, { vox: k }); this.boxes.pop(); k.box = b; return b; }
  zurueck(b) { this.boxes.push(b); this._cells(b.x - b.ex, b.z - b.ez, b.x + b.ex, b.z + b.ez, c => c.push(b)); return b; }
  removeBox(b) { this._cells(b.x - b.ex, b.z - b.ez, b.x + b.ex, b.z + b.ez, c => { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); }); const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1); }
  moveBox(b, x, y, z, hx, hy, hz, yaw) { this._cells(b.x - b.ex, b.z - b.ez, b.x + b.ex, b.z + b.ez, c => { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); }); Object.assign(b, { x, y, z, hx, hy, hz, yaw, c: Math.cos(yaw), s: Math.sin(yaw) }); b.ex = Math.abs(b.c) * hx + Math.abs(b.s) * hz; b.ez = Math.abs(b.s) * hx + Math.abs(b.c) * hz; this._cells(x - b.ex, z - b.ez, x + b.ex, z + b.ez, c => c.push(b)); }
  boxAbstand(b, x, y, z) { const dx = x - b.x, dz = z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * b.c - dz * b.s) - b.hx), Math.max(0, Math.abs(y - b.y) - b.hy), Math.max(0, Math.abs(dx * b.s + dz * b.c) - b.hz)); }
  // Liegt der Punkt in Boden, Quader oder Voxelkörper?
  fest(x, y, z, skip) { if (y < this.height(x, z)) return true; for (const b of this.query(x, z, .01, _fq)) if (b.vox ? b.vox !== skip && b.vox.wert(x, y, z) < 0 : !b.dyn && this.boxAbstand(b, x, y, z) <= 0) return true; return false; }
  // Steht hier schon etwas? Bei Voxelfelsen zählt der Fuss, nicht der Hüllquader
  belegt(x, z, pad) { const h = this.height(x, z) + .6; return this.query(x, z, pad, _fq).some(b => !b.vox || b.vox.wert(x, h, z) < pad); }
  _cells(x0, z0, x1, z1, f) { const a = Math.max(0, Math.floor((x0 + GH) / CELL)), b = Math.min(GN - 1, Math.floor((x1 + GH) / CELL)), c = Math.max(0, Math.floor((z0 + GH) / CELL)), d = Math.min(GN - 1, Math.floor((z1 + GH) / CELL)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) f(this.grid[j * GN + i]); }
  query(x, z, r, out = []) { out.length = 0; const q = ++this.stamp; this._cells(x - r, z - r, x + r, z + r, c => { for (const b of c) if (b.q !== q) { b.q = q; if (Math.abs(b.x - x) < b.ex + r && Math.abs(b.z - z) < b.ez + r) out.push(b); } }); return out; }
  // Bodenhoehe unter einem Punkt: Terrain oder Quader-Oberseite bis yMax
  ground(x, z, yMax = 1e9, r = 0, ohneDyn = false) {
    let g = this.height(x, z), hit = null; const gx = Math.floor((x + GH) / CELL), gz = Math.floor((z + GH) / CELL);
    if (gx >= 0 && gz >= 0 && gx < GN && gz < GN) for (const b of this.grid[gz * GN + gx]) { if (b.vox) { if (b.y + b.hy <= g) continue; const q = b.vox.boden(x, z, yMax); if (q > g) { g = q; hit = b; } continue; } if (b.dyn && ohneDyn) continue; const top = b.y + b.hy; if (top <= g || top > yMax) continue; const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) <= b.hx + r && Math.abs(lz) <= b.hz + r) { g = top; hit = b; } }
    this.groundBox = hit; return g;
  }
  // Strahl gegen Terrain und Quader. Ergebnis: {t,x,y,z,nx,ny,nz,mat,box} oder null
  ray(ox, oy, oz, dx, dy, dz, max, skip) {
    let best = max, res = null; const o = this._r || (this._r = {});
    // Quader entlang des Rasters
    const q = ++this.stamp; let i = Math.floor((ox + GH) / CELL), j = Math.floor((oz + GH) / CELL); const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, tdx = Math.abs(CELL / (dx || 1e-9)), tdz = Math.abs(CELL / (dz || 1e-9));
    let tx = ((i + (dx > 0 ? 1 : 0)) * CELL - GH - ox) / (dx || 1e-9), tz = ((j + (dz > 0 ? 1 : 0)) * CELL - GH - oz) / (dz || 1e-9), t = 0;
    for (let n = 0; n < 400 && t < best; n++) {
      if (i >= 0 && j >= 0 && i < GN && j < GN) for (const b of this.grid[j * GN + i]) if (b.q !== q && b !== skip) { b.q = q; if (b.vox) { const h = b.vox.strahl(ox, oy, oz, dx, dy, dz, best); if (h >= 0 && h < best) { best = h; res = o; o.box = b; b.vox.neigung(ox + dx * h, oy + dy * h, oz + dz * h, _t); o.nx = _t.x; o.ny = _t.y; o.nz = _t.z; o.mat = b.mat; } continue; } const h = rayBox(b, ox, oy, oz, dx, dy, dz, best); if (h >= 0 && h < best) { best = h; res = o; o.box = b; o.nx = _n[0]; o.ny = _n[1]; o.nz = _n[2]; o.mat = b.mat; } }
      if (tx < tz) { t = tx; tx += tdx; i += si; } else { t = tz; tz += tdz; j += sj; }
    }
    // Terrain: adaptiver Marsch + Bisektion
    let a = 0, pa = oy - this.height(ox, oz); const st = 1.2;
    if (pa < 0) { best = 0; res = o; o.box = null; o.nx = 0; o.ny = 1; o.nz = 0; o.mat = 'sand'; }
    else while (a < best) {
      const step = Math.max(st, pa * .55), b = Math.min(best, a + step), pb = oy + dy * b - this.height(ox + dx * b, oz + dz * b);
      if (pb < 0) { let lo = a, hi = b; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; oy + dy * m - this.height(ox + dx * m, oz + dz * m) < 0 ? hi = m : lo = m; } if (hi < best) { best = hi; res = o; o.box = null; this.normal(ox + dx * hi, oz + dz * hi, _t); o.nx = _t.x; o.ny = _t.y; o.nz = _t.z; o.mat = 'sand'; } break; }
      if (pb > 160 && dy > 0) break; a = b; pa = pb; if (b >= best) break;
    }
    if (!res) return null; o.t = best; o.x = ox + dx * best; o.y = oy + dy * best; o.z = oz + dz * best; return o;
  }
  clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; const h = this.ray(ax, ay, az, dx / l, dy / l, dz / l, l - .2); return !h; }
  // Kapsel (Figur) aus Quadern schieben. p: Fusspunkt
  push(p, r, h, step = .55) {
    let hit = false; for (let it = 0; it < 2; it++) for (const b of this.query(p.x, p.z, r + .1, _q)) {
      const top = b.y + b.hy, bot = b.y - b.hy; if (p.y + step >= top || p.y + h <= bot) continue; if (b.vox) { if (pushVox(b.vox, p, r, h, step)) hit = true; continue; }
      const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz)); let ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez), px, pz;
      if (d >= r) continue; hit = true;
      if (d > 1e-5) { const k = (r - d) / d; px = ex * k; pz = ez * k; } else { const ax = b.hx - Math.abs(lx), az = b.hz - Math.abs(lz); if (ax < az) { px = (ax + r) * Math.sign(lx || 1); pz = 0; } else { px = 0; pz = (az + r) * Math.sign(lz || 1); } }
      p.x += px * b.c + pz * b.s; p.z += -px * b.s + pz * b.c;
    } return hit;
  }
  water(x, z) { return this.height(x, z) < WATER_Y ? WATER_Y : -1e9; }
}
const _n = [0, 0, 0], _t = {}, _q = [], _fq = [];
// Kapsel gegen Distanzfeld: in drei Höhen messen und waagrecht hinausschieben
function pushVox(k, p, r, h, step) { let hit = false; for (const f of [0, .5, 1]) { const y = p.y + step + .12 + (h - step - .3) * f, v = k.wert(p.x, y, p.z); if (v >= r) continue; k.neigung(p.x, y, p.z, _t); const l = Math.hypot(_t.x, _t.z); if (l < .12) continue; const m = Math.min(.3, (r - v) / Math.max(.45, l)) / l; p.x += _t.x * m; p.z += _t.z * m; hit = true; } return hit; }
function rayBox(b, ox, oy, oz, dx, dy, dz, max) {
  const rx = ox - b.x, rz = oz - b.z, lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, ly = oy - b.y, ax = dx * b.c - dz * b.s, az = dx * b.s + dz * b.c; let t0 = 0, t1 = max, ax0 = -1, sg = 0;
  const O = [lx, ly, lz], D = [ax, dy, az], S = [b.hx, b.hy, b.hz];
  for (let k = 0; k < 3; k++) { if (Math.abs(D[k]) < 1e-9) { if (Math.abs(O[k]) > S[k]) return -1; continue; } const i = 1 / D[k]; let a = (-S[k] - O[k]) * i, c = (S[k] - O[k]) * i, s = -1; if (a > c) { const w = a; a = c; c = w; s = 1; } if (a > t0) { t0 = a; ax0 = k; sg = s; } if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (ax0 < 0) return -1; const nx = ax0 === 0 ? sg : 0, nz = ax0 === 2 ? sg : 0; _n[0] = nx * b.c + nz * b.s; _n[1] = ax0 === 1 ? sg : 0; _n[2] = -nx * b.s + nz * b.c; return t0;
}

// Starrkoerper mit Kontaktpunkten. Lage als Quaternion [x,y,z,w].
export class Body {
  constructor(mass, half) { this.m = mass; this.p = { x: 0, y: 0, z: 0 }; this.v = { x: 0, y: 0, z: 0 }; this.w = { x: 0, y: 0, z: 0 }; this.q = [0, 0, 0, 1]; const [a, b, c] = half; this.I = [mass / 3 * (b * b + c * c), mass / 3 * (a * a + c * c), mass / 3 * (a * a + b * b)]; this.f = { x: 0, y: 0, z: 0 }; this.t = { x: 0, y: 0, z: 0 }; this.basis(); this.sleep = 0; }
  basis() { const [x, y, z, w] = this.q; this.R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; }
  dir(x, y, z, o = {}) { const R = this.R; o.x = R[0] * x + R[1] * y + R[2] * z; o.y = R[3] * x + R[4] * y + R[5] * z; o.z = R[6] * x + R[7] * y + R[8] * z; return o; }
  inv(x, y, z, o = {}) { const R = this.R; o.x = R[0] * x + R[3] * y + R[6] * z; o.y = R[1] * x + R[4] * y + R[7] * z; o.z = R[2] * x + R[5] * y + R[8] * z; return o; }
  point(x, y, z, o = {}) { this.dir(x, y, z, o); o.x += this.p.x; o.y += this.p.y; o.z += this.p.z; return o; }
  vel(px, py, pz, o = {}) { const rx = px - this.p.x, ry = py - this.p.y, rz = pz - this.p.z, w = this.w; o.x = this.v.x + w.y * rz - w.z * ry; o.y = this.v.y + w.z * rx - w.x * rz; o.z = this.v.z + w.x * ry - w.y * rx; return o; }
  force(fx, fy, fz, px, py, pz) { const f = this.f; f.x += fx; f.y += fy; f.z += fz; if (px !== undefined) { const rx = px - this.p.x, ry = py - this.p.y, rz = pz - this.p.z, t = this.t; t.x += ry * fz - rz * fy; t.y += rz * fx - rx * fz; t.z += rx * fy - ry * fx; } }
  impulse(jx, jy, jz, px, py, pz) { this.v.x += jx / this.m; this.v.y += jy / this.m; this.v.z += jz / this.m; const rx = px - this.p.x, ry = py - this.p.y, rz = pz - this.p.z; this._ang(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx, 1); }
  _ang(tx, ty, tz, dt) { const l = this.inv(tx, ty, tz, _a); l.x *= dt / this.I[0]; l.y *= dt / this.I[1]; l.z *= dt / this.I[2]; const d = this.dir(l.x, l.y, l.z, _b); this.w.x += d.x; this.w.y += d.y; this.w.z += d.z; }
  setYaw(y) { this.q = [0, Math.sin(y / 2), 0, Math.cos(y / 2)]; this.basis(); }
  yaw() { const R = this.R; return Math.atan2(R[2], R[8]); } // Blick entlang -Z: yaw 0
  step(dt, g = 9.81) {
    const { v, w, f, t, m, p, q } = this; v.x += f.x / m * dt; v.y += (f.y / m - g) * dt; v.z += f.z / m * dt; this._ang(t.x, t.y, t.z, dt); f.x = f.y = f.z = t.x = t.y = t.z = 0;
    const wl = Math.hypot(w.x, w.y, w.z); if (wl > 9) { const k = 9 / wl; w.x *= k; w.y *= k; w.z *= k; }
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; const h = dt / 2, [x, y, z, s] = q; let a = x + h * (w.x * s + w.y * z - w.z * y), b = y + h * (w.y * s + w.z * x - w.x * z), c = z + h * (w.z * s + w.x * y - w.y * x), d = s - h * (w.x * x + w.y * y + w.z * z); const l = 1 / Math.hypot(a, b, c, d); q[0] = a * l; q[1] = b * l; q[2] = c * l; q[3] = d * l; this.basis();
  }
  // Rumpfpunkte gegen Terrain und Quader; liefert groesste Aufprallgeschwindigkeit
  collide(ph, pts, bounce = .15, mu = .55) {
    let imp = 0; for (const [x, y, z] of pts) {
      const P = this.point(x, y, z, _c), g = ph.height(P.x, P.z); if (P.y < g) { const n = ph.normal(P.x, P.z, _d); imp = Math.max(imp, this._contact(P, n.x, n.y, n.z, (g - P.y) * n.y, bounce, mu)); }
      for (const b of ph.query(P.x, P.z, .05, _bq)) { if (b.dyn) continue; if (b.vox) { const v = b.vox.wert(P.x, P.y, P.z); if (v < 0) { b.vox.neigung(P.x, P.y, P.z, _d); imp = Math.max(imp, this._contact(P, _d.x, _d.y, _d.z, Math.min(.5, -v), bounce, mu)); } continue; } if (P.y > b.y + b.hy || P.y < b.y - b.hy) continue; const dx = P.x - b.x, dz = P.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, ax = b.hx - Math.abs(lx), az = b.hz - Math.abs(lz), ay = b.y + b.hy - P.y; if (ax < 0 || az < 0) continue; let nx = 0, ny = 0, nz = 0, d; if (ay < ax && ay < az) { ny = 1; d = ay; } else if (ax < az) { d = ax; const s = Math.sign(lx || 1); nx = s * b.c; nz = -s * b.s; } else { d = az; const s = Math.sign(lz || 1); nx = s * b.s; nz = s * b.c; } imp = Math.max(imp, this._contact(P, nx, ny, nz, d, bounce, mu)); }
    } return imp;
  }
  _contact(P, nx, ny, nz, depth, e, mu) {
    this.p.x += nx * depth * .5; this.p.y += ny * depth * .5; this.p.z += nz * depth * .5; const v = this.vel(P.x, P.y, P.z, _e), vn = v.x * nx + v.y * ny + v.z * nz; if (vn >= 0) return 0;
    const rx = P.x - this.p.x, ry = P.y - this.p.y, rz = P.z - this.p.z, cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, l = this.inv(cx, cy, cz, _a), k = 1 / this.m + l.x * l.x / this.I[0] + l.y * l.y / this.I[1] + l.z * l.z / this.I[2], j = -(1 + e) * vn / k;
    const tx = v.x - vn * nx, ty = v.y - vn * ny, tz = v.z - vn * nz, tl = Math.hypot(tx, ty, tz) || 1, jt = Math.min(mu * j, tl * this.m * .35); this.impulse(nx * j - tx / tl * jt, ny * j - ty / tl * jt, nz * j - tz / tl * jt, P.x, P.y, P.z); return -vn;
  }
}
const _a = {}, _b = {}, _c = {}, _d = {}, _e = {}, _bq = [];
