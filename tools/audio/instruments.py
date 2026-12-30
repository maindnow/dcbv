"""Instrumente (Karplus-Strong, Schlagzeug, Orgel, Streicher), Effekte und Song-Mischpult."""
import numpy as np
from scipy import signal
from dsp import (SR, add, adsr, bp, compress, db, eq, expdec, hp, lp, make_ir, master, modes, n_of, noise, pan,
                 rng, shaper, spring_ir, sweep_filter)

NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(name):
    k, i = NAMES[name[0]], 1
    while name[i] in '#b':
        k += 1 if name[i] == '#' else -1
        i += 1
    return 12 * (int(name[i:]) + 1) + k


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def line(text):
    """'F#4:1.5 -:.5' -> [(beat, dauer, midi)]"""
    out, at = [], 0.0
    for tok in text.split():
        if tok == '|':
            continue
        n, d = tok.split(':')
        if n != '-':
            out.append((at, float(d), midi(n)))
        at += float(d)
    return out


# ---------- Karplus-Strong ----------
def ks(f, dur, r, pick=0.18, t60=3.0, bright=0.5, release=0.06, vib=0.0, vib_rate=5.4, bend=0.0, bend_time=0.12):
    """Gezupfte Saite. pick = Zupfposition, t60 = Saitendaempfung, vib/bend in Halbtoenen."""
    n = n_of(dur + release * 3)
    nn = int(n * 1.12) + 16
    P = SR / f
    s = 0.22 - 0.19 * bright
    M = int(P - 1)
    d = P - 1 - M
    h = np.convolve([s, 1 - 2 * s, s], [1 - d, d])
    rho = 10 ** (-3 * P / (SR * t60))
    m = int(round(P))
    p = max(2, int(pick * m))
    x = np.where(np.arange(m) < p, 1.0, -p / max(1, m - p))
    nz = signal.lfilter([0.2 + 0.7 * bright], [1, -(0.8 - 0.7 * bright)], r.standard_normal(m))
    x = 0.65 * x + nz * (0.35 + 0.35 * bright)
    x = x - 0.6 * np.concatenate([np.zeros(p), x[:-p]])  # Kammfilter der Zupfstelle
    buf = np.zeros(nn + 4)
    buf[4:4 + m] = x
    for start in range(M, nn, M):
        a, e = start + 4, min(start + M, nn) + 4
        buf[a:e] += rho * (h[0] * buf[a - M:e - M] + h[1] * buf[a - M - 1:e - M - 1]
                           + h[2] * buf[a - M - 2:e - M - 2] + h[3] * buf[a - M - 3:e - M - 3])
    y = buf[4:]
    if vib or bend:
        t = np.arange(n) / SR
        semis = vib * np.sin(2 * np.pi * vib_rate * t) * np.clip((t - 0.18) / 0.25, 0, 1)
        if bend:
            semis = semis - bend * np.clip(1 - t / bend_time, 0, 1)
        pos = np.cumsum(2 ** (semis / 12))
        y = np.interp(pos - pos[0], np.arange(len(y)), y)
    else:
        y = y[:n]
    nd = n_of(dur)
    y[nd:] *= np.exp(-np.arange(n - nd) / (SR * release / 3))
    y[:40] *= np.linspace(0, 1, 40)
    y[-200:] *= np.linspace(1, 0, 200)
    return y


# ---------- Verstaerker ----------
def cab(x, top=5000, mid=2400):
    x = hp(x, 85)
    x = eq(x, ('peak', 120, 1.2, 3.0), ('peak', 450, 0.9, -3.0), ('peak', mid, 1.0, 4.5), ('peak', 3900, 2.0, 2.0))
    x = lp(x, top, 4)
    out = x.copy()
    for ms, g in ((0.29, 0.28), (0.71, -0.2), (1.9, 0.12), (3.3, -0.07)):
        k = n_of(ms / 1000)
        out[k:] += x[:-k] * g
    return out


def amp(x, drive=2.0, bias=0.15, top=5000, mid=2400, tight=110, level=1.0):
    x = hp(x, tight)
    x = eq(x, ('peak', 900, 0.7, 4.0))
    x = x / (np.percentile(np.abs(x[np.abs(x) > 1e-4]), 99) + 1e-9)
    y = cab(shaper(x, drive, bias), top, mid)
    return y / (np.percentile(np.abs(y), 99.8) + 1e-9) * level


def fuzz(x, level=1.0):
    x = hp(x, 70)
    x = x / (np.percentile(np.abs(x[np.abs(x) > 1e-4]), 98) + 1e-9)
    y = shaper(x, 9.0, 0.45)
    y = hp(y, 60)
    y = shaper(y * 1.5 + lp(y, 700) * 0.6, 2.0, -0.1)
    y = cab(y, 4200, 1700)
    return y / (np.percentile(np.abs(y), 99.8) + 1e-9) * level


def tremolo(x, rate, depth):
    lfo = 1 - depth * (0.5 - 0.5 * np.cos(2 * np.pi * rate * np.arange(len(x)) / SR))
    return x * (lfo[:, None] if x.ndim == 2 else lfo)


def phaser(x, rate=0.28, stages=6, mix=0.8):
    """Stereo-Phaser: Allpass-Kette mit LFO."""
    out = np.empty((len(x), 2))
    for c in (0, 1):
        y = np.empty_like(x)
        zi = np.zeros(stages)
        fb = 0.0
        for i in range(0, len(x), 256):
            lfo = 0.5 + 0.5 * np.sin(2 * np.pi * rate * i / SR + c * 1.8)
            f = 250 * 9 ** lfo
            a = (np.tan(np.pi * f / SR) - 1) / (np.tan(np.pi * f / SR) + 1)
            seg = x[i:i + 256] + 0.25 * fb
            for k in range(stages):
                seg, z = signal.lfilter([a, 1], [1, a], seg, zi=zi[k:k + 1])
                zi[k] = z[0]
            fb = seg[-1]
            y[i:i + 256] = seg
        out[:, c] = (x + mix * y) / (1 + mix * 0.6)
    return out


def echo(x, delay, fb=0.35, mix=0.3, dark=2800, cross=True):
    """Ping-Pong-Bandecho -> stereo."""
    if x.ndim == 1:
        x = np.stack([x, x], axis=1) * 0.7071
    out = x.copy()
    tap = x.mean(axis=1)
    k = n_of(delay)
    g = mix
    for i in range(1, 7):
        tap = lp(tap, dark, 1)
        off = k * i
        if off >= len(x):
            break
        out[off:, (i % 2) if cross else 0] += tap[:-off] * g
        g *= fb
    return out


def leslie(x, rate=6.1, depth=0.0006):
    t = np.arange(len(x)) / SR
    out = np.empty((len(x), 2))
    for c in (0, 1):
        ph = 2 * np.pi * rate * t + c * 2.1
        d = (0.0012 + depth * np.sin(ph)) * SR
        y = np.interp(np.arange(len(x)) - d, np.arange(len(x)), x)
        out[:, c] = y * (1 + 0.22 * np.sin(ph + 1.2))
    return out * 0.7


def wah(x, times, rate_hz):
    """Wah: Bandpass-Mittenfrequenz wippt im Achtel."""
    t = np.arange(len(x)) / SR
    f = 420 + 1900 * (0.5 - 0.5 * np.cos(2 * np.pi * rate_hz * (t - times))) ** 1.5
    return sweep_filter(x, f, 4.5) * 2.2 + x * 0.12


# ---------- Tasten und Streicher ----------
def organ(f, dur, r, bars=((0.5, .7), (1, 1), (1.5, .55), (2, .6), (3, .35), (4, .3), (6, .12), (8, .1))):
    t = np.arange(n_of(dur + 0.05)) / SR
    y = sum(a * np.sin(2 * np.pi * f * h * t + r.uniform(0, 6.28)) for h, a in bars if f * h < 9000)
    y *= adsr(len(t), 0.008, 0.05)
    k = n_of(0.006)
    y[:k] += r.standard_normal(k) * np.linspace(0.5, 0, k)
    return y * 0.3


def epiano(f, dur, r):
    t = np.arange(n_of(dur + 0.3)) / SR
    mod = np.sin(2 * np.pi * f * t) * (1.4 * np.exp(-t / 0.5) + 0.25)
    y = np.sin(2 * np.pi * f * t + mod) * np.exp(-t / 1.8)
    y += 0.12 * np.sin(2 * np.pi * f * 7.02 * t) * np.exp(-t / 0.08)
    return y * adsr(len(t), 0.004, 0.3) * 0.4


def saw(f, n, r, vib=0.0):
    t = np.arange(n) / SR
    inc = f / SR * (1 + vib * np.sin(2 * np.pi * r.uniform(4.6, 5.8) * t + r.uniform(0, 6.28)))
    ph = (np.cumsum(inc) + r.random()) % 1
    y = 2 * ph - 1
    lo = ph < inc
    z = ph[lo] / inc[lo]
    y[lo] -= z + z - z * z - 1
    hi = ph > 1 - inc
    z = (ph[hi] - 1) / inc[hi]
    y[hi] -= z * z + z + z + 1
    return y


def strings(f, dur, r, attack=0.6, release=0.8, bright=1900, voices=5):
    n = n_of(dur + release)
    out = np.zeros((n, 2))
    for v in range(voices):
        det = 2 ** ((v - (voices - 1) / 2) * 4.5 / 1200 + r.normal(0, 1.5) / 1200)
        out += pan(saw(f * det, n, r, 0.0035), (v / (voices - 1) - 0.5) * 1.5)
    env = adsr(n, attack, release) ** 1.4
    out = lp(out, bright) * env[:, None]
    return out / voices * 0.9


# ---------- Schlagzeug ----------
def _sweep(dur, f0, f1, tau, t60):
    t = np.arange(n_of(dur)) / SR
    return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / tau)) / SR) * expdec(len(t), t60)


def _nz(r, dur, t60, lo, hi):
    return bp(noise(n_of(dur), r), lo, hi) * expdec(n_of(dur), t60)


def _metal(r, dur, t60, lo, count, hpf, noise_amp):
    t = np.arange(n_of(dur)) / SR
    y = np.zeros(len(t))
    for _ in range(count):
        f = lo * np.exp(r.uniform(0, np.log(11000 / lo)))
        y += np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-6.91 * t / (t60 * r.uniform(0.4, 1.2))) * r.uniform(0.3, 1)
    y /= np.sqrt(count)
    y += noise(len(t), r) * expdec(len(t), t60 * 0.8) * noise_amp
    return hp(y, hpf, 4) * adsr(len(t), 0.0005, 0.02)


def drum(kind, r):
    if kind == 'kick':
        y = _sweep(0.5, 170, 48, 0.03, 0.42)
        add(y, _nz(r, 0.012, 0.006, 1200, 7000), 0, 0.9)
        return np.tanh(y * 1.8)
    if kind == 'snare':
        y = (_sweep(0.3, 240, 185, 0.01, 0.13) + 0.6 * _sweep(0.3, 390, 330, 0.01, 0.09)) * 0.8
        add(y, _nz(r, 0.3, 0.16, 1500, 9000), 0, 1.5)
        add(y, _nz(r, 0.3, 0.24, 3000, 7500), 0.008, 0.6)  # Teppich
        return np.tanh(y * 1.3)
    if kind.startswith('tom'):
        f = {'tom1': 165, 'tom2': 120, 'tom3': 85}[kind]
        y = _sweep(0.6, f * 1.6, f, 0.035, 0.45)
        add(y, _sweep(0.3, f * 2.7, f * 1.58, 0.02, 0.2), 0, 0.35)
        add(y, _nz(r, 0.08, 0.04, 300, 4000), 0, 0.8)
        return np.tanh(y * 1.4)
    if kind == 'hat':
        return _metal(r, 0.09, 0.05, 3000, 40, 6500, 0.9)
    if kind == 'ohat':
        return _metal(r, 0.5, 0.35, 2800, 50, 5500, 0.8)
    if kind == 'ride':
        y = _metal(r, 1.0, 0.8, 900, 36, 2500, 0.25)
        add(y, modes([820, 1190, 2140], [0.6, 0.45, 0.3], [1, .6, .4], 0.8, r), 0, 0.22)
        return y
    if kind == 'crash':
        return _metal(r, 2.4, 1.9, 500, 90, 2200, 0.9)
    if kind in ('conga', 'congalow', 'slap'):
        f = {'conga': 265, 'congalow': 185, 'slap': 330}[kind]
        dec = 0.07 if kind == 'slap' else 0.24
        y = _sweep(0.3, f * 1.25, f, 0.012, dec)
        add(y, _sweep(0.15, f * 2.4, f * 2.3, 0.01, 0.07), 0, 0.25)
        add(y, _nz(r, 0.04, 0.02 if kind != 'slap' else 0.05, 900, 5000), 0, 1.4 if kind == 'slap' else 0.4)
        return y
    if kind == 'darbuka':
        y = _sweep(0.3, 200, 105, 0.02, 0.22)
        add(y, _nz(r, 0.03, 0.015, 600, 3000), 0, 0.6)
        return y
    if kind == 'tek':
        y = modes([1150, 1830, 2720], [0.09, 0.06, 0.04], [1, .7, .4], 0.15, r)
        add(y, _nz(r, 0.03, 0.012, 2000, 8000), 0, 1.2)
        return y * 0.6
    if kind == 'shaker':
        t = np.arange(n_of(0.09)) / SR
        return bp(noise(len(t), r), 5000, 11000) * np.sin(np.pi * np.minimum(1, t / 0.08)) ** 2 * 1.6
    if kind == 'frame':  # grosse Rahmentrommel
        y = _sweep(1.4, 105, 58, 0.04, 1.1)
        add(y, _sweep(0.8, 160, 93, 0.03, 0.6), 0, 0.4)
        add(y, _nz(r, 0.25, 0.14, 120, 2200), 0, 0.9)
        return np.tanh(y * 1.3)
    if kind == 'timpani':
        y = modes([73.4, 110, 146.8, 184], [2.2, 1.5, 1.0, 0.7], [1, .55, .35, .2], 2.2, r, 0.004)
        add(y, _nz(r, 0.1, 0.05, 100, 1500), 0, 0.8)
        return y * 0.7
    raise ValueError(kind)


DRUM_MIX = {  # Pegel, Panorama, Hallanteil
    'kick': (1.0, 0, .03), 'snare': (.7, .05, .16), 'tom1': (.65, -.35, .18), 'tom2': (.7, -.05, .18), 'tom3': (.75, .35, .18),
    'hat': (.22, .3, .05), 'ohat': (.24, .3, .08), 'ride': (.22, .4, .1), 'crash': (.3, -.3, .2), 'conga': (.45, -.4, .15),
    'congalow': (.5, -.25, .15), 'slap': (.35, -.4, .2), 'darbuka': (.55, .3, .12), 'tek': (.3, .35, .2), 'shaker': (.2, .55, .08),
    'frame': (.7, -.1, .3), 'timpani': (.8, .2, .35)}


class Song:
    def __init__(self, name, bpm, bars, tail=4.0, swing=0.0):
        self.name, self.bpm, self.bars = name, bpm, bars
        self.spb = 60 / bpm
        self.length = n_of(bars * 4 * self.spb)
        self.n = self.length + n_of(tail)
        self.r = rng(name)
        self.swing = swing
        self.tracks = {}
        self.mix = np.zeros((self.n, 2))
        self.send = np.zeros((self.n, 2))
        self.kit = {}

    def t(self, bar, beat=0.0):
        sw = self.swing if abs((beat * 4) % 2 - 1) < 0.01 else 0.0
        return (bar * 4 + beat + sw * 0.25) * self.spb

    def track(self, name, stereo=False):
        if name not in self.tracks:
            self.tracks[name] = np.zeros((self.n, 2) if stereo else self.n)
        return self.tracks[name]

    def hum(self, t, vel, jitter=0.006):
        return max(0.0, t + self.r.normal(0, jitter)) if t > 0 else t, vel * (1 + self.r.normal(0, 0.07))

    def put(self, track, sound, t, vel=1.0, jitter=0.006):
        t, vel = self.hum(t, vel, jitter)
        add(self.track(track, sound.ndim == 2), sound, t, vel)

    def pluck(self, track, m, bar, beat, beats, vel=1.0, jitter=0.006, **kw):
        kw.setdefault('pick', 0.16 + self.r.uniform(-0.02, 0.03))
        kw.setdefault('bright', min(1, max(0, 0.55 * vel + self.r.normal(0, 0.04))))
        self.put(track, ks(hz(m), beats * self.spb, self.r, **kw), self.t(bar, beat), vel, jitter)

    def strum(self, track, notes, bar, beat, beats, vel=1.0, up=False, spread=0.012, **kw):
        order = notes[::-1] if up else notes
        for i, m in enumerate(order):
            self.put(track, ks(hz(m), max(0.03, beats * self.spb - i * spread), self.r, **{'pick': 0.14, 'bright': 0.55, **kw}),
                     self.t(bar, beat) + i * spread, vel * 0.6, 0.003)

    def hit(self, kind, bar, beat, vel=1.0, jitter=0.004):
        if kind not in self.kit:
            self.kit[kind] = [drum(kind, rng(f'{self.name}{kind}{i}')) for i in range(4)]
        v = self.kit[kind][self.r.integers(4)]
        level, p, wet = DRUM_MIX[kind]
        t, vel = self.hum(self.t(bar, beat), vel, jitter)
        s = pan(v, p) * level * 1.414
        add(self.mix, s, t, vel * 0.55)
        add(self.send, s, t, vel * 0.55 * wet * 3)

    def bus(self, x, gain=1.0, p=0.0, send=0.15):
        """Fertige Spur ins Mischpult."""
        if x.ndim == 1:
            x = pan(x, p) * 1.414
        elif p:
            x = x * np.array([min(1, 1 - p), min(1, 1 + p)])
        self.mix += x * gain
        self.send += x * gain * send

    def render(self, ir=None, wet=0.22, loop=True, target=-14.0, fade=0.0):
        ir = make_ir(self.name, 1.8, 0.02, 6500) if ir is None else ir
        send = hp(self.send, 220)
        rv = np.stack([signal.fftconvolve(send[:, c], ir[:, c])[:self.n] for c in (0, 1)], axis=1)
        x = self.mix + rv * wet
        if loop:  # Ausklang an den Anfang falten
            y = x[:self.length].copy()
            tail = x[self.length:]
            y[:len(tail)] += tail * np.linspace(1, 0.0, len(tail))[:, None] ** 0.5
        else:
            y = x[:n_of(fade)] if fade else x
            k = n_of(1.2)
            y[-k:] *= np.linspace(1, 0, k)[:, None] ** 2
        y = master(y, target, loop=loop)
        y[:16] *= np.linspace(0, 1, 16)[:, None] if not loop else 1
        return y
