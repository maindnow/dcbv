// Material und Netze der Bauwerke: zwei Massstaebe je Textur, abgeplatzter Putz ueber Lehmziegeln, Regenlaeufe, Staub am Sockel.
import * as THREE from 'three/webgpu';
import { vec2, vec3, float, attribute, uv, texture, normalMap, normalWorld, positionWorld, vertexStage, mx_noise_float, mix, smoothstep, saturate } from 'three/tsl';
import { aus } from '../engine/aus.js'; import { L } from './layers.js';
const STAUB = vec3(.5, .365, .23), ZIEGEL = vec3(.95, .72, .5);
export function hausMat(t, q = {}) {
  const m = new THREE.MeshStandardNodeMaterial(), al = attribute('aLayer', 'float'), lay = vertexStage(al.floor()).add(.5).toInt(), alter = saturate(vertexStage(al.fract()).mul(2.04)), tint = attribute('aTint', 'vec3'), ao = attribute('aAO', 'float').mul(.8).add(.2), u = uv(), p = positionWorld, fein = (q.detail ?? 1) > 0, rausch = !aus('rauschen'), n3 = (v, k) => rausch ? mx_noise_float(v).mul(k) : float(0);
  const D = (U, l = lay) => texture(t.D, U).depth(l).rgb, d0 = D(u), gross = n3(p.mul(.42), .5).add(.5).toVar(), up = normalWorld.y, steil = up.abs().oneMinus();
  let d = d0; if (fein) { const mittel = texture(t.D, u).depth(lay).level(9).rgb.max(.02), d2 = D(u.mul(.29).yx.add(.37)); d = d0.mul(mix(vec3(1), d2.div(mittel), .5)); } // zweiter Massstab bricht die Wiederholung
  let nm = texture(t.N, u).depth(lay).xyz, a = texture(t.M, u).depth(lay).xyz, c = d.mul(tint);
  const lauf = smoothstep(.45, .85, n3(vec3(p.x.mul(1.7), p.y.mul(.2), p.z.mul(1.7)), .5).add(.5)).mul(steil); c = c.mul(gross.mul(.42).add(.79)).mul(lauf.mul(alter.mul(.7).add(.2)).oneMinus()); // Regenlaeufe, im Alter staerker
  if (fein) { const strich = smoothstep(.5, .9, n3(vec3(p.x.mul(7.5), p.y.mul(.33), p.z.mul(7.5)), .5).add(.5)).mul(steil).mul(smoothstep(.12, .5, alter)); c = c.mul(strich.mul(-.3).add(1)); }
  if (fein && !aus('putz')) { // Putz blaettert ab: innen Schattenkante, aussen helle Bruchkante
    const v = n3(p.mul(1.05), .5).add(n3(p.mul(3.7), .24)).add(n3(p.mul(12), .09)).add(.5), diff = alter.mul(.6).sub(.05).sub(v).toVar(), putz = lay.equal(L.plaster).or(lay.equal(L.stucco)).select(float(1), float(0)).mul(smoothstep(.7, .4, up.abs())), weg = smoothstep(-.006, .01, diff).mul(putz).toVar(), kante = smoothstep(.07, .0, diff).mul(weg), rand = smoothstep(-.035, -.004, diff).mul(putz).mul(weg.oneMinus()), B = float(L.blocks).toInt(), ub = u.mul(1.12);
    c = mix(c.mul(rand.mul(.22).add(1)), D(ub, B).mul(ZIEGEL).mul(gross.mul(.4).add(.8)), weg).mul(kante.mul(-.5).add(1)); nm = mix(nm, texture(t.N, ub).depth(B).xyz, weg); a = mix(a, texture(t.M, ub).depth(B).xyz, weg);
  }
  const staub = saturate(smoothstep(.6, .98, up).mul(gross.mul(.7).add(.2)).add(smoothstep(.5, 1.05, alter.add(gross.sub(.5).mul(.5))).mul(steil).mul(.75))).toVar(); c = mix(c, STAUB, staub.mul(.72));
  m.colorNode = c.mul(ao.mul(.25).add(.75)); m.roughnessNode = aus('rauheit') ? float(.6) : mix(a.y.mul(.6).add(.36), float(.96), staub); m.metalnessNode = a.z.mul(staub.oneMinus()).mul(.9); if (!aus('ao')) m.aoNode = ao.mul(.65).add(.35).mul(a.x);
  if (!aus('normal')) m.normalNode = normalMap(nm, vec2(mix(lay.equal(L.stucco).select(float(.8), float(1.3)), float(.45), staub))); return m;
}
// Netze je Zelle: Grobes in 64-m-Zellen immer, Kleinteile (B.fein, B.nah) in 32- und 16-m-Zellen nur bis zur jeweiligen Sichtweite
export function bauNetze(scene, B, aoB, mat, q) {
  const u = aoB && new Uint8Array(aoB), n0 = B.pos.length / 3, n1 = (B.fein?.pos.length || 0) / 3, n2 = (B.nah?.pos.length || 0) / 3, gut = u && u.length === n0 + n1 + n2; if (u && !gut) console.warn('struct_ao.bin passt nicht zur Geometrie, bitte tools/world/bake_ao.mjs laufen lassen', u.length, n0 + n1 + n2);
  const teilen = (b, weit, ab) => {
    const cells = new Map(), P = b.pos, out = []; for (let i = 0; i < b.idx.length; i += 6) { const a = b.idx[i] * 3, k = Math.floor((P[a] + 512) / weit) + ',' + Math.floor((P[a + 2] + 512) / weit); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i); }
    const at = [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['aLayer', b.lay, 1], ['aTint', b.tint, 3]]; for (const Z of cells.values()) {
      const mp = new Map(), idx = [], ids = []; for (const i of Z) for (let j = 0; j < 6; j++) { const v = b.idx[i + j]; if (v === undefined) continue; let w = mp.get(v); if (w === undefined) { mp.set(v, w = ids.length); ids.push(v); } idx.push(w); }
      const g = new THREE.BufferGeometry(); for (const [k, src, s] of at) { const o = new Float32Array(ids.length * s); ids.forEach((v, i) => { for (let c = 0; c < s; c++) o[i * s + c] = src[v * s + c]; }); g.setAttribute(k, new THREE.BufferAttribute(o, s)); } const ao = new Float32Array(ids.length).fill(1); if (gut) ids.forEach((v, i) => { ao[i] = u[ab + v] / 255; }); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = 'struct'; scene.add(m); out.push(m);
    } return out; };
  const grob = teilen(B, 64, 0), fein = n1 ? teilen(B.fein, 32, n0) : [], weit = (q.lod || 130) * ((q.detail ?? 1) ? .75 : .5), nah = n2 ? teilen(B.nah, 16, n0 + n1) : [], schatten = (q.shadowR || 70) * .75, wn = (q.detail ?? 1) ? 24 : 14;
  for (const m of fein) { m.userData.fein = 1; m.userData.weit = weit; } for (const m of nah) { m.userData.fein = 1; m.userData.weit = wn; } const alle = fein.concat(nah);
  return { grob, fein, nah, update(cam) { const zoom = Math.max(1, 60 / cam.fov); for (const m of alle) { const s = m.geometry.boundingSphere, d = Math.hypot(s.center.x - cam.position.x, s.center.y - cam.position.y, s.center.z - cam.position.z) - s.radius; m.visible = d < m.userData.weit * zoom; m.castShadow = d < schatten && d < 40; } } };
}
