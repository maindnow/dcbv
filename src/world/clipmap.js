// Geometry Clipmap: konzentrische Gitterringe um die Kamera, ein einziger Zeichenaufruf. Verfahren nach Losasso/Hoppe und Terrain3D (MIT), eigene Umsetzung.
// Jeder Ring rastet auf dem doppelten Punktabstand ein; zum Rand hin gleiten die ungeraden Punkte auf die geraden, so passt er lueckenlos auf den naechsten Ring.
import * as THREE from 'three/webgpu';
import { Fn, vec3, float, ivec2, textureLoad, uniform, positionGeometry, positionPrevious, exp2, floor, fract, saturate, smoothstep, abs, max, select } from 'three/tsl';
import { HALF, N } from './layout.js';

export const FERN = { M: 385, S: 16 }; // Umland: Punkte und Abstand in Metern
const TOP = 8; // Punktabstand des aeussersten Rings
export function ringe(q) { // [Abstand, Zellen je Seite]; ab 1 m Abstand 1.5-mal breiter, damit Tafelberge lange fein bleiben
  const n = (q.clip ?? 7), z = ((q.clipN ?? 129) - 1) & ~7; return Array.from({ length: n }, (_, l) => { const s = TOP / 2 ** (n - 1 - l); return [s, s < 1 ? z : (z * 3 / 2) & ~3]; });
}
export function ringGeo(R) { // Punkte: x/z in Zellen vom Ringmittelpunkt, y = Ringnummer
  const pos = [], idx = []; R.forEach(([, n], l) => {
    const h = n / 2, w = n + 1, base = pos.length / 3, hole = l ? R[l - 1][1] / 4 : 0; for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) pos.push(i, l, j);
    // Loch eine Zelle kleiner als der innere Ring: der darf um eine Zelle versetzt liegen, die Ueberlappung ist deckungsgleich
    for (let j = -h; j < h; j++) for (let i = -h; i < h; i++) { if (l && i >= -hole + 1 && i < hole && j >= -hole + 1 && j < hole) continue; const a = base + (j + h) * w + i + h; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  });
  const used = new Map(), P = [], I = idx.map(v => { let k = used.get(v); if (k === undefined) { used.set(v, k = P.length / 3); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } return k; }); // Punkte im Loch weglassen
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
}
export const hoehenTex = (data, n) => { const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
// Hoehe an einer Weltposition: innen genau die 1-m-Dreiecke der Spielphysik, aussen das 16-m-Umland, 48 m Uebergang
export function hoehe(tH, tO) {
  const tri = (t, uv, n) => { const c = uv.clamp(0, n - 1.001).toVar(), i = ivec2(floor(c)).toVar(), a = fract(c).toVar(), g = (x, y) => textureLoad(t, i.add(ivec2(x, y))).r, b = g(1, 0).toVar(), d = g(0, 1).toVar(), lo = a.x.add(a.y).lessThanEqual(1), e = select(lo, g(0, 0), g(1, 1)).toVar(); return select(lo, e.add(b.sub(e).mul(a.x)).add(d.sub(e).mul(a.y)), e.add(d.sub(e).mul(a.x.oneMinus())).add(b.sub(e).mul(a.y.oneMinus()))); };
  return Fn(([p]) => { const k = smoothstep(0, 48, max(abs(p.x), abs(p.y)).sub(HALF)).toVar(), h = tri(tH, p.add(HALF), N).toVar(), o = tri(tO, p.div(FERN.S).add((FERN.M - 1) / 2), FERN.M); return h.add(o.sub(h).mul(k)); });
}
// Punktposition eines Rings; uCam ist die Hauptkamera (im Schattendurchgang waere cameraPosition die Sonne)
export function ringPos(R, H, uCam, versatz) {
  return Fn((_, b) => {
    const l = positionGeometry.y, s = exp2(l).mul(R[0][0]).toVar(), h = select(s.lessThan(1), float(R[0][1] / 2), float(R[R.length - 1][1] / 2)).mul(s).toVar(), s2 = s.mul(2).toVar(), c = floor(uCam.xz.div(s2)).mul(s2), p = positionGeometry.xz.mul(s).add(c).toVar();
    const d = max(abs(p.x.sub(uCam.x)), abs(p.y.sub(uCam.z))), k = saturate(d.sub(h.mul(.7)).div(h.mul(.3).sub(s.mul(3)))); p.subAssign(fract(p.div(s2)).mul(s2).mul(k));
    const y = H(p).toVar(); if (versatz) y.addAssign(versatz(p)); const v = vec3(p.x, y, p.y).toVar(); if (b.needsPreviousData()) positionPrevious.assign(v); return v; // Boden steht still: Bewegung kommt nur von der Kamera
  })();
}
export function fernNetz(q) { // festes 16-m-Netz bis zum Horizont; unter den Ringen abgesenkt
  const st = (q.clip ?? 7) >= 7 ? 1 : 2, n = (FERN.M - 1) / st, c = n / 2, w = n + 1, P = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push((i - c) * st * FERN.S, 0, (j - c) * st * FERN.S); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
}
export function fernPos(R, H, uCam) { const [s, n] = R[R.length - 1], rad = n / 2 * s, st = FERN.S; return Fn((_, b) => { const p = positionGeometry.xz, c = floor(uCam.xz.div(s * 2)).mul(s * 2), d = max(abs(p.x.sub(c.x)), abs(p.y.sub(c.y))), v = vec3(p.x, H(p).sub(select(d.lessThan(rad - st * 2.1), float(70), float(0))).sub(select(d.lessThan(rad), float(.6), float(0))), p.y).toVar(); if (b.needsPreviousData()) positionPrevious.assign(v); return v; })(); }
