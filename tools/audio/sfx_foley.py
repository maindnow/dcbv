"""Schritte, Einschlaege, Kugeln, Oberflaeche, Signale, Fahrzeug-Kleinkram."""
import numpy as np
from dsp import SR, add, adsr, bp, expdec, export, hp, lp, make_ir, modes, n_of, noise, reverb, rng
from sfx_weapons import clack, decay_noise, scrape, seq, sweep_sine


def grains(r, dur, count, lo, hi, t60=0.008, shape=1.6):
    y = np.zeros(n_of(dur))
    for _ in range(count):
        at = r.beta(1.3, shape * 2) * (dur - 0.03)
        add(y, decay_noise(r, 0.025, r.uniform(t60 * .5, t60 * 1.8), lo * r.uniform(.8, 1.3), hi * r.uniform(.7, 1.1)), at, r.uniform(.2, 1))
    return y


def thud(f, t=0.1):
    return sweep_sine(t, f * 2.2, f, 0.01, t * 0.7)


def water_splash(r, dur, big):
    y = seq(dur, (decay_noise(r, dur, dur * .45, 400, 6000, .012), 0, 1.6), (thud(90, .2), 0, .5 * big))
    for _ in range(int(30 * big) + 12):
        d = r.uniform(.012, .04)
        t = np.arange(n_of(d)) / SR
        f = r.uniform(500, 2400)
        add(y, np.sin(2 * np.pi * f * (t + .4 * t * t / d)) * np.sin(np.pi * t / d), r.beta(1.4, 3) * (dur - .06), r.uniform(.05, .3))
    return y


def step(kind, r):
    if kind == 'sand':
        return seq(0.34, (grains(r, .2, 70, 900, 5200), .002, .8), (decay_noise(r, .14, .09, 120, 900, .006), 0, 1.1), (thud(75, .09), 0, .4), (grains(r, .14, 30, 1500, 6500), .1, .3))
    if kind == 'stone':
        return seq(0.3, (decay_noise(r, .05, .018, 700, 7000, .0006), 0, 1.8), (thud(120, .07), 0, .8), (clack(r, r.uniform(1500, 2100), .06, .3, .02), .001, .22), (grains(r, .12, 16, 2000, 8000, .004), .03, .4))
    if kind == 'metal':
        f = r.uniform(250, 330)
        ring = modes([f, f * 2.32, f * 3.85, f * 5.9, f * 8.4], [.28, .2, .14, .09, .05], [1, .8, .6, .4, .25], .34, r)
        return seq(0.36, (ring, 0, .45), (thud(105, .08), 0, .8), (decay_noise(r, .03, .012, 1800, 9000), 0, 1.0))
    return water_splash(r, 0.42, 0.5)


def steps():
    for kind, vol in (('sand', .42), ('stone', .45), ('metal', .42), ('water', .45)):
        export(f'step_{kind}', [step(kind, rng(f'step{kind}{i}')) for i in range(4)], vol=vol, ref=3, max=45, prio=2)
    r = rng('jump')
    export('jump', [seq(.3, (scrape(r, .17, 300, 3000), 0, .6), (grains(r, .12, 25, 1000, 5000), 0, .4), (thud(95, .1), .01, .4)) for _ in range(2)], vol=.45, ref=3, max=45)
    export('land', [seq(.5, (thud(62, .2), 0, 1), (grains(r, .28, 90, 700, 4800), .004, .7), (decay_noise(r, .2, .12, 100, 700, .002), 0, 1.4), (clack(r, 1400), .06, .15), (scrape(r, .2, 300, 2500), .1, .25)) for _ in range(3)], vol=.6, ref=4, max=60)


def impacts():
    out = {k: [] for k in ('sand', 'stone', 'metal', 'flesh')}
    for i in range(4):
        r = rng(f'impact{i}')
        out['sand'].append(seq(.45, (decay_noise(r, .12, .06, 200, 2600, .0008), 0, 2.2), (thud(110, .08), 0, .8), (grains(r, .32, 90, 1500, 7500, .005, 2.2), .02, .55)))
        out['stone'].append(seq(.5, (decay_noise(r, .03, .012, 1500), 0, 3.0), (thud(190, .06), 0, .8), (clack(r, r.uniform(1800, 2800), .08, .5, .025), 0, .4), (grains(r, .36, 40, 2000, 9000, .006, 2), .03, .7)))
        f = r.uniform(700, 1200)
        ring = modes([f, f * 1.83, f * 2.9, f * 4.45, f * 6.2], [.45, .3, .22, .14, .08], [1, .7, .6, .35, .25], .55, r, .0003)
        out['metal'].append(seq(.55, (decay_noise(r, .02, .008, 2500), 0, 2.5), (ring, 0, .55), (thud(160, .06), 0, .6)))
        out['flesh'].append(seq(.3, (decay_noise(r, .12, .05, 90, 1100, .0012), 0, 2.4), (thud(78, .12), 0, 1.0), (decay_noise(r, .05, .025, 1200, 4000, .002), .008, .5)))
    for k, v in out.items():
        export(f'impact_{k}', v, vol={'sand': .55, 'stone': .6, 'metal': .6, 'flesh': .65}[k], ref=5, max=160, prio=3)

    ric, whiz, crack = [], [], []
    for i in range(4):
        r = rng(f'ric{i}')
        dur = r.uniform(.55, .8)
        t = np.arange(n_of(dur)) / SR
        f = r.uniform(1100, 1900) + r.uniform(2000, 2800) * np.exp(-t / .1) * (1 + .03 * np.sin(2 * np.pi * r.uniform(30, 55) * t))
        ph = 2 * np.pi * np.cumsum(f) / SR
        y = (np.sin(ph) + .3 * np.sin(2.01 * ph)) * np.exp(-t / (dur * .27)) * np.minimum(1, t / .004)
        add(y, decay_noise(r, .03, .012, 2000), 0, 2.2)
        ric.append(y + bp(noise(len(t), r), 1500, 6000) * np.exp(-t / .12) * .5)
    for i in range(4):
        r = rng(f'whiz{i}')
        t = np.arange(n_of(.34)) / SR
        c = .13
        f = 2600 - 1700 / (1 + np.exp(-(t - c) / .018))
        env = 1 / (1 + ((t - c) / .028) ** 2) * adsr(len(t), .02, .08)
        y = np.sin(2 * np.pi * np.cumsum(f * .7) / SR) * .25 + bp(noise(len(t), r), 700, 5000) * np.sin(2 * np.pi * np.cumsum(f) / SR) * 3
        whiz.append(y * env)
    for i in range(4):
        r = rng(f'crack{i}')
        y = np.zeros(n_of(.35))
        m = n_of(.0009)
        y[:m] = np.linspace(1, -1, m)
        add(y, decay_noise(r, .03, .009, 1800), 0, 1.6)
        add(y, decay_noise(r, .3, .2, 500, 4500, .012), .004, .28)
        crack.append(y)
    export('ricochet', ric, vol=.45, ref=8, max=220, prio=3)
    export('bullet_whiz', whiz, vol=.55, ref=3, max=40, prio=5)
    export('bullet_crack', crack, vol=.6, ref=4, max=60, prio=6)


def note(f, dur, t60, harm=((1, 1), (2, .35), (3, .12))):
    t = np.arange(n_of(dur)) / SR
    return sum(a * np.sin(2 * np.pi * f * h * t) for h, a in harm) * expdec(len(t), t60) * adsr(len(t), .004, .02)


def chime(name, seq_, dur, t60, wet=.25, harm=((1, 1), (2, .3), (3, .1))):
    y = seq(dur, *((note(f, dur - at, t60, harm), at, g) for f, at, g in seq_))
    return reverb(y, make_ir(name, .8, .008, 7000), wet).mean(axis=1)


def signals():
    r = rng('signals')
    export('ui_hover', note(1650, .05, .03, ((1, 1), (2.7, .2))), vol=.18, bus='ui', peak=-4)
    export('ui_click', seq(.1, (note(940, .07, .05), 0, 1), (clack(r, 2700, .04, .3, .012), 0, .3)), vol=.35, bus='ui')
    export('ui_back', seq(.16, (note(700, .08, .06), 0, 1), (note(470, .1, .08), .05, .9)), vol=.35, bus='ui')
    export('ui_deploy', seq(.9, (thud(55, .45), 0, 1.4), (decay_noise(r, .5, .35, 80, 900, .004), 0, .7), (clack(r, 1200, .15, .4, .08), .02, .35), (note(196, .7, .6), .05, .35), (note(293.7, .65, .55), .13, .3)), vol=.6, bus='ui')
    export('hitmarker', seq(.07, (decay_noise(r, .02, .008, 2500, 9000), 0, 1.6), (note(2100, .05, .025, ((1, 1),)), 0, .6)), vol=.4, bus='ui', prio=9)
    export('kill_confirm', chime('kill', ((880, 0, 1), (1318.5, .07, 1)), .55, .3), vol=.45, bus='ui', prio=9)
    export('headshot', seq(.5, (modes([2490, 3720, 5630, 7450], [.35, .22, .12, .07], [1, .65, .4, .25], .45, r, .0002), 0, .6), (decay_noise(r, .02, .007, 3000), 0, 1.5), (thud(220, .05), 0, .5)), vol=.5, bus='ui', prio=9)
    horn = ((1, 1), (2, .55), (3, .35), (4, .18), (5, .08))
    for name, notes in (('flag_capture', ((392, 0, .8), (493.9, .14, .85), (587.3, .28, .9), (784, .44, 1))), ('flag_lost', ((440, 0, 1), (349.2, .2, .95), (293.7, .42, .9), (220, .66, 1)))):
        y = chime(name, notes, 1.6, .9, .35, horn)
        add(y, thud(70, .4), notes[-1][1], 1.2)
        export(name, y, vol=.55, bus='ui', prio=9)
    export('lock_tone', seq(1.0, *((note(1400 if k < 4 else 1900, .09 if k < 4 else .45, 2.0), k * .12, 1) for k in range(5))), vol=.35, bus='ui', prio=9)
    hiss = bp(noise(n_of(.16), r), 500, 3400) * adsr(n_of(.16), .002, .03)
    export('radio_squelch', seq(.2, (np.tanh(hiss * 3), 0, .6), (clack(r, 2200, .02, .5, .008), 0, .7), (clack(r, 1700, .02, .5, .008), .15, .6)), vol=.4, bus='voice', prio=8)
    t = np.arange(n_of(.42)) / SR
    tun = bp(noise(len(t), r), 700, 4200) * 1.6 + np.sin(2 * np.pi * np.cumsum(900 + 1500 * np.sin(2 * np.pi * 3.4 * t)) / SR) * .25
    export('radio_switch', seq(.55, (clack(r, 1800, .05, .5), 0, .8), (tun * adsr(len(t), .01, .06), .03, .45), (clack(r, 1400, .05, .4), .46, .5)), vol=.4, bus='ui', prio=8)


def vehicle_bits():
    r = rng('vehicle')
    export('hook_attach', seq(.9, (clack(r, 640, .3, .5, .2), 0, 1), (thud(85, .18), 0, .9), (clack(r, 910, .25, .3, .15), .11, .7), (scrape(r, .4, 200, 1800), .15, .3), (modes([310, 705, 1190], [.5, .35, .2], [1, .6, .4], .6, r), .2, .3)), vol=.75, ref=8, max=200, prio=6)
    export('hook_release', seq(.6, (clack(r, 1100, .15, .5, .08), 0, 1), (scrape(r, .18, 700, 4500), .03, .5), (clack(r, 560, .25, .3, .18), .12, .65), (thud(100, .12), .12, .5)), vol=.65, ref=8, max=200, prio=6)
    export('vehicle_enter', seq(.8, (scrape(r, .28, 250, 2200), 0, .6), (thud(95, .14), .2, .8), (clack(r, 480, .25, .35, .14), .22, .5), (clack(r, 1500), .46, .35), (scrape(r, .15, 500, 3000), .5, .3)), vol=.55, ref=5, max=60, prio=4)
    export('vehicle_exit', seq(.65, (clack(r, 1400), 0, .4), (scrape(r, .22, 300, 2500), .04, .55), (clack(r, 440, .22, .3, .12), .2, .4), (thud(70, .18), .36, .9), (grains(r, .2, 40, 800, 4500), .37, .5)), vol=.55, ref=5, max=60, prio=4)
    ms = []
    for i in range(3):
        rr = rng(f'stress{i}')
        t = np.arange(n_of(rr.uniform(.8, 1.2))) / SR
        rate = 38 + 30 * np.sin(2 * np.pi * rr.uniform(.5, 1.2) * t + rr.uniform(0, 3))
        ph = np.cumsum(rate) / SR
        ex = np.where(np.diff(np.floor(ph), prepend=0) > 0, rr.uniform(.4, 1, len(t)), 0)
        y = np.zeros(len(t))
        imp = modes([rr.uniform(230, 320), 610, 1070, 1730], [.12, .09, .06, .03], [1, .8, .55, .35], .16, rr)
        y = np.convolve(ex, imp)[:len(t)] * np.sin(np.pi * t / t[-1]) ** .7
        ms.append(np.tanh(y / np.abs(y).max() * 1.8))
    export('metal_stress', ms, vol=.55, ref=8, max=150, prio=3)
    export('splash', [water_splash(rng(f'splash{i}'), 1.0, 1.6) for i in range(3)], vol=.65, ref=8, max=200, prio=4)
    heal = chime('heal', ((523.3, 0, .7), (659.3, .11, .7), (987.8, .24, .8)), 1.0, .6, .4, ((1, 1), (2, .15)))
    add(heal, scrape(r, .2, 1500, 6000), 0, .18)
    export('heal', heal, vol=.4, ref=4, max=50, prio=5)


if __name__ == '__main__':
    steps()
    impacts()
    signals()
    vehicle_bits()
