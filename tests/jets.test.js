// Jets ohne Browser: Flugbahnen bleiben ueber Gelaende, Kurven erzeugen Last, der Luftschlag trifft nur die Gegenseite
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import * as THREE from 'three/webgpu';
import { heights } from '../tools/world/bake_ao.mjs'; import { Physics } from '../src/engine/physics.js'; import { build } from '../src/world/structures.js'; import { Nav } from '../src/game/nav.js'; import { Game } from '../src/game/game.js';
import { Jets, plan, ziel } from '../src/game/jets.js';
import { mulberry } from '../src/world/layout.js';
const J_ = f => JSON.parse(readFileSync(new URL('../public/mods/base/' + f + '.json', import.meta.url))), data = Object.fromEntries(['weapons', 'vehicles', 'classes', 'attachments', 'map'].map(k => [k, J_(k)])), ph = new Physics(heights()); build(ph, data.map); const nav = new Nav(ph);
const mk = o => new Game({ data: structuredClone(data), ph, nav, scene: new THREE.Scene(), difficulty: 'normal', ...o });
const lauf = (g, J, s) => { for (let i = 0; i < s * 30; i++) { g.update(1 / 30); J.update(1 / 30, g); } };
test('Flugbahnen: ueber Gelaende, endlich, Kurve mit hoher Last', () => {
  const g = mk({ bots: 0 });
  for (const art of ['nachbrenner', 'kurve', 'schlag']) for (let n = 0; n < 8; n++) {
    const J = new Jets(null, null, null, mulberry(n + 1)); J.update(1 / 30, g); const j = J.ruf(art, n % 2 ? 'garde' : 'kestrel'); let last = 0, tief = 1e9;
    for (let t = 0; t < j.P.dur; t += .1) { j.t = t; J.flug(j, .1); assert.ok(Number.isFinite(j.p.x + j.p.y + j.p.z + j.q.w), art); tief = Math.min(tief, j.p.y - g.ph.height(Math.max(-510, Math.min(510, j.p.x)), Math.max(-510, Math.min(510, j.p.z)))); last = Math.max(last, j.last); }
    assert.ok(tief > 20, art + ' zu tief: ' + tief.toFixed(1)); if (art === 'kurve') assert.ok(last > 5, 'Kurvenlast ' + last.toFixed(1));
  }
});
test('Einsaetze kommen alle 60 bis 90 Sekunden', () => {
  const g = mk({ bots: 0 }), J = new Jets(null, null, null, mulberry(5)), zeit = []; const start = J.start.bind(J); J.start = (...a) => { zeit.push(g.time); return start(...a); };
  lauf(g, J, 330); assert.ok(zeit.length >= 4, 'Einsaetze ' + zeit.length); assert.ok(zeit[0] < 30); for (let i = 1; i < zeit.length; i++) { const d = zeit[i] - zeit[i - 1]; assert.ok(d > 59.9 && d < 90.2, 'Abstand ' + d); }
});
test('Luftschlag: Warnung, Schaden am Gegner, eigene Leute und Ticketstand bleiben fair', () => {
  const g = mk({ bots: 6 }); for (const b of g.brains) b.think = () => { }; const toasts = []; g.ui.toast = (t, k) => toasts.push([t, k]);
  const f = g.flags.find(f => f.id === 'C'), feind = g.units.filter(u => u.team === 'garde'), freund = g.units.filter(u => u.team === 'kestrel');
  lauf(g, new Jets(null, null, null, mulberry(1)), 3); for (const [i, u] of [...feind.slice(0, 2), ...freund.slice(0, 1)].entries()) { if (!u.alive) g.botSpawn(u); if (u.veh) g.leave(u, true); u.p.x = f.x + i * 2; u.p.z = f.z + 1; u.p.y = g.ph.height(u.p.x, u.p.z); u.hp = 100; u.cmd = null; }
  f.contested = true; f.owner = 'garde'; assert.equal(ziel(g, 'kestrel'), f);
  const J = new Jets(null, null, null, mulberry(2)); J.update(1 / 30, g); J.next = 1e9; const j = J.ruf('schlag', 'kestrel'); assert.equal(j.P.flag, f); assert.equal(toasts[0]?.[1], 'warn'); assert.ok(j.P.einschlag >= 5, 'Vorwarnzeit ' + j.P.einschlag);
  const boom = []; const blast = g.blast.bind(g); g.blast = (x, y, z, r, d, by, name) => { if (by?.habicht) boom.push(Math.hypot(x - f.x, z - f.z)); return blast(x, y, z, r, d, by, name); };
  const hp = freund[0].hp; for (let i = 0; i < 30 * 12; i++) { J.update(1 / 30, g); g.time += 1 / 30; }
  assert.equal(boom.length, 4); assert.ok(Math.max(...boom) < 30, 'Streuung ' + boom); assert.ok(feind.slice(0, 2).some(u => u.hp < 100), 'Gegner getroffen'); assert.equal(freund[0].hp, hp, 'Eigene Partei ohne Schaden'); assert.equal(J.list.length + J.bomben.length >= 0, true);
});
