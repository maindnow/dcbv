import * as THREE from 'three/webgpu';
import { vec2, vec3, float, attribute, positionGeometry, normalGeometry, normalWorld, positionWorld, mx_noise_float, mix, smoothstep, saturate, abs, uniform, texture, normalMap, uv, positionLocal, time, sin, vertexStage, dot, normalize, cameraPosition, instanceIndex, normalView, transformNormalToView, normalLocal, hash, positionPrevious, Fn, mrt, vec4 } from 'three/tsl';
import { aus } from './aus.js';

// Farbe (linear), Metall, Rauheit, Abrieb-Staerke, Staub-Staerke, Rauschmass (1/m)
const M = {
  paint: [[.33, .255, .155], 0, .58, 1, .8, 3], paint_dark: [[.055, .055, .05], .1, .5, .8, .5, 4], metal: [[.33, .32, .31], 1, .38, .4, .5, 9], gunmetal: [[.04, .042, .047], .8, .4, .9, .1, 40], polymer: [[.026, .027, .028], 0, .58, .15, .15, 60],
  polymer_tan: [[.30, .215, .13], 0, .62, .2, .1, 60], wood: [[.17, .075, .032], 0, .5, .2, .15, 26], rubber: [[.02, .019, .018], 0, .88, 0, .9, 8], brass: [[.68, .43, .15], 1, .32, .2, .1, 20], fabric: [[.27, .215, .135], 0, .95, .1, .35, 14], fabric_dark: [[.075, .075, .06], 0, .95, .1, .3, 14],
  camo: [[.33, .26, .165], 0, .93, .05, .35, 7], leather: [[.10, .055, .03], 0, .62, .35, .3, 20], skin: [[.42, .235, .155], 0, .55, 0, .05, 20], track: [[.075, .068, .062], .75, .6, 1, .9, 9], interior: [[.10, .10, .09], 0, .72, .5, .3, 6], warn: [[.70, .40, .02], 0, .55, .7, .3, 6], light: [[.9, .86, .74], 0, .25, 0, .1, 5], light_red: [[.62, .02, .015], 0, .3, 0, .1, 5],
};
export const TEAM = { kestrel: { paint: [.36, .275, .165], camo: [[.37, .29, .185], [.25, .18, .11], [.46, .38, .26]] }, garde: { paint: [.135, .15, .095], camo: [[.17, .18, .115], [.085, .09, .06], [.26, .24, .165]] } };
// Grundwerte eines Stoffs fuer die Fernstufen
export const stoff = (name, team) => { if (name === 'glass' || name === 'lens') return { farbe: [.03, .04, .045], rau: .12, metall: 0, staub: .1 }; const d = M[name] || M.metal; return { farbe: name === 'paint' ? TEAM[team].paint : name === 'fabric' && team === 'garde' ? [.17, .17, .11] : d[0], rau: d[2], metall: d[1], staub: d[4] }; };
// Subsurface: Lichtfarbe im Material, Verzerrung, Grundlicht, Schärfe, Stärke
const SSS = { skin: [[.55, .13, .06], .35, .05, 3.6, .7], fabric: [[.40, .29, .16], .3, .02, 3, .28], fabric_dark: [[.12, .11, .08], .3, .02, 3, .3] };
const cache = new Map(), burn = [], STOFF = ['fabric', 'camo', 'fabric_dark'];
export function modelMat(name, team = 'kestrel', o = {}) {
  const figur = o.figur && STOFF.includes(name), key = name + '|' + team + '|' + (figur ? 'figur' : o.key || ''); if (cache.has(key)) return cache.get(key);
  if (name === 'glass' || name === 'lens') { const m = new THREE.MeshPhysicalNodeMaterial({ color: name === 'lens' ? 0x1a0f2a : 0x18242a, roughness: .06, metalness: name === 'lens' ? .3 : 0, transparent: name === 'glass', opacity: .3, side: name === 'glass' ? THREE.DoubleSide : THREE.FrontSide, depthWrite: name !== 'glass' }); if (name === 'glass') { const f = normalView.z.abs().oneMinus().pow(3); m.opacityNode = f.mul(.5).add(.13).add(smoothstep(.1, .75, mx_noise_float(positionGeometry.mul(2.2)).mul(.5).add(.5)).mul(.07)); } cache.set(key, m); return m; }
  const d = M[name] || M.metal, T = TEAM[team], th = !aus('sss') && SSS[name], m = th ? new THREE.MeshSSSNodeMaterial() : new THREE.MeshStandardNodeMaterial(), p = positionGeometry, c = attribute('color', 'vec4'), ao = c.r, edge = c.g, low = c.b, s = d[5];
  const rn = !aus('rauschen'), n1 = rn ? mx_noise_float(p.mul(s)).mul(.5).add(.5) : float(.5), n2 = rn ? mx_noise_float(p.mul(s * 4.3).add(9)).mul(.5).add(.5) : float(.5); let col = vec3(...(name === 'paint' ? T.paint : d[0]));
  if (name === 'camo') { const a = smoothstep(.02, .1, mx_noise_float(p.mul(5.2))), b = smoothstep(.12, .2, mx_noise_float(p.mul(6.4).add(20))); col = mix(mix(vec3(...T.camo[0]), vec3(...T.camo[1]), a), vec3(...T.camo[2]), b); }
  if (name === 'wood') col = col.mul(mx_noise_float(vec3(p.x.mul(90), p.y.mul(90), p.z.mul(5))).mul(.4).add(1));
  if (name === 'fabric' && team === 'garde') col = vec3(.17, .17, .11);
  col = col.mul(n1.mul(.3).add(.85)).mul(n2.mul(.14).add(.93));
  let ro = float(d[2]).add(n2.sub(.5).mul(.16)), me = float(d[1]);
  if (d[3]) { const w = smoothstep(.62, .95, edge.mul(.75).add(n2.mul(.45))).mul(d[3]), bare = name === 'gunmetal' || name === 'track' || name === 'metal' ? vec3(.36, .35, .34) : name.startsWith('paint') || name === 'warn' ? vec3(.24, .22, .2) : col.mul(1.7); col = mix(col, bare, w.mul(.75)); if (name.startsWith('paint') || name === 'gunmetal' || name === 'warn') { me = mix(me, float(.85), w.mul(.7)); ro = mix(ro, float(.42), w.mul(.7)); } }
  const dust = saturate(low.pow(1.6).mul(.85).add(normalWorld.y.max(0).mul(.35)).mul(n1.mul(.9).add(.4))).mul(d[4] * (o.dust ?? 1)); col = mix(col, vec3(.45, .33, .205), dust.mul(.7)); ro = mix(ro, float(.95), dust.mul(.8)); me = me.mul(dust.mul(.8).oneMinus());
  col = col.mul(ao.mul(.55).add(.45)); if (o.burn) { col = mix(col, vec3(.018, .016, .015).mul(n1.add(.5)), o.burn); ro = mix(ro, float(.95), o.burn); }
  // Kleidung der Figuren wird mit dem Abstand dunkler und kühler: Figuren heben sich vom warmen Sand ab, ohne im Dunkeln zu leuchten
  if (figur && !aus('abheben')) col = col.mul(mix(vec3(1), vec3(.5, .62, .74), smoothstep(4, 16, positionWorld.distance(cameraPosition))));
  m.colorNode = col; m.roughnessNode = aus('rauheit') ? float(.6) : saturate(ro); m.metalnessNode = me; if (!aus('ao')) m.aoNode = ao;
  if (th) { m.thicknessColorNode = vec3(...th[0]).mul(ao); m.thicknessDistortionNode = float(th[1]); m.thicknessAmbientNode = float(th[2]); m.thicknessAttenuationNode = float(.6); m.thicknessPowerNode = float(th[3]); m.thicknessScaleNode = float(th[4]); }
  if (['fabric', 'camo', 'fabric_dark', 'rubber', 'leather', 'polymer', 'polymer_tan', 'skin'].includes(name)) { const K = { polymer: [520, .05], polymer_tan: [520, .05], skin: [240, .1], leather: [330, .1], rubber: [260, .08], fabric: [420, .2], fabric_dark: [420, .2], camo: [420, .2] }[name], k = K[0], h = q => mx_noise_float(q.mul(k)), e = .35 / k, h0 = h(p), g = vec3(h(p.add(vec3(e, 0, 0))).sub(h0), h(p.add(vec3(0, e, 0))).sub(h0), h(p.add(vec3(0, 0, e))).sub(h0)), f = smoothstep(4, .5, positionWorld.distance(cameraPosition)); if (!o.far && !aus('normal')) m.normalNode = normalize(normalView.sub(transformNormalToView(g).mul(f.mul(K[1])))); }
  if (name.startsWith('light')) m.emissiveNode = col.mul(name === 'light_red' ? 1.6 : 1.1);
  cache.set(key, m); return m;
}
export function applyMats(root, team, o = {}) { root.traverse(x => { if (x.isMesh) { x.userData.roh = x.material.name || ''; x.material = Array.isArray(x.material) ? x.material.map(m => modelMat(m.name, team, o)) : modelMat(x.material.name, team, o); x.castShadow = o.shadow ?? true; x.receiveShadow = true; if (x.material.transparent) x.castShadow = false; } }); return root; }
// Bauwerke: ein Material, Ebene je Vertex, gebackene Verdeckung
export function structMat(t) {
  const m = new THREE.MeshStandardNodeMaterial(), lay = vertexStage(attribute('aLayer', 'float')).add(.5).toInt(), tint = attribute('aTint', 'vec3'), ao = attribute('aAO', 'float'), u = uv(), p = positionWorld;
  const d0 = texture(t.D, u).depth(lay).rgb, d = mix(d0, texture(t.D, u).depth(lay).level(9).rgb, lay.equal(8).select(float(.62), float(.08))), nm = texture(t.N, u).depth(lay), a = texture(t.M, u).depth(lay), n = aus('rauschen') ? float(.5) : mx_noise_float(p.mul(.45)).mul(.5).add(.5), up = normalWorld.y, dust = saturate(smoothstep(.6, .98, up).mul(n.mul(.7).add(.25)).add(smoothstep(.0, .5, n.sub(.35)).mul(up.abs().oneMinus()).mul(.12)));
  const stain = smoothstep(.5, .85, mx_noise_float(vec3(p.x.mul(1.6), p.y.mul(.22), p.z.mul(1.6))).mul(.5).add(.5)).mul(up.abs().oneMinus()); let c = d.mul(tint).mul(n.mul(.35).add(.83)).mul(stain.mul(-.28).add(1)); c = mix(c, vec3(.52, .385, .245), dust.mul(.75)); m.colorNode = c.mul(ao.mul(.25).add(.75)); m.roughnessNode = aus('rauheit') ? float(.6) : mix(a.g.mul(.6).add(.36), float(.96), dust); m.metalnessNode = a.b.mul(dust.oneMinus()).mul(.9); if (!aus('ao')) m.aoNode = ao.mul(.6).add(.4).mul(a.r); if (!aus('normal')) m.normalNode = normalMap(nm, vec2(1)); return m;
}
// Pflanzen: Wind und durchscheinendes Licht (Subsurface)
// Durchsichtige Effekte lassen Bewegungs- und Normalenpuffer des Hintergrunds stehen; sonst verschmieren Glättung und Unschärfe alles dahinter
export const effekt = m => { m.mrtNode = mrt({ velocity: vec4(0), normal: vec4(0) }); return m; };
export function foliage(src, sunDir, o = {}) {
  const m = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide, roughness: .8 }); if (src.map) { m.map = src.map; m.alphaTest = .42; } if (src.normalMap) m.normalMap = src.normalMap; const p = positionLocal, w = o.palm ? attribute('color', 'vec4').b.pow(1.5) : saturate(p.y.mul(.9)), ph = hash(instanceIndex).mul(6.28), sway = sin(time.mul(1.3).add(ph).add(p.x.mul(.6))).mul(.5).add(sin(time.mul(3.7).add(ph.mul(2)).add(p.z.mul(2.1))).mul(.25));
  const wind = vec3(sway, sway.abs().mul(-.25), sway.mul(.6)).mul(w).mul(o.wind ?? .06); m.positionNode = Fn((_, b) => { const d = wind.toVar(); if (b.needsPreviousData()) positionPrevious.addAssign(d); return p.add(d); })(); let c = o.palm ? vec3(...(o.color || [.12, .17, .045])).mul(mx_noise_float(p.mul(1.4)).mul(.35).add(1)) : texture(src.map, uv()).rgb.mul(vec3(...(o.tint || [1, 1, 1]))).mul(hash(instanceIndex.add(7)).mul(.35).add(.82)); if (o.palm) c = c.mul(attribute('color', 'vec4').r.mul(.6).add(.4));
  m.colorNode = c; m.thicknessColorNode = c.mul(vec3(1.5, 1.6, .7)); m.thicknessDistortionNode = uniform(.25); m.thicknessAmbientNode = uniform(.04); m.thicknessAttenuationNode = uniform(.75); m.thicknessPowerNode = uniform(3); m.thicknessScaleNode = uniform(aus('sss') ? 0 : 2.4); void sunDir; return m;
}
export const uBurn = () => { const u = uniform(0); burn.push(u); return u; };
