// Tastatur, Maus (Pointer Lock) und Touch zu einem Befehlssatz zusammengefasst.
export class Input {
  constructor(canvas, touch) {
    this.cv = canvas; this.touch = touch; this.down = new Set(); this.hit = new Set(); this.dx = this.dy = 0; this.b = [false, false, false]; this.wheel = 0; this.locked = this.ever = this.frei = false; this.mx = this.my = null; this.on = false; this.tp = {}; this.tl = {};
    const game = e => this.on && !(e.target instanceof HTMLInputElement);
    addEventListener('keydown', e => { if (!game(e)) return; if (e.code !== 'Escape' && !e.metaKey) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); } });
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => this.clear());
    addEventListener('mousemove', e => { if (!this.on) return; if (!this.locked) { this.mx = e.clientX / innerWidth * 2 - 1; this.my = e.clientY / innerHeight * 2 - 1; if (!this.frei) return; } this.dx += Math.max(-250, Math.min(250, e.movementX)); this.dy += Math.max(-250, Math.min(250, e.movementY)); });
    addEventListener('mousedown', e => { if (!this.on || this.touch?.enabled) return; if (!this.locked) { this.lock(); if (!this.frei) return; } this.b[e.button] = true; this.hit.add('Mouse' + e.button); });
    addEventListener('mouseup', e => { this.b[e.button] = false; }); addEventListener('contextmenu', e => { if (this.on) e.preventDefault(); });
    addEventListener('wheel', e => { if (this.on) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === canvas; if (this.locked && !l) { this.clear(); if (this.on) this.onUnlock?.(); } this.locked = l; if (l) { this.ever = true; this.frei = false; } });
    document.addEventListener('mouseleave', () => { this.mx = this.my = null; });
  }
  async lock() { if (this.touch?.enabled || !this.cv.requestPointerLock) return; try { await this.cv.requestPointerLock({ unadjustedMovement: true }); } catch { try { await this.cv.requestPointerLock(); } catch { this.ohneFang(); } } if (!this.locked) setTimeout(() => { if (this.on && !this.locked) this.ohneFang(); }, 600); }
  // Eingebettete Seiten sperren den Mausfang manchmal ganz: dann zielt der Zeiger direkt, am Bildrand dreht die Sicht weiter
  ohneFang() { if (this.ever || this.frei || !this.on || this.touch?.enabled) return; this.frei = true; this.onFrei?.(); }
  rand(dt) { if (!this.frei || this.locked || this.mx === null) return; const f = v => { const a = Math.abs(v); return a < .62 ? 0 : Math.sign(v) * ((a - .62) / .38) ** 1.5; }; this.dx += f(this.mx) * 1150 * dt; this.dy += f(this.my) * 620 * dt; }
  release() { this.on = false; this.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.down.clear(); this.hit.clear(); this.b.fill(false); this.dx = this.dy = 0; }
  is(...c) { return c.some(k => this.down.has(k)); }
  was(k) { return this.hit.has(k); }
  // Flanke eines Touch-Knopfs
  tap(id) { const b = this.touch?.buttons, v = !!b?.[id], r = v && !this.tp[id]; return r; }
  read(sens = 1, invert = false) {
    const t = this.touch?.enabled ? this.touch : null, k = .0021 * sens, c = this.c || (this.c = {}); c.x = (this.is('KeyD') ? 1 : 0) - (this.is('KeyA') ? 1 : 0); c.y = (this.is('KeyW') ? 1 : 0) - (this.is('KeyS') ? 1 : 0); c.lx = this.dx * k; c.ly = this.dy * k * (invert ? -1 : 1); c.touch = !!t;
    c.sprint = this.is('ShiftLeft', 'ShiftRight'); c.jump = this.is('Space'); c.crouch = this.is('KeyC'); c.fire = this.b[0] || this.is('KeyF'); c.aim = this.b[2] || this.is('KeyX'); c.reload = this.was('KeyR'); c.use = this.was('KeyE'); c.grenade = this.was('KeyG'); c.ax = (this.is('ArrowRight') ? 1 : 0) - (this.is('ArrowLeft') ? 1 : 0); c.ay = (this.is('ArrowUp') ? 1 : 0) - (this.is('ArrowDown') ? 1 : 0); c.swap = Math.sign(this.wheel); c.slot = 0; for (let i = 1; i <= 5; i++) if (this.was('Digit' + i)) c.slot = i; c.hook = this.was('KeyH'); c.next = this.was('KeyM'); c.mute = this.was('KeyN'); c.view = this.was('KeyV'); c.spot = this.was('KeyQ'); c.pause = false; c.up = c.y;
    if (t) { const b = t.buttons; c.x += t.move.x; c.y += t.move.y; c.lx += t.look.dx * .0052 * sens; c.ly += t.look.dy * .0052 * sens * (invert ? -1 : 1); t.look.dx = t.look.dy = 0; c.fire ||= b.fire; c.aim ||= b.aim; c.jump ||= b.jump; c.crouch ||= b.crouch; c.reload ||= this.tap('reload'); c.use ||= this.tap('use'); c.grenade ||= this.tap('grenade'); if (this.tap('swap')) c.swap = 1; c.hook ||= this.tap('hook'); c.view ||= this.tap('view'); c.pause = this.tap('pause'); c.up = (b.up ? 1 : 0) - (b.down ? 1 : 0); c.sprint ||= t.move.y > .93; for (const id in b) this.tp[id] = b[id]; }
    c.x = Math.max(-1, Math.min(1, c.x)); c.y = Math.max(-1, Math.min(1, c.y)); this.dx = this.dy = 0; this.wheel = 0; this.hit.clear(); return c;
  }
}
