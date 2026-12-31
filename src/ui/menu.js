// Laden, Hauptmenü, Einstellungen/Steuerung, Pause, Ende.
import { h, button, setText, setCls, setScaleX, store } from './dom.js';
import { createFreunde } from './freunde.js';
import { arrowIcon, closeIcon, flagIcon } from './icons.js';
import { CONTROLS, TIPS } from './texts.js';
import { START, HILFE, ZIEL } from './anleitung.js';
import { drawFieldMap } from './map.js';

const SET_KEY = 'dcbv.settings', OPT_KEY = 'dcbv.options';
export const DEFAULT_SETTINGS = {
  quality: 'auto', ruhig: true, resolutionScale: 1, fov: 75, sensitivity: 1, invertY: false, motionBlur: true,
  volumeMaster: .8, volumeSfx: 1, volumeMusic: .6, volumeUi: .7, volumeVoice: 1,
};
const pct = (v) => `${Math.round(v * 100)} %`;
const SETTINGS = [
  ['Grafik', [
    { key: 'quality', label: 'Grafikstufe', options: [['auto', 'Automatisch'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']] },
    { key: 'resolutionScale', label: 'Auflösungsskala', range: [.5, 1, .05], fmt: pct },
    { key: 'fov', label: 'Sichtfeld', range: [60, 100, 1], fmt: (v) => `${v}°` },
    { key: 'motionBlur', label: 'Bewegungsunschärfe', toggle: true },
    { key: 'ruhig', label: 'Ruhige Anzeige', toggle: true },
  ]],
  ['Maus und Umsehen', [
    { key: 'sensitivity', label: 'Empfindlichkeit', range: [.2, 3, .05], fmt: (v) => v.toFixed(2) },
    { key: 'invertY', label: 'Y-Achse umkehren', toggle: true },
  ]],
  ['Lautstärke', [
    { key: 'volumeMaster', label: 'Gesamt', range: [0, 1, .05], fmt: pct },
    { key: 'volumeSfx', label: 'Effekte', range: [0, 1, .05], fmt: pct },
    { key: 'volumeMusic', label: 'Musik und Radio', range: [0, 1, .05], fmt: pct },
    { key: 'volumeUi', label: 'Menütöne', range: [0, 1, .05], fmt: pct },
    { key: 'volumeVoice', label: 'Stimmen', range: [0, 1, .05], fmt: pct },
  ]],
];

/** Auswahlgruppe aus nativen Radios (Pfeiltasten funktionieren von selbst). */
export function choice(name, legend, options, value, onChange, cls = '') {
  const inputs = [];
  const el = h('fieldset', { class: `choice ${cls}` }, h('legend', null, legend),
    h('div', { class: 'choice-row' }, options.map(([v, label, extra]) => {
      const input = h('input', { type: 'radio', name, value: v });
      input.checked = v === value;
      input.addEventListener('change', () => onChange(v));
      inputs.push(input);
      return h('label', { class: 'choice-item', 'data-value': v }, input, h('span', { class: 'choice-face' }, extra, h('span', { class: 'choice-label' }, label)));
    })));
  return { el, set: (v) => inputs.forEach((i) => (i.checked = i.value === v)) };
}

function slider(label, [min, max, step], value, fmt, onInput) {
  const out = h('output', null, fmt(value));
  const input = h('input', { type: 'range', min, max, step, 'aria-label': label });
  input.value = value;
  const paint = () => input.style.setProperty('--fill', `${((input.value - min) / (max - min)) * 100}%`);
  paint();
  input.addEventListener('input', () => { paint(); out.textContent = fmt(+input.value); onInput(+input.value); });
  return h('label', { class: 'slider' }, h('span', { class: 'slider-label' }, label), out, input);
}

export function createLoading(ui) {
  const art = h('canvas', { class: 'load-art', 'aria-hidden': 'true' });
  const map = drawFieldMap(ui.data.map);
  art.width = art.height = map.width;
  art.getContext('2d').drawImage(map, 0, 0);
  const bar = h('div', { class: 'ruler-fill' }), pct_ = h('span', { class: 'load-pct' }, '0 %'), text = h('span', { class: 'load-text' }, 'Karte wird geladen');
  const tip = h('p', { class: 'load-tip' });
  let hilfe, dg, uhr = 0;
  const el = h('section', { class: 'screen s-loading', 'aria-label': 'Laden' },
    art, h('div', { class: 'load-shade' }), hilfe = h('p', { class: 'load-hilfe', hidden: true }, h('span', null, 'Der Start dauert ungewöhnlich lange. Beim ersten Mal rechnet der Browser die Grafik vor.'), button('btn btn-line', { onclick: () => ui.hooks.onEinfach?.() }, 'Mit einfacher Grafik starten'), dg = h('textarea', { class: 'end-feld', readonly: true, rows: 7, hidden: true, 'aria-label': 'Diagnose' })),
    h('div', { class: 'load-box' },
      title(),
      tip,
      h('div', { class: 'load-row' }, text, pct_),
      h('div', { class: 'ruler', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, bar)));
  return {
    el,
    show() { tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; hilfe.hidden = true; clearTimeout(uhr); uhr = setTimeout(() => { hilfe.hidden = false; }, 40000); },
    fehler(t) { clearTimeout(uhr); setText(text, t); hilfe.firstChild.textContent = 'Der Start ist gescheitert. Schick mir bitte diesen Text:'; dg.value = ui.hooks.onDiagnose?.() || t; dg.hidden = false; hilfe.hidden = false; },
    set(v, label) {
      setScaleX(bar, v); setText(pct_, `${Math.round(v * 100)} %`);
      if (label) setText(text, label);
    },
  };
}

function title() {
  return h('h1', { class: 'title' }, h('span', { class: 'title-a' }, 'Desert Convoy'), h('span', { class: 'sr-only' }, ': '), h('span', { class: 'title-b' }, 'Broken Valley'));
}

const LOOK_SKY = {
  mittag: 'linear-gradient(#4f8fc4, #cfe0e4 58%, #d8bf8c 59%, #a98a58)',
  abend: 'linear-gradient(#5a5478, #f0a35a 58%, #9a6434 59%, #54341c)',
  sturm: 'linear-gradient(#8a7350, #c7a773 58%, #a9844f 59%, #6f5432)',
};

export function createMenu(ui) {
  const { map, music } = ui.data;
  const looks = Object.entries(map.looks);
  const opts = { look: map.look || looks[0][0], bots: map.bots, difficulty: 'normal', ...store.get(OPT_KEY, {}) }; if (store.get('dcbv.bots', 0) !== 2) { store.set('dcbv.bots', 2); opts.bots = map.bots; } // frühere Vorgabe von 12 Bots nicht weiterschleppen
  if (!map.looks[opts.look]) opts.look = looks[0][0];
  const save = (k, v) => { opts[k] = v; store.set(OPT_KEY, opts); ui.sound('select'); ui.hooks.onSetting?.(k, v); };

  const lookGroup = choice('look', 'Lichtstimmung', looks.map(([id, l]) => {
    const sky = h('span', { class: 'sky', 'aria-hidden': 'true' });
    sky.style.background = LOOK_SKY[id] || LOOK_SKY.mittag;
    return [id, l.name, sky];
  }), opts.look, (v) => save('look', v), 'looks');

  const diff = choice('difficulty', 'Schwierigkeit der Bots', [['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer']], opts.difficulty, (v) => save('difficulty', v));

  // Einladung aus einem geteilten Link: ?duell=Punkte&von=Name
  const Q = new URLSearchParams(location.search), duell = Math.max(0, Math.min(999999, +Q.get('duell') || 0));
  if (duell) { const L = Q.get('look'), b = +Q.get('bots'), d = Q.get('stufe'); if (map.looks[L]) opts.look = L; if (Q.has('bots') && b >= 0 && b <= 32) opts.bots = b; if (['easy', 'normal', 'hard'].includes(d)) opts.difficulty = d; lookGroup.set(opts.look); diff.set(opts.difficulty); }
  const startBtn = button('btn btn-go', { onclick: () => { ui.sound('deploy'); ui.hooks.onStart?.({ ...ui.startOptions(), sofort: true }); } }, h('span', null, 'Sofort spielen'), h('span', { html: arrowIcon() }));
  const wahl = button('btn btn-line', { class: 'btn btn-line', 'aria-expanded': 'false', onclick: () => { const auf = wahlBox.hidden; wahlBox.hidden = !auf; wahl.setAttribute('aria-expanded', `${auf}`); ui.sound('click'); if (auf) wahlBox.scrollIntoView({ block: 'nearest' }); } }, 'Klasse, Licht und Bots wählen');
  const wahlBox = h('div', { class: 'menu-opts', hidden: true },
    lookGroup.el,
    h('div', { class: 'bots' }, slider('Bots im Einsatz', [0, 32, 2], opts.bots, (v) => `${v}`, (v) => { opts.bots = v; store.set(OPT_KEY, opts); ui.hooks.onSetting?.('bots', v); })),
    diff.el,
    button('btn btn-line btn-einsatz', { onclick: () => { ui.sound('deploy'); ui.hooks.onStart?.(ui.startOptions()); } }, h('span', null, 'Klasse und Ort wählen'), h('span', { html: arrowIcon() })));
  const freunde = createFreunde(ui), A = ui.data.absender;

  const el = h('section', { class: 'screen s-menu', 'aria-label': 'Hauptmenü' },
    h('div', { class: 'menu-col' },
      h('header', { class: 'menu-head' }, title(), h('p', { class: 'menu-sub' }, `${map.flags.length} Flaggen, ${map.tickets} Tickets je Team, ${map.size} × ${map.size} m`), h('div', { class: 'ruler', 'aria-hidden': 'true' })),
      h('div', { class: 'menu-main' },
        startBtn, h('p', { class: 'menu-hin' }, duell ? `${(Q.get('von') || 'Jemand').slice(0, 20)} hat ${duell} Punkte geholt. Schlägst du das?` : 'Du startest als Schütze im Kampfheli. Ein Kamerad fliegt.'),
        wahl, button('btn btn-line', { onclick: () => ui.openSheet('freunde') }, 'Mit Freunden im selben Netz'),
        h('div', { class: 'menu-foot' },
          button('btn btn-line', { onclick: () => ui.openSheet('settings') }, 'Einstellungen'),
          button('btn btn-line', { onclick: () => ui.openSheet('anleitung') }, 'Anleitung'))),
      wahlBox),
    A?.name ? h('p', { class: 'menu-absender' }, h('b', null, `Ein Spiel von ${A.name}`), h('a', { href: A.url, target: '_blank', rel: 'noopener' }, A.text)) : null,
    music?.menu ? h('p', { class: 'menu-track' }, h('span', { class: 'eq', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), h('span', null, h('b', null, music.menu.title), h('small', null, music.menu.artist))) : null);

  return { el, opts, duell, freunde, focus: () => startBtn.focus({ preventScroll: true }) };
}

export function createSheet(ui) {
  const settings = { ...DEFAULT_SETTINGS, ...store.get(SET_KEY, {}) };
  const set = (key, v) => { settings[key] = v; store.set(SET_KEY, settings); ui.hooks.onSetting?.(key, v); };

  const settingsBody = h('div', { class: 'sheet-body' }, SETTINGS.map(([group, rows]) => h('section', null, h('h3', null, group), rows.map((r) => {
    if (r.options) return choice(`set-${r.key}`, r.label, r.options, settings[r.key], (v) => { ui.sound('select'); set(r.key, v); }).el;
    if (r.range) return slider(r.label, r.range, settings[r.key], r.fmt, (v) => set(r.key, v));
    const input = h('input', { type: 'checkbox', role: 'switch' });
    input.checked = settings[r.key];
    input.addEventListener('change', () => { ui.sound('select'); set(r.key, input.checked); });
    return h('label', { class: 'switch' }, h('span', null, r.label), input, h('i', { 'aria-hidden': 'true' }));
  }))));

  const diag = h('textarea', { class: 'end-feld', readonly: true, rows: 9, hidden: true, 'aria-label': 'Diagnose' });
  settingsBody.append(h('section', null, h('h3', null, 'Hilfe bei Problemen'), h('p', { class: 'sheet-note' }, 'Läuft etwas nicht? Kopiere die Diagnose und schick sie mit. Sie enthält nur Angaben zu Browser und Grafikkarte.'), button('btn btn-line', { onclick: async () => { diag.value = ui.hooks.onDiagnose?.() || ''; diag.hidden = false; try { await navigator.clipboard.writeText(diag.value); } catch { diag.select(); } } }, 'Diagnose kopieren'), diag));
  const teil = (art, [t, L]) => h('section', { class: 'nur-anleitung' }, h('h3', null, t), h(art, { class: 'netz-schritte' }, L.map((x) => h('li', null, x))));
  const controlsBody = h('div', { class: 'sheet-body' }, teil('ul', ZIEL),
    CONTROLS.map(([group, rows]) => h('section', null, h('h3', null, group), h('dl', { class: 'tasten' }, rows.map(([k, v]) => h('div', null, h('dt', null, h('kbd', null, k)), h('dd', null, v)))))),
    h('section', null, h('h3', null, 'Handy'), h('p', { class: 'sheet-note' }, 'Linker Daumen bewegt, rechte Bildhälfte sieht um. Feuern, Zielen und alles Weitere liegen als Knöpfe rechts. Spiel im Querformat.')),
    START.map((s) => teil('ol', s)), teil('ul', HILFE));

  const freundeBody = ui.freundeBody = h('div', { class: 'sheet-body' }), heading = h('h2', { id: 'sheet-title' });
  const close = button('btn-icon', { 'aria-label': 'Schliessen', onclick: () => api.close(), html: closeIcon() });
  const panel = h('div', { class: 'sheet-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' }, h('header', null, heading, close), settingsBody, controlsBody, freundeBody);
  const el = h('div', { class: 'sheet', hidden: true }, h('div', { class: 'sheet-shade', onclick: () => api.close() }), panel);
  let opener = null;

  // Fokus bleibt im Dialog
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...panel.querySelectorAll('button, input')].filter((n) => n.offsetParent !== null && (n.type !== 'radio' || n.checked));
    const first = f[0], last = f.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  const api = {
    el, settings,
    open(which) {
      opener = document.activeElement;
      heading.textContent = { controls: 'Steuerung', anleitung: 'Anleitung', freunde: 'Mit Freunden spielen' }[which] || 'Einstellungen'; freundeBody.hidden = which !== 'freunde'; if (which === 'freunde') ui.screens.menu.freunde.zeigen();
      settingsBody.hidden = which !== 'settings';
      controlsBody.hidden = which !== 'controls' && which !== 'anleitung'; for (const s of controlsBody.querySelectorAll('.nur-anleitung')) s.hidden = which !== 'anleitung';
      el.hidden = false;
      (controlsBody.hidden ? settingsBody : controlsBody).scrollTop = 0;
      close.focus({ preventScroll: true });
      ui.sound('click');
    },
    close() {
      if (el.hidden) return;
      el.hidden = true;
      opener?.focus?.({ preventScroll: true });
      ui.sound('back');
    },
  };
  return api;
}

export function createPause(ui) {
  const resume = button('btn btn-go', { onclick: () => { ui.sound('click'); ui.hooks.onResume?.(); } }, h('span', null, 'Weiter'), h('span', { html: arrowIcon() }));
  const el = h('section', { class: 'screen s-pause', 'aria-label': 'Pause' },
    h('div', { class: 'pause-col' },
      h('h2', null, 'Pause'),
      resume,
      button('btn btn-line', { onclick: () => ui.openSheet('settings') }, 'Einstellungen'),
      button('btn btn-line', { onclick: () => ui.openSheet('controls') }, 'Steuerung'),
      button('btn btn-quiet', { onclick: () => { ui.sound('back'); ui.hooks.onQuit?.(); } }, 'Einsatz verlassen')));
  return { el, focus: () => resume.focus({ preventScroll: true }) };
}

export function createEnd(ui) {
  const { map } = ui.data;
  const head = h('h2', { class: 'end-head' }), sub = h('p', { class: 'end-sub' });
  const score = {}, teams = h('div', { class: 'end-teams' }, Object.entries(map.teams).map(([id, t]) =>
    h('div', { class: `end-team team-${id}` }, h('span', { class: 'end-flag', html: flagIcon() }), h('span', { class: 'end-name' }, t.name), score[id] = h('b', null, '0'))));
  const stat = {};
  const stats = h('dl', { class: 'end-stats' }, [['score', 'Punkte'], ['k', 'Abschüsse'], ['d', 'Tode'], ['head', 'Kopftreffer'], ['vehicles', 'Fahrzeugtreffer'], ['rank', 'Rang']].map(([k, label]) =>
    h('div', { class: `stat-${k}` }, h('dt', null, label), stat[k] = h('dd', null, '0'))));
  const again = button('btn btn-go', { onclick: () => { ui.sound('deploy'); ui.hooks.onStart?.(ui.startOptions()); } }, h('span', null, 'Nochmals spielen'), h('span', { html: arrowIcon() }));
  const wette = h('b'), gut = h('span'), kopie = button('btn btn-line', { onclick: async () => { ui.sound('click'); const ok = await ui.teilen(last.stats.score, last.outcome); setText(kopie, ok ? 'Kopiert' : 'Kopieren gesperrt, Text unten markieren'); feld.hidden = ok; if (!ok) { feld.value = ui.teilText(last.stats.score); feld.select(); } setTimeout(() => setText(kopie, 'Herausforderung kopieren'), 4000); } }, 'Herausforderung kopieren'), feld = h('textarea', { class: 'end-feld', readonly: true, hidden: true, rows: 3, 'aria-label': 'Text zum Kopieren' });
  const teil = h('div', { class: 'end-teilen' }, wette, gut, kopie, feld); let last = { stats: {} };
  const el = h('section', { class: 'screen s-end', 'aria-label': 'Ergebnis' },
    h('div', { class: 'end-col' }, head, sub, teams, h('h3', null, 'Dein Einsatz'), stats, teil,
      h('div', { class: 'end-actions' }, again, button('btn btn-line', { onclick: () => { ui.sound('back'); ui.hooks.onQuit?.(); } }, 'Zum Menü'))));
  return {
    el,
    focus: () => again.focus({ preventScroll: true }),
    render(r) {
      last = r; const D = ui.screens.menu.duell, p = +r.stats.score || 0; wette.textContent = D ? (p > D ? `Geschlagen: ${p} gegen ${D} Punkte` : `${p} von ${D} Punkten. Noch ein Versuch?`) : `${p} Punkte. Wer schlägt das?`; gut.textContent = ui.teilLink(p) ? 'Dein Link startet dieselbe Karte mit denselben Einstellungen.' : 'Kopiere den Text und schick ihn deinen Leuten.';
      setCls(el, 'lost', r.outcome === 'lost');
      head.textContent = r.outcome === 'won' ? 'Sieg' : r.outcome === 'lost' ? 'Niederlage' : 'Unentschieden';
      const name = map.teams[r.winner]?.name;
      sub.textContent = name ? `${name} hält das Tal.` : 'Kein Team hält das Tal.';
      for (const id in score) {
        score[id].textContent = Math.max(0, Math.ceil(r.tickets?.[id] ?? 0));
        setCls(score[id].parentNode, 'winner', id === r.winner);
      }
      for (const k in stat) stat[k].textContent = r.stats[k] ?? '–';
    },
  };
}
