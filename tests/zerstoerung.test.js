// Voxelkörper und Sprengungen: Löcher wirken auf Strahl, Kollision und Boden, sind auf jedem Rechner gleich und heilen.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Physics } from '../src/engine/physics.js'; import { Zerstoerung, brechbar } from '../src/engine/voxel.js'; import { baueFelsen, FELSEN } from '../src/world/felsen.js'; import { L } from '../src/world/layers.js'; import { N } from '../src/world/layout.js';
const H = new Float32Array(N * N).fill(10), welt = () => { const ph = new Physics(H.slice()), z = new Zerstoerung(ph); ph.addBox(0, 11.5, 0, 4, 1.5, .2, 0, 'stone', { lay: L.stucco, tint: [1, 1, 1] }); return { ph, z }; };
test('Granate reisst ein Loch: Schuss und Mensch kommen durch, daneben steht die Wand', () => {
  const { ph, z } = welt(); assert.ok(brechbar(ph.boxes[0])); assert.ok(Math.abs(ph.ray(0, 11.2, 5, 0, 0, -1, 20).t - 4.8) < .01); const n = ph.boxes.length, r = z.spreng(z.rund({ x: 0, y: 11, z: .2, r: 1.25, art: 'panzer' })); assert.equal(ph.boxes.length, n - 1); assert.ok(r.vol > .5 && r.teile.length > 8);
  assert.equal(ph.ray(0, 11.2, 5, 0, 0, -1, 20), null, 'Loch'); const h = ph.ray(3.3, 11.5, 5, 0, 0, -1, 20); assert.ok(Math.abs(h.t - 4.8) < .03, 'Wand steht ' + h?.t); assert.ok(h.nz > .95);
  const p = { x: 0, y: 10, z: .1 }; ph.push(p, .34, 1.7, .55); assert.ok(Math.hypot(p.x, p.z - .1) < .05, 'Mensch passt durch'); const q = { x: 3.3, y: 10, z: .35 }; for (let i = 0; i < 6; i++) ph.push(q, .34, 1.7, .55); assert.ok(q.z > .45, 'Wand hält auf ' + q.z); assert.ok(Math.abs(ph.ground(3.3, 0) - 13) < .02);
});
test('Reihenfolge der Sprengungen ist egal, Ereignisse sind reines JSON', () => {
  const E = [[0, 11, .2, 1.1], [.9, 11.6, -.1, .7], [-1.3, 12, .2, .6]].map(([x, y, z, r]) => ({ x, y, z, r, art: 'rakete' })), lauf = L => { const { z } = welt(); for (const e of L) z.spreng(JSON.parse(JSON.stringify(z.rund(e)))); return z.koerper[0].d; }; const a = lauf(E), b = lauf([...E].reverse()); let u = 0; for (let i = 0; i < a.length; i++) if (a[i] < 0 !== b[i] < 0) u++; assert.equal(u, 0);
});
test('Stücke ohne Halt lösen sich, Wand heilt vollständig', () => {
  const { ph, z } = welt(), rest = []; for (const x of [-1.6, -.8, 0, .8, 1.6]) for (const y of [10.2, 10.9]) rest.push(...z.spreng(z.rund({ x, y, z: 0, r: .75, art: 'rakete' })).brocken); for (const x of [-2.2, 2.2]) for (const y of [11, 11.8, 12.6]) rest.push(...z.spreng(z.rund({ x, y, z: 0, r: .75, art: 'rakete' })).brocken); assert.ok(rest.length > 0, 'loses Stück'); for (const k of rest) { const m = k.netz(); assert.ok(m.idx.length > 5); assert.equal(m.a.length % 4, 0, 'Flächen getrennt'); } assert.equal(ph.ray(0, 12.4, 5, 0, 0, -1, 20), null); z.heil(); assert.ok(Math.abs(ph.ray(0, 12.4, 5, 0, 0, -1, 20).t - 4.8) < .02); assert.equal(z.log.length, 0);
});
test('Netz ist geschlossen und zeigt nach aussen, nur berührte Blöcke werden neu vernetzt', () => {
  const ph = new Physics(H.slice()), z = new Zerstoerung(ph), [k] = baueFelsen(z, FELSEN.slice(0, 1)), m = k.netz(), K = new Map(); assert.equal(m.neu.length, k.bloecke.length); let ok = 0; const key = i => [0, 1, 2].map(c => Math.round(m.pos[i * 3 + c] * 500)).join();
  for (let i = 0; i < m.idx.length; i += 3) { const T = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], P = T.map(a => [m.pos[a * 3], m.pos[a * 3 + 1], m.pos[a * 3 + 2]]), u = P[1].map((v, c) => v - P[0][c]), w = P[2].map((v, c) => v - P[0][c]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (n[0] * m.nor[T[0] * 3] + n[1] * m.nor[T[0] * 3 + 1] + n[2] * m.nor[T[0] * 3 + 2] > 0) ok++; for (let e = 0; e < 3; e++) { const a = key(T[e]), b = key(T[(e + 1) % 3]), q = a < b ? a + '|' + b : b + '|' + a; K.set(q, (K.get(q) || 0) + (a < b ? 1 : -1)); } }
  assert.ok(ok / (m.idx.length / 3) > .97); let offen = 0; for (const v of K.values()) if (v) offen++; assert.ok(offen / K.size < .06, 'offene Kanten nur am Boden: ' + offen + '/' + K.size);
  z.spreng(z.rund({ x: k.x + 11, y: k.ref + 5, z: k.z - 3, r: 1.3, art: 'panzer' })); const neu = k.netz().neu.length; assert.ok(neu > 0 && neu < k.bloecke.length / 3, neu + ' Blöcke');
});
test('Felsbogen: Durchgang offen, Pfeiler hält, Dach trägt', () => {
  const ph = new Physics(H.slice()), z = new Zerstoerung(ph), [k] = baueFelsen(z, FELSEN.slice(0, 1)), dx = Math.sin(k.yaw), dz = Math.cos(k.yaw); assert.equal(ph.ray(k.x - dx * 14, 13, k.z - dz * 14, dx, 0, dz, 28), null); assert.ok(ph.ground(k.x, k.z) > 18, 'Dach'); assert.ok(Math.abs(ph.ground(k.x, k.z, 14) - 10) < .01, 'Boden darunter'); const s = k.aussen(10, 0, 0); assert.ok(ph.ray(s.x - dx * 14, 13, s.z - dz * 14, dx, 0, dz, 28), 'Pfeiler');
});
test('Neue Runde: Wände werden wieder einfache Quader und behalten keine Voxelkörper', () => {
  const { ph, z } = welt(), n = ph.boxes.length, f = z.koerper.length; for (let r = 0; r < 3; r++) { z.spreng(z.rund({ x: 0, y: 11, z: 0, r: .8, art: 'rakete' })); assert.ok(z.koerper.length > f); const { wand } = z.heil(); assert.ok(wand.length > 0); assert.equal(z.koerper.length, f); assert.equal(ph.boxes.length, n); assert.ok(Math.abs(ph.ray(0, 11, 5, 0, 0, -1, 20).t - 4.8) < .02); }
});
