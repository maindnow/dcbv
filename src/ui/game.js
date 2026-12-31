// HUD im Einsatz. update() schreibt nur geänderte Werte; Listen sind vorab angelegte Pools.
import { h, setText, setCls, setOpacity, setScaleX, setScaleY, setPos, setRot, setVar, clamp, fmtTime } from './dom.js';
import { classIcon, weaponIcon, vehicleIcon, skullIcon } from './icons.js';
import { Minimap, unitShape } from './map.js';

const DEG = 180 / Math.PI, PPD = 3; // Kompass: Pixel je Grad
const MODE = { auto: 'Dauerfeuer', semi: 'Einzelfeuer', single: 'Einzelfeuer', burst: 'Salve', bolt: 'Repetieren', pump: 'Vorderschaft' };
const STANCE = { crouch: 'Geduckt', prone: 'Liegend', swim: 'Schwimmt', sprint: 'Sprint' };
const SEAT = { driver: 'Fahrer', gunner: 'Schütze', gunL: 'Türschütze links', gunR: 'Türschütze rechts', pass: 'Beifahrer', pass0: 'Passagier', pass1: 'Passagier' };
const HOOK = { idle: 'Haken frei', free: 'Haken frei', near: 'Bereit zum Einhängen', ready: 'Bereit zum Einhängen', attached: 'Last hängt', carrying: 'Last hängt' };

// Anzeige nur bei neuem Wert formatieren (keine Strings pro Frame)
function num(el, v, fmt = String) { if (el._n !== v) { el._n = v; el._text = undefined; el.textContent = fmt(v); } }
const infinite = () => '∞', hpText = (n) => `Zustand ${n} %`;
const meters = (v) => `${v} m`, degrees = (v) => `${v}°`, fpsFmt = (v) => `${v} fps`, pingFmt = (v) => `${v} ms`;

function compassStrip() {
  const names = { 0: 'N', 45: 'NO', 90: 'O', 135: 'SO', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const strip = h('div', { class: 'cmp-strip' });
  for (let d = -90; d <= 450; d += 5) {
    const n = ((d % 360) + 360) % 360, label = names[n];
    const t = h('i', { class: label ? 'major' : n % 15 === 0 ? 'mid' : '' }, label ? h('b', { class: n % 90 === 0 ? 'card' : '' }, label) : n % 15 === 0 ? h('small', null, `${n}`) : null);
    t.style.left = `${(d + 90) * PPD}px`;
    strip.append(t);
  }
  return strip;
}

const RETICLE = {
  scope4: `<svg viewBox="-100 -100 200 200" aria-hidden="true">
    <g stroke="#0b0805" fill="none">
      <path d="M-100 0H-34M34 0H100M0 100V46" stroke-width="3.2"/>
      <path d="M-34 0H-12M12 0H34M0 46V6M0-6V-16" stroke-width=".7"/>
      <path d="M-9-5A10.500 10.500 0 0 1-3-10M9-5A10.500 10.500 0 0 0 3-10M-9 5A10.500 10.500 0 0 0-3 10M9 5A10.500 10.500 0 0 0 3 10" stroke-width=".8"/>
      <path d="M-7 17H7M-5 27H5M-3.500 37H3.500" stroke-width=".8"/>
    </g>
    <circle r="1.1" fill="#d92f1a"/>
    <g fill="#0b0805" font-size="5" font-family="DCBV Archivo, sans-serif" font-weight="700"><text x="9" y="19">1</text><text x="7" y="29">2</text><text x="5.500" y="39">3</text></g>
  </svg>`,
  scope8: `<svg viewBox="-100 -100 200 200" aria-hidden="true">
    <g stroke="#0b0805" fill="none">
      <path d="M-100 0H-52M52 0H100M0 100V52M0-100V-64" stroke-width="2.4"/>
      <path d="M-52 0H-4M4 0H52M0 52V4M0-4V-64" stroke-width=".45"/>
      <path d="M-40-3V3M-30-1.800V1.800M-20-3V3M-10-1.800V1.800M10-1.800V1.800M20-3V3M30-1.800V1.800M40-3V3" stroke-width=".45"/>
      <path d="M-1.800 10H1.800M-3 20H3M-1.800 30H1.800M-3 40H3M-1.800-10H1.800M-3-20H3" stroke-width=".45"/>
    </g>
    <circle r=".7" fill="#0b0805"/>
    <g fill="#0b0805" font-size="4.2" font-family="DCBV Archivo, sans-serif" font-weight="700"><text x="5" y="21.500">2</text><text x="5" y="41.500">4</text><text x="-42" y="10">4</text><text x="39" y="10">4</text></g>
  </svg>`,
};

const OPT = {
  tank: `<svg viewBox="-200 -120 400 240" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M-150-70h-22v26M150-70h22v26M-150 70h-22V44M150 70h22V44"/>
    <path d="M-12 14L0 0l12 14"/><path d="M-120 0H-34M34 0H120"/><path d="M-90-5V5M-62-3V3M62-3V3M90-5V5"/>
    <path d="M-10 30H10M-7 48H7M-5 66H5M0 20V82"/></g>
    <g fill="currentColor" font-size="10" font-weight="700"><text x="14" y="33.500">100</text><text x="11" y="51.500">200</text><text x="9" y="69.500">300</text></g></svg>`,
  rocket: `<svg viewBox="-100 -100 200 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6">
    <circle r="46" stroke-dasharray="52 20.260" stroke-dashoffset="26"/><path d="M0-62V-40M0 40V62M-62 0H-40M40 0H62M-8 0H8M0-8V8"/></g></svg>`,
  cannon: `<svg viewBox="-100 -100 200 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M-34-20V-34H-20M34-20V-34H20M-34 20V34H-20M34 20V34H20M-16 0H-5M5 0H16M0-16V-5M0 5V16"/></g><circle r="1.6" fill="currentColor"/></svg>`,
};

export function createGame(ui) {
  const { map, weapons, classes, vehicles } = ui.data;
  const teamIds = Object.keys(map.teams);
  const colors = Object.fromEntries(teamIds.map((id) => [id, map.teams[id].color]));
  const vWeapons = vehicles.weapons || {};

  // ---------- Kompass und Tickets ----------
  const strip = compassStrip(), heading = h('span', { class: 'cmp-deg' });
  const bearings = map.flags.map((f) => h('b', { class: 'cmp-flag' }, f.letter));
  const compass = h('div', { class: 'cmp', 'aria-hidden': 'true' }, h('div', { class: 'cmp-window' }, strip, bearings), h('i', { class: 'cmp-needle' }), heading);

  const tk = {};
  const side = (id, cls) => {
    const t = map.teams[id], count = h('b', { class: 'tk-num' }), bar = h('i');
    tk[id] = { count, bar };
    return h('div', { class: `tk-side ${cls} team-${id}` }, h('span', { class: 'tk-short' }, t.short), count, h('span', { class: 'tk-bar' }, bar));
  };
  const flagChips = map.flags.map((f) => {
    const fill = h('i');
    return { el: h('li', { class: 'fchip' }, fill, h('span', null, f.letter)), fill };
  });
  const clock = h('span', { class: 'tk-time' });
  const tickets = h('div', { class: 'tk' }, side(teamIds[0], 'left'), h('div', { class: 'tk-mid' }, h('ul', null, flagChips.map((c) => c.el)), clock), side(teamIds[1], 'right'));

  const capName = h('b'), capState = h('span'), capFill = h('i');
  const capture = h('div', { class: 'cap' }, h('p', null, capName, capState), h('span', { class: 'cap-bar' }, capFill));

  // ---------- Flaggenmarker im Bild ----------
  const markers = map.flags.map((f) => {
    const dist = h('small');
    return { el: h('div', { class: 'mk' }, h('div', { class: 'mk-in' }, h('b', null, f.letter), dist)), dist };
  });

  // ---------- Führung: nächstes Ziel, freie Fahrzeuge, Tasten ----------
  const jobLetter = h('b', { class: 'job-letter' }), jobTitle = h('b'), jobDist = h('span'), jobText = h('small');
  const job = h('div', { class: 'job', 'aria-live': 'polite' }, jobLetter, h('div', null, h('p', null, jobTitle, jobDist), jobText));
  const vmarks = Array.from({ length: 4 }, () => { const icon = h('span', { class: 'vm-icon' }), name = h('b'), dist = h('small'); return { el: h('div', { class: 'vm' }, h('div', { class: 'vm-in' }, icon, name, dist)), icon, name, dist, type: '' }; });
  const heads = Array.from({ length: 14 }, () => { const name = h('span'); return { el: h('div', { class: 'kopf' }, h('i'), name), name }; });
  const keyList = h('ul', { class: 'keys', 'aria-label': 'Tasten' });
  let curKeys = null;
  function updateGuide(s) {
    const a = s.auftrag, on = !!a?.an;
    setCls(job, 'on', on);
    if (on) {
      const f = a.id ? map.flags.find((q) => q.id === a.id) : null;
      setText(jobLetter, f ? f.letter : '✓'); setText(jobTitle, a.titel); setText(jobText, a.text);
      setText(jobDist, f ? `${Math.round(a.dist)} m` : '');
    }
    for (let i = 0; i < map.flags.length; i++) setCls(markers[i].el, 'ziel', on && a.id === map.flags[i].id);
    const L = s.fzNah || [];
    for (let i = 0; i < vmarks.length; i++) {
      const m = vmarks[i], v = L[i], show = !!v && v.visible && viewW > 0 && v.dist > 3;
      setCls(m.el, 'on', show);
      if (!show) continue;
      if (m.type !== v.type) { m.type = v.type; m.icon.innerHTML = vehicleIcon(vehicles[v.type]?.model || v.type, v.kind); m.name.textContent = v.name; }
      setPos(m.el, clamp(v.sx, 60, viewW - 60), clamp(v.sy, 130, viewH - 120));
      num(m.dist, Math.round(v.dist), meters);
      setCls(m.el, 'fern', v.dist > 120);
    }
    const K = s.koepfe || [];
    for (let i = 0; i < heads.length; i++) {
      const m = heads[i], q = K[i];
      setCls(m.el, 'on', !!q);
      if (!q) continue;
      setCls(m.el, 'feind', q.feind); setText(m.name, q.dist < 30 ? q.name : ''); setPos(m.el, q.sx, q.sy);
    }
    if (curKeys !== s.tasten) { curKeys = s.tasten; if (curKeys) keyList.replaceChildren(...curKeys.map(([k, t]) => h('li', null, h('kbd', null, k), h('span', null, t)))); setCls(keyList, 'on', !!curKeys); }
  }

  // ---------- Minikarte, Radio, Killfeed ----------
  const miniCanvas = h('canvas', { class: 'mini-canvas', 'aria-label': 'Minikarte' });
  const fps = h('span'), ping = h('span');
  const mini = h('div', { class: 'mini' }, miniCanvas, h('p', { class: 'mini-net' }, fps, ping));
  const minimap = new Minimap(miniCanvas, ui.data, () => ui.mapBase());

  const track = h('b'), artist = h('small');
  const radio = h('div', { class: 'radio' }, h('span', { class: 'radio-dial', 'aria-hidden': 'true' }, h('i')), h('p', null, track, artist));

  const feedRows = Array.from({ length: 5 }, () => {
    const k = h('b'), w = h('span', { class: 'feed-w' }), v = h('b');
    return { el: h('li', null, k, w, v), k, w, v, timer: 0 };
  });
  const feed = h('ul', { class: 'feed', 'aria-live': 'off' }, feedRows.map((r) => r.el));

  // ---------- Mitte ----------
  const ticks = ['t', 'r', 'b', 'l'].map((d) => h('i', { class: `x-${d}` }));
  const cross = h('div', { class: 'cross' }, ticks, h('b'));
  const hit = h('div', { class: 'hit', html: '<svg viewBox="-30 -30 60 60"><path class="h-x" d="M-16-16L-7-7M16-16L7-7M-16 16L-7 7M16 16L7 7"/><path class="h-v" d="M0-18L18 0 0 18-18 0z"/></svg>' });
  const arcs = Array.from({ length: 4 }, () => h('div', { class: 'dmg' }, h('i')));
  let arcNext = 0, hitAnim = null;
  const reloadFill = h('i'), reloadText = h('span', null, 'Nachladen');
  const reload = h('div', { class: 'reload' }, reloadText, h('span', { class: 'reload-bar' }, reloadFill));
  const scores = Array.from({ length: 4 }, () => { const pts = h('b'), txt = h('span'); return { el: h('li', null, pts, txt), pts, txt, anim: null }; });
  const scoreList = h('ul', { class: 'pts' }, scores.map((s) => s.el));
  const toasts = Array.from({ length: 2 }, () => ({ el: h('p', { class: 'toast' }), anim: null }));
  const toastBox = h('div', { class: 'toasts', role: 'status' }, toasts.map((t) => t.el));
  const promptKey = h('kbd'), promptText = h('span');
  const prompt = h('div', { class: 'prompt' }, promptKey, promptText);

  // ---------- Leben ----------
  const hpNum = h('b', { class: 'hp-num' }), hpFill = h('i'), hpLag = h('i', { class: 'lag' }), stFill = h('i');
  const clsIcon = h('span', { class: 'vital-class' }), clsName = h('span'), stance = h('em');
  const vital = h('div', { class: 'vital' },
    clsIcon,
    h('div', { class: 'vital-main' },
      h('p', { class: 'vital-label' }, clsName, stance),
      h('div', { class: 'vital-hp' }, hpNum, h('span', { class: 'hp-bar' }, hpLag, hpFill)),
      h('span', { class: 'st-bar', title: 'Ausdauer' }, stFill)));

  // ---------- Waffe ----------
  const wName = h('b'), wMode = h('span'), wAmmo = h('b', { class: 'am-mag' }), wRes = h('span', { class: 'am-res' }), heatFill = h('i');
  const heat = h('span', { class: 'heat' }, heatFill);
  const slotEls = Array.from({ length: 5 }, (_, i) => { const icon = h('span'), key = h('small', null, `${i + 1}`); return { el: h('li', null, key, icon), icon, key }; });
  const gren = h('span', { class: 'am-gren' }), grenIcon = h('span', { html: weaponIcon('splitter') }), gadget = h('span', { class: 'am-gadget' });
  const grenBox = h('p', { class: 'am-extra' }, grenIcon, gren, gadget);
  const slotList = h('ul', { class: 'am-slots' }, slotEls.map((s) => s.el));
  const ammo = h('div', { class: 'ammo' },
    h('p', { class: 'am-head' }, wMode, wName),
    h('p', { class: 'am-count' }, wAmmo, wRes),
    heat, grenBox, slotList);

  // ---------- Fahrzeug ----------
  const vIcon = h('span', { class: 'veh-icon' }), vName = h('b'), vSeat = h('span'), vHp = h('i'), vHpNum = h('small');
  const seatDots = Array.from({ length: 6 }, () => h('i'));
  const hookEl = h('p', { class: 'veh-hook' });
  const vSpeed = h('b'), vSpeedBox = h('p', { class: 'veh-speed' }, vSpeed, h('small', null, 'km/h'));
  const turretEl = h('span', { class: 'veh-turret-gun' });
  const turret = h('div', { class: 'veh-turret', 'aria-label': 'Turmrichtung', html: '<svg viewBox="-30 -36 60 72"><rect x="-17" y="-26" width="34" height="52" rx="3"/><path d="M-23-28h6v56h-6zM17-28h6v56h-6zM-5-33L0-36l5 3z"/></svg>' }, turretEl);
  turretEl.innerHTML = '<svg viewBox="-30 -36 60 72"><circle r="10"/><rect x="-2.500" y="-34" width="5" height="28"/></svg>';
  const vehCard = h('div', { class: 'veh' },
    vIcon,
    h('div', { class: 'veh-info' }, h('p', null, vName, vSeat), h('span', { class: 'veh-hp' }, vHp), h('p', { class: 'veh-meta' }, vHpNum, h('span', { class: 'veh-seats' }, seatDots)), hookEl),
    vSpeedBox, turret);

  const optTank = h('div', { class: 'opt opt-tank', html: OPT.tank });
  const optRocket = h('div', { class: 'opt opt-rocket', html: OPT.rocket });
  const optGun = h('div', { class: 'opt opt-cannon', html: OPT.cannon });
  const lockText = h('p', { class: 'opt-lock' });
  const hzRoll = h('div', { class: 'hz-roll' });
  const hzPitch = h('div', { class: 'hz-pitch' }, [-30, -20, -10, 0, 10, 20, 30].map((d) => {
    const line = h('i', { class: d === 0 ? 'zero' : d < 0 ? 'neg' : '' }, d ? h('small', null, `${Math.abs(d)}`) : null);
    line.style.top = `${50 - d * 1.6}%`;
    return line;
  }));
  hzRoll.append(hzPitch);
  const hAlt = h('b'), hSpd = h('b'), thrFill = h('i');
  const heliHud = h('div', { class: 'heli' },
    h('div', { class: 'hz' }, hzRoll, h('span', { class: 'hz-craft', html: '<svg viewBox="-60 -12 120 24"><path d="M-56 0H-22L-14 8M56 0H22L14 8M-4 0H4M0-6V0"/></svg>' })),
    h('p', { class: 'heli-read left' }, h('small', null, 'Tempo'), hSpd, h('small', null, 'km/h')),
    h('p', { class: 'heli-read right' }, h('small', null, 'Höhe'), hAlt, h('small', null, 'Meter')),
    h('div', { class: 'heli-thr' }, h('span', null, thrFill), h('small', null, 'Schub')));

  // ---------- Overlays ----------
  const vigFire = h('div', { class: 'vig vig-fire' }), vigHurt = h('div', { class: 'vig vig-hurt' });
  const scopes = Object.fromEntries(Object.entries(RETICLE).map(([id, svg]) => [id, h('div', { class: `scope ${id}` }, h('div', { class: 'scope-ret', html: svg }))]));

  // ---------- Rangliste ----------
  const boardCols = {};
  const board = h('div', { class: 'board', role: 'table', 'aria-label': 'Rangliste' },
    teamIds.map((id) => {
      const total = h('b'), body = h('tbody');
      const rows = Array.from({ length: 17 }, () => {
        const c = [h('td'), h('td'), h('td'), h('td')];
        const tr = h('tr', { hidden: true }, c);
        body.append(tr);
        return { tr, c };
      });
      boardCols[id] = { total, rows };
      return h('div', { class: `board-col team-${id}` }, h('header', null, h('h3', null, map.teams[id].name), total),
        h('table', null, h('thead', null, h('tr', null, ['Name', 'Absch.', 'Tode', 'Punkte'].map((t) => h('th', null, t)))), body));
    }));

  const touchLayer = h('div', { class: 'touch-layer' });
  const rotate = h('div', { class: 'rotate' }, h('span', { class: 'rotate-phone', 'aria-hidden': 'true' }), h('p', null, h('b', null, 'Dreh das Handy'), 'Gespielt wird im Querformat.'));

  const el = h('section', { class: 'screen s-game', 'aria-label': 'Einsatz' },
    scopes.scope4, scopes.scope8, vigFire, vigHurt,
    h('div', { class: 'markers' }, heads.map((m) => m.el), vmarks.map((m) => m.el), markers.map((m) => m.el)),
    heliHud, optTank, optRocket, optGun, lockText,
    h('div', { class: 'top' }, compass, tickets, capture, toastBox),
    mini, job, keyList, radio, feed,
    h('div', { class: 'center' }, cross, hit, arcs, reload),
    scoreList, prompt,
    h('div', { class: 'bl' }, vehCard, vital),
    ammo,
    touchLayer, board, rotate);

  // ---------- Zustand ----------
  let curClass, curVehicle, vDef = {}, curSlots = [], curGadget, lastHp = 100, lastGap = -1, radioKey = '', radioTimer = 0;
  let boardOpen = false, boardAt = 0, viewW = 0, viewH = 0;
  new ResizeObserver(([e]) => { viewW = e.contentRect.width; viewH = e.contentRect.height; }).observe(el);

  const vehicleDef = (v) => vehicles[v.id] || Object.values(vehicles).find((d) => d.name === v.name) || {};
  const seatRole = (v) => (typeof v.seat === 'number' ? vDef.seats?.[v.seat]?.role : v.seat);

  function updateWeapon(s) {
    const v = s.vehicle, vw = v && v.weapon ? (vWeapons[v.weapon] || null) : null;
    const useVeh = !!(v && v.weapon);
    setCls(ammo, 'in-vehicle', useVeh);
    setCls(ammo, 'gone', !!v && !useVeh && seatRole(v) === 'driver');
    const w = s.weapon;
    if (useVeh) {
      setText(wName, vw ? vw.name : v.weapon.name || v.weapon);
      setText(wMode, '');
      if (v.ammo == null) num(wAmmo, -1, infinite); else num(wAmmo, v.ammo);
      setText(wRes, '');
    } else if (w) {
      setText(wName, w.name ?? weapons[w.id]?.name ?? w.id);
      setText(wMode, MODE[w.mode] ?? w.mode ?? '');
      const gadgetOnly = w.ammo == null;
      if (gadgetOnly) num(wAmmo, -1, infinite); else num(wAmmo, w.ammo);
      if (gadgetOnly || w.reserve == null) setText(wRes, ''); else num(wRes, w.reserve);
    }
    const mag = useVeh ? 0 : weapons[w?.id]?.mag;
    setCls(wAmmo, 'low', !!mag && mag > 1 && w.ammo <= Math.ceil(mag * .25));
    const heatV = useVeh ? v.heat ?? w?.heat ?? 0 : w?.heat ?? 0;
    setOpacity(heat, heatV > .01 ? 1 : 0);
    setScaleX(heatFill, heatV);
    setCls(heat, 'hot', heatV > .85);
    const r = (useVeh ? v.reload : w?.reload) || 0, reloading = r > 0 && r < 1;
    setCls(reload, 'on', reloading);
    if (reloading) setScaleX(reloadFill, r);

    const slots = s.slots;
    if (slots) {
      let changed = slots.length !== curSlots.length;
      for (let i = 0; !changed && i < slots.length; i++) changed = slots[i] !== curSlots[i];
      if (changed) {
        curSlots = slots.slice();
        for (let i = 0; i < slotEls.length; i++) {
          const id = slots[i], se = slotEls[i];
          se.el.hidden = !id;
          if (!id) continue;
          se.icon.innerHTML = weaponIcon(id, weapons[id]?.type);
          se.key.textContent = `${i + 1}`;
          se.el.title = weapons[id]?.name ?? id;
        }
      }
      for (let i = 0; i < slotEls.length; i++) setCls(slotEls[i].el, 'active', typeof s.active === 'number' ? s.active === i : s.active === slots[i]);
    }
    const g = s.grenades ?? 0;
    num(gren, g);
    setCls(grenIcon, 'none', !g); setCls(gren, 'none', !g);
    if (curGadget !== s.gadget) {
      curGadget = s.gadget;
      gadget.textContent = s.gadget == null ? '' : typeof s.gadget === 'number' ? `Gerät ${Math.round(s.gadget * (s.gadget <= 1 ? 100 : 1))} %` : weapons[s.gadget]?.name ?? s.gadget;
    }
  }

  function updateVehicle(s) {
    const v = s.vehicle;
    setCls(el, 'in-veh', !!v);
    if (!v) {
      curVehicle = null;
      setCls(el, 'in-heli', false); setCls(el, 'in-tank', false);
      setCls(optTank, 'on', false); setCls(optRocket, 'on', false); setCls(optGun, 'on', false);
      setText(lockText, '');
      return null;
    }
    const def = vDef, role = seatRole(v);
    const kind = v.kind || def.kind || (v.altitude != null && v.throttle != null && v.hasHook != null ? 'heli' : 'car');
    if (curVehicle !== v.id) {
      curVehicle = v.id;
      vIcon.innerHTML = vehicleIcon(def.model || v.id, kind);
      vName.textContent = v.name ?? def.name;
    }
    setText(vSeat, role === 'driver' && kind === 'heli' ? 'Pilot' : SEAT[role] ?? role ?? '');
    setCls(el, 'in-heli', kind === 'heli' && role === 'driver'); setCls(el, 'in-tank', kind === 'tank');
    const max = def.hp || 100, frac = v.hp <= 1 ? v.hp : v.hp / max;
    setScaleX(vHp, frac);
    setCls(vehCard, 'critical', frac < .3);
    num(vHpNum, Math.round(frac * 100), hpText);
    const n = v.seats?.length ?? 0;
    for (let i = 0; i < seatDots.length; i++) {
      seatDots[i].hidden = i >= n;
      if (i < n) { setCls(seatDots[i], 'taken', v.seats[i]); setCls(seatDots[i], 'me', typeof v.seat === 'number' ? v.seat === i : def.seats?.[i]?.role === v.seat); }
    }
    num(vSpeed, Math.round(v.speedKmh || 0));
    const hook = v.hasHook && role === 'driver';
    setCls(hookEl, 'on', hook);
    if (hook) { setText(hookEl, HOOK[v.hookState] ?? v.hookState ?? 'Haken frei'); setCls(hookEl, 'ready', v.hookState === 'near' || v.hookState === 'ready'); setCls(hookEl, 'loaded', v.hookState === 'attached' || v.hookState === 'carrying'); }

    if (kind === 'tank') {
      let rel = v.turretYaw;
      if (rel == null) { const me = s.units?.find(isMe); rel = me ? s.heading - me.heading : 0; }
      setRot(turretEl, rel * DEG);
    }
    const wid = typeof v.weapon === 'string' ? v.weapon : v.weapon?.id;
    const isRocket = wid === 'raketen' || wid === vWeapons.raketen?.name;
    const isCannon = wid === 'kanone75' || wid === vWeapons.kanone75?.name;
    setCls(optTank, 'on', kind === 'tank' && isCannon);
    setCls(optRocket, 'on', isRocket);
    setCls(optGun, 'on', !!v.weapon && !isRocket && !(kind === 'tank' && isCannon));
    const lock = v.lock === true ? 1 : +v.lock || 0;
    setCls(optRocket, 'locked', lock >= 1); setCls(optGun, 'locked', lock >= 1);
    setText(lockText, lock >= 1 ? 'Ziel erfasst' : lock > 0 ? 'Erfasse Ziel' : '');

    if (kind === 'heli') {
      num(hSpd, Math.round(v.speedKmh || 0));
      num(hAlt, Math.round(v.altitude || 0));
      setScaleY(thrFill, v.throttle || 0);
      setRot(hzRoll, -(v.roll || 0) * DEG);
      const p = Math.round(clamp((v.pitch || 0) * DEG, -40, 40) * 4) / 4;
      if (hzPitch._p !== p) { hzPitch._p = p; hzPitch.style.transform = `translate3d(0,${p * 1.6}%,0)`; }
    }
    return kind;
  }
  const isMe = (u) => u.me;

  function updateFlags(s) {
    const flags = s.flags;
    let here = null;
    for (let i = 0; i < map.flags.length; i++) {
      const id = map.flags[i].id;
      let f = null;
      if (flags) for (let j = 0; j < flags.length; j++) if (flags[j].id === id) { f = flags[j]; break; }
      const chip = flagChips[i], m = markers[i], b = bearings[i];
      if (!f) { setCls(m.el, 'on', false); setOpacity(b, 0); continue; }
      const owner = f.owner || 'none', p = f.progress || 0;
      if (chip.el._owner !== owner) { chip.el._owner = owner; chip.el.dataset.owner = m.el.dataset.owner = b.dataset.owner = owner; }
      // progress: +1 = erstes Team (kestrel), -1 = zweites Team (garde)
      const pteam = p > 0 ? teamIds[0] : p < 0 ? teamIds[1] : 'none';
      if (chip.fill._t !== pteam) { chip.fill._t = pteam; chip.fill.dataset.team = pteam; }
      setScaleY(chip.fill, Math.abs(p));
      setCls(chip.el, 'contested', f.contested); setCls(m.el, 'contested', f.contested);

      const show = f.visible && viewW > 0;
      setCls(m.el, 'on', show);
      if (show) {
        setPos(m.el, clamp(f.sx, 28, viewW - 28), clamp(f.sy, 130, viewH - 120));
        num(m.dist, Math.round(f.dist), meters);
        // nahe am Fadenkreuz abschwächen
        setCls(m.el, 'faint', Math.abs(f.sx - viewW / 2) < 60 && Math.abs(f.sy - viewH / 2) < 60);
      }
      if (s.pos) {
        let d = Math.atan2(f.x - s.pos.x, -(f.z - s.pos.z)) - (s.heading || 0);
        d = Math.atan2(Math.sin(d), Math.cos(d)) * DEG;
        const x = Math.round(d * PPD);
        if (b._x !== x) { b._x = x; b.style.transform = `translate3d(${x}px,0,0)`; }
        setOpacity(b, Math.abs(d) < 75 ? 1 : 0);
      }
      if (!here && f.dist <= map.flags[i].r && !(s.vehicle?.altitude > 25)) here = f;
    }
    setCls(capture, 'on', !!here);
    if (here) {
      const p = here.progress || 0, mine = s.team === teamIds[0] ? p : -p;
      setText(capName, here.name);
      setText(capState, here.contested ? 'Umkämpft' : here.owner === s.team ? (mine >= .999 ? 'Gesichert' : 'Wird gefestigt') : here.owner ? 'In Gegnerhand' : mine > 0 ? 'Einnahme läuft' : 'Neutral');
      setCls(capture, 'contested', here.contested);
      setScaleX(capFill, Math.abs(p));
      const team = p > 0 ? teamIds[0] : p < 0 ? teamIds[1] : 'none';
      if (capFill._t !== team) { capFill._t = team; capFill.dataset.team = team; }
    }
  }

  function renderBoard(s) {
    const players = s.players || [];
    for (const id of teamIds) {
      const col = boardCols[id], list = players.filter((p) => p.team === id).sort((a, b) => b.score - a.score);
      setText(col.total, `${Math.max(0, Math.ceil(s.tickets?.[id] ?? 0))} Tickets`);
      for (let i = 0; i < col.rows.length; i++) {
        const { tr, c } = col.rows[i], p = list[i];
        tr.hidden = !p;
        if (!p) continue;
        setText(c[0], p.name); setText(c[1], `${p.k}`); setText(c[2], `${p.d}`); setText(c[3], `${p.score}`);
        setCls(tr, 'dead', p.alive === false);
        setCls(tr, 'me', p.me || p.name === 'Du');
      }
    }
  }

  return {
    el, touchLayer,
    board(open) {
      if (boardOpen === open) return;
      boardOpen = open; boardAt = 0;
      setCls(el, 'show-board', open);
      if (open && ui.state) renderBoard(ui.state);
    },

    update(s, now) {
      // Team
      if (el._team !== s.team && s.team) {
        el._team = s.team;
        setVar(el, '--own', `var(--${s.team})`);
      }
      if (curClass !== s.classId && classes[s.classId]) {
        curClass = s.classId;
        clsIcon.innerHTML = classIcon(s.classId);
        clsName.textContent = classes[s.classId].name;
      }
      // Leben
      const hp = Math.max(0, Math.ceil(s.hp ?? 0));
      if (hp !== lastHp || hpNum._n === undefined) {
        lastHp = hp;
        num(hpNum, hp);
        setScaleX(hpFill, hp / 100); setScaleX(hpLag, hp / 100);
        setCls(vital, 'low', hp <= 30);
      }
      setOpacity(vigHurt, hp < 45 ? (45 - hp) / 45 : 0);
      const st = s.stamina ?? 1;
      setScaleX(stFill, st > 1 ? st / 100 : st);
      setText(stance, STANCE[s.stance] ?? '');
      setOpacity(vigFire, clamp(s.underFire || 0, 0, 1));

      if (s.vehicle && curVehicle !== s.vehicle.id) vDef = vehicleDef(s.vehicle);
      updateWeapon(s);
      const vkind = updateVehicle(s);

      // Zielfernrohr und Fadenkreuz
      const ads = s.ads || 0, scope = !s.vehicle && s.scope && ads > .85 ? s.scope : null;
      setCls(scopes.scope4, 'on', scope === 'scope4');
      setCls(scopes.scope8, 'on', scope === 'scope8');
      setCls(el, 'scoped', !!scope);
      const gap = Math.round(clamp(s.spread ?? 8, 2, 160));
      if (gap !== lastGap) {
        lastGap = gap;
        ticks[0].style.transform = `translate3d(0,${-gap}px,0)`; ticks[1].style.transform = `translate3d(${gap}px,0,0)`;
        ticks[2].style.transform = `translate3d(0,${gap}px,0)`; ticks[3].style.transform = `translate3d(${-gap}px,0,0)`;
      }
      const vehicleAims = s.vehicle && (s.vehicle.weapon || seatRole(s.vehicle) === 'driver' || vkind === 'heli');
      setOpacity(cross, scope || vehicleAims ? 0 : 1 - clamp((ads - .2) * 1.6, 0, 1));

      // Kompass
      const deg = (((s.heading || 0) * DEG) % 360 + 360) % 360;
      const sx = Math.round(-(deg + 90) * PPD * 2) / 2;
      if (strip._x !== sx) { strip._x = sx; strip.style.transform = `translate3d(${sx}px,0,0)`; }
      num(heading, Math.round(deg) % 360, degrees);

      // Tickets
      if (s.tickets) for (const id of teamIds) {
        const n = Math.max(0, Math.ceil(s.tickets[id] ?? 0));
        num(tk[id].count, n);
        setScaleX(tk[id].bar, n / map.tickets);
      }
      num(clock, Math.max(0, Math.ceil(s.time ?? 0)), fmtTime);

      updateFlags(s);
      updateGuide(s);
      minimap.draw(s, now, colors);
      if (s.fps != null) num(fps, Math.round(s.fps), fpsFmt);
      if (s.ping != null) num(ping, Math.round(s.ping), pingFmt);

      // Radio
      const r = s.radio, key = r ? r.track : '';
      if (key !== radioKey) {
        radioKey = key;
        clearTimeout(radioTimer);
        setCls(radio, 'on', !!r);
        setCls(radio, 'small', false);
        if (r) { track.textContent = r.track; artist.textContent = r.artist || ''; radioTimer = setTimeout(() => setCls(radio, 'small', true), 6000); }
      }

      // Hinweis: "[E] Einsteigen" oder reiner Text
      const p = s.prompt || '';
      if (prompt._src !== p) {
        prompt._src = p;
        const m = /^\s*\[([^\]]+)\]\s*(.*)$/.exec(p);
        promptKey.textContent = m ? m[1] : '';
        promptText.textContent = m ? m[2] : p;
        setCls(prompt, 'on', !!p);
        setCls(prompt, 'nokey', !m);
      }

      ui.touchControls.setContext(vkind === 'heli' ? 'heli' : s.vehicle ? 'vehicle' : 'foot', !!p);
      if (boardOpen && now - boardAt > 250) { boardAt = now; renderBoard(s); }
    },

    hitmarker(kind = 'hit') {
      hit.dataset.kind = kind;
      hitAnim?.cancel();
      const big = kind === 'kill' || kind === 'head';
      hitAnim = hit.animate(ui.reducedMotion
        ? [{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }]
        : [{ opacity: 1, transform: `scale(${big ? 1.5 : 1.25})` }, { opacity: 1, transform: 'scale(1)', offset: .35 }, { opacity: 1, offset: .6 }, { opacity: 0, transform: 'scale(.95)' }],
      { duration: big ? 520 : 260, easing: 'ease-out' });
    },

    damageFrom(angle, amount = 20) {
      const a = arcs[arcNext = (arcNext + 1) % arcs.length];
      a.style.rotate = `${angle * DEG}deg`;
      const peak = clamp(.45 + amount / 60, .45, 1);
      a.animate([{ opacity: peak }, { opacity: peak, offset: .35 }, { opacity: 0 }], { duration: 1400 });
    },

    killfeed({ killer, killerTeam, weapon, victim, victimTeam }) {
      const row = feedRows.pop();
      feedRows.unshift(row);
      row.k.textContent = killer || ''; row.v.textContent = victim || '';
      row.k.dataset.team = killerTeam || ''; row.v.dataset.team = victimTeam || '';
      const def = weapons[weapon] || vWeapons[weapon] || vehicles[weapon];
      const id = weapons[weapon] || vWeapons[weapon] ? weapon : Object.keys(weapons).find((k) => weapons[k].name === weapon) || Object.keys(vWeapons).find((k) => vWeapons[k].name === weapon);
      row.w.innerHTML = def?.kind ? vehicleIcon(def.model, def.kind) : id ? weaponIcon(id, weapons[id]?.type) : skullIcon();
      row.w.title = def?.name ?? weapon ?? '';
      setCls(row.el, 'own', killer === 'Du' || victim === 'Du' || killer === ui.playerName || victim === ui.playerName);
      feed.prepend(row.el);
      setCls(row.el, 'on', true);
      clearTimeout(row.timer);
      row.timer = setTimeout(() => setCls(row.el, 'on', false), 6000);
    },

    toast(text, kind = 'info') {
      const t = toasts.pop();
      toasts.unshift(t);
      t.el.textContent = text;
      t.el.dataset.kind = kind;
      toastBox.prepend(t.el);
      t.anim?.cancel();
      t.anim = t.el.animate([{ opacity: 0, transform: ui.reducedMotion ? 'none' : 'translateY(-8px)' }, { opacity: 1, transform: 'none', offset: .06 }, { opacity: 1, offset: .9 }, { opacity: 0 }], { duration: 3600, fill: 'forwards' });
    },

    score(text, points) {
      const s = scores.pop();
      scores.unshift(s);
      s.pts.textContent = points == null ? '' : `${points >= 0 ? '+' : ''}${points}`;
      s.txt.textContent = text;
      scoreList.prepend(s.el);
      s.anim?.cancel();
      s.anim = s.el.animate([{ opacity: 0, transform: ui.reducedMotion ? 'none' : 'translateY(6px)' }, { opacity: 1, transform: 'none', offset: .07 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: 2800, fill: 'forwards' });
    },

    /** Neuer Einsatz: alte Meldungen entfernen. */
    reset() {
      this.board(false);
      for (const r of feedRows) { clearTimeout(r.timer); setCls(r.el, 'on', false); }
      for (const t of toasts) t.anim?.cancel();
      for (const s of scores) s.anim?.cancel();
    },
  };
}
