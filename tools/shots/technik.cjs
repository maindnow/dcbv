// Misst die Wirkung jeder Grafiktechnik: dieselbe Szene mit und ohne (?aus=…). Umgebungsvariablen: SZ (Szene), NAME, N (Bilder zum Einschwingen)
const SZ = {
  dorf: { v: [-14, 1.7, 16], t: [-2, 1.9, -4], f: 62 }, wand: { v: [-5, 1.5, 6], t: [-9, 1.4, -1], f: 50 }, oase: { wasser: 1, f: 58 }, sonne: { sonne: 1, f: 60 }, figur: { figur: 1, f: 34 }, explosion: { v: [-20, 2.2, 20], t: [0, 3, 0], f: 60, boom: 1 }, fahrt: { fahrt: 1, f: 70 },
};
module.exports = async h => {
  await h.page.addStyleTag({ content: '#ui, .ui-root, .screen, .hud { visibility: hidden !important }' });
  const s = SZ[process.env.SZ]; const info = await h.ev(async ([s, N]) => {
    let sd = 7; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const g = DCBV.g, cam = DCBV.cam, W = DCBV.w, ph = g.ph, B = g.flags.find(f => f.id === 'B'), T = DCBV.api.THREE, P = new T.Vector3(), L = new T.Vector3(), sun = W.sky.uSun.value, on = (x, z) => ph.height(x, z), upd = g.update.bind(g); g.update = () => { };
    if (s.v) { P.set(B.x + s.v[0], 0, B.z + s.v[2]); P.y = on(P.x, P.z) + s.v[1]; L.set(B.x + s.t[0], 0, B.z + s.t[2]); L.y = on(L.x, L.z) + s.t[1]; }
    let ox = 0, oz = 0, best = 1e9; for (let x = -480; x < 480; x += 8) for (let z = -480; z < 480; z += 8) { const d = ph.water(x, z) - ph.height(x, z); if (d > .6) { ox += x; oz += z; best++; } } const nW = best - 1e9; ox /= nW; oz /= nW;
    if (s.wasser || s.sonne) { const l = Math.hypot(sun.x, sun.z), sx = sun.x / l, sz = sun.z / l; let r = 5; while (ph.water(ox - sx * r, oz - sz * r) > ph.height(ox - sx * r, oz - sz * r) && r < 120) r += 1; P.set(ox - sx * (r + 3), 0, oz - sz * (r + 3)); P.y = Math.max(on(P.x, P.z), ph.water(P.x, P.z)) + 1.6; if (s.sonne) L.copy(P).addScaledVector(new T.Vector3(sx, .32, sz), 40); else L.set(ox + sx * 20, P.y - .6, oz + sz * 20); }
    if (s.figur) { const l = Math.hypot(sun.x, sun.z), sx = sun.x / l, sz = sun.z / l; let i = 0; for (const u of g.units) { if (u.veh) g.leave(u, true); u.alive = true; u.hp = 100; u.speed = 0; u.v.x = u.v.y = u.v.z = 0; u.ground = true; u.p.x = B.x - 12 + (i % 3 - 1) * 1.1 * sz; u.p.z = B.z + 14 - (i % 3 - 1) * 1.1 * sx; if (i > 2) u.p.x += 400; u.p.y = on(u.p.x, u.p.z); u.yaw = Math.atan2(sx, sz) + .5; i++; } P.set(B.x - 12 - sx * 3.4, 0, B.z + 14 - sz * 3.4); P.y = on(P.x, P.z) + 1.65; L.set(B.x - 12, on(B.x - 12, B.z + 14) + 1.45, B.z + 14); }
    let v = null; if (s.fahrt) { v = g.vehicles.find(v => v.type === 'skarab' && v.spawn.team === 'kestrel'); }
    let k = 0; const place = () => { const p = P.clone(); if (s.fahrt) { const q = B.x - 60 + k * .9; p.set(q, on(q, B.z + 9) + 1.5, B.z + 9); L.set(q + 20, p.y - 1.2, B.z + 2); } cam.fov = s.f; cam.updateProjectionMatrix(); cam.position.copy(p); cam.lookAt(L); cam.updateMatrixWorld(); }; DCBV.api.on('update', () => { k++; place(); }); const F = DCBV.c.figures, fu = F.update.bind(F); F.update = (...a) => { place(); fu(...a); };
    const t0 = performance.now(); for (let i = 0; i < N; i++) { if (s.boom && i === Math.max(0, N - 7)) DCBV.fx?.explosion(L.x, on(L.x, L.z) + .3, L.z, 1.3); DCBV.frame(performance.now(), true); await new Promise(requestAnimationFrame); } return { ms: Math.round((performance.now() - t0) / N), oase: [ox | 0, oz | 0], P: P.toArray().map(Math.round), fx: !!DCBV.fx, webgpu: !!DCBV.r.backend.isWebGPUBackend };
  }, [s, +process.env.N || 10]); console.log(process.env.SZ, JSON.stringify(info)); await h.shot(process.env.NAME || process.env.SZ);
};
