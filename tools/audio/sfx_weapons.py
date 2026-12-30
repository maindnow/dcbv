"""Schuesse, Explosionen, Nachladen. Schichten: Transient, Koerper, Mechanik, Wuestenraum."""
import numpy as np
from dsp import (SR, add, adsr, bp, expdec, export, hp, lp, modes, n_of, noise, rng, t_of)


def sweep_sine(dur, f0, f1, tau, t60):
    t = t_of(dur)
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * expdec(len(t), t60)


def decay_noise(r, dur, t60, lo=None, hi=None, att=0.0002):
    n = n_of(dur)
    x = noise(n, r)
    if lo:
        x = hp(x, lo)
    if hi:
        x = lp(x, hi)
    x *= expdec(n, t60)
    na = max(1, n_of(att))
    x[:na] *= np.linspace(0, 1, na)
    return x


def clack(r, base, dur=0.08, noisy=0.6, t60=0.035):
    f = [base * m * r.uniform(0.96, 1.04) for m in (1, 1.73, 2.41, 3.9)]
    y = modes(f, [t60, t60 * .8, t60 * .6, t60 * .4], [1, .7, .5, .35], dur, r, 0.0003)
    y += noisy * decay_noise(r, dur, 0.012, 1500, 9000) * 3
    return y


def echoes(y, src, r, taps):
    for at, g, f in taps:
        add(y, lp(src, f), at * r.uniform(0.92, 1.08), g)


def shot(r, dur, f0, thump, body_t, body_lp, bark=(500, 2600), crack=1.0, mech=None,
         tail_t=0.7, tail=0.3, drive=2.2, boom=1.0):
    n = n_of(dur)
    core = np.zeros(n)
    add(core, decay_noise(r, 0.05, 0.014, 900), 0, 3.2 * crack)
    add(core, decay_noise(r, 0.012, 0.004), 0, 3.0 * crack)
    add(core, decay_noise(r, body_t * 1.6, body_t, 45, body_lp, 0.001), 0.0004, 3.0)
    add(core, decay_noise(r, 0.16, 0.085, bark[0], bark[1]), 0.001, 2.0)
    add(core, sweep_sine(thump * 1.5, f0 * 3.2, f0, 0.018, thump), 0, 1.5 * boom)
    core = np.tanh(core * drive / (np.abs(core).max() + 1e-9) * 1.6)
    y = core.copy()
    # Raum der offenen Wueste: diffuser Nachhall und wenige ferne Rueckwuerfe
    roll = decay_noise(r, dur - 0.01, tail_t, 70, 2400, 0.03)
    roll = roll * 0.55 + lp(roll, 500) * 1.4
    add(y, roll, 0.008, tail)
    echoes(y, core[:n_of(min(0.2, dur))], r, ((0.19, 0.11, 2200), (0.34, 0.07, 1500), (0.58, 0.045, 900)))
    if mech:
        add(y, clack(r, mech[0]), mech[1] * r.uniform(0.9, 1.1), 0.07)
        add(y, clack(r, mech[0] * 0.8), mech[1] * 1.7, 0.045)
    return y


SHOTS = {
    # name: (vol, ref, far, parameter)
    'shot_sperling': (0.62, 14, 'light', dict(dur=0.9, f0=105, thump=0.11, body_t=0.11, body_lp=5200, mech=(2100, 0.045), tail_t=0.55, tail=0.22)),
    'shot_basalt': (0.8, 18, 'heavy', dict(dur=1.4, f0=72, thump=0.24, body_t=0.2, body_lp=4200, bark=(350, 2000), tail_t=1.0, tail=0.34, drive=2.6, boom=1.4)),
    'shot_falke': (0.75, 18, 'light', dict(dur=1.1, f0=92, thump=0.13, body_t=0.12, body_lp=6500, bark=(700, 3400), mech=(2600, 0.035), tail_t=0.75, tail=0.28)),
    'shot_amboss': (0.8, 20, 'light', dict(dur=1.0, f0=76, thump=0.17, body_t=0.15, body_lp=4800, bark=(420, 2300), mech=(1500, 0.04), tail_t=0.7, tail=0.3, boom=1.3)),
    'shot_lanze': (0.95, 26, 'heavy', dict(dur=2.3, f0=62, thump=0.34, body_t=0.24, body_lp=7000, bark=(600, 3800), crack=1.4, tail_t=1.9, tail=0.5, drive=2.8, boom=1.4)),
    'shot_brecher': (0.92, 20, 'heavy', dict(dur=1.4, f0=60, thump=0.32, body_t=0.3, body_lp=3600, bark=(260, 1800), mech=(1100, 0.11), tail_t=0.95, tail=0.36, drive=3.0, boom=1.6)),
    'shot_mg50': (0.9, 24, 'heavy', dict(dur=1.1, f0=55, thump=0.28, body_t=0.2, body_lp=3800, bark=(250, 1700), mech=(900, 0.05), tail_t=0.8, tail=0.34, drive=3.0, boom=1.7)),
    'shot_mgtuer': (0.72, 20, 'light', dict(dur=0.75, f0=98, thump=0.1, body_t=0.09, body_lp=5600, bark=(600, 3000), mech=(1900, 0.028), tail_t=0.5, tail=0.24)),
    'shot_bugkanone': (0.92, 26, 'heavy', dict(dur=1.0, f0=48, thump=0.26, body_t=0.2, body_lp=3000, bark=(200, 1400), mech=(700, 0.06), tail_t=0.75, tail=0.32, drive=3.4, boom=1.9)),
    'shot_kanone': (1.0, 40, 'heavy', dict(dur=3.2, f0=34, thump=1.1, body_t=0.6, body_lp=3200, bark=(150, 1200), crack=1.2, mech=(520, 0.45), tail_t=2.6, tail=0.6, drive=3.4, boom=2.2)),
}


def rocket(r, dur, f0, whoosh_t, boom):
    y = shot(r, dur, f0, 0.3, 0.16, 2400, (200, 1200), crack=0.5, tail_t=0.8, tail=0.2, boom=boom)
    n = len(y)
    t = np.arange(n) / SR
    w = bp(noise(n, r), 500, 5500) * 2.5 + lp(noise(n, r), 700) * 2
    w *= np.minimum(1, t / 0.05) * np.exp(-6.91 * t / whoosh_t) * (1 + 0.35 * np.sin(2 * np.pi * 31 * t))
    y += np.tanh(w) * 0.75
    return y


def shots():
    for name, (vol, ref, far, p) in SHOTS.items():
        v = [shot(rng(f'{name}{i}'), **p) for i in range(3)]
        export(name, v, vol=vol, kbps=128, peak=-1.5, ref=ref, far=f'shot_far_{far}', prio=6)
    export('shot_donner', [rocket(rng(f'donner{i}'), 1.9, 52, 1.5, 1.6) for i in range(3)], vol=0.95, kbps=128, ref=28, far='shot_far_heavy', prio=7)
    export('shot_rakete', [rocket(rng(f'rakete{i}'), 1.6, 70, 1.3, 1.0) for i in range(3)], vol=0.85, kbps=128, ref=24, far='shot_far_heavy', prio=6)

    for name, lpf, t60, dur, f0, att in (('shot_far_light', 1100, 1.1, 1.6, 80, 0.006), ('shot_far_heavy', 650, 2.2, 3.0, 46, 0.012)):
        v = []
        for i in range(3):
            r = rng(f'{name}{i}')
            y = np.zeros(n_of(dur))
            add(y, decay_noise(r, 0.2, 0.12, 120, lpf * 2.2, 0.0015), 0, 3)
            add(y, sweep_sine(0.6, f0 * 2, f0, 0.03, 0.35), 0, 0.8)
            add(y, decay_noise(r, dur, t60, 50, lpf, att), 0.004, 1.6)
            echoes(y, y[:n_of(0.25)].copy(), r, ((0.16, 0.4, lpf), (0.37, 0.28, lpf * 0.7), (0.71, 0.16, lpf * 0.5)))
            v.append(np.tanh(y * 1.2 / np.abs(y).max() * 1.4))
        export(name, v, vol=0.62 if 'light' in name else 0.85, kbps=96, ref=90, max=1600, prio=4)

    v = []
    for i in range(3):
        r = rng(f'silenced{i}')
        y = np.zeros(n_of(0.45))
        add(y, decay_noise(r, 0.12, 0.07, 350, 3200, 0.0008), 0, 2.6)
        add(y, decay_noise(r, 0.03, 0.01, 2500), 0, 0.9)
        add(y, sweep_sine(0.1, 320, 110, 0.012, 0.06), 0, 0.6)
        add(y, clack(r, 2300), 0.034, 0.22)
        add(y, decay_noise(r, 0.4, 0.3, 200, 1800, 0.02), 0.01, 0.2)
        v.append(np.tanh(y * 1.3))
    export('shot_silenced', v, vol=0.42, kbps=128, ref=5, max=220, prio=5)


def explosion(r, dur, sub_f, sub_t, body_t, debris, crack=1.0, lpf=3500):
    n = n_of(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    add(y, decay_noise(r, 0.08, 0.03, 500), 0, 3.5 * crack)
    add(y, sweep_sine(dur, sub_f * 3, sub_f, 0.06, sub_t), 0, 2.0)
    body = noise(n, r) * np.minimum(1, t / 0.004)
    hi = lp(body, lpf) * expdec(n, body_t * 0.45)
    lo = lp(body, 320, 4) * expdec(n, body_t * 1.5)
    add(y, hi * 3 + lo * 5, 0.001)
    y = np.tanh(y * 1.5 / np.abs(y).max() * 1.9)
    for _ in range(debris):
        at = 0.08 + r.beta(1.4, 3.2) * (dur - 0.3)
        c = decay_noise(r, 0.04, r.uniform(0.008, 0.03), r.uniform(600, 3000), r.uniform(4000, 11000))
        add(y, c, at, r.uniform(0.08, 0.45) * np.exp(-at * 1.4))
    echoes(y, y[:n_of(0.5)].copy(), r, ((0.33, 0.14, 900), (0.67, 0.09, 600)))
    return y


def explosions():
    export('explosion_big', [explosion(rng(f'eb{i}'), 3.6, 32, 1.5, 1.5, 90) for i in range(3)], vol=1.0, kbps=128, ref=34, max=1600, prio=9)
    export('explosion_small', [explosion(rng(f'es{i}'), 2.0, 52, 0.6, 0.6, 40) for i in range(3)], vol=0.9, kbps=128, ref=22, max=1100, prio=8)
    v = []
    for i in range(2):
        r = rng(f'ef{i}')
        y = lp(explosion(r, 3.8, 30, 2.0, 2.2, 0, 0.2, 700), 420)
        t = np.arange(len(y)) / SR
        y *= np.minimum(1, 0.25 + t / 0.05) * (1 + 0.3 * np.sin(2 * np.pi * 3.1 * t) * np.exp(-t))
        v.append(y)
    export('explosion_far', v, vol=0.8, kbps=96, ref=250, max=2500, prio=5)


def scrape(r, dur, lo, hi):
    n = n_of(dur)
    t = np.arange(n) / SR
    return bp(noise(n, r), lo, hi) * np.sin(np.pi * t / dur) ** 1.5 * (1 + 0.5 * np.sin(2 * np.pi * 47 * t)) * 2


def seq(dur, *parts):
    y = np.zeros(n_of(dur))
    for x, at, g in parts:
        add(y, x, at, g)
    return y


def handling():
    r = rng('handling')
    thunk = lambda f, t=0.09: sweep_sine(t, f * 2, f, 0.008, t * 0.7)
    export('reload_mag_out', seq(0.42, (clack(r, 1900), 0, .7), (scrape(r, .16, 900, 5000), .03, .5), (thunk(170), .17, .5), (clack(r, 900), .18, .25)), vol=0.55, ref=4, max=60)
    export('reload_mag_in', seq(0.45, (scrape(r, .13, 1200, 6000), 0, .45), (thunk(210), .13, .9), (clack(r, 1300, .1), .132, .9), (clack(r, 2800, .05), .2, .35)), vol=0.65, ref=4, max=60)
    export('reload_bolt', seq(0.55, (clack(r, 1700), 0, .7), (scrape(r, .11, 1500, 7000), .02, .55), (scrape(r, .09, 1100, 5500), .2, .5), (clack(r, 1150, .12), .28, 1), (thunk(190), .28, .5)), vol=0.65, ref=4, max=60)
    export('shell_insert', [seq(0.25, (scrape(r, .07, 700, 3500), 0, .4), (thunk(240, .06), .06, .7), (clack(r, f), .065, .6)) for f in (1400, 1550, 1320)], vol=0.55, ref=4, max=60)
    export('dry_fire', seq(0.12, (clack(r, 3100, .06, .4, .018), 0, 1), (thunk(300, .03), 0, .25)), vol=0.45, ref=3, max=40)
    export('weapon_swap', seq(0.5, (scrape(r, .28, 250, 2600), 0, .7), (clack(r, 1500), .17, .22), (clack(r, 2300), .25, .18), (scrape(r, .16, 400, 3000), .28, .45), (thunk(150), .38, .25)), vol=0.45, ref=4, max=50)
    export('ads_in', seq(0.22, (scrape(r, .17, 300, 2800), 0, .7), (clack(r, 2600, .04, .2), .12, .1)), vol=0.25, ref=3, max=30)
    cas = []
    for i in range(4):
        rr = rng(f'casing{i}')
        f = rr.uniform(3600, 4400)
        ping = lambda g: modes([f, f * 1.51, f * 2.32], [.13 * g, .09 * g, .05 * g], [1, .6, .35], .2, rr)
        a, b = rr.uniform(.09, .14), rr.uniform(.18, .24)
        cas.append(seq(0.5, (ping(1), 0, 1), (ping(.7), a, .55), (ping(.4), b, .28), (ping(.25), b + .05, .14)))
    export('shell_casing', cas, vol=0.28, ref=3, max=30, prio=1)
    export('grenade_pin', seq(0.45, (clack(r, 2500), 0, .7), (scrape(r, .06, 3000, 9000), .02, .5), (modes([3150, 4720, 6900], [.3, .2, .1], [1, .6, .3], .35, r), .07, .55)), vol=0.55, ref=4, max=50)
    gb = []
    for i in range(3):
        rr = rng(f'bounce{i}')
        gb.append(seq(0.3, (thunk(rr.uniform(110, 150), .1), 0, 1), (clack(rr, rr.uniform(800, 1100), .14, .25, .07), 0, .7), (scrape(rr, .1, 500, 3000), .02, .25)))
    export('grenade_bounce', gb, vol=0.65, ref=6, max=120)


if __name__ == '__main__':
    shots()
    explosions()
    handling()
