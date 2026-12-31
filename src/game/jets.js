// Kampfjets «Habicht»: reine KI. Ueberflug mit Nachbrenner, Kurvenflug, Luftschlag auf umkaempfte Flaggen.
// Flugbahnen und Bomben laufen ohne Browser (Tests); Darstellung nur, wenn ein Modell vorliegt.
import * as THREE from 'three/webgpu';
import { attribute, vec3, float, positionGeometry, positionLocal, normalLocal, mx_noise_float, smoothstep, saturate, mix, uniform, cameraPosition, positionWorld, normalWorld, dot, normalize, time, fract } from 'three/tsl';
import { modelMat, effekt } from '../engine/materials.js';
import { aus } from '../engine/aus.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, G = 9.81, TAU = 6.2832;
const ANDERE = { kestrel: 'garde', garde: 'kestrel' };
// Materialkennung im vereinten Netz
const SORTE = { paint: 0, paint_dark: 1, gunmetal: 2, metal: 3, interior: 4, fabric_dark: 5, fabric: 5, warn: 6, light: 7, light_red: 8 };
// Lackierung: zwei Tarntoene und Parteifarbe (linear)
const LACK = { kestrel: { a: [.40, .34, .23], b: [.24, .19, .125], k: [.03, .2, .62] }, garde: { a: [.14, .165, .12], b: [.25, .27, .23], k: [.72, .2, .015] } };
export const PAUSE = [60, 90]; // Sekunden zwischen den Einsaetzen

// Ziel fuer den Luftschlag: umkaempfte Flagge der Gegenseite, sonst jede umkaempfte, die uns nicht gehoert
export function ziel(g, team) {
  const F = g.flags, K = F.filter(f => f.contested && f.owner === ANDERE[team]), U = K.length ? K : F.filter(f => f.contested && f.owner !== team); return U.length ? U[0] : null;
}
// Hoechste Gelaendestelle entlang der Bahn um die Mitte
function sockel(ph, cx, cz, dx, dz, weit = 420) { let h = -1e9; for (let s = -weit; s <= weit; s += 30) h = Math.max(h, ph.height(clamp(cx + dx * s, -510, 510), clamp(cz + dz * s, -510, 510))); return h; }

// Bahn eines Einsatzes: pos(t) in Weltkoordinaten, ab(t) Nachbrenner 0..1, roll(t) Zusatzrolle
export function plan(art, g, team, rnd = Math.random, mitte = null) {
  const ph = g.ph, me = g.me, base = g.data.map.bases.find(b => b.team === team) || { x: 0, z: 0 }, flag = art === 'schlag' ? ziel(g, team) || g.flags.find(f => f.owner === ANDERE[team]) || g.flags.find(f => f.owner !== team) || g.flags[0] : null;
  const M = mitte || (flag ? flag : me?.alive ? me.p : g.flags.find(f => f.contested) || g.flags[1] || g.flags[0]);
  const h = Math.atan2(M.x - base.x, M.z - base.z) + (rnd() - .5) * .7, dx = Math.sin(h), dz = Math.cos(h), side = rnd() < .5 ? -1 : 1;
  const P = { art, team, flag, events: [], roll: () => 0 };
  if (art === 'nachbrenner') {
    const V = 185, cx = M.x + dz * 55 * side, cz = M.z - dx * 55 * side, y0 = sockel(ph, cx, cz, dx, dz) + 48;
    P.dur = 2100 / V; P.mitte = { x: cx, y: y0, z: cz }; P.along = t => -1000 + V * t;
    P.pos = (t, o) => { const s = P.along(t), up = Math.max(0, s - 170); o.x = cx + dx * s; o.z = cz + dz * s; o.y = y0 + Math.max(0, -s - 500) * .08 + (up < 420 ? up * up * .00062 : 109.4 + (up - 420) * .52); return o; };
    P.ab = () => 1; P.roll = t => side * TAU * smooth(520, 880, P.along(t));
  } else if (art === 'kurve') {
    const V = 150, R = 240, W = 3.5, L1 = 520, psi0 = h - side * W / 2, mx = M.x + Math.cos(h) * side * -120, mz = M.z - Math.sin(h) * side * -120;
    // Scheitel des Bogens bei (mx, mz), dort Flugrichtung h
    const x1 = mx - side * R * (Math.cos(psi0) - Math.cos(h)), z1 = mz - side * R * (Math.sin(h) - Math.sin(psi0)), y0 = sockel(ph, mx, mz, dx, dz, 300) + 46, La = R * W, psi1 = psi0 + side * W, x2 = x1 + side * R * (Math.cos(psi0) - Math.cos(psi1)), z2 = z1 + side * R * (Math.sin(psi1) - Math.sin(psi0));
    P.dur = (L1 + La + 800) / V; P.mitte = { x: mx, y: y0, z: mz };
    P.pos = (t, o) => { const s = V * t - L1; if (s < 0) { o.x = x1 + Math.sin(psi0) * s; o.z = z1 + Math.cos(psi0) * s; o.y = y0 - s * .06; } else if (s < La) { const p = psi0 + side * s / R; o.x = x1 + side * R * (Math.cos(psi0) - Math.cos(p)); o.z = z1 + side * R * (Math.sin(p) - Math.sin(psi0)); o.y = y0 + Math.sin(s / La * Math.PI) * 14; } else { const u = s - La; o.x = x2 + Math.sin(psi1) * u; o.z = z2 + Math.cos(psi1) * u; o.y = y0 + (u < 300 ? u * u * .0008 : 72 + (u - 300) * .48); } return o; };
    P.ab = t => { const s = V * t - L1; return s < -40 ? .3 : s < La ? 1 : .75; };
  } else {
    const V = 150, tx = flag.x, tz = flag.z, ty = ph.height(tx, tz), hoch = Math.max(ty, sockel(ph, tx, tz, dx, dz, 260) - 40);
    const hoehe = a => a < -900 ? 200 : a < -300 ? (() => { const u = (a + 900) / 600, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * 200 + (-2 * u3 + 3 * u2) * 98 + (u3 - u2) * 600 * -.27; })() : (() => { const d = a + 300; return d < 460 ? 98 - .27 * d + .00088 * d * d : 160 + (d - 460) * .54; })();
    P.dur = 2100 / V; P.mitte = { x: tx, y: ty, z: tz }; P.along = t => -1200 + V * t;
    P.pos = (t, o) => { const a = P.along(t); o.x = tx + dx * a; o.z = tz + dz * a; o.y = hoch + hoehe(a); return o; };
    P.ab = t => P.along(t) > -270 ? 1 : .15; P.roll = t => side * TAU * smooth(330, 660, P.along(t));
    const rel = (-300 + 1200) / V; for (let i = 0; i < 4; i++) P.events.push({ t: rel + i * .14, bombe: i, x: tx + dx * (i - 1.5) * 8 + (rnd() - .5) * 7, z: tz + dz * (i - 1.5) * 8 + (rnd() - .5) * 7 });
    P.einschlag = rel + 2;
  }
  P.pos = ueberGrund(ph, P.pos, P.dur); return P;
}
// Weiche Anhebung ueber Berge: noetiger Zuschlag je Viertelsekunde, verbreitert und geglaettet
function ueberGrund(ph, pos, dur) {
  const n = Math.ceil(dur * 4) + 1, o = { x: 0, y: 0, z: 0 }, d = Array.from({ length: n }, (_, i) => { pos(i / 4, o); return Math.max(0, ph.height(clamp(o.x, -510, 510), clamp(o.z, -510, 510)) + 34 - o.y); });
  const breit = d.map((_, i) => Math.max(...d.slice(Math.max(0, i - 5), i + 6))), glatt = breit.map((_, i) => { const a = breit.slice(Math.max(0, i - 5), i + 6); return a.reduce((s, v) => s + v, 0) / a.length; });
  return (t, out) => { pos(t, out); const k = clamp(t * 4, 0, n - 1.001), i = k | 0; out.y += glatt[i] + (glatt[i + 1] - glatt[i]) * (k - i); return out; };
}

export class Jets {
  constructor(scene = null, model = null, air = null, rnd = Math.random) { Object.assign(this, { scene, model, air, rnd }); this.pool = []; this.list = []; this.bomben = []; this.g = null; this.n = 0; }
  reset(g) { for (const j of this.list) this.weg(j); this.list.length = 0; this.bomben.length = 0; this.zeigeBomben(); this.stopSound(); this.g = g; this.n = 0; this.next = (g?.time || 0) + 16 + this.rnd() * 10; this.team = this.rnd() < .5 ? 'kestrel' : 'garde'; }
  // Sofort ausloesen (Tests): 'nachbrenner' | 'kurve' | 'schlag'
  ruf(art, team, mitte) { const g = this.g; if (!g) return null; const t = team || (art === 'schlag' && !ziel(g, g.me?.team || 'kestrel') && ziel(g, ANDERE[g.me?.team || 'kestrel']) ? ANDERE[g.me?.team || 'kestrel'] : g.me?.team || 'kestrel'); return this.start(art, t, mitte); }
  start(art, team, mitte) {
    const g = this.g, P = plan(art, g, team, this.rnd, mitte), j = { P, t: 0, team, id: ++this.n, p: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion(), last: 1, ev: 0, ab: 0, fwd: new THREE.Vector3(0, 0, -1) };
    j.by = { team, name: 'Habicht', bot: true, isMe: false, alive: false, k: 0, d: 0, score: 0, p: { x: 0, y: 0, z: 0 }, habicht: true }; this.list.push(j); this.flug(j, 0); if (this.model) j.o = this.nimm(team);
    if (art === 'schlag') { const uns = g.me?.team === team, T = g.data.map.teams[team].name; g.ui.toast(uns ? `Eigener Luftschlag auf ${P.flag.name}: Abstand halten!` : `Luftschlag der ${T} auf ${P.flag.name}: in Deckung!`, 'warn'); g.sfx('radio_squelch', null, .8); }
    return j;
  }
  // Lage aus der Bahn: Beschleunigung bestimmt Schraeglage und g-Last
  flug(j, dt) {
    const P = j.P, t = j.t, h = .08, a = P.pos(t - h, _a), b = P.pos(t, j.p), c = P.pos(t + h, _c);
    j.v.set((c.x - a.x) / (2 * h), (c.y - a.y) / (2 * h), (c.z - a.z) / (2 * h)); _acc.set((c.x - 2 * b.x + a.x) / (h * h), (c.y - 2 * b.y + a.y) / (h * h), (c.z - 2 * b.z + a.z) / (h * h)).clampLength(0, 95);
    j.a.lerp(_acc, dt ? 1 - Math.exp(-5 * dt) : 1); j.last = Math.hypot(j.a.x, j.a.y + G, j.a.z) / G; j.fwd.copy(j.v).normalize();
    _up.set(j.a.x, j.a.y + G * 1.2, j.a.z); _up.addScaledVector(j.fwd, -_up.dot(j.fwd)).normalize(); j.up.lerp(_up, dt ? 1 - Math.exp(-6 * dt) : 1).normalize();
    _up.copy(j.up).addScaledVector(j.fwd, -j.up.dot(j.fwd)).normalize(); const roll = P.roll(t); if (roll) _up.applyAxisAngle(j.fwd, roll);
    _r.crossVectors(j.fwd, _up).normalize(); _up.crossVectors(_r, j.fwd); j.q.setFromRotationMatrix(_m.makeBasis(_r, _up, _z.copy(j.fwd).negate())); j.ab += (P.ab(t) - j.ab) * (dt ? 1 - Math.exp(-4 * dt) : 1);
  }
  plane(g) {
    const art = this.ereignisse === 0 ? 'nachbrenner' : null; let team = this.team = ANDERE[this.team], a = art;
    if (!a) { const zk = ziel(g, team), zg = ziel(g, ANDERE[team]); if ((zk || zg) && this.rnd() < .55) { a = 'schlag'; if (!zk) team = ANDERE[team]; } else a = this.rnd() < .55 ? 'kurve' : 'nachbrenner'; }
    return this.start(a, team);
  }
  update(dt, g) {
    if (g !== this.g) { this.reset(g); this.ereignisse = 0; }
    // Mehrspieler: Jets werden noch nicht uebertragen, sonst traefen Mitspieler Bomben eines unsichtbaren Jets
    if (g.gast || g.netz?.gaeste?.size) { if (this.list.length || this.bomben.length) this.reset(g); return; }
    if (!g.over && g.time >= this.next) { this.plane(g); this.ereignisse++; this.next = g.time + PAUSE[0] + this.rnd() * (PAUSE[1] - PAUSE[0]); }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const j = this.list[i]; j.t += dt; if (j.t >= j.P.dur) { this.weg(j); this.list.splice(i, 1); continue; }
      this.flug(j, dt); const E = j.P.events; while (j.ev < E.length && j.t >= E[j.ev].t) this.abwurf(j, E[j.ev++]);
      this.zeige(j, dt, g);
    }
    for (let i = this.bomben.length - 1; i >= 0; i--) if (this.faellt(this.bomben[i], dt, g)) this.bomben.splice(i, 1);
    if (!this.heiss) this.zeigeBomben();
    if (this.loops?.size && g.time - this.hoerT > .3) this.stopSound();
  }
  // Bombe so werfen, dass sie nach tf Sekunden am Zielpunkt ankommt
  abwurf(j, e) {
    const g = this.g, o = this.ort(j, _o, e.bombe % 2 ? 2.35 : -2.35, -.62, 2.35), tf = 2, y = g.ph.height(e.x, e.z);
    const b = { x: o.x, y: o.y, z: o.z, vx: (e.x - o.x) / tf, vy: (y - o.y + .5 * G * tf * tf) / tf, vz: (e.z - o.z) / tf, t: 0, tf, by: j.by };
    if (j.o && e.bombe >= 2) j.o.uWeg.value[e.bombe % 2 ? 'y' : 'x'] = 1;
    this.bomben.push(b); if (e.bombe === 0) g.sfx('bomb_fall', { x: e.x, y: y + 20, z: e.z }, 1, 45);
  }
  faellt(b, dt, g) {
    b.t += dt; const ox = b.x, oy = b.y, oz = b.z; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const sx = b.x - ox, sy = b.y - oy, sz = b.z - oz, l = Math.hypot(sx, sy, sz) || 1e-4, hit = g.ph.ray(ox, oy, oz, sx / l, sy / l, sz / l, l);
    if (!hit && b.t < b.tf + .25 && b.y > g.ph.height(b.x, b.z)) return false;
    const x = hit ? hit.x : b.x, z = hit ? hit.z : b.z, y = Math.max(hit ? hit.y : b.y, g.ph.height(x, z)) + .3;
    if (!g.over) { Object.assign(b.by.p, { x, y, z }); g.fx.explosion(x, y, z, 1.5); g.sfx('explosion_big', { x, y, z }, 1.2, 14); g.shakeAt({ x, y, z }, 1.4); g.blast(x, y, z, 13, 125, b.by, 'Habicht-Bombe'); }
    return true;
  }
  // --- Darstellung ---
  nimm(team) {
    let o = this.pool.find(q => q.team === team && !q.belegt); if (!o) this.pool.push(o = this.baue(team)); o.belegt = true; o.root.visible = true; o.uWeg.value.set(0, 0); return o;
  }
  // Modellteile zu einem Netz je Sorte vereinen: deckend (Material als Vertex-Kennung), Glas, Bombe
  netze() {
    if (this.geo) return this.geo; const S = this.model.scene, teile = { fest: [], glas: [], bombe: [] }; S.updateMatrixWorld(true);
    S.traverse(x => { if (!x.isMesh) return; let last = 0, p = x; for (; p && p !== S; p = p.parent) if (p.name === 'store_L') last = 1; else if (p.name === 'store_R') last = 2; const art = x.material.name; if (art === 'glass') teile.glas.push([x, 0, 0]); else { teile.fest.push([x, SORTE[art] ?? 3, last]); if (last === 1) teile.bombe.push([x, SORTE[art] ?? 3, 0, x.parent.matrixWorld.clone().invert()]); } });
    const eins = L => {
      let nv = 0, ni = 0; for (const [x] of L) { nv += x.geometry.attributes.position.count; ni += x.geometry.index ? x.geometry.index.count : x.geometry.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 4), mid = new Float32Array(nv * 2), idx = new Uint32Array(ni), v = new THREE.Vector3(), n3 = new THREE.Matrix3(); let kv = 0, ki = 0;
      for (const [x, sorte, last, basis] of L) {
        const g = x.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, M = basis ? basis.clone().multiply(x.matrixWorld) : x.matrixWorld; n3.getNormalMatrix(M);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (kv + i) * 3); v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize().toArray(nor, (kv + i) * 3); col.set(C ? [C.getX(i), C.getY(i), C.getZ(i), 1] : [1, 0, 0, 1], (kv + i) * 4); mid[(kv + i) * 2] = sorte; mid[(kv + i) * 2 + 1] = last; }
        const I = g.index; for (let i = 0; i < (I ? I.count : P.count); i++) idx[ki++] = kv + (I ? I.getX(i) : i); kv += P.count;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('mid', new THREE.BufferAttribute(mid, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
    };
    return this.geo = { fest: eins(teile.fest), glas: eins(teile.glas), bombe: eins(teile.bombe) };
  }
  material(team, uAb, uWeg) {
    const C = LACK[team], m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, c = attribute('color', 'vec4'), id = attribute('mid', 'vec2'), ist = k => saturate(float(1).sub(id.x.sub(k).abs().mul(2)));
    const n = mx_noise_float(p.mul(vec3(.62, .5, .36)).add(team === 'garde' ? 7 : 0)), fleck = smoothstep(.04, .07, n), zelle = p.mul(vec3(2.1, 2.6, 1.1)).floor(), h = fract(dot(zelle, vec3(.1031, .1137, .1371)).sin().mul(437.5)), fuge = smoothstep(.474, .492, fract(p.z.mul(1.1)).sub(.5).abs()).mul(.3), dreck = mx_noise_float(p.mul(vec3(5, 4, .7))).mul(.5).add(.5);
    let lack = mix(vec3(...C.a), vec3(...C.b), fleck).mul(h.mul(.14).add(.93)).mul(dreck.mul(.18).add(.9)).mul(fuge.oneMinus()); lack = mix(lack, lack.mul(1.28).add(.02), smoothstep(.35, .8, normalLocal.y.negate())); lack = mix(lack, vec3(.3, .3, .29), smoothstep(.75, 1, c.g).mul(.3));
    // 0 Lack, 1 dunkler Lack, 2 Kanonenmetall, 3 Metall, 4 Cockpit, 5 Stoff, 6 Parteifarbe, 7 Licht, 8 Duesenglut
    const col = lack.mul(ist(0)).add(vec3(.055, .055, .052).mul(ist(1))).add(vec3(.04, .042, .047).mul(ist(2))).add(vec3(.3, .29, .28).mul(ist(3))).add(vec3(.07, .07, .065).mul(ist(4))).add(vec3(.06, .06, .046).mul(ist(5))).add(vec3(...C.k).mul(ist(6))).add(vec3(.8, .77, .66).mul(ist(7))).add(vec3(.05, .02, .015).mul(ist(8)));
    m.colorNode = col.mul(c.r.mul(.55).add(.45)); m.roughnessNode = dreck.mul(.18).add(.34).add(fuge.mul(.3)).add(ist(4).add(ist(5)).mul(.35)); m.metalnessNode = ist(0).mul(.35).add(ist(2).mul(.8)).add(ist(3)).add(ist(1).mul(.15)); m.aoNode = c.r;
    m.emissiveNode = vec3(7, 2.3, .5).mul(uAb).mul(time.mul(61).sin().mul(.1).add(1)).add(vec3(.35, .04, .01)).mul(ist(8)).add(vec3(...C.k).mul(.12).mul(ist(6))).add(vec3(.8, .77, .66).mul(.8).mul(ist(7)));
    // abgeworfene Bomben klappen zu einem Punkt zusammen
    if (uWeg) m.positionNode = positionLocal.mul(float(1).sub(saturate(float(1).sub(id.y.sub(1).abs().mul(2))).mul(uWeg.x)).sub(saturate(float(1).sub(id.y.sub(2).abs().mul(2))).mul(uWeg.y)));
    return m;
  }
  baue(team) {
    const G3 = this.netze(), root = new THREE.Group(), o = { team, root, uAb: uniform(0), uKegel: uniform(0), uWeg: uniform(new THREE.Vector2()) }; root.name = 'jet';
    const fest = new THREE.Mesh(G3.fest, this.material(team, o.uAb, o.uWeg)); fest.castShadow = fest.receiveShadow = true; const glas = new THREE.Mesh(G3.glas, modelMat('glass', team)); o.netz = [fest, glas];
    o.kegel = this.kegel(o.uKegel); root.add(fest, glas, o.kegel); this.scene.add(root);
    if (!this.bombenNetz) { this.bombenNetz = new THREE.InstancedMesh(G3.bombe, this.material(team, float(0), null), 12); this.bombenNetz.count = 0; this.bombenNetz.frustumCulled = false; this.bombenNetz.castShadow = true; this.bombenNetz.name = 'jet'; this.bombenNetz.visible = false; this.scene.add(this.bombenNetz); }
    return o;
  }
  // Beim Laden je Partei einen Jet zeichnen (ohne Sichtpruefung), damit kein Shader erst im Gefecht uebersetzt wird
  warm(an = true) {
    if (!this.model) return; this.heiss = an; const L = ['kestrel', 'garde'].map(t => this.pool.find(q => q.team === t) || this.pool[this.pool.push(this.baue(t)) - 1]);
    for (const o of L) { o.root.visible = an; o.root.position.set(0, -80, 0); o.kegel.visible = an; for (const m of [...o.netz, o.kegel]) m.frustumCulled = !an; o.belegt = false; }
    this.bombenNetz.setMatrixAt(0, _m.makeScale(0, 0, 0)); this.bombenNetz.count = an ? 1 : 0; this.bombenNetz.visible = an; this.bombenNetz.instanceMatrix.needsUpdate = true;
  }
  zeigeBomben() {
    const N = this.bombenNetz; if (!N) return; let n = 0; for (const b of this.bomben) { if (n >= 12) break; _q.setFromUnitVectors(_fw, _z.set(b.vx, b.vy, b.vz).normalize()); N.setMatrixAt(n++, _m.compose(_o.set(b.x, b.y, b.z), _q, _eins)); } N.count = n; N.visible = n > 0; N.instanceMatrix.needsUpdate = true;
  }
  // Kondensationskegel beim schnellen tiefen Ueberflug
  kegel(k) {
    const g = new THREE.CylinderGeometry(2.3, 5.4, 4.2, 40, 6, true).rotateX(-Math.PI / 2).translate(0, 0, 2.1), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const p = positionGeometry, s = p.z.div(4.2), w = p.xy.normalize(), flow = mx_noise_float(vec3(w.mul(3.2), p.z.mul(.9).sub(time.mul(23)))).mul(.5).add(.5), fein = mx_noise_float(vec3(w.mul(9), p.z.mul(2.4).sub(time.mul(41)))).mul(.5).add(.5);
    const rand = dot(normalize(cameraPosition.sub(positionWorld)), normalWorld).abs().oneMinus();
    m.colorNode = vec3(.92, .93, .95); m.opacityNode = smoothstep(0, .16, s).mul(smoothstep(1, .3, s)).mul(flow.mul(.8).add(fein.mul(.45))).mul(rand.mul(.8).add(.25)).mul(k);
    const mesh = new THREE.Mesh(g, effekt(m)); mesh.renderOrder = 12; mesh.name = 'wirbel'; mesh.visible = false; return mesh;
  }
  weg(j) { if (j.o) { j.o.root.visible = false; j.o.belegt = false; } }
  // Modellpunkt (Duese, Fluegelspitze, Aufhaengung; wie in tools/blender/habicht.py) in Weltkoordinaten
  ort(j, o, x, y, z) { return o.set(x, y, z).applyQuaternion(j.q).add(j.p); }
  zeige(j, dt, g) {
    if (!j.o) return; const o = j.o, air = this.air; o.root.position.copy(j.p); o.root.quaternion.copy(j.q); o.uAb.value = j.ab;
    const s = j.P.along?.(j.t), k = j.P.art === 'nachbrenner' && air?.on.wirbel ? Math.exp(-(((s + 10) / 125) ** 2)) : 0; o.uKegel.value = k * .9; o.kegel.visible = k > .04; o.kegel.scale.setScalar(.75 + .35 * k);
    if (!air) return; const f = j.fwd;
    for (const i of [0, 1]) { const p = this.ort(j, _o, i ? .6 : -.6, -.06, 7.08), ab = j.ab; air.plume(p.x, p.y, p.z, -f.x, -f.y, -f.z, .36 + .07 * ab, 3 + 9.5 * ab, .22 + 1.05 * ab, j.id * 7 + i * 2.3, smooth(.3, .85, ab)); }
    const stark = smooth(2.1, 4.6, j.last), v = j.v.length();
    for (const i of [0, 1]) { const p = this.ort(j, _o, i ? 5.24 : -5.24, -.21, 4.55); air.wirbel(j.id + (i ? 'R' : 'L'), p.x, p.y, p.z, stark, v, { life: 2.2, w0: .1, w1: 1.15, swirl: .5, strands: 2 }); }
  }
  // --- Klang: Turbine und Nachbrenner je Jet, Doppler aus der Geschwindigkeit ---
  sound(A) {
    const L = this.loops ||= new Map(); this.hoerT = this.g?.time || 0;
    for (const j of this.list) { let l = L.get(j); if (!l) L.set(j, l = { a: A.loop('jet_loop', { pos: j.p, vol: 0 }), b: A.loop('jet_burner_loop', { pos: j.p, vol: 0 }) }); const rand = smooth(0, 1.2, j.t) * smooth(0, 1.2, j.P.dur - j.t); l.a.set({ pos: j.p, vel: j.v, vol: rand, rate: .92 + j.ab * .14 }); l.b.set({ pos: j.p, vel: j.v, vol: rand * j.ab, rate: 1 }); }
    for (const [j, l] of L) if (!this.list.includes(j)) { l.a.stop(.8); l.b.stop(.5); L.delete(j); }
  }
  stopSound() { if (!this.loops) return; for (const l of this.loops.values()) { l.a.stop(.3); l.b.stop(.3); } this.loops.clear(); }
}
const _a = new THREE.Vector3(), _c = new THREE.Vector3(), _acc = new THREE.Vector3(), _up = new THREE.Vector3(), _r = new THREE.Vector3(), _z = new THREE.Vector3(), _o = new THREE.Vector3(), _m = new THREE.Matrix4(), _fw = new THREE.Vector3(0, 0, -1), _q = new THREE.Quaternion(), _eins = new THREE.Vector3(1, 1, 1);
