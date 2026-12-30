import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export const BASE = new URL('./', document.baseURI).href;
export const url = p => BASE + p;
export async function json(p, opt) { try { const r = await fetch(url(p)); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (e) { if (opt !== undefined) return opt; throw new Error(`${p}: ${e.message}`); } }
export async function pixels(p, size) {
  const b = await (await fetch(url(p))).blob(), im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = size || im.width, h = size || im.height;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); im.close?.(); return g.getImageData(0, 0, w, h);
}
export function dataTex(data, w, h, { srgb, format = THREE.RGBAFormat, type = THREE.UnsignedByteType, mip = true, wrap = THREE.ClampToEdgeWrapping, aniso = 1 } = {}) {
  const t = new THREE.DataTexture(data, w, h, format, type); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; t.wrapS = t.wrapT = wrap; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
// Mehrere Bilder als Texturstapel: ein Material fuer viele Oberflaechen
export async function texArray(names, suffix, size, srgb, aniso, tick) {
  const buf = new Uint8Array(size * size * 4 * names.length); await Promise.all(names.map(async (n, i) => { buf.set((await pixels(`assets/tex/${n}_${suffix}.webp`, size)).data, i * size * size * 4); tick?.(); }));
  const t = new THREE.DataArrayTexture(buf, size, size, names.length); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
const gl = new GLTFLoader(), cache = new Map();
// Eingebettete Bilder über <img> laden: Eingebettete Seiten verbieten fetch auf blob-Adressen
class BlobBilder extends THREE.Loader {
  constructor(m) { super(m); this.isImageBitmapLoader = true; }
  load(u, ok, _, err) { const im = new Image(), m = this.manager; m.itemStart(u); im.onload = () => createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(b => { ok(b); m.itemEnd(u); }, e => { err?.(e); m.itemError(u); m.itemEnd(u); }); im.onerror = e => { err?.(e); m.itemError(u); m.itemEnd(u); }; im.src = u; }
}
gl.register(p => { p.textureLoader = new BlobBilder(p.options.manager); return { name: 'blob-bilder' }; });
export function glb(p) { if (!cache.has(p)) cache.set(p, gl.loadAsync(url(p)).catch(e => { console.warn('Modell fehlt:', p, e.message || e); return null; })); return cache.get(p); }
