"""Gemeinsame DSP-Bausteine: Filter, Rauschen, Raum, Dynamik, Lautheit, MP3-Export."""
import json
import os
import subprocess
import zlib

import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'assets', 'audio')
LOOP_PAD = 0.1


def rng(name):
    return np.random.default_rng(zlib.crc32(name.encode()))


def n_of(sec):
    return int(round(sec * SR))


def t_of(sec):
    return np.arange(n_of(sec)) / SR


def db(x):
    return 10 ** (x / 20)


# ---------- Filter ----------
def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, min(f, SR * 0.45), 'low', fs=SR, output='sos'), x, axis=0)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'high', fs=SR, output='sos'), x, axis=0)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, min(hi, SR * 0.45)], 'band', fs=SR, output='sos'), x, axis=0)


def biquad(kind, f, q=0.707, gain=0.0):
    A = 10 ** (gain / 40)
    w = 2 * np.pi * f / SR
    cw, al = np.cos(w), np.sin(w) / (2 * q)
    if kind == 'peak':
        b = [1 + al * A, -2 * cw, 1 - al * A]
        a = [1 + al / A, -2 * cw, 1 - al / A]
    elif kind == 'loshelf':
        s = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * cw + s), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - s)]
        a = [(A + 1) + (A - 1) * cw + s, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - s]
    elif kind == 'hishelf':
        s = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * cw + s), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - s)]
        a = [(A + 1) - (A - 1) * cw + s, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - s]
    elif kind == 'bp':
        b = [al, 0, -al]
        a = [1 + al, -2 * cw, 1 - al]
    else:
        raise ValueError(kind)
    return np.array(b) / a[0], np.array(a) / a[0]


def eq(x, *bands):
    for band in bands:
        b, a = biquad(*band)
        x = signal.lfilter(b, a, x, axis=0)
    return x


def sweep_filter(x, freqs, q, kind='bp', block=64):
    """Zeitvariables Biquad; freqs: Frequenz je Sample."""
    y = np.empty_like(x)
    zi = np.zeros(2)
    for i in range(0, len(x), block):
        f = float(freqs[min(i, len(freqs) - 1)])
        b, a = biquad(kind, f, q)
        y[i:i + block], zi = signal.lfilter(b, a, x[i:i + block], zi=zi)
    return y


# ---------- Quellen ----------
def noise(n, r):
    return r.standard_normal(n) * 0.33


def pink(n, r):
    b = [0.049922035, -0.095993537, 0.050612699, -0.004408786]
    a = [1, -2.494956002, 2.017265875, -0.522189400]
    return signal.lfilter(b, a, r.standard_normal(n)) * 2.5


def expdec(n, t60):
    return np.exp(-6.91 * np.arange(n) / (SR * t60))


def adsr(n, a=0.005, r=0.02):
    env = np.ones(n)
    na, nr = min(n, max(1, n_of(a))), min(n, max(1, n_of(r)))
    env[:na] *= np.linspace(0, 1, na)
    env[-nr:] *= np.linspace(1, 0, nr)
    return env


def add(buf, x, at, gain=1.0):
    """x ab Sekunde `at` in buf mischen (mono oder stereo)."""
    i = int(round(at * SR))
    if i < 0:
        x, i = x[-i:], 0
    j = min(len(buf), i + len(x))
    if j > i:
        buf[i:j] += x[:j - i] * gain


def add_wrap(buf, x, at, gain=1.0):
    """Zyklisches Mischen fuer nahtlose Loops."""
    i = int(round(at * SR)) % len(buf)
    k = 0
    while k < len(x):
        m = min(len(buf) - i, len(x) - k)
        buf[i:i + m] += x[k:k + m] * gain
        k += m
        i = 0


def pan(x, p):
    """p: -1 links .. 1 rechts, gleiche Leistung."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def fft_shape(x, resp):
    """Zyklische Filterung (Loop bleibt nahtlos). resp(f) -> Betrag."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * resp(np.maximum(f, 1.0)), len(x))


def band_resp(lo, hi, order=2):
    return lambda f: 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))


def resonance(f0, q, g=1.0):
    return lambda f: g / np.sqrt(1 + (q * (f / f0 - f0 / f)) ** 2)


def modes(freqs, t60s, amps, dur, r, strike=0.001):
    """Modale Synthese (Metall, Holz, Glocken)."""
    t = t_of(dur)
    y = np.zeros(len(t))
    for f, d, a in zip(freqs, t60s, amps):
        y += a * np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-6.91 * t / d)
    return y * adsr(len(y), strike, min(0.01, dur / 4))


def shaper(x, drive, bias=0.0, over=4):
    """Ueberabgetasteter Waveshaper (tanh, asymmetrisch)."""
    u = signal.resample_poly(x, over, 1, axis=0)
    u = np.tanh(drive * u + bias) - np.tanh(bias)
    return signal.resample_poly(u, 1, over, axis=0)[:len(x)]


# ---------- Raum ----------
def make_ir(name, rt=1.6, pre=0.012, damp=6000, lowcut=180, early=10, spread=0.045):
    r = rng(name)
    n = n_of(rt + pre)
    out = np.zeros((n, 2))
    for c in range(2):
        tail = r.standard_normal(n) * expdec(n, rt)
        dark = lp(tail, damp * 0.35)
        mix = np.linspace(0, 1, n) ** 0.5
        tail = lp(tail, damp) * (1 - mix) + dark * mix
        tail[:n_of(pre)] = 0
        tail *= np.clip((np.arange(n) - n_of(pre)) / n_of(0.02), 0, 1)
        for _ in range(early):
            k = n_of(pre + r.uniform(0.001, spread))
            tail[k] += r.choice([-1, 1]) * r.uniform(1.5, 5.0)
        out[:, c] = hp(tail, lowcut)
    return out / np.sqrt((out ** 2).sum(axis=0).mean())


def spring_ir(name, rt=1.9):
    """Federhall: dispergierte Chirps in Rueckkopplung."""
    r = rng(name)
    n = n_of(rt)
    out = np.zeros((n, 2))
    for c, (d, a) in enumerate(((0.0337, -0.62), (0.0391, -0.60))):
        imp = np.zeros(n_of(0.09))
        imp[0] = 1
        for _ in range(90):
            imp = signal.lfilter([a, 1], [1, a], imp)
        imp = bp(imp, 180, 4200)
        k, g, cur = 0, 1.0, imp.copy()
        while k + len(cur) < n:
            out[k:k + len(cur), c] += cur * g
            k += n_of(d * r.uniform(0.985, 1.015))
            g *= 10 ** (-3 * d / rt)
            cur = lp(signal.lfilter([0.35, 1], [1, 0.35], cur), 5200, 1)
            g *= -1
    return out / np.sqrt((out ** 2).sum(axis=0).mean())


def reverb(x, ir, wet):
    """x mono oder stereo -> stereo, trocken + Hall (Laenge bleibt)."""
    if x.ndim == 1:
        x = np.stack([x, x], axis=1) * 0.7071
    m = x.mean(axis=1)
    w = np.stack([signal.fftconvolve(m, ir[:, c])[:len(x)] for c in (0, 1)], axis=1)
    return x + w * wet


# ---------- Dynamik ----------
def compress(x, thresh=-18, ratio=2.5, att=0.012, rel=0.16):
    mono = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    hop = 64
    nb = len(mono) // hop + 1
    pk = np.pad(mono, (0, nb * hop - len(mono))).reshape(nb, hop).max(axis=1)
    ka, kr = np.exp(-hop / (SR * att)), np.exp(-hop / (SR * rel))
    env = np.empty(nb)
    e = 0.0
    for i, p in enumerate(pk):
        k = ka if p > e else kr
        e = k * e + (1 - k) * p
        env[i] = e
    lv = 20 * np.log10(env + 1e-9)
    gr = db(-np.maximum(lv - thresh, 0) * (1 - 1 / ratio))
    g = np.interp(np.arange(len(mono)), np.arange(nb) * hop + hop / 2, gr)
    return x * (g[:, None] if x.ndim == 2 else g)


def limit(x, ceil=-1.2, look=0.004):
    mono = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    need = np.minimum(1.0, db(ceil) / (mono + 1e-12))
    w = n_of(look) * 2 + 1
    g = uniform_filter1d(minimum_filter1d(need, w * 3), w)
    g = np.minimum(g, need)
    return x * (g[:, None] if x.ndim == 2 else g)


def lufs(x):
    """ITU-R BS.1770, gegatet."""
    if x.ndim == 1:
        x = x[:, None]
    y = eq(x, ('hishelf', 1681.97, 0.7072, 3.9998))
    w = 2 * np.pi * 38.135 / SR
    al = np.sin(w) / (2 * 0.5003)
    b = np.array([1, -2, 1.0])
    a = np.array([1 + al, -2 * np.cos(w), 1 - al])
    y = signal.lfilter(b, a / a[0], y, axis=0)
    blk, hop = n_of(0.4), n_of(0.1)
    if len(y) < blk:
        y = np.pad(y, ((0, blk - len(y)), (0, 0)))
    z = np.array([(y[i:i + blk] ** 2).mean(axis=0).sum() for i in range(0, len(y) - blk + 1, hop)])
    l = -0.691 + 10 * np.log10(z + 1e-12)
    z = z[l > -70]
    if not len(z):
        return -70.0
    rel = -0.691 + 10 * np.log10(z.mean()) - 10
    z = z[-0.691 + 10 * np.log10(z) > rel]
    return -0.691 + 10 * np.log10(z.mean())


def master(x, target=-14.0, loop=False, glue=True):
    """Bus-Kompression, Lautheit, Limiter. loop=True: zyklisch rechnen."""
    pad = n_of(3) if loop else 0
    if loop:
        x = np.concatenate([x[-pad:], x, x[:pad]])
    m, sd = x.mean(axis=1), (x[:, 0] - x[:, 1]) / 2
    sd = hp(sd, 180) * 1.5  # Stereobreite, Bass bleibt mittig
    x = np.stack([m + sd, m - sd], axis=1)
    x = hp(x, 32)
    x = eq(x, ('loshelf', 110, 0.7, -1.5), ('peak', 320, 0.9, -1.5), ('hishelf', 7000, 0.7, 1.5))
    x = x * db(-20 - lufs(x))
    if glue:
        x = compress(x, -20, 2.2, 0.02, 0.2)
    g = db(target - lufs(x))
    for _ in range(3):
        y = limit(x * g, -1.3)
        g *= db(target - lufs(y))
    y = limit(x * g, -1.3)
    return y[pad:-pad] if loop else y


# ---------- Export ----------
def encode(path, x, kbps):
    ch = 1 if x.ndim == 1 else x.shape[1]
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
           '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-threads', '1', path]
    subprocess.run(cmd, input=np.asarray(x, np.float32).tobytes(), check=True)


def write_manifest(entries):
    path = os.path.join(OUT, 'manifest.json')
    data = {}
    if os.path.exists(path):
        with open(path) as fh:
            data = json.load(fh)
    data.update(entries)
    with open(path, 'w') as fh:
        fh.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(data[k])}' for k in sorted(data)) + '\n}\n')


def export(name, variants, vol=1.0, loop=False, kbps=96, peak=-1.5, **extra):
    """Effekte (mono). loop=True: zyklisches Signal, mit Rand fuer MP3-sichere Loop-Punkte."""
    os.makedirs(OUT, exist_ok=True)
    if not isinstance(variants, list):
        variants = [variants]
    files, entry = [], {}
    for i, x in enumerate(variants):
        x = x - (x.mean() if loop else 0)
        if not loop:
            x = hp(x, 28)
            nf = min(len(x) // 4, n_of(0.03))
            x[-nf:] *= np.linspace(1, 0, nf)
        x = x * (db(peak) / (np.abs(x).max() + 1e-12))
        if loop:
            pad = n_of(LOOP_PAD)
            entry['loopStart'] = round(pad / SR, 6)
            entry['loopEnd'] = round((pad + len(x)) / SR, 6)
            x = np.concatenate([x[-pad:], x, x[:pad]])
        fn = f'{name}.mp3' if len(variants) == 1 else f'{name}_{i + 1}.mp3'
        encode(os.path.join(OUT, fn), x, kbps)
        files.append(fn)
    write_manifest({name: {'files': files, 'vol': vol, 'loop': loop, **entry, **extra}})


def export_music(name, x, loop=True, vol=1.0, **extra):
    """Stereo, 160 kbit/s. Immer mit zyklischem Rand, damit Loop-Punkte exakt sind."""
    os.makedirs(OUT, exist_ok=True)
    pad = n_of(LOOP_PAD)
    head, tail = (x[-pad:], x[:pad]) if loop else (np.zeros((pad, 2)), np.zeros((pad, 2)))
    encode(os.path.join(OUT, name + '.mp3'), np.concatenate([head, x, tail]), 160)
    write_manifest({name: {'files': [name + '.mp3'], 'vol': vol, 'loop': loop, 'bus': 'music',
                           'loopStart': round(pad / SR, 6), 'loopEnd': round((pad + len(x)) / SR, 6), **extra}})
    print(f'{name}: {len(x) / SR:.1f} s, {lufs(x):.1f} LUFS, Spitze {20 * np.log10(np.abs(x).max()):.1f} dB')
