// Bilder der Stroemungs- und Feuereffekte: SZ=nachbrenner|kurve|abwind|wirbel|explosion|raketen|wrack|schlag, NAME
// Aufruf: URL=http://127.0.0.1:5213/ SZ=kurve node tools/shots/play.cjs "?q=mittel&px=1&hold&dt=.001&gl" tools/shots/luft.cjs <praefix>
module.exports = async h => {
  await h.page.addStyleTag({ content: '#ui, .ui-root, .screen, .hud { visibility: hidden !important }' });
  const SZ = process.env.SZ || 'nachbrenner', NAME = process.env.NAME || SZ;
  await h.ev(async () => {
    let sd = 11; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const D = DCBV, g = D.g, J = D.jets, T = D.api.THREE, upd = g.update.bind(g); for (const b of g.brains) b.think = () => { };
    g.update = () => { }; J.update(0, g); J.next = 1e9; for (const u of g.units) { u.cmd = null; }
    const S = window.S = { P: new T.Vector3(), L: new T.Vector3(), f: 60, T };
    S.cam = () => { const c = D.cam; c.fov = S.f; c.updateProjectionMatrix(); if (S.folge) S.folge(); c.position.copy(S.P); c.lookAt(S.L); c.updateMatrixWorld(); };
    D.api.on('update', S.cam);
    // Simulation ohne Bild
    S.sim = (sek, mitSpiel) => { for (let i = 0; i < Math.round(sek * 30); i++) { if (mitSpiel) upd(1 / 30); J.update(1 / 30, g); S.cam(); D.air.update(1 / 30, g, D.cam); D.fx.update(1 / 30, D.cam); g.time += mitSpiel ? 0 : 1 / 30; } };
    S.bild = async n => { const r = D.r; r.info.autoReset = false; for (let i = 0; i < n; i++) { r.info.reset(); D.frame(performance.now(), true); S.calls = r.info.render.drawCalls; S.tris = r.info.render.triangles; await new Promise(requestAnimationFrame); } return { calls: S.calls, tris: S.tris, webgpu: !!r.backend.isWebGPUBackend, baender: D.air.ribbons.used, strahlen: D.air.plumes.shown, rauch: D.fx.smoke.g.instanceCount, feuer: D.fx.flame.g.instanceCount }; };
  });
  // WebGPU in Software zeigt im Bildschirmfoto nichts: Bild in eine Textur rechnen und zurueklesen
  if (process.env.GPU) h.shot = async n => { const d = await h.ev(async () => { const R = DCBV.r, T = DCBV.api.THREE, w = R.domElement.width, H = R.domElement.height, t = new T.RenderTarget(w, H, { type: T.UnsignedByteType, depthBuffer: false }); R.setRenderTarget(t); (DCBV.c.pipe || DCBV.pipe).render(); R.setRenderTarget(null); const b = await R.readRenderTargetPixelsAsync(t, 0, 0, w, H), z = Math.ceil(w * 4 / 256) * 256, st = b.length >= z * (H - 1) + w * 4 && b.length !== w * H * 4 ? z : w * 4, c = Object.assign(document.createElement('canvas'), { width: w, height: H }), g = c.getContext('2d'), m = g.createImageData(w, H); for (let y = 0; y < H; y++) for (let x = 0; x < w * 4; x++) m.data[y * w * 4 + x] = x % 4 === 3 ? 255 : b[y * st + x]; g.putImageData(m, 0, 0); return c.toDataURL(); }); require('fs').writeFileSync(process.argv[4] + n + '.png', Buffer.from(d.split(',')[1], 'base64')); console.log('Bild', n); };
  const shot = async (name, frames = +process.env.N || 5) => { console.log(name, JSON.stringify(await h.ev(n => S.bild(n), frames))); await h.shot(name); };
  await require('./luft_szenen.cjs')[SZ](h, shot, NAME);
};
