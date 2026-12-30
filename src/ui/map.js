// Feldkarte: selbst gezeichneter Hintergrund, taktische Karte (Einstieg) und drehende Minikarte.
// Weltkoordinaten in Metern, Norden = -Z = oben.

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function valueNoise(seed) {
  const r = rng(seed), p = Array.from({ length: 256 }, r);
  const at = (x, y) => p[((x & 15) << 4) | (y & 15)];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = s(x - xi), v = s(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function smoothPath(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  g.lineTo(pts.at(-1)[0], pts.at(-1)[1]);
}

/** Zeichnet die Ersatzkarte (1024 x 1024, 1 px = 1 m bei map.size 1024). */
export function drawFieldMap(map) {
  const S = 1024, k = S / map.size, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), rand = rng(1971), n1 = valueNoise(7), n2 = valueNoise(23);
  const P = (x, z) => [(x + map.size / 2) * k, (z + map.size / 2) * k];
  const flag = (id) => map.flags.find((f) => f.id === id);
  const hill = flag('D');
  const wadi = [[-512, 300], [-300, 330], [-90, 260], [10, 120], [-20, 20], [140, -30], [300, 40], [512, 10]].map(([x, z]) => P(x, z));

  const height = (px, py) => {
    let v = n1(px / 190, py / 190) * 52 + n2(px / 75, py / 75) * 14;
    if (hill) { const [hx, hy] = P(hill.x, hill.z); v += 55 * Math.exp(-((px - hx) ** 2 + (py - hy) ** 2) / 14000); }
    return v;
  };

  g.fillStyle = '#d6c198';
  g.fillRect(0, 0, S, S);

  // Schummerung
  const N = 257, step = S / (N - 1), H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = height(x * step, y * step);
  const shade = document.createElement('canvas');
  shade.width = shade.height = N;
  const sg = shade.getContext('2d'), img = sg.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const d = (H[i] - H[y * N + Math.max(0, x - 1)]) + (H[i] - H[Math.max(0, y - 1) * N + x]);
    const light = d > 0;
    img.data.set(light ? [255, 246, 222, Math.min(130, d * 55)] : [92, 66, 38, Math.min(130, -d * 55)], i * 4);
  }
  sg.putImageData(img, 0, 0);
  g.drawImage(shade, 0, 0, S, S);

  // Höhenlinien (Marching Squares)
  for (let level = 8, li = 0; level < 130; level += 6, li++) {
    g.beginPath();
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
      const a = H[y * N + x], b = H[y * N + x + 1], d = H[(y + 1) * N + x + 1], e = H[(y + 1) * N + x];
      const pts = [];
      if ((a < level) !== (b < level)) pts.push([x + (level - a) / (b - a), y]);
      if ((b < level) !== (d < level)) pts.push([x + 1, y + (level - b) / (d - b)]);
      if ((e < level) !== (d < level)) pts.push([x + (level - e) / (d - e), y + 1]);
      if ((a < level) !== (e < level)) pts.push([x, y + (level - a) / (e - a)]);
      for (let i = 0; i + 1 < pts.length; i += 2) {
        g.moveTo(pts[i][0] * step, pts[i][1] * step);
        g.lineTo(pts[i + 1][0] * step, pts[i + 1][1] * step);
      }
    }
    g.strokeStyle = li % 4 === 3 ? 'rgba(112,76,40,.62)' : 'rgba(112,76,40,.3)';
    g.lineWidth = li % 4 === 3 ? 1.6 : 1;
    g.stroke();
  }

  // Wadi
  g.lineCap = g.lineJoin = 'round';
  smoothPath(g, wadi); g.strokeStyle = 'rgba(150,118,76,.5)'; g.lineWidth = 34; g.stroke();
  smoothPath(g, wadi); g.strokeStyle = '#c9ab76'; g.lineWidth = 24; g.stroke();
  smoothPath(g, wadi); g.setLineDash([14, 12]); g.strokeStyle = 'rgba(94,120,120,.75)'; g.lineWidth = 3; g.stroke(); g.setLineDash([]);

  // Pisten
  const base = (t) => map.bases.find((b) => b.team === t);
  const road = (nodes) => {
    const pts = [];
    nodes.filter(Boolean).forEach((q, i, arr) => {
      pts.push(P(q.x, q.z));
      const nx = arr[i + 1];
      if (nx) pts.push(P((q.x + nx.x) / 2 + (rand() - .5) * 70, (q.z + nx.z) / 2 + (rand() - .5) * 70));
    });
    if (pts.length < 2) return;
    smoothPath(g, pts); g.strokeStyle = 'rgba(92,64,36,.75)'; g.lineWidth = 9; g.stroke();
    smoothPath(g, pts); g.strokeStyle = '#eee0bd'; g.lineWidth = 5; g.stroke();
  };
  road([base('kestrel'), flag('B'), flag('A'), flag('C'), base('garde')]);
  road([base('kestrel'), flag('E'), flag('C')]);
  road([flag('B'), flag('D'), base('garde')]);

  // Orte
  const blob = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); };
  const house = (x, y, w, hh, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#6b4a2c'; g.fillRect(-w / 2, -hh / 2, w, hh); g.restore(); };
  for (const f of map.flags) {
    const [x, y] = P(f.x, f.z);
    if (f.id === 'A') {
      for (let i = 0; i < 90; i++) blob(x + (rand() - .5) * 80, y + (rand() - .5) * 60, 2 + rand() * 4, 'rgba(94,108,52,.75)');
      g.beginPath(); g.ellipse(x + 6, y + 4, 17, 11, .4, 0, 7); g.fillStyle = '#6f98a0'; g.fill();
    } else if (f.id === 'C') {
      for (const [dx, dy] of [[-16, -8], [6, -16], [12, 10]]) { blob(x + dx, y + dy, 9, '#6b4a2c'); blob(x + dx, y + dy, 4, '#cdb58a'); }
      house(x - 14, y + 16, 22, 10, 0);
    } else if (f.id === 'D') {
      house(x + 12, y + 10, 18, 14, .2);
      g.beginPath(); g.arc(x - 6, y - 4, 12, .6, 3.6); g.strokeStyle = '#6b4a2c'; g.lineWidth = 5; g.stroke(); blob(x - 6, y - 4, 3, '#6b4a2c');
    } else if (f.id === 'E') {
      g.save(); g.translate(x, y); g.rotate(-.9); g.fillStyle = '#6b4a2c'; g.fillRect(-28, -10, 56, 4); g.fillRect(-28, 6, 56, 4); g.restore();
    } else {
      for (let i = 0; i < 20; i++) house(x + (rand() - .5) * 78, y + (rand() - .5) * 70, 7 + rand() * 10, 6 + rand() * 8, .3 + (rand() < .5 ? 0 : 1.57));
    }
  }
  for (const b of map.bases) {
    const [x, y] = P(b.x, b.z);
    if (b.team === 'kestrel') {
      g.save(); g.translate(x - 8, y + 4); g.rotate(-.35); g.fillStyle = '#8d7452'; g.fillRect(-70, -12, 140, 24);
      g.setLineDash([10, 8]); g.strokeStyle = '#eee0bd'; g.lineWidth = 2; g.beginPath(); g.moveTo(-64, 0); g.lineTo(64, 0); g.stroke(); g.restore();
    } else for (let i = 0; i < 7; i++) house(x + (i % 4) * 18 - 30, y + Math.floor(i / 4) * 22 - 6, 14, 16, 0);
  }

  // Gitter alle 128 m
  g.strokeStyle = 'rgba(60,42,24,.2)'; g.lineWidth = 1;
  g.fillStyle = 'rgba(60,42,24,.6)'; g.font = '600 15px "DCBV Archivo", sans-serif';
  for (let i = 1; i < 8; i++) {
    const v = i * 128 + .5;
    g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.moveTo(0, v); g.lineTo(S, v); g.stroke();
    g.fillText(`0${i}`, v + 4, 18); g.fillText(`${i}0`, 4, v - 4);
  }
  return c;
}

export function unitShape(g, kind, s) {
  g.beginPath();
  if (kind === 'tank') { g.rect(-s * .8, -s * .7, s * 1.6, s * 1.9); g.rect(-s * .18, -s * 1.8, s * .36, s * 1.2); }
  else if (kind === 'car') { g.rect(-s * .65, -s * .95, s * 1.3, s * 1.9); }
  else if (kind === 'heli') { g.moveTo(0, -s * 1.5); g.lineTo(s * .45, -s * .2); g.lineTo(s * 1.5, 0); g.lineTo(s * 1.5, s * .35); g.lineTo(s * .35, s * .45); g.lineTo(s * .2, s * 1.5); g.lineTo(-s * .2, s * 1.5); g.lineTo(-s * .35, s * .45); g.lineTo(-s * 1.5, s * .35); g.lineTo(-s * 1.5, 0); g.lineTo(-s * .45, -s * .2); g.closePath(); }
  else { g.moveTo(0, -s); g.lineTo(s * .75, s * .75); g.lineTo(0, s * .35); g.lineTo(-s * .75, s * .75); g.closePath(); }
}

export class Minimap {
  constructor(canvas, data, getBase) {
    this.canvas = canvas; this.g = canvas.getContext('2d'); this.data = data; this.getBase = getBase;
    this.size = 0; this.last = 0;
    new ResizeObserver(([e]) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      this.size = e.contentRect.width; this.dpr = dpr;
      canvas.width = canvas.height = Math.round(this.size * dpr);
      this.last = 0;
    }).observe(canvas);
  }

  draw(state, now, colors) {
    if (now - this.last < 33 || !this.size || !state.pos) return; // höchstens 30 Hz
    this.last = now;
    const g = this.g, map = this.data.map, W = this.size, c = W / 2;
    const radius = state.vehicle ? 230 : 130, ppm = c / radius;
    const rot = -(state.heading || 0), cos = Math.cos(rot), sin = Math.sin(rot);
    const base = this.getBase(), k = base.width / map.size;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#b39c74';
    g.fillRect(0, 0, W, W);
    g.save();
    g.translate(c, c); g.rotate(rot); g.scale(ppm / k, ppm / k);
    g.drawImage(base, -(state.pos.x + map.size / 2) * k, -(state.pos.z + map.size / 2) * k);
    g.restore();

    // Flaggen, am Rand festgehalten
    const lim = c - 11, flags = state.flags;
    if (flags) for (let i = 0; i < flags.length; i++) {
      const f = flags[i], dx = (f.x - state.pos.x) * ppm, dz = (f.z - state.pos.z) * ppm;
      let x = dx * cos - dz * sin, y = dx * sin + dz * cos;
      const m = Math.max(Math.abs(x), Math.abs(y));
      if (m > lim) { x *= lim / m; y *= lim / m; }
      g.fillStyle = colors[f.owner] || '#f2e8d5';
      g.strokeStyle = f.contested ? '#ffc531' : '#1c140d';
      g.lineWidth = 2;
      g.fillRect(c + x - 8, c + y - 8, 16, 16); g.strokeRect(c + x - 8, c + y - 8, 16, 16);
      g.fillStyle = '#1c140d'; g.font = '800 12px "DCBV Archivo", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(f.letter || f.id, c + x, c + y + .5);
    }

    const units = state.units;
    if (units) for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.me) continue;
      const dx = (u.x - state.pos.x) * ppm, dz = (u.z - state.pos.z) * ppm;
      const x = dx * cos - dz * sin, y = dx * sin + dz * cos;
      if (Math.abs(x) > c || Math.abs(y) > c) continue;
      const kind = this.data.vehicles[u.kind]?.kind || u.kind;
      g.save(); g.translate(c + x, c + y); g.rotate((u.heading || 0) + rot);
      unitShape(g, kind, 5.5);
      g.lineWidth = 2.5; g.strokeStyle = u.squad ? '#f2e8d5' : '#1c140d'; g.stroke();
      g.fillStyle = colors[u.team] || '#f2e8d5'; g.fill();
      g.restore();
    }

    // Eigene Position
    g.save(); g.translate(c, c);
    unitShape(g, 'soldier', 9);
    g.lineWidth = 3; g.strokeStyle = '#1c140d'; g.stroke(); g.fillStyle = '#ffc531'; g.fill();
    g.restore();

    // Nordmarke
    const nx = sin, ny = -cos, m = (c - 10) / Math.max(Math.abs(nx), Math.abs(ny));
    g.fillStyle = '#1c140d'; g.beginPath(); g.arc(c + nx * m, c + ny * m, 8, 0, 7); g.fill();
    g.fillStyle = '#f2e8d5'; g.font = '800 11px "DCBV Archivo", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', c + nx * m, c + ny * m + .5);
  }
}
