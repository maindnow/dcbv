// Waffenwerte mit Zubehoer, Geschosse, Explosionen, Schaden. Ohne Browser lauffaehig.
import { WATER_Y, mulberry } from '../world/layout.js';
const D2R = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function weaponStats(data, id, attach = {}) {
  const w = { id, ...data.weapons[id] }; w.recoil = [...(w.recoil || [0, 0])]; w.parts = [];
  for (const a of Object.values(attach || {})) { const d = data.attachments[a]; if (!d || !w.attach?.includes(a)) continue; w.parts.push(a); if (d.recoil) w.recoil = w.recoil.map(r => r * d.recoil); for (const k of ['velocity', 'damage', 'spreadHip', 'adsTime']) if (d[k]) w[k] *= d[k]; if (d.adsFov) w.adsFov = d.adsFov; if (d.silent) { w.silent = true; w.sound = 'shot_silenced'; } if (d.scope) w.scope = d.scope; if (d.slot === 'top') w.top = a; }
  return w;
}
export const falloff = (w, d) => { const f = w.falloff; return !f || d <= f[0] ? 1 : lerp(1, f[2], clamp((d - f[0]) / (f[1] - f[0]), 0, 1)); };
export class Arms {
  constructor(g) { this.g = g; this.list = []; this.pool = []; }
  // o: {x,y,z, dx,dy,dz, w, by, spread(Grad), skip(Fahrzeug), mx,my,mz (sichtbare Muendung), tracer}
  shoot(o) {
    if (this.g.vorgabe) Object.assign(o, this.g.vorgabe.o); o.keim ??= Math.random() * 65536 | 0; this.g.netz?.schuss(o); const w = o.w, n = w.pellets || 1, R = mulberry(o.keim); for (let i = 0; i < n; i++) {
      const p = this.pool.pop() || {}, a = R() * 6.283, s = Math.tan((o.spread || 0) * D2R) * Math.sqrt(R()); let ux = -o.dz, uz = o.dx; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; const vx = -uz * o.dy, vy = uz * o.dx - ux * o.dz, vz = ux * o.dy, c = Math.cos(a) * s, d = Math.sin(a) * s; let x = o.dx + ux * c + vx * d, y = o.dy + vy * d, z = o.dz + uz * c + vz * d; const m = Math.hypot(x, y, z), V = w.velocity || 800;
      Object.assign(p, { x: o.x, y: o.y, z: o.z, vx: x / m * V, vy: y / m * V, vz: z / m * V, g: 9.81 * (w.gravity ?? 1), w, by: o.by, skip: o.skip || null, life: w.projectile ? 9 : 2.4, dist: 0, kind: w.projectile || (w.type === 'grenade' ? 'grenade' : 'bullet'), ox: (o.mx ?? o.x) - o.x, oy: (o.my ?? o.y) - o.y, oz: (o.mz ?? o.z) - o.z, tr: o.tracer !== false, heard: false, fuse: w.fuse || 0, lock: o.lock || null, age: 0, name: w.name, pid: o.pid || 0, zurueck: o.zurueck || 0, fremd: !!o.fremd }); if (p.kind === 'grenade' || o.inherit) { const q = o.inherit; if (q) { p.vx += q.x; p.vy += q.y; p.vz += q.z; } } this.list.push(p);
    }
  }
  update(dt) {
    const g = this.g, L = this.list; for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; if (this.step(p, dt)) { L[i] = L[L.length - 1]; L.pop(); this.pool.push(p); } else if (g.fx) this.draw(p); }
  }
  draw(p) { const fx = this.g.fx, k = Math.max(0, 1 - p.dist / 40), sp = Math.hypot(p.vx, p.vy, p.vz); if (p.kind === 'bullet') { if (p.tr) fx.tracer(p.x + p.ox * k, p.y + p.oy * k, p.z + p.oz * k, p.vx, p.vy, p.vz, Math.min(p.dist * .8, sp * .011), p.by?.team === 'garde'); } else if (p.kind !== 'grenade') { fx.trail(p.x + p.ox * k, p.y + p.oy * k, p.z + p.oz * k, p.kind === 'shell' ? .55 : .9); fx.tracer(p.x + p.ox * k, p.y + p.oy * k, p.z + p.oz * k, p.vx, p.vy, p.vz, p.kind === 'shell' ? 5 : 2); } }
  step(p, dt) {
    const g = this.g, ph = g.ph; p.life -= dt; p.age += dt; if (p.fuse > 0 && (p.fuse -= dt) <= 0) { this.boom(p, p.x, p.y, p.z); return true; } if (p.life <= 0) return true;
    if (p.lock?.alive && p.age > .15) { const t = p.lock.pos, dx = t.x - p.x, dy = t.y + .6 - p.y, dz = t.z - p.z, l = Math.hypot(dx, dy, dz) || 1, s = Math.hypot(p.vx, p.vy, p.vz), k = 1 - Math.exp(-1.9 * dt); if ((dx * p.vx + dy * p.vy + dz * p.vz) / l / s > .5) { p.vx = lerp(p.vx, dx / l * s, k); p.vy = lerp(p.vy, dy / l * s, k); p.vz = lerp(p.vz, dz / l * s, k); } }
    p.vy -= p.g * dt; if (p.kind === 'rocket' && p.w.id !== 'donner') { const s = Math.hypot(p.vx, p.vy, p.vz), k = 1 + 60 * dt / s * (s < 230 ? 1 : 0); p.vx *= k; p.vy *= k; p.vz *= k; }
    const sx = p.vx * dt, sy = p.vy * dt, sz = p.vz * dt, len = Math.hypot(sx, sy, sz); if (len < 1e-5) return false; const dx = sx / len, dy = sy / len, dz = sz / len; const h = ph.ray(p.x, p.y, p.z, dx, dy, dz, len); let t = h ? h.t : len + 1e-4, H = h ? { x: h.x, y: h.y, z: h.z, nx: h.nx, ny: h.ny, nz: h.nz, mat: h.mat, box: h.box } : null, unit = null, head = false, veh = null;
    if (p.kind !== 'grenade') {
      for (const u of g.units) { if (!u.alive || u === p.by || (u.veh && !g.exposed(u))) continue; const f = g.feet(u, _f); if (p.zurueck) g.netz.frueher(u.veh || u, p.zurueck, f); const cx = f.x - p.x, cz = f.z - p.z, al = cx * dx + (f.y + .9 - p.y) * dy + cz * dz; if (al < -1.2 || al > len + 1.2) continue; const H1 = u.veh ? 1.05 : u.h, r = this.capsule(p, dx, dy, dz, t, f, H1); if (r) { t = r.t; unit = u; head = r.head; veh = null; } }
      for (const v of g.vehicles) { if (v === p.skip && p.age < .4) continue; const q = p.zurueck ? g.netz.frueher(v, p.zurueck, Object.assign(_q, v.pos)) : v.pos, al = (q.x - p.x) * dx + (q.y - p.y) * dy + (q.z - p.z) * dz; if (al < -9 || al > len + 9) continue; const r = g.rayVehicle(v, p.x + v.pos.x - q.x, p.y + v.pos.y - q.y, p.z + v.pos.z - q.z, dx, dy, dz, t); if (r >= 0 && r < t) { t = r; veh = v; unit = null; } }
    }
    const wy = ph.water(p.x + sx, p.z + sz); if (!unit && !veh && wy > 0 && p.y > wy && p.y + dy * Math.min(t, len) < wy) { const q = (p.y - wy) / -dy, m = { x: p.x + dx * q, y: wy, z: p.z + dz * q, nx: 0, ny: 1, nz: 0, mat: 'water' }; if (p.w.splash) { this.boom(p, m.x, m.y, m.z, true); return true; } g.fx?.impact(m, 1.6); if (p.kind !== 'grenade') { g.sfx('splash', m, .3); return true; } }
    if (!p.heard && p.kind !== 'grenade') g.passBy?.(p, dx, dy, dz, Math.min(t, len));
    if (t <= len) {
      const x = p.x + dx * t, y = p.y + dy * t, z = p.z + dz * t; p.dist += t;
      if (p.kind === 'grenade') { const n = p.vx * H.nx + p.vy * H.ny + p.vz * H.nz; p.x = x + H.nx * .06; p.y = y + H.ny * .06; p.z = z + H.nz * .06; p.vx = (p.vx - 1.4 * n * H.nx) * .55; p.vy = (p.vy - 1.4 * n * H.ny) * .55; p.vz = (p.vz - 1.4 * n * H.nz) * .55; if (Math.abs(n) > 2) g.sfx('grenade_bounce', p, .6); return false; }
      if (p.w.splash) { if (veh) this.hitVehicle(veh, p, p.w.damage, x, y, z); else if (unit) g.hurt(unit, p.w.damage, p.by, p.name, { x: -dx, y: 0, z: -dz }); this.boom(p, x - dx * .15, y - dy * .15, z - dz * .15, false, veh); return true; }
      const dmg = p.w.damage * falloff(p.w, p.dist);
      if (unit) { g.fx?.impact({ x, y, z, nx: -dx, ny: -dy, nz: -dz, mat: 'flesh' }); g.sfx(head ? 'headshot' : 'impact_flesh', { x, y, z }, .7); g.hurt(unit, dmg * (head ? p.w.head || 2 : 1), p.by, p.name, { x: -dx, y: 0, z: -dz }, head); }
      else if (veh) { this.hitVehicle(veh, p, dmg, x, y, z); g.fx?.impact({ x, y, z, nx: -dx, ny: -dy, nz: -dz, mat: 'metal' }); g.sfx('impact_metal', { x, y, z }, .8); }
      else { g.fx?.impact(H, p.w.vsArmor ? 1.7 : 1); if (H.box?.dyn) ph.anstoss?.(H.box, dx, dy, dz, x, y, z, p.w); else if (p.w.vsArmor >= .3) g.spreng(x, y, z, .19, 'kugel'); const m = H.mat === 'metal' ? 'metal' : H.mat === 'sand' ? 'sand' : 'stone'; g.sfx('impact_' + m, H, .7); if (m !== 'sand' && Math.random() < .25) g.sfx('ricochet', H, .5); } return true;
    }
    p.x += sx; p.y += sy; p.z += sz; p.dist += len; return Math.abs(p.x) > 1400 || Math.abs(p.z) > 1400 || p.y < -30;
  }
  capsule(p, dx, dy, dz, max, f, h) { // Kopfkugel, dann Rumpfzylinder
    const hy = f.y + h - .13, a = (f.x - p.x) * dx + (hy - p.y) * dy + (f.z - p.z) * dz; let best = null; if (a > 0) { const ex = p.x + dx * a - f.x, ey = p.y + dy * a - hy, ez = p.z + dz * a - f.z, q = .155 ** 2 - ex * ex - ey * ey - ez * ez; if (q > 0) { const t = a - Math.sqrt(q); if (t >= 0 && t < max) best = { t, head: true }; } }
    const ox = p.x - f.x, oz = p.z - f.z, A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - .27 ** 2, D = B * B - A * C; if (A > 1e-6 && D > 0) { const t = (-B - Math.sqrt(D)) / A, y = p.y + dy * t; if (t >= 0 && t < (best ? best.t : max) && y > f.y && y < f.y + h - .22) best = { t, head: false }; } return best;
  }
  hitVehicle(v, p, dmg, x, y, z) {
    const A = v.def.armor ?? 1; let k = p.w.splash > 2 ? 1 : v.kind === 'tank' ? (p.w.vsArmor || .02) * .35 : Math.max(A, p.w.vsArmor || 0); if (v.kind === 'tank' && p.w.splash > 2) { const l = v.body.inv(p.vx, p.vy, p.vz, {}), s = Math.hypot(p.vx, p.vy, p.vz); if (l.z / s < -.6) k = 1.45; else if (l.y / s < -.6) k = 1.3; } // Heck und Dach
    if (p.by && p.by.team === v.team && v.alive) k = 0; if (k) v.lastW = p.name; v.damage(dmg * k, p.by); void x; void y; void z;
  }
  boom(p, x, y, z, water, direct) { const g = this.g, k = p.w.splash / 6; if (g.netz?.knall(p, x, y, z, water) === false) return; g.fx?.explosion(x, y, z, clamp(k, .3, 1.5), water); g.sfx(k > .8 ? 'explosion_big' : 'explosion_small', { x, y, z }, clamp(k, .5, 1.1), 12); g.shakeAt({ x, y, z }, k * .8); g.blast(x, y, z, p.w.splash, p.w.type === 'grenade' ? p.w.damage : Math.min(150, p.w.damage * .6), p.by, p.name, null, direct); if (!water && !direct) g.spreng(x, y, z, p.w.splash > 3 ? p.kind === 'shell' ? 1.25 : p.kind === 'grenade' ? .7 : 1.05 : .24, p.w.splash > 3 ? p.kind === 'shell' ? 'panzer' : p.kind === 'grenade' ? 'granate' : 'rakete' : 'kugel'); }
}
const _f = {}, _q = {}; void WATER_Y;
