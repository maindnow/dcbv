// Grundriss von Broken Valley. Wird vom Bake-Werkzeug (tools/world/bake.mjs) und vom Spiel gemeinsam benutzt.
export const SIZE = 1024, HALF = 512, N = 1025, FLOOR = 14, WATER_Y = 8.1;
export const HMIN = -20, HMAX = 180; // Wertebereich der 16-Bit-Hoehenkarte

export const cr = (p, s) => { // Catmull-Rom, gleichmaessig abgetastet
  const o = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / s));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  o.push(p[p.length - 1]); return o;
};

export const WADI = cr([[-70, -560], [-85, -430], [-45, -300], [-62, -190], [-25, -90], [-20, 20], [-72, 130], [-90, 260], [-48, 380], [-80, 560]], 6);
export const ROADS = [
  { w: 4.2, p: cr([[-330, 205], [-270, 235], [-190, 262], [-118, 262], [-62, 262], [10, 246], [90, 205], [132, 160], [190, 120], [245, 65], [300, -40], [335, -150], [345, -185]], 5) }, // Hauptstrasse Flugfeld - Bruecke - Pumpstation - Depot
  { w: 3.4, p: cr([[-345, 180], [-320, 90], [-285, -40], [-230, -120], [-185, -140], [-150, -140], [-112, -150], [-60, -190], [-10, -215], [40, -210], [105, -225], [120, -270], [92, -312], [62, -300]], 5) }, // Dorf - Furt - Radarhuegel
  { w: 3.4, p: cr([[-150, -128], [-128, -80], [-98, -30], [-78, 20], [-74, 62]], 5) }, // Dorf - Oase
  { w: 3.4, p: cr([[120, -240], [190, -235], [270, -215], [345, -198]], 5) }, // Radar - Depot
  { w: 3.0, p: cr([[132, 152], [90, 110], [52, 62], [40, 30]], 5) }, // Pumpstation - Oase
];
// Ebene Flaechen: x, z, Radius, Uebergang, Hoehe
export const PADS = [
  { x: -405, z: 208, r: 82, f: 40, h: 16 }, { x: 405, z: -200, r: 82, f: 40, h: 16 },
  { x: -150, z: -140, r: 56, f: 34, h: 15 }, { x: 160, z: 150, r: 48, f: 30, h: 14.5 },
  { x: 60, z: -300, r: 30, f: 16, h: 46 }, { x: -20, z: 20, r: 0, f: 0, h: 0 },
  { x: -118, z: 262, r: 12, f: 16, h: 15.4 }, { x: -60, z: 262, r: 12, f: 16, h: 15.4 },
];
export const MESAS = [
  { x: 60, z: -300, r: 58, h: 34 }, { x: -268, z: 40, r: 46, h: 40 }, { x: 262, z: -78, r: 34, h: 30, }, { x: -310, z: -330, r: 92, h: 62 },
  { x: 330, z: 330, r: 105, h: 66 }, { x: 205, z: -420, r: 66, h: 52 }, { x: -230, z: 420, r: 76, h: 48 }, { x: 130, z: 400, r: 48, h: 34 },
  { x: -400, z: -60, r: 52, h: 46 }, { x: 420, z: 60, r: 58, h: 50 }, { x: 95, z: -70, r: 24, h: 16 }, { x: -130, z: 80, r: 17, h: 13 }, { x: 60, z: 320, r: 20, h: 15 },
];
export const OASIS = { x: -20, z: 20, rx: 40, rz: 27 };

export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function distToPath(path, x, z) {
  let best = 1e9, bi = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); if (d < best) { best = d; bi = i + t; }
  }
  return [best, bi];
}
