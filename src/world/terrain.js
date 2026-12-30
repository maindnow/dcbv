import * as THREE from 'three/webgpu';
import { vec2, vec3, float, texture, positionWorld, cameraPosition, normalWorldGeometry, normalize, mix, smoothstep, saturate, abs, transformNormalToView, mx_noise_float } from 'three/tsl';
import { pixels, dataTex, texArray } from '../engine/assets.js';
import { SIZE, HALF, N, HMIN, HMAX, WATER_Y } from './layout.js';

import { LAYERS, L } from './layers.js';
import { aus } from '../engine/aus.js';
export { LAYERS, L };

export async function loadHeights() {
  const [h, s, o] = await Promise.all([pixels('assets/world/height.png'), pixels('assets/world/splat.png'), pixels('assets/world/outer.png')]);
  const H = new Float32Array(N * N), nr = new Uint8Array(N * N * 4), sp = new Uint8Array(N * N * 4), hd = h.data;
  for (let k = 0; k < N * N; k++) H[k] = HMIN + (hd[k * 4] * 256 + hd[k * 4 + 1]) / 65535 * (HMAX - HMIN);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, dx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / 2, dz = (H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i]) / 2, l = 1 / Math.hypot(dx, 1, dz); nr[k * 4] = (-dx * l * .5 + .5) * 255; nr[k * 4 + 1] = (-dz * l * .5 + .5) * 255; nr[k * 4 + 2] = hd[k * 4 + 2]; nr[k * 4 + 3] = 255; sp[k * 4] = s.data[k * 4]; sp[k * 4 + 1] = s.data[k * 4 + 1]; sp[k * 4 + 2] = s.data[k * 4 + 2]; sp[k * 4 + 3] = Math.max(0, Math.min(255, (H[k] - (WATER_Y - 4)) * 32)); }
  const M = o.width, O = new Float32Array(M * M); for (let k = 0; k < M * M; k++) O[k] = HMIN + (o.data[k * 4] * 256 + o.data[k * 4 + 1]) / 65535 * 400;
  return { H, normal: dataTex(nr, N, N, { aniso: 8 }), splat: dataTex(sp, N, N, {}), outer: O, M };
}

export async function buildTerrain(hs, mats, q) {
  const { H, normal, splat, outer, M } = hs, g = new THREE.Group(); g.name = 'terrain';
  const uvw = positionWorld.xz.add(HALF + .5).div(N), dist = positionWorld.distance(cameraPosition);
  const D = mats.D, NM = mats.N, A = mats.M, cheap = q.terrain === 0;
  // Rein funktionaler Knotengraph: jede Zeile mischt die naechste Schicht darueber
  const nt = texture(normal, uvw), sp = texture(splat, uvw), p = positionWorld, xz = p.xz;
  const gx = nt.x.mul(2).sub(1), gz = nt.y.mul(2).sub(1), gn = normalize(vec3(gx, gx.mul(gx).add(gz.mul(gz)).oneMinus().max(.02).sqrt(), gz)).toVar();
  const zr = !aus('rauschen'), macro = (zr ? mx_noise_float(xz.mul(.021)).mul(.5).add(.5) : float(.5)).toVar(), meso = (zr ? mx_noise_float(xz.mul(.13).add(7)).mul(.5).add(.5) : float(.5)).toVar();
  const rock = smoothstep(.86, .72, gn.y.add(meso.sub(.5).mul(.12))).toVar(), road = smoothstep(.35, .75, sp.y.add(meso.sub(.5).mul(.3))).toVar();
  const flow = smoothstep(.45, .85, sp.x.add(meso.sub(.5).mul(.35))), veg = sp.z, wetH = sp.w.mul(8).sub(4), wet = smoothstep(.75, .05, wetH).toVar();
  const hard = smoothstep(.52, .72, macro).mul(.85), mud = smoothstep(2.6, .6, wetH.add(meso)).toVar(), open = rock.oneMinus();
  const u1 = xz.mul(.31), u2 = xz.mul(.047).yx.add(3.7), far = smoothstep(18, 90, dist).mul(.75).add(.12).toVar();
  const lay = (i, u) => ({ d: texture(D, u).depth(i).rgb, n: texture(NM, u).depth(i).xy.mul(2).sub(1), m: texture(A, u).depth(i).rg });
  const two = i => { const a = lay(i, u1), b = lay(i, u2); return { d: mix(a.d, b.d, far), n: mix(a.n, b.n, far), m: mix(a.m, b.m, far) }; };
  const s0 = two(L.sand); let col = s0.d.mul(vec3(1.34, 1.36, 1.42)), nn = s0.n.mul(.7), ar = s0.m;
  const put = (l, w, tint, k = 1) => { const W = saturate(w).toVar(); col = mix(col, l.d.mul(tint), W); nn = mix(nn, l.n.mul(k), W); ar = mix(ar, l.m, W); };
  put(two(L.hard), hard, vec3(.92, .95, 1));
  if (!cheap) put(two(L.dirt), flow.mul(.8), vec3(1.12, 1.08, 1.05), 1.3);
  put(lay(L.mud, xz.mul(.22)), mud.mul(.9), vec3(.8, .76, .72), 1.2);
  put(two(L.road), road.mul(.85), vec3(1.62, 1.72, 1.85));
  if (!cheap) { // Windrippeln aus prozeduralem Rauschen, nur auf offenem Sand
    const w = mx_noise_float(xz.mul(.07)).mul(5), ph = xz.x.mul(2.1).add(xz.y.mul(3.4)).add(w), am = smoothstep(.55, .3, macro).mul(open).mul(road.oneMinus()).mul(mud.oneMinus()).mul(smoothstep(60, 15, dist)).mul(.16).toVar();
    nn = nn.add(vec2(.53, .85).mul(ph.cos().mul(am))); col = col.mul(ph.sin().mul(am).mul(.35).add(1));
  }
  // Fels: zwei Seitenprojektionen plus grosse Gesteinsbaender
  const wx = smoothstep(.35, .65, abs(gn.x).div(abs(gn.x).add(abs(gn.z)).add(1e-4))).toVar(), cu = p.y.mul(.115), ca = lay(L.cliff, vec2(p.z.mul(.115), cu)), cb = lay(L.cliff, vec2(p.x.mul(.115), cu));
  const la = texture(D, vec2(p.z.mul(.021), p.y.mul(.05))).depth(L.layers).rgb, lb = texture(D, vec2(p.x.mul(.021), p.y.mul(.05))).depth(L.layers).rgb;
  const rd = mix(cb.d, ca.d, wx), rl = mix(lb, la, wx), rn = mix(cb.n, ca.n, wx), rm = mix(cb.m, ca.m, wx), rc = mix(rd.mul(1.25), rl.mul(rd.r.mul(1.7).add(.55)), .55).mul(vec3(1.02, .98, .95)).mul(mx_noise_float(vec2(p.y.mul(.55), macro.mul(2))).mul(.13).add(1));
  const wn = normalize(vec3(gn.x.add(nn.x), gn.y, gn.z.sub(nn.y))), rwn = normalize(vec3(gn.x.add(rn.x.mul(wx.oneMinus())), gn.y.sub(rn.y.mul(.6)), gn.z.add(rn.x.mul(wx))));
  col = mix(col, rc, rock); ar = mix(ar, rm, rock);
  col = mix(col, col.mul(vec3(.62, .78, .42)), veg.mul(meso.mul(.6).add(.4)).mul(open)).mul(macro.mul(.22).add(.89)).mul(mix(float(1), float(.42), wet));
  const mat = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  mat.colorNode = col; if (!aus('normal')) mat.normalNode = transformNormalToView(normalize(mix(wn, rwn, rock))); mat.roughnessNode = aus('rauheit') ? float(.6) : mix(ar.y.mul(.25).add(.72), float(.28), wet); if (!aus('ao')) mat.aoNode = nt.z.mul(ar.x.mul(.5).add(.5));
  // Kacheln mit vier Detailstufen und Schuerzen gegen Risse
  const C = 64, K = SIZE / C, geo = (ci, cj, st) => {
    const n = C / st, w = n + 3, pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), idx = []; let lo = 1e9, hi = -1e9;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const e = i === 0 || j === 0 || i === w - 1 || j === w - 1, a = Math.max(0, Math.min(n, i - 1)) * st + ci * C, b = Math.max(0, Math.min(n, j - 1)) * st + cj * C, k = (j * w + i) * 3, h = H[b * N + a]; pos[k] = a - HALF; let sk = 0; if (e) { let mn = h; for (let y = -st; y <= st; y += st) for (let x = -st; x <= st; x += st) mn = Math.min(mn, H[Math.max(0, Math.min(N - 1, b + y)) * N + Math.max(0, Math.min(N - 1, a + x))]); sk = Math.min(1.2 * st + (h - mn) * 1.2, 40); } pos[k + 1] = h - sk; pos[k + 2] = b - HALF; const q = (b * N + a) * 4, x = normal.image.data[q] / 127.5 - 1, z = normal.image.data[q + 1] / 127.5 - 1; nor[k] = x; nor[k + 2] = z; nor[k + 1] = Math.sqrt(Math.max(.02, 1 - x * x - z * z)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); q.setIndex(idx); q.computeBoundingSphere(); q.computeBoundingBox(); return q;
  };
  for (let cj = 0; cj < K; cj++) for (let ci = 0; ci < K; ci++) {
    const lod = new THREE.LOD(), cx = ci * C - HALF + C / 2, cz = cj * C - HALF + C / 2; lod.position.set(cx, 0, cz);
    for (const [st, d] of [[1, 0], [2, q.lod * .5], [4, q.lod * 1.1], [8, q.lod * 2.4]]) { const m = new THREE.Mesh(geo(ci, cj, st).translate(-cx, 0, -cz), mat); m.receiveShadow = true; m.castShadow = st <= 2; lod.addLevel(m, d, .05); }
    g.add(lod);
  }
  // Umland bis zum Horizont, mit Loch in der Mitte
  { const S = 24, pos = [], idx = [], id = new Int32Array(M * M).fill(-1), c = (M - 1) / 2; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i - c) * S, z = (j - c) * S, inside = Math.max(Math.abs(x), Math.abs(z)); id[j * M + i] = pos.length / 3; let h = outer[j * M + i]; if (inside < HALF) h = Math.min(h, H[Math.round(Math.max(0, Math.min(N - 1, z + HALF))) * N + Math.round(Math.max(0, Math.min(N - 1, x + HALF)))]) - 9; pos.push(x, h, z); }
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const x = (i - c + .5) * S, z = (j - c + .5) * S; if (Math.max(Math.abs(x), Math.abs(z)) < HALF - S * 1.5) continue; const a = id[j * M + i], b = id[j * M + i + 1], e = id[(j + 1) * M + i], f = id[(j + 1) * M + i + 1]; idx.push(a, e, b, b, e, f); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); const om = new THREE.MeshStandardNodeMaterial({ roughness: 1 });
    om.colorNode = (() => { const p = positionWorld, n = normalWorldGeometry, r = smoothstep(.93, .78, n.y), m = mx_noise_float(p.xz.mul(.012)).mul(.5).add(.5), s = texture(D, p.xz.mul(.02)).depth(L.sand).rgb.mul(1.36), c = texture(D, vec2(p.x.add(p.z).mul(.012), p.y.mul(.028))).depth(L.layers).rgb.mul(.8); return mix(s, c, r).mul(m.mul(.25).add(.87)); })(); const mesh = new THREE.Mesh(o, om); mesh.receiveShadow = false; g.add(mesh); }
  return g;
}
