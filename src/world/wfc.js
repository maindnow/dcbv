// Wave Function Collapse auf einem Raster: jede Zelle startet mit allen Modulen, die Zelle mit der kleinsten Entropie legt sich fest,
// Randregeln streichen bei den Nachbarn, bei Widerspruch geht es ueber ein Streichprotokoll zurueck. Gleicher Startwert, gleiches Ergebnis.
import { mulberry } from './layout.js';
// Richtungen: 0 = +x, 1 = +z, 2 = -x, 3 = -z. Modul: {k: [Rand je Richtung], g: Gewicht, ...}
export const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
// Regeln als Paare 'a b c' -> 'x y': jeder links vertraegt sich mit jedem rechts, beidseitig
export function regeln(paare) {
  const id = new Map(), nr = n => { let i = id.get(n); if (i === undefined) { i = id.size; if (i > 30) throw new Error('hoechstens 31 Randarten'); id.set(n, i); } return i; }, M = [];
  for (const [a, b] of paare) for (const p of a.split(' ')) for (const q of b.split(' ')) { const i = nr(p), j = nr(q); M[i] |= 1 << j; M[j] |= 1 << i; }
  return { id, nr: n => { if (!id.has(n)) throw new Error('Randart ohne Regel: ' + n); return id.get(n); }, passt: Int32Array.from(M, v => v | 0) };
}
export const drehen = (k, n) => k.map((_, i) => k[(i - n + 4) % 4]);
// Alle vier Drehungen eines Moduls ohne Doppel
export function drehungen(m) { const s = new Set(), o = []; for (let n = 0; n < 4; n++) { const k = drehen(m.k, n), q = k.join(); if (!s.has(q)) { s.add(q); o.push({ ...m, k, dreh: n }); } } return o; }
export function wfc({ w, h, module, regel, start = 1, gewicht, erlaubt, rand = null, versuche = 12, maxZurueck = 6000 }) {
  const n = w * h, T = module.length, K = module.map(m => m.k.map(regel.nr)), P = regel.passt, G = new Float64Array(n * T), R = rand === null ? -1 : regel.nr(rand);
  for (let c = 0; c < n; c++) for (let t = 0; t < T; t++) G[c * T + t] = Math.max(0, erlaubt && !erlaubt(module[t], c % w, c / w | 0) ? 0 : module[t].g * (gewicht ? gewicht(module[t], c % w, c / w | 0) : 1));
  let zurueck = 0;
  for (let v = 0; v < versuche; v++) {
    const rnd = mulberry(start + v * 7919), da = new Uint8Array(n * T), zahl = new Int32Array(n), S = new Float64Array(n), L = new Float64Array(n), prot = [], stapel = [], schl = [], inS = new Uint8Array(n), laerm = Float64Array.from({ length: n }, () => rnd() * 1e-3); let tot = false;
    for (let c = 0; c < n; c++) for (let t = 0; t < T; t++) { const g = G[c * T + t]; if (g > 0) { da[c * T + t] = 1; zahl[c]++; S[c] += g; L[c] += g * Math.log(g); } }
    const weg = (c, t) => { const g = G[c * T + t]; da[c * T + t] = 0; zahl[c]--; S[c] -= g; L[c] -= g * Math.log(g); prot.push(c * T + t); if (!zahl[c]) tot = true; if (!inS[c]) { inS[c] = 1; schl.push(c); } };
    const breiten = () => { while (schl.length && !tot) { const c = schl.pop(); inS[c] = 0; const x = c % w, z = c / w | 0; for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d]; if (X < 0 || Z < 0 || X >= w || Z >= h) continue; let ok = 0; for (let t = 0, q = c * T; t < T; t++) if (da[q + t]) ok |= P[K[t][d]]; const m = Z * w + X, e = d + 2 & 3; for (let t = 0, q = m * T; t < T; t++) if (da[q + t] && !(ok >>> K[t][e] & 1)) weg(m, t); } } for (const c of schl) inS[c] = 0; schl.length = 0; return !tot; };
    const rueck = m => { while (prot.length > m) { const q = prot.pop(), c = q / T | 0, g = G[q]; da[q] = 1; zahl[c]++; S[c] += g; L[c] += g * Math.log(g); } tot = false; };
    if (R >= 0) for (let c = 0; c < n; c++) { const x = c % w, z = c / w | 0; for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d]; if (X >= 0 && Z >= 0 && X < w && Z < h) continue; for (let t = 0; t < T; t++) if (da[c * T + t] && !(P[R] >>> K[t][d] & 1)) weg(c, t); } }
    for (let c = 0; c < n; c++) { if (!zahl[c]) tot = true; if (!inS[c]) { inS[c] = 1; schl.push(c); } }
    if (!breiten()) continue; let hier = 0, ok = true;
    for (; ;) {
      let best = -1, be = 1e18; for (let c = 0; c < n; c++) if (zahl[c] > 1) { const e = Math.log(S[c]) - L[c] / S[c] + laerm[c]; if (e < be) { be = e; best = c; } }
      if (best < 0) break; let r = rnd() * S[best], t = 0, letzte = -1; for (let i = 0; i < T; i++) if (da[best * T + i]) { letzte = i; r -= G[best * T + i]; if (r <= 0) break; } t = letzte;
      stapel.push([best, t, prot.length]); for (let i = 0; i < T; i++) if (i !== t && da[best * T + i]) weg(best, i);
      while (!breiten()) { zurueck++; if (++hier > maxZurueck || !stapel.length) { ok = false; break; } const [c, q, m] = stapel.pop(); rueck(m); weg(c, q); } // Widerspruch: letzte Wahl verbieten
      if (!ok) break;
    }
    if (!ok) continue; const feld = new Int32Array(n); for (let c = 0; c < n; c++) for (let t = 0; t < T; t++) if (da[c * T + t]) feld[c] = t; return { feld, versuch: v, zurueck };
  }
  return null;
}
// Prueft alle Nachbarschaften; liefert die Zahl der Verstoesse
export function pruefe(feld, w, h, module, regel) { let f = 0; for (let c = 0; c < w * h; c++) for (const d of [0, 1]) { const X = c % w + DX[d], Z = (c / w | 0) + DZ[d]; if (X >= w || Z >= h) continue; if (!(regel.passt[regel.nr(module[feld[c]].k[d])] >>> regel.nr(module[feld[Z * w + X]].k[d + 2]) & 1)) f++; } return f; }
