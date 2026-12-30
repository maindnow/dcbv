"""'Nachtfahrt Naruun' (Oase 77): eigener Desert Funk in g, 102 BPM, 44 Takte."""
from dsp import export_music, add, bp, noise, n_of, adsr, shaper
from instruments import Song, amp, wah, echo, epiano, line, midi, hz, tremolo

s = Song('nachtfahrt', 102, 44, tail=3.5, swing=0.14)

GM9, C9 = ['A#3', 'D4', 'F4', 'A4'], ['A#3', 'D4', 'E4', 'G4']
B_CH = [('D#2', ['G3', 'A#3', 'D4']), ('D2', ['F3', 'A3', 'C4']), ('C2', ['D#3', 'G3', 'A#3']), ('D2', ['F#3', 'C4', 'D#4'])] * 2
T1 = ('-:.5 D4:.5 G4:.75 A4:.25 A#4:1 A4:.5 G4:.5 | D5:1.5 C5:.25 A#4:.25 A4:2 | -:.5 E4:.5 G4:.75 A#4:.25 C5:1 D5:.5 C5:.5 | E5:1.5 D5:.5 G4:2')
T2 = ('F5:1 D5:.5 A#4:.5 C5:.75 A#4:.25 G4:1 | A4:.75 A#4:.25 C5:.5 D5:.5 F5:2 | E5:.5 D5:.5 C5:.5 A#4:.5 C5:1 E4:1 | G4:3 -:1')

# Basslaeufe: (beat, halbtoene ueber Grundton, dauer, art)  art: t=Daumen p=Pop g=Geist
GROOVE_A = [(0, 0, .4, 't'), (.75, 0, .2, 'g'), (1, 12, .25, 'p'), (1.75, 10, .2, 't'), (2.25, 0, .3, 't'), (2.5, 3, .25, 't'), (2.75, 5, .25, 't'), (3.5, 12, .2, 'p'), (3.75, 10, .2, 'p')]
GROOVE_B = [(0, 0, .4, 't'), (.75, 12, .2, 'p'), (1.25, 7, .25, 't'), (1.5, 10, .2, 't'), (2, 12, .2, 'p'), (2.25, 0, .25, 'g'), (2.75, 7, .25, 't'), (3, 5, .25, 't'), (3.25, 3, .25, 't'), (3.5, 2, .4, 't')]
BUSY = [(0, 0, .25, 't'), (.25, 0, .2, 'g'), (.5, 12, .2, 'p'), (1, 10, .2, 'p'), (1.25, 7, .2, 't'), (1.5, 5, .2, 't'), (1.75, 3, .2, 't'), (2, 0, .4, 't'), (2.5, 12, .15, 'p'), (2.75, 15, .2, 'p'), (3, 12, .2, 'p'), (3.25, 10, .2, 't'), (3.5, 7, .2, 't'), (3.75, 6, .2, 't')]


def slap(bar, root, groove, vel=1.0):
    r = midi(root)
    for beat, semi, d, art in groove:
        m = r + semi
        if art == 'g':
            s.pluck('slap', m, bar, beat, 0.08, vel * 0.55, t60=0.15, bright=0.7, pick=0.1)
        else:
            s.pluck('slap', m, bar, beat, d, vel * (1.0 if art == 't' else 0.85), t60=2.2 if art == 't' else 0.9,
                    bright=0.62 if art == 't' else 0.95, pick=0.3 if art == 't' else 0.08, release=0.025)
            if art == 'p':
                click = bp(noise(n_of(0.014), s.r), 2000, 7000) * adsr(n_of(0.014), 0.0005, 0.008)
                s.put('click', click, s.t(bar, beat), vel * 0.8)
        if art == 't':
            s.put('sub', __import__('numpy').sin(6.2832 * hz(m) * __import__('numpy').arange(n_of(d * s.spb)) / 44100) * adsr(n_of(d * s.spb), .008, .05), s.t(bar, beat), vel * 0.5)


def chick(bar, chord, vel=1.0):
    """Wah-Gitarre: Sechzehntel, teils abgedaempft."""
    notes = [midi(n) for n in chord]
    pat = 'x.Xx..X.x.Xxx.X.'
    for i, c in enumerate(pat):
        muted = c == '.'
        if muted and s.r.random() < 0.25:
            continue
        s.strum('wah', notes[-3:], bar, i / 4, 0.12 if muted else 0.24, vel * (0.45 if muted else 1.0 if c == 'X' else 0.75),
                up=i % 2 == 1, spread=0.006, t60=0.08 if muted else 0.9, bright=0.75, release=0.02)


def melody(text, bar, vel=1.0, track='oud'):
    for at, d, m in line(text):
        s.pluck(track, m, bar, at, d, vel, t60=3.0, pick=0.11, bright=0.62, vib=0.22, bend=0.5 if d >= 1.0 else 0, bend_time=0.09)
        if d >= 1.5:  # Anschlagsverzierung: Wechselschlag auf langen Toenen
            for k in (1, 2):
                s.pluck(track, m, bar, at + k * 0.125, 0.125, vel * 0.35, t60=0.8, pick=0.11)


def perc(bar, full=True, vel=1.0):
    for i in range(16):
        s.hit('shaker', bar, i / 4, vel * (1.0 if i % 4 == 2 else 0.45 if i % 2 else 0.65))
    for beat, kind, v in ((0.75, 'conga', .6), (1.5, 'slap', .8), (1.75, 'conga', .55), (2.75, 'congalow', .7), (3.25, 'conga', .8), (3.5, 'congalow', .9)):
        s.hit(kind, bar, beat, v * vel)
    for beat, kind, v in ((0, 'darbuka', .8), (0.5, 'tek', .45), (1.25, 'tek', .7), (2, 'darbuka', .65), (2.5, 'darbuka', .5), (3, 'tek', .75), (3.75, 'tek', .4)):
        s.hit(kind, bar, beat, v * vel)
    if full:
        for beat, v in ((0, 1.0), (0.75, .55), (2.25, .8), (2.5, .6)):
            s.hit('kick', bar, beat, v)
        s.hit('snare', bar, 1, .9)
        s.hit('snare', bar, 3, .95)
        for beat in (1.75, 2.25, 3.75):
            s.hit('snare', bar, beat, .18)
        for i in range(8):
            s.hit('hat', bar, i / 2, .7 if i % 2 == 0 else .45)


def a_part(bar0, bars, wah_on=True):
    for i in range(bars):
        bar = bar0 + i
        c = i % 4 >= 2
        slap(bar, 'C2' if c else 'G1', GROOVE_B if i % 2 else GROOVE_A)
        if wah_on:
            chick(bar, C9 if c else GM9)
        perc(bar)


# Intro 0-3
for bar in range(4):
    perc(bar, full=False, vel=0.6 + 0.1 * bar)
    if bar >= 2:
        slap(bar, 'G1', GROOVE_A, 0.85)
for i in range(8):
    s.hit('snare', 3, 2 + i / 4, 0.3 + 0.08 * i)
s.pluck('oud', midi('G3'), 0, 0, 6, 0.7, t60=6, pick=0.1)
melody('-:2 D4:.5 F4:.5 G4:3', 1, 0.7)
# A 4-11
a_part(4, 8)
# Thema 12-19
a_part(12, 8)
melody(T1, 12)
melody(T2, 16)
# Gegenteil 20-27: ruhig, weite Akkorde
for i, (root, ch) in enumerate(B_CH):
    bar = 20 + i
    for n in ch:
        s.put('keys', epiano(hz(midi(n) + 12), 3.6 * s.spb, s.r), s.t(bar), 0.55)
    r = midi(root)
    for beat, m, d in ((0, r, 2.2), (2.5, r + 7, .7), (3.25, r + 12, .7)):
        s.pluck('slap', m if m >= 31 else m + 12, bar, beat, d, 0.75, t60=3, bright=0.3, pick=0.3)
    for k in range(8):
        s.hit('shaker', bar, k / 2, 0.6 if k % 2 else 0.35)
    s.hit('frame', bar, 0, 0.55)
    s.hit('conga', bar, 2.5, 0.4)
    s.hit('tek', bar, 3.5, 0.35)
melody('G5:2 F5:1 D5:1 | C5:3 A4:1 | A#4:1.5 C5:.5 D5:2 | D#5:2 D5:1 C5:1 | A#5:2 A5:1 F5:1 | E5:3 -:1 | D#5:1.5 D5:.5 C5:2 | A4:1 C5:1 D#5:1 F#5:1', 20, 0.85, 'lead')
# Break 28-31: Bass-Solo
for bar in range(28, 32):
    perc(bar, full=False)
    slap(bar, 'G1', BUSY if bar % 2 == 0 else GROOVE_B, 1.15)
    s.hit('kick', bar, 0, .9)
    s.hit('kick', bar, 2.5, .6)
for i in range(16):
    s.hit('snare' if i % 3 else 'tom2', 31, i / 4, 0.3 + 0.045 * i)
# A' 32-39
a_part(32, 8)
melody(T1, 32)
melody('G5:.25 A#5:.25 A5:.25 G5:.25 F5:.5 D5:.5 F5:.75 G5:.25 D5:1 | A#4:.25 C5:.25 D5:.5 F5:.25 D5:.25 C5:.5 A#4:.5 G4:1.5 | '
       'C5:.5 E5:.5 G5:.5 A#5:.5 A5:1 G5:.5 E5:.5 | G5:.75 E5:.75 D5:.5 C5:.5 A#4:.5 G4:1', 36, 1.0, 'lead')
s.hit('crash', 4, 0, .7)
s.hit('crash', 32, 0, .8)
# Schluss 40-43
for bar in (40, 41):
    slap(bar, 'G1', GROOVE_A)
    chick(bar, GM9)
    perc(bar)
melody('D5:1 F5:1 A5:2 | A#5:.5 A5:.5 F5:.5 D5:.5 C5:.5 A#4:.5 A4:.5 F4:.5', 40, 0.9)
for bar, beat in ((42, 0), (42, 1.5), (42, 3)):
    s.strum('wah', [midi(n) for n in GM9], bar, beat, 0.5, 1.1)
    s.pluck('slap', midi('G1'), bar, beat, 0.5, 1.1, t60=1.5, bright=0.7)
    s.hit('kick', bar, beat, 1.0)
    s.hit('crash' if beat == 3 else 'snare', bar, beat, .9)
melody('G4:4', 43, 0.6)
s.hit('frame', 43, 0, .8)
for k in range(8):
    s.hit('shaker', 43, k / 2, 0.5 - k * 0.04)

s.bus(amp(wah(s.track('wah'), 0.0, s.bpm / 60), 1.4, top=5200), 0.21, -0.45, 0.1)
s.bus(echo(amp(s.track('oud'), 1.1, top=5200, mid=2000), 3 * s.spb / 4, 0.35, 0.22), 0.3, 0, 0.16)
s.bus(echo(amp(s.track('lead'), 2.4, top=4800), s.spb, 0.35, 0.22), 0.25, 0.1, 0.2)
s.bus(tremolo(s.track('keys'), 4.5, 0.3), 0.2, 0.25, 0.25)
s.bus(amp(s.track('slap'), 1.3, top=4500, mid=1900, tight=35), 0.31, 0, 0.02)
s.bus(s.track('sub'), 0.14, 0, 0.0)
s.bus(s.track('click'), 0.09, 0.05, 0.05)

export_music('music_nachtfahrt', s.render(wet=0.18), loop=True, vol=0.8, radio=True, order=3,
             title='Nachtfahrt Naruun', artist='Oase 77')
