// Lichtfeld der Map im 1-m-Raster, beim Laden aus Gelände und Kollisionsquadern gerechnet (läuft auch in Node).
// Ebene 0: Schattenhöhe mit Bauten | Himmelssicht 0..1 | Anteil besonnter Boden der Umgebung | Höhe, ab der wieder freier Himmel gilt
// Ebene 1: Schattenhöhe nur aus fernem Gelände (Tafelberge werfen ihren Schatten auch in den Nahbereich)
import { HALF, N } from './layout.js';
const FERN = 40;
export function lichtfeld(H, boxes, sun) {
  const n = N, T = new Float32Array(H), dach = new Float32Array(n * n).fill(1e9), nah = new Uint8Array(n * n), hl = Math.hypot(sun.x, sun.z) || 1e-6, tan = sun.y / hl, dx = sun.x / hl, dz = sun.z / hl;
  for (const b of boxes) { if (b.hy < .02) continue; const x0 = Math.max(0, Math.floor(b.x - b.ex + HALF)), x1 = Math.min(n - 1, Math.ceil(b.x + b.ex + HALF)), z0 = Math.max(0, Math.floor(b.z - b.ez + HALF)), z1 = Math.min(n - 1, Math.ceil(b.z + b.ez + HALF)), platte = b.hx > .8 && b.hz > .8, wirft = b.hy >= 1 || platte; if (!wirft) continue;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const X = x - HALF - b.x, Z = z - HALF - b.z; if (Math.abs(X * b.c - Z * b.s) > b.hx + .1 || Math.abs(X * b.s + Z * b.c) > b.hz + .1) continue; const k = z * n + x, u = b.y - b.hy, o = b.y + b.hy; if (o > T[k]) T[k] = o; if (platte && u > H[k] + 1.7) dach[k] = dach[k] > 1e8 ? u : Math.max(dach[k], u); }
    if (b.y + b.hy > H[Math.min(n - 1, Math.max(0, Math.round(b.z + HALF))) * n + Math.min(n - 1, Math.max(0, Math.round(b.x + HALF)))] + 1) for (let z = Math.max(0, z0 - 12); z <= Math.min(n - 1, z1 + 12); z++) nah.fill(1, z * n + Math.max(0, x0 - 12), z * n + Math.min(n - 1, x1 + 12) + 1); }
  const S = fegen(T, n, dx, dz, tan), G = fegen(H, n, dx, dz, tan), A = new Float32Array(n * n * 4), B = new Float32Array(n * n);
  // Himmelssicht: Horizontwinkel in acht Richtungen gegen die Bauten, unter Dächern Licht nur durch die Öffnungen
  const R8 = Array.from({ length: 8 }, (_, i) => [Math.cos(i * .7854 + .2), Math.sin(i * .7854 + .2)]), D = [1.2, 2.2, 3.5, 5.5, 8, 12], sicht = new Float32Array(n * n).fill(1), hoch = new Float32Array(n * n), offen = new Float32Array(n * n), lit = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) { offen[k] = dach[k] < 1e8 ? 0 : 1; lit[k] = offen[k] && H[k] + .3 > S[k] ? 1 : 0; }
  const of = weich(weich(offen, n, 2), n, 3), li = weich(weich(lit, n, 3), n, 4);
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const k = z * n + x, h = H[k]; hoch[k] = h - 20; if (!nah[k]) continue;
    if (!offen[k]) { sicht[k] = .12 + .5 * of[k]; hoch[k] = dach[k] + 1.1; continue; }
    let s = 0, m = h; for (const [a, b] of R8) { let t = 0; for (const d of D) { const i = Math.round(x + a * d), j = Math.round(z + b * d); if (i < 0 || j < 0 || i >= n || j >= n) break; const o = T[j * n + i]; const q = (o - h - .8) / d; if (q > t) t = q; if (d < 4 && o > m) m = o; } s += 1 / (1 + t * t); } sicht[k] = s / 8; if (m > h + .8) hoch[k] = m + .7; }
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const k = z * n + x; A[k * 4] = S[k]; A[k * 4 + 1] = sicht[k]; A[k * 4 + 2] = li[k]; A[k * 4 + 3] = hoch[k];
    const u = x + dx * FERN, v = z + dz * FERN; if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) { B[k] = -99; continue; } const i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * n + i; B[k] = (G[q] * (1 - a) + G[q + 1] * a) * (1 - b) + (G[q + n] * (1 - a) + G[q + n + 1] * a) * b - FERN * tan; }
  return { n, A, B };
}
// Schattenhöhe: alles darunter liegt im Schatten eines Hindernisses in Sonnenrichtung
function fegen(T, n, dx, dz, tan) {
  const S = new Float32Array(n * n), ax = Math.abs(dx) > Math.abs(dz), st = 1 / Math.max(Math.abs(dx), Math.abs(dz)), drop = st * tan, sx = dx * st, sz = dz * st, g = (X, Y) => Math.max(S[Y * n + X], T[Y * n + X]);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const m = (ax ? dx : dz) > 0 ? n - 1 - a : a, i = ax ? m : b, j = ax ? b : m, u = i + sx, v = j + sz; let p = -99; if (u >= 0 && v >= 0 && u <= n - 1 && v <= n - 1) { const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, x1 = Math.min(n - 1, x + 1), y1 = Math.min(n - 1, y + 1); p = (g(x, y) * (1 - fx) + g(x1, y) * fx) * (1 - fy) + (g(x, y1) * (1 - fx) + g(x1, y1) * fx) * fy - drop; } S[j * n + i] = p; }
  return S;
}
function weich(F, n, r) { // Kastenmittel, getrennt nach Achsen
  const A = new Float32Array(n * n), B = new Float32Array(n * n), w = 1 / (2 * r + 1), c = i => i < 0 ? 0 : i >= n ? n - 1 : i;
  for (let z = 0; z < n; z++) { let s = 0; for (let i = -r; i <= r; i++) s += F[z * n + c(i)]; for (let x = 0; x < n; x++) { A[z * n + x] = s * w; s += F[z * n + c(x + r + 1)] - F[z * n + c(x - r)]; } }
  for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) s += A[c(i) * n + x]; for (let z = 0; z < n; z++) { B[z * n + x] = s * w; s += A[c(z + r + 1) * n + x] - A[c(z - r) * n + x]; } }
  return B;
}
