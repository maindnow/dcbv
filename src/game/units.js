// Figuren: Bewegung, Ausruestung, Waffenhandhabung. Spieler und Bots nutzen denselben Code.
import { weaponStats } from './arms.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export const EYE = { stand: 1.66, crouch: 1.12, swim: .35 };
export const neutral = () => ({ f: 0, r: 0, up: 0, yaw: 0, px: 0, py: 0, brake: false });
export class Unit {
  constructor(name, team, o = {}) { Object.assign(this, { name, team, isMe: false, bot: true, alive: false, hp: 0, p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, h: 1.8, eye: 1.66, stance: 'stand', ground: true, stamina: 1, veh: null, seat: -1, k: 0, d: 0, score: 0, respawn: 0, slots: [], active: 0, inv: {}, ads: 0, spread: 0, cd: 0, rl: 0, rlMax: 1, kick: 0, stepT: 0, spotted: 0, lastShot: -9, lastHurt: -9, swim: false, chute: false, anim: 0, shots: 0, throwT: 0, draw: 0, trig: false, dmgBy: new Map() }, o); }
  get w() { return this.inv[this.slots[this.active]]; }
  // Abklingzeit gehoert zur Waffe, damit der Wechsel sofort wirkt
  get cd() { return this.w?.cd ?? 0; } set cd(v) { if (this.inv && this.w) this.w.cd = v; }
  equip(data, classId, lo = {}) {
    const c = data.classes[classId], prim = c.primary.includes(lo.primary) ? lo.primary : c.primary[0], sec = c.secondary.includes(lo.secondary) ? lo.secondary : c.secondary[0], gad = c.gadgets; this.classId = classId; this.inv = {}; this.slots = [prim, sec, ...gad.filter(g => g !== 'splitter')]; for (const id of [...this.slots, ...(gad.includes('splitter') ? ['splitter'] : [])]) { const s = weaponStats(data, id, lo.attachments?.[id]); this.inv[id] = { s, ammo: s.mag ?? 1, reserve: s.reserve ?? 0 }; } this.grenades = c.grenades || 0; this.active = 0; this.rl = 0; this.cd = .3; this.draw = .5; this.loadout = lo;
  }
}
export function lookDir(u, o = {}) { const c = Math.cos(u.pitch); o.x = -Math.sin(u.yaw) * c; o.y = Math.sin(u.pitch); o.z = -Math.cos(u.yaw) * c; return o; }
export function moveUnit(g, u, c, dt) {
  const ph = g.ph, p = u.p, v = u.v, w = u.w?.s, depth = ph.water(p.x, p.z) - p.y; u.swim = depth > 1.25; const crouch = c.crouch && !u.swim, wantAim = c.aim && u.draw <= 0 && w && w.type !== 'gadget' && !u.swim;
  let sprint = c.sprint && c.y > .3 && !crouch && !wantAim && u.stamina > .03 && !c.fire && u.rl <= 0; u.stamina = clamp(u.stamina + (sprint ? -.085 : .16) * dt, 0, 1); if (u.stamina <= .03) sprint = false; u.sprint = sprint;
  u.ads = clamp(u.ads + (wantAim && u.rl <= 0 ? dt / (w.adsTime || .2) : -dt / .16), 0, 1); u.stance = u.swim ? 'swim' : crouch ? 'crouch' : 'stand'; u.eye = lerp(u.eye, EYE[u.stance], 1 - Math.exp(-13 * dt)); u.h = u.stance === 'stand' ? 1.8 : u.stance === 'crouch' ? 1.28 : .5;
  let sp = u.swim ? 2.1 : crouch ? 2.3 : sprint ? 7.1 : 4.6; if (u.ads > .3 && !u.swim) sp *= .62; if (w?.type === 'lmg') sp *= .9; if (depth > .5) sp *= .7; const l = Math.max(1, Math.hypot(c.x, c.y)), sy = Math.sin(u.yaw), cy = Math.cos(u.yaw), wx = (c.x * cy - c.y * sy) / l * sp, wz = (-c.x * sy - c.y * cy) / l * sp, k = 1 - Math.exp(-(u.ground || u.swim ? 11 : 1.1) * dt); v.x += (wx - v.x) * k; v.z += (wz - v.z) * k;
  if (u.swim) { v.y += ((depth - 1.45) * 4 - v.y) * Math.min(1, 6 * dt); } else { v.y -= 13.5 * dt; if (u.ground && c.jump && !crouch) { v.y = 5.1; u.ground = false; g.sfx('jump', p, .5); } if (u.chute) { v.y = Math.max(v.y, -5.2); if (u.ground) u.chute = false; } else if (v.y < -11 && p.y - ph.height(p.x, p.z) > 9) u.chute = true; }
  const n = Math.max(1, Math.ceil(Math.hypot(v.x, v.z) * dt / .25)); for (let i = 0; i < n; i++) { p.x += v.x * dt / n; p.z += v.z * dt / n; ph.push(p, .34, u.h, u.ground ? .55 : .25); } g.pushVehicles(u); p.y += v.y * dt; p.x = clamp(p.x, -506, 506); p.z = clamp(p.z, -506, 506);
  const gy = ph.ground(p.x, p.z, p.y + .56, .2), box = ph.groundBox; if (u.swim) { u.ground = false; if (p.y < gy) p.y = gy; } else if (p.y <= gy + (u.ground && v.y <= 0 ? .42 : 0)) { if (!u.ground) { if (v.y < -9.5 && !u.chute) g.hurt(u, (-v.y - 9.5) * 13, null, 'Sturz'); if (v.y < -3) g.sfx('land', p, Math.min(1, -v.y / 9)); u.land = Math.min(1, -v.y / 9); } p.y = gy; v.y = 0; u.ground = true; u.chute = false; } else u.ground = false;
  if (u.ground && !box) { const m = ph.normal(p.x, p.z, _n); if (m.y < .66) { v.x += m.x * 34 * dt; v.z += m.z * 34 * dt; } }
  const s = Math.hypot(v.x, v.z); u.speed = s; if (u.ground && s > 1) { u.stepT += s * dt; if (u.stepT > (sprint ? 2.5 : crouch ? 1.6 : 2.05)) { u.stepT = 0; g.sfx('step_' + (depth > .1 ? 'water' : box ? (box.mat === 'metal' ? 'metal' : 'stone') : 'sand'), p, u.isMe ? .35 : crouch ? .25 : .8, 4); if (sprint && !box && g.fx && Math.random() < .5) g.fx.dust(p.x, p.y, p.z, v.x * .1, v.z * .1, .25); } }
}
export function handleWeapon(g, u, c, dt) {
  const it = u.w; for (const k in u.inv) u.inv[k].cd = Math.max(-1, (u.inv[k].cd || 0) - dt); u.draw -= dt; u.throwT -= dt; u.spread = Math.max(0, u.spread - dt * 5.5); u.kick = Math.max(0, u.kick - dt * 6); if (!it) return; const w = it.s;
  if (u.rl > 0) { const before = u.rl; u.rl -= dt; if (u.isMe) { const a = 1 - before / u.rlMax, b = 1 - u.rl / u.rlMax; for (const [t, n] of [[.12, 'reload_mag_out'], [.55, 'reload_mag_in'], [.84, 'reload_bolt']]) if (a < t && b >= t) g.sfx(n, null, .8); } if (u.rl <= 0) { const n = Math.min(w.mag - it.ammo, it.reserve); it.ammo += n; it.reserve -= n; } }
  if ((c.reload || (it.ammo <= 0 && !c.fire)) && u.rl <= 0 && w.mag && it.ammo < w.mag && it.reserve > 0 && w.type !== 'gadget' && u.cd < .25) { u.rl = u.rlMax = w.reload || 2; if (!u.isMe) g.sfx('reload_mag_in', u.p, .5); }
  if (c.grenade && u.grenades > 0 && u.throwT <= 0 && u.inv.splitter) { u.grenades--; u.throwT = .9; u.rl = 0; const d = lookDir(u, _d), s = u.inv.splitter.s; g.sfx('grenade_pin', u.isMe ? null : u.p, .7); g.arms.shoot({ x: u.p.x + d.x * .5, y: u.p.y + u.eye + .05, z: u.p.z + d.z * .5, dx: d.x, dy: d.y + .22, dz: d.z, w: s, by: u, inherit: { x: u.v.x * .7, y: 0, z: u.v.z * .7 } }); }
  const edge = c.fire && !u.trig; u.trig = c.fire; if (!c.fire || u.draw > 0 || u.sprint || u.swim || u.throwT > .4) return;
  if (w.type === 'gadget') { g.gadget(u, w, dt, edge); return; }
  if (it.ammo <= 0) { if (edge && u.isMe) g.sfx('dry_fire', null, 1); return; } if (u.rl > 0) { if (w.type === 'shotgun' && edge && it.ammo > 0) u.rl = 0; else return; } if (u.cd > 0 || (!w.auto && !edge && !u.bot)) return;
  u.cd = 60 / w.rpm * (u.bot && !w.auto ? 1.4 : 1); it.ammo--; u.shots++; const d = lookDir(u, _d), mv = Math.min(1.8, u.speed * .22), sp = lerp((w.spreadHip + mv) * (u.stance === 'crouch' ? .75 : 1), w.spreadAds * (1 + mv * .5), u.ads) + u.spread * lerp(1, .22, u.ads) + (u.ground ? 0 : 2.5) + (u.aimErr || 0); const m = u.isMe && g.muzzle ? g.muzzle() : { x: u.p.x + d.x * .75 + Math.cos(u.yaw) * .12, y: u.p.y + u.eye - .16 + d.y * .75, z: u.p.z + d.z * .75 - Math.sin(u.yaw) * .12 };
  g.arms.shoot({ x: u.p.x + d.x * .2, y: u.p.y + u.eye, z: u.p.z + d.z * .2, dx: d.x, dy: d.y, dz: d.z, w, by: u, spread: sp, mx: m.x, my: m.y, mz: m.z, tracer: u.shots % (w.type === 'lmg' ? 2 : 3) === 0 && !w.silent || w.type === 'sniper' });
  u.spread = Math.min(2.4, u.spread + w.recoil[0] * .32); u.kick = 1; u.lastShot = g.time; if (!w.silent) u.spotted = Math.max(u.spotted, 2); g.fx?.muzzle(m.x, m.y, m.z, d.x, d.y, d.z, w.type === 'pistol' ? .7 : w.type === 'launcher' ? 2 : 1, w.silent); g.sfx(w.sound, u.isMe ? null : m, 1, w.silent ? 4 : 14); g.onShot?.(u, w);
}
const _d = {}, _n = {};
