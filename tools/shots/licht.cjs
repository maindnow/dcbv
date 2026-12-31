// Lichtprüfung: feste Blicke je Stimmung. SZ=dorf,gegen,fern,innen,gasse,luft  N=Bilder zum Einschwingen  NAME=Vorsatz
const B0 = [-150, -140];
module.exports = async h => {
  await h.page.addStyleTag({ content: '#ui, .ui-root, .screen, .hud { visibility: hidden !important }' });
  await h.ev(() => {
    const g = DCBV.g, cam = DCBV.cam, W = DCBV.w, ph = g.ph; g.update = () => { }; window.PL = null; const place = () => { const p = window.PL; if (!p) return; cam.fov = p.f; cam.updateProjectionMatrix(); cam.position.set(...p.v); cam.lookAt(...p.t); cam.updateMatrixWorld(); };
    DCBV.api.on('update', place); const F = DCBV.c.figures, fu = F.update.bind(F); F.update = (...a) => { place(); fu(...a); };
    window.ZIEL = (n) => {
      const s = W.sky.uSun.value, l = Math.hypot(s.x, s.z), sx = s.x / l, sz = s.z / l, bx = -150, bz = -140, y = (x, z, e) => [x, ph.height(x, z) + e, z], fl = (x, z, e) => [x, ph.ground(x, z, ph.height(x, z) + 1.6) + e, z];
      return { dorf: { v: y(bx - 14, bz + 16, 1.7), t: y(bx - 2, bz - 4, 1.9), f: 62 }, dorf2: { v: y(bx + 4, bz + 8, 1.7), t: y(bx - 26, bz - 14, 2.6), f: 70 }, gegen: { v: y(bx - sx * 26, bz - sz * 26, 1.7), t: (() => { const p = y(bx + sx * 30, bz + sz * 30, 1.7); p[1] += 60 * .12; return p; })(), f: 65 },
        fern: { v: y(-60, 90, 14), t: y(140, -190, 6), f: 60 }, fern2: { v: y(60, -290, 9), t: y(60 + sx * 300, -290 + sz * 300, 6), f: 60 }, innen: { v: fl(bx - 24, bz - 21, 1.6), t: fl(bx - 29, bz - 17.5, 1.3), f: 72 }, gasse: { v: y(bx - 17.5, bz - 16, 1.7), t: y(bx - 18.4, bz - 32, 2), f: 66 },
        luft: { v: [bx - 40 * sx * .4 + 34, ph.height(bx, bz) + 21, bz - 40 * sz * .4 + 40], t: y(bx, bz - 8, 0), f: 58 }, oase: { v: y(-20 - sx * 50, 20 - sz * 50, 2.2), t: y(-20 + sx * 30, 20 + sz * 30, 7), f: 60 } }[n]; };
  });
  for (const n of (process.env.SZ || 'dorf').split(',')) { const r = await h.ev(async ([n, N]) => { window.PL = ZIEL(n); const I = DCBV.r.info; I.autoReset = false; const t0 = performance.now(); let t1 = t0; for (let i = 0; i < N; i++) { if (i === 1) t1 = performance.now(); I.reset(); DCBV.frame(performance.now(), true); await new Promise(requestAnimationFrame); } return { ms: Math.round((performance.now() - t1) / (N - 1)), gpu: !!DCBV.r.backend.isWebGPUBackend, zug: I.render.drawCalls, dreiecke: I.render.triangles }; }, [n, +process.env.N || 6]); console.log(n, JSON.stringify(r)); await h.shot((process.env.NAME || '') + n); }
};
