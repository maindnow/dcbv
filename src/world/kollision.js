// Kollision und Streugut der ganzen Karte, ohne Bild und ohne Netzwerk: gleich im Spiel, im Wegnetz-Bau und in Tests.
import { Quaternion, Vector3 } from 'three/webgpu';
import { build } from './structures.js';
import { Zerstoerung } from '../engine/voxel.js';
import { baueFelsen } from './felsen.js';
import { aus } from '../engine/aus.js';
import { WATER_Y, OASIS, ROADS, WADI, PADS, mulberry, distToPath } from './layout.js';
const SOFT = new Set(['shrub_a', 'shrub_b', 'shrub_c', 'grass_a', 'radio', 'boombox', 'camo_net', 'windsock', 'flagpole', 'lamp', 'power_pole', 'jerrycan', 'ammo_box']);
const MATT = n => /tank|barrel|gener|car|pump|pipe|radar|jet|crate_mil/.test(n) ? 'metal' : /crate|planks|pole/.test(n) ? 'wood' : /hesco|sand/.test(n) ? 'sand' : 'stone';
// Lose Requisiten mit Masse in kg: Jolt bewegt sie, das Wegnetz beachtet sie nicht
export const LOSE = { crate_wood: 24, crate_mil: 32, barrel: 38, jerrycan: 11, tyre: 13, cement_bag: 28, ammo_box: 9 };
// Kollision der ganzen Karte ohne Bild: Bauten, Felsen, Streugut. Dieselbe Funktion nutzen Spiel, Wegnetz-Bau (tools/world/bake_nav.mjs) und Tests
export function kollision(ph, map, index, q = {}, B = build(ph, map)) {
  const zer = new Zerstoerung(ph); if (aus('voxel') || q.voxel === 0) zer.an = false; else baueFelsen(zer);
  const list = [...B.props, ...scatter(ph, map, { veg: 1, ...q })];
  for (const p of list) { const I = index[p.name]; if (!I || SOFT.has(p.name) && !LOSE[p.name] || p.name.startsWith('shrub')) continue; const c = Math.cos(p.yaw), s = Math.sin(p.yaw); if (p.name.startsWith('palm')) { ph.addBox(p.x, p.y + 2.5, p.z, .2 * p.s, 2.8, .2 * p.s, 0, 'wood'); continue; } for (const b of I.collider || []) ph.addBox(p.x + (b.c[0] * c + b.c[2] * s) * p.s, p.y + b.c[1] * p.s, p.z + (-b.c[0] * s + b.c[2] * c) * p.s, b.s[0] / 2 * p.s, b.s[1] / 2 * p.s, b.s[2] / 2 * p.s, p.yaw, MATT(p.name), LOSE[p.name] ? { dyn: true, prop: p } : undefined); }
  return { B, list, zer };
}
function scatter(ph, map, q) {
  const r = mulberry(1234), o = [], n = {}, ok = (x, z, pad = 3) => { if (Math.abs(x) > 500 || Math.abs(z) > 500) return false; for (const R of ROADS) if (distToPath(R.p, x, z)[0] < R.w + pad) return false; if (ph.belegt(x, z, 1.6 + pad * .3)) return false; for (const v of map.vehicles) if (Math.hypot(v.x - x, v.z - z) < 13) return false; return true; }, K = q.veg;
  const put = (name, x, z, s, sink = 0, tilt = 0) => { const p = { name, x, z, y: ph.height(x, z) - sink * s, yaw: r() * 6.283, s }; if (tilt) { ph.normal(x, z, n); p.q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(n.x * tilt, 1, n.z * tilt).normalize()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.yaw)); } o.push(p); };
  for (let i = 0; i < 62; i++) { const a = r() * 6.283, d = 1.02 + r() * .75, x = OASIS.x + Math.cos(a) * OASIS.rx * d, z = OASIS.z + Math.sin(a) * OASIS.rz * d; if (ok(x, z, 1) && ph.height(x, z) > WATER_Y + .15) put(r() < .5 ? 'palm_a' : 'palm_b', x, z, .75 + r() * .45, .1); }
  for (const f of map.flags) if (f.id !== 'A' && f.id !== 'D') for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 24 + r() * 40, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (ok(x, z, 2)) put(r() < .5 ? 'palm_a' : 'palm_b', x, z, .7 + r() * .4, .1); }
  for (let i = 0; i < 900; i++) { const x = r() * 1000 - 500, z = r() * 1000 - 500, s = ph.normal(x, z, n).y; if (s < .55 || PADS.some(p => p.r && Math.hypot(p.x - x, p.z - z) < p.r)) continue; const foot = s < .93; if (!foot && r() > .16) continue; if (ok(x, z, 4)) put('boulder_' + 'abc'[r() * 3 | 0], x, z, (foot ? .9 : .5) + r() ** 3 * 2.6, .18, .7); }
  for (let i = 0; i < 26; i++) { const p = WADI[r() * WADI.length | 0], a = r() * 6.283, x = p[0] + Math.cos(a) * 27, z = p[1] + Math.sin(a) * 27; if (ok(x, z, 9)) put(r() < .5 ? 'cliff_a' : 'cliff_b', x, z, .45 + r() * .4, 1.4); }
  { const r = mulberry(4711); for (let i = 0; i < 14; i++) { const x = r() * 900 - 450, z = r() * 900 - 450; if (ok(x, z, 5) && ph.normal(x, z, n).y > .95) put('deadtree', x, z, .9 + r() * .5, .1); } } // eigene Zufallsfolge: Kollision unabhängig von der Pflanzenmenge
  for (let i = 0; i < 2600 * K; i++) { const x = r() * 1000 - 500, z = r() * 1000 - 500, od = Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz), s = ph.normal(x, z, n).y; if (s < .82 || ph.height(x, z) < WATER_Y + .1) continue; const den = .5 + .5 * Math.sin(x * .021 + 2) * Math.cos(z * .017); if (r() > den * .8 + (od < 2.6 ? .6 : 0)) continue; if (ok(x, z, 1)) put('shrub_' + 'abc'[r() * 3 | 0], x, z, .55 + r() * .8, .05); }
  for (let i = 0; i < 9000 * K; i++) { const near = r() < .3, a = r() * 6.283, d = Math.sqrt(r()) * 2.4, x = near ? OASIS.x + Math.cos(a) * OASIS.rx * d : r() * 1000 - 500, z = near ? OASIS.z + Math.sin(a) * OASIS.rz * d : r() * 1000 - 500, s = ph.normal(x, z, n).y; if (s < .86 || ph.height(x, z) < WATER_Y + .05) continue; if (!near && Math.sin(x * .05) * Math.cos(z * .043) < .1) continue; if (ok(x, z, .4)) put('grass_a', x, z, .5 + r() * .7, .03, .6); }
  return o;
}
