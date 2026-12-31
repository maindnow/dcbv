import * as THREE from 'three/webgpu';
import { aus } from '../engine/aus.js';
import { vec2, vec3, vec4, float, texture, uniform, positionWorld, positionWorldDirection, cameraPosition, exp2, exp, mix, smoothstep, saturate, dot, max, pow, acos, asin, output, equirectUV, normalize, mx_noise_float, time, reflector, pmremTexture, normalWorldGeometry, normalWorld, vertexStage, Fn } from 'three/tsl';
import { pixels, dataTex, json } from '../engine/assets.js';
import { HALF, N, WATER_Y, OASIS } from './layout.js';
import { Atmosphere, irradiance, wolken } from './atmosphere.js';
import { lichtfeld } from './lichtfeld.js';
import { Kaskaden } from '../engine/schatten.js';

// Stimmungen. env: Grundhelligkeit für Rauch, fuell: Verstärkung des Himmelslichts, elev: Sonnenhöhe, e0: Sonnenstärke über der Lufthülle, mie/g: Dunst und Vorwärtsstreuung, weite: Massstab der Luftperspektive (die Map ist verkleinert),
// hdri: Wolkenbild (abend nutzt die Haufenwolken der Mittagsaufnahme, deren Sonne in derselben Himmelsrichtung steht),
// staub: bodennaher Staub { d: Dichte je m, h: Abnahme je m, tv: Dicke nach oben, alb: Farbe }, volum: zusätzlicher Staub in Lichtstrahlen, wolken: Helligkeit [Sonne, Schatten] oder null
export const LOOKS = {
  mittag: { elev: 48, e0: 6.2, mie: 1.6, g: .78, weite: 4, env: .6, fuell: 1.3, staub: { d: .00010, h: .012, tv: .03, alb: [.95, .88, .76] }, volum: .0012, wolken: [.34, 1.5], expo: 1, grade: { lift: [.0, .001, .004], gain: [1.0, 1.0, .985], sat: 1.06, con: 1.12, kalt: [.94, 1, 1.08], warm: [1.015, 1, .97] }, gust: .25 },
  abend: { hdri: 'mittag', elev: 9.5, e0: 9.6, mie: 2.4, g: .8, weite: 5.5, env: .6, fuell: 1.35, blau: [.88, 1, 1.16], staub: { d: .00016, h: .014, tv: .022, alb: [.97, .88, .74] }, volum: .0042, wolken: [.42, 1.5], expo: 1, grade: { lift: [.0, .002, .008], gain: [1.03, 1.0, .97], sat: 1.14, con: 1.2, kalt: [.89, .99, 1.14], warm: [1.075, 1, .83] }, gust: .2 },
  sturm: { elev: 26, e0: 8, mie: 4, g: .74, weite: 4, env: .7, fuell: 1.1, staub: { d: .0052, h: .006, tv: .9, alb: [.97, .80, .56] }, volum: 0, wolken: null, expo: 1.2, grade: { lift: [.004, .002, .0], gain: [1.03, .99, .93], sat: 1.0, con: 1.1, kalt: [1, 1, 1], warm: [1.02, 1, .96] }, gust: 1 },
};
const V = a => vec3(a[0], a[1], a[2]), PI = Math.PI;
const pR = c => c.mul(c).add(1).mul(3 / (16 * PI)), pM = (c, g) => { const k = 3 / (8 * PI) * (1 - g * g) / (2 + g * g), n = float(1 + g * g).sub(c.mul(2 * g)); return c.mul(c).add(1).mul(k).div(n.mul(n.sqrt())); };
export async function buildSky(scene, renderer, look, H, boxes, q) {
  const K = { ...LOOKS[look] }, info = (await json('assets/hdri/sky.json'))[look], alt = aus('rayleigh'), im = await pixels(`assets/hdri/${alt ? look : K.hdri || look}.webp`);
  const sun = new THREE.Vector3(...info.sun).normalize(); { const a = Math.atan2(sun.z, sun.x), e = K.elev * PI / 180; sun.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); }
  const uSun = uniform(sun), sy = sun.y, D = K.staub, GS = .55;
  // Eine Rechnung für alles: Himmelsfarbe, Sonnenfarbe am Boden, Umgebungslicht und Dunst
  const A = new Atmosphere({ mie: K.mie, g: K.g }), nah = A.near(sy), T = A.view(sy), dir = nah.sun.map(v => v * K.e0 * Math.exp(-D.tv / sy * .55)), Eh = irradiance(T).map(v => v * K.e0), gl = [.46, .335, .215].map((a, i) => a / PI * (dir[i] * sy + Eh[i]));
  const mittel = Eh.map((v, i) => (v / PI + gl[i]) / 2), jS = c => c.map((v, i) => v * D.alb[i]), staubSonne = jS(dir), staubRest = jS(mittel);
  K.power = Math.max(...dir); K.sun = dir.map(v => v / K.power); const m = K.weite / 1000, ext = nah.ext.map(v => v * m), sR = nah.ray.map((v, i) => v * m * dir[i]), sM = nah.mie.map((v, i) => v * m * dir[i]), sV = nah.ray.map((v, i) => (v + nah.mie[i]) * m * nah.multi[i] * K.e0);
  // Quelle je Meter: Luft und Staub, c = Kosinus zur Sonne
  const luft = c => V(sR).mul(pR(c)).add(V(sM).mul(pM(c, K.g))).add(V(sV)), staub = c => V(staubSonne).mul(pM(c, GS)).add(V(staubRest)), dens = uniform(D.d);
  const airColor = s => { const c = float(s); return luft(c).add(staub(c).mul(dens)).div(V(ext).add(dens)); };
  // Himmelstabelle inklusive Staubschleier als Halbfloat-Textur
  const W2 = T.W, H2 = T.H, hf = new Uint16Array(W2 * H2 * 4), F = THREE.DataUtils.toHalfFloat, ph = (c, g) => 3 / (8 * PI) * (1 - g * g) * (1 + c * c) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)), sh = Math.sqrt(1 - sy * sy);
  for (let j = 0; j < H2; j++) { const e = (j / (H2 - 1)) ** 2 * PI / 2, y = Math.sin(e), t = Math.exp(-D.tv / Math.max(y, .035)); for (let i = 0; i < W2; i++) { const k = j * W2 + i, c = Math.cos(i / (W2 - 1) * PI) * Math.cos(e) * sh + y * sy, p = ph(c, GS); for (let b = 0; b < 3; b++) hf[k * 4 + b] = F(T.data[k * 3 + b] * K.e0 * t + (staubSonne[b] * p + staubRest[b]) * (1 - t)); hf[k * 4 + 3] = F(1); } }
  const lut = new THREE.DataTexture(hf, W2, H2, THREE.RGBAFormat, THREE.HalfFloatType); lut.minFilter = lut.magFilter = THREE.LinearFilter; lut.needsUpdate = true;
  const sxz = new THREE.Vector2(sun.x, sun.z).normalize(), luftHimmel = d => { const el = asin(saturate(d.y)), az = acos(dot(d.xz.div(d.xz.length().max(1e-4)), vec2(sxz.x, sxz.y)).clamp(-1, 1)); return texture(lut, vec2(az.div(PI).mul((W2 - 1) / W2).add(.5 / W2), el.div(PI / 2).sqrt().mul((H2 - 1) / H2).add(.5 / H2))).rgb; };
  // Wolken aus dem HDRI: Deckung und Form bleiben, Licht kommt aus der Atmosphäre
  const wk = K.wolken ? wolken(im, q.tex > 512 ? 1 : 2) : { data: new Uint8Array(2), w: 1, h: 1 }, [wS, wU] = K.wolken || [0, 0], cl = new THREE.DataTexture(wk.data, wk.w, wk.h, THREE.RGFormat, THREE.UnsignedByteType); cl.wrapS = THREE.RepeatWrapping; cl.minFilter = cl.magFilter = THREE.LinearFilter; cl.needsUpdate = true;
  const oben = A.sun(6363, sy, [0, 0, 0]).map(v => v * K.e0 * wS), schatten = Eh.map(v => v / PI * wU);
  const scheibe = s => V(K.sun).mul(smoothstep(.99988, .99996, s).mul(look === 'sturm' ? 1.5 : 55));
  const himmel = d => { const L = luftHimmel(d), s = dot(d, uSun).clamp(-1, 1), uv = equirectUV(vec3(d.x, max(d.y, .002), d.z)), w = texture(cl, vec2(uv.x, saturate(uv.y.oneMinus().mul(2)))).rg, hell = w.x.mul(w.x), rand = pow(saturate(s), 14).mul(1.6).mul(w.y.oneMinus().mul(.8).add(.25)).add(1); const c = V(oben).mul(hell).mul(rand).add(V(schatten).mul(hell.mul(.5).add(.5))), fern = exp(max(d.y, 0).mul(-7)); return mix(L, mix(c, L, fern.mul(.88)), w.y).add(scheibe(s).mul(w.y.oneMinus())); };
  // Vergleichsweg ohne Rechnung: Himmelsfoto und feste Dunstfarbe
  let altTex; if (alt) { altTex = dataTex(new Uint8Array(im.data.buffer), im.width, im.height, { mip: false }); altTex.wrapS = THREE.RepeatWrapping; altTex.flipY = false; } const foto = d => { const uv = equirectUV(vec3(d.x, max(d.y, .004), d.z)); return exp2(texture(altTex, vec2(uv.x, uv.y.oneMinus())).rgb.mul(12).sub(7)); };
  const dome = alt ? foto : himmel; scene.backgroundNode = aus('himmel') ? airColor(0) : dome(normalize(positionWorldDirection));
  // Lichtfeld: Fernschatten, Himmelssicht, Bodenlicht
  const lf = lichtfeld(H, boxes, sun), ld = new Uint16Array(lf.n * lf.n * 8), off = lf.n * lf.n * 4; for (let k = 0; k < off; k++) ld[k] = F(lf.A[k]); for (let k = 0; k < lf.n * lf.n; k++) ld[off + k * 4] = F(lf.B[k]);
  const lt = new THREE.DataArrayTexture(ld, lf.n, lf.n, 2); lt.format = THREE.RGBAFormat; lt.type = THREE.HalfFloatType; lt.minFilter = lt.magFilter = THREE.LinearFilter; lt.needsUpdate = true;
  const feld = (p, i) => texture(lt, p.xz.add(HALF + .5).div(N)).depth(i).level(0), soft = K.elev < 20 ? 1.3 : .7;
  const fern = { bau: p => smoothstep(-soft, soft, p.y.sub(feld(p, 0).r).add(.35)), berg: p => smoothstep(-2.5, 2.5, p.y.sub(feld(p, 1).r).add(1)) };
  // Umgebungslicht: PMREM aus genau diesem Himmel plus besonntem Boden, örtlich verdeckt (Himmelssicht) und vom Sand angestrahlt
  if (!aus('himmel') && !aus('ibl')) {
    const s = new THREE.Scene(), mt = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }), d = normalize(positionWorld); mt.colorNode = mix(V(gl), dome(d).min(K.power * .9), smoothstep(-.04, .02, d.y)); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), mt)); const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, 0, .1, 100).texture;
    const p = positionWorld, n = normalWorldGeometry, l = feld(p.add(n.mul(1.4)), 0).toVar(), frei = saturate(p.y.add(n.y).sub(l.a).div(1.4).add(1)), sicht = mix(l.g, float(1), frei), boden = mix(l.b, float(.8), frei), auf = normalWorld.y.mul(.5).add(.5);
    scene.environmentNode = pmremTexture(env).mul(mix(boden.mul(.8).add(sicht.mul(.2)), sicht, auf)).mul(mix(vec3(1.18, 1, .8), mix(vec3(1), V(K.blau || [1, 1, 1]), saturate(auf)), smoothstep(.15, .8, sicht)));
  }
  scene.environmentIntensity = K.fuell;
  // Luftperspektive: jede Farbe hat ihre eigene Sichtweite, bodennaher Staub nimmt mit der Höhe ab
  const ray = positionWorld.sub(cameraPosition), dist = ray.length(), dy = ray.y.mul(D.h), klein = dy.abs().lessThan(1e-3), k = klein.select(float(1), exp(dy.negate()).oneMinus().div(klein.select(float(1), dy)));
  const td = dist.mul(dens).mul(exp(cameraPosition.y.sub(14).mul(-D.h))).mul(k), cS = dot(ray.div(dist.max(.01)), uSun).clamp(-1, 1), tau = V(ext).mul(dist).add(td), weg = exp(tau.negate()), quelle = luft(cS).mul(dist).add(staub(cS).mul(td)).div(tau.max(1e-5)).mul(weg.oneMinus());
  const ecke = q.terrain === 0 ? vertexStage : x => x, durch = ecke(weg), dazu = ecke(quelle); // niedrig: je Eckpunkt statt je Bildpunkt
  scene.fogNode = Fn(() => vec4(output.rgb.mul(durch).add(dazu), output.a))();
  // Sonne mit Schattenkaskaden
  const light = new THREE.DirectionalLight(0xffffff, 1); light.castShadow = true; light.colorNode = V(dir); const kas = new Kaskaden(light, scene, sun, q, fern); light.shadow.shadowNode = kas; light.target.position.set(0, 0, 0); light.position.copy(sun).multiplyScalar(350); scene.add(light, light.target); light.target.updateMatrixWorld();
  // Für Lichtstrahlen: Sonnenanteil der Streuung je Meter und Abschwächung
  const strahl = { luft: c => V(sR).mul(pR(c)).add(V(sM).mul(pM(c, K.g))), staub: c => V(staubSonne).mul(pM(c, GS)), ext: V(ext), d: D.d, h: D.h, extra: K.volum, feld, soft };
  return { light, sun, follow: cam => kas.follow(cam), look: K, dens, airColor, uSun, name: look, himmel: alt ? foto : himmel, kaskaden: kas, strahl, dir, boden: gl, Eh, licht: dir.map((v, i) => (v * sy + Eh[i]) / PI) };
}
// Oase: planare Spiegelung, Wellen aus Rauschen, Tiefe aus dem Hoehenfeld
export function buildWater(splat, sky, q) {
  const geo = new THREE.CircleGeometry(75, 64).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardNodeMaterial({ transparent: true, metalness: 0 }), p = positionWorld.xz, t = time.mul(.35);
  const h = o => mx_noise_float(vec3(p.mul(.9).add(o), t)).mul(.6).add(mx_noise_float(vec3(p.mul(2.7).add(o), t.mul(1.7))).mul(.3)), e = .12, h0 = h(vec2(0)), nx = h(vec2(e, 0)).sub(h0), nz = h(vec2(0, e)).sub(h0), n = normalize(vec3(nx.mul(-.35), 1, nz.mul(-.35)));
  const depth = float(WATER_Y).sub(texture(splat, p.add(HALF + .5).div(N)).w.mul(8).add(WATER_Y - 4)), view = normalize(cameraPosition.sub(positionWorld)), fres = pow(dot(view, n).max(0).oneMinus(), 5).mul(.96).add(.04);
  let refl = null, rc = sky.himmel(normalize(cameraPosition.sub(positionWorld).negate().reflect(n))).min(3); if (q.reflect > 0) { refl = reflector({ resolutionScale: q.reflect, bounces: false }); refl.target.rotateX(-Math.PI / 2); refl.uvNode = refl.uvNode.add(n.xz.mul(.06)); rc = refl.rgb; }
  const body = mix(vec3(.16, .25, .2), vec3(.012, .07, .075), saturate(depth.mul(.75))), foam = smoothstep(.14, .02, depth.add(h0.mul(.05))).mul(.25), half = normalize(view.add(sky.uSun)), glint = pow(dot(n, half).max(0), 420).mul(14);
  mat.colorNode = vec3(0); mat.roughnessNode = float(1); mat.emissiveNode = mix(body.mul(vec3(...sky.licht)).mul(1.7), rc, fres.mul(.92)).add(foam).add(vec3(...sky.look.sun).mul(glint)); mat.opacityNode = saturate(depth.mul(3).add(fres)).mul(smoothstep(0, .05, depth));
  const m = new THREE.Mesh(geo, mat); m.position.set(OASIS.x, WATER_Y, OASIS.z); m.name = 'water'; if (refl) m.add(refl.target); return m;
}
