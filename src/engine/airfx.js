// Stroemungseffekte: Nachbrennerstrahlen mit Machscheiben, Wirbelzoepfe (Fluegel und Rotorblaetter),
// Rotorabwind und Raketenstrahlen. Abschaltbar: ?aus=diamanten, wirbel, abwind
import * as THREE from 'three/webgpu';
import { Fn, Loop, attribute, vec3, vec4, float, abs, max, min, mix, smoothstep, saturate, exp, fract, sin, cross, dot, normalize, length, select, positionGeometry, cameraPosition, vertexStage, screenCoordinate, interleavedGradientNoise, time, mx_noise_float } from 'three/tsl';
import { effekt } from './materials.js';
import { aus } from './aus.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, rnd = Math.random, TAU = 6.2832;
// Rotoren der Modelle: Radius, Blattwinkel (Grad, wie in tools/blender), Blatthaengen
const ROTOR = { reiher: { R: 6.9, w: [45, 135, 225, 315], h: .24 }, hornisse: { R: 6.2, w: [54, 126, 198, 270, 342], h: .19 } };

// Strahl als Kasten, darin entlang des Sehstrahls integriert: Druckknoten (Rauten), Machscheiben, blauer Mantel, nach hinten orange
class Plumes {
  constructor(scene, q) {
    this.max = 40; this.n = 0; const b = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.attributes = { ...b.attributes }; g.instanceCount = 0; this.g = g;
    this.A = ['pP', 'pD', 'pS'].map(k => { const t = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; });
    const N = this.steps = Math.round(clamp((q.volum ?? 0) * .5 + 8, 8, 28)), P = attribute('pP', 'vec4'), D = attribute('pD', 'vec4'), S = attribute('pS', 'vec4');
    const w = D.xyz, u = normalize(cross(select(abs(w.y).greaterThan(.95), vec3(1, 0, 0), vec3(0, 1, 0)), w)), v = cross(w, u), W = D.w.mul(2.1), p = positionGeometry, local = vec3(p.x.mul(W).mul(2), p.y.mul(W).mul(2), p.z.mul(P.w)), rel = cameraPosition.sub(P.xyz);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.positionNode = P.xyz.add(u.mul(local.x)).add(v.mul(local.y)).add(w.mul(local.z));
    const vP = vertexStage(local), vO = vertexStage(vec3(dot(rel, u), dot(rel, v), dot(rel, w))), box = vertexStage(vec4(W, P.w, D.w, S.w)), st = vertexStage(vec3(S.x, S.y, S.z));
    const col = Fn(() => {
      const rd = normalize(vP.sub(vO)).add(vec3(1e-4)).toVar(), lo = vec3(box.x.negate(), box.x.negate(), 0), hi = vec3(box.x, box.x, box.y), inv = vec3(1).div(rd), far = max(lo.sub(vP).mul(inv), hi.sub(vP).mul(inv)), tmax = max(min(far.x, min(far.y, far.z)), 0), dt = tmax.div(N);
      const jit = interleavedGradientNoise(screenCoordinate.xy.add(time.mul(60).fract().mul(97))), sum = vec3(0).toVar(), dicht = float(0).toVar(), R = box.z, L = box.y, d = box.w, power = st.x, seed = st.y, dia = st.z;
      Loop(N, ({ i }) => {
        const q3 = vP.add(rd.mul(float(i).add(jit).mul(dt))), s = saturate(q3.z.div(L));
        const wob = sin(q3.z.div(d).mul(3.7).sub(time.mul(71)).add(q3.x.div(R).mul(2.1)).add(seed)).mul(sin(q3.z.div(d).mul(2.3).sub(time.mul(113)).add(q3.y.div(R).mul(2.6))));
        const r = length(q3.xy).div(R).mul(wob.mul(s).mul(.35).add(1)), cell = fract(q3.z.div(d)), tri = abs(cell.mul(2).sub(1)), rj = tri.mul(.42).add(.58).mul(s.mul(.55).add(1));
        const env = smoothstep(0, .02, s).mul(smoothstep(1, .45, s)), decay = exp(q3.z.div(d).mul(-.24));
        const core = smoothstep(rj, rj.mul(.35), r), sheath = exp(r.div(s.mul(1.1).add(1.05)).pow(2).mul(-2.1)).mul(s.oneMinus());
        // Raute zwischen zwei Stosswellen und duenne Machscheibe in ihrer Mitte
        const raute = smoothstep(1.02, .86, r.div(.8).add(tri.mul(1.12))), scheibe = exp(cell.sub(.5).div(.055).pow(2).negate()).mul(smoothstep(.62, .2, r));
        const kalt = vec3(.08, .18, 1), warm = vec3(1, .3, .04), tint = mix(kalt, warm, smoothstep(.12, .68, s)), knoten = mix(vec3(.65, .82, 1.9), vec3(2.6, 1, .22), smoothstep(.05, .6, s));
        const e = tint.mul(core.mul(.6).add(sheath.mul(.3))).add(knoten.mul(raute.mul(1.5).add(scheibe.mul(4.2))).mul(decay).mul(dia)).add(vec3(2.2, 1.9, 2.4).mul(core).mul(exp(s.mul(-14))).mul(.7));
        sum.addAssign(e.mul(env).mul(dt)); dicht.addAssign(core.mul(env).mul(dt));
      });
      const flack = sin(time.mul(47).add(seed)).mul(sin(time.mul(29.3).add(seed.mul(3)))).mul(.12).add(1);
      return vec4(sum.mul(power).mul(flack).div(R.mul(2.7)), saturate(dicht.mul(power).div(R).mul(.3)));
    })();
    m.colorNode = col.rgb; m.opacityNode = col.a; m.fog = false;
    // vormultipliziert: leuchtet auch vor hellem Himmel
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.mesh = new THREE.Mesh(g, effekt(m)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; this.mesh.name = 'plume'; this.mesh.visible = false; scene.add(this.mesh);
  }
  // r: Duesenradius, len: Strahllaenge, power: 0..1.5, dia: Staerke der Knoten
  add(x, y, z, dx, dy, dz, r, len, power, seed = 0, dia = 1) {
    if (this.n >= this.max || power <= .01) return; const k = this.n++ * 4, [P, D, S] = this.A, p = P.array, d = D.array, s = S.array, l = Math.hypot(dx, dy, dz) || 1; p[k] = x; p[k + 1] = y; p[k + 2] = z; p[k + 3] = len; d[k] = dx / l; d[k + 1] = dy / l; d[k + 2] = dz / l; d[k + 3] = r; s[k] = power; s[k + 1] = seed; s[k + 2] = dia; s[k + 3] = r * 2.9;
  }
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of this.A) a.needsUpdate = true; this.shown = this.n; this.n = 0; }
}

// Kondensbaender: Punktfolgen als zur Kamera gedrehte Streifen, ein einziger Zeichenaufruf
class Ribbons {
  constructor(scene, sky, q) {
    const S = this.cap = 3200, g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(S * 12), 3); this.inf = new THREE.BufferAttribute(new Float32Array(S * 16), 4); this.pos.setUsage(THREE.DynamicDrawUsage); this.inf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('rA', this.inf);
    const idx = new Uint16Array(S * 6); for (let i = 0; i < S; i++) idx.set([0, 1, 2, 2, 1, 3].map(v => v + i * 4), i * 6); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0); this.g = g;
    const a = vertexStage(attribute('rA', 'vec4')), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const nz = mx_noise_float(vec3(a.z.mul(.42), a.x.mul(.9), a.w.mul(2.5))).mul(.5).add(.5), nz2 = mx_noise_float(vec3(a.z.mul(1.7), a.x.mul(2.1), 4)).mul(.5).add(.5);
    m.colorNode = vec3(...sky.look.sun).mul(sky.look.power * .17).add(vec3(.34, .38, .45).mul(sky.look.env)).add(sky.airColor(float(0)).mul(.1));
    m.opacityNode = a.y.mul(saturate(float(1).sub(a.x.mul(a.x)))).mul(smoothstep(a.w.mul(.9).sub(.35), a.w.mul(.9).add(.25), nz.mul(.75).add(nz2.mul(.25))));
    this.mesh = new THREE.Mesh(g, effekt(m)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.name = 'wirbel'; this.mesh.visible = false; scene.add(this.mesh);
    this.max = Math.max(16, q.vapor ?? 48); this.strips = new Map(); this.now = 0; this.lines = [];
  }
  // neuer Punkt einer laufenden Spur (Fluegelspitze); o: life, w0, w1, swirl, strands
  point(key, x, y, z, s, speed, o) {
    let t = this.strips.get(key); if (!t) this.strips.set(key, t = { p: [], o }); t.o = o; const P = t.p, last = P[P.length - 1], gap = Math.max(1.6, speed * o.life / this.max);
    if (last && Math.hypot(x - last.x, y - last.y, z - last.z) > Math.max(40, speed * .4)) P.length = 0; // Sprung: neue Spur
    const prev = P[P.length - 2];
    if (prev && Math.hypot(x - prev.x, y - prev.y, z - prev.z) < gap) { last.x = x; last.y = y; last.z = z; last.s = s; last.t = this.now; last.a = prev.a + Math.hypot(x - prev.x, y - prev.y, z - prev.z); }
    else P.push({ x, y, z, s, t: this.now, a: last ? last.a + Math.hypot(x - last.x, y - last.y, z - last.z) : 0 });
  }
  // fertige Linie nur fuer dieses Bild (Rotorblattwirbel): Punkte {x,y,z,w,al,a,age}
  line(points) { this.lines.push(points); }
  update(dt, cam) {
    this.now += dt; let n = 0; const P = this.pos.array, I = this.inf.array, c = cam.position;
    const emit = L => {
      let prev = null;
      for (let i = 0; i < L.length; i++) {
        const p = L[i], a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)]; let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z; const vx = c.x - p.x, vy = c.y - p.y, vz = c.z - p.z; let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const l = Math.hypot(sx, sy, sz) || 1; sx *= p.w / l; sy *= p.w / l; sz *= p.w / l;
        const cur = { p, x0: p.x - sx, y0: p.y - sy, z0: p.z - sz, x1: p.x + sx, y1: p.y + sy, z1: p.z + sz };
        if (prev && n < this.cap && (p.al > .004 || prev.p.al > .004)) { const k = n * 12, j = n * 16; for (const [m, v, side, q] of [[0, prev, -1, 0], [1, prev, 1, 1], [2, cur, -1, 0], [3, cur, 1, 1]]) { P[k + m * 3] = q ? v.x1 : v.x0; P[k + m * 3 + 1] = q ? v.y1 : v.y0; P[k + m * 3 + 2] = q ? v.z1 : v.z0; I[j + m * 4] = side; I[j + m * 4 + 1] = v.p.al; I[j + m * 4 + 2] = v.p.a; I[j + m * 4 + 3] = v.p.age; } n++; }
        prev = cur;
      }
    };
    for (const [key, t] of this.strips) {
      const o = t.o, P0 = t.p; while (P0.length && this.now - P0[0].t > o.life) P0.shift(); if (!P0.length) { this.strips.delete(key); continue; }
      if (P0.length < 2 || !P0.some(p => p.s > .01)) continue;
      // Zopf: zwei Straenge, die sich mit dem Alter aufrollen und verbreitern
      const strands = o.strands ?? 2, fine = [];
      for (let i = 0; i + 1 < P0.length; i++) { const a = P0[i], b = P0[i + 1], m = clamp(Math.ceil((b.a - a.a) / 1.5), 1, 5); for (let k = 0; k < m; k++) { const u = k / m; fine.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, s: a.s + (b.s - a.s) * u, t: a.t + (b.t - a.t) * u, a: a.a + (b.a - a.a) * u }); } }
      fine.push(P0[P0.length - 1]);
      for (let k = 0; k < strands; k++) {
        const L = fine.map((p, i) => {
          const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)]; let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; let ex = -tz, ez = tx; const le = Math.hypot(ex, ez) || 1; ex /= le; ez /= le; const fx = -ez * ty, fy = ez * tx - ex * tz, fz = ex * ty;
          const age = this.now - p.t, u = age / o.life, rc = o.swirl * (1 - Math.exp(-age * 3.5)) + age * .14, th = p.a * .62 + k * TAU / strands + age * 7, co = Math.cos(th) * rc, si = Math.sin(th) * rc;
          return { x: p.x + ex * co + fx * si, y: p.y + fy * si - age * age * .25, z: p.z + ez * co + fz * si, w: o.w0 + (o.w1 - o.w0) * Math.sqrt(u), al: p.s * (1 - u) ** 1.3 * (strands > 1 ? .72 : .9), a: p.a + k * 31, age: u };
        });
        emit(L);
      }
    }
    for (const L of this.lines) emit(L); this.lines.length = 0;
    this.used = n; this.g.setDrawRange(0, n * 6); this.mesh.visible = n > 0; if (n) this.pos.needsUpdate = this.inf.needsUpdate = true;
  }
}

export class AirFX {
  constructor(scene, sky, ph, fx, q) {
    this.ph = ph; this.fx = fx; this.q = q; this.on = { wirbel: !aus('wirbel'), diamanten: !aus('diamanten'), abwind: !aus('abwind') };
    this.plumes = new Plumes(scene, q); this.ribbons = new Ribbons(scene, sky, q); this.heli = new WeakMap(); this.rk = new WeakMap(); this._p = {};
  }
  plume(...a) { if (this.on.diamanten) this.plumes.add(...a); }
  // Beim Laden: Strahl und Band einmal zeichnen, damit die Shader uebersetzt sind
  warm(an = true) { this.heiss = an; }
  wirbel(key, x, y, z, s, speed, o) { if (this.on.wirbel) this.ribbons.point(key, x, y, z, s, speed, o); }
  update(dt, g, cam) {
    if (g) { this.rockets(dt, g); for (const v of g.vehicles) if (v.kind === 'heli') this.rotor(dt, v); }
    if (this.heiss) { this.plume(0, -50, 0, 0, 0, 1, .1, .5, .02); this.ribbons.line([0, 1].map(i => ({ x: i, y: -50, z: 0, w: .1, al: .01, a: i, age: 0 }))); }
    this.plumes.flush(); this.ribbons.update(dt, cam);
  }
  // Raketen des Kampfhelis und Schulterrohr: Strahl mit Knoten, Rauchluecken fuellen, Rueckstrahl beim Abschuss
  rockets(dt, g) {
    for (const p of g.arms.list) {
      if (p.kind !== 'rocket') continue; const s = Math.hypot(p.vx, p.vy, p.vz) || 1, dx = p.vx / s, dy = p.vy / s, dz = p.vz / s, k = Math.max(0, 1 - p.dist / 40), x = p.x + p.ox * k, y = p.y + p.oy * k, z = p.z + p.oz * k, donner = p.w.id === 'donner';
      this.plume(x - dx * .25, y - dy * .25, z - dz * .25, -dx, -dy, -dz, donner ? .13 : .18, donner ? 3 : 4.4, 1.15, p.age * 3 + p.w.splash, 1);
      let o = this.rk.get(p); if (!o || o.age > p.age) this.rk.set(p, o = { x, y, z, age: p.age, back: donner });
      else { const d = Math.hypot(x - o.x, y - o.y, z - o.z), n = Math.min(4, d / 2.2 | 0); for (let i = 1; i <= n; i++) { const u = i / (n + 1); this.fx.smoke.put({ x: o.x + (x - o.x) * u - dx * 1.2, y: o.y + (y - o.y) * u - dy * 1.2, z: o.z + (z - o.z) * u - dz * 1.2, vy: .25, drag: 1.5, s: .3, s1: 1.7, life: 1.5 + rnd() * .5, a: .36, r: .86, g: .83, b: .79, fin: .03 }); } o.x = x; o.y = y; o.z = z; o.age = p.age; }
      if (donner && p.age < .16) {
        const mx = p.x - p.vx * p.age + p.ox, my = p.y - p.vy * p.age + p.oy, mz = p.z - p.vz * p.age + p.oz, bx = mx - dx * 1.25, by = my - dy * 1.25, bz = mz - dz * 1.25, f = 1 - p.age / .16;
        this.plume(bx, by, bz, -dx, -dy, -dz, .17, 3.2 * (.5 + f * .5), 1.3 * f, 5, .8);
        if (o.back) { o.back = false; for (let i = 0; i < 14; i++) { const v = 5 + rnd() * 16; this.fx.smoke.put({ x: bx - dx * .5, y: by - dy * .5, z: bz - dz * .5, vx: -dx * v + (rnd() - .5) * 4, vy: -dy * v + (rnd() - .3) * 3, vz: -dz * v + (rnd() - .5) * 4, drag: 3.6, s: .3, s1: 2 + rnd() * 1.6, life: 1.2 + rnd() * 1.4, a: .4, r: .85, g: .78, b: .66, fin: .02, soft: .6 }); } }
      }
    }
  }
  rotor(dt, v) {
    let h = this.heli.get(v); if (!h) this.heli.set(v, h = { acc: 0, load: 1, vx: 0, vy: 0, vz: 0 });
    const b = v.body, ay = (b.v.y - h.vy) / Math.max(dt, .001), speed = Math.hypot(b.v.x, b.v.z), turn = Math.hypot(b.w.x, b.w.y, b.w.z);
    const load = 1 + Math.max(0, v.throttle) * .45 + clamp(ay / 9.81, 0, 1) + turn * speed / 26 + Math.max(0, speed - 36) / 60; h.load += (load - h.load) * (1 - Math.exp(-3 * dt)); h.vy = b.v.y;
    if (v.rotor < .5) return;
    // Abwind: Staub wird ringfoermig nach aussen geschleudert und rollt am Rand auf
    const agl = v.agl ?? 99; if (this.on.abwind && agl < 15) {
      const f = clamp(1 - (agl - 2) / 13, 0, 1) * smooth(.5, .9, v.rotor), wet = this.ph.water(b.p.x, b.p.z) > this.ph.height(b.p.x, b.p.z) + .05;
      for (h.acc += dt * 170 * f * Math.max(.3, this.fx.k); h.acc >= 1; h.acc--) {
        const a = (h.n = (h.n || 0) + 1) * 2.399963, c = Math.cos(a), s = Math.sin(a), d = 4 + rnd() * 2, x = b.p.x + c * d, z = b.p.z + s * d, y = Math.max(this.ph.height(x, z), wet ? this.ph.water(x, z) : -1e9), sp = (10 + rnd() * 5) * (.5 + .5 * f), col = wet ? [.9, .94, .98] : [.66, .47, .3];
        this.fx.smoke.put({ x, y: y + .55, z, vx: c * sp - s * 3.5, vy: .2 + rnd() * .6, vz: s * sp + c * 3.5, drag: 1.7, g0: -1.3 - rnd(), s: .8 + rnd() * .5, s1: 2.8 + rnd() * 2, life: 1.2 + rnd() * 1, a: (.45 + rnd() * .3) * (.35 + .65 * f), r: col[0], g: col[1], b: col[2], soft: .9, shade: rnd() < .35 ? .35 : .8 + rnd() * .55, fin: .12, vr: 1.2 });
      }
    }
    // Blattspitzenwirbel nur bei hoher Last
    const T = ROTOR[v.type], hub = T && this.on.wirbel && v.local('rotor_main'), k = smooth(1.24, 1.62, h.load) * smooth(.85, .98, v.rotor); h.k = k; if (!hub || k < .02) return;
    const om = v.rotor * 27, dur = TAU / om / T.w.length * 1.55, M = Math.max(14, Math.min(22, (this.q.vapor ?? 48) / 4 | 0));
    T.w.forEach((w, j) => {
      const L = []; for (let i = 0; i <= M; i++) { const u = i / M, tau = u * dur, a = w * Math.PI / 180 + (v.ra || 0) - om * tau, r = T.R * (1 - .13 * u) * .99, p = b.point(hub.x + Math.cos(a) * r, hub.y - v.cy - T.h - tau * 7, hub.z - Math.sin(a) * r, this._p); L.push({ x: p.x - b.v.x * tau, y: p.y - b.v.y * tau, z: p.z - b.v.z * tau, w: .05 + u * .34, al: k * .62 * (1 - u) * Math.min(1, u * 14 + .3), a: tau * om * T.R + j * 13, age: u * .7 }); }
      this.ribbons.line(L);
    });
  }
}
