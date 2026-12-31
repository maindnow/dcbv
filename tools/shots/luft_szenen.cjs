// Szenen fuer luft.cjs; jede stellt Zustand und Kamera her und macht Bilder
const jetCam = `(j, vor, rechts, hoch, blick = -6) => { S.folge = () => { const f = j.fwd, r = new S.T.Vector3().crossVectors(f, new S.T.Vector3(0, 1, 0)).normalize(); S.P.copy(j.p).addScaledVector(f, vor).addScaledVector(r, rechts); S.P.y += hoch; S.L.copy(j.p).addScaledVector(f, blick); }; }`;
module.exports = {
  async nachbrenner(h, shot, N) {
    await h.ev(c => { const J = DCBV.jets, g = DCBV.g, B = g.flags.find(f => f.id === 'B'); const j = S.j = J.ruf('nachbrenner', 'kestrel', B); S.kamera = eval(c); S.f = 38; S.kamera(j, -17, 15, 1.2, -9); S.sim(4.6); }, jetCam); await shot(N + '_nah');
    await h.ev(() => { S.f = 40; S.kamera(S.j, -11, 9.5, .9, -11); S.sim(1 / 30); }); await shot(N + '_duese');
    await h.ev(() => { S.f = 26; S.kamera(S.j, -34, 12, 4, -10); S.sim(.2); }); await shot(N + '_heck');
    await h.ev(() => { const J = DCBV.jets, ph = DCBV.g.ph, j = J.list[0]; j.t = j.P.dur / 2 - 1.1; S.sim(1.05); const p = j.p.clone(), f = j.fwd.clone(), r = new S.T.Vector3(-f.z, 0, f.x).normalize(); S.folge = null; S.P.copy(p).addScaledVector(r, 62).addScaledVector(f, 22); S.P.y = p.y - 14; S.L.copy(p).addScaledVector(f, -6); S.f = 42; }); await shot(N + '_kegel');
  },
  async kurve(h, shot, N) {
    await h.ev(() => { const J = DCBV.jets, g = DCBV.g, B = g.flags.find(f => f.id === 'B'); const j = S.j = J.ruf('kurve', 'garde', B); S.sim(6.7); const f = j.fwd, up = j.up; S.folge = null; S.P.copy(j.p).addScaledVector(f, -58).addScaledVector(up, 34); S.P.y += 4; S.L.copy(j.p).addScaledVector(f, -16); S.f = 55; }); await shot(N + '_nah');
    await h.ev(() => { const j = S.j, m = j.P.mitte, ph = DCBV.g.ph; S.P.set(m.x + 40, 0, m.z + 150); S.P.y = ph.height(S.P.x, S.P.z) + 12; S.L.copy(j.p); S.L.y -= 8; S.f = 55; }); await shot(N + '_boden');
  },
  async schlag(h, shot, N) {
    await h.ev(() => { const J = DCBV.jets, g = DCBV.g, F = g.flags.find(f => f.id === 'C'); F.contested = true; const j = S.j = J.ruf('schlag', 'kestrel'); const ph = g.ph, ty = ph.height(F.x, F.z); S.P.set(F.x + 55, 0, F.z + 70); S.P.y = ph.height(S.P.x, S.P.z) + 9; S.L.set(F.x, ty + 14, F.z); S.f = 70; S.sim(j.P.einschlag - 1.1); }); await shot(N + '_anflug');
    await h.ev(() => { S.sim(1.75); }); await shot(N + '_einschlag');
    await h.ev(() => { S.sim(3); }); await shot(N + '_rauch');
  },
  async explosion(h, shot, N) {
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'); let x = B.x - 75, z = B.z + 75; const frei = (x, z) => ph.query(x, z, 26).length === 0; for (let i = 0; i < 40 && !frei(x, z); i++) { x -= 9; z += 7; } S.E = { x, y: ph.height(x, z) + .3, z }; const dx = x - B.x, dz = z - B.z, l = Math.hypot(dx, dz); S.P.set(x + dx / l * 23, 0, z + dz / l * 23); S.P.y = ph.height(S.P.x, S.P.z) + 3.4; S.L.set(x, S.E.y + 4.6, z); S.f = 58; S.sim(.3); DCBV.fx.explosion(x, S.E.y, z, 1.4); S.sim(1 / 30); });
    await shot(N + '_1_blitz'); await h.ev(() => S.sim(.27)); await shot(N + '_2_feuerball'); await h.ev(() => S.sim(.8)); await shot(N + '_3_wolke'); await h.ev(() => S.sim(2.9)); await shot(N + '_4_saeule');
  },
  async abwind(h, shot, N) {
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'), v = g.vehicles.find(v => v.type === 'hornisse' && v.team === 'kestrel'), u = g.units.find(u => u.team === 'kestrel'); u.alive = true; u.hp = 100; g.enter(u, v, 0); u.cmd = { x: 0, y: 0, ctl: { f: 0, r: 0, up: 0, yaw: 0, px: 0, py: 0 } }; const x = B.x - 42, z = B.z + 46; v.body.p.x = x; v.body.p.z = z; v.body.p.y = ph.height(x, z) + v.cy + 5.5; v.body.v.x = v.body.v.y = v.body.v.z = 0; v.body.setYaw(2.1); v.rotor = 1; S.v = v; S.u = u; S.sim(3.2, true); S.P.set(x + 19, 0, z + 17); S.P.y = ph.height(S.P.x, S.P.z) + 12; S.L.set(x, v.body.p.y - 4, z); S.f = 55; }); await shot(N + '_staub');
  },
  async wirbel(h, shot, N) {
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'), v = g.vehicles.find(v => v.type === 'reiher' && v.team === 'kestrel'), u = g.units.find(u => u.team === 'kestrel'); u.alive = true; u.hp = 100; g.enter(u, v, 0); u.cmd = { x: 0, y: 0, ctl: { f: 0, r: 0, up: 0, yaw: 0, px: 0, py: 0 } }; const x = B.x - 40, z = B.z + 45; v.body.p.x = x; v.body.p.z = z; v.body.p.y = ph.height(x, z) + v.cy + 12; v.body.v.x = v.body.v.y = v.body.v.z = 0; v.body.setYaw(2.1); v.rotor = 1; S.v = v; S.sim(.5, true); u.cmd.ctl.up = 1; u.cmd.ctl.px = .7; S.sim(1.5, true); const p = v.body.p; S.P.set(p.x + 15, p.y + 9, p.z + 13); S.L.set(p.x, p.y + .5, p.z); S.f = 55; }); await shot(N + '_rotor'); console.log('Last', await h.ev(() => JSON.stringify(DCBV.air.heli.get(S.v))));
  },
  async raketen(h, shot, N) {
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'), x = B.x - 60, z = B.z + 60, y = ph.height(x, z) + 14, w = g.vw.raketen; const u = g.units[0]; S.P.set(x + 9, y + 1.5, z - 2); S.L.set(x, y, z - 11); S.f = 55;
      g.arms.shoot({ x, y, z, dx: 0, dy: 0, dz: -1, w, by: u, spread: 0, tracer: true }); g.arms.shoot({ x: x - 1.6, y: y - .3, z: z + 7, dx: 0, dy: 0, dz: -1, w, by: u, spread: 0, tracer: true }); for (let i = 0; i < 4; i++) { g.fx.begin(); g.arms.update(1 / 60); DCBV.air.update(1 / 60, g, DCBV.cam); DCBV.fx.update(1 / 60, DCBV.cam); } const p = g.arms.list[0]; S.L.set(p.x, p.y, p.z + 3); S.P.set(p.x + 6.5, p.y + 1, p.z + 7); }); await shot(N + '_heli');
    await h.ev(() => { const g = DCBV.g, ph = g.ph; g.arms.list.length = 0; const B = g.flags.find(f => f.id === 'B'), x = B.x - 80, z = B.z + 80, y = ph.height(x, z) + 1.55, w = g.arms.g.data.weapons.donner; const d = { x: -.8, y: .06, z: .6 }, l = Math.hypot(d.x, d.y, d.z); g.arms.shoot({ x, y, z, dx: d.x / l, dy: d.y / l, dz: d.z / l, w: { id: 'donner', ...w }, by: g.units[0], spread: 0 }); for (let i = 0; i < 3; i++) { g.fx.begin(); g.arms.update(1 / 60); DCBV.air.update(1 / 60, g, DCBV.cam); DCBV.fx.update(1 / 60, DCBV.cam); } S.P.set(x + 3.6, y + .5, z + 4.6); S.L.set(x - 1, y - .1, z + .4); S.f = 55; }); await shot(N + '_donner');
  },
  // Zeichenaufrufe und neu uebersetzte Pipelines: derselbe Blick ohne und mit allen Effekten
  async messen(h, shot, N) {
    const zahl = () => h.ev(async () => { const a = await S.bild(2); return { ...a, pipelines: DCBV.r._pipelines.caches.size }; });
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'); S.P.set(B.x - 55, 0, B.z + 55); S.P.y = ph.height(S.P.x, S.P.z) + 9; S.L.set(B.x, ph.height(B.x, B.z) + 14, B.z); S.f = 70; });
    console.log('ohne', JSON.stringify(await zahl()));
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'), J = DCBV.jets; const at = (j, x, z, y) => { j.P.pos = (t, o) => { o.x = x + 150 * (t - 4); o.y = y; o.z = z; return o; }; j.t = 4; };
      at(J.ruf('kurve', 'garde', B), B.x - 6, B.z - 6, ph.height(B.x, B.z) + 30); at(J.ruf('nachbrenner', 'kestrel', B), B.x - 20, B.z + 8, ph.height(B.x, B.z) + 24);
      for (let i = 0; i < 3; i++) DCBV.fx.explosion(B.x - 24 + i * 11, ph.height(B.x - 24 + i * 11, B.z + 20) + .3, B.z + 20, 1.3); for (let i = 0; i < 20; i++) { DCBV.fx.fire(B.x - 18, ph.height(B.x - 18, B.z + 28) + .8, B.z + 28, 1.2); S.sim(1 / 30); }
      const w = g.vw.raketen; g.arms.shoot({ x: B.x - 30, y: ph.height(B.x, B.z) + 8, z: B.z + 30, dx: .7, dy: 0, dz: -.7, w, by: g.units[0], spread: 0 }); g.fx.begin(); g.arms.update(1 / 60); S.sim(1 / 30); });
    console.log('mit ', JSON.stringify(await zahl())); await shot(N, 2);
  },
  // Staubfahne eines fahrenden Skarab
  async staub(h, shot, N) {
    await h.ev(() => { const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'), v = g.vehicles.find(v => v.type === 'skarab' && v.team === 'kestrel'), u = g.units.find(u => u.team === 'kestrel'); u.alive = true; u.hp = 100; g.enter(u, v, 0); u.cmd = { x: 0, y: 0, ctl: { f: 1, r: 0, up: 0, yaw: 0, px: 0, py: 0 } }; // ebenste 70-m-Strecke im Umkreis suchen
      let best; for (let x = B.x - 200; x <= B.x + 200; x += 25) for (let z = B.z - 200; z <= B.z + 200; z += 25) for (let k = 0; k < 8; k++) { const yaw = k * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw); let lo = 1e9, hi = -1e9, voll = 0; for (let d = 0; d <= 70; d += 5) { const h = ph.height(x + fx * d, z + fz * d); lo = Math.min(lo, h); hi = Math.max(hi, h); voll += ph.query(x + fx * d, z + fz * d, 6).length + (ph.water(x + fx * d, z + fz * d) > h ? 1 : 0); } const r = hi - lo + voll * 3; if (!best || r < best.r) best = { r, x, z, yaw, fx, fz }; }
      const { x, z, yaw, fx, fz } = best; v.body.p.x = x; v.body.p.z = z; v.body.p.y = ph.height(x, z) + v.cy + .1; v.body.setYaw(yaw); S.sim(2.6, true); const p = v.body.p; S.P.set(p.x + fx * 6 - fz * 13, 0, p.z + fz * 6 + fx * 13); S.P.y = ph.height(S.P.x, S.P.z) + 2.6; S.L.set(p.x - fx * 5, p.y + .5, p.z - fz * 5); S.f = 62; }); await shot(N);
  },
  // Kosten einer grossen Explosion (k = 1.5) aus 18 m: Bildzeit bis die Grafikkarte fertig ist, Aufrufe, Schwaden, Ueberzeichnung, Rechenzeit
  async kosten(h) {
    console.log(JSON.stringify(await h.ev(async () => {
      const g = DCBV.g, ph = g.ph, B = g.flags.find(f => f.id === 'B'), fx = DCBV.fx, R = DCBV.r; let x = B.x - 75, z = B.z + 75; for (let i = 0; i < 40 && ph.query(x, z, 26).length; i++) { x -= 9; z += 7; }
      const dx = x - B.x, dz = z - B.z, l = Math.hypot(dx, dz), y = ph.height(x, z) + .3; S.P.set(x + dx / l * 18, 0, z + dz / l * 18); S.P.y = ph.height(S.P.x, S.P.z) + 1.8; S.L.set(x, y + 3, z); S.f = 75;
      const fertig = async () => { const d = R.backend.device; if (d) return d.queue.onSubmittedWorkDone(); const gl = R.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
      const mess = async name => { await S.bild(2); await fertig(); const T = []; for (let i = 0; i < 7; i++) { const t = performance.now(); await S.bild(1); await fertig(); T.push(performance.now() - t); } T.sort((a, b) => a - b); return { name, ms: Math.round(T[3]), calls: S.calls, tris: S.tris, rauch: fx.smoke.g.instanceCount, feuer: fx.flame.g.instanceCount, glut: fx.glow.g.instanceCount, flaeche: +(fx.smoke.flaeche + fx.flame.flaeche + fx.glow.flaeche).toFixed(2), pipelines: R._pipelines.caches.size }; };
      const cpu = () => { const t = performance.now(); for (let i = 0; i < 30; i++) { DCBV.air.update(1 / 60, g, DCBV.cam); fx.update(1 / 60, DCBV.cam); } return +((performance.now() - t) / 30).toFixed(2); };
      S.sim(.5); const aus = [], out = { webgpu: !!R.backend.isWebGPUBackend, bild: R.domElement.width + 'x' + R.domElement.height, cpuOhne: cpu() }; aus.push(await mess('ohne'));
      fx.explosion(x, y, z, 1.5); S.sim(.3); aus.push(await mess('feuerball')); S.sim(.8); aus.push(await mess('wolke')); out.cpuMit = cpu(); S.sim(2); aus.push(await mess('saeule')); out.werte = aus; return out;
    })));
  },
  async wrack(h, shot, N) {
    await h.ev(() => { const g = DCBV.g, ph = g.ph, v = g.vehicles.find(v => v.type === 'skarab' && v.team === 'garde'), B = g.flags.find(f => f.id === 'B'), x = B.x - 34, z = B.z + 36; v.body.p.x = x; v.body.p.z = z; v.body.p.y = ph.height(x, z) + v.cy; v.sync(0); v.alive = false; v.setBurn(true); v.dead = 99; for (let i = 0; i < 6 * 30; i++) { if (Math.random() < 14 / 30) DCBV.fx.fire(x, v.body.p.y + .3, z, 1.2); S.sim(1 / 30); } S.P.set(x - 10, ph.height(x - 10, z + 12) + 2.6, z + 12); S.L.set(x, v.body.p.y + 3, z); S.f = 58; }); await shot(N);
  },
};
