// Prüfschalter: ?aus=normal,ao,sss… schaltet einzelne Grafiktechniken ab, damit ihre Wirkung im Bild messbar ist (tools/shots/technik.cjs)
const L = new Set((new URLSearchParams(globalThis.location?.search || '').get('aus') || '').split(',').filter(Boolean));
export const aus = n => L.has(n);
export function drossel(q) { if (aus('ao')) q.ao = 0; if (aus('strahlen')) q.rays = q.volum = 0; if (aus('kontakt')) q.contact = false; if (aus('kaskaden')) q.casc = 1; if (aus('unschaerfe')) q.mblur = 0; if (aus('spiegelung')) q.reflect = 0; if (aus('weich')) q.soft = 0; return q; }
