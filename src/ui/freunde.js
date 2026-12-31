// Mit Freunden im selben Netz: eröffnen, beitreten, Adresse weitergeben. Verbindung: src/net.
import { h, button, store } from './dom.js';
const NAME = 'dcbv.name';
export function createFreunde(ui) {
  const box = () => ui.freundeBody; let meldung = '', laeuft = false, da = false;
  const name = h('input', { type: 'text', maxlength: 16, autocomplete: 'off', spellcheck: 'false', placeholder: 'Dein Name' }); name.value = store.get(NAME, '') || '';
  const adr = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', spellcheck: 'false', placeholder: 'zum Beispiel 192.168.1.20:8080', inputmode: 'url' });
  const wer = () => { const n = name.value.trim().slice(0, 16) || 'Gast'; store.set(NAME, n); return n; };
  const tue = async f => { if (laeuft) return; laeuft = true; meldung = ''; zeigen(); try { await f(); } catch (e) { meldung = e.message || String(e); } laeuft = false; zeigen(); };
  const feld = (t, i) => h('label', { class: 'feld' }, h('span', null, t), i), hin = t => h('p', { class: 'sheet-note' }, t), teil = (t, ...k) => h('section', null, h('h3', null, t), ...k);
  const knopf = (t, f, cls = 'btn btn-line') => { const b = button(cls, { onclick: () => { ui.sound('click'); f(); } }, h('span', null, t)); b.disabled = laeuft; return b; };
  function zeigen() {
    const net = ui.net, b = box(); if (!b) return; if (net && !da) { da = true; net.on('lage', () => { if (!b.hidden) zeigen(); }); net.pruefen?.(); } const L = net?.lage() || {}, R = L.raum, kids = [], fokus = document.activeElement;
    const kopieren = a => knopf('Adresse kopieren', async () => { try { await navigator.clipboard.writeText(a); meldung = 'Adresse kopiert.'; } catch { meldung = 'Kopieren gesperrt. Schreib die Adresse ab.'; } zeigen(); });
    const adresse = () => { const a = L.adressen?.[0]; return a ? [h('p', { class: 'netz-adresse' }, a), hin('Diese Adresse öffnen die anderen im Browser. Alle brauchen dasselbe WLAN oder Kabelnetz.'), kopieren(a)] : [hin('Der Rechner hängt an keinem Netz. Verbinde ihn mit dem WLAN und starte neu.')]; };
    if (L.rolle) kids.push(teil(L.rolle === 'gastgeber' ? 'Deine Runde ist offen' : 'Du bist dabei', h('ul', { class: 'netz-liste' }, (R?.spieler || []).map(s => h('li', null, s.name, s.gastgeber ? h('small', null, 'Gastgeber') : null))), ...(L.rolle === 'gastgeber' ? adresse() : []), knopf('Runde verlassen', () => tue(() => net.verlassen()))));
    else if (L.server) kids.push(teil(R ? `${R.gastgeber || 'Jemand'} hat eine Runde offen` : 'Neue Runde', feld('Dein Name', name), R ? knopf('Beitreten', () => tue(() => net.beitreten(wer())), 'btn btn-go btn-klein') : knopf('Runde eröffnen', () => tue(() => net.gastgeber(ui.startOptions(), wer())), 'btn btn-go btn-klein'), hin('Bis zu 8 Leute. Bots füllen die Teams auf.')), ...(R ? [] : [teil('Einladen', ...adresse())]));
    else kids.push(teil('So geht es', hin('Zusammen spielen klappt mit der Version auf deinem Rechner. Ein Rechner startet das Spiel, die anderen öffnen seine Adresse.'), h('ol', { class: 'netz-schritte' }, h('li', null, 'DesertConvoy.zip herunterladen und entpacken'), h('li', null, 'Doppelklick auf «Start-Windows.bat» oder «Start-Mac.command»'), h('li', null, 'Angezeigte Adresse den anderen schicken'))));
    if (net && !L.rolle && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) kids.push(teil('Bei jemand anderem mitspielen', ...(L.server ? [] : [feld('Dein Name', name)]), feld('Adresse des Gastgebers', adr), knopf('Verbinden', () => tue(async () => { if (!adr.value.trim()) throw Error('Trag zuerst die Adresse ein.'); await net.beitreten(wer(), adr.value.trim()); }))));
    b.replaceChildren(...kids, h('p', { class: 'netz-meldung', role: 'status' }, laeuft ? 'Verbinde …' : meldung)); if (b.contains(fokus)) fokus.focus();
  }
  return { zeigen };
}
