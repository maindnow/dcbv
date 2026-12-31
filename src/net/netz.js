// Mehrspieler im lokalen Netz, Anlaufstelle für Menü und Hauptprogramm.
//   net.lage(adresse?)             -> Promise: ist ein Server da, welche Adressen, wer spielt mit
//   net.gastgeber(opts, name)      -> Promise: Runde eröffnen und starten (opts wie beim Einzelspiel)
//   net.beitreten(name, adresse?)  -> Promise: in die offene Runde einsteigen
//   net.verlassen()                -> Verbindung beenden
//   net.on(ereignis, funktion)     -> 'lage' | 'verbunden' | 'start' | 'rein' | 'raus' | 'ende'; liefert eine Funktion zum Abmelden
import { Gastgeber } from './gastgeber.js';
import { Gast } from './gast.js';
import { ART, pruefsumme } from './paket.js';
export const PROTOKOLL = 1;
const P = new URLSearchParams(globalThis.location?.search || ''), dec = new TextDecoder(), warte = ms => new Promise(r => setTimeout(r, ms));
// «192.168.1.20», «192.168.1.20:8080» oder ganze Adresse. Leer: der Rechner, von dem die Seite kommt
export function rechner(a) { a = String(a || P.get('netz') || '').trim(); if (!a) return location.host; if (!/^\w+:\/\//.test(a)) a = 'http://' + a; try { const u = new URL(a); return u.host + (u.port || /^https:/.test(a) || !/^[\d.]+$|^localhost$|\.local$/.test(u.hostname) ? '' : ':8080'); } catch { return ''; } }
export class Netz {
  // spiel: {starten(opts), gast(start), beenden(), daten()} kommt aus src/main.js
  constructor(spiel) { this.spiel = spiel; this.rolle = null; this.L = {}; this.stand = { spieler: [], info: null }; this.ws = null; this.wirt = null; this.runde = null; this.verlust = +(P.get('netzverzug') || 0) / 2; }
  on(n, f) { (this.L[n] ||= []).push(f); return () => { this.L[n] = this.L[n].filter(x => x !== f); }; }
  melde(n, d) { for (const f of this.L[n] || []) try { f(d); } catch (e) { console.error('Netz-Ereignis', n, e); } }
  get aktiv() { return !!this.rolle; }
  get ping() { return Math.round(this.runde?.ping || 0); }
  get ich() { return this.rolle ? { rolle: this.rolle, id: this.id, name: this.name, ping: this.ping } : null; }
  async lage(adresse) {
    const h = rechner(adresse), leer = { da: false, adresse: h, adressen: [], raum: { offen: false, max: 8, spieler: [], info: null }, ich: this.ich }; if (!h || !/^https?:/.test(location.protocol)) return leer;
    try { const r = await fetch(`http${location.protocol === 'https:' ? 's' : ''}://${h}/netz/lage`, { cache: 'no-store', signal: AbortSignal.timeout?.(2500) }); if (!r.ok) return leer; const j = await r.json(); if (j.server !== 'dcbv') return leer; return { da: true, adresse: h, passt: j.v === PROTOKOLL, adressen: j.adressen || [], raum: j.raum, ich: this.ich }; } catch { return leer; }
  }
  async gastgeber(opts = {}, name = '', adresse) {
    if (this.rolle || this.ws) this.verlassen(); const { settings, ...o } = opts; void settings; this.opts = { ...opts }; this.info = { look: o.look || 'mittag', bots: o.bots, difficulty: o.difficulty, mods: this.spiel.daten().mods?.map(m => m.id) || [], karte: this.spiel.daten().map?.name }; const a = await this.verbinde('gastgeber', name, adresse); if (!a.ok) return a;
    this.wirt = new Gastgeber({ info: this.info, senden: b => this.senden(b) }); for (const s of a.spieler) if (s.id) this.wirt.rein(s.id, s.name); wachHalten(true); await this.spiel.starten(this.opts); return a;
  }
  async beitreten(name = '', adresse) { if (this.rolle || this.ws) this.verlassen(); return this.verbinde('gast', name, adresse); }
  verlassen() { const w = this.ws, war = this.rolle; this.ws = null; this.rolle = null; this.wirt?.loesen(); this.wirt = this.runde = null; wachHalten(false); if (w) { w.onclose = w.onmessage = null; w.close(1000); } if (war) this.melde('ende', { art: 'selbst', text: '' }); }
  verbinde(rolle, name, adresse) {
    const h = rechner(adresse); return new Promise(ok => {
      let w, fertig = false; const nein = (art, text) => { if (fertig) return; fertig = true; if (this.ws === w) this.ws = null; ok({ ok: false, art, text }); }; try { w = this.ws = new WebSocket(`ws${location.protocol === 'https:' ? 's' : ''}://${h}/netz`); } catch { return nein('adresse', 'Diese Adresse ist ungültig.'); } w.binaryType = 'arraybuffer'; const uhr = setTimeout(() => { nein('zeit', 'Der Server antwortet nicht.'); w.close(); }, 6000);
      w.onopen = () => w.send(JSON.stringify({ a: 'hallo', v: PROTOKOLL, rolle, name, info: rolle === 'gastgeber' ? this.info : undefined })); w.onmessage = e => { if (this.ws !== w) return; if (typeof e.data !== 'string') { const b = new Uint8Array(e.data); return this.verlust ? void warte(this.verlust).then(() => this.ws === w && this.binaer(b)) : this.binaer(b); } const m = JSON.parse(e.data);
        if (m.a === 'willkommen') { clearTimeout(uhr); this.rolle = rolle; this.id = m.id; this.name = m.name; this.stand = m; fertig = true; const r = { ok: true, id: m.id, name: m.name, spieler: m.spieler, info: m.info }; ok(r); this.melde('verbunden', r); } else if (m.a === 'fehler') { if (!fertig) nein(m.art, m.text); else this.schluss(m.art, m.text); } else if (m.a === 'lage') { this.stand = m; this.melde('lage', m); } else if (m.a === 'rein') { this.wirt?.rein(m.id, m.name); this.melde('rein', m); } else if (m.a === 'raus') { this.wirt?.raus(m.id); this.melde('raus', m); } else if (m.a === 'ende') this.schluss(m.art, m.text); };
      w.onclose = () => { clearTimeout(uhr); if (!fertig) nein('weg', h ? `Unter ${h} läuft kein Spielserver, oder er ist nicht erreichbar.` : 'Keine Adresse.'); else if (this.ws === w) this.schluss('abgerissen', 'Die Verbindung zum Spielserver ist abgerissen.'); };
    });
  }
  // Runde ist vorbei, weil die Gegenseite weg ist. Der Gastgeber selbst spielt ohne Netz weiter
  schluss(art, text) { const war = this.rolle, w = this.ws; if (!war) return; this.ws = null; this.rolle = null; if (w) { w.onclose = w.onmessage = null; w.close(); } if (war === 'gastgeber') { for (const id of [...this.wirt.gaeste.keys()]) this.wirt.raus(id); this.wirt.loesen(); } this.wirt = this.runde = null; wachHalten(false); this.melde('ende', { art, text }); if (war === 'gast') this.spiel.beenden(text); else this.spiel.hinweis?.(text); }
  senden(b) { const w = this.ws; if (!w || w.readyState !== 1) return; if (this.verlust) { warte(this.verlust).then(() => { if (this.ws === w && w.readyState === 1) w.send(b); }); return; } w.send(b); }
  binaer(b) {
    if (this.rolle === 'gastgeber') return this.wirt?.binaer(b[0], b); if (b[1] === ART.JSON) { const m = JSON.parse(dec.decode(b.subarray(2))); if (m.e === 'start') return this.start(m); this.halt ? this.halt.push(b) : this.runde?.ereignis(m); return; } this.halt ? this.halt.push(b) : this.runde?.binaer(b);
  }
  async start(m) { // der Gastgeber beginnt eine Runde: Welt laden, solange Pakete zurückhalten
    if (m.summe !== pruefsumme(this.spiel.daten())) { const mods = (m.info.mods || []).join(','); return this.schluss('mods', mods ? `Der Gastgeber spielt mit Mods. Öffne die Seite mit ?mod=${mods} am Ende der Adresse.` : 'Der Gastgeber spielt ohne Mods. Öffne die Seite ohne ?mod= in der Adresse.'); } if (this.halt) { this.halt.length = 0; this.naechster = m; return; }
    const H = this.halt = []; this.runde = null; try { do { const x = this.naechster || m; this.naechster = null; const g = await this.spiel.gast(x); if (this.rolle !== 'gast') return; this.runde = g; } while (this.naechster); this.halt = null; for (const b of H) this.binaer(b); this.melde('start', m.info); } catch (e) { if (this.rolle === 'gast') console.error('Netz: Start fehlgeschlagen', e); this.schluss('start', 'Die Runde konnte nicht geladen werden.'); } finally { if (this.halt === H) this.halt = null; }
  }
  // Vom Hauptprogramm: neue Runde beim Gastgeber
  neueRunde(g) { this.wirt?.binde(g); }
  spielGast(o) { return new Gast({ ...o, senden: b => this.senden(b) }); }
}
// Takt aus einem Arbeiter: läuft auch weiter, wenn der Reiter im Hintergrund ist
export function takt(f, ms = 33) { try { const u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = f; w.onerror = () => setInterval(f, ms); return w; } catch { return setInterval(f, ms); } }
let schloss = null; // hält den Reiter wach (Browser frieren sonst Hintergrundseiten ein)
function wachHalten(an) { if (an && !schloss && navigator.locks) navigator.locks.request('dcbv-gastgeber', () => new Promise(r => { schloss = r; })).catch(() => { }); else if (!an && schloss) { schloss(); schloss = null; } }
