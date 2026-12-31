// Physikalische Atmosphäre nach Bruneton 2008 und Hillaire 2020: Rayleigh, Mie, Ozon, dazu Mehrfachstreuung.
// Reine Zahlen ohne three.js. Die Sonne steht je Stimmung fest, darum genügen einmal beim Laden gerechnete Tabellen (läuft überall gleich, WebGL2 wie WebGPU).
// Längen in km, Koeffizienten je km, Farben linear RGB.
export const RG = 6360, RT = 6460;
const RAY = [5.802e-3, 13.558e-3, 33.1e-3], OZ = [.650e-3, 1.881e-3, .085e-3], HR = 8, HM = 1.2, PI = Math.PI;
export const phaseR = c => 3 / (16 * PI) * (1 + c * c);
export const phaseM = (c, g) => { const g2 = g * g; return 3 / (8 * PI) * (1 - g2) * (1 + c * c) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * c, 1.5)); }; // Cornette-Shanks
const top = (r, m) => { const d = r * r * (m * m - 1) + RT * RT; return Math.max(0, -r * m + Math.sqrt(Math.max(0, d))); };
const ground = (r, m) => { const d = r * r * (m * m - 1) + RG * RG; return m < 0 && d >= 0 ? -r * m - Math.sqrt(d) : -1; };
// o: { mie: Dunstmenge (1 = klar), g: Vorwärtsstreuung, abs: Anteil Absorption je Farbe (Wüstenstaub schluckt Blau), albedo: Bodenfarbe }
export class Atmosphere {
  constructor(o = {}) {
    this.mie = o.mie ?? 1; this.g = o.g ?? .8; this.albedo = o.albedo || [.42, .31, .2]; const a = o.abs || [.1, .12, .16]; this.ms = [1, 1, 1].map(() => 3.996e-3 * this.mie); this.mt = this.ms.map((s, i) => s / (1 - a[i]));
    this.nT = [128, 48]; this.T = new Float32Array(this.nT[0] * this.nT[1] * 3); this.nM = [20, 20]; this.M = new Float32Array(this.nM[0] * this.nM[1] * 3); this._t = [0, 0, 0]; this._m = [0, 0, 0]; this._bakeT(); this._bakeM();
  }
  dens(h) { return [Math.exp(-h / HR), Math.exp(-h / HM), Math.max(0, 1 - Math.abs(h - 25) / 15)]; }
  // Durchlässigkeit von Höhe r in Richtung m (Kosinus zum Zenit) bis zum Rand; Zuordnung nach Bruneton
  _bakeT() {
    const [W, H] = this.nT, K = Math.sqrt(RT * RT - RG * RG), S = 40; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const rho = K * j / (H - 1), r = Math.sqrt(rho * rho + RG * RG), dmin = RT - r, dmax = rho + K, d = dmin + i / (W - 1) * (dmax - dmin), m = d === 0 ? 1 : Math.min(1, (K * K - rho * rho - d * d) / (2 * r * d)); let a = 0, b = 0, c = 0; for (let s = 0; s < S; s++) { const u0 = s / S, u1 = (s + 1) / S, t0 = d * u0 * u0, t1 = d * u1 * u1, t = (t0 + t1) / 2, h = Math.sqrt(r * r + t * t + 2 * r * m * t) - RG, q = t1 - t0; a += Math.exp(-h / HR) * q; b += Math.exp(-h / HM) * q; c += Math.max(0, 1 - Math.abs(h - 25) / 15) * q; } const k = (j * W + i) * 3; for (let q = 0; q < 3; q++) this.T[k + q] = Math.exp(-(RAY[q] * a + this.mt[q] * b + OZ[q] * c)); }
  }
  trans(r, m, out = [0, 0, 0]) { const [W, H] = this.nT, K = Math.sqrt(RT * RT - RG * RG), rho = Math.sqrt(Math.max(0, r * r - RG * RG)), dmin = RT - r, dmax = rho + K; return bil(this.T, W, H, (top(r, m) - dmin) / (dmax - dmin), rho / K, out); }
  // Sonnenlicht an einem Punkt, 0 hinter dem Erdrand
  sun(r, m, out) { this.trans(r, m, out); const e = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2)), k = Math.min(1, Math.max(0, (m - e + .005) / .01)); out[0] *= k; out[1] *= k; out[2] *= k; return out; }
  // Mehrfachstreuung als geometrische Reihe (Hillaire 2020, Abschnitt 5.5)
  _bakeM() {
    const [W, H] = this.nM, N = 8, S = 20, iso = 1 / (4 * PI), st = [0, 0, 0], T = [0, 0, 0]; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const ms = i / (W - 1) * 2 - 1, r = RG + .01 + (RT - RG - .02) * (j / (H - 1)) ** 2, L = [0, 0, 0], F = [0, 0, 0], sx = Math.sqrt(1 - ms * ms);
      for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const th = PI * (a + .5) / N * 2, cz = 1 - 2 * (b + .5) / N, sz = Math.sqrt(1 - cz * cz), dx = Math.cos(th) * sz, g = ground(r, cz), len = g > 0 ? g : top(r, cz), dt = len / S; T[0] = T[1] = T[2] = 1;
        for (let s = 0; s < S; s++) { const t = (s + .3) * dt, R = Math.sqrt(r * r + t * t + 2 * r * cz * t), h = R - RG, mu = (r * ms + t * (dx * sx + cz * ms)) / R, dR = Math.exp(-h / HR), dM = Math.exp(-h / HM), dO = Math.max(0, 1 - Math.abs(h - 25) / 15); this.sun(R, mu, st); for (let q = 0; q < 3; q++) { const sc = RAY[q] * dR + this.ms[q] * dM, ex = RAY[q] * dR + this.mt[q] * dM + OZ[q] * dO, tr = Math.exp(-ex * dt), I = T[q] * (1 - tr) / Math.max(ex, 1e-9) * sc; L[q] += st[q] * iso * I; F[q] += I; T[q] *= tr; } }
        if (g > 0) { const mu = (r * ms + g * (dx * sx + cz * ms)) / RG; this.sun(RG, mu, st); for (let q = 0; q < 3; q++) L[q] += T[q] * st[q] * Math.max(0, mu) * this.albedo[q] / PI; } }
      const k = (j * W + i) * 3; for (let q = 0; q < 3; q++) this.M[k + q] = L[q] / (N * N) / (1 - F[q] / (N * N)); }
  }
  multi(r, m, out = [0, 0, 0]) { return bil(this.M, ...this.nM, (m + 1) / 2, Math.sqrt(Math.max(0, (r - RG) / (RT - RG))), out); }
  // Himmelsfarbe für Sonnenstärke 1. d, s: Einheitsvektoren, h: Augenhöhe in km
  sky(dy, cosS, sy, h = .2, S = 32, out = [0, 0, 0]) {
    const r = RG + h, g = ground(r, dy), len = g > 0 ? g : top(r, dy), pr = phaseR(cosS), pm = phaseM(cosS, this.g), T = [1, 1, 1], st = this._t, mm = this._m; out[0] = out[1] = out[2] = 0; let t0 = 0;
    for (let i = 0; i < S; i++) { const t1 = len * ((i + 1) / S) ** 2, dt = t1 - t0, t = t0 + dt * .5, R = Math.sqrt(r * r + t * t + 2 * r * dy * t), H = R - RG, mu = (r * sy + t * cosS) / R, dR = Math.exp(-H / HR), dM = Math.exp(-H / HM), dO = Math.max(0, 1 - Math.abs(H - 25) / 15); t0 = t1; this.sun(R, mu, st); this.multi(R, mu, mm); for (let q = 0; q < 3; q++) { const a = RAY[q] * dR, b = this.ms[q] * dM, ex = a + this.mt[q] * dM + OZ[q] * dO, tr = Math.exp(-ex * dt); out[q] += T[q] * (1 - tr) / Math.max(ex, 1e-9) * (st[q] * (a * pr + b * pm) + mm[q] * (a + b)); T[q] *= tr; } }
    return out;
  }
  // Himmelsansicht als Tabelle: Spalten = Winkel zur Sonne in der Ebene (0..180°), Zeilen = Höhe über dem Horizont, quadratisch verdichtet
  view(sy, W = 128, H = 96, h = .2) { const D = new Float32Array(W * H * 3), o = [0, 0, 0], sh = Math.sqrt(1 - sy * sy); for (let j = 0; j < H; j++) { const e = (j / (H - 1)) ** 2 * PI / 2, y = Math.sin(e), c = Math.cos(e); for (let i = 0; i < W; i++) { const cs = Math.min(1, Math.max(-1, Math.cos(i / (W - 1) * PI) * c * sh + y * sy)); this.sky(y, cs, sy, h, 32, o); D.set(o, (j * W + i) * 3); } } return { data: D, W, H }; }
  // Streuung der bodennahen Luft je km: für Luftperspektive und Lichtstrahlen (Sonnenanteil getrennt vom Streulicht)
  near(sy, h = .1) { const T = this.sun(RG + h, sy, [0, 0, 0]), M = this.multi(RG + h, sy), d = this.dens(h); return { sun: T, multi: M, ray: RAY.map(v => v * d[0]), mie: this.ms.map(v => v * d[1]), ext: RAY.map((v, q) => v * d[0] + this.mt[q] * d[1]) }; }
}
function bil(A, W, H, u, v, o) { u = Math.min(1, Math.max(0, u)) * (W - 1); v = Math.min(1, Math.max(0, v)) * (H - 1); const x = Math.min(W - 2, u | 0), y = Math.min(H - 2, v | 0), a = u - x, b = v - y, k = (y * W + x) * 3, l = k + W * 3; for (let q = 0; q < 3; q++) o[q] = (A[k + q] * (1 - a) + A[k + 3 + q] * a) * (1 - b) + (A[l + q] * (1 - a) + A[l + 3 + q] * a) * b; return o; }
// Himmelslicht-Mittel über die Halbkugel (Beleuchtungsstärke auf ebenem Boden) aus der Ansichtstabelle
export function irradiance({ data, W, H }) { const o = [0, 0, 0]; for (let j = 0; j < H - 1; j++) { const v = (j + .5) / (H - 1), e = v * v * PI / 2, w = Math.sin(e) * Math.cos(e) * PI * v / (H - 1) * 2 * PI / (W - 1); for (let i = 0; i < W - 1; i++) for (let q = 0; q < 3; q++) o[q] += data[(j * W + i) * 3 + q] * w; } return o; }
// Trennt Wolken vom blauen Himmel: Deckung aus der Farbsättigung (grob, die Farbe im Bild ist blockig) und der Helligkeit (fein), Form aus der Helligkeit
export function wolken(im, st = 1) {
  const W = im.width, Hh = im.height / 2, w = Math.floor(W / st), h = Math.floor(Hh / st), d = im.data, out = new Uint8Array(w * h * 2), Z = 8, lw = W / Z, lh = Hh / Z, E = new Float32Array(256); for (let i = 0; i < 256; i++) E[i] = 2 ** (i / 255 * 12 - 7);
  let sat = new Float32Array(lw * lh), lum = new Float32Array(lw * lh); for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) { let r = 0, b = 0, l = 0; for (let y = 1; y < Z; y += 2) for (let x = 1; x < Z; x += 2) { const k = ((j * Z + y) * W + i * Z + x) * 4; r += d[k]; b += d[k + 2]; l += d[k + 1]; } const R = E[Math.round(r / 16)], B = E[Math.round(b / 16)]; sat[j * lw + i] = (B - R) / (B + R); lum[j * lw + i] = l / 16; }
  const glatt = (F, r, zeilen = true) => { const A = new Float32Array(F.length), o = new Float32Array(F.length), q = 1 / (2 * r + 1), cy = v => v < 0 ? 0 : v >= lh ? lh - 1 : v; for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) { let s = 0; for (let x = -r; x <= r; x++) s += F[j * lw + (i + x + lw) % lw]; A[j * lw + i] = s * q; } if (!zeilen) return A; for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) { let s = 0; for (let y = -r; y <= r; y++) s += A[cy(j + y) * lw + i]; o[j * lw + i] = s * q; } return o; }; sat = glatt(sat, 1); const luG = glatt(lum, 1);
  // Himmelswert je Zeile und Himmelsrichtung: die satten 12 % eines Fensters von 45 Grad
  const S = 24, B = new Float32Array(S * lh), hist = []; for (let j = 0; j < lh; j++) for (let i = 0; i < S; i++) { const a = []; for (let x = -16; x < 16; x++) for (let y = -1; y < 2; y++) a.push(sat[Math.min(lh - 1, Math.max(0, j + y)) * lw + (Math.floor((i + .5) / S * lw) + x * 2 + lw) % lw]); a.sort((p, q) => p - q); B[j * S + i] = a[Math.floor(a.length * .88)]; if (j < lh * .94) hist.push(E[Math.round(lum[j * lw + Math.floor((i + .5) / S * lw)])]); }
  hist.sort((a, b) => a - b); const hell = hist[Math.floor(hist.length * .97)], alp = new Float32Array(lw * lh);
  for (let j = 0; j < lh; j++) { let m = 0; for (let i = 0; i < S; i++) m += B[j * S + i] / S; for (let i = 0; i < lw; i++) { const u = i / lw * S - .5 + S, k = Math.floor(u), f = u - k, b = Math.max((B[j * S + k % S] * (1 - f) + B[j * S + (k + 1) % S] * f), m * .75), sp = Math.max(.15, b), t = Math.min(1, Math.max(0, (b - sp * .22 - sat[j * lw + i]) / sp * 1.7)); alp[j * lw + i] = t * t * (3 - 2 * t); } }
  const bil = (F, u, v) => { const x = Math.floor(u), y = Math.max(0, Math.min(lh - 2, Math.floor(v))), a = u - x, b = Math.min(1, Math.max(0, v - y)), x0 = (x + lw) % lw, x1 = (x + 1) % lw, k = y * lw; return (F[k + x0] * (1 - a) + F[k + x1] * a) * (1 - b) + (F[k + lw + x0] * (1 - a) + F[k + lw + x1] * a) * b; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = d[(y * st * W + x * st) * 4 + 1], u = (x * st + .5) / Z - .5, v = (y * st + .5) / Z - .5, a = bil(alp, u, v), o = (y * w + x) * 2; out[o] = Math.min(255, Math.sqrt(E[g] / hell) * 235); out[o + 1] = a <= 0 ? 0 : Math.min(1, Math.max(0, a + (g - bil(luG, u, v)) / 255 * 9 * (a * (1 - a) * 3 + .1))) * 255; }
  return { data: out, w, h };
}
