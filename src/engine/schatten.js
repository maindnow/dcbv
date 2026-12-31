// Schattenkaskaden: ineinanderliegende Karten um die Kamera, auf ganze Texel gerastet (kein Flimmern beim Drehen).
// Die Auswahl läuft über die Lage in der Karte, nicht über die Tiefe. Übergang verrauscht, die Bildglättung macht ihn unsichtbar.
import * as THREE from 'three/webgpu';
import { Fn, If, float, vec2, vec3, vec4, uniform, texture, shadow, lightShadowMatrix, positionWorld, normalWorldGeometry, screenCoordinate, interleavedGradientNoise, vogelDiskSample, max, mix, smoothstep, saturate, abs } from 'three/tsl';
import { aus } from './aus.js';
import { SCHATTEN } from './fern.js';

const TIEFE = 700;
class Quelle extends THREE.Object3D { constructor() { super(); this.target = new THREE.Object3D(); this.castShadow = true; } }
export class Kaskaden extends THREE.ShadowBaseNode {
  static get type() { return 'Kaskaden'; }
  constructor(light, scene, sun, q, fern) {
    super(light); const n = aus('kaskaden') ? 1 : Math.max(1, q.casc ?? 1), F = q.shadowR, R = n === 1 ? [F] : n === 2 ? [F * .24, F * 1.1] : [F * .15, F * .5, F * 1.75], G = n === 1 ? [q.shadow] : n === 2 ? [q.shadow / 2, q.shadow] : R.map(() => q.shadow / 2);
    this.R = R; this.sun = sun; this.fern = fern; this.takt = n === 1 ? [q.terrain === 0 ? 2 : 1] : n === 2 ? [1, 2] : [1, 2, 3]; this.bild = 0; this.uBild = uniform(0); this.dreh = !!q.taa; this.vorn = new THREE.Vector3(); this.mitte = new THREE.Vector3(); this.quer = new THREE.Vector3(0, 1, 0).cross(sun).normalize(); this.hoch = sun.clone().cross(this.quer).normalize();
    this.L = R.map((r, i) => { const l = new Quelle(), S = light.shadow.clone(), t = 2 * r / G[i]; S.mapSize.set(G[i], G[i]); Object.assign(S.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: TIEFE }); S.camera.layers.enable(SCHATTEN); S.camera.updateProjectionMatrix(); S.bias = -(t * .7 + .008) / TIEFE; S.normalBias = Math.max(.012, t * 1.2); S.radius = q.soft; if (q.soft) S.filterNode = n > 2 ? halbschatten(this, r, i) : scheibe(this, S, G[i]); S.autoUpdate = false; S.needsUpdate = true; l.shadow = S; l.name = 'Kaskade ' + i; scene.add(l, l.target); return l; });
    this.N = this.L.map(l => shadow(l, l.shadow));
  }
  get letzte() { return this.L[this.L.length - 1]; }
  follow(cam) {
    const { vorn: f, mitte: c } = this; cam.getWorldDirection(f); f.y = 0; f.normalize(); this.bild++; if (this.dreh) this.uBild.value = this.bild % 16;
    this.L.forEach((l, i) => { const R = this.R[i], S = l.shadow, t = 2 * R / S.mapSize.x; c.copy(cam.position).addScaledVector(f, R * (i < 2 && this.L.length > 1 || this.L.length === 1 ? .5 : .3)); const a = Math.round(c.dot(this.quer) / t) * t, b = Math.round(c.dot(this.hoch) / t) * t, e = Math.round(c.dot(this.sun)); const weit = Math.hypot(a - (l.a ?? 1e9), b - (l.b ?? 1e9)) > R * .12; if (!weit && (this.bild + i) % this.takt[i]) return;
      l.a = a; l.b = b; c.set(0, 0, 0).addScaledVector(this.quer, a).addScaledVector(this.hoch, b).addScaledVector(this.sun, e); l.target.position.copy(c); l.position.copy(c).addScaledVector(this.sun, TIEFE / 2); l.target.updateMatrixWorld(); l.updateMatrixWorld(); S.needsUpdate = true; });
  }
  setup(builder) {
    const n = this.N.length;
    return Fn(() => {
      this.setupShadowPosition(builder); const p = positionWorld, s = float(1).toVar(), rn = n > 1 ? interleavedGradientNoise(screenCoordinate.xy.add(this.uBild.mul(5.588238))).mul(.1).toVar() : float(0);
      const rand = i => { const k = lightShadowMatrix(this.L[i]).mul(vec4(p, 1)).xy.sub(.5).abs(); return max(k.x, k.y).mul(2); };
      const letzt = rand(n - 1).toVar(), rest = i => { if (i === n - 1) { s.assign(float(1)); If(letzt.lessThan(.97), () => { s.assign(this.N[i].x); }); If(letzt.greaterThan(.8), () => { s.assign(mix(s, this.fern.bau(p), smoothstep(.8, .96, letzt))); }); return; } If(rand(i).add(rn).lessThan(.98), () => { s.assign(this.N[i].x); }).Else(() => rest(i + 1)); };
      rest(0); return n > 1 ? s.mul(this.fern.berg(p)) : s;
    })();
  }
  dispose() { for (const l of this.L) { l.shadow.dispose(); l.removeFromParent(); l.target.removeFromParent(); } for (const n of this.N) n.dispose(); super.dispose(); }
}
const probe = (t, uv, z) => texture(t, uv).compare(z), PHI = Math.PI * 2;
// Fünf Proben auf einer je Bild gedrehten Scheibe
const scheibe = (K, S, g) => Fn(({ depthTexture: t, shadowCoord: c }) => { const phi = interleavedGradientNoise(screenCoordinate.xy.add(K.uBild.mul(5.588238))).mul(PHI), r = S.radius / g; let s = float(0); for (let i = 0; i < 5; i++) s = s.add(probe(t, c.xy.add(vogelDiskSample(i, 5, phi).mul(r)), c.z)); return s.mul(.2); });
// Halbschatten wächst mit dem Abstand zum Hindernis: Zwei verschobene Tiefenproben schätzen den Abstand, ohne die Tiefe auszulesen (geht darum auch mit WebGL2)
const halbschatten = (K, R, i) => { const N = i < 2 ? 8 : 5, m = 1 / (2 * R), kl = Math.max(.012, 2.2 * R / 2048); return Fn(({ depthTexture: t, shadowCoord: c }) => {
  const phi = interleavedGradientNoise(screenCoordinate.xy.add(K.uBild.mul(5.588238))).mul(PHI).toVar(); let r = float(kl * 1.6);
  if (i < 2) { const nah = d => probe(t, c.xy.add(vogelDiskSample(1, 3, phi).mul(.12 * m)), c.z.sub(d / TIEFE)).add(probe(t, c.xy.add(vogelDiskSample(2, 3, phi).mul(.12 * m)), c.z.sub(d / TIEFE))).mul(.5).oneMinus(); r = float(kl).add(nah(2).mul(.045)).add(nah(8).mul(.11)); }
  const w = r.mul(m).toVar(); let s = float(0); for (let k = 0; k < N; k++) s = s.add(probe(t, c.xy.add(vogelDiskSample(k, N, phi).mul(w)), c.z)); return s.div(N); }); };
