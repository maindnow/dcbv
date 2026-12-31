// Lichtstrahlen im Dunst (Dämmerungsstrahlen), Kontaktschatten und automatische Belichtung als Bildschritte.
import * as THREE from 'three/webgpu';
import { Fn, Loop, If, float, int, vec2, vec3, vec4, uv, uniform, texture, passTexture, context, exp, mix, smoothstep, saturate, dot, max, normalize, step, luminance, log, clamp, interleavedGradientNoise, screenCoordinate, lightShadowMatrix, getViewPosition, getScreenPosition } from 'three/tsl';

const quad = new THREE.QuadMesh(), gr = new THREE.Vector2(); let merk;
// Gemeinsamer Rahmen: eigenes kleines Ziel, einmal je Bild gerechnet. Der Shader entsteht erst nach dem ersten Szenenbild, dann gibt es auch die Schattenkarten.
class Schritt extends THREE.Node {
  static get type() { return 'DcbvSchritt'; }
  constructor(name, camera, masse, opt = {}) {
    super('vec4'); this.name = name; this.camera = camera; this.masse = masse; this.updateBeforeType = THREE.NodeUpdateType.FRAME; this.ziel = new THREE.RenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType, ...opt }); this.ziel.texture.name = name; this.mat = new THREE.NodeMaterial(); this.mat.name = name; this.tex = passTexture(this, this.ziel.texture);
    this.P = uniform(new THREE.Matrix4()); this.Pi = uniform(new THREE.Matrix4()); this.V = uniform(new THREE.Matrix4()); this.W = uniform(new THREE.Matrix4()); this.auge = uniform(new THREE.Vector3());
  }
  getTextureNode() { return this.tex; }
  vor() { }
  updateBefore(frame) { const r = frame.renderer, c = this.camera, g = r.getDrawingBufferSize(gr), [w, h] = this.masse(g.x, g.y); this.P.value.copy(c.projectionMatrix); this.Pi.value.copy(c.projectionMatrixInverse); this.V.value.copy(c.matrixWorldInverse); this.W.value.copy(c.matrixWorld); this.auge.value.setFromMatrixPosition(c.matrixWorld); this.ziel.setSize(w, h); this.vor(frame); merk = THREE.RendererUtils.resetRendererState(r, merk); quad.material = this.mat; quad.name = this.name; r.setRenderTarget(this.ziel); quad.render(r); THREE.RendererUtils.restoreRendererState(r, merk); }
  setup(b) { this.mat.contextNode = context(b.getSharedContext()); this.mat.fragmentNode = this.shader(); this.mat.needsUpdate = true; return this.tex; }
  dispose() { super.dispose(); this.ziel.dispose(); this.mat.dispose(); }
}
const rausch = u => interleavedGradientNoise(screenCoordinate.xy.add(u.mul(5.588238)));
// Sonnensicht in der Luft: äusserste Kaskade, dahinter Lichtfeld, Tafelberge überall
function sonneBei(sky, p) {
  const l = sky.kaskaden.letzte, c = lightShadowMatrix(l).mul(vec4(p, 1)).xyz.toVar(), rand = max(c.x.sub(.5).abs(), c.y.sub(.5).abs()).mul(2), nah = texture(l.shadow.map.depthTexture, vec2(c.x, c.y.oneMinus())).compare(c.z.sub(.0004)), S = sky.strahl;
  return mix(nah, smoothstep(-.8, .8, p.y.sub(S.feld(p, 0).r)), step(.97, rand)).mul(smoothstep(-2.5, 2.5, p.y.sub(S.feld(p, 1).r).add(1)));
}
// Marsch durch den Dunst in halber Auflösung. x: fehlendes Licht der Luft (m), y: Staubanteil, z: Entfernung für das kantentreue Vergrössern
class Strahlen extends Schritt {
  constructor(depth, camera, sky, n) { super('Lichtstrahlen', camera, (w, h) => [Math.ceil(w / 2), Math.ceil(h / 2)]); Object.assign(this, { depth, sky, n }); }
  shader() {
    const { sky, n } = this, S = sky.strahl; return Fn(() => {
      const d = this.depth.sample(uv()).r, v = getViewPosition(uv(), d, this.Pi).toVar(), weit = v.length().toVar(), len = weit.min(620).toVar(), dir = this.W.mul(vec4(v.div(weit), 0)).xyz.toVar(), o = vec3(0).toVar(), r = rausch(sky.kaskaden.uBild).toVar(), dick = S.ext.y.add(S.d * .6);
      Loop({ start: int(0), end: int(n), type: 'int', condition: '<' }, ({ i }) => {
        const x = float(i).add(r).div(n).toVar(), t = x.mul(x).mul(len).toVar(), dt = x.mul(len).mul(2 / n), p = this.auge.add(dir.mul(t)).toVar(), hell = sonneBei(sky, p).toVar(), T = exp(t.mul(dick).negate()).mul(dt).toVar(), hh = p.y.sub(14).max(-6);
        o.addAssign(vec3(hell.sub(1).mul(T), hell.sub(1).mul(exp(hh.mul(-S.h)).mul(S.d)).add(hell.sub(.74).mul(exp(hh.mul(-.035)).mul(S.extra)).mul(exp(t.mul(-.004)))).mul(T), 0));
      });
      return vec4(o.x, o.y, weit, 1);
    })();
  }
  // Kantentreu vergrössern und als Licht über das Bild legen
  auf(farbe) {
    const { sky } = this, S = sky.strahl; return Fn(() => {
      const d = this.depth.sample(uv()).r, v = getViewPosition(uv(), d, this.Pi).toVar(), weit = v.length().toVar(), c = dot(this.W.mul(vec4(v.div(weit), 0)).xyz, sky.uSun).clamp(-1, 1).toVar(), px = vec2(1).div(vec2(this.tex.size(0))), s = vec2(0).toVar(), g = float(1e-4).toVar();
      for (const [x, y, w] of [[0, 0, 4], [1.2, .3, 2], [-1.2, -.3, 2], [.3, 1.2, 2], [-.3, -1.2, 2], [1.6, 1.6, 1], [-1.6, 1.6, 1], [1.6, -1.6, 1], [-1.6, -1.6, 1]]) { const q = this.tex.sample(uv().add(px.mul(vec2(x, y)))).toVar(), k = float(w).div(q.z.sub(weit).abs().div(weit).mul(24).add(1)).toVar(); s.addAssign(q.xy.mul(k)); g.addAssign(k); }
      s.divAssign(g); return vec4(farbe.rgb.add(S.luft(c).mul(s.x)).add(S.staub(c).mul(s.y)).max(farbe.rgb.mul(.45)), farbe.a);
    })();
  }
}
// Kurze Schatten im Bildraum: Kiesel, Fusspunkte, Waffenteile. Dunkelt nur den Sonnenanteil ab.
class Kontakt extends Schritt {
  constructor(depth, normal, camera, sky) { super('Kontaktschatten', camera, (w, h) => [w, h], { type: THREE.UnsignedByteType }); Object.assign(this, { depth, normal, sky }); }
  shader() {
    const { sky } = this, lum = a => a[0] * .2126 + a[1] * .7152 + a[2] * .0722, L = lum(sky.dir), U = lum(sky.Eh) * sky.look.fuell + .25 * lum(sky.boden) * Math.PI, N = 9; return Fn(() => {
      const d = this.depth.sample(uv()).r.toVar(), o = float(1).toVar(), v = getViewPosition(uv(), d, this.Pi).toVar(), z = v.z.negate().toVar(), sv = this.V.mul(vec4(sky.uSun, 0)).xyz.normalize().toVar(), n = this.normal(uv()).toVar(), nl = dot(n, sv).toVar(), flach = dot(n, v.div(z)).abs().max(.06).toVar();
      If(z.lessThan(70).and(nl.greaterThan(.02)), () => {
        const l = z.mul(.022).add(.16).toVar(), r = rausch(sky.kaskaden.uBild).toVar(), a = float(0).toVar(), rau = z.mul(.0016).div(flach).add(.004).toVar(), st = v.add(n.mul(z.mul(.0016).add(.004))).toVar(); /* flacher Blick: ein Bildpunkt überspannt viel Tiefe, darum mehr Spielraum */
        Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => { const q = st.add(sv.mul(l.mul(float(i).add(r).div(N)))).toVar(), w = getScreenPosition(q, this.P).toVar(), h = getViewPosition(w, this.depth.sample(w).r, this.Pi).z.sub(q.z).toVar(); a.assign(max(a, step(rau, h).mul(step(h, l.mul(.55).add(.03))).mul(float(i).div(N).oneMinus().mul(.7).add(.3)))); });
        const p = this.W.mul(vec4(v, 1)).xyz, an = nl.mul(L).div(nl.mul(L).add(U)); o.assign(a.mul(an).mul(sonneBei(sky, p.add(sky.uSun.mul(.12)))).mul(smoothstep(70, 35, z)).mul(.9).oneMinus());
      }); return vec4(o, o, o, 1);
    })();
  }
}
// Automatische Belichtung: 96 Messpunkte, Mittel der Helligkeitsstufen, träge Anpassung wie das Auge
class Belichtung extends Schritt {
  constructor(farbe, camera, o) { super('Belichtung', camera, () => [1, 1]); this.farbe = farbe; this.o = o; this.alt = this.ziel.clone(); this.altN = texture(this.alt.texture); this.neu = uniform(1); this.dt = uniform(.016); this.uhr = 0; }
  vor(frame) { const a = this.alt; this.alt = this.ziel; this.ziel = a; a.setSize(1, 1); this.altN.value = this.alt.texture; this.tex.value = a.texture; const n = performance.now(); this.neu.value = this.bild ? 0 : 1; this.bild = (this.bild || 0) + 1; this.dt.value = Math.min(.25, Math.max(.001, (n - this.uhr) / 1000)); this.uhr = n; void frame; }
  shader() {
    const { o } = this; return Fn(() => {
      const s = float(0).toVar(), g = float(0).toVar(); Loop({ start: int(0), end: int(96), type: 'int', condition: '<' }, ({ i }) => { const p = vec2(float(i.mod(12)).add(.5).div(12), float(i.div(12)).add(.5).div(8)).toVar(), m = p.sub(.5).length(), w = smoothstep(.75, .1, m).mul(.8).add(.2); s.addAssign(log(clamp(luminance(this.farbe.sample(p).rgb), .003, 6)).mul(w)); g.addAssign(w); });
      const m = exp(s.div(g)), z = clamp(float(o.ziel).mul(Math.pow(.5, o.kraft - 1)).div(m.pow(o.kraft)), o.min, o.max).toVar(), a = this.altN.sample(vec2(.5)).r.toVar(), v = z.lessThan(a).select(float(2.6), float(1.3)); return vec4(vec3(mix(mix(a, z, exp(this.dt.mul(v).negate()).oneMinus()), z, this.neu)), 1);
    })();
  }
  dispose() { super.dispose(); this.alt.dispose(); }
}
export const strahlen = (depth, camera, sky, n) => new Strahlen(depth, camera, sky, n);
export const kontakt = (depth, normal, camera, sky) => new Kontakt(depth, normal, camera, sky);
export const belichtung = (farbe, camera, o) => new Belichtung(farbe, camera, o);
