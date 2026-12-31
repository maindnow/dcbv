// Ein Raum je Server: Gastgeber und bis zu 7 Mitspieler. Der Raum rechnet nichts, er leitet nur weiter.
// Text (JSON) = Verwaltung zwischen Browser und Server. Binär = Spieldaten, erstes Byte ist die Platznummer:
// vom Gastgeber das Ziel (0 = alle Mitspieler), beim Gastgeber der Absender (1..7).
export const MAX = 8, PROTOKOLL = 1;
export const name = (s, ersatz = 'Spieler') => String(s ?? '').normalize('NFC').replace(/[\p{C}<>&"]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() || ersatz;
const klein = (o, n) => { try { const s = JSON.stringify(o); return s && s.length <= n ? JSON.parse(s) : null; } catch { return null; } };
class Eimer { constructor(rate, voll, t) { this.r = rate; this.v = this.n = voll; this.t = t; } nimm(k, t) { this.n = Math.min(this.v, this.n + (t - this.t) / 1000 * this.r); this.t = t; if (this.n < k) return false; this.n -= k; return true; } }
export class Raum {
  constructor({ uhr = () => Date.now(), melde = () => { } } = {}) { this.uhr = uhr; this.melde = melde; this.leeren(); }
  leeren() { this.wirt = null; this.gaeste = new Map(); this.info = null; }
  get offen() { return !!this.wirt; }
  lage() { return { offen: this.offen, max: MAX, spieler: this.wirt ? [{ id: 0, name: this.wirt.name, gastgeber: true }, ...[...this.gaeste].map(([id, g]) => ({ id, name: g.name }))] : [], info: this.info }; }
  // leitung: {json(o), binaer(b), zu(code, grund)}. Liefert den Teilnehmer
  neu(leitung) { const t = this.uhr(); return { l: leitung, id: -1, name: '', zahl: new Eimer(150, 300, t), menge: new Eimer(96e3, 256e3, t) }; }
  text(p, s) {
    if (s.length > 8192) return p.l.zu(1009, 'Nachricht zu gross'); if (!p.zahl.nimm(1, this.uhr())) return p.l.zu(1008, 'Zu viele Nachrichten'); let m; try { m = JSON.parse(s); } catch { return p.l.zu(1007, 'Kein JSON'); } if (!m || typeof m !== 'object') return p.l.zu(1008, 'Unbekannt'); if (p.id < 0) return this.anmelden(p, m);
    if (p === this.wirt) { if (m.a === 'info') { this.info = klein(m.info, 2048); this.rund(); } else if (m.a === 'raus') { const g = this.gaeste.get(m.id); if (g) { g.l.json({ a: 'fehler', art: 'entfernt', text: 'Der Gastgeber hat dich aus der Runde genommen.' }); g.l.zu(4004, 'entfernt'); } } }
  }
  anmelden(p, m) {
    const nein = (art, text) => { p.l.json({ a: 'fehler', art, text }); p.l.zu(4000, art); }, t = this.uhr(); if (m.a !== 'hallo') return p.l.zu(1008, 'Anmeldung fehlt'); if (m.v !== PROTOKOLL) return nein('version', 'Die Spielversionen passen nicht zusammen. Bitte die Seite neu laden.');
    if (m.rolle === 'gastgeber') { if (this.wirt) return nein('belegt', `${this.wirt.name} ist hier schon Gastgeber.`); p.id = 0; p.name = name(m.name, 'Gastgeber'); p.zahl = new Eimer(3000, 6000, t); p.menge = new Eimer(6e6, 16e6, t); this.wirt = p; this.info = klein(m.info, 2048); p.l.json({ a: 'willkommen', id: 0, name: p.name, ...this.lage() }); this.melde(`${p.name} eröffnet die Runde`); this.rund(); return; }
    if (m.rolle !== 'gast') return p.l.zu(1008, 'Unbekannte Rolle'); if (!this.wirt) return nein('leer', 'Noch keine Runde offen. Zuerst muss jemand als Gastgeber starten.'); if (this.gaeste.size >= MAX - 1) return nein('voll', `Die Runde ist voll (${MAX} Spieler).`);
    let id = 1; while (this.gaeste.has(id)) id++; const da = new Set([this.wirt.name, ...[...this.gaeste.values()].map(g => g.name)]); let n = name(m.name); for (let i = 2; da.has(n); i++) n = name(m.name).slice(0, 13) + ' ' + i; p.id = id; p.name = n; this.gaeste.set(id, p); p.l.json({ a: 'willkommen', id, name: n, ...this.lage() }); this.wirt.l.json({ a: 'rein', id, name: n }); this.melde(`${n} ist dabei (${this.gaeste.size + 1} von ${MAX})`); this.rund();
  }
  binaer(p, b) {
    const t = this.uhr(); if (p.id < 0 || b.length < 2) return p.l.zu(1008, 'Nicht angemeldet'); if (p !== this.wirt && b.length > 16384) return p.l.zu(1009, 'Nachricht zu gross'); if (!p.zahl.nimm(1, t) || !p.menge.nimm(b.length, t)) return p.l.zu(1008, 'Zu viele Nachrichten');
    if (p === this.wirt) { if (b[0] === 0) for (const g of this.gaeste.values()) g.l.binaer(b); else this.gaeste.get(b[0])?.l.binaer(b); } else if (this.wirt) { b[0] = p.id; this.wirt.l.binaer(b); }
  }
  weg(p) {
    if (p.id < 0) return; if (p === this.wirt) { const g = [...this.gaeste.values()], n = p.name; this.leeren(); for (const q of g) { q.id = -1; q.l.json({ a: 'ende', art: 'gastgeber-weg', text: `${n} hat die Runde beendet oder die Verbindung verloren.` }); q.l.zu(4001, 'gastgeber-weg'); } this.melde('Runde beendet, der Raum ist wieder frei'); }
    else if (this.gaeste.get(p.id) === p) { this.gaeste.delete(p.id); this.wirt?.l.json({ a: 'raus', id: p.id, name: p.name }); this.melde(`${p.name} ist gegangen`); this.rund(); } p.id = -1;
  }
  rund() { const l = { a: 'lage', ...this.lage() }; this.wirt?.l.json(l); for (const g of [...this.gaeste.values()]) g.l.json(l); }
}
