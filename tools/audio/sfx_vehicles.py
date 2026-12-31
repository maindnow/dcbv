"""Nahtlose Loops: Motoren, Rotoren, Ketten, Umwelt. Alles zyklisch gerechnet."""
import numpy as np
from dsp import SR, add_wrap, band_resp, expdec, export, fft_shape, modes, n_of, noise, pink, resonance, rng


def t_loop(L):
    return np.arange(n_of(L)) / SR


def tone(L, f):
    """Sinus, auf ganze Perioden im Loop gerundet."""
    return np.sin(2 * np.pi * round(f * L) / L * t_loop(L))


def cnoise(r, L, lo, hi, order=2):
    x = fft_shape(noise(n_of(L), r), band_resp(lo, hi, order))
    return x / (x.std() + 1e-12)


def wobble(r, L, rates, depth):
    """Langsame zyklische Modulation um 1."""
    t = t_loop(L)
    y = sum(np.sin(2 * np.pi * max(1, round(f * L)) / L * t + r.uniform(0, 6.28)) for f in rates)
    return 1 + depth * y / len(rates) * 1.6


def pulse(r, freqs, t60, noise_amp, nlo, nhi, dur=0.09):
    n = n_of(dur)
    t = np.arange(n) / SR
    y = sum(a * np.sin(2 * np.pi * f * t) * expdec(n, d) for (f, a), d in zip(freqs, t60))
    y = y + noise_amp * fft_shape(noise(n, r), band_resp(nlo, nhi)) * expdec(n, 0.02) * 3
    y[:30] *= np.linspace(0, 1, 30)
    y[-200:] *= np.linspace(1, 0, 200)
    return y


def engine(name, L, fire, pattern, freqs, t60, noise_amp, nlo, nhi):
    r = rng(name)
    y = np.zeros(n_of(L))
    count = round(fire * L)
    for k in range(count):
        a = pattern[k % len(pattern)] * r.uniform(0.85, 1.12)
        f = [(fr * r.uniform(0.97, 1.03), am) for fr, am in freqs]
        add_wrap(y, pulse(r, f, t60, noise_amp * r.uniform(0.6, 1.4), nlo, nhi), k * L / count + r.normal(0, 0.0007), a)
    return y / np.abs(y).max(), r


def audible(y, corner=62, boost=2.2):
    """Sub zaehmen, untere Mitten heben: auch auf Laptop-Lautsprechern hoerbar."""
    return fft_shape(y, lambda f: band_resp(corner, 14000, 2)(f) * (1 + boost * resonance(260, 0.9)(f)))


def engines():
    L = 4.0
    y, r = engine('skarab', L, 58, (1.0, 0.66, 0.9, 0.55), [(62, 1.0), (118, .8), (205, .45), (390, .2)], (.07, .045, .03, .018), 0.45, 300, 3200)
    y = np.tanh(y * 2.6)
    y = fft_shape(y, lambda f: 1 + 1.4 * resonance(95, 2.5)(f) + 1.0 * resonance(430, 2)(f) + 0.5 * resonance(1300, 2)(f))
    y = y / np.abs(y).max()
    y += (cnoise(r, L, 500, 3500) * 0.045 + cnoise(r, L, 2500, 7000) * 0.015) * wobble(r, L, (14.5, 29), 0.5)
    y += tone(L, 29) * 0.12 + tone(L, 14.5) * 0.06
    export('engine_skarab', audible(y) * wobble(r, L, (1.25, 3.5), 0.07), vol=0.55, loop=True, kbps=96, ref=7, max=450, prio=5)

    y, r = engine('dogge', L, 36, (1.0, 0.8, 0.95, 0.7, 0.9, 0.75), [(41, 1.0), (83, .9), (146, .5), (260, .25)], (.11, .07, .04, .025), 0.8, 900, 2800)
    y = np.tanh(y * 2.8)
    y = fft_shape(y, lambda f: 1 + 1.8 * resonance(70, 2.5)(f) + 0.8 * resonance(240, 2)(f) + 0.45 * resonance(1900, 3)(f))
    y = y / np.abs(y).max()
    y += cnoise(r, L, 25, 130, 3) * 0.14 * wobble(r, L, (9, 18), 0.6)
    y += (tone(L, 640) * 0.018 + tone(L, 1283) * 0.008) * wobble(r, L, (2, 6), 0.3)
    y += cnoise(r, L, 1800, 6000) * 0.018 * wobble(r, L, (18, 36), 0.7)
    export('engine_dogge', audible(y, 45, 1.8), vol=0.7, loop=True, kbps=96, ref=9, max=550, prio=6)


def rotor(name, L, blade, turbine, slap_lo, slap_hi, thump_f, sharp, tail_f, whine):
    r = rng(name)
    n = n_of(L)
    y = np.zeros(n)
    count = round(blade * L)
    per = L / count
    env = np.zeros(n)
    for k in range(count):
        a = (1.0, 0.86)[k % 2] * r.uniform(0.93, 1.07)
        m = n_of(per * 1.6)
        t = np.arange(m) / SR
        rise = np.minimum(1, t / 0.006)
        th = np.sin(2 * np.pi * np.cumsum(thump_f * (1 + 1.2 * np.exp(-t / 0.012))) / SR) * np.exp(-t / (per * 0.34)) * rise
        wop = fft_shape(noise(m, r), band_resp(slap_lo, slap_hi)) * np.exp(-t / (per * 0.2)) * rise * 5
        crack = fft_shape(noise(m, r), band_resp(900, 3200)) * np.exp(-t / 0.006) * np.minimum(1, t / 0.0015) * sharp * 4
        p = th + wop + crack
        p[-300:] *= np.linspace(1, 0, 300)
        add_wrap(y, p, k * per, a)
        add_wrap(env, np.exp(-t / (per * 0.25)) * rise, k * per, a)
    y /= np.abs(y).max()
    y = np.tanh(y * 1.8) / np.tanh(1.8)
    # Turbine und Luftstrom, vom Blatt moduliert
    mod = 0.55 + 0.45 * env / env.max()
    air = cnoise(r, L, 150, 2600) * 0.07 * (0.25 + env / env.max())
    hiss = cnoise(r, L, 3500, 8500) * 0.014
    tur = sum(tone(L, f) * a for f, a in turbine) * whine * wobble(r, L, (0.5, 1.75), 0.08)
    tail = sum(tone(L, tail_f * h) / h for h in (1, 2, 3, 4)) * 0.035
    return audible(y + (air + tur + tail) * mod + hiss, 48, 1.6)


def rotors():
    export('heli_reiher', rotor('reiher', 4.0, 11.0, [(1420, 1), (2840, .4), (4265, .2)], 70, 750, 42, 0.55, 88, 0.035),
           vol=0.8, loop=True, kbps=128, ref=14, max=900, prio=7)
    export('heli_hornisse', rotor('hornisse', 4.0, 17.5, [(2310, 1), (3465, .5), (5780, .25)], 130, 1300, 58, 0.8, 124, 0.042),
           vol=0.78, loop=True, kbps=128, ref=14, max=900, prio=7)

    r = rng('wash')
    L = 4.0
    t = t_loop(L)
    pul = 0.5 + 0.5 * np.maximum(0, np.sin(2 * np.pi * 11 * t)) ** 2
    y = cnoise(r, L, 90, 900) * pul + cnoise(r, L, 900, 4200) * 0.35 * pul * wobble(r, L, (0.75, 2.25), 0.4) + cnoise(r, L, 25, 110) * 0.6 * pul
    export('heli_wash_loop', y, vol=0.5, loop=True, ref=10, max=200, prio=3)


def tracks():
    r = rng('tracks')
    L = 4.0
    y = np.zeros(n_of(L))
    for k in range(int(11 * L)):
        base = (520, 610)[k % 2] * r.uniform(0.9, 1.1)
        c = modes([base, base * 1.9, base * 3.3, base * 5.1], [.08, .06, .04, .02], [1, .8, .5, .3], .12, r)
        c[:200] += noise(200, r) * np.linspace(2.5, 0, 200)
        add_wrap(y, c, k / 11 + r.normal(0, 0.006), r.uniform(0.5, 1.0))
    y /= np.abs(y).max()
    y += cnoise(r, L, 35, 220) * 0.16 * wobble(r, L, (5.5, 11), 0.4)
    squeak = fft_shape(noise(n_of(L), r), resonance(2350, 45))
    y += squeak / squeak.std() * 0.035 * np.maximum(0, wobble(r, L, (0.5, 1.25), 1.0) - 1)
    export('tracks_loop', y, vol=0.45, loop=True, ref=7, max=300, prio=3)


def ambience():
    r = rng('wind')
    L = 8.0
    base = fft_shape(pink(n_of(L), r), band_resp(60, 700))
    y = base / base.std() * wobble(r, L, (0.125, 0.25, 0.625), 0.45)
    y += cnoise(r, L, 500, 1800) * 0.3 * wobble(r, L, (0.25, 0.375), 0.7)
    for f, q in ((620, 25), (940, 35)):
        w = fft_shape(noise(n_of(L), r), resonance(f, q))
        y += w / w.std() * 0.16 * np.maximum(0, wobble(r, L, (0.125, 0.375), 1.1) - 0.9)
    export('wind_loop', y, vol=0.4, loop=True, ref=10, max=300, prio=2)

    r = rng('desert')
    L = 12.0
    base = fft_shape(pink(n_of(L), r), band_resp(80, 500))
    y = base / base.std() * 0.1 * wobble(r, L, (0.083, 0.25), 0.5)
    y += cnoise(r, L, 2500, 9000) * 0.006 * wobble(r, L, (0.17, 0.5), 0.6)
    t = np.arange(n_of(0.035)) / SR
    for start in np.sort(r.uniform(0, L, 9)):  # Grillen in Gruppen
        f = r.uniform(4200, 5200)
        chirp = np.sin(2 * np.pi * f * t) * np.sin(np.pi * t / t[-1]) ** 2
        amp = r.uniform(0.012, 0.035)
        for k in range(r.integers(3, 8)):
            add_wrap(y, chirp, start + k * 0.062, amp)
    for start in (2.3, 8.9):  # ferner Raubvogel
        tt = np.arange(n_of(0.9)) / SR
        f = 2500 - 700 * tt + 60 * np.sin(2 * np.pi * 27 * tt)
        cry = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / tt[-1]) ** 1.3
        add_wrap(y, cry, start, 0.022)
        add_wrap(y, cry, start + 0.28, 0.007)
    export('desert_ambience_loop', y, vol=0.55, loop=True, kbps=96, prio=2)

    r = rng('fire')
    L = 6.0
    y = cnoise(r, L, 40, 420) * 0.11 * wobble(r, L, (1.5, 4.3, 7.7), 0.45) + cnoise(r, L, 1200, 6000) * 0.012 * wobble(r, L, (3, 9), 0.8)
    for _ in range(int(L * 26)):
        m = n_of(r.uniform(0.002, 0.014))
        c = noise(m, r) * expdec(m, m / SR * 0.7)
        c = np.diff(c, prepend=0) if r.random() < 0.6 else c
        add_wrap(y, c, r.uniform(0, L), min(1.0, r.pareto(2.2) * 0.16))
    export('fire_loop', np.tanh(y * 1.3), vol=0.55, loop=True, ref=5, max=150, prio=3)

    r = rng('water')
    y = cnoise(r, L, 350, 2800) * 0.045 * wobble(r, L, (0.7, 1.9, 3.3), 0.4)
    for _ in range(int(L * 55)):
        dur = r.uniform(0.012, 0.05)
        t = np.arange(n_of(dur)) / SR
        f0 = r.uniform(350, 1700)
        b = np.sin(2 * np.pi * f0 * (t + 0.35 * t * t / dur)) * np.sin(np.pi * t / dur) ** 2
        add_wrap(y, b, r.uniform(0, L), r.uniform(0.02, 0.16))
    export('water_loop', y, vol=0.4, loop=True, ref=6, max=120, prio=2)


def jets():
    """Kampfjet: Turbine mit Rauschstrahl, Nachbrennerknattern, Pfeifen der Bombe. Doppler macht die Engine."""
    r = rng('jet')
    L = 4.0
    y = cnoise(r, L, 55, 520) * 0.5 * wobble(r, L, (0.75, 2.5, 5.25), 0.25) + cnoise(r, L, 500, 2600) * 0.24 * wobble(r, L, (1.5, 3.75), 0.3)
    y += cnoise(r, L, 2600, 7500) * 0.06
    y += sum(tone(L, f) * a for f, a in ((1870, .055), (2805, .035), (3740, .02), (624, .05))) * wobble(r, L, (0.5, 2.0), 0.15)
    export('jet_loop', audible(np.tanh(y * 1.2), 45, 1.4), vol=0.85, loop=True, kbps=96, ref=55, max=2200, prio=8)

    r = rng('burner')
    y = cnoise(r, L, 28, 190) * 0.6 * wobble(r, L, (6, 11, 17), 0.35) + cnoise(r, L, 190, 1100) * 0.28 * wobble(r, L, (9, 23), 0.45)
    for _ in range(int(L * 75)):  # zerrissene Druckstoesse
        m = n_of(r.uniform(0.004, 0.02))
        c = fft_shape(noise(m, r), band_resp(160, 2400)) * expdec(m, m / SR * 0.6)
        add_wrap(y, c, r.uniform(0, L), min(2.2, r.pareto(2.0) * 0.5))
    export('jet_burner_loop', audible(np.tanh(y * 2.0), 40, 1.8), vol=0.9, loop=True, kbps=96, ref=50, max=2000, prio=8)

    r = rng('bomb')
    n = n_of(2.0)
    t = np.arange(n) / SR
    f = 1900 * np.exp(-t * 0.55)
    env = np.minimum(1, t / 0.5) * (0.3 + 0.7 * t / 2.0) * np.clip((2.0 - t) / 0.08, 0, 1)
    y = (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.25 * np.sin(2 * np.pi * np.cumsum(f * 2.02) / SR)) * env
    y += fft_shape(noise(n, r), band_resp(500, 3000)) * env * 0.5
    export('bomb_fall', y, vol=0.6, loop=False, ref=40, max=600, prio=8)


def alerts():
    L = 0.5
    t = t_loop(L)
    gate = sum(np.clip((t - a) / 0.004, 0, 1) * np.clip((a + 0.11 - t) / 0.004, 0, 1) for a in (0.01, 0.17))
    y = (tone(L, 1860) + 0.35 * tone(L, 3720) + 0.25 * tone(L, 1240)) * gate
    export('warn_missile_loop', y, vol=0.5, loop=True, bus='ui', prio=10)

    y = np.zeros(n_of(1.0))
    for at, a, f in ((0.02, 1.0, 68), (0.24, 0.7, 82)):
        tt = np.arange(n_of(0.3)) / SR
        beat = np.sin(2 * np.pi * np.cumsum(f * (1 + np.exp(-tt / 0.02))) / SR) * np.exp(-tt / 0.06) * np.minimum(1, tt / 0.008)
        add_wrap(y, np.tanh(beat * 4.5), at, a)  # Obertoene fuer kleine Lautsprecher
    export('low_health_loop', y, vol=0.75, loop=True, bus='ui', prio=10)

    r = rng('repair')
    L = 2.0
    y = cnoise(r, L, 2500, 9000) * 0.09 * wobble(r, L, (7, 13, 23), 0.7)
    y += sum(tone(L, 100 * h) / h for h in (1, 2, 3, 5, 7)) * 0.07 * wobble(r, L, (11, 17), 0.5)
    for _ in range(140):
        m = n_of(r.uniform(0.001, 0.006))
        add_wrap(y, noise(m, r) * expdec(m, m / SR), r.uniform(0, L), r.uniform(0.15, 0.8))
    export('repair_loop', np.tanh(y * 1.4), vol=0.45, loop=True, ref=5, max=80, prio=5)


if __name__ == '__main__':
    engines()
    rotors()
    tracks()
    ambience()
    alerts()
    jets()
