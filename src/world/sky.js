import * as THREE from 'three/webgpu';
import { aus } from '../engine/aus.js';
import { SCHATTEN } from '../engine/fern.js';
import { vec2, vec3, vec4, float, texture, uniform, positionWorld, positionWorldDirection, cameraPosition, exp2, exp, mix, smoothstep, saturate, dot, max, pow, fog, equirectUV, normalize, mx_noise_float, time, reflector } from 'three/tsl';
import { pixels, dataTex, json } from '../engine/assets.js';
import { HALF, N, WATER_Y, OASIS } from './layout.js';

// Stimmungen: Sonnenfarbe/-staerke, Umgebungslicht, Dunst, Farbkorrektur
export const LOOKS = {
  mittag: { sun: [1, .93, .82], power: 5.2, env: .62, fog: [.70, .70, .68], glow: [1, .9, .72], dens: .00055, fall: .012, expo: .78, grade: { lift: [.004, .003, .0], gain: [1.05, 1.0, .93], sat: 1.06, con: 1.1 }, gust: .25 },
  abend: { sun: [1, .60, .30], power: 5, env: .5, fog: [.60, .42, .30], glow: [1.15, .50, .18], tint: [.80, .60, .46], dens: .0006, fall: .014, expo: .84, elev: 14, grade: { lift: [.002, .002, .004], gain: [1.09, .98, .86], sat: 1.14, con: 1.2 }, gust: .2 },
  sturm: { sun: [1, .74, .48], power: 2.4, env: .7, fog: [.80, .58, .37], glow: [1.05, .74, .45], dens: .0062, fall: .006, expo: .86, tint: [1.12, .82, .55], grade: { lift: [.012, .006, .0], gain: [1.07, .98, .85], sat: .9, con: 1.05 }, gust: 1 },
};
export async function buildSky(scene, renderer, look, H, boxes, q) {
  const K = LOOKS[look], info = (await json('assets/hdri/sky.json'))[look], im = await pixels(`assets/hdri/${look}.webp`);
  const tex = dataTex(new Uint8Array(im.data.buffer), im.width, im.height, { mip: false }); tex.wrapS = THREE.RepeatWrapping; tex.mapping = THREE.EquirectangularReflectionMapping; tex.flipY = false;
  const sun = new THREE.Vector3(...info.sun).normalize(); if (K.elev) { const a = Math.atan2(sun.z, sun.x), e = K.elev * Math.PI / 180; sun.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); }
  const uSun = uniform(sun), fogC = vec3(...K.fog), glow = vec3(...K.glow), tint = vec3(...(K.tint || [1, 1, 1]));
  const dome = d => { const uv = equirectUV(vec3(d.x, max(d.y, .004), d.z)); const c = exp2(texture(tex, vec2(uv.x, uv.y.oneMinus())).rgb.mul(12).sub(7)).mul(tint), s = saturate(dot(d, uSun)); const hz = exp(max(d.y, 0).mul(look === 'sturm' ? -2.2 : -9)); return mix(c, airColor(s), hz.mul(look === 'sturm' ? .97 : .8)).add(vec3(...K.sun).mul(smoothstep(.99985, .99996, s).mul(look === 'sturm' ? 2 : 60))); };
  const airColor = s => fogC.add(glow.mul(pow(s, 6).mul(.55).add(pow(s, 48).mul(.8))));
  scene.backgroundNode = aus('himmel') ? airColor(float(0)) : dome(normalize(positionWorldDirection));
  // Umgebungslicht aus demselben Himmel (ohne Sonnenscheibe)
  { const s = new THREE.Scene(), m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }); const d = normalize(positionWorld); const ground = vec3(.42, .31, .21).mul(look === 'mittag' ? .95 : .6); m.colorNode = mix(ground, dome(d).min(9), smoothstep(-.05, .03, d.y)); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), m)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0, .1, 100).texture; scene.environmentIntensity = K.env; if (aus('himmel')) scene.environment = null; }
  // Hoehennebel mit Streulicht zur Sonne
  const dens = uniform(K.dens), ray = positionWorld.sub(cameraPosition), dist = ray.length(), dy = ray.y.mul(K.fall), h0 = exp(cameraPosition.y.sub(14).mul(-K.fall)), k = dy.abs().lessThan(1e-3).select(float(1), exp(dy.negate()).oneMinus().div(dy.abs().lessThan(1e-3).select(float(1), dy)));
  const amt = exp(dist.mul(dens).mul(h0).mul(k).negate()).oneMinus(); scene.fogNode = fog(airColor(saturate(dot(ray.div(dist.max(.01)), uSun))), saturate(amt));
  // Sonne: scharfer Schatten nah, gebackene Schattenhoehe fern
  const light = new THREE.DirectionalLight(0xffffff, 1); light.castShadow = true; const S = light.shadow; S.mapSize.set(q.shadow, q.shadow); const R = q.shadowR; S.camera.layers.enable(SCHATTEN); Object.assign(S.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 700 }); S.bias = -.00006; S.normalBias = .045; S.radius = q.soft;
  const sh = shadowHeights(H, boxes, sun), st = new THREE.DataTexture(sh.data, sh.n, sh.n, THREE.RedFormat, THREE.HalfFloatType); st.magFilter = st.minFilter = THREE.LinearFilter; st.needsUpdate = true;
  const uv = positionWorld.xz.add(HALF + .5).div(N), hgt = texture(st, uv).r, soft = look === 'abend' ? 1.6 : .8, vis = smoothstep(-soft, soft, positionWorld.y.sub(hgt).add(.35)), nearK = smoothstep(R * .72, R * .95, positionWorld.sub(cameraPosition).xz.length());
  light.colorNode = vec3(...K.sun).mul(K.power).mul(mix(max(vis, .0), vis, nearK)).mul(1); light.colorNode = vec3(...K.sun).mul(K.power).mul(mix(float(1), vis, nearK));
  scene.add(light, light.target);
  const f = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3();
  const follow = (cam) => { cam.getWorldDirection(f); f.y = 0; f.normalize().multiplyScalar(R * .55); const c = f.add(cam.position); rt.set(0, 1, 0).cross(sun).normalize(); up.copy(sun).cross(rt).normalize(); const t = 2 * R / q.shadow, a = Math.round(c.dot(rt) / t) * t, b = Math.round(c.dot(up) / t) * t, e = c.dot(sun); c.set(0, 0, 0).addScaledVector(rt, a).addScaledVector(up, b).addScaledVector(sun, e); light.target.position.copy(c); light.position.copy(c).addScaledVector(sun, 350); light.target.updateMatrixWorld(); };
  return { light, sun, follow, look: K, dens, airColor, uSun, name: look };
}
// Schattenhoehe je Gitterpunkt: alles darunter liegt im Fernschatten (Berge, Haeuser)
function shadowHeights(H, boxes, sun) {
  const n = N, T = new Float32Array(H), hl = Math.hypot(sun.x, sun.z) || 1e-6, tan = sun.y / hl, dx = sun.x / hl, dz = sun.z / hl;
  for (const b of boxes) { if (b.hy < 1) continue; for (let z = Math.max(0, Math.floor(b.z - b.ez + HALF)); z <= Math.min(n - 1, b.z + b.ez + HALF); z++) for (let x = Math.max(0, Math.floor(b.x - b.ex + HALF)); x <= Math.min(n - 1, b.x + b.ex + HALF); x++) { const X = x - HALF - b.x, Z = z - HALF - b.z; if (Math.abs(X * b.c - Z * b.s) <= b.hx && Math.abs(X * b.s + Z * b.c) <= b.hz) T[z * n + x] = Math.max(T[z * n + x], b.y + b.hy); } }
  const S = new Float32Array(n * n), ax = Math.abs(dx) > Math.abs(dz), step = 1 / Math.max(Math.abs(dx), Math.abs(dz)), drop = step * tan, sx = dx * step, sz = dz * step, data = new Uint16Array(n * n);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const m = (ax ? dx : dz) > 0 ? n - 1 - a : a, i = ax ? m : b, j = ax ? b : m, u = i + sx, v = j + sz; let p = -99; if (u >= 0 && v >= 0 && u <= n - 1 && v <= n - 1) { const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, x1 = Math.min(n - 1, x + 1), y1 = Math.min(n - 1, y + 1), g = (X, Y) => Math.max(S[Y * n + X], T[Y * n + X]); p = (g(x, y) * (1 - fx) + g(x1, y) * fx) * (1 - fy) + (g(x, y1) * (1 - fx) + g(x1, y1) * fx) * fy - drop; } S[j * n + i] = p; data[j * n + i] = THREE.DataUtils.toHalfFloat(p); }
  return { n, data };
}
// Oase: planare Spiegelung, Wellen aus Rauschen, Tiefe aus dem Hoehenfeld
export function buildWater(splat, sky, q) {
  const geo = new THREE.CircleGeometry(75, 64).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardNodeMaterial({ transparent: true, metalness: 0 }), p = positionWorld.xz, t = time.mul(.35);
  const h = o => mx_noise_float(vec3(p.mul(.9).add(o), t)).mul(.6).add(mx_noise_float(vec3(p.mul(2.7).add(o), t.mul(1.7))).mul(.3)), e = .12, h0 = h(vec2(0)), nx = h(vec2(e, 0)).sub(h0), nz = h(vec2(0, e)).sub(h0), n = normalize(vec3(nx.mul(-.35), 1, nz.mul(-.35)));
  const depth = float(WATER_Y).sub(texture(splat, p.add(HALF + .5).div(N)).w.mul(8).add(WATER_Y - 4)), view = normalize(cameraPosition.sub(positionWorld)), fres = pow(dot(view, n).max(0).oneMinus(), 5).mul(.96).add(.04);
  let refl = null, rc = sky.airColor(float(0)).mul(.8); if (q.reflect > 0) { refl = reflector({ resolutionScale: q.reflect, bounces: false }); refl.target.rotateX(-Math.PI / 2); refl.uvNode = refl.uvNode.add(n.xz.mul(.06)); rc = refl.rgb; }
  const body = mix(vec3(.16, .25, .2), vec3(.012, .07, .075), saturate(depth.mul(.75))), foam = smoothstep(.14, .02, depth.add(h0.mul(.05))).mul(.25), half = normalize(view.add(sky.uSun)), glint = pow(dot(n, half).max(0), 420).mul(14);
  mat.colorNode = vec3(0); mat.roughnessNode = float(1); mat.emissiveNode = mix(body.mul(vec3(...sky.look.sun)).mul(sky.look.power * .32), rc, fres.mul(.92)).add(foam).add(vec3(...sky.look.sun).mul(glint)); mat.opacityNode = saturate(depth.mul(3).add(fres)).mul(smoothstep(0, .05, depth));
  const m = new THREE.Mesh(geo, mat); m.position.set(OASIS.x, WATER_Y, OASIS.z); m.name = 'water'; if (refl) m.add(refl.target); return m;
}
