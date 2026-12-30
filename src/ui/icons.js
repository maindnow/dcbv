// Eigene Symbole als Inline-SVG. Waffen blicken nach rechts.
const svg = (vb, body, cls = '') => `<svg class="ic ${cls}" viewBox="${vb}" fill="currentColor" aria-hidden="true" focusable="false">${body}</svg>`;

// ---------- Waffen und Gerät (120 x 44) ----------
const W = {
  sperling: '<path d="M36 9h4V6h4v3h36V6h3v3h3v4h3v5h-3v2l-3 3H66c0 8-4 11-14 10l-3 9H35l6-19-6-3v-4h1zM55 23l-2 6c6 1 9-1 9-6zM66 12v5h2v-5zm5 0v5h2v-5z" fill-rule="evenodd"/>',
  basalt: '<path d="M60 12h38v3h2v4h-2v3H60z"/><path d="M42 10h20v17H52l-3 3-5 10-12-3 8-14v-7l-2-3z"/><path d="M50 27c0 6 10 7 12 0h-3c-2 3-5 3-6 0z"/><path d="M36 7l8 3v3l-8-3z"/>',
  falke: '<path d="M4 15l22-1v4h6l2-3h38v-2h24v3h6v2h12v4h-12v2H96v-1H72v3H60l5 16-10 2-6-18h-5l-5 13-8-2 4-12v-2h-9L5 30z"/><path d="M38 9h28v3H38zM93 8h3v7h-3zM48 12h3v3h-3z"/>',
  amboss: '<path d="M3 14l20 2h4v-3h40l3-3h26v3h5v4h13v5H101v3H68v3H64v14H40V25h-9l-5 12-9-1 4-12-4-2-14 6z"/><path d="M52 6h24v3H52zM60 9h3v5h-3z"/><path d="M95 25l-7 17h3l6-15 6 15h3l-7-17z"/>',
  lanze: '<path d="M2 17l18-3h12v3h14v-2h30v3h40v3H76v4H64l-2 8h-7v-8H44l-7 11-8-2 5-10H24L3 32z"/><path d="M38 6h6v2h24V5h8v10h-8v-3H58v4h-6v-4h-8v1h-6z"/><path d="M112 16h6v7h-6zM52 24l8 6-2 2-8-6z"/>',
  brecher: '<path d="M4 16l24-3h46v1h40v5H74v2h38v4H92v4H70v-4H56l-3 2h-7l-5 13-9-2 5-13v-3L5 32z"/><path d="M107 9h3v5h-3z"/>',
  donner: '<path d="M6 12l16 3h68v-2h6v2l10-3 12 7-12 7-10-3v2H78v3h-6l-2 12h-9l2-12H52l-4 9h-8l3-9H22L6 28z"/><path d="M56 6h16v9H56zM59 8v4h10V8z" fill-rule="evenodd"/>',
  splitter: '<path d="M60 12c9 0 15 7 15 15s-6 14-15 14-15-6-15-14 6-15 15-15z"/><path d="M54 6h12v7H54z"/><path d="M64 7l13 4 3 16-4 1-4-13-8-4z"/><path d="M50 3a5 5 0 100 10 5 5 0 000-10zm0 3a2 2 0 110 4 2 2 0 010-4z" fill-rule="evenodd"/>',
  medpack: '<path d="M48 8c0-3 2-5 5-5h14c3 0 5 2 5 5v3h10c3 0 5 2 5 5v21c0 3-2 5-5 5H38c-3 0-5-2-5-5V16c0-3 2-5 5-5h10zm5 0v3h14V8zm2 10v6h-7v9h7v6h10v-6h7v-9h-7v-6z" fill-rule="evenodd"/>',
  brenner: '<path d="M22 27h36v-5h22l10-9 7 7-12 12H58v-1H46l-4 12H30l3-12H22z"/><path d="M99 12c4-7 12-9 18-9-2 5-4 13-12 16z"/><path d="M60 14h5v8h-5z"/>',
};
const BY_TYPE = { pistol: 'sperling', rifle: 'falke', lmg: 'amboss', sniper: 'lanze', shotgun: 'brecher', launcher: 'donner', grenade: 'splitter', gadget: 'medpack' };
// Fahrzeugwaffen für den Killfeed
const HEAVY = {
  mg50: 'amboss', mgTuer: 'amboss', coax: 'amboss',
  kanone75: '<path d="M14 12h10v4h8v-4h44c14 0 26 5 30 10-4 5-16 10-30 10H32v-4h-8v4H14z M70 12v20h4V12z" fill-rule="evenodd"/>',
  raketen: '<path d="M30 17h52l14 5-14 5H30l-8 7h-8l6-12-6-12h8z"/>',
  bugkanone: 'amboss',
};
export function weaponIcon(id, type) {
  let p = W[id] || HEAVY[id] || W[BY_TYPE[type]] || W.falke;
  if (W[p]) p = W[p];
  return svg('0 0 120 44', p, 'ic-weapon');
}

// ---------- Klassen (32 x 32) ----------
const C = {
  sturm: '<path d="M16 2l11 12-4 4-7-8-7 8-4-4zM16 14l11 12-4 4-7-8-7 8-4-4z"/>',
  stuetze: '<path d="M11 3h10v8h8v10h-8v8H11v-8H3V11h8z"/>',
  spaeher: '<path d="M14.5 1h3v5.1a10 10 0 018.4 8.4H31v3h-5.1a10 10 0 01-8.4 8.4V31h-3v-5.100a10 10 0 01-8.4-8.400H1v-3h5.100a10 10 0 018.400-8.400zM16 9a7 7 0 100 14 7 7 0 000-14zm0 4.5a2.5 2.5 0 110 5 2.500 2.500 0 010-5z" fill-rule="evenodd"/>',
  pionier: '<path d="M22 2c-5 0-9 4-9 9 0 1 .2 2 .5 3L3 24.5a3.200 3.200 0 000 4.500 3.200 3.200 0 004.500 0L18 18.500c1 .3 2 .5 3 .5 5 0 9-4 9-9l-.4-2.500L24 13l-4-1-1-4 5.5-5.600z"/>',
};
export const classIcon = (id) => svg('0 0 32 32', C[id] || C.sturm, 'ic-class');

// ---------- Fahrzeuge, Seitenansicht (120 x 56) ----------
const V = {
  skarab: '<path d="M8 38l4-12h16l10-14h30l12 14h26l8 6v8h-9a12 12 0 00-23 0H38a12 12 0 00-23 0H8zM35 26h19V16H42zm23 0h17l-9-10h-8z" fill-rule="evenodd"/><circle cx="26.500" cy="43" r="9"/><circle cx="93.500" cy="43" r="9"/><path d="M46 6h26v3H58v4h-4V9h-8z"/>',
  dogge: '<path d="M38 14h30l8 12H32zM72 17h44v4H74zM14 28h88l10 8H8z"/><path d="M16 38h88a8 8 0 010 16H16a8 8 0 010-16zm2 4a4 4 0 000 8 4 4 0 000-8zm21 0a4 4 0 000 8 4 4 0 000-8zm21 0a4 4 0 000 8 4 4 0 000-8zm21 0a4 4 0 000 8 4 4 0 000-8zm21 0a4 4 0 000 8 4 4 0 000-8z" fill-rule="evenodd"/>',
  reiher: '<path d="M22 7h92v3H71v6h13c12 0 22 8 24 18l-2 7H52L40 30 10 24 6 12h8l8 10 30 -2 6-4h8v-6H22zM68 22v14h14V22zm20 1v11h15c-2-6-7-10-15-11z" fill-rule="evenodd"/><path d="M62 41h3v6h24v-6h3v6h10v3H52v-3h10z"/><circle cx="10" cy="17" r="8" fill="none" stroke="currentColor" stroke-width="2"/>',
  hornisse: '<path d="M14 9h100v3H74v6h4l10 6h12c8 3 13 7 15 11l-9 5H60L46 31 12 27 4 12h7l9 12 38-1 8-5h4v-6H14zM80 26l6 6h13l-6-6z" fill-rule="evenodd"/><path d="M62 41h18v5H62zM82 40h3v7h14v-3h3v6H74v-3h8z"/><circle cx="9" cy="19" r="7" fill="none" stroke="currentColor" stroke-width="2"/>',
};
export const vehicleIcon = (id, kind) => svg('0 0 120 56', V[id] || V[{ car: 'skarab', tank: 'dogge', heli: 'reiher' }[kind]] || V.skarab, 'ic-vehicle');

// ---------- Diverses ----------
export const flagIcon = () => svg('0 0 24 24', '<path d="M4 2h2.500v20H4zM8 3h13l-3.500 5.5L21 14H8z"/>', 'ic-flag');
export const arrowIcon = () => svg('0 0 24 24', '<path d="M4 10.500h12L11 5.5 13 3.500 21.500 12 13 20.500 11 18.500l5-5H4z"/>', 'ic-arrow');
export const closeIcon = () => svg('0 0 24 24', '<path d="M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z"/>', 'ic-close');
export const skullIcon = () => svg('0 0 24 24', '<path d="M12 2c-5.5 0-9 3.600-9 8.500 0 3 1.400 5 3.500 6.300V21h3v-2.500h1.500V21h2v-2.500h1.500V21h3v-4.200c2.100-1.300 3.500-3.300 3.500-6.300C21 5.600 17.500 2 12 2zM8.500 9a2.300 2.300 0 110 4.600 2.300 2.300 0 010-4.600zm7 0a2.300 2.300 0 110 4.600 2.300 2.300 0 010-4.600z" fill-rule="evenodd"/>', 'ic-skull');

// ---------- Touch-Knöpfe (32 x 32) ----------
const T = {
  fire: '<path d="M11 29V13c0-5 2-8 5-11 3 3 5 6 5 11v16zm0-11h10v2H11z" fill-rule="evenodd"/>',
  aim: C.spaeher,
  jump: '<path d="M16 3l10 11h-6v9h-8v-9H6zM7 26h18v3H7z"/>',
  crouch: '<path d="M16 25L6 14h6V5h8v9h6zM7 27h18v3H7z"/>',
  reload: '<path d="M16 4a12 12 0 1011.500 15.5h-4.200A8 8 0 1116 8c2.200 0 4.200.9 5.600 2.400L17 15h12V3l-4.500 4.500A12 12 0 0016 4z"/>',
  use: '<path d="M4 4h16v6h-4V8H8v16h8v-2h4v6H4zm17 6l7 6-7 6v-4h-9v-4h9z"/>',
  hook: '<path d="M14 3h4v9.2a7 7 0 1 1-9 6.8h4a3 3 0 1 0 3-3h-2z"/>',
  view: '<path d="M16 7C9 7 4.4 12 2.5 16 4.4 20 9 25 16 25s11.6-5 13.5-9C27.6 12 23 7 16 7zm0 14.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11z"/>',
  swap: '<path d="M9 4l7 7h-4v5H6v-5H2zM23 28l-7-7h4v-5h6v5h4z"/>',
  grenade: '<path d="M16 9a9.500 10 0 110 20 9.500 10 0 010-20zM12 3h8v5h-8zm10 1l5 2 1 9-3 .500-1.500-7L21 6z"/>',
  up: '<path d="M16 4l11 12-3.500 3L16 11l-7.500 8L5 16zM16 15l11 12-3.500 3L16 22l-7.500 8L5 27z"/>',
  down: '<path d="M16 28L5 16l3.500-3 7.500 8 7.500-8 3.500 3zM16 17L5 5l3.500-3 7.500 8 7.500-8L27 5z"/>',
  pause: '<path d="M8 6h6v20H8zm10 0h6v20h-6z"/>',
  board: '<path d="M4 6h4v4H4zm7 0h17v4H11zM4 14h4v4H4zm7 0h17v4H11zM4 22h4v4H4zm7 0h17v4H11z"/>',
};
export const touchIcon = (id) => svg('0 0 32 32', T[id], 'ic-touch');
