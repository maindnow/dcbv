import * as THREE from 'three/webgpu';
import { attribute, vec2, vec3, float, texture, uv, mix, smoothstep, saturate, positionWorld, cameraPosition, cameraWorldMatrix, mx_noise_float, dot, normalize, positionGeometry, cos, sin, vertexStage, pow } from 'three/tsl';
import { pixels, dataTex } from './assets.js';
import { effekt } from './materials.js';

const rnd = Math.random, TAU = 6.2832, clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
// Ringpuffer aus Kamera-Quads. art: 0 Rauch/Staub (beleuchtet), 1 Glut (additiv), 2 Feuer (Temperaturverlauf, wird zu Russ)
class Sprites {
  constructor(scene, n, tex, sky, art, ph) {
    this.n = n; this.i = 0; this.art = art; this.ph = ph; this.P = Array.from({ length: n }, () => ({ life: 0 })); this.list = []; const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes = { ...q.attributes }; g.instanceCount = 0; this.g = g;
    this.buf = ['iA', 'iB', 'iC', 'iD'].map(k => { const t = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; });
    const pa = attribute('iA', 'vec4'), pb = attribute('iB', 'vec4'), pc = attribute('iC', 'vec4'), pd = attribute('iD', 'vec4'), add = art === 1, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const R = cameraWorldMatrix[0].xyz, U = cameraWorldMatrix[1].xyz, co = cos(pb.x), si = sin(pb.x), lx = positionGeometry.x.mul(pa.w), ly = positionGeometry.y.mul(pa.w).mul(pb.w);
    m.positionNode = pa.xyz.add(R.mul(lx.mul(co).sub(ly.mul(si)))).add(U.mul(lx.mul(si).add(ly.mul(co)))); const V = vertexStage(pb), K = vertexStage(pc), D = vertexStage(pd);
    const tile = f => uv().mul(vec2(.25, -.25)).add(vec2(0, .25)).add(vec2(f.mod(4), f.div(4).floor()).mul(.25)); // Atlaszeile 0 ist oben
    if (add) { const d = uv().sub(.5).length().mul(2), fl = K.w, t = texture(tex, tile(V.z.floor().mod(16))); m.colorNode = K.rgb.mul(V.y); m.opacityNode = mix(smoothstep(1, 0, d).pow(2.2), t.a.mul(t.b).mul(1.6), fl); m.fog = false; }
    else {
      const t = texture(tex, tile(V.z.floor())), sR = vertexStage(dot(sky.uSun, R)), sU = vertexStage(dot(sky.uSun, U)), c2 = vertexStage(co), s2 = vertexStage(si), sx = sR.mul(c2).add(sU.mul(s2)), sy = sU.mul(c2).sub(sR.mul(s2));
      const lX = mix(t.r.oneMinus(), t.r, sx.mul(.5).add(.5)), lY = mix(t.g.oneMinus(), t.g, sy.mul(.5).add(.5)), l = lX.add(lY).mul(.62).add(.08);
      const sun = vec3(...sky.look.sun).mul(sky.look.power * .2), amb = vec3(.36, .38, .42).mul(sky.look.env), dir = normalize(positionWorld.sub(cameraPosition)), back = pow(dot(dir, sky.uSun).max(0), 8).mul(t.a.mul(.7).oneMinus()).mul(.9);
      const lit = K.rgb.mul(sun.mul(l.mul(D.y).add(back.mul(D.y))).add(amb.mul(D.y.mul(.5).add(.5))).add(sky.airColor(float(0)).mul(.12)));
      if (art === 0) m.colorNode = lit.add(vec3(3.2, 1.05, .18).mul(K.w.mul(t.b).pow(1.4)));
      else { const T = K.w.mul(t.b.mul(1.5).add(t.r.mul(.3)).add(.08)), hot = mix(mix(vec3(.2, .012, .001), vec3(3.2, .55, .02), smoothstep(.28, .66, T)), vec3(10, 4.6, .9), smoothstep(.85, 1.55, T)); m.colorNode = mix(lit, hot, smoothstep(.1, .34, T)); }
      // weiche Kante am Boden und kurz vor der Kamera
      m.opacityNode = t.a.mul(V.y).mul(saturate(positionWorld.y.sub(D.x).div(D.z))).mul(smoothstep(.15, 1.6, positionWorld.sub(cameraPosition).length()));
    }
    this.mesh = new THREE.Mesh(g, effekt(m)); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 11 : art === 2 ? 10.5 : 10; this.mesh.name = 'fx'; scene.add(this.mesh);
  }
  put(o) {
    const p = this.P[this.i]; this.i = (this.i + 1) % this.n; p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.s0 = o.s || 1; p.s1 = o.s1 ?? p.s0; p.life = p.max = o.life || 1; p.al = o.a ?? 1; p.r = o.r ?? 1; p.g = o.g ?? 1; p.b = o.b ?? 1; p.h = o.heat || 0; p.rot = rnd() * TAU; p.vr = (o.vr ?? .4) * (rnd() - .5); p.f = rnd() * 16 | 0; p.drag = o.drag ?? 1; p.gr = o.g0 || 0; p.st = o.st || 1; p.in = o.fin ?? .08; p.sh = o.shade ?? 1; p.soft = o.soft || 0; p.wait = o.wait || 0; p.u = rnd(); if (o.rot !== undefined) { p.rot = o.rot; p.vr = 0; } return p;
  }
  // budget: erlaubte Ueberzeichnung in Bildschirmflaechen; was nicht im Blickfeld liegt, wird nicht gezeichnet
  update(dt, wx, wz, cam) {
    const L = this.list, cx = cam ? cam.position.x : 0, cy = cam ? cam.position.y : 0, cz = cam ? cam.position.z : 0, e8 = cam ? cam.matrixWorld.elements : null, fx = e8 ? -e8[8] : 0, fy = e8 ? -e8[9] : 0, fz = e8 ? -e8[10] : -1, hoch = cam ? 2 * Math.tan(cam.fov * Math.PI / 360) : 1.5, seite = cam?.aspect || 1.7, kegel = Math.cos(Math.min(1.5, Math.atan(hoch / 2 * Math.hypot(1, seite)))); let flaeche = 0; L.length = 0;
    for (let i = 0; i < this.n; i++) {
      const p = this.P[i]; if (p.life <= 0) continue; if (p.wait > 0) { p.wait -= dt; continue; } p.life -= dt; if (p.life <= 0) continue;
      const e = Math.exp(-p.drag * dt); p.vx = p.vx * e + wx * (1 - e); p.vz = p.vz * e + wz * (1 - e); p.vy = p.vy * e - p.gr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, t = 1 - p.life / p.max, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) ** 2); p.d = dx * dx + dy * dy + dz * dz;
      const d = Math.sqrt(p.d); if (cam && p.al > 0 && d > s && (dx * fx + dy * fy + dz * fz) / d < kegel - s / d) continue;
      p.cs = Math.min(s, d * .8 + .3); flaeche += p.al > 0 ? Math.min(1, p.cs * p.cs * p.st / (p.d * hoch * hoch * seite + .01)) : 0; L.push(p);
    }
    this.flaeche = flaeche; const bleibt = Math.min(1, this.budget / (flaeche + 1e-6)); if (bleibt < 1) { let n = 0; for (const p of L) { p.k = clamp01((bleibt * 1.12 - p.u) / .12); if (p.k > 0) L[n++] = p; } L.length = n; } else for (const p of L) p.k = 1;
    if (this.art !== 1) L.sort((a, b) => b.d - a.d); // fern zuerst, sonst ueberdecken sich Schwaden falsch
    const [A, B, C, D] = this.buf, a = A.array, b = B.array, c = C.array, d = D.array;
    for (let i = 0; i < L.length; i++) {
      const p = L[i], k = i * 4, t = 1 - p.life / p.max; a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; a[k + 3] = p.cs; b[k] = p.rot; b[k + 1] = p.k * p.al * Math.min(1, t / p.in) * (1 - t) ** (this.art === 1 ? .8 : p.al > .9 ? .7 : 1.2); b[k + 2] = p.f + .01; b[k + 3] = p.st;
      c[k] = p.r; c[k + 1] = p.g; c[k + 2] = p.b; c[k + 3] = this.art === 1 ? p.h : this.art === 2 ? p.h * Math.max(0, 1 - t * 1.15) : p.h * Math.max(0, 1 - t * 3.2); d[k] = p.soft ? this.ph.height(p.x, p.z) - .05 : -1e4; d[k + 1] = p.sh; d[k + 2] = p.soft || 1;
    }
    this.g.instanceCount = L.length; A.needsUpdate = B.needsUpdate = C.needsUpdate = D.needsUpdate = true;
  }
}
// Druckwelle: Ring am Boden und kurze Kuppel
class Waves {
  constructor(scene, col) {
    this.list = []; this.mesh = [false, true].map(dome => {
      const base = dome ? new THREE.SphereGeometry(1, 28, 14) : new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes = { ...base.attributes }; g.instanceCount = 0;
      const A = new THREE.InstancedBufferAttribute(new Float32Array(32), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(32), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('wA', A); g.setAttribute('wB', B);
      const a = attribute('wA', 'vec4'), b = attribute('wB', 'vec4'), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: dome ? THREE.FrontSide : THREE.DoubleSide }), V = vertexStage(b);
      const up = b.xyz, side = normalize(up.cross(vec3(0, 0, 1))), fw = side.cross(up), p = positionGeometry; m.positionNode = a.xyz.add((dome ? p : side.mul(p.x).add(fw.mul(p.z))).mul(a.w));
      m.colorNode = col;
      if (dome) { const n = vertexStage(p), f = dot(normalize(cameraPosition.sub(positionWorld)), normalize(n)).abs().oneMinus(); m.opacityNode = pow(f, 5).mul(V.w).mul(.32); }
      else { const d = uv().sub(.5).length().mul(2), nz = mx_noise_float(positionWorld.xz.mul(.9)).mul(.5).add(.5); m.opacityNode = smoothstep(.62, .9, d).mul(smoothstep(1, .93, d)).mul(nz.mul(.8).add(.35)).add(smoothstep(.9, .3, d).mul(.06)).mul(V.w); }
      const mesh = new THREE.Mesh(g, effekt(m)); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.name = 'fx'; scene.add(mesh); return { mesh, A, B, g };
    });
  }
  add(x, y, z, n, r, dur, dome) { if (this.list.length >= 8) this.list.shift(); this.list.push({ x, y, z, n, r, dur, t: 0, dome }); }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].t += dt) >= this.list[i].dur) this.list.splice(i, 1);
    for (const [k, M] of this.mesh.entries()) { let n = 0; for (const w of this.list) { if (!!w.dome !== !!k) continue; const u = w.t / w.dur, j = n++ * 4, a = M.A.array, b = M.B.array; a[j] = w.x; a[j + 1] = w.y; a[j + 2] = w.z; a[j + 3] = w.r * (.12 + .88 * (1 - (1 - u) ** 2.4)); b[j] = w.n.x; b[j + 1] = w.n.y; b[j + 2] = w.n.z; b[j + 3] = (1 - u) ** 1.6; } M.g.instanceCount = n; M.mesh.visible = n > 0; M.A.needsUpdate = M.B.needsUpdate = true; }
  }
}
export class FX {
  static async create(scene, sky, ph, q) { const im = await pixels('assets/fx/smoke.png'); return new FX(scene, sky, ph, q, dataTex(new Uint8Array(im.data.buffer), im.width, im.height, {})); }
  constructor(scene, sky, ph, q, tex) {
    this.scene = scene; this.ph = ph; this.sky = sky; this.q = q; this.k = q.parts / 1400; const b = q.parts <= 500 ? 2 : q.parts <= 900 ? 3 : q.parts <= 1400 ? 6 : 9; this.smoke = new Sprites(scene, q.parts, tex, sky, 0, ph); this.glow = new Sprites(scene, q.parts * .6 | 0, tex, sky, 1, ph); this.flame = new Sprites(scene, q.parts * .45 | 0, tex, sky, 2, ph); this.smoke.budget = b; this.flame.budget = b * .5; this.glow.budget = b * .5; this.waves = new Waves(scene, vec3(...sky.look.sun).mul(vec3(.95, .82, .64)).mul(sky.look.power * .2)); this.wind = sky.look.gust * 5 + 1; this.shake = 0; this.debris = []; this.emit = []; this.sparks = []; this.maxSpark = Math.round(q.debris ?? 120);
    const sun = sky.uSun.value; this.sx = sun.x; this.sy = sun.y; this.sz = sun.z;
    { const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1), n = 220 + this.maxSpark; g.index = b.index; g.attributes = { ...b.attributes }; g.instanceCount = n; this.ta = new Float32Array(n * 4); this.tb = new Float32Array(n * 4); this.TA = new THREE.InstancedBufferAttribute(this.ta, 4); this.TB = new THREE.InstancedBufferAttribute(this.tb, 4); g.setAttribute('iA', this.TA); g.setAttribute('iB', this.TB); const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), a = attribute('iA', 'vec4'), c = attribute('iB', 'vec4'), d = normalize(c.xyz.add(1e-5)), s = normalize(d.cross(normalize(cameraPosition.sub(a.xyz)))), w = a.xyz.distance(cameraPosition).mul(.0011).add(.008); m.positionNode = a.xyz.add(d.mul(positionGeometry.z.sub(.5)).mul(a.w)).add(s.mul(positionGeometry.x).mul(w).mul(2)).add(d.cross(s).mul(positionGeometry.y).mul(w).mul(2)); m.colorNode = mix(vec3(7, 3.4, 1.1), vec3(2.2, 5.5, 2.4), vertexStage(c.w)); m.opacityNode = float(.85); m.fog = false; this.tr = new THREE.Mesh(g, effekt(m)); this.tr.frustumCulled = false; this.tr.renderOrder = 12; this.tr.name = 'fx'; scene.add(this.tr); this.tn = 0; this.tmax = n; }
    { const n = this.dn = 300, g = new THREE.PlaneGeometry(1, 1), m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), d = uv().sub(.5).length().mul(2), nn = mx_noise_float(uv().mul(6)).mul(.35); m.colorNode = vec3(.018, .014, .011); m.roughnessNode = float(1); m.opacityNode = smoothstep(1, .15, d.add(nn)).mul(.85); this.dec = new THREE.InstancedMesh(g, effekt(m), n); this.dec.count = 0; this.dec.frustumCulled = false; this.dec.receiveShadow = true; this.di = 0; scene.add(this.dec); }
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffb060, 0, 60, 1.6); l.t = 0; scene.add(l); return l; }); this.li = 0; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._n = new THREE.Vector3(); this._z = new THREE.Vector3(0, 0, 1);
    const dg = new THREE.TetrahedronGeometry(.12, 1), dm = new THREE.MeshStandardNodeMaterial({ color: 0x3a2d20, roughness: .95 }); this.dm = new THREE.InstancedMesh(dg, dm, 160); this.dm.frustumCulled = false; this.dm.castShadow = true; scene.add(this.dm); this.db = Array.from({ length: 160 }, () => ({ l: 0 })); this.dbi = 0;
  }
  light(x, y, z, pow, t, col = 0xffb060) { const l = this.lights[this.li = 1 - this.li]; l.position.set(x, y, z); l.color.set(col); l.p0 = pow; l.t = l.t0 = t; }
  decal(x, y, z, nx, ny, nz, s) { this._n.set(nx, ny, nz).normalize(); this._q.setFromUnitVectors(this._z, this._n); this._v.set(x + nx * .02, y + ny * .02, z + nz * .02); this._m.compose(this._v, this._q, { x: s, y: s, z: 1 }); this.dec.setMatrixAt(this.di, this._m); this.di = (this.di + 1) % this.dn; this.dec.count = Math.max(this.dec.count, this.di || this.dn); this.dec.instanceMatrix.needsUpdate = true; }
  chunk(x, y, z, v, s) { const d = this.db[this.dbi = (this.dbi + 1) % 160]; d.x = x; d.y = y; d.z = z; d.vx = (rnd() - .5) * v; d.vy = rnd() * v * .8 + v * .2; d.vz = (rnd() - .5) * v; d.s = s * (.4 + rnd()); d.l = 3.5; d.r = rnd() * 6; }
  // Funke (gluehender Strich) oder Brocken mit Rauchspur
  spark(x, y, z, vx, vy, vz, life, trail = 0) { if (this.sparks.length >= this.maxSpark) this.sparks.shift(); this.sparks.push({ x, y, z, vx, vy, vz, l: life, max: life, trail, acc: 0 }); }
  muzzle(x, y, z, dx, dy, dz, k = 1, silent) { const f = silent ? .25 : 1; for (let i = 0; i < 3; i++) this.glow.put({ x: x + dx * .1 * i * k, y: y + dy * .1 * i * k, z: z + dz * .1 * i * k, s: (.34 - i * .07) * k * f, s1: .5 * k * f, life: .05, a: 1, r: 9, g: 4.2, b: 1.2, heat: .8, fin: .001 }); this.smoke.put({ x: x + dx * .3, y: y + dy * .3, z: z + dz * .3, vx: dx * 4, vy: dy * 4 + .3, vz: dz * 4, drag: 5, s: .12 * k, s1: .75 * k, life: .7, a: .16, r: .9, g: .88, b: .85 }); if (!silent) this.light(x, y, z, 26 * k, .05); }
  impact(h, k = 1) { const { x, y, z, nx, ny, nz, mat } = h, c = mat === 'metal' ? [.5, .5, .5] : mat === 'wood' ? [.5, .38, .25] : mat === 'flesh' ? [.35, .03, .02] : mat === 'water' ? [.85, .9, .95] : mat === 'stone' ? [.85, .77, .64] : [.88, .68, .46]; const n = mat === 'flesh' ? 2 : 3; for (let i = 0; i < n; i++) this.smoke.put({ x: x + nx * .05, y: y + ny * .05, z: z + nz * .05, vx: nx * (2 + i * 1.6) * k + (rnd() - .5) * 1.4, vy: ny * (2 + i * 1.6) * k + rnd() * 1.6, vz: nz * (2 + i * 1.6) * k + (rnd() - .5) * 1.4, drag: 4, g0: 1.5, s: .1 * k, s1: (mat === 'flesh' ? .35 : .55 + i * .3) * k, life: .5 + i * .25, a: mat === 'flesh' ? .8 : .55, r: c[0], g: c[1], b: c[2] }); if (mat === 'metal') for (let i = 0; i < 5; i++) this.spark(x, y, z, nx * 6 + (rnd() - .5) * 11, ny * 6 + rnd() * 6, nz * 6 + (rnd() - .5) * 11, .2 + rnd() * .25); if (mat !== 'flesh' && mat !== 'water' && h.box !== undefined) this.decal(x, y, z, nx, ny, nz, .09 * k + .04); }
  // Explosion in vier Phasen: Blitz, Feuerball, Druckwelle mit Funken und Truemmerspuren, aufsteigende Rauchsaeule
  explosion(x, y, z, k = 1, water) {
    const ph = this.ph, g = ph.height(x, z), near = y - g < 2.5 * k, K = Math.max(.4, this.k); this.light(x, y + 2 * k, z, 800 * k, .45);
    // 1 Blitz
    this.glow.put({ x, y: y + .7 * k, z, s: 5 * k, s1: 11 * k, life: .11, a: 1, r: 18, g: 11, b: 5, fin: .001 }); this.glow.put({ x, y: y + .7 * k, z, s: 2.5 * k, s1: 4 * k, life: .28, a: .8, r: 10, g: 4.4, b: 1.2, fin: .001 });
    // 2 Feuerball: heisser Kern, dann Lappen nach aussen, die zu Russ abkuehlen
    for (let i = 0; i < 8 * K; i++) this.flame.put({ x: x + (rnd() - .5) * 2 * k, y: y + (.6 + rnd() * 1.8) * k, z: z + (rnd() - .5) * 2 * k, vx: (rnd() - .5) * 4 * k, vy: (1.5 + rnd() * 4) * k, vz: (rnd() - .5) * 4 * k, drag: 2, g0: -1.5, s: 2.4 * k, s1: (5.6 + rnd() * 1.6) * k, life: .9 + rnd() * .6, a: 1, r: .2, g: .17, b: .15, heat: 1.15, fin: .01, vr: 1.4 });
    for (let i = 0; i < 24 * K; i++) { const a = rnd() * TAU, e = rnd() * 1.35 - (near ? 0 : .7), v = (7 + rnd() * 13) * k; this.flame.put({ x, y: y + .5 * k, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 1.5, vz: Math.sin(a) * Math.cos(e) * v, drag: 3.8, g0: -1.4, s: 1 * k, s1: (2.8 + rnd() * 2.4) * k, life: .7 + rnd() * 1, a: 1, r: .1, g: .085, b: .075, heat: .72 + rnd() * .45, fin: .01, vr: 2 }); }
    // 3 Druckwelle, Staubring, Funken, Truemmer
    const n = near ? ph.normal(x, z, {}) : { x: 0, y: 1, z: 0 }; if (near) this.waves.add(x, g + .35, z, { x: n.x, y: n.y, z: n.z }, 26 * k, .6, false); this.waves.add(x, y + .4, z, { x: 0, y: 1, z: 0 }, 14 * k, .3, true);
    if (near) for (let i = 0; i < 30 * K; i++) { const a = i / (30 * K) * TAU + rnd() * .3, v = (13 + rnd() * 12) * k, col = water ? [.9, .95, 1] : [.62, .45, .29]; this.smoke.put({ x: x + Math.cos(a) * k, y: g + .5 * k, z: z + Math.sin(a) * k, vx: Math.cos(a) * v, vy: .5 + rnd() * 1.8, vz: Math.sin(a) * v, drag: 2.6, g0: .1, s: 1.2 * k, s1: (3.2 + rnd() * 2.4) * k, life: 1.8 + rnd() * 2.2, a: .8, r: col[0], g: col[1], b: col[2], fin: .03, soft: 1.3 * k, shade: .6 + rnd() * .6 }); }
    if (near) for (let i = 0; i < 18 * K; i++) { const a = rnd() * TAU, v = rnd() * 5.5 * k, col = water ? [.92, .96, 1] : [.4, .29, .19]; this.smoke.put({ x: x + Math.cos(a) * .5 * k, y: g + .4, z: z + Math.sin(a) * .5 * k, vx: Math.cos(a) * v, vy: (7 + rnd() * 9) * k, vz: Math.sin(a) * v, drag: 1.7, g0: 7.5, s: .5 * k, s1: (1.6 + rnd() * 1.4) * k, life: .9 + rnd() * .9, a: .9, r: col[0], g: col[1], b: col[2], fin: .02, soft: .6, vr: 1 }); } // Dreckfontaene
    const ns = Math.min(70, this.maxSpark * .22) * Math.min(1.4, k); for (let i = 0; i < ns; i++) { const a = rnd() * TAU, e = near ? .1 + rnd() * 1.3 : rnd() * 2.8 - 1.4, v = (12 + rnd() * 30) * Math.sqrt(k); this.spark(x, y + .4, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, .4 + rnd() * .9); }
    if (!water) for (let i = 0; i < Math.round(6 * K * Math.min(1.3, k)); i++) { const a = rnd() * TAU, v = (6 + rnd() * 10) * Math.sqrt(k); this.spark(x, y + .5, z, Math.cos(a) * v, (7 + rnd() * 9) * Math.sqrt(k), Math.sin(a) * v, .9 + rnd() * 1.1, .7 * k); }
    for (let i = 0; i < 18 * K; i++) this.chunk(x, y + .3, z, 17 * k, k); if (near && !water) this.decal(x, g + .03, z, n.x, n.y, n.z, 4.8 * k);
    // 4 Rauchsaeule
    if (!water && k > .45) { if (this.emit.length >= 10) this.emit.shift(); this.emit.push({ x, y: near ? g : y, z, k, t: 0, dur: 2.2 + 2.8 * k, rate: 20 * K, acc: 0 }); }
    for (let i = 0; i < 20 * K; i++) this.column(x + (rnd() - .5) * 4 * k, y + (.3 + rnd() * 3.2) * k, z + (rnd() - .5) * 4 * k, x, z, k * 1.2, .14 + rnd() * .35, rnd() * .9);
  }
  // Eine Schwade der Rauchsaeule; Selbstschatten: von der Sonne abgewandte Seite bleibt dunkel
  column(px, py, pz, ax, az, k, wait, heat) {
    const ox = px - ax, oz = pz - az, side = (ox * this.sx + oz * this.sz) / (Math.hypot(ox, oz) * Math.hypot(this.sx, this.sz) + 1e-4), shade = .55 + .55 * side + rnd() * .2;
    this.smoke.put({ x: px, y: py, z: pz, vx: ox * .35, vy: (2.8 + rnd() * 2.6) * Math.sqrt(k), vz: oz * .35, drag: .36, g0: -.4, s: (1.6 + rnd() * .7) * k, s1: (5.5 + rnd() * 3) * k, life: 5 + rnd() * 4, a: 1, r: .15, g: .128, b: .112, heat, shade: Math.max(.18, shade), fin: .1, wait, soft: 1, vr: .5 });
  }
  dust(x, y, z, vx, vz, k = 1) {
    this.smoke.put({ x, y: y + .2 * k, z, vx: vx + (rnd() - .5) * 2.2, vy: .4 + rnd() * .9, vz: vz + (rnd() - .5) * 2.2, drag: 1.4, s: .9 * k, s1: 4 * k, life: 1.6 + rnd() * 1.4, a: .55, r: .8, g: .59, b: .38, soft: .7 * k, shade: .6 + rnd() * .75, fin: .015 });
    if (rnd() < .5) this.smoke.put({ x: x - vx * .1, y: y + .6 * k, z: z - vz * .1, vx: vx * .4, vy: .35 + rnd() * .4, vz: vz * .4, drag: .7, s: 1.3 * k, s1: 6.5 * k, life: 3.5 + rnd() * 2, a: .24, r: .93, g: .74, b: .52, soft: 1.4 * k, fin: .2 });
  }
  trail(x, y, z, k = 1) { this.smoke.put({ x, y, z, vy: .3, drag: 1.5, s: .28 * k, s1: 1.9 * k, life: 2, a: .5, r: .86, g: .83, b: .79, heat: .55, fin: .03 }); this.glow.put({ x, y, z, s: .45 * k, s1: .15, life: .05, r: 7, g: 3.2, b: .9, fin: .001 }); }
  // Brennendes Wrack: Flammenzungen, dunkle Saeule, Funkenflug, flackerndes Licht
  fire(x, y, z, k = 1) {
    this.flame.put({ x: x + (rnd() - .5) * 1.7 * k, y: y + rnd() * .3, z: z + (rnd() - .5) * 1.7 * k, vy: 1.4 + rnd() * 1.6, drag: .8, g0: -1.2, s: 1.35 * k, s1: (1 + rnd() * 1.2) * k, life: .45 + rnd() * .5, a: .95, r: .1, g: .09, b: .08, heat: 1.15 + rnd() * .45, fin: .15, st: 1.35, rot: (rnd() - .5) * .5 });
    if (rnd() < .75) this.column(x + (rnd() - .5) * k, y + 1.4 * k, z + (rnd() - .5) * k, x, z, k * .85, 0, .55);
    if (rnd() < .12) this.spark(x, y + .8, z, (rnd() - .5) * 3, 3 + rnd() * 4, (rnd() - .5) * 3, .8 + rnd());
    const l = this.lights[0].t <= 0 ? this.lights[0] : this.lights[1].t <= 0 ? this.lights[1] : null; if (l && rnd() < .5) { l.position.set(x, y + 1.4, z); l.color.set(0xff8a3a); l.p0 = 45 * k * (.6 + rnd()); l.t = l.t0 = .14; }
  }
  // Beim Laden je eine unsichtbare Schwade, Welle und Brandspur zeichnen: die erste Explosion ruckelt sonst
  warm() {
    for (const s of [this.smoke, this.glow, this.flame]) s.put({ x: 0, y: -50, z: 0, a: 0, s: .01, life: 1.5 });
    this.waves.add(0, -50, 0, { x: 0, y: 1, z: 0 }, .01, .3, false); this.waves.add(0, -50, 0, { x: 0, y: 1, z: 0 }, .01, .3, true); if (!this.dec.count) { this.dec.setMatrixAt(0, this._m.makeScale(0, 0, 0)); this.dec.count = 1; this.dec.instanceMatrix.needsUpdate = true; }
  }
  tracer(x, y, z, vx, vy, vz, len, green) { if (this.tn >= this.tmax) return; const k = this.tn++ * 4; this.ta[k] = x; this.ta[k + 1] = y; this.ta[k + 2] = z; this.ta[k + 3] = len; this.tb[k] = vx; this.tb[k + 1] = vy; this.tb[k + 2] = vz; this.tb[k + 3] = green ? 1 : 0; }
  begin() { for (let i = 0; i < this.tmax; i++) this.ta[i * 4 + 3] = 0; this.tn = 0; }
  update(dt, cam) {
    const t = performance.now() / 1000, w = this.wind * (.7 + .3 * Math.sin(t * .7)), ph = this.ph;
    for (let i = this.emit.length - 1; i >= 0; i--) { const e = this.emit[i]; e.t += dt; if (e.t > e.dur) { this.emit.splice(i, 1); continue; } const f = 1 - e.t / e.dur; for (e.acc += dt * e.rate * (.35 + .65 * f); e.acc >= 1; e.acc--) { this.column(e.x + (rnd() - .5) * 1.8 * e.k, e.y + .5 + rnd() * e.k, e.z + (rnd() - .5) * 1.8 * e.k, e.x, e.z, e.k * (.6 + .4 * f), 0, 1.5 * f); if (e.t < 1.2 && rnd() < .5) this.flame.put({ x: e.x + (rnd() - .5) * 2 * e.k, y: e.y + .4, z: e.z + (rnd() - .5) * 2 * e.k, vy: 2 + rnd() * 2, drag: 1, s: .8 * e.k, s1: 1.6 * e.k, life: .5 + rnd() * .4, a: .9, r: .15, g: .12, b: .1, heat: 1, fin: .1 }); } }
    const tn = this.tn; for (let i = this.sparks.length - 1; i >= 0; i--) { const s = this.sparks[i]; s.l -= dt; const e = Math.exp(-(s.trail ? .35 : 1.3) * dt); s.vx *= e; s.vy = s.vy * e - 11 * dt; s.vz *= e; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const g = ph.height(s.x, s.z); if (s.y < g) { s.y = g; s.vy = -s.vy * .35; s.vx *= .55; s.vz *= .55; if (s.trail) s.l = Math.min(s.l, .1); } if (s.l <= 0) { this.sparks.splice(i, 1); continue; }
      const v = Math.hypot(s.vx, s.vy, s.vz); this.tracer(s.x, s.y, s.z, s.vx, s.vy, s.vz, Math.min(1.6, v * (s.trail ? .02 : .032)) * Math.min(1, s.l * 3), false);
      if (s.trail) for (s.acc += dt * 34; s.acc >= 1; s.acc--) { const u = rnd() * dt; this.smoke.put({ x: s.x - s.vx * u, y: s.y - s.vy * u, z: s.z - s.vz * u, vy: .3, drag: 2, s: .25 * s.trail, s1: 1.5 * s.trail, life: .8 + rnd() * .9, a: .55, r: .3, g: .25, b: .21, heat: 1.2 * s.l / s.max, fin: .02 }); } }
    this.tn = tn;
    this.smoke.update(dt, w, w * .35, cam); this.flame.update(dt, w * .5, w * .18, cam); this.glow.update(dt, 0, 0, cam); this.waves.update(dt); this.TA.needsUpdate = this.TB.needsUpdate = true; for (const l of this.lights) if (l.t > 0) { l.t -= dt; l.intensity = l.p0 * Math.max(0, l.t / l.t0) ** 1.5; } else l.intensity = 0;
    if (cam && rnd() < this.sky.look.gust * dt * 60 * .9) { const a = rnd() * TAU, d = 8 + rnd() * 55, x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d; this.smoke.put({ x, y: ph.height(x, z) + .4 + rnd() * 3 * this.sky.look.gust, z, vx: w * 1.6, vz: w * .6, vy: .1, drag: .2, s: 3, s1: 9, life: 3.5, a: .1 + .08 * this.sky.look.gust, r: .95, g: .72, b: .48, fin: .35, soft: 1.5 }); }
    this.db.forEach((d, i) => { if (d.l > 0) { d.l -= dt; d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.r += dt * 9; const g = ph.height(d.x, d.z); if (d.y < g) { d.y = g; d.vy *= -.3; d.vx *= .5; d.vz *= .5; } this._q.setFromAxisAngle(this._n.set(.5, .7, .5).normalize(), d.r); const s = d.s * Math.min(1, d.l); this._m.compose(this._v.set(d.x, d.y, d.z), this._q, { x: s, y: s, z: s }); } else this._m.makeScale(0, 0, 0); this.dm.setMatrixAt(i, this._m); }); this.dm.instanceMatrix.needsUpdate = true;
  }
}
