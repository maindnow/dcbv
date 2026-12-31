// Einstieg: Team, Klasse, Waffen, Zubehör, Karte mit Einstiegspunkten.
import { h, button, setText, setCls, setScaleX, setVar, store } from './dom.js';
import { classIcon, weaponIcon, vehicleIcon, arrowIcon } from './icons.js';
import { choice } from './menu.js';

const KEY = 'dcbv.loadout';
const SLOTS = [['top', 'Visier'], ['muzzle', 'Mündung'], ['bottom', 'Unten'], ['side', 'Seite']];
const dmgOf = (w, a) => w.damage * (w.pellets || 1) * a.reduce((m, x) => m * (x.damage || 1), 1);
// [Schlüssel, Name, Wert, Anzeige, Balkenlänge 0..1, weniger ist besser]
const STATS = [
  ['damage', 'Schaden', (w, a) => dmgOf(w, a), (v, w) => (w.pellets ? `${w.pellets} × ${Math.round(v / w.pellets)}` : `${Math.round(v)}`), (v) => Math.sqrt(v / 420)],
  ['range', 'Reichweite', (w, a) => (w.projectile ? w.velocity * 2 : w.falloff[1]) * a.reduce((m, x) => m * (x.velocity || 1), 1), (v) => `${Math.round(v)} m`, (v) => Math.sqrt(v / 700)],
  ['rate', 'Kadenz', (w) => w.rpm, (v) => `${Math.round(v)} /min`, (v) => v / 800],
  ['recoil', 'Rückstoss', (w, a) => w.recoil[0] * a.reduce((m, x) => m * (x.recoil || 1), 1), (v) => `${v.toFixed(2)}°`, (v) => v / 4.5, true],
  ['spread', 'Streuung Hüfte', (w, a) => w.spreadHip * a.reduce((m, x) => m * (x.spreadHip || 1), 1), (v) => `${v.toFixed(1)}°`, (v) => v / 6, true],
];

export function createDeploy(ui) {
  const { data } = ui, { map, classes, weapons, attachments, vehicles } = data;
  const saved = store.get(KEY, {});
  const teamIds = Object.keys(map.teams), classIds = Object.keys(classes);
  const sel = {
    team: teamIds.includes(saved.team) ? saved.team : teamIds[0],
    classId: classes[saved.classId] ? saved.classId : classIds[0],
    primary: saved.primary || {}, secondary: saved.secondary || {}, attach: saved.attach || {},
    slot: 'primary', spawnId: null,
  };
  const persist = () => store.set(KEY, { team: sel.team, classId: sel.classId, primary: sel.primary, secondary: sel.secondary, attach: sel.attach });
  const picked = (slot) => { const list = classes[sel.classId][slot]; const v = sel[slot][sel.classId]; return list.includes(v) ? v : list[0]; };
  const fitted = (wid) => {
    const out = {};
    for (const [slot] of SLOTS) { const a = sel.attach[wid]?.[slot]; if (a && weapons[wid].attach?.includes(a) && attachments[a]?.slot === slot) out[slot] = a; }
    return out;
  };

  // ---------- Kopf ----------
  const teamGroup = choice('team', 'Team', teamIds.map((id) => [id, map.teams[id].name]), sel.team, (v) => { sel.team = v; sel.spawnId = null; persist(); ui.sound('select'); paintTeam(); paintSpawns(); }, 'teams');
  const classGroup = choice('class', 'Klasse', classIds.map((id) => [id, classes[id].name, h('span', { html: classIcon(id) })]), sel.classId,
    (v) => { sel.classId = v; sel.slot = 'primary'; persist(); ui.sound('select'); paintLoadout(); }, 'classes');
  const classText = h('p', { class: 'dp-classtext' });

  // ---------- Ausrüstung ----------
  const slotBtns = {}, slotParts = {};
  const tabs = h('div', { class: 'dp-slots' }, ['primary', 'secondary'].map((s) => {
    const icon = h('span', { class: 'dp-slot-icon' }), name = h('b');
    slotParts[s] = { icon, name };
    return slotBtns[s] = button('dp-slot', { onclick: () => { sel.slot = s; ui.sound('click'); paintLoadout(); } },
      h('small', null, s === 'primary' ? 'Primärwaffe' : 'Seitenwaffe'), icon, name);
  }));
  const gear = h('ul', { class: 'dp-gear', 'aria-label': 'Weiteres Gerät' });
  const weaponBox = h('div', { class: 'dp-weapons' }), weaponText = h('p', { class: 'dp-weapontext' });
  const attachBox = h('div', { class: 'dp-attach' });
  const meta = h('p', { class: 'dp-meta' });
  const bars = {};
  const statBox = h('dl', { class: 'dp-stats' }, STATS.map(([key, label, , , , less]) => {
    const fill = h('i', { class: 'now' }), gain = h('i', { class: 'base' }), val = h('span'), delta = h('em');
    bars[key] = { fill, gain, val, delta };
    return h('div', null, h('dt', null, label, less ? h('small', null, ' (weniger ist besser)') : null), h('dd', null, h('span', { class: 'bar' }, gain, fill), val, delta));
  }));

  function paintStats(wid) {
    const w = weapons[wid], att = Object.values(fitted(wid)).map((a) => attachments[a]);
    for (const [key, , calc, fmt, len, less] of STATS) {
      const b = bars[key], base = calc(w, []), now = calc(w, att), diff = base ? Math.round((now / base - 1) * 100) : 0;
      const better = less ? diff < 0 : diff > 0;
      setScaleX(b.gain, len(Math.max(base, now)));
      setScaleX(b.fill, len(Math.min(base, now)));
      setCls(b.gain, 'good', diff && better); setCls(b.gain, 'bad', diff && !better);
      setText(b.val, fmt(now, w));
      setText(b.delta, diff ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)} %` : '');
      setCls(b.delta, 'good', diff && better); setCls(b.delta, 'bad', diff && !better);
    }
    const sight = att.find((a) => a.slot === 'top');
    const time = w.adsTime * (sight?.adsTime || 1);
    const zoom = sight?.scope === 'scope8' ? ', 8-fache Vergrösserung' : sight?.scope === 'scope4' ? ', 4-fache Vergrösserung' : '';
    meta.textContent = `Magazin ${w.mag}, Reserve ${w.reserve}, Nachladen ${w.reload.toFixed(1)} s, Anlegen ${time.toFixed(2)} s${zoom}`;
  }

  function paintAttach(wid) {
    const w = weapons[wid], cur = fitted(wid);
    attachBox.textContent = '';
    for (const [slot, label] of SLOTS) {
      const list = (w.attach || []).filter((a) => attachments[a]?.slot === slot);
      if (!list.length) continue;
      const hint = h('p', { class: 'dp-hint' }, cur[slot] ? attachments[cur[slot]].text : '');
      const group = choice(`att-${slot}`, label, [['', 'Ohne'], ...list.map((a) => [a, attachments[a].name])], cur[slot] || '', (v) => {
        (sel.attach[wid] ||= {})[slot] = v || null;
        hint.textContent = v ? attachments[v].text : '';
        persist(); ui.sound('select'); paintStats(wid);
      }, 'chips');
      group.el.append(hint);
      attachBox.append(group.el);
    }
    if (!attachBox.childElementCount) attachBox.append(h('p', { class: 'dp-hint' }, 'Kein Zubehör für diese Waffe.'));
  }

  function paintLoadout() {
    const cls = classes[sel.classId], wid = picked(sel.slot), w = weapons[wid];
    classGroup.set(sel.classId);
    classText.textContent = cls.text;
    for (const s in slotBtns) {
      const id = picked(s);
      slotBtns[s].setAttribute('aria-pressed', s === sel.slot);
      slotParts[s].icon.innerHTML = weaponIcon(id, weapons[id].type);
      slotParts[s].name.textContent = weapons[id].name;
    }
    gear.textContent = '';
    const gadgets = [...cls.gadgets];
    if (cls.grenades && !gadgets.includes('splitter')) gadgets.push('splitter');
    for (const id of gadgets) {
      const g = weapons[id];
      if (!g || (id === 'splitter' && !cls.grenades)) continue;
      gear.append(h('li', { title: g.text }, h('span', { html: weaponIcon(id, g.type) }), h('span', null, id === 'splitter' ? `${cls.grenades} × ${g.name}` : g.name)));
    }
    weaponBox.textContent = '';
    const list = cls[sel.slot];
    if (list.length > 1) weaponBox.append(choice('weapon', 'Waffe wählen', list.map((id) => [id, weapons[id].name]), wid, (v) => {
      sel[sel.slot][sel.classId] = v; persist(); ui.sound('select'); paintLoadout();
      weaponBox.querySelector('input:checked')?.focus({ preventScroll: true });
    }, 'chips').el);
    weaponText.textContent = w.text;
    paintAttach(wid);
    paintStats(wid);
  }

  // ---------- Karte ----------
  const mapCanvas = h('canvas', { class: 'dp-mapbg', 'aria-hidden': 'true' });
  const flagLayer = h('div', { class: 'dp-flags' }), spawnLayer = h('div', { class: 'dp-spawns' });
  const mapBox = h('div', { class: 'dp-map' }, mapCanvas, flagLayer, spawnLayer);
  const place = (el, x, z) => {
    x = Math.round(x); z = Math.round(z);
    if (el._mx === x && el._mz === z) return;
    el._mx = x; el._mz = z;
    el.style.left = `${((x + map.size / 2) / map.size) * 100}%`;
    el.style.top = `${((z + map.size / 2) / map.size) * 100}%`;
  };
  const flagEls = map.flags.map((f) => {
    const el = h('div', { class: 'dp-flag' }, h('b', null, f.letter), h('span', null, f.name));
    place(el, f.x, f.z);
    flagLayer.append(el);
    return el;
  });
  let spawnEls = new Map(), spawnSig = '', state = null, userSpawn = false, painted = 0;

  const spawnList = () => {
    const all = state?.spawns?.length ? state.spawns : map.bases.map((b) => ({ ...b, ok: true }));
    return all.filter((s) => !s.team || s.team === sel.team);
  };

  const spawnName = h('b'), goLabel = h('span'), go = button('btn btn-go', {
    onclick: () => {
      if (!sel.spawnId) return;
      const primary = picked('primary'), secondary = picked('secondary');
      ui.sound('deploy');
      ui.hooks.onDeploy?.({
        team: sel.team, classId: sel.classId, spawnId: sel.spawnId,
        loadout: {
          primary, secondary, gadgets: [...classes[sel.classId].gadgets], grenades: classes[sel.classId].grenades,
          attachments: { [primary]: fitted(primary), [secondary]: fitted(secondary) },
        },
      });
    },
  }, goLabel, h('span', { html: arrowIcon() }));

  // Direkt im Fahrzeug starten: je Art und Sitz ein Knopf
  const rideBox = h('div', { class: 'dp-rides', role: 'group', 'aria-label': 'Direkt im Fahrzeug starten' });
  let rides = new Map(), rideSig = '';
  const ROLLE = { fahren: 'selbst fahren', fliegen: 'selbst fliegen' };
  function rideList() {
    const L = new Map();
    for (const v of state?.fahrzeuge || []) { if (v.team !== sel.team) continue; const k = v.type + v.rolle; if (!L.has(k) || v.id === sel.spawnId) L.set(k, v); }
    return [...L];
  }
  function paintRides() {
    const list = rideList(), sig = list.map(([k]) => k).join('|');
    if (sig !== rideSig) {
      rideSig = sig;
      rides = new Map(list.map(([k, v]) => [k, button('dp-ride', { onclick: () => { const q = rideList().find(([n]) => n === k)?.[1]; if (!q) return; sel.spawnId = q.id; userSpawn = true; ui.sound('select'); paintSpawns(); } },
        h('span', { class: 'dp-ride-icon', html: vehicleIcon(vehicles[v.type]?.model || v.type, v.kind) }), h('b', null, v.name), h('small', null, ROLLE[v.rolle] || v.rolle))]));
      rideBox.replaceChildren(...rides.values());
    }
    for (const [k, v] of list) { const on = String(v.id === sel.spawnId), b = rides.get(k); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); }
    return list;
  }

  function paintSpawns() {
    const list = spawnList(), im = rideList().find(([, v]) => v.id === sel.spawnId)?.[1];
    if (im) list.push(im);
    const ok = (s) => s.ok !== false;
    if (!list.some((s) => s.id === sel.spawnId && ok(s))) { sel.spawnId = list.find(ok)?.id ?? null; userSpawn = false; }
    else if (!userSpawn) sel.spawnId = list.find(ok)?.id ?? sel.spawnId;
    paintRides();
    const sig = list.map((s) => s.id).join('|');
    if (sig !== spawnSig) {
      spawnSig = sig;
      spawnLayer.textContent = '';
      spawnEls = new Map(list.map((s) => {
        const flag = map.flags.find((f) => f.id === s.id), isBase = map.bases.some((b) => b.id === s.id);
        const el = button(`dp-spawn ${flag ? 'at-flag' : isBase ? 'at-base' : 'at-mobile'}`, { onclick: () => { sel.spawnId = s.id; userSpawn = true; ui.sound('select'); paintSpawns(); } },
          h('span', { class: 'dp-spawn-mark' }, flag ? flag.letter : null), flag || s.rolle ? null : h('span', { class: 'dp-spawn-name' }, s.name));
        el.setAttribute('aria-label', `Einstiegspunkt ${s.name}`);
        spawnLayer.append(el);
        return [s.id, el];
      }));
    }
    for (const s of list) {
      const el = spawnEls.get(s.id);
      place(el, s.x, s.z);
      if (el.disabled !== !ok(s)) el.disabled = !ok(s);
      const on = String(s.id === sel.spawnId);
      if (el.getAttribute('aria-pressed') !== on) el.setAttribute('aria-pressed', on);
    }
    // Flaggen, die schon Einstiegspunkt sind, nicht doppelt zeigen
    for (let i = 0; i < map.flags.length; i++) setCls(flagEls[i], 'covered', spawnEls.has(map.flags[i].id));
    const cur = list.find((s) => s.id === sel.spawnId);
    setText(spawnName, cur ? cur.rolle ? `${cur.name}, ${ROLLE[cur.rolle] || cur.rolle}` : cur.name : 'Kein Punkt frei');
    paintGo();
  }

  function paintGo() {
    const wait = Math.ceil(state?.respawnIn || 0);
    const off = wait > 0 || !sel.spawnId;
    if (go.disabled !== off) go.disabled = off;
    setText(goLabel, wait > 0 ? `Einsteigen in ${wait}` : 'Einsteigen');
  }

  function paintTeam() {
    teamGroup.set(sel.team);
    setVar(el, '--own', `var(--${sel.team})`);
  }

  function paintFlags() {
    const flags = state?.flags || [];
    for (let i = 0; i < flagEls.length; i++) {
      const f = flags.find((x) => x.id === map.flags[i].id);
      const owner = f?.owner || 'none';
      if (flagEls[i].dataset.owner !== owner) flagEls[i].dataset.owner = owner;
      const s = spawnEls.get(map.flags[i].id);
      if (s && s.dataset.owner !== owner) s.dataset.owner = owner;
    }
  }

  const el = h('section', { class: 'screen s-deploy', 'aria-label': 'Einsatz vorbereiten' },
    h('div', { class: 'dp-left' },
      h('header', { class: 'dp-head' }, h('h2', null, 'Einsatz vorbereiten'), teamGroup.el, button('btn btn-line dp-quit', { onclick: () => { ui.sound('back'); ui.hooks.onQuit?.(); } }, 'Zum Menü')),
      h('div', { class: 'dp-scroll' },
        classGroup.el, classText,
        tabs,
        h('div', { class: 'dp-editor' }, weaponBox, weaponText, attachBox, statBox, meta),
        h('h3', null, 'Ausserdem dabei'), gear)),
    h('div', { class: 'dp-right' },
      h('div', { class: 'dp-mapwrap' }, mapBox),
      h('p', { class: 'dp-aufgabe' }, h('b', null, 'So gewinnt ihr: '), 'Stell dich in den Kreis einer Flagge, bis sie eurem Team gehört. Wähle einen Punkt auf der Karte oder starte direkt im Fahrzeug.'),
      rideBox,
      h('div', { class: 'dp-go' }, h('p', null, h('small', null, 'Einstieg bei'), spawnName), go)));

  function drawMap() {
    const base = ui.mapBase();
    mapCanvas.width = mapCanvas.height = base.width;
    mapCanvas.getContext('2d').drawImage(base, 0, 0, base.width, base.height);
  }

  paintTeam();
  paintLoadout();
  paintSpawns();

  let drawn = false;
  return {
    el,
    sel,
    drawMap: () => { drawn = false; },
    show(s) {
      state = s;
      painted = 0;
      if (!drawn) { drawMap(); drawn = true; }
      userSpawn = false;
      paintSpawns(); paintFlags();
    },
    focus: () => go.focus({ preventScroll: true }),
    redraw() { drawMap(); drawn = true; },
    update(s) {
      state = s;
      const now = performance.now();
      if (now - painted < 200) return; // Karte und Punkte: 5 Hz reichen
      painted = now;
      if (s.teamLocked && s.team && sel.team !== s.team) { sel.team = s.team; teamGroup.set(sel.team); paintTeam(); }
      setCls(teamGroup.el, 'locked', !!s.teamLocked);
      paintSpawns();
      paintFlags();
    },
  };
}
