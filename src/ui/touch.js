// Touch-Steuerung. Das Spiel liest ui.touch und setzt look.dx/dy nach dem Lesen auf 0.
import { h, setCls } from './dom.js';
import { touchIcon } from './icons.js';

const BUTTONS = [
  // id, Beschriftung, Art: hold = gehalten, toggle = umschalten
  ['fire', 'Feuern', 'hold'], ['aim', 'Zielen', 'toggle'], ['jump', 'Springen', 'hold'], ['crouch', 'Ducken', 'toggle'],
  ['reload', 'Nachladen', 'hold'], ['use', 'Einsteigen', 'hold'], ['swap', 'Wechseln', 'hold'], ['grenade', 'Granate', 'hold'],
  ['hook', 'Lasthaken', 'hold'], ['view', 'Ansicht wechseln', 'hold'], ['up', 'Schub hoch', 'hold'], ['down', 'Schub runter', 'hold'], ['board', 'Rangliste', 'hold'], ['pause', 'Pause', 'hold'],
];
const RADIUS = 52, MIN_HOLD = 100; // ms: kurze Tipper bleiben mindestens so lange sichtbar

export class Touch {
  constructor(layer, hooks = {}) {
    this.state = {
      enabled: matchMedia('(pointer: coarse)').matches,
      move: { x: 0, y: 0 }, // x rechts +, y vorwärts +
      look: { dx: 0, dy: 0 }, // Pixel seit dem letzten Lesen
      buttons: Object.fromEntries(BUTTONS.map(([id]) => [id, false])),
    };
    this.hooks = hooks;
    this.el = {};
    this.stickBase = h('div', { class: 'tc-stick' }, this.knob = h('div', { class: 'tc-knob' }));
    this.stickZone = h('div', { class: 'tc-zone-move' });
    this.lookZone = h('div', { class: 'tc-zone-look' });
    this.root = h('div', { class: 'tc' }, this.stickZone, this.lookZone, this.stickBase);
    for (const [id, label, kind] of BUTTONS) {
      const b = h('button', { type: 'button', class: `tc-btn tc-${id}`, 'aria-label': label, tabindex: '-1', html: touchIcon(id) });
      this.el[id] = b;
      this.root.append(b);
      this.#button(b, id, kind);
    }
    layer.append(this.root);
    this.#stick();
    this.#look(this.lookZone);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('touchstart', () => { if (!this.state.enabled) { this.state.enabled = true; this.hooks.onEnable?.(); } }, { passive: true });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && this.state.enabled && !matchMedia('(pointer: coarse)').matches) { this.state.enabled = false; this.hooks.onDisable?.(); } }, true);
  }

  #set(id, v) { this.state.buttons[id] = v; setCls(this.el[id], 'on', v); }

  #button(el, id, kind) {
    let pid = null, downAt = 0, timer = 0, lx = 0, ly = 0;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pid !== null) return;
      pid = e.pointerId; el.setPointerCapture(pid); clearTimeout(timer);
      downAt = performance.now(); lx = e.clientX; ly = e.clientY;
      this.#set(id, kind === 'toggle' ? !this.state.buttons[id] : true);
      this.hooks.onPress?.(id, this.state.buttons[id]);
    });
    el.addEventListener('pointermove', (e) => { // Ziehen auf dem Feuerknopf sieht mit um
      if (e.pointerId !== pid || id !== 'fire') return;
      this.state.look.dx += e.clientX - lx; this.state.look.dy += e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
    });
    const up = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (kind !== 'hold') return;
      const rest = MIN_HOLD - (performance.now() - downAt);
      if (rest > 0) timer = setTimeout(() => { this.#set(id, false); this.hooks.onRelease?.(id); }, rest);
      else { this.#set(id, false); this.hooks.onRelease?.(id); }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  #stick() {
    const zone = this.stickZone;
    let pid = null, cx = 0, cy = 0;
    const move = (e) => {
      if (e.pointerId !== pid) return;
      let x = e.clientX - cx, y = e.clientY - cy;
      const len = Math.hypot(x, y);
      if (len > RADIUS) { x *= RADIUS / len; y *= RADIUS / len; }
      this.knob.style.transform = `translate3d(${x}px,${y}px,0)`;
      this.state.move.x = x / RADIUS; this.state.move.y = -y / RADIUS;
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pid !== null) return;
      pid = e.pointerId; zone.setPointerCapture(pid);
      cx = e.clientX; cy = e.clientY;
      const r = this.root.getBoundingClientRect();
      this.stickBase.style.left = `${cx - r.left}px`;
      this.stickBase.style.top = `${cy - r.top}px`;
      setCls(this.stickBase, 'live', true);
      move(e);
    });
    zone.addEventListener('pointermove', move);
    const up = (e) => { if (e.pointerId !== pid) return; pid = null; this.#centerStick(); };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    this.#releaseStick = () => { pid = null; this.#centerStick(); };
  }

  #releaseStick = () => {};
  #centerStick() {
    this.state.move.x = this.state.move.y = 0;
    this.knob.style.transform = '';
    this.stickBase.style.left = this.stickBase.style.top = '';
    setCls(this.stickBase, 'live', false);
  }

  #look(zone) {
    let pid = null, lx = 0, ly = 0;
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pid !== null) return;
      pid = e.pointerId; zone.setPointerCapture(pid); lx = e.clientX; ly = e.clientY;
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      this.state.look.dx += e.clientX - lx; this.state.look.dy += e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
    });
    const up = (e) => { if (e.pointerId === pid) pid = null; };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
  }

  /** Alles loslassen (Bildschirmwechsel, Pause). */
  reset() {
    this.#releaseStick();
    this.state.look.dx = this.state.look.dy = 0;
    for (const [id] of BUTTONS) this.#set(id, false);
  }

  /** Knöpfe an die Lage anpassen: zu Fuss, Fahrzeug, Heli. */
  setContext(mode, canUse) {
    if (this.mode !== mode) { this.mode = mode; this.root.dataset.mode = mode; }
    setCls(this.el.use, 'gone', !canUse && mode === 'foot');
  }
}
