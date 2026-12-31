// Gelaende: Hoehen und Masken laden, Bodenmaterial (Texture Splatting), Clipmap-Netz, Krater
import * as THREE from 'three/webgpu';
import { Fn, If, struct, vec2, vec3, vec4, float, int, texture, uniform, uniformArray, positionWorld, normalize, mix, smoothstep, saturate, abs, max, min, floor, fract, sin, cos, hash, select, dFdx, dFdy, transformNormalToView } from 'three/tsl';
import { pixels, dataTex } from '../engine/assets.js';
import { SIZE, HALF, N, HMIN, HMAX, WATER_Y, ROADS, PADS, cr, mulberry } from './layout.js';
import { LAYERS, L } from './layers.js';
import { aus } from '../engine/aus.js';
import { ringe, ringGeo, ringPos, fernNetz, fernPos, hoehe, hoehenTex } from './clipmap.js';
export { LAYERS, L };

// Bodenschichten: Kachel (m), Hoehe des Reliefs (m), Normalenstaerke, Helligkeit
export const BODEN = { sand: [2.3, .012, 1.2, 1], kies: [2.0, .035, 1.25, .9], erde: [2.9, .03, 1.2, .84], platte: [2.3, .03, 1.25, .95], schlamm: [1.7, .035, 1.1, .96], piste: [2.2, .018, 1.3, .85], geroell: [2.2, .09, 1, .9], fels: [3.4, .2, 1.25, 1], baender: [34, 0, 1, 1] };
const BN = Object.keys(BODEN), I = Object.fromEntries(BN.map((n, i) => [n, i])), EXTRA = ['reifen', 'tritte'], I_REIFEN = BN.length - 1, I_TRITTE = BN.length, SPUR = 2.56;
// Fahrspuren abseits der Strassen (nur Bild, kein Hoehenprofil)
export const SPUREN = [
  [[-385, 150], [-330, 120], [-255, 115], [-200, 60], [-172, -10], [-160, -80], [-152, -128]], [[-360, 235], [-300, 290], [-215, 300], [-150, 285], [-118, 266]], [[385, -140], [330, -95], [215, -10], [180, 60], [165, 128]], [[-190, -150], [-176, -112], [-140, -100], [-108, -126], [-116, -168], [-152, -182], [-188, -166], [-190, -150]],
  [[125, 140], [130, 175], [165, 186], [195, 160], [188, 128], [155, 116], [125, 140]], [[-440, 160], [-380, 150], [-350, 200], [-370, 262], [-430, 262], [-455, 210], [-440, 160]], [[440, -150], [380, -148], [352, -200], [375, -250], [430, -252], [452, -205], [440, -150]], [[-150, -165], [-190, -230], [-150, -300], [-90, -330], [-40, -360]], [[-60, 262], [-10, 290], [40, 262], [80, 225]],
].map(p => cr(p, 4));

const gray = (px, w, off, n, k) => px[(k / n | 0) * w * 4 + (k % n + off * n) * 4];
export async function loadHeights() {
  const [h, s, o, m, f, fe] = await Promise.all(['height.png', 'splat.png', 'outer.png', 'masken.webp', 'fein.webp', 'fern.webp'].map(n => pixels('assets/world/' + n)));
  const H = new Float32Array(N * N), sp = new Uint8Array(N * N * 4), kt = new Uint8Array(N * N * 4 * 3), hd = h.data, A = N * N * 4, B = A * 2;
  for (let k = 0; k < N * N; k++) {
    const q = k * 4; H[k] = HMIN + (hd[q] * 256 + hd[q + 1]) / 65535 * (HMAX - HMIN); sp[q] = s.data[q]; sp[q + 1] = s.data[q + 1]; sp[q + 2] = s.data[q + 2]; sp[q + 3] = Math.max(0, Math.min(255, (H[k] - (WATER_Y - 4)) * 32));
    kt[A + q] = m.data[q]; kt[A + q + 1] = m.data[q + 1]; kt[A + q + 2] = m.data[q + 2]; kt[A + q + 3] = hd[q + 2]; kt[B + q + 1] = kt[B + q + 2] = 128; kt[B + q + 3] = 128;
  } kt.set(sp, 0);
  const M = o.width, O = new Float32Array(M * M); for (let k = 0; k < M * M; k++) O[k] = HMIN + (o.data[k * 4] * 256 + o.data[k * 4 + 1]) / 65535 * 400;
  const rg = im => { const n = im.height, d = new Uint8Array(n * n * 2); for (let k = 0; k < n * n; k++) { d[k * 2] = gray(im.data, im.width, 0, n, k); d[k * 2 + 1] = gray(im.data, im.width, 1, n, k); } return dataTex(d, n, n, { format: THREE.RGFormat, aniso: 8 }); };
  // Karten als Stapel: 0 Abfluss/Strasse/Gruen/Wasserhoehe, 1 Ablagerung/Abtrag/Schutt/Verdeckung, 2 Brand/Kraterneigung/Trittdichte (0 = bebaut)
  const karten = new THREE.DataArrayTexture(kt, N, N, 3); karten.magFilter = THREE.LinearFilter; karten.minFilter = THREE.LinearMipmapLinearFilter; karten.generateMipmaps = true; karten.needsUpdate = true;
  return { H, splat: dataTex(sp, N, N, {}), karten, fein: rg(f), fern: rg(fe), outer: O, M };
}
// Bodentexturen: D = Farbe + Hoehe, NM = Normale x, Normale z, Rauheit, Verdeckung (Spuren: Hoehe statt Rauheit)
export async function bodenTexturen(q, tick) {
  const n = q.tex >= 1024 ? 1024 : 512, z = n * n * 4, D = new Uint8Array(z * BN.length), NL = BN.length + 1, M = new Uint8Array(z * NL);
  const lade = async (name, i) => {
    const ex = i >= BN.length, ohneN = i === I.baender, j = ex ? i - 1 : i, [d, m, h] = await Promise.all([ex ? null : pixels(`assets/boden/${name}_d.webp`, n), pixels(`assets/boden/${name}_m.webp`, n), pixels(`assets/boden/${name}_nh.webp`)]), W = h.width, st = h.height / n, px = h.data;
    const v = (o, x, y) => { let s = 0; for (let b = 0; b < st; b++) for (let a = 0; a < st; a++) s += px[((y * st + b) * W + o * h.height + x * st + a) * 4]; return s / (st * st); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4, c = z * i + k, e = z * j + k, hh = v(2, x, y); if (!ohneN) { M[e] = v(0, x, y); M[e + 1] = 255 - v(1, x, y); M[e + 2] = ex ? hh : m.data[k + 1]; M[e + 3] = m.data[k]; } if (!ex) { D[c] = d.data[k]; D[c + 1] = d.data[k + 1]; D[c + 2] = d.data[k + 2]; D[c + 3] = hh; } } tick?.();
  };
  await Promise.all([...BN, ...EXTRA].map(lade)); const mk = (b, c, srgb) => { const t = new THREE.DataArrayTexture(b, n, n, c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = q.aniso; t.needsUpdate = true; return t; };
  return { D: mk(D, BN.length, true), N: mk(M, NL, false) };
}
// Rauschen als Kachel: 256², vier unabhaengige Felder mit je 32 Zellen. Ein Zugriff ersetzt vier gerechnete Rauschwerte
let _rau; export function rauschTex() {
  if (_rau) return _rau; const S = 256, Z = 32, px = new Uint8Array(S * S * 4), r = mulberry(5); for (let c = 0; c < 4; c++) { const g = Array.from({ length: Z * Z }, () => { const a = r() * 6.2832; return [Math.cos(a), Math.sin(a)]; }), f = t => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = x * Z / S, Y = y * Z / S, i = X | 0, j = Y | 0, u = X - i, v = Y - j, e = (a, b) => { const q = g[(j + b) % Z * Z + (i + a) % Z]; return q[0] * (u - a) + q[1] * (v - b); }, a = e(0, 0) + (e(1, 0) - e(0, 0)) * f(u), b = e(0, 1) + (e(1, 1) - e(0, 1)) * f(u); px[(y * S + x) * 4 + c] = Math.max(0, Math.min(255, ((a + (b - a) * f(v)) * .62 + .5) * 255)); } }
  return _rau = dataTex(px, S, S, { wrap: THREE.RepeatWrapping, aniso: 2 });
}
// Wegfeld: seitlicher Abstand (m, mit Vorzeichen), Weglaenge als k*16+r, Staerke. Linear filterbar, daraus rechnet der Shader Reifenspuren in Wegrichtung
export function wegfeld() {
  const D = new Float32Array(N * N).fill(1e3), D2 = new Float32Array(N * N).fill(1e3), id = new Int16Array(N * N).fill(-1), out = new Uint16Array(N * N * 4), S = new Float32Array(N * N), G = new Float32Array(N * N), half = THREE.DataUtils.toHalfFloat, all = [...ROADS.map(r => [r.p, r.w, 1]), ...SPUREN.map(p => [p, 1.2, .62])];
  all.forEach(([p, w, st], n) => { let len = n < ROADS.length ? n * 16 : 2048 + n * 37; // Laenge ab 2048 m kennzeichnet Fahrspuren abseits
   for (let s = 0; s < p.length - 1; s++) { const a = p[s], b = p[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, l = Math.sqrt(l2), R = w + 5, c = v => Math.max(0, Math.min(N - 1, v + HALF)); for (let j = Math.floor(c(Math.min(a[1], b[1]) - R)); j <= Math.ceil(c(Math.max(a[1], b[1]) + R)); j++) for (let i = Math.floor(c(Math.min(a[0], b[0]) - R)); i <= Math.ceil(c(Math.max(a[0], b[0]) + R)); i++) {
    const x = i - HALF - a[0], z = j - HALF - a[1], t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2)), d = Math.hypot(x - dx * t, z - dz * t), k = j * N + i; if (d < D[k]) { if (id[k] !== n) D2[k] = D[k]; id[k] = n; D[k] = d; S[k] = len + t * l; G[k] = (x * dz - z * dx > 0 ? d : -d); } else if (id[k] !== n && d < D2[k]) D2[k] = d; } len += l; } });
  for (let k = 0; k < N * N; k++) { const n = id[k]; if (n < 0) { continue; } const [, w, st] = all[n], q = Math.floor(S[k] / 16), e = Math.min(1, Math.max(0, (w + 1.6 - D[k]) / 1.2)), kr = Math.min(1, Math.max(0, (D2[k] - D[k]) / 2)); out[k * 4] = half(G[k]); out[k * 4 + 1] = half(q); out[k * 4 + 2] = half(S[k] - q * 16); out[k * 4 + 3] = half(st * e * kr); }
  return dataTex(out, N, N, { type: THREE.HalfFloatType, mip: false });
}
// Trittdichte: viel an Flaggen, in Lagern und am Wegrand; 0 unter Gebaeuden
function tritte(kt, ph) {
  const B = N * N * 8; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - HALF, z = j - HALF; let t = 0; for (const p of PADS) if (p.r) t = Math.max(t, 1 - Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r * .75) / (p.r * .5)); kt[B + (j * N + i) * 4 + 3] = ph?.belegt?.(x, z, .3) ? 0 : 128 + 127 * Math.max(0, Math.min(1, t)); }
  for (const b of ph?.boxes || []) { if (b.y - b.hy > ph.height(b.x, b.z) + .6 || b.hx * b.hz < .2) continue; const e = .35; for (let j = Math.max(0, Math.ceil(b.z - b.ez - e + HALF)); j <= Math.min(N - 1, b.z + b.ez + e + HALF); j++) for (let i = Math.max(0, Math.ceil(b.x - b.ex - e + HALF)); i <= Math.min(N - 1, b.x + b.ex + e + HALF); i++) { const X = i - HALF - b.x, Z = j - HALF - b.z; if (Math.abs(X * b.c - Z * b.s) <= b.hx + e && Math.abs(X * b.s + Z * b.c) <= b.hz + e) kt[B + (j * N + i) * 4 + 3] = 0; } }
}

// Der Boden als Funktion der Weltposition. fern: nur grobe Teile (Umland)
const Boden = struct({ farbe: 'vec4', norm: 'vec4' }); // Farbe + Verdeckung, Weltnormale + Rauheit
function bodenKnoten(hs, T, q, uCam, fern = false) {
  const { D, N: NM } = T, fein = (q.clip ?? 7) >= 7, para = fein && !fern ? (q.detail >= 2 ? 6 : 4) : 0, billig = q.terrain === 0, rausch = !aus('rauschen'), splat = !aus('splatting');
  const props = uniformArray(BN.map(n => new THREE.Vector4(1 / BODEN[n][0], BODEN[n][1], BODEN[n][2], BODEN[n][3])), 'vec4');
  const nz = p => rausch ? texture(rauschTex(), p.div(32)) : vec4(.5); // vier Rauschwerte 0..1, Masse in Zellen
  return Fn(() => {
    const p = positionWorld, xz = p.xz.toVar(), dx = dFdx(xz).toVar(), dy = dFdy(xz).toVar(), sicht = uCam.sub(p).toVar(), dist = sicht.length().toVar(); sicht.divAssign(dist);
    const draussen = saturate(max(abs(xz.x), abs(xz.y)).sub(HALF - 6).div(30)).toVar(), innen = draussen.oneMinus();
    const uv = xz.add(HALF + .5).div(N), k0 = texture(hs.karten, uv).depth(int(0)).toVar(), k1 = texture(hs.karten, uv).depth(int(1)).toVar(), k2 = texture(hs.karten, uv).depth(int(2)).toVar();
    const nf = texture(hs.fein, xz.add(HALF + .25).div(SIZE)).rg.toVar(); If(draussen.greaterThan(0), () => { nf.assign(mix(nf, texture(hs.fern, xz.div(6).add(512.5).div(1024)).grad(dx.div(6144), dy.div(6144)).rg, draussen)); }); const g2 = nf.mul(2).sub(1).add(k2.yz.sub(128 / 255).mul(2).mul(innen)).toVar(), gy = g2.dot(g2).oneMinus().max(.03).sqrt().toVar(), hang = g2.div(gy).toVar();
    const nA = nz(xz.mul(.021)).toVar(), nB = nz(xz.mul(.13).add(7)).toVar(), nC = nz(xz.mul(.71).add(31)).toVar(), macro = nA.x, meso = nB.x, klein = nC.x;
    const flow = k0.x.mul(innen).toVar(), road = smoothstep(.3, .8, k0.y.add(meso.sub(.5).mul(.35))).mul(innen).toVar(), veg = k0.z.mul(innen), wetH = mix(float(6), k0.w.mul(8).sub(4), innen).toVar(), wet = smoothstep(.55, .05, wetH.add(klein.sub(.5).mul(.25))).toVar();
    const dep = k1.x.mul(innen).toVar(), wear = k1.y.mul(innen).toVar(), schutt = k1.z.mul(innen).toVar(), tritt = saturate(k2.w.mul(2).sub(1)).mul(innen).toVar(), brand = k2.x.mul(innen).toVar();
    const rock = smoothstep(.84, .70, gy.sub(draussen.mul(.07)).add(meso.sub(.5).mul(.14))).toVar(), flach = smoothstep(.9, .985, gy).toVar();
    // Steuerkarte: Gewicht je Schicht aus Neigung, Abfluss, Ablagerung, Weg. Bleiben: Grund, Auflage und Mischwert
    const G = [
      float(.42).add(dep.mul(.45)).add(smoothstep(.55, .3, macro).mul(.3)), // Sand
      wear.mul(.75).add(smoothstep(.35, .8, flow).mul(.5)).add(smoothstep(.98, .9, gy).mul(.4)).add(smoothstep(.5, .72, meso.mul(.6).add(macro.mul(.4))).mul(.55)), // Kies
      smoothstep(.42, .62, macro.mul(.7).add(meso.mul(.3))).mul(.62).add(veg.mul(.5)).add(tritt.mul(.25)), // Erde
      smoothstep(.60, .74, macro).mul(.95).mul(dep.oneMinus()).mul(flach), // Platte
      smoothstep(3.2, 1.2, wetH.add(meso)).mul(.95).add(smoothstep(.55, .9, dep.add(meso.sub(.5).mul(.5))).mul(flach).mul(smoothstep(.45, .6, macro)).mul(.8)), // Schlamm
      road.mul(1.7).add(tritt.mul(smoothstep(.35, .62, meso)).mul(.62)), // Piste
      schutt.mul(1.25).add(smoothstep(.62, .95, flow.add(klein.sub(.5).mul(.5))).mul(wetH.greaterThan(3.4).select(float(.75), float(.35)))), // Geroell
    ];
    const w1 = float(-1).toVar(), w2 = float(-1).toVar(), w3 = float(-1).toVar(), i1 = int(0).toVar(), i2 = int(0).toVar();
    if (splat) G.forEach((w, i) => { const v = w.toVar(); If(v.greaterThan(w1), () => { w3.assign(w2); w2.assign(w1); i2.assign(i1); w1.assign(v); i1.assign(int(i)); }).ElseIf(v.greaterThan(w2), () => { w3.assign(w2); w2.assign(v); i2.assign(int(i)); }).ElseIf(v.greaterThan(w3), () => { w3.assign(v); }); });
    const mw = splat ? w2.sub(w3).div(w1.add(w2).sub(w3.mul(2)).max(1e-3)).toVar() : float(0), fernK = fern ? float(1) : smoothstep(22, 110, dist).mul(fein ? 1 : .7).toVar(), nah = fern ? float(0) : smoothstep(11, 5, dist).toVar();
    // Eine Schicht holen: gedrehte und versetzte Flecken gegen Wiederholung, Parallaxe nah, zweiter grosser Massstab fern
    const holen = (i, cD, cN, ch) => {
      const pr = props.element(i).toVar(), hole = (s, w, seite, nurFarbe) => { // w Gewicht; schreibt Farbe+Hoehe, Neigung+Rauheit+Verdeckung
        const r1 = hash(s.add(float(i).mul(17))), a = r1.mul(6.2832), c = cos(a), sn = sin(a), dreh = v => vec2(v.x.mul(c).sub(v.y.mul(sn)), v.x.mul(sn).add(v.y.mul(c))), off = vec2(hash(s.add(91)), hash(s.add(53))), sc = pr.x.mul(seite), u = dreh(xz.mul(sc)).add(off).toVar(), gx = dreh(dx.mul(sc)).toVar(), gz = dreh(dy.mul(sc)).toVar();
        if (para && seite === 1) If(nah.greaterThan(0), () => { const v = dreh(sicht.xz.div(sicht.y.max(.28))).mul(sc).mul(pr.y).mul(nah).toVar(), t = float(1).toVar(), n = para, st = 1 / n, h = float(0).toVar(); // Stufensuche von oben: der erste Punkt unter dem Relief gewinnt
          for (let k = 0; k < n; k++) { h.assign(texture(D, u.add(v.mul(t.sub(.55)))).depth(i).grad(gx, gz).a); If(h.lessThan(t), () => { t.subAssign(min(t.sub(h).mul(.65), st)); }); } u.addAssign(v.mul(t.sub(.55))); });
        const d = texture(D, u).depth(i).grad(gx, gz); if (nurFarbe) { cD.addAssign(vec4(d.rgb.mul(w).mul(pr.w), 0)); return; } const n = texture(NM, u).depth(i).grad(gx, gz), nn = n.xy.mul(2).sub(1).mul(pr.z), zurueck = vec2(nn.x.mul(c).add(nn.y.mul(sn)), nn.y.mul(c).sub(nn.x.mul(sn)));
        cD.addAssign(d.mul(vec4(vec3(pr.w), 1)).mul(w)); cN.addAssign(vec4(zurueck, n.zw).mul(w)); };
      const bd = fein ? .14 : .08, zelle = (f, w, seite, nurFarbe) => { if (billig) return hole(float(3), w, seite); const v = (seite === 1 ? nB : nA)[ch].mul(9).add(float(i)).toVar(), c0 = floor(v), b = smoothstep(.5 - bd, .5 + bd, fract(v)).toVar(); if (nurFarbe) return hole(c0, w, seite, true); If(b.lessThan(.995), () => { hole(c0, w.mul(b.oneMinus()), seite, nurFarbe); }); If(b.greaterThan(.005), () => { hole(c0.add(1), w.mul(b), seite, nurFarbe); }); };
      if (fern) zelle(.03, float(1), 1 / 5); else if (billig) { zelle(1, float(1), 1); cD.rgb.assign(mix(cD.rgb, texture(D, vec2(.5)).depth(i).level(float(10)).rgb.mul(pr.w), smoothstep(6, 40, dist).mul(.75))); /* Kachelmuster in der Ferne auf die Mittelfarbe ziehen */ } else if (!fein) { zelle(.21, float(1), 1); If(fernK.greaterThan(.01), () => { cD.rgb.mulAssign(fernK.oneMinus()); zelle(.03, fernK, 1 / 5.3, true); }); } else { If(fernK.lessThan(.99), () => { zelle(.21, fernK.oneMinus(), 1); }); If(fernK.greaterThan(.01), () => { zelle(.03, fernK, 1 / 5.3); }); }
    };
    const col = vec3(0).toVar(), nn = vec2(0).toVar(), ro = float(.9).toVar(), ao = float(1).toVar(), hh = float(.5).toVar();
    If(rock.lessThan(.995), () => {
      const a = vec4(0).toVar(), an = vec4(0).toVar(), t = float(0).toVar(); holen(i1, a, an, 'y');
      If(mw.greaterThan(.03), () => { // Hoehenmischung: was hoeher ragt, gewinnt; Kies steht aus dem Sand
        const b = vec4(0).toVar(), bn = vec4(0).toVar(), sch = mix(float(1.5), float(.35), fernK), c = float(.14); holen(i2, b, bn, 'z'); t.assign(smoothstep(c.negate(), c, mw.sub(.5).mul(2).mul(sch.add(c)).add(b.a.sub(a.a).mul(sch)))); a.assign(mix(a, b, t)); an.assign(mix(an, bn, t)); an.w.mulAssign(t.mul(t.oneMinus()).mul(-.9).add(1)); });
      col.assign(a.rgb); hh.assign(a.a); nn.assign(an.xy); ro.assign(an.z); ao.assign(an.w);
      if (!fern) If(dist.lessThan(60), () => { // Spuren, Tritte, Windrippeln: nur wo sie noch aufloesen
        const blatt = smoothstep(60, 28, dist).toVar(), sandig = select(i1.equal(I.sand), t.oneMinus(), select(i2.equal(I.sand), t, float(0))).toVar();
        if (!billig) { const ph = xz.x.mul(21).add(xz.y.mul(36)).add(nB.w.mul(46)).add(nC.y.mul(15)).add(nA.z.mul(60)).toVar(), pix = max(dx.length(), dy.length()).mul(42), am = sandig.mul(smoothstep(.5, .34, macro.mul(.55).add(klein.mul(.25)).add(tritt.mul(.35)))).mul(road.oneMinus()).mul(flach).mul(smoothstep(2.2, .7, pix)).toVar(); // Kamm steil, Luv flach
          const c = cos(ph.add(sin(ph).mul(.45))); nn.addAssign(vec2(.506, .863).mul(c.mul(am).mul(.40))); col.mulAssign(sin(ph).mul(am).mul(.10).add(1)); }
        const wf = texture(hs.weg, uv).toVar(), st = wf.w.mul(blatt).toVar();
        If(st.greaterThan(.02), () => { const d = wf.x, s = wf.y.mul(16).add(wf.z).toVar(), g = texture(hs.weg, uv.add(vec2(1 / N, 0))).x.sub(d), gz = texture(hs.weg, uv.add(vec2(0, 1 / N))).x.sub(d), quer = normalize(vec2(g, gz).add(1e-4)).toVar(), laengs = vec2(quer.y.negate(), quer.x), breit = select(wf.y.lessThan(110), float(1), float(0)), dd = vec2(quer.dot(dx), laengs.dot(dx)).div(SPUR), de = vec2(quer.dot(dy), laengs.dot(dy)).div(SPUR);
          const spur = (mitte, kraft) => { const u = d.sub(mitte).div(SPUR).toVar(); If(abs(u).lessThan(.5), () => { const m = texture(NM, vec2(u.add(.5), s.div(SPUR))).depth(int(I_REIFEN)).grad(dd, de), k = st.mul(kraft).mul(smoothstep(.5, .46, abs(u))).toVar(), tief = saturate(float(.5).sub(m.z).mul(2.6)).mul(k).toVar(), n = m.xy.mul(2).sub(1); nn.assign(nn.mul(tief.mul(-.75).add(1)).add(quer.mul(n.x).add(laengs.mul(n.y)).mul(k).mul(1.25))); ao.mulAssign(mix(float(1), m.w, k)); col.mulAssign(tief.mul(-.2).add(1)); ro.assign(mix(ro, float(.8), tief)); }); };
          const sn = nz(vec2(s.mul(.05), 3.5)).toVar(), v = sn.x, v2 = sn.y; spur(mix(v.sub(.5).mul(.7), v.sub(.5).mul(1.3).add(1.35), breit), smoothstep(.2, .5, sn.z).mul(.6).add(.4)); if (!billig) { spur(mix(v2.sub(.5).mul(2.2), v2.sub(.5).mul(1.6).sub(1.3), breit), float(.85)); if (fein) If(breit.greaterThan(.5), () => { spur(sn.w.sub(.5).mul(6), float(.5)); }); }
        });
        const tr = saturate(tritt.mul(.95).add(veg.mul(.5)).add(smoothstep(.1, .5, k0.y).mul(k0.y.oneMinus()).mul(.8))).mul(smoothstep(.34, .5, nB.w)).mul(smoothstep(34, 14, dist)).mul(wet.oneMinus()).toVar();
        If(tr.greaterThan(.03), () => { const z = floor(nA.w.mul(7)), a = z.mul(1.9), c = cos(a), sn = sin(a), dreh = v => vec2(v.x.mul(c).sub(v.y.mul(sn)), v.x.mul(sn).add(v.y.mul(c))).mul(.25), m = texture(NM, dreh(xz).add(z.mul(.37))).depth(int(I_TRITTE)).grad(dreh(dx), dreh(dy)), n = m.xy.mul(2).sub(1), tief = saturate(float(.5).sub(m.z).mul(3.4)).mul(tr).toVar(); nn.assign(nn.mul(tief.mul(-.7).add(1)).add(vec2(n.x.mul(c).add(n.y.mul(sn)), n.y.mul(c).sub(n.x.mul(sn))).mul(tr).mul(1.3))); ao.mulAssign(mix(float(1), m.w, tr)); col.mulAssign(tief.mul(-.16).add(1)); });
      });
    });
    // Neigungen addieren: grosse Form + Relief
    const klar = fern ? float(.35) : mix(float(1), float(.55), smoothstep(40, 200, dist)), sm = nn.div(nn.dot(nn).oneMinus().max(.12).sqrt()).mul(klar), nw = normalize(vec3(hang.x.add(sm.x), 1, hang.y.add(sm.y))).toVar();
    If(rock.greaterThan(.005), () => { // Fels: zwei Seitenansichten, Gesteinsbaender in zwei Massstaeben
      const wx = smoothstep(.3, .7, abs(g2.x).div(abs(g2.x).add(abs(g2.y)).add(1e-4))).toVar(), py = p.y, dpy = vec2(dFdx(py), dFdy(py)).toVar(), fe = props.element(int(I.fels)), ba = props.element(int(I.baender)), F = vec4(0).toVar(), FN = vec4(0).toVar(), Bd = vec3(0).toVar();
      const seite = (hu, hx, hy, w, sg) => { const zt = meso.sub(.5).mul(.22), u = vec2(hu, py.negate()), gx = vec2(hx, dpy.x.negate()), gy2 = vec2(hy, dpy.y.negate()); const nahF = fern ? float(0) : smoothstep(150, 40, dist), s1 = fe.x, s2 = fe.x.mul(.19); if (!fein) { const s0 = select(dist.lessThan(45), s1, s2), f = texture(D, u.mul(s0)).depth(int(I.fels)).grad(gx.mul(s0), gy2.mul(s0)), n = texture(NM, u.mul(s0)).depth(int(I.fels)).grad(gx.mul(s0), gy2.mul(s0)), m = n.xy.mul(2).sub(1).mul(fe.z); F.addAssign(f.mul(w)); FN.addAssign(vec4(m, n.zw).mul(w)); Bd.addAssign(texture(D, vec2(hu.mul(ba.x), py.mul(-1 / 21).add(zt))).depth(int(I.baender)).grad(vec2(hx.mul(ba.x), dpy.x.div(-21)), vec2(hy.mul(ba.x), dpy.y.div(-21))).rgb.mul(w)); return; }
        const f1 = texture(D, u.mul(s1)).depth(int(I.fels)).grad(gx.mul(s1), gy2.mul(s1)), n1 = texture(NM, u.mul(s1)).depth(int(I.fels)).grad(gx.mul(s1), gy2.mul(s1)), f2 = texture(D, u.mul(s2).add(.37)).depth(int(I.fels)).grad(gx.mul(s2), gy2.mul(s2)), n2 = texture(NM, u.mul(s2).add(.37)).depth(int(I.fels)).grad(gx.mul(s2), gy2.mul(s2));
        const n = n1.mul(nahF).add(n2.mul(nahF.mul(-.55).add(1))).div(nahF.mul(.45).add(1)), sb = ba.x; F.addAssign(vec4(mix(f2.rgb, f1.rgb, nahF.mul(.7)), f1.a).mul(w)); const m = n.xy.mul(2).sub(1).mul(fe.z); FN.addAssign(vec4(m.x.mul(sg), m.y, n.z, n.w).mul(w)); Bd.addAssign(texture(D, vec2(hu.mul(sb), py.mul(-1 / 21).add(zt))).depth(int(I.baender)).grad(vec2(hx.mul(sb), dpy.x.div(-21)), vec2(hy.mul(sb), dpy.y.div(-21))).rgb.mul(w)); };
      If(wx.greaterThan(.01), () => { seite(xz.y, dx.y, dy.y, wx, 1); }); If(wx.lessThan(.99), () => { seite(xz.x, dx.x, dy.x, wx.oneMinus(), 1); });
      const band = nz(vec2(py.mul(.55), macro.mul(3))).x.sub(.5).mul(.34).add(1), hell = F.rgb.dot(vec3(.33)).mul(2.1).add(.42), rc = mix(F.rgb.mul(1.05), Bd.mul(hell), .6).mul(vec3(1.02, .86, .74)).mul(band).mul(schutt.mul(.2).add(.92)); // Rinnen sind heller verstaubt
      const rs = vec3(mix(FN.x, float(0), wx), FN.y.mul(-.8), mix(float(0), FN.x, wx)), rn = normalize(vec3(g2.x, gy, g2.y).add(rs.mul(fern ? .5 : 1)));
      const staub = smoothstep(.55, .8, rn.y.add(F.a.sub(.5).mul(.3))).mul(.6), k = smoothstep(.3, .7, rock.add(F.a.sub(hh).mul(rock.mul(rock.oneMinus()).mul(2.4)))).toVar(); col.assign(mix(col, mix(rc, vec3(.50, .365, .232), staub), k)); nw.assign(normalize(mix(nw, rn, k))); ro.assign(mix(ro, FN.z, k)); ao.assign(mix(ao, FN.w, k));
    });
    // Wege aus der Ferne: verdichtete Fahrbahn dunkler, Radspuren als zwei Streifen
    col.mulAssign(mix(vec3(1.03, .98, .92), vec3(.84, .80, .77), road.mul(rock.oneMinus())));
    if (!fern && !billig) If(dist.greaterThan(28).and(dist.lessThan(420)), () => { const w = texture(hs.weg, uv).toVar(), br = w.y.lessThan(110), m = abs(abs(w.x).sub(select(br, float(1.45), float(0)))), sp = smoothstep(.55, .2, abs(m.sub(.76))); col.mulAssign(sp.mul(w.w).mul(smoothstep(28, 60, dist)).mul(-.24).add(1)); });
    // Grossflaechige Farbe: Abfluss dunkler und kuehler, frische Ablagerung heller, Gruen am Wasser, nass, Brand
    col.mulAssign(macro.mul(.34).add(nB.y.mul(.20)).add(klein.mul(.12)).add(.53)); col.mulAssign(mix(vec3(1), vec3(.74, .71, .69), smoothstep(.22, .7, flow).mul(rock.mul(-.6).add(1)))); col.mulAssign(mix(vec3(1), vec3(1.12, 1.10, 1.06), dep.mul(rock.oneMinus()).mul(.8))); col.mulAssign(mix(vec3(1), vec3(.86, .77, .68), wear.mul(.85)));
    col.assign(mix(col, col.mul(vec3(.62, .78, .42)), veg.mul(meso.mul(.6).add(.4)).mul(rock.oneMinus()))); const feucht = smoothstep(1.5, .1, wetH.add(klein.sub(.5).mul(.5))); col.mulAssign(mix(float(1), float(.5), feucht)); ro.assign(mix(ro, float(.3), wet));
    if (!fern) { const russ = smoothstep(.12, .75, brand.add(klein.sub(.5).mul(.45)).add(hh.sub(.5).mul(.2)).mul(smoothstep(0, .2, brand))).toVar(); col.assign(mix(col, vec3(.016, .014, .012).mul(hh.add(.5)), russ.mul(.95))); ro.assign(mix(ro, float(.97), russ)); }
    return Boden(vec4(col, k1.w.mul(innen).add(draussen).mul(ao)), vec4(nw, ro));
  })();
}
export async function buildTerrain(hs, tex, q, { ph, renderer } = {}) {
  const { H, outer, M } = hs, g = new THREE.Group(); g.name = 'terrain'; if (ph) tritte(hs.karten.image.data, ph); hs.weg = wegfeld(); const T = tex.boden, tH = hoehenTex(H, N), tO = hoehenTex(outer, M), uCam = uniform(new THREE.Vector3()), HK = hoehe(tH, tO), R = ringe(q);
  const material = (fern, pos) => { const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), b = bodenKnoten(hs, T, q, uCam, fern), f = b.get('farbe'), n = b.get('norm'); if (pos) m.positionNode = pos; m.colorNode = f.rgb; if (!aus('normal')) m.normalNode = transformNormalToView(n.xyz); else m.normalNode = transformNormalToView(vec3(0, 1, 0)); m.roughnessNode = aus('rauheit') ? float(.6) : n.w; if (!aus('ao')) m.aoNode = f.w; return m; };
  const mesh = (geo, mat, schatten) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = schatten; g.add(m); return m; };
  // Radrinnen auf den Wegen wirklich eintiefen (hoechstens 3 cm)
  const rinne = xz => { const w = texture(hs.weg, xz.add(HALF + .5).div(N)).level(0), d = abs(abs(w.x).sub(1.35)).sub(.76).abs(); return smoothstep(.26, .1, d).mul(w.w.mul(select(w.y.lessThan(110), float(1), float(0)))).mul(-.03).mul(smoothstep(30, 12, uCam.xz.sub(xz).length())); };
  if (aus('clipmap')) kacheln(g, H, material(false), q); else mesh(ringGeo(R), material(false, ringPos(R, HK, uCam, (q.detail ?? 0) >= 1 ? rinne : null)), true).name = 'clipmap';
  mesh(fernNetz(q), material(true, fernPos(aus('clipmap') ? [[4, 248]] : R, HK, aus('clipmap') ? uniform(new THREE.Vector3()) : uCam)), false).name = 'umland';
  const U = g.userData; Object.assign(U, { uCam, tH, HK, karten: hs.karten, weg: hs.weg, hoeren: [] }); U.update = cam => { U.cam = cam; uCam.value.copy(cam.position); for (const o of g.children) if (o.isLOD) o.update(cam); };
  U.krater = kraterBau(hs, tH, ph, renderer, U); U.heil = () => U.krater.heil(); return g;
}
// Krater: aendert die Spielhoehe H, die Hoehentextur und die Brandkarte im selben Ausschnitt. Rueckgabe: geaenderter Bereich {x0,z0,x1,z1} oder null
export function kraterForm(H, H0, frei, x, z, r, tiefe) {
  const R = r * 1.7, i0 = Math.max(1, Math.ceil(x - R + HALF)), i1 = Math.min(N - 2, Math.floor(x + R + HALF)), j0 = Math.max(1, Math.ceil(z - R + HALF)), j1 = Math.min(N - 2, Math.floor(z + R + HALF)); if (i1 < i0 || j1 < j0) return null; tiefe = Math.min(1.6, tiefe);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i; if (!frei(k)) continue; const d = Math.hypot(i - HALF - x, j - HALF - z) / r, c = d < 1 ? -((1 - d * d) ** 1.2) : 0, wall = Math.exp(-(((d - 1.12) / .26) ** 2)) * .24; H[k] = Math.max(H0(k) - 1.6, Math.min(H0(k) + .45, H[k] + (c + wall * (1 - Math.max(0, -c))) * tiefe)); }
  return { i0, j0, i1, j1 };
}
function kraterBau(hs, tH, ph, renderer, U) {
  const { H, karten } = hs, K = karten.image.data, B = N * N * 8, S = 64, alt = new Map(), pH = hoehenTex(new Float32Array(S * S), S), pK = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S), box = new THREE.Box2(new THREE.Vector2(), new THREE.Vector2(S, S)), at = new THREE.Vector3(); pK.colorSpace = THREE.NoColorSpace;
  const H0 = k => alt.get(k) ?? H[k], frei = k => K[B + k * 4 + 3] >= 100;
  const senden = (i, j) => { // 64er-Ausschnitt auf die Grafikkarte
    i = Math.max(0, Math.min(N - S, i)); j = Math.max(0, Math.min(N - S, j)); for (let y = 0; y < S; y++) { const k = (j + y) * N + i; pH.image.data.set(H.subarray(k, k + S), y * S); pK.image.data.set(K.subarray(B + k * 4, B + (k + S) * 4), y * S * 4); }
    if (!renderer) { tH.needsUpdate = karten.needsUpdate = true; return; } pH.needsUpdate = pK.needsUpdate = true; renderer.copyTextureToTexture(pH, tH, box, at.set(i, j, 0)); renderer.copyTextureToTexture(pK, karten, box, at.set(i, j, 2)); };
  const neigung = (k, f) => { const dx = (f(k + 1) - f(k - 1)) / 2, dz = (f(k + N) - f(k - N)) / 2, l = 1 / Math.hypot(dx, 1, dz); return [-dx * l, -dz * l]; }, c8 = v => Math.max(0, Math.min(255, Math.round(v))), jetzt = k => H[k];
  const f = (x, z, r = 2.5, tiefe = .8) => {
    if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4) return null; r = Math.max(1, Math.min(9, r)); const R = Math.ceil(r * 2.6) + 1, ci = Math.round(x + HALF), cj = Math.round(z + HALF); for (let j = Math.max(1, cj - R); j <= Math.min(N - 2, cj + R); j++) for (let i = Math.max(1, ci - R); i <= Math.min(N - 2, ci + R); i++) { const k = j * N + i; if (!alt.has(k)) alt.set(k, H[k]); }
    const b = kraterForm(H, H0, frei, x, z, r, tiefe);
    for (let j = Math.max(1, cj - R); j <= Math.min(N - 2, cj + R); j++) for (let i = Math.max(1, ci - R); i <= Math.min(N - 2, ci + R); i++) { const k = j * N + i, q = B + k * 4, d = Math.hypot(i - HALF - x, j - HALF - z) / r, a = neigung(k, jetzt), o = neigung(k, H0); K[q] = Math.max(K[q], c8(255 * Math.max(0, 1 - d / 2.7) ** 1.1)); K[q + 1] = c8(128 + (a[0] - o[0]) * 127); K[q + 2] = c8(128 + (a[1] - o[1]) * 127); }
    senden(ci - S / 2, cj - S / 2); const w = b && { x0: b.i0 - HALF, z0: b.j0 - HALF, x1: b.i1 - HALF, z1: b.j1 - HALF }; if (w) for (const h of U.hoeren) h(w); return w;
  };
  f.heil = () => { if (!alt.size) return; const Z = new Set(); for (const [k, h] of alt) { H[k] = h; const q = B + k * 4; K[q] = 0; K[q + 1] = K[q + 2] = 128; Z.add((k / N / S | 0) * 64 + (k % N / S | 0)); } alt.clear(); for (const v of Z) senden((v % 64) * S, (v / 64 | 0) * S); for (const h of U.hoeren) h(null); };
  return f;
}
// Rueckfall ?aus=clipmap: feste Kacheln mit Detailstufen und Schuerzen
function kacheln(g, H, mat, q) {
  const C = 64, K = SIZE / C, geo = (ci, cj, st) => { const n = C / st, w = n + 3, pos = [], idx = []; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const e = i === 0 || j === 0 || i === w - 1 || j === w - 1, a = Math.max(0, Math.min(n, i - 1)) * st + ci * C, b = Math.max(0, Math.min(n, j - 1)) * st + cj * C; pos.push(a - HALF, H[b * N + a] - (e ? 1.5 * st + 2 : 0), b - HALF); } for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o; };
  for (let cj = 0; cj < K; cj++) for (let ci = 0; ci < K; ci++) { const lod = new THREE.LOD(), cx = ci * C - HALF + C / 2, cz = cj * C - HALF + C / 2; lod.position.set(cx, 0, cz); for (const [st, d] of [[1, 0], [2, q.lod * .5], [4, q.lod * 1.1], [8, q.lod * 2.4]]) { const m = new THREE.Mesh(geo(ci, cj, st).translate(-cx, 0, -cz), mat); m.receiveShadow = true; m.castShadow = st <= 2; lod.addLevel(m, d, .05); } g.add(lod); }
}
