// Nur fuer Entwicklung: Terrain und Himmel allein
import * as THREE from 'three/webgpu'; import { createWorld } from './world/world.js'; import { json } from './engine/assets.js'; import { createRenderer, createPipeline, QUALITY } from './engine/render.js'; 
const P = new URLSearchParams(location.search), q = { ...QUALITY[P.get('q') || 'hoch'] }; const cv = document.querySelector('canvas'); const r = await createRenderer(cv, { forceWebGL: P.has('gl') }); console.log('backend', r.backend.isWebGPUBackend ? 'webgpu' : 'webgl');
r.setPixelRatio(1); r.setSize(innerWidth, innerHeight); const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .08, 6000); s.add(cam); const [x, y, z, yaw, pit] = (P.get('c') || '-60,14,90,0.5,-0.05').split(',').map(Number); cam.position.set(x, y, z); cam.rotation.set(pit, yaw, 0, 'YXZ');
const W = await createWorld(s, r, await json('mods/base/map.json'), P.get('look') || 'abend', q, (f, t) => console.log(Math.round(f * 100), t)); const sky = W.sky; const pipe = createPipeline(r, s, cam, sky, q); let n = 0; const t0 = performance.now();
window.S={s,cam,r};
for (; n < +(P.get('n') || 6); n++) { cam.updateMatrixWorld(); W.update(.016, n * .1, cam); pipe.render(); await new Promise(requestAnimationFrame); } console.log('ms', (performance.now() - t0) / n, r.info.render.triangles, r.info.render.drawCalls); window.done = 1;
