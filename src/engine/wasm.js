// WASM-Dateien über den gemeinsamen Ladehelfer als Puffer holen: läuft auch aus einer einzelnen HTML-Datei (file://). Kein blob, kein Streaming, kein SharedArrayBuffer.
// Die Dateien in public/assets/wasm sind Kopien aus den Paketen (npm run wasm).
import { url } from './assets.js';
export const holen = async p => { const r = await fetch(url(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.arrayBuffer(); };
export const joltWasm = () => holen('assets/wasm/jolt.wasm'), navLaden = n => holen((n.endsWith('.wasm') ? 'assets/wasm/' : 'assets/world/') + n);
