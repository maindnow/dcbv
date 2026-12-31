// Wege: vorberechnete Navigationsnetze (Recast/Detour, gebacken von tools/world/bake_nav.mjs) mit geglätteten Pfaden; das Raster darunter bleibt für Startplätze und als Rückfall.
import { aus } from '../engine/aus.js';
export const GELAENDE = 1, STRASSE = 2, HANG = 3, FLACHWASSER = 4;
// Masse der Läufer: Radius, Höhe, Stufe, Hang in Grad, Zellen; schraeg: ab dieser Neigung (Normale y) teurer
export const NETZE = { fuss: { r: .45, h: 1.75, stufe: .55, hang: 46, cs: .4, ch: .14, schraeg: .82 }, fahrzeug: { r: 1.6, h: 2.7, stufe: .8, hang: 29, cs: .4, ch: .2, schraeg: .93 } };
const KOSTEN = { fuss: { [GELAENDE]: 1.25, [STRASSE]: 1, [HANG]: 2.6, [FLACHWASSER]: 4 }, fahrzeug: { [GELAENDE]: 1.9, [STRASSE]: 1, [HANG]: 3.4, [FLACHWASSER]: 6 } };
// Rasterrückfall: 4-m-Raster, Kosten aus Hang, Hindernissen, Wasser und Strassen. A* mit Binaerhaufen.
import { ROADS, WATER_Y, distToPath } from '../world/layout.js';
const C = 4, M = 250, H0 = M * C / 2;
export class Nav {
  static async create(ph, laden) { // laden(name) -> ArrayBuffer | Uint8Array, wasm(): Puffer der .wasm-Datei
    const nav = new Nav(ph); if (!laden || aus('recast')) return nav; try { nav.netz = await DetourNetz.create(ph, laden); } catch (e) { console.warn('Navigationsnetz fehlt, Rastersuche bleibt:', e.message || e); } return nav;
  }
  constructor(ph) {
    this.ph = ph; const n = M * M; this.walk = new Uint8Array(n); this.drive = new Uint8Array(n); this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Uint32Array(n); this.gen = 0; const nn = {}, near = new Uint8Array(n);
    for (const r of ROADS) for (const [x, z] of r.p) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = this.id(x + a * 3, z + b * 3); if (k >= 0) near[k] = 1; }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i + .5) * C - H0, z = (j + .5) * C - H0, k = j * M + i, s = ph.normal(x, z, nn).y, h = ph.height(x, z), bridge = x > -124 && x < -54 && Math.abs(z - 262) < 4.2; let w = near[k] ? 1 : 2; if (s < .8) w = 6; if (s < .68) w = 0; if (h < WATER_Y - .7) w = 0; else if (h < WATER_Y) w = 9; let d = w; if (s < .86) d = 0; if (bridge) { w = d = 1; } else for (const b of ph.query(x, z, 1.4)) { if (b.dyn) continue; if (b.vox) { const v = Math.min(b.vox.wert(x, h + .7, z), b.vox.wert(x, h + 1.5, z)); if (v < .5) w = 0; if (v < 1.6) d = 0; continue; } if (b.y + b.hy < h + .5 || b.y - b.hy > h + 1.7) continue; const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.hx, lz = Math.abs(dx * b.s + dz * b.c) - b.hz; if (lx < .45 && lz < .45) w = 0; if (lx < 1.4 && lz < 1.4) d = 0; } if (x > -121 && x < -57 && !bridge && Math.abs(z - 262) < 9) w = d = 0; /* neben der Brücke kein seitlicher Übergang auf die Fahrbahn */ this.walk[k] = w; this.drive[k] = d; }
    const d0 = this.drive.slice(); for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const k = j * M + i; if (d0[k] && (!d0[k - 1] || !d0[k + 1] || !d0[k - M] || !d0[k + M]) && !(((i + .5) * C - H0) > -124 && ((i + .5) * C - H0) < -54 && Math.abs((j + .5) * C - H0 - 262) < 6)) this.drive[k] = Math.min(20, d0[k] + 8); }
  }
  id(x, z) { const i = Math.floor((x + H0) / C), j = Math.floor((z + H0) / C); return i < 0 || j < 0 || i >= M || j >= M ? -1 : j * M + i; }
  free(k, map) { if (k >= 0 && map[k]) return k; const i0 = k % M, j0 = k / M | 0; for (let r = 1; r < 9; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const i = i0 + a, j = j0 + b; if (i >= 0 && j >= 0 && i < M && j < M && map[j * M + i]) return j * M + i; } return -1; }
  path(x0, z0, x1, z1, car, y0, y1) { const p = this.netz?.path(x0, z0, x1, z1, car, y0, y1); return p || this.raster(x0, z0, x1, z1, car); }
  raster(x0, z0, x1, z1, car) {
    const map = car ? this.drive : this.walk, s = this.free(this.id(clampM(x0), clampM(z0)), map), e = this.free(this.id(clampM(x1), clampM(z1)), map); if (s < 0 || e < 0) return null; const gen = ++this.gen, ex = e % M, ey = e / M | 0, heap = [s], F = this.F || (this.F = new Float32Array(M * M)); this.g[s] = 0; F[s] = 0; this.from[s] = -1; this.seen[s] = gen * 2; let it = 0;
    const up = i => { const v = heap[i]; while (i) { const p = i - 1 >> 1; if (F[heap[p]] <= F[v]) break; heap[i] = heap[p]; i = p; } heap[i] = v; }, down = () => { const v = heap[0], n = heap.length; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F[heap[c + 1]] < F[heap[c]]) c++; if (F[heap[c]] >= F[v]) break; heap[i] = heap[c]; i = c; } heap[i] = v; };
    while (heap.length && it++ < 26000) { const k = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; down(); } if (k === e) break; if (this.seen[k] === gen * 2 + 1) continue; this.seen[k] = gen * 2 + 1; const i = k % M, j = k / M | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= M || y >= M) continue; const q = y * M + x, c = map[q]; if (!c || (a && b && (!map[j * M + x] || !map[y * M + i]))) continue; if (this.seen[q] === gen * 2 + 1) continue; const g = this.g[k] + c * (a && b ? 1.414 : 1); if (this.seen[q] !== gen * 2 || g < this.g[q]) { this.g[q] = g; const dx = Math.abs(x - ex), dy = Math.abs(y - ey); F[q] = g + (dx + dy - .586 * Math.min(dx, dy)); this.from[q] = k; const nw = this.seen[q] !== gen * 2; this.seen[q] = gen * 2; if (nw) heap.push(q), up(heap.length - 1); else { heap.push(q); up(heap.length - 1); } } } }
    if (this.seen[e] < gen * 2) return null; const o = []; for (let k = e; k >= 0; k = this.from[k]) o.push([(k % M + .5) * C - H0, ((k / M | 0) + .5) * C - H0]); o.reverse(); const r = [o[0]]; for (let i = 1; i < o.length - 1; i++) if (i % 3 === 0 || Math.abs((o[i][0] - o[i - 1][0]) - (o[i + 1][0] - o[i][0])) + Math.abs((o[i][1] - o[i - 1][1]) - (o[i + 1][1] - o[i][1])) > .1) r.push(o[i]); r.push(o[o.length - 1]); return r;
  }
}
const clampM = v => Math.max(-H0 + 5, Math.min(H0 - 5, v)); void distToPath;

// Suche auf den Netzen: kürzeste Flächenfolge, Schnurzug, danach Ecken nach aussen rücken und abrunden
class DetourNetz {
  static async create(ph, laden) {
    const [R, { default: fabrik }, wasm, ...D] = await Promise.all([import('@recast-navigation/core'), import('@recast-navigation/wasm/wasm'), laden('recast.wasm'), ...Object.keys(NETZE).map(a => laden(`nav_${a}.bin`))]); await R.init(() => fabrik({ wasmBinary: wasm }));
    const n = new DetourNetz(); n.R = R; n.ph = ph; n.N = {}; let i = 0; for (const a of Object.keys(NETZE)) { const roh = new Uint8Array(D[i++]), d = roh[0] === 31 && roh[1] === 139 ? new Uint8Array(await new Response(new Blob([roh]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : roh, { navMesh } = R.importNavMesh(d); if (!navMesh) throw new Error('Netz ' + a); const filter = new R.QueryFilter(); filter.includeFlags = 0xffff; filter.excludeFlags = 0; for (const [k, c] of Object.entries(KOSTEN[a])) filter.setAreaCost(+k, c); n.N[a] = { mesh: navMesh, q: new R.NavMeshQuery(navMesh, { maxNodes: 24000 }), filter }; } return n;
  }
  // Boden unter dem Ziel: auf der Brücke die Fahrbahn, sonst das Gelände
  hoehe(x, z) { return x > -124 && x < -54 && Math.abs(z - 262) < 5 ? 15.4 : this.ph.height(x, z); }
  nah(N, x, y, z) { for (const e of [[1.5, 1.2, 1.5], [4, 3, 4], [14, 9, 14], [46, 14, 46]]) { const r = N.q.findNearestPoly({ x, y, z }, { filter: N.filter, halfExtents: { x: e[0], y: e[1], z: e[2] } }); if (r.success && r.nearestRef) return r; } return null; }
  path(x0, z0, x1, z1, car, y0, y1) {
    const N = this.N[car ? 'fahrzeug' : 'fuss'], q = N.q, a = this.nah(N, x0, y0 ?? this.hoehe(x0, z0), z0), b = this.nah(N, x1, y1 ?? this.hoehe(x1, z1), z1); if (!a || !b) return null; const f = q.findPath(a.nearestRef, b.nearestRef, a.nearestPoint, b.nearestPoint, { filter: N.filter, maxPathPolys: 1024 }), n = f.polys.size; if (!f.success || !n || f.polys.get(n - 1) !== b.nearestRef) { f.polys.destroy(); return null; }
    const s = q.findStraightPath(a.nearestPoint, b.nearestPoint, f.polys, { maxStraightPathPoints: 512 }), P = []; for (let i = 0; i < s.straightPathCount; i++) P.push([s.straightPath.get(i * 3), s.straightPath.get(i * 3 + 2), s.straightPath.get(i * 3 + 1)]); f.polys.destroy(); s.straightPath.destroy(); s.straightPathFlags.destroy(); s.straightPathRefs.destroy(); if (P.length < 2) P.push([b.nearestPoint.x, b.nearestPoint.z, b.nearestPoint.y]);
    const o = this.glatt(N, P, car ? 1.8 : .35, car ? 4 : 6); o.nah = car ? 5 : 1.1; return o;
  }
  frei(N, a, b) { const p = { x: a[0], y: a[2], z: a[1] }, r = q0(N, p); if (!r) return false; const h = N.q.raycast(r, p, { x: b[0], y: b[2], z: b[1] }, { filter: N.filter }); return h.success !== false && h.t > 1; }
  glatt(N, P, aussen, schritt) {
    const E = P.map(p => [...p]); for (let i = 1; i < P.length - 1; i++) { const [a, b, c] = [P[i - 1], P[i], P[i + 1]], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, ux = (b[0] - a[0]) / l1, uz = (b[1] - a[1]) / l1, vx = (c[0] - b[0]) / l2, vz = (c[1] - b[1]) / l2; let nx = ux - vx, nz = uz - vz; const m = Math.hypot(nx, nz); if (m < .12) continue; const d = Math.min(aussen, l1 * .4, l2 * .4) * Math.min(1, m); nx = nx / m * d; nz = nz / m * d; const z = [b[0] + nx, b[1] + nz, b[2]]; if (this.frei(N, b, z)) E[i] = z; }
    const o = [E[0]]; for (let i = 1; i < E.length; i++) { const a = E[i - 1], b = E[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / schritt)); for (let k = 1; k <= n; k++) { const t = k / n; o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return o;
  }
}
const q0 = (N, p) => { const r = N.q.findNearestPoly(p, { filter: N.filter, halfExtents: { x: .5, y: 2, z: .5 } }); return r.success && r.nearestRef; };
