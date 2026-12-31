// Übersetzt die Netz-Schnittstelle in den einfachen, sofort lesbaren Zustand, den src/ui/freunde.js anzeigt
export function netzFuersMenue(net) {
  let st = { da: false, adressen: [], raum: null }, zeit = 0; const L = [], melde = () => L.forEach(f => f()), gut = a => { if (!a.ok) throw Error(a.text); return a; };
  const holen = async () => { if (!net.aktiv) { const n = await net.lage(), neu = JSON.stringify(n) !== JSON.stringify(st); st = n; if (neu) melde(); } };
  net.on('lage', r => { st = { ...st, raum: r }; melde(); }); net.on('verbunden', () => { net.lage().then(n => { st = n; melde(); }); }); net.on('ende', () => { holen().then(melde); });
  return {
    lage() { const r = st.raum, sp = r?.spieler || []; return { server: st.da && st.passt !== false, adressen: st.adressen, rolle: net.rolle, raum: r?.offen || net.aktiv ? { gastgeber: sp.find(s => s.gastgeber)?.name, spieler: sp } : null }; },
    pruefen() { holen(); zeit ||= setInterval(() => { if (!document.hidden && !document.querySelector('.s-game:not([hidden])')) holen(); }, 2500); },
    async gastgeber(opts, name) { gut(await net.gastgeber(opts, name)); }, async beitreten(name, adresse) { gut(await net.beitreten(name, adresse)); }, verlassen() { net.verlassen(); }, on(n, f) { L.push(f); },
  };
}
