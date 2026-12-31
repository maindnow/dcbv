// Ortsplaene aus Wave Function Collapse: Gassen, Hoefe, Haeuser mit 1 bis 3 Stockwerken, Tore, Boegen, Hoftreppen.
// Danach Pruefung auf Erreichbarkeit: Was keinen Ausgang hat, bekommt Tuer, Tor oder Durchbruch.
import { mulberry } from './layout.js'; import { wfc, regeln, drehungen, DX, DZ } from './wfc.js';
// Randarten: q frei, a Gasse geht weiter, A Gassenrand, h Hof, m Hofmauer, T Hoftor, B Bogenwange, s Hoftreppe; je Stockwerk w Wand, f Fenster, t Tuer, i Innen
const st = k => [1, 2, 3].map(n => k + n).join(' ');
export const REGEL = regeln([['q', `q a m T ${st('w')} ${st('f')} ${st('t')}`], ['a', 'a'], ['A', `m T ${st('w')} ${st('f')} ${st('t')}`], ['h', `h s ${st('w')} ${st('f')} ${st('t')}`], ['m', 'm'], ['B', st('w')], [st('w'), st('w')], ['i1', 'i1'], ['i2', 'i2'], ['i3', 'i3']]);
export const MODULE = (() => {
  const o = [{ typ: 'frei', k: ['q', 'q', 'q', 'q'], g: 1 }], add = (typ, k, g, x) => o.push(...drehungen({ typ, k, g, ...x }));
  add('gasse', ['a', 'A', 'a', 'A'], 2.6); add('gasse', ['a', 'a', 'A', 'A'], 1.1); add('gasse', ['a', 'a', 'a', 'A'], .5); add('gasse', ['a', 'a', 'a', 'a'], .04); add('gasse', ['a', 'A', 'A', 'A'], .25); add('bogen', ['a', 'B', 'a', 'B'], 1.1);
  for (let m = 0; m < 16; m++) o.push({ typ: 'platz', k: [0, 1, 2, 3].map(i => m >> i & 1 ? 'A' : 'a'), g: 1 });
  for (let m = 0; m < 81; m++) { const k = [0, 1, 2, 3].map(i => 'hmT'[Math.floor(m / 3 ** i) % 3]), nT = k.filter(v => v === 'T').length, nh = k.filter(v => v === 'h').length; if (nT > 1 || !nh) continue; o.push({ typ: 'hof', k, g: .1 * (nT ? .7 : 1) * [0, .5, 1, 1, .6][nh] }); }
  for (const n of [1, 2, 3]) for (let m = 0; m < 625; m++) { // Haus: jede Seite Innen, Wand, Fenster, Tuer oder Hoftreppe
    const k = [0, 1, 2, 3].map(i => 'iwfts'[Math.floor(m / 5 ** i) % 5]), z = c => k.filter(v => v === c).length, I = z('i'); if (!I || z('t') > 1 || z('s') > 1 || (z('s') && n > 1)) continue; const gerade = I === 2 && k[0] === k[2];
    o.push({ typ: 'haus', st: n, k: k.map(v => v === 's' ? v : v + n), g: [0, .22, gerade ? .12 : 2.6, 1.5, .12][I] * .8 ** z('w') * (z('t') ? .5 : 1) * (z('s') ? .5 : 1) * .8 }); }
  return o;
})();
const offen = 'at', kurz = k => k === 'a' || k === 'q' || k === 'A' || k === 'h' || k === 'm' || k === 'T' || k === 'B' || k === 's' ? k : k[0];
// zone(x,z) -> 'platz' | 'frei' | 'rand' | 'ort'; mitte(x,z) 0..1 = Dichte; Ergebnis: Zellen mit typ, st, k (4 Raender), haus
export function ortsplan({ w, h, x0, z0, c = 4, start, zone, mitte, hoch = [1, 1.25, .8], hof = 1 }) {
  const Z = Array.from({ length: w * h }, (_, i) => zone(i % w, i / w | 0)), Q = Array.from({ length: w * h }, (_, i) => mitte(i % w, i / w | 0));
  const r = wfc({ w, h, module: MODULE, regel: REGEL, start, rand: 'q', erlaubt: (m, x, z) => { const v = Z[z * w + x]; return v === 'platz' ? m.typ === 'platz' : v === 'frei' ? m.typ === 'frei' : v === 'rand' ? m.typ !== 'platz' : m.typ !== 'platz' && m.typ !== 'frei'; },
    gewicht: (m, x, z) => { const q = Q[z * w + x]; return m.typ === 'haus' ? hoch[m.st - 1] * (m.st === 1 ? 1.5 - q : m.st === 2 ? .25 + q : q * q) : m.typ === 'hof' ? hof * (1.5 - q) : m.typ === 'frei' ? 1.2 * (1 - q) : 1; } });
  if (!r) return null; const rnd = mulberry(start * 31 + 7), n = w * h, zelle = Array.from(r.feld, (t, i) => ({ i, x: i % w, z: i / w | 0, mx: x0 + (i % w + .5) * c, mz: z0 + ((i / w | 0) + .5) * c, typ: MODULE[t].typ, st: MODULE[t].st || 0, k: MODULE[t].k.map(kurz), haus: -1 }));
  const nb = (q, d) => { const X = q.x + DX[d], Y = q.z + DZ[d]; return X < 0 || Y < 0 || X >= w || Y >= h ? null : zelle[Y * w + X]; };
  // Haeuser = ueber Innenraender verbundene Zellen
  const haeuser = []; for (const q of zelle) { if (q.typ !== 'haus' || q.haus >= 0) continue; const H = { id: haeuser.length, z: [q], st: q.st }; q.haus = H.id; for (let i = 0; i < H.z.length; i++) for (let d = 0; d < 4; d++) if (H.z[i].k[d] === 'i') { const p = nb(H.z[i], d); if (p.haus < 0) { p.haus = H.id; H.z.push(p); } } haeuser.push(H); }
  // Erreichbarkeit: Gruppen verbinden, bis alles an der Strasse haengt
  const frei = (q, d, p) => { const a = q.k[d], b = p?.k[(d + 2) % 4]; if (!p) return a !== 'A' && a !== 'B' && a !== 'm' && a !== 'w' && a !== 'f'; return a === 'a' || (a === 'q' && 'qaTt'.includes(b)) || a === 'i' || a === 'd' || (a === 'h' && 'ht'.includes(b)) || (a === 't' && 'Ahq'.includes(b)) || a === 'T' || b === 'T' || (a === 'A' && b === 't'); };
  let repariert = 0; for (let rund = 0; rund < 400; rund++) {
    const g = new Int32Array(n).fill(-1), Q0 = zelle.filter(q => q.typ === 'platz' || q.typ === 'frei'), S = [...(Q0.length ? Q0 : [zelle.find(q => q.typ === 'gasse') || zelle[0]])]; for (const q of S) g[q.i] = 0; for (let i = 0; i < S.length; i++) for (let d = 0; d < 4; d++) { const p = nb(S[i], d); if (p && g[p.i] < 0 && frei(S[i], d, p)) { g[p.i] = 0; S.push(p); } }
    const K = []; for (const q of zelle) if (g[q.i] < 0) for (let d = 0; d < 4; d++) { const p = nb(q, d); if (!p || g[p.i] !== 0) continue; const e = (d + 2) % 4, a = q.k[d], b = p.k[e]; let v = 0; if ('wf'.includes(a) && 'Aqh'.includes(b)) v = b === 'h' ? 2 : 5; else if (a === 'm' && 'Aq'.includes(b)) v = 4; else if (b === 'm' && 'Aq'.includes(a)) v = 4; else if ('Ahq'.includes(a) && 'wf'.includes(b)) v = 3; else if (a === 'w' && b === 'w') v = 1; else if (a === 'm' && b === 'm') v = 1.5; if (v) K.push([v + rnd() * 2, q, d, p, e]); }
    if (!K.length) break; repariert++; const [, q, d, p, e] = K.sort((a, b) => b[0] - a[0])[0], a = q.k[d], b = p.k[e]; if (a === 'w' && b === 'w') q.k[d] = p.k[e] = 'd'; else if ('wf'.includes(a)) q.k[d] = 't'; else if ('wf'.includes(b)) p.k[e] = 't'; else if (a === 'm') { q.k[d] = 'T'; if (b === 'm') p.k[e] = 'x'; } else p.k[e] = 'T';
  }
  // Laeden an Platz und Strasse, Dachterrassen, Treppen (je Hof hoechstens eine Aussentreppe)
  const belegt = new Set();
  for (const H of haeuser) {
    for (const q of H.z) for (let d = 0; d < 4; d++) { const p = nb(q, d); if (q.k[d] === 'f' && p?.typ === 'platz' && rnd() < .5) q.k[d] = 'l'; }
    const innen = (q, d) => 'i'.includes(q.k[d]), aussen = q => [0, 1, 2, 3].filter(d => 'wf'.includes(q.k[d])), s1 = H.z.flatMap(q => q.k.map((k, d) => k === 's' && !belegt.has(nb(q, d)) ? [q, d] : null).filter(Boolean))[0];
    if (H.st === 1 && s1) { H.hoftreppe = { q: s1[0], d: s1[1] }; belegt.add(nb(...s1)); } else { const W = H.z.flatMap(q => aussen(q).map(d => [(q.k[d] === 'w' ? 2 : 0) + rnd() * 1.5, q, d])).sort((a, b) => b[0] - a[0]); if (W.length) { const [, q, d] = W[0]; H.treppe = { q, d, seite: rnd() < .5 ? 1 : -1 }; q.k[d] = 'w'; } else H.st = 1; }
    for (const q of H.z) q.st = H.st; if (H.st > 1 && H.z.length > 2 && rnd() < .75) { const ziel = Math.max(1, Math.ceil(H.z.length * (.4 + rnd() * .25))), T = [H.treppe.q], drin = new Set(T); for (let i = 0; i < T.length && T.length < ziel; i++) for (let d = 0; d < 4 && T.length < ziel; d++) if (innen(T[i], d)) { const p = nb(T[i], d); if (!drin.has(p)) { drin.add(p); T.push(p); } } for (const q of H.z) if (!drin.has(q)) q.st = H.st - 1; }
  }
  return { w, h, c, x0, z0, zelle, haeuser, nb, frei, versuch: r.versuch, zurueck: r.zurueck, repariert };
}
void offen;
