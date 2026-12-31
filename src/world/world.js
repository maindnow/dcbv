import * as THREE from 'three/webgpu';
import { glb, json, url, texArray } from '../engine/assets.js';
import { Physics } from '../engine/physics.js';
import { modelMat, applyMats, foliage } from '../engine/materials.js';
import { hausMat, bauNetze } from './fassade.js';
import { loadHeights, buildTerrain, LAYERS } from './terrain.js';
import { buildSky, buildWater } from './sky.js';
import { build } from './structures.js';
import { HALF, N, WATER_Y, OASIS, ROADS, WADI, PADS, mulberry, distToPath } from './layout.js';

const SOFT = new Set(['shrub_a', 'shrub_b', 'shrub_c', 'grass_a', 'radio', 'boombox', 'camo_net', 'windsock', 'flagpole', 'lamp', 'power_pole', 'jerrycan', 'ammo_box']);
const MATT = n => /tank|barrel|gener|car|pump|pipe|radar|jet|crate_mil/.test(n) ? 'metal' : /crate|planks|pole/.test(n) ? 'wood' : /hesco|sand/.test(n) ? 'sand' : 'stone';
export async function createWorld(scene, renderer, map, look, q, step) {
  step(.04, 'Gelände laden'); const hs = await loadHeights(), ph = new Physics(hs.H); let done = 0; const tick = () => step(.08 + .3 * ++done / (LAYERS.length * 3), 'Materialien laden');
  const [D, NM, A] = await Promise.all([texArray(LAYERS, 'd', q.tex, true, q.aniso, tick), texArray(LAYERS, 'n', q.tex, false, q.aniso, tick), texArray(LAYERS, 'm', 512, false, 2, tick)]), tex = { D, N: NM, M: A };
  step(.4, 'Bauwerke setzen'); const B = build(ph, map), index = await json('assets/models/props/index.json', {}), aoB = await fetch(url('assets/world/struct_ao.bin')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null), W = { scene, ph, hs, tex, B, movers: [], q, dyn: [] };
  const netze = W.netze = bauNetze(scene, B, aoB, hausMat(tex, q), q);
  step(.46, 'Vegetation säen'); const list = [...B.props, ...scatter(ph, map, q)];
  for (const p of list) { const I = index[p.name]; if (!I || SOFT.has(p.name) || p.name.startsWith('shrub')) continue; const c = Math.cos(p.yaw), s = Math.sin(p.yaw); if (p.name.startsWith('palm')) { ph.addBox(p.x, p.y + 2.5, p.z, .2 * p.s, 2.8, .2 * p.s, 0, 'wood'); continue; } for (const b of I.collider || []) ph.addBox(p.x + (b.c[0] * c + b.c[2] * s) * p.s, p.y + b.c[1] * p.s, p.z + (-b.c[0] * s + b.c[2] * c) * p.s, b.s[0] / 2 * p.s, b.s[1] / 2 * p.s, b.s[2] / 2 * p.s, p.yaw, MATT(p.name)); }
  step(.5, 'Himmel und Licht'); const sky = W.sky = await buildSky(scene, renderer, look, hs.H, ph.boxes, q); W.terrain = await buildTerrain(hs, tex, q); scene.add(W.terrain); W.water = buildWater(hs.splat, sky, q); scene.add(W.water);
  step(.58, 'Requisiten aufstellen'); const by = {}; for (const p of list) (by[p.name + (p.team === 'garde' ? '|garde' : '')] ||= []).push(p); W.sets = [];
  await Promise.all(Object.entries(by).map(async ([k, ps]) => { const [n, team = 'kestrel'] = k.split('|'), I = index[n]; if (!I) return; const [a, b] = await Promise.all([glb('assets/models/props/' + I.file), I.lod1 ? glb('assets/models/props/' + I.lod1) : null]); if (!a) return;
    const anim = { radar_dish: 'dish_yaw', pumpjack: 'beam', windsock: 'sock', flagpole: 'cloth' }[n]; const M = (s, m) => { const nm = m.name || ''; if (/^(shrub|grass)/.test(n) && m.map) return foliage(m, sky.sun, { wind: n[0] === 'g' ? .1 : .05, tint: n[0] === 'g' ? [1.35, 1.15, .75] : [1.05, 1.0, .85] }); if (nm.startsWith('leaf')) return foliage(m, sky.sun, { palm: true, wind: .55 }); if (m.map) { m.envMapIntensity = 1; if (/boulder|cliff/.test(n)) m.color.setRGB(1.18, .98, .8); return m; } return modelMat(nm, team, { dust: 1.1 }); };
    if (anim) { for (const p of ps) { const o = a.scene.clone(true); o.traverse(x => { if (x.isMesh) { x.material = M(x, x.material); x.castShadow = x.receiveShadow = true; } }); o.position.set(p.x, p.y, p.z); o.rotation.y = p.yaw; o.scale.setScalar(p.s); scene.add(o); const nd = o.getObjectByName(anim); W.movers.push({ kind: n, node: nd, crank: o.getObjectByName('crank'), ph: Math.random() * 6, team: p.team }); } return; }
    const far = /aircon/.test(n) ? q.props * .22 : /crate_wood|barrel$|tyre/.test(n) ? q.props * .32 : /grass/.test(n) ? q.props * .28 : /shrub/.test(n) ? q.props * .75 : /crate|barrel|jerry|ammo|tyre|cement|radio|boom|aircon|sandb/.test(n) ? q.props * .55 : /boulder/.test(n) ? q.props * 1.6 : 900; W.sets.push(new Set3(scene, a, b, ps, M, far, /grass/.test(n) ? 0 : 1, n)); }));
  W.update = (dt, t, cam) => { sky.follow(cam); netze.update(cam); for (const s of W.sets) s.update(cam); for (const o of W.terrain.children) if (o.isLOD) o.update(cam); for (const m of W.movers) { if (!m.node) continue; if (m.kind === 'radar_dish') m.node.rotation.y = t * .9 + m.ph; else if (m.kind === 'pumpjack') { m.node.rotation.x = Math.sin(t * 1.1 + m.ph) * .22; if (m.crank) m.crank.rotation.x = t * 1.1 + m.ph; } else if (m.kind === 'windsock') { m.node.rotation.y = Math.sin(t * .5 + m.ph) * .3; m.node.rotation.z = Math.sin(t * 2.3) * .06; } else m.node.rotation.y = Math.sin(t * 1.7 + m.ph) * .16; } };
  return W;
}
// Instanzen mit Distanzstufen; Listen werden rollierend neu gefuellt
class Set3 {
  constructor(scene, a, b, ps, M, far, cast, name) {
    this.ps = ps; this.far = far; this.near = b ? 45 : 1e9; this.t = Math.random() * .3; this.m = ps.map(p => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), p.q || new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s)));
    const mk = (g, on) => { const out = []; g.scene.updateMatrixWorld(true); g.scene.traverse(x => { if (!x.isMesh) return; const geo = x.geometry.clone().applyMatrix4(x.matrixWorld), im = new THREE.InstancedMesh(geo, M(x, x.material), ps.length); im.frustumCulled = false; im.castShadow = !!cast && on; im.receiveShadow = true; im.name = name; scene.add(im); out.push(im); }); return out; }; this.a = mk(a, true); this.b = b ? mk(b, true) : []; this.lx = 1e9; this.dx = this.dz = 0; this.fv = 0;
  }
  update(cam) { // Neu fuellen, wenn die Kamera 6 m wandert oder 7 Grad dreht; ausserhalb des Blickfelds bleibt nur, was nah ist (Schatten)
    const x = cam.position.x, z = cam.position.z, e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1e-6, dx = fx / fl, dz = fz / fl; if (Math.hypot(x - this.lx, z - this.lz) < 6 && dx * this.dx + dz * this.dz > .9925 && Math.abs(cam.fov - this.fv) < 12) return; this.lx = x; this.lz = z; this.dx = dx; this.dz = dz; this.fv = cam.fov;
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + .22, cc = fl < .45 ? -1 : Math.cos(Math.min(3.1, half)), zoom = Math.max(1, 60 / cam.fov); let i = 0, j = 0;
    this.ps.forEach((p, k) => { const px = p.x - x, pz = p.z - z, r = Math.hypot(px, pz), d = r / Math.max(.7, p.s) / zoom; if (d > this.far) return; if (r > 28 && (px * dx + pz * dz) / r < cc - 9 / r) return; if (d < this.near) { for (const m of this.a) m.setMatrixAt(i, this.m[k]); i++; } else { for (const m of this.b) m.setMatrixAt(j, this.m[k]); j++; } });
    for (const m of this.a) { m.count = i; m.visible = i > 0; m.instanceMatrix.needsUpdate = true; } for (const m of this.b) { m.count = j; m.visible = j > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
function scatter(ph, map, q) {
  const r = mulberry(1234), o = [], n = {}, ok = (x, z, pad = 3) => { if (Math.abs(x) > 500 || Math.abs(z) > 500) return false; for (const R of ROADS) if (distToPath(R.p, x, z)[0] < R.w + pad) return false; if (ph.query(x, z, 1.6 + pad * .3).length) return false; for (const v of map.vehicles) if (Math.hypot(v.x - x, v.z - z) < 13) return false; return true; }, K = q.veg;
  const put = (name, x, z, s, sink = 0, tilt = 0) => { const p = { name, x, z, y: ph.height(x, z) - sink * s, yaw: r() * 6.283, s }; if (tilt) { ph.normal(x, z, n); p.q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x * tilt, 1, n.z * tilt).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw)); } o.push(p); };
  for (let i = 0; i < 62; i++) { const a = r() * 6.283, d = 1.02 + r() * .75, x = OASIS.x + Math.cos(a) * OASIS.rx * d, z = OASIS.z + Math.sin(a) * OASIS.rz * d; if (ok(x, z, 1) && ph.height(x, z) > WATER_Y + .15) put(r() < .5 ? 'palm_a' : 'palm_b', x, z, .75 + r() * .45, .1); }
  for (const f of map.flags) if (f.id !== 'A' && f.id !== 'D') for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 24 + r() * 40, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (ok(x, z, 2)) put(r() < .5 ? 'palm_a' : 'palm_b', x, z, .7 + r() * .4, .1); }
  for (let i = 0; i < 900; i++) { const x = r() * 1000 - 500, z = r() * 1000 - 500, s = ph.normal(x, z, n).y; if (s < .55 || PADS.some(p => p.r && Math.hypot(p.x - x, p.z - z) < p.r)) continue; const foot = s < .93; if (!foot && r() > .16) continue; if (ok(x, z, 4)) put('boulder_' + 'abc'[r() * 3 | 0], x, z, (foot ? .9 : .5) + r() ** 3 * 2.6, .18, .7); }
  for (let i = 0; i < 26; i++) { const p = WADI[r() * WADI.length | 0], a = r() * 6.283, x = p[0] + Math.cos(a) * 27, z = p[1] + Math.sin(a) * 27; if (ok(x, z, 9)) put(r() < .5 ? 'cliff_a' : 'cliff_b', x, z, .45 + r() * .4, 1.4); }
  for (let i = 0; i < 2600 * K; i++) { const x = r() * 1000 - 500, z = r() * 1000 - 500, od = Math.hypot((x - OASIS.x) / OASIS.rx, (z - OASIS.z) / OASIS.rz), s = ph.normal(x, z, n).y; if (s < .82 || ph.height(x, z) < WATER_Y + .1) continue; const den = .5 + .5 * Math.sin(x * .021 + 2) * Math.cos(z * .017); if (r() > den * .8 + (od < 2.6 ? .6 : 0)) continue; if (ok(x, z, 1)) put('shrub_' + 'abc'[r() * 3 | 0], x, z, .55 + r() * .8, .05); }
  for (let i = 0; i < 9000 * K; i++) { const near = r() < .3, a = r() * 6.283, d = Math.sqrt(r()) * 2.4, x = near ? OASIS.x + Math.cos(a) * OASIS.rx * d : r() * 1000 - 500, z = near ? OASIS.z + Math.sin(a) * OASIS.rz * d : r() * 1000 - 500, s = ph.normal(x, z, n).y; if (s < .86 || ph.height(x, z) < WATER_Y + .05) continue; if (!near && Math.sin(x * .05) * Math.cos(z * .043) < .1) continue; if (ok(x, z, .4)) put('grass_a', x, z, .5 + r() * .7, .03, .6); }
  for (let i = 0; i < 14; i++) { const x = r() * 900 - 450, z = r() * 900 - 450; if (ok(x, z, 5) && ph.normal(x, z, n).y > .95) put('deadtree', x, z, .9 + r() * .5, .1); }
  return o;
}
