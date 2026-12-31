import * as THREE from 'three/webgpu';
import { glb, json, url, texArray } from '../engine/assets.js';
import { Physics } from '../engine/physics.js';
import { modelMat, applyMats, structMat, foliage } from '../engine/materials.js';
import { loadHeights, buildTerrain, bodenTexturen, LAYERS } from './terrain.js';
import { buildClutter } from './clutter.js';
import { buildSky, buildWater } from './sky.js';
import { kollision } from './kollision.js';
import { Truemmer } from '../engine/truemmer.js';

export async function createWorld(scene, renderer, map, look, q, step) {
  step(.04, 'Gelände laden'); const hs = await loadHeights(), ph = new Physics(hs.H); let done = 0; const tick = () => step(.08 + .3 * ++done / (LAYERS.length * 3 + 11), 'Materialien laden');
  const [boden, D, NM, A] = await Promise.all([bodenTexturen(q, tick), texArray(LAYERS, 'd', q.tex, true, q.aniso, tick), texArray(LAYERS, 'n', q.tex, false, q.aniso, tick), texArray(LAYERS, 'm', 512, false, 2, tick)]), tex = { D, N: NM, M: A, boden };
  step(.4, 'Bauwerke setzen'); const index = await json('assets/models/props/index.json', {}), { B, list, zer } = kollision(ph, map, index, q), aoB = await fetch(url('assets/world/struct_ao.bin')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null), W = { scene, ph, hs, tex, B, movers: [], q, dyn: [], zer, list, index };
  { const n = B.pos.length / 3, ao = new Float32Array(n).fill(1), u = aoB && new Uint8Array(aoB); if (u && u.length === n) for (let i = 0; i < n; i++) ao[i] = u[i] / 255; const mat = structMat(tex), cells = new Map(); // nach 128-m-Zellen trennen
    for (let i = 0; i < B.idx.length; i += 6) { const a = B.idx[i] * 3, k = Math.floor((B.pos[a] + 512) / 128) + ',' + Math.floor((B.pos[a + 2] + 512) / 128); (cells.get(k) || cells.set(k, []).get(k)).push(i); }
    const at = { position: [B.pos, 3], normal: [B.nor, 3], uv: [B.uv, 2], aLayer: [B.lay, 1], aTint: [B.tint, 3], aAO: [ao, 1] };
    for (const L of cells.values()) { const mp = new Map(), idx = [], ids = []; for (const i of L) for (let j = 0; j < 6; j++) { const v = B.idx[i + j]; if (v === undefined) continue; let w = mp.get(v); if (w === undefined) { mp.set(v, w = ids.length); ids.push(v); } idx.push(w); } const g = new THREE.BufferGeometry(); for (const [k, [src, s]] of Object.entries(at)) { const o = new Float32Array(ids.length * s); ids.forEach((v, i) => { for (let c = 0; c < s; c++) o[i * s + c] = src[v * s + c]; }); g.setAttribute(k, new THREE.BufferAttribute(o, s)); } g.setIndex(idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = 'struct'; scene.add(m); } }
  step(.5, 'Himmel und Licht'); const sky = W.sky = await buildSky(scene, renderer, look, hs.H, ph.boxes, q); W.terrain = await buildTerrain(hs, tex, q, { ph, renderer }); scene.add(W.terrain); W.clutter = buildClutter(W.terrain, tex, q); scene.add(W.clutter); W.water = buildWater(hs.splat, sky, q); scene.add(W.water);
  step(.58, 'Requisiten aufstellen'); const by = {}; for (const p of list) (by[p.name + (p.team === 'garde' ? '|garde' : '')] ||= []).push(p); W.sets = [];
  await Promise.all(Object.entries(by).map(async ([k, ps]) => { const [n, team = 'kestrel'] = k.split('|'), I = index[n]; if (!I) return; const [a, b] = await Promise.all([glb('assets/models/props/' + I.file), I.lod1 ? glb('assets/models/props/' + I.lod1) : null]); if (!a) return;
    const anim = { radar_dish: 'dish_yaw', pumpjack: 'beam', windsock: 'sock', flagpole: 'cloth' }[n]; const M = (s, m) => { const nm = m.name || ''; if (/^(shrub|grass)/.test(n) && m.map) return foliage(m, sky.sun, { wind: n[0] === 'g' ? .1 : .05, tint: n[0] === 'g' ? [1.35, 1.15, .75] : [1.05, 1.0, .85] }); if (nm.startsWith('leaf')) return foliage(m, sky.sun, { palm: true, wind: .55 }); if (m.map) { m.envMapIntensity = 1; if (/boulder|cliff/.test(n)) m.color.setRGB(1.18, .98, .8); return m; } return modelMat(nm, team, { dust: 1.1 }); };
    if (anim) { for (const p of ps) { const o = a.scene.clone(true); o.traverse(x => { if (x.isMesh) { x.material = M(x, x.material); x.castShadow = x.receiveShadow = true; } }); o.position.set(p.x, p.y, p.z); o.rotation.y = p.yaw; o.scale.setScalar(p.s); scene.add(o); const nd = o.getObjectByName(anim); W.movers.push({ kind: n, node: nd, crank: o.getObjectByName('crank'), ph: Math.random() * 6, team: p.team }); } return; }
    const far = /grass/.test(n) ? q.props * .28 : /shrub/.test(n) ? q.props * .75 : /crate|barrel|jerry|ammo|tyre|cement|radio|boom|aircon|sandb/.test(n) ? q.props * .9 : /boulder/.test(n) ? q.props * 1.6 : 900; W.sets.push(new Set3(scene, a, b, ps, M, far, /grass/.test(n) ? 0 : 1, n)); }));
  step(.7, 'Physik starten'); W.tr = await Truemmer.create(W, q); W.spreng = (e, still) => zer.spreng(e, still); W.sprengLog = zer.log; W.heil = () => W.tr.heil();
  W.update = (dt, t, cam) => { W.terrain.userData.update(cam); W.tr.update(dt, cam); sky.follow(cam); for (const s of W.sets) s.update(cam); for (const m of W.movers) { if (!m.node) continue; if (m.kind === 'radar_dish') m.node.rotation.y = t * .9 + m.ph; else if (m.kind === 'pumpjack') { m.node.rotation.x = Math.sin(t * 1.1 + m.ph) * .22; if (m.crank) m.crank.rotation.x = t * 1.1 + m.ph; } else if (m.kind === 'windsock') { m.node.rotation.y = Math.sin(t * .5 + m.ph) * .3; m.node.rotation.z = Math.sin(t * 2.3) * .06; } else m.node.rotation.y = Math.sin(t * 1.7 + m.ph) * .16; } };
  return W;
}
// Instanzen mit Distanzstufen; Listen werden rollierend neu gefuellt
class Set3 {
  constructor(scene, a, b, ps, M, far, cast, name) {
    this.ps = ps; ps.forEach((p, k) => { p.satz = this; p.nr = k; }); this.far = far; this.near = b ? 45 : 1e9; this.t = Math.random() * .3; this.m = ps.map(p => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), p.q || new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s)));
    const mk = (g, on) => { const out = []; g.scene.updateMatrixWorld(true); g.scene.traverse(x => { if (!x.isMesh) return; const geo = x.geometry.clone().applyMatrix4(x.matrixWorld), im = new THREE.InstancedMesh(geo, M(x, x.material), ps.length); im.frustumCulled = false; im.castShadow = !!cast && on; im.receiveShadow = true; im.name = name; scene.add(im); out.push(im); }); return out; }; this.a = mk(a, true); this.b = b ? mk(b, true) : []; this.lx = 1e9; this.dx = this.dz = 0; this.fv = 0;
  }
  update(cam) { // Neu fuellen, wenn die Kamera 6 m wandert oder 7 Grad dreht; ausserhalb des Blickfelds bleibt nur, was nah ist (Schatten)
    const x = cam.position.x, z = cam.position.z, e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1e-6, dx = fx / fl, dz = fz / fl; if (Math.hypot(x - this.lx, z - this.lz) < 6 && dx * this.dx + dz * this.dz > .9925 && Math.abs(cam.fov - this.fv) < 12) return; this.lx = x; this.lz = z; this.dx = dx; this.dz = dz; this.fv = cam.fov;
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + .22, cc = fl < .45 ? -1 : Math.cos(Math.min(3.1, half)), zoom = Math.max(1, 60 / cam.fov); let i = 0, j = 0;
    this.ps.forEach((p, k) => { const px = p.x - x, pz = p.z - z, r = Math.hypot(px, pz), d = r / Math.max(.7, p.s) / zoom; if (d > this.far) return; if (r > 28 && (px * dx + pz * dz) / r < cc - 9 / r) return; if (d < this.near) { for (const m of this.a) m.setMatrixAt(i, this.m[k]); i++; } else { for (const m of this.b) m.setMatrixAt(j, this.m[k]); j++; } });
    for (const m of this.a) { m.count = i; m.visible = i > 0; m.instanceMatrix.needsUpdate = true; } for (const m of this.b) { m.count = j; m.visible = j > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
