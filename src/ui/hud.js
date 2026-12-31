// HUD und Menüs. Vertrag: docs/ARCHITEKTUR.md, Abschnitt "HUD und Menüs".
//
// Winkel: state.heading, units[].heading und damageFrom() in Radiant, im Uhrzeigersinn.
// heading 0 = Norden (-Z), PI/2 = Osten (+X). Bei three.js-Kameragierwinkel: heading = -yaw.
// damageFrom(0) = von vorne, PI/2 = von rechts.
import './hud.css';
import { h, setCls, setVar } from './dom.js';
import { drawFieldMap } from './map.js';
import { Touch } from './touch.js';
import { createLoading, createMenu, createSheet, createPause, createEnd } from './menu.js';
import { createDeploy } from './deploy.js';
import { createGame } from './game.js';

export class UI {
  constructor(root, data, hooks = {}) {
    this.data = data;
    this.hooks = hooks;
    this.state = null;
    this.screen = null;
    this.playerName = 'Du';
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tally = { k: 0, d: 0, head: 0, vehicles: 0, score: 0 };
    this.result = null;
    this.el = h('div', { class: 'dcbv-ui', lang: 'de-CH' });
    for (const [id, t] of Object.entries(data.map.teams)) setVar(this.el, `--${id}`, t.color);
    root.append(this.el);

    this.sheet = createSheet(this);
    this.screens = {
      loading: createLoading(this),
      menu: createMenu(this),
      deploy: createDeploy(this),
      game: createGame(this),
      pause: createPause(this),
      end: createEnd(this),
    };
    for (const s of Object.values(this.screens)) { s.el.hidden = true; this.el.append(s.el); }
    this.el.append(this.sheet.el);

    this.touchControls = new Touch(this.screens.game.touchLayer, {
      onEnable: () => setCls(this.el, 'is-touch', true), onDisable: () => setCls(this.el, 'is-touch', false),
      onPress: (id) => { if (id === 'board') this.screens.game.board(true); },
      onRelease: (id) => { if (id === 'board') this.screens.game.board(false); },
    });
    this.touch = this.touchControls.state;
    setCls(this.el, 'is-touch', this.touch.enabled); setCls(this.el, 'ruhig', this.settings.ruhig);

    this.#keys();
    this.el.addEventListener('pointerover', (e) => {
      const b = e.target.closest?.('button, .choice-item');
      if (b && e.pointerType === 'mouse' && b !== this._hover && !b.closest('.tc')) { this._hover = b; this.sound('hover'); }
    });
    // Schrift früh laden, damit auch die Canvas-Karten sie nutzen
    document.fonts?.load('800 16px "DCBV Archivo"').then(() => { this._map = this._customMap || null; this.screens.deploy.drawMap(); if (this.screen === 'deploy') this.screens.deploy.redraw(); });
  }

  /** Aktuelle Einstellungen (beim Start einmal ins Spiel übernehmen). */
  get settings() { return this.sheet.settings; }

  newRound() { this.tally = { k: 0, d: 0, head: 0, vehicles: 0, score: 0 }; this.result = null; }
  startOptions() { return { ...this.screens.menu.opts, settings: { ...this.settings } }; }

  setScreen(name) {
    const prev = this.screen;
    if (!this.screens[name] || prev === name) return;
    this.screen = name;
    this.sheet.el.hidden = true;
    const game = this.screens.game;
    for (const [id, s] of Object.entries(this.screens)) s.el.hidden = !(id === name || (id === 'game' && name === 'pause'));
    setCls(game.el, 'paused', name === 'pause');
    this.el.dataset.screen = name;
    this.touchControls.reset();
    game.board(false);
    if (name === 'loading') this.screens.loading.show();
    if (name === 'deploy') this.screens.deploy.show(this.state);
    if (name === 'game' && prev !== 'pause') game.reset();
    if (name === 'menu' || name === 'loading') { this.state = null; this.tally = { k: 0, d: 0, head: 0, vehicles: 0, score: 0 }; this.result = null; }
    if (name === 'end') this.screens.end.render(this.#result());
    if (name === 'game') document.activeElement?.blur?.();
    else if (this._keyboard) this.screens[name].focus?.();
  }

  setLoading(v, text) { this.screens.loading.set(v, text); }

  /** Reliefbild der Karte (deckt map.size x map.size ab, Norden oben). */
  setMapImage(canvas) {
    this._customMap = this._map = canvas;
    if (this.screen === 'deploy') this.screens.deploy.redraw(); else this.screens.deploy.drawMap();
  }

  mapBase() { return this._map || (this._map = drawFieldMap(this.data.map)); }

  update(state) {
    const prev = this.state;
    if (prev && this.screen === 'game' && state.hp <= 0 && this._hp > 0) this.tally.d++;
    this._hp = state.hp; setCls(this.el, 'heil', state.hp >= 100);
    this.state = state;
    if (this.screen === 'game' || this.screen === 'pause') this.screens.game.update(state, performance.now());
    else if (this.screen === 'deploy') this.screens.deploy.update(state);
  }

  hitmarker(kind) {
    if (kind === 'kill') this.tally.k++;
    else if (kind === 'head') this.tally.head++;
    else if (kind === 'vehicle') this.tally.vehicles++;
    this.screens.game.hitmarker(kind);
  }

  damageFrom(angleRad, amount) { this.screens.game.damageFrom(angleRad, amount); }
  killfeed(entry) { this.screens.game.killfeed(entry); }
  toast(text, kind) { this.screens.game.toast(text, kind); }
  score(text, points) { this.tally.score += points || 0; this.screens.game.score(text, points); }

  /** Optional: Ergebnis vorgeben, sonst leitet der Endbildschirm es aus dem letzten state ab. */
  setResult(result) {
    this.result = result;
    if (this.screen === 'end') this.screens.end.render(this.#result());
  }

  #result() {
    const s = this.state || {}, t = s.tickets || {}, ids = Object.keys(this.data.map.teams);
    const winner = this.result?.winner ?? (t[ids[0]] === t[ids[1]] ? null : (t[ids[0]] ?? 0) > (t[ids[1]] ?? 0) ? ids[0] : ids[1]);
    const team = s.team || this.screens.deploy.sel.team;
    const players = s.players || [];
    const me = players.find((p) => p.me) || players.find((p) => p.name === this.playerName);
    const rank = me ? [...players].sort((a, b) => b.score - a.score).indexOf(me) + 1 : null;
    const stats = { ...this.tally, ...(me && { k: me.k, d: me.d, score: me.score }), rank: rank ? `${rank} von ${players.length}` : '–', ...this.result?.stats };
    return { winner, outcome: !winner ? 'draw' : winner === team ? 'won' : 'lost', tickets: t, stats };
  }

  // Herausforderung: Link nur dort, wo andere die Adresse auch öffnen können
  teilLink(p) { const a = this.data.absender?.adresse, o = this.net?.lage?.().adressen?.[0], eigen = window.top === window && /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : null, b = a || eigen || o; if (!b) return ''; const m = this.screens.menu.opts; return `${b}?${new URLSearchParams({ duell: p, look: m.look, bots: m.bots, stufe: m.difficulty })}`; }
  teilText(p) { const l = this.teilLink(p); return `Ich habe in Desert Convoy ${p} Punkte geholt. Schlägst du das?${l ? ' ' + l : ''}`; }
  async teilen(p) { const t = this.teilText(p); try { if (this.touch.enabled && navigator.share) { await navigator.share({ text: t }); return true; } await navigator.clipboard.writeText(t); return true; } catch { return false; } }
  sound(name) { try { this.hooks.onUiSound?.(name); } catch (e) { console.warn('Ton:', e.message); } } // Ton darf nie einen Knopf blockieren
  openSheet(which) { this.sheet.open(which); }

  #keys() {
    addEventListener('keydown', (e) => {
      this._keyboard = true;
      if (e.key === 'Tab' && this.screen === 'game') { e.preventDefault(); this.screens.game.board(true); }
      else if (e.key === 'Escape' && !this.sheet.el.hidden) { e.preventDefault(); e.stopImmediatePropagation(); this.sheet.close(); }
    }, true);
    addEventListener('keyup', (e) => { if (e.key === 'Tab') this.screens.game.board(false); }, true);
    addEventListener('pointerdown', () => { this._keyboard = false; }, true);
    addEventListener('blur', () => { this.screens.game.board(false); this.touchControls?.reset(); });
  }
}
