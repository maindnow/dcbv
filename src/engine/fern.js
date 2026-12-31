// Fernstufen: Alle Teile eines Modells als ein Netz mit Vertexfarben, dazu weniger Dreiecke.
// Spart Zeichenaufrufe: Ein Soldat braucht nah zwölf Aufrufe, ab 22 m einen. Dieselben Netze werfen in der Nähe den Schatten (Ebene SCHATTEN sieht nur die Schattenkamera).
import * as THREE from 'three/webgpu';
import { attribute, positionGeometry, normalWorld, mx_noise_float, mix, smoothstep, saturate, vec3, float } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier as MS } from 'meshoptimizer';
import { stoff, TEAM } from './materials.js';
import { aus } from './aus.js';

export const SCHATTEN = 2;
const IMMER = aus('nahstufen'); // Prüfschalter: Fernstufen auch von nah ansehen
let geht = false; // ohne WebAssembly bleiben die Netze ungekürzt, das Spiel startet trotzdem
export const bereit = () => Promise.resolve(MS.ready).then(() => { geht = MS.supported; }, e => console.warn('Vereinfacher fehlt, Fernstufen bleiben ungekürzt:', e?.message || e));
const KALT = [.6, .66, .7], mats = new Map(), geos = new Map();
function fernMat(team, burn) {
  const key = team + (burn ? '|burn' : ''); if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardNodeMaterial(), T = TEAM[team], p = positionGeometry, c = attribute('color', 'vec4'), f = attribute('aFarbe', 'vec3'), art = attribute('aArt', 'vec4'), n = aus('rauschen') ? float(.5) : mx_noise_float(p.mul(4)).mul(.5).add(.5);
  const a = smoothstep(.02, .1, mx_noise_float(p.mul(5.2))), b = smoothstep(.12, .2, mx_noise_float(p.mul(6.4).add(20))), tarn = mix(mix(vec3(...T.camo[0]), vec3(...T.camo[1]), a), vec3(...T.camo[2]), b); let col = f.mul(mix(vec3(1), tarn, art.z)).mul(n.mul(.3).add(.85));
  const dust = saturate(c.b.pow(1.6).mul(.85).add(normalWorld.y.max(0).mul(.35)).mul(n.mul(.9).add(.4))).mul(art.w); col = mix(col, vec3(.45, .33, .205), dust.mul(.7)).mul(c.r.mul(.55).add(.45)); if (burn) col = mix(col, vec3(.018, .016, .015).mul(n.add(.5)), burn);
  m.colorNode = col; m.roughnessNode = mix(art.x, float(.95), burn ? float(burn) : dust.mul(.8)); m.metalnessNode = art.y.mul(dust.mul(.8).oneMinus()); m.aoNode = c.r; mats.set(key, m); return m;
}
const fuellen = (n, k, w) => { const a = new Float32Array(n * k); for (let i = 0; i < n; i++) a.set(w, i * k); return new THREE.BufferAttribute(a, k); };
const flach = a => { const o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k); return o; };
// Teile: [{ geo, mat (Materialname), m (Matrix4 oder null) }] → ein Netz, auf den Anteil q der Dreiecke vereinfacht
export function vereinen(teile, team, q, { haut = false, figur = false, fehler = .02 } = {}) {
  const L = teile.map(({ geo, mat, m }) => {
    const g = new THREE.BufferGeometry(), n = geo.attributes.position.count, s = stoff(mat, team), kalt = figur && /fabric|camo/.test(mat) ? KALT : [1, 1, 1], tarn = mat === 'camo' ? 1 : 0;
    for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(flach(geo.attributes[k]), 3)); const c = geo.attributes.color; g.setAttribute('color', c?.itemSize === 4 ? new THREE.BufferAttribute(flach(c), 4) : fuellen(n, 4, [1, .3, .2, 1]));
    if (haut) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(flach(geo.attributes.skinIndex)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(flach(geo.attributes.skinWeight), 4)); }
    g.setAttribute('aFarbe', fuellen(n, 3, (tarn ? [1, 1, 1] : s.farbe).map((v, i) => v * kalt[i]))); g.setAttribute('aArt', fuellen(n, 4, [s.rau, s.metall, tarn, s.staub])); g.setIndex(geo.index ? [...geo.index.array] : Array.from({ length: n }, (_, i) => i)); if (m) g.applyMatrix4(m); return g;
  });
  const g = mergeGeometries(L); if (q < 1 && geht) { const at = g.attributes, idx = new Uint32Array(g.index.array), [neu] = MS.simplifyWithAttributes(idx, at.position.array, 3, at.normal.array, 3, [.25, .25, .25], null, Math.max(36, Math.floor(idx.length / 3 * q) * 3), fehler, ['Permissive', 'Prune']);
    const [karte, zahl] = MS.compactMesh(neu); for (const k of Object.keys(at)) { const a = at[k], o = new a.array.constructor(zahl * a.itemSize); for (let i = 0; i < karte.length; i++) if (karte[i] !== 0xffffffff) o.set(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize), karte[i] * a.itemSize); g.setAttribute(k, new THREE.BufferAttribute(o, a.itemSize)); } g.setIndex(new THREE.BufferAttribute(zahl > 65535 ? neu : new Uint16Array(neu), 1)); }
  g.computeBoundingSphere(); return g;
}
const merk = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const roh = m => m.userData.roh || m.material.name;

// ---------- Soldaten ----------
const NAH = 22, MITTE = 80, KUGEL = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 3);
export function fernFigur(body, team, kopf) {
  const nah = []; body.traverse(x => { if (x.isSkinnedMesh && x.visible && x.parent.visible) nah.push(x); }); if (!nah.length || aus('fernstufen')) return null; const s0 = nah[0].skeleton; for (const x of nah) { x.skeleton = s0; x.castShadow = false; }
  const teile = nah.filter(x => !/glass|lens/.test(roh(x))).map(x => ({ geo: x.geometry, mat: roh(x), m: null })), netz = (st, q, e) => { const g = merk(['soldat', team, kopf, st].join(), () => vereinen(teile, team, q, { haut: true, figur: true, fehler: e })), m = new THREE.SkinnedMesh(g, fernMat(team)); m.bind(s0, nah[0].bindMatrix); m.boundingSphere = KUGEL; m.castShadow = m.receiveShadow = true; nah[0].parent.add(m); return m; };
  const F = { nah, mitte: netz('mitte', .42, .006), weit: netz('weit', .13, .03), st: -1 }; stufeFigur(F, 1e3); return F;
}
export function stufeFigur(F, d) {
  if (IMMER) d += NAH + 1;
  const st = d < NAH - (F.st === 0 ? 0 : 2) ? 0 : d < MITTE - (F.st === 2 ? 5 : 0) ? 1 : 2; if (st === F.st) return st; F.st = st; for (const x of F.nah) x.visible = st === 0; F.mitte.visible = st < 2; F.mitte.layers.set(st === 0 ? SCHATTEN : 0); F.weit.visible = st === 2; return st;
}

// ---------- Fahrzeuge: ein Netz je beweglichem Teil ----------
const DREHT = /^(wheel_(FL|FR|RL|RR)|turret_(yaw|pitch)|rotor_(main|tail)|gun[LR]_(yaw|pitch)|rocket_[LR]|dish_yaw|beam|sock|cloth|crank)$/, WEIT = 32;
export function fernFahrzeug(model, type, team, burn = 0) {
  if (aus('fernstufen')) return null; model.updateMatrixWorld(true); const G = new Map(), nah = [], inv = new THREE.Matrix4();
  model.traverse(x => { if (!x.isMesh) return; nah.push(x); x.castShadow = false; if (/glass|lens/.test(roh(x)) && burn) return; let k = x; while (k !== model && !DREHT.test(k.name)) k = k.parent; if (!G.has(k)) G.set(k, []); G.get(k).push(x); });
  const fern = []; for (const [k, L] of G) { const name = k === model ? 'rumpf' : k.name, rad = name.startsWith('wheel'), g = merk([type, team, name].join(), () => { inv.copy(k.matrixWorld).invert(); return vereinen(L.map(x => ({ geo: x.geometry, mat: roh(x), m: new THREE.Matrix4().multiplyMatrices(inv, x.matrixWorld) })), team, rad ? .22 : .2, { fehler: rad ? .02 : .006 }); }), m = new THREE.Mesh(g, fernMat(team, burn)); m.castShadow = m.receiveShadow = true; m.layers.set(SCHATTEN); k.add(m); fern.push(m); }
  return { nah, fern, weit: false };
}
export function stufeFahrzeug(F, d) { if (IMMER) d += WEIT + 5; const w = d > WEIT + (F.weit ? -4 : 4); if (w === F.weit) return; F.weit = w; for (const x of F.nah) x.layers.set(w ? 31 : 0); for (const m of F.fern) m.layers.set(w ? 0 : SCHATTEN); }

// ---------- Waffen in der Hand ----------
export function fernWaffe(scene, id, st) { return merk('waffe' + id + st, () => { const L = []; scene.updateMatrixWorld(true); scene.traverse(o => { if (o.isMesh && !/glass|lens/.test(roh(o))) L.push({ geo: o.geometry, mat: roh(o), m: o.matrixWorld.clone() }); }); return vereinen(L, 'kestrel', st ? .05 : .25, { fehler: st ? .05 : .015 }); }); }
// ---------- Requisiten ohne Bildtexturen: ab 40 m und für den Schatten ein vereinfachtes Netz ----------
export function fernRequisit(scene, name, team) {
  if (aus('fernstufen')) return null; const L = []; let ok = true, n = 0; scene.updateMatrixWorld(true); scene.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.map || /^leaf/.test(m.name)) ok = false; L.push({ geo: o.geometry, mat: m.name, m: o.matrixWorld.clone() }); n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
  return ok && L.length ? { geo: merk(['req', name, team].join(), () => vereinen(L, team, Math.min(1, Math.max(.14, 500 / n)), { fehler: .02 })), mat: fernMat(team) } : null;
}
export { fernMat };
