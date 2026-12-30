// Ton und Musik (Web Audio, ohne Bibliothek). API: siehe docs/ARCHITEKTUR.md.
// Fehlende Dateien oder fehlendes Web Audio: es bleibt still, nichts wirft.

const SPEED_OF_SOUND = 343;
const MAX_VOICES = 40;
const MAX_SAME = 6; // gleiche Einmal-Sounds gleichzeitig
const MAX_HRTF = 10;
const HRTF_DIST = 25;
const OPEN_HZ = 20000;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const attenuation = (d, ref, max) =>
  (d <= ref ? 1 : ref / d) * (1 - smooth((d - max * 0.7) / (max * 0.3)));
const airCutoff = (d, ref) => (d <= ref ? OPEN_HZ : clamp(OPEN_HZ * Math.exp(-(d - ref) / 220), 600, OPEN_HZ));
const copy = (to, from) => { if (from) { to.x = from.x; to.y = from.y; to.z = from.z; } return to; };
const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });

function setPosition(node, p) {
  if (node.positionX) {
    node.positionX.value = p.x; node.positionY.value = p.y; node.positionZ.value = p.z;
  } else node.setPosition(p.x, p.y, p.z);
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.manifest = {};
    this.track = null; // {id, title, artist} des laufenden Titels
    this._base = '';
    this._ready = null;
    this._buffers = new Map(); // Datei -> AudioBuffer | null
    this._loading = new Map(); // Datei -> Promise
    this._voices = new Set();
    this._loops = new Set();
    this._lastVariant = new Map();
    this._volumes = { master: 1, sfx: 1, music: 0.7, ui: 0.8, voice: 0.9 };
    this._pos = vec(); this._fwd = vec(0, 0, -1); this._up = vec(0, 1, 0); this._vel = vec();
    this._hrtf = 0;
    this._music = null;
    this._musicSeq = 0;
    this._lastRadio = undefined;
    this._pendingRadio = undefined;
    this._radioOn = false;
    this._radioPos = vec();
    this._tinnitus = null;
  }

  /** Nach einer Nutzeraktion aufrufen. Laedt manifest.json, Effekte folgen im Hintergrund. */
  init(baseUrl = './') {
    if (this._ready) { this.ctx?.resume?.().catch(() => {}); return this._ready; }
    this._ready = this._init(baseUrl).catch((err) => { console.warn('Audio aus:', err); });
    return this._ready;
  }

  async _init(baseUrl) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    let base = String(baseUrl ?? '');
    if (base && !base.endsWith('/')) base += '/';
    if (!base.endsWith('assets/audio/')) base += 'assets/audio/';
    this._base = base;
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.ctx.resume().catch(() => {});
    this._buildGraph();
    try {
      const res = await fetch(base + 'manifest.json');
      if (res.ok) this.manifest = await res.json();
    } catch { /* ohne Manifest bleibt es still */ }
    this._preload();
  }

  _gain(value, to) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    if (to) g.connect(to);
    return g;
  }

  _filter(type, freq, q = 0.7, gain = 0) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = gain;
    return f;
  }

  _buildGraph() {
    const ctx = this.ctx;
    const v = this._volumes;
    this._master = this._gain(v.master, ctx.destination);
    const trim = this._gain(0.8, this._master); // gleicht den Aufholgewinn des Kompressors aus
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4; limiter.knee.value = 3; limiter.ratio.value = 18;
    limiter.attack.value = 0.002; limiter.release.value = 0.2;
    limiter.connect(trim);
    this._limiter = limiter;
    // Welt (sfx, music, voice) laeuft durch den Ducking-Filter, UI direkt.
    this._duckFilter = this._filter('lowpass', OPEN_HZ, 0.5);
    this._duckGain = this._gain(1, limiter);
    this._duckFilter.connect(this._duckGain);
    this._bus = {
      sfx: this._gain(v.sfx, this._duckFilter),
      music: this._gain(v.music, this._duckFilter),
      voice: this._gain(v.voice, this._duckFilter),
      ui: this._gain(v.ui, limiter),
    };
    this._buildRadio();
  }

  _buildRadio() {
    const ctx = this.ctx;
    this._musicIn = this._gain(1);
    this._dry = this._gain(1, this._bus.music);
    this._musicIn.connect(this._dry);
    const mono = this._gain(1);
    mono.channelCount = 1; mono.channelCountMode = 'explicit';
    const hp = this._filter('highpass', 380);
    const mid = this._filter('peaking', 1500, 1.1, 7);
    const lp = this._filter('lowpass', 3600);
    const drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(2.2 * x) / 2.2;
    }
    drive.curve = curve;
    this._radioAir = this._filter('lowpass', OPEN_HZ, 0.5);
    this._radioGain = this._gain(0);
    this._radioPanner = this._panner(false);
    this._musicIn.connect(mono);
    mono.connect(hp); hp.connect(mid); mid.connect(drive); drive.connect(lp);
    lp.connect(this._radioAir); this._radioAir.connect(this._radioGain);
    this._radioGain.connect(this._radioPanner); this._radioPanner.connect(this._bus.music);
  }

  // ---------- Laden ----------
  _load(file) {
    let p = this._loading.get(file);
    if (p) return p;
    p = fetch(this._base + file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((data) => new Promise((ok, fail) => this.ctx.decodeAudioData(data, ok, fail)))
      .catch(() => null)
      .then((buf) => { this._buffers.set(file, buf); return buf; });
    this._loading.set(file, p);
    return p;
  }

  async _preload() {
    const files = Object.values(this.manifest)
      .filter((e) => e.bus !== 'music')
      .flatMap((e) => e.files || []);
    let i = 0;
    const worker = async () => { while (i < files.length) await this._load(files[i++]); };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  _variant(name, entry) {
    const n = entry.files.length;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === this._lastVariant.get(name)) i = (i + 1) % n;
    this._lastVariant.set(name, i);
    return entry.files[i];
  }

  // ---------- Listener ----------
  setListener(pos, fwd, up, vel) {
    copy(this._pos, pos); copy(this._fwd, fwd); copy(this._up, up);
    if (vel) copy(this._vel, vel); else this._vel.x = this._vel.y = this._vel.z = 0;
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const p = this._pos, f = this._fwd, u = this._up;
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
      l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = u.z;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
    for (const h of this._loops) if (h.pos) this._updateLoop(h);
    if (this._radioOn) this._updateRadio();
  }

  _distance(p) {
    return Math.hypot(p.x - this._pos.x, p.y - this._pos.y, p.z - this._pos.z);
  }

  _panner(hrtf) {
    const p = this.ctx.createPanner();
    p.panningModel = hrtf ? 'HRTF' : 'equalpower';
    p.distanceModel = 'linear';
    p.rolloffFactor = 0; // Abstand rechnet die Engine selbst
    return p;
  }

  // ---------- Stimmen ----------
  _reserve(name, score, loop) {
    let same = 0, oldest = null, weakest = null;
    for (const v of this._voices) {
      if (v.loop) continue;
      if (v.name === name) { same++; if (!oldest) oldest = v; }
      if (!weakest || v.score < weakest.score) weakest = v;
    }
    if (!loop && same >= MAX_SAME) this._kill(oldest, 0.03);
    else if (this._voices.size >= MAX_VOICES) {
      if (!weakest || weakest.score >= score) return false;
      this._kill(weakest, 0.02);
    }
    return true;
  }

  /** Quelle -> [Luftfilter] -> Pegel -> [Panner] -> Bus */
  _voice(name, buffer, { gain, rate, pos, dist, ref, bus, score, loop, entry, when }) {
    if (!this._reserve(name, score, loop)) return null;
    const ctx = this.ctx;
    const v = { name, score, loop: !!loop, nodes: [], hrtf: false, src: ctx.createBufferSource() };
    v.src.buffer = buffer;
    v.src.playbackRate.value = rate;
    let head = v.src;
    const chain = (node) => { head.connect(node); head = node; v.nodes.push(node); return node; };
    if (pos && (loop || dist > ref)) v.filter = chain(this._filter('lowpass', airCutoff(dist, ref), 0.5));
    v.gain = chain(this._gain(gain));
    if (pos) {
      v.hrtf = dist < HRTF_DIST && this._hrtf < MAX_HRTF;
      if (v.hrtf) this._hrtf++;
      v.panner = chain(this._panner(v.hrtf));
      setPosition(v.panner, pos);
    }
    head.connect(this._bus[bus] || this._bus.sfx);
    v.src.onended = () => this._release(v);
    this._voices.add(v);
    if (loop) {
      v.src.loop = true;
      const start = entry.loopStart ?? 0;
      v.src.loopStart = start;
      v.src.loopEnd = entry.loopEnd ?? buffer.duration;
      // Zufaelliger Einstieg, damit gleiche Motoren nicht phasengleich laufen
      v.src.start(when, start + Math.random() * (v.src.loopEnd - start));
    } else v.src.start(when);
    return v;
  }

  _release(v) {
    if (!this._voices.delete(v)) return;
    if (v.hrtf) this._hrtf--;
    v.src.disconnect();
    for (const n of v.nodes) n.disconnect();
  }

  _kill(v, fade = 0.03) {
    if (!v) return;
    const t = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + fade);
    try { v.src.stop(t + fade + 0.005); } catch { /* schon gestoppt */ }
    this._voices.delete(v); // Platz sofort frei
    if (v.hrtf) this._hrtf--;
    v.src.onended = () => { v.src.disconnect(); for (const n of v.nodes) n.disconnect(); };
  }

  // ---------- Einmal-Sounds ----------
  play(name, opts = {}) {
    const entry = this.manifest[name];
    if (!this.ctx || !entry?.files?.length) return;
    const { pos, vol = 1 } = opts;
    const dist = pos ? this._distance(pos) : 0;
    const far = pos && entry.far ? this.manifest[entry.far] : null;
    const t = far ? smooth((dist - 40) / 180) : 0; // 40 m nah, ab 220 m nur fern
    if (t < 0.999) this._shoot(name, entry, opts, dist, vol * Math.cos(t * Math.PI / 2));
    if (t > 0.001) this._shoot(entry.far, far, { ...opts, ref: far.ref, max: Math.max(opts.max ?? 0, far.max ?? 900) }, dist, vol * Math.sin(t * Math.PI / 2));
  }

  _shoot(name, entry, { pos, rate = 1, bus, ref, max }, dist, vol) {
    ref = ref ?? entry.ref ?? 8;
    max = max ?? entry.max ?? 900;
    if (dist > max) return;
    const gain = vol * (entry.vol ?? 1) * (pos ? attenuation(dist, ref, max) : 1);
    if (gain < 0.003) return;
    const file = this._variant(name, entry);
    const at = pos ? vec(pos.x, pos.y, pos.z) : null;
    const asked = this.ctx.currentTime;
    const delay = Math.min(dist / SPEED_OF_SOUND, 4);
    const jitter = /^(shot|step|impact|explosion)/.test(name) ? 1 + (Math.random() - 0.5) * 0.05 : 1;
    const start = (buffer) => {
      const now = this.ctx.currentTime;
      if (!buffer || now - asked > delay + 0.3) return; // zu spaet geladen: weglassen
      this._voice(name, buffer, {
        gain, rate: rate * jitter, pos: at, dist, ref, bus: bus ?? entry.bus ?? 'sfx',
        score: (entry.prio ?? 4) / 10 + gain, when: Math.max(now, asked + delay),
      });
    };
    const buffer = this._buffers.get(file);
    if (buffer !== undefined) start(buffer);
    else this._load(file).then(start);
  }

  // ---------- Schleifen ----------
  loop(name, opts = {}) {
    const h = {
      name, pos: opts.pos ? copy(vec(), opts.pos) : null, vel: opts.vel ? copy(vec(), opts.vel) : null,
      vol: opts.vol ?? 1, rate: opts.rate ?? 1, bus: opts.bus, ref: opts.ref, max: opts.max,
      entry: null, buffer: null, voice: null, stopped: false, lastGain: -1, lastRate: -1, lastCut: -1,
    };
    const handle = {
      set: ({ pos, vol, rate, vel } = {}) => {
        if (h.stopped) return;
        if (pos) h.pos = copy(h.pos || vec(), pos);
        if (vel) h.vel = copy(h.vel || vec(), vel);
        if (vol !== undefined) h.vol = vol;
        if (rate !== undefined) h.rate = rate;
        this._updateLoop(h);
      },
      stop: (fade = 0.15) => {
        h.stopped = true;
        this._loops.delete(h);
        if (h.voice) this._kill(h.voice, Math.max(0.01, fade));
        h.voice = null;
      },
    };
    if (!this._ready) return handle;
    this._loops.add(h);
    this._ready.then(async () => {
      const entry = this.manifest[name];
      if (h.stopped || !this.ctx || !entry?.files?.length) { this._loops.delete(h); return; }
      const buffer = await this._load(entry.files[0]);
      if (h.stopped || !buffer) return;
      h.entry = entry;
      h.buffer = buffer;
      this._updateLoop(h);
    });
    return handle;
  }

  _doppler(h, dist) {
    if (!h.pos || !h.vel || dist < 3) return 1;
    const nx = (h.pos.x - this._pos.x) / dist, ny = (h.pos.y - this._pos.y) / dist, nz = (h.pos.z - this._pos.z) / dist;
    const listener = this._vel.x * nx + this._vel.y * ny + this._vel.z * nz; // + = auf die Quelle zu
    const source = h.vel.x * nx + h.vel.y * ny + h.vel.z * nz; // + = von uns weg
    return clamp((SPEED_OF_SOUND + listener) / (SPEED_OF_SOUND + clamp(source, -150, 150)), 0.7, 1.4);
  }

  _updateLoop(h) {
    const e = h.entry;
    if (!e || h.stopped) return;
    const ref = h.ref ?? e.ref ?? 8;
    const max = h.max ?? e.max ?? 900;
    const dist = h.pos ? this._distance(h.pos) : 0;
    const gain = h.vol * (e.vol ?? 1) * (h.pos ? attenuation(dist, ref, max) : 1);
    const rate = clamp(h.rate * this._doppler(h, dist), 0.05, 4);
    const cut = airCutoff(dist, ref);
    if (h.voice && !this._voices.has(h.voice)) h.voice = null;
    if (gain < 0.002) { // unhoerbar: Stimme freigeben
      if (h.voice) { this._kill(h.voice, 0.1); h.voice = null; }
      return;
    }
    // Neue Stimme, wenn erstmals eine Position kommt oder sich der Panner-Typ aendert
    if (h.voice && h.pos && !h.voice.panner) { this._kill(h.voice, 0.05); h.voice = null; }
    if (h.voice && h.pos && ((h.voice.hrtf && dist > HRTF_DIST * 1.6) || (!h.voice.hrtf && dist < HRTF_DIST * 0.7 && this._hrtf < MAX_HRTF))) {
      this._kill(h.voice, 0.08); h.voice = null;
    }
    if (!h.voice) {
      h.voice = this._voice(h.name, h.buffer, {
        gain: 0, rate, pos: h.pos, dist, ref, bus: h.bus ?? e.bus ?? 'sfx',
        score: (e.prio ?? 4) / 10 + 1 + gain, loop: true, entry: e, when: this.ctx.currentTime,
      });
      if (!h.voice) return;
      h.lastGain = h.lastRate = h.lastCut = -1;
    }
    const v = h.voice, t = this.ctx.currentTime;
    if (Math.abs(gain - h.lastGain) > 0.004) { v.gain.gain.setTargetAtTime(gain, t, 0.05); h.lastGain = gain; }
    if (Math.abs(rate - h.lastRate) > 0.004) { v.src.playbackRate.setTargetAtTime(rate, t, 0.08); h.lastRate = rate; }
    if (v.filter && Math.abs(cut - h.lastCut) > cut * 0.03) { v.filter.frequency.setTargetAtTime(cut, t, 0.08); h.lastCut = cut; }
    if (v.panner && h.pos) setPosition(v.panner, h.pos);
  }

  // ---------- Musik ----------
  _radioList() {
    return Object.keys(this.manifest)
      .filter((k) => this.manifest[k].radio)
      .sort((a, b) => this.manifest[a].order - this.manifest[b].order);
  }

  _info(name) {
    const e = this.manifest[name];
    return e ? { id: name.replace(/^music_/, ''), title: e.title, artist: e.artist ?? 'DCBV Soundtrack' } : null;
  }

  /** trackId aus music.json ('menu', 'brandung', ...). Radiotitel wechseln am Ende selbst weiter. */
  async playMusic(trackId, { bus = 'music', fade = 1.2 } = {}) {
    if (!this._ready) return null;
    const seq = ++this._musicSeq;
    await this._ready;
    const name = this.manifest[trackId] ? trackId : `music_${trackId}`;
    const entry = this.manifest[name];
    if (!this.ctx || !entry || seq !== this._musicSeq) return null;
    if (this._music?.name === name && entry.loop) return this.track; // laeuft schon
    const file = entry.files[0];
    const buffer = await this._load(file);
    if (!buffer || seq !== this._musicSeq) return null;
    this._fadeOutMusic(fade);
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this._gain(entry.vol ?? 1);
    const fadeIn = entry.loop ? fade : 0;
    if (fadeIn > 0) {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(entry.vol ?? 1, t + fadeIn);
    }
    src.connect(gain);
    gain.connect(entry.radio && bus === 'music' ? this._musicIn : this._bus[bus] || this._bus.music);
    const music = { name, file, src, gain };
    const start = entry.loopStart ?? 0, end = entry.loopEnd ?? buffer.duration;
    src.onended = () => {
      src.disconnect(); gain.disconnect();
      if (this._music !== music) return;
      this._music = null; this.track = null;
      if (entry.radio) this.nextTrack();
    };
    if (entry.loop && !entry.radio) {
      src.loop = true; src.loopStart = start; src.loopEnd = end;
      src.start(t, start);
    } else src.start(t, start, end - start);
    this._music = music;
    if (entry.radio) this._lastRadio = name;
    this.track = this._info(name);
    return this.track;
  }

  _fadeOutMusic(fade) {
    const m = this._music;
    if (!m) return;
    this._music = null; this.track = null;
    const t = this.ctx.currentTime, d = Math.max(0.02, fade);
    m.gain.gain.cancelScheduledValues(t);
    m.gain.gain.setValueAtTime(m.gain.gain.value, t);
    m.gain.gain.linearRampToValueAtTime(0, t + d);
    try { m.src.stop(t + d + 0.02); } catch { /* schon gestoppt */ }
    // Dekodierte Musik ist gross (~35 MB je Titel): nach dem Ausblenden vergessen
    setTimeout(() => {
      if (this._music?.file !== m.file) { this._buffers.delete(m.file); this._loading.delete(m.file); }
    }, d * 1000 + 100);
  }

  stopMusic(fade = 1) {
    this._musicSeq++;
    if (this.ctx) this._fadeOutMusic(fade);
  }

  /** Naechster Radiotitel; gibt {id, title, artist} zurueck. */
  nextTrack() {
    const list = this._radioList();
    if (!this.ctx || !list.length) return null;
    const current = this._pendingRadio ?? this._lastRadio;
    const next = list[(list.indexOf(current) + 1) % list.length];
    this._pendingRadio = next;
    this.play('radio_switch', { bus: 'ui' });
    this.playMusic(next, { fade: 0.25 }).finally(() => { if (this._pendingRadio === next) this._pendingRadio = undefined; });
    return this._info(next);
  }

  /** on=true: Radio klingt als kleiner Lautsprecher an pos (Aussenstehende). on=false: voller Klang (Insassen). */
  radio(pos, on) {
    if (pos) copy(this._radioPos, pos);
    const changed = !!on !== this._radioOn;
    this._radioOn = !!on;
    if (!this.ctx) return;
    if (changed) {
      const t = this.ctx.currentTime;
      this._dry.gain.setTargetAtTime(on ? 0 : 1, t, 0.08);
      if (!on) this._radioGain.gain.setTargetAtTime(0, t, 0.08);
    }
    if (on) this._updateRadio();
  }

  _updateRadio() {
    const d = this._distance(this._radioPos), t = this.ctx.currentTime;
    this._radioGain.gain.setTargetAtTime(1.4 * attenuation(d, 5, 90), t, 0.08);
    this._radioAir.frequency.setTargetAtTime(airCutoff(d, 5), t, 0.1);
    setPosition(this._radioPanner, this._radioPos);
  }

  // ---------- Pegel und Ducking ----------
  setVolume(bus, v) {
    if (!(bus in this._volumes) || !Number.isFinite(v)) return;
    this._volumes[bus] = clamp(v, 0, 1);
    if (!this.ctx) return;
    const node = bus === 'master' ? this._master : this._bus[bus];
    node.gain.setTargetAtTime(this._volumes[bus], this.ctx.currentTime, 0.02);
  }

  /** Nach Explosion: alles dumpf, dazu ein Pfeifton. amount 0..1. */
  duck(amount = 0.7, seconds = 2.5) {
    if (!this.ctx) return;
    const a = clamp(amount, 0, 1), dur = Math.max(0.3, seconds);
    if (a <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime, hold = t + 0.04 + dur * 0.3, end = t + dur;
    const f = this._duckFilter.frequency, g = this._duckGain.gain;
    f.cancelScheduledValues(t); g.cancelScheduledValues(t);
    const low = OPEN_HZ * Math.pow(0.022, a);
    f.setValueAtTime(f.value, t);
    f.exponentialRampToValueAtTime(low, t + 0.04);
    f.setValueAtTime(low, hold);
    f.exponentialRampToValueAtTime(OPEN_HZ, end);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(1 - 0.45 * a, t + 0.04);
    g.setValueAtTime(1 - 0.45 * a, hold);
    g.linearRampToValueAtTime(1, end);
    this._tinnitus?.stop(t + 0.02);
    const osc = ctx.createOscillator(), og = this._gain(0, this._limiter);
    osc.frequency.value = 5900;
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.05 * a * this._volumes.sfx, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(og);
    osc.onended = () => { osc.disconnect(); og.disconnect(); };
    osc.start(t); osc.stop(end);
    this._tinnitus = osc;
  }
}
