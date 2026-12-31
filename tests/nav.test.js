// Navigationsnetze (gebacken) gegen die echte Weltkollision
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { welt } from '../tools/world/bake_nav.mjs'; import { Nav } from '../src/game/nav.js';
const lies = async n => readFileSync(new URL(`../public/assets/${n.endsWith('.wasm') ? 'wasm' : 'world'}/${n}`, import.meta.url)), W = welt(), { ph } = W, nav = await Nav.create(ph, lies), BASEN = [[-400, 210], [400, -200]], laenge = P => P.reduce((a, p, i) => i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
test('Netze geladen', () => { assert.ok(nav.netz, 'Detour bereit'); });
test('Alle Flaggen sind von beiden Basen zu Fuss und im Fahrzeug erreichbar', () => { for (const car of [false, true]) for (const [x, z] of BASEN) for (const f of W.B.flags || FLAGGEN) { const p = nav.netz.path(x, z, f.x, f.z, car); assert.ok(p?.length > 5, `${car} ${x} ${f.id}`); const e = p.at(-1); assert.ok(Math.hypot(e[0] - f.x, e[1] - f.z) < Math.max(f.r, 24), f.id); } });
test('Weg über die Brücke bleibt auf der Fahrbahn', () => { for (const car of [false, true]) { const p = nav.netz.path(-150, 262, -30, 254, car); assert.ok(laenge(p) < 145, 'kein Umweg ' + laenge(p)); for (const q of p) if (q[0] > -118 && q[0] < -60) assert.ok(Math.abs(q[1] - 262) < 4.4 && q[2] > 15, q.join()); } });
test('Pfade gehen nicht durch Mauern und nicht über Steilhänge', () => {
  const n = {}; let s = 9, zahl = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 60; i++) { const a = [-150 + r() * 90 - 45, -140 + r() * 90 - 45], b = [-150 + r() * 90 - 45, -140 + r() * 90 - 45], p = nav.netz.path(...a, ...b, false); if (!p) continue; zahl++; for (let k = 1; k < p.length; k++) { const A = p[k - 1], B = p[k], d = Math.hypot(B[0] - A[0], B[1] - A[1]); if (d < .3) continue; const h = ph.ray(A[0], A[2] + 1.25, A[1], (B[0] - A[0]) / d, (B[2] - A[2]) / d, (B[1] - A[1]) / d, d - .1); assert.ok(!h || h.box?.dyn || !h.box, `Mauer bei ${A} -> ${B}`); } } assert.ok(zahl > 50);
  for (const [x, z] of BASEN) for (const q of nav.netz.path(x, z, 60, -290, true)) assert.ok(ph.normal(q[0], q[1], n).y > .8, 'Hang ' + q);
});
test('Weg durch den Felsbogen und um den Pfeiler', () => { const p = nav.netz.path(-128, -80, -98, -30, true); assert.ok(p && laenge(p) < 75, 'durch das Tor ' + (p && laenge(p))); });
test('Ohne Netz bleibt die Rastersuche', async () => { const r = await Nav.create(ph, async () => { throw new Error('weg'); }); assert.equal(r.netz, undefined); assert.ok(r.path(-400, 210, -150, -140, false).length > 5); });
const FLAGGEN = JSON.parse(readFileSync(new URL('../public/mods/base/map.json', import.meta.url))).flags;
