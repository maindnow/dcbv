"""Menuethema 'Vor dem Konvoi' sowie Sieg und Niederlage (eigene Themen, d-Moll / D-Dur)."""
from dsp import export_music, reverb, make_ir, n_of
from instruments import Song, amp, echo, strings, line, midi, hz

hall = make_ir('hall', 3.2, 0.03, 5000, 150, 14, 0.07)


def bowed(s, track, notes, bar, beats, vel=1.0, attack=0.7, beat=0.0, **kw):
    for n in notes:
        m = midi(n) if isinstance(n, str) else n
        s.put(track, strings(hz(m), beats * s.spb, s.r, attack=attack, **kw), s.t(bar, beat), vel, 0.01)


def solo(s, track, text, bar, vel=1.0):
    for at, d, m in line(text):
        s.pluck(track, m, bar, at, d * 1.05, vel, jitter=0.012, t60=5.5, pick=0.13, bright=0.42 * vel + 0.1,
                release=0.25, vib=0.22, vib_rate=4.8, bend=0.3 if d >= 2.5 else 0)


def menu():
    s = Song('menu', 72, 24, tail=5.0)
    chords = ['Dm', 'Dm', 'Bb', 'C', 'F', 'C', 'Dm', 'Dm', 'Gm', 'Gm', 'Bb', 'C',
              'Dm', 'Bb', 'Gm', 'A', 'Dm', 'C', 'Bb', 'A', 'Dm', 'Dm', 'Dm', 'Dm']
    low = {'Dm': ['D2', 'A2'], 'Bb': ['A#1', 'F2'], 'C': ['C2', 'G2'], 'F': ['F2', 'C3'], 'Gm': ['G1', 'D2'], 'A': ['A1', 'E2']}
    mid = {'Dm': ['F3', 'A3', 'D4'], 'Bb': ['F3', 'A#3', 'D4'], 'C': ['E3', 'G3', 'C4'], 'F': ['F3', 'A3', 'C4'],
           'Gm': ['G3', 'A#3', 'D4'], 'A': ['E3', 'A3', 'C#4']}
    for bar, c in enumerate(chords):
        grow = 0.35 + 0.65 * min(1, bar / 16) if bar < 20 else 0.4
        bowed(s, 'low', low[c], bar, 4.1, grow, attack=1.4 if bar < 4 else 0.5)
        if 4 <= bar < 20:
            bowed(s, 'mid', mid[c], bar, 4.0, 0.35 if bar < 12 else 0.7)
        if 12 <= bar < 20:
            r = midi(low[c][0]) + 12
            for i in range(8):  # ostinate Achtel
                bowed(s, 'ost', [r + (12 if i in (3, 6) else 7 if i % 2 else 0)], bar, 0.34, 0.9 if i % 3 == 0 else 0.55,
                      attack=0.02, beat=i / 2, release=0.12, bright=2600, voices=3)
    # Trommeln wachsen
    for bar in range(2, 22):
        if bar < 8:
            s.hit('frame', bar, 0, 0.3 + 0.05 * bar)
            s.hit('frame', bar, 0.5, 0.18 + 0.03 * bar)
        elif bar < 12:
            for b, v in ((0, .8), (1.5, .45), (2, .65)):
                s.hit('frame', bar, b, v)
            s.hit('darbuka', bar, 3.5, .35)
        elif bar < 20:
            for b, v in ((0, 1.0), (.75, .5), (1.5, .7), (2, .9), (3, .55), (3.5, .7)):
                s.hit('frame', bar, b, v)
            for i in range(8):
                s.hit('tom3', bar, i / 2 + 0.25, 0.25 + 0.04 * (i % 4 == 3) + 0.02 * (bar - 12))
            if bar >= 16:
                for i in range(16):
                    s.hit('snare', bar, i / 4, 0.22 if i % 4 else 0.45)
        else:
            s.hit('frame', bar, 0, 0.45 if bar == 20 else 0.3)
    for i in range(16):
        s.hit('timpani', 11, i / 4, 0.15 + 0.055 * i)
    s.hit('crash', 12, 0, 0.7)
    s.hit('timpani', 12, 0, 1.0)
    s.hit('timpani', 16, 0, 0.9)
    s.hit('crash', 20, 0, 0.55)
    s.hit('timpani', 20, 0, 0.8)
    # Einsame Gitarre
    solo(s, 'gtr', 'D4:2 -:.5 A4:.5 G4:1 | F4:3 E4:1', 2, 0.75)
    solo(s, 'gtr', 'A4:2 C5:1.5 A4:.5 | G4:3 E4:1 | F4:1 E4:.5 D4:2.5 | -:2 A3:1 D4:1 | A#4:2.5 A4:.5 G4:1 | D5:3 C5:1 | A#4:1.5 C5:.5 D5:2 | E5:3 -:1', 4)
    solo(s, 'gtr', 'F5:2 E5:1 D5:1 | D5:3 A#4:1 | A#4:1.5 A4:.5 G4:2 | A4:3 C#5:1 | D5:2 A4:2 | C5:2 E5:2 | D5:1.5 C5:.5 A#4:2 | C#5:4', 12, 1.1)
    solo(s, 'gtr', 'D4:2 -:2 | F4:1 E4:1 D4:2 | -:4 | -:2 A3:2', 20, 0.65)
    # Gegenstimme hoch
    for bar, n in zip(range(12, 20), ['A4', 'A#4', 'A#4', 'A4', 'F4', 'G4', 'F4', 'E4']):
        bowed(s, 'high', [n, midi(n) + 12], bar, 4.0, 0.6, attack=0.4)
    s.bus(s.track('low', True), 0.14, 0, 0.3)
    s.bus(s.track('mid', True), 0.1, -0.1, 0.45)
    s.bus(s.track('ost', True), 0.13, 0.25, 0.25)
    s.bus(s.track('high', True), 0.07, 0.15, 0.5)
    s.bus(echo(amp(s.track('gtr'), 1.05, top=4800, mid=2000), s.spb * 0.75, 0.3, 0.16), 0.3, -0.05, 0.45)
    export_music('music_menu', s.render(ir=hall, wet=0.3), loop=True, vol=0.85, title='Vor dem Konvoi')


def sieg():
    s = Song('sieg', 104, 5, tail=3.0)
    for bar, beat, beats, ch in ((0, 0, 4, ['D2', 'D3', 'F#3', 'A3', 'D4']), (1, 0, 4, ['G1', 'D3', 'G3', 'B3', 'D4']),
                                 (2, 0, 2, ['B1', 'D3', 'F#3', 'B3']), (2, 2, 2, ['A1', 'E3', 'A3', 'C#4']), (3, 0, 5, ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4'])):
        bowed(s, 'str', ch, bar, beats, 0.8, attack=0.06, beat=beat, release=1.0 if bar == 3 else 0.2, bright=2600)
        s.strum('gtr', [midi(n) for n in ch[1:]], bar, beat, beats, 0.9, spread=0.018, t60=5)
        s.pluck('bass', midi(ch[0]) + 12, bar, beat, beats, 1.0, t60=3)
    for at, d, m in line('A4:.75 F#4:.25 D4:.5 E4:.5 F#4:.5 B4:1.5 | D5:1 B4:.5 G4:.5 A4:1 C#5:1 | D5:.75 E5:.25 F#5:1 E5:.5 C#5:.5 A4:1 | D5:4'):
        s.pluck('lead', m, 0, at, d, 1.0, t60=5, pick=0.15, vib=0.25)
        bowed(s, 'str', [m], 0, d, 0.75, attack=0.04, beat=at, release=0.25, bright=3200)
    for bar in range(3):
        for b, k, v in ((0, 'frame', 1), (1, 'snare', .7), (1.75, 'snare', .4), (2, 'frame', .9), (3, 'snare', .7), (3.5, 'tom2', .7), (3.75, 'tom3', .8)):
            s.hit(k, bar, b, v)
    s.hit('crash', 0, 0, .8)
    for i in range(8):
        s.hit('timpani', 2, 2 + i / 4, 0.35 + 0.09 * i)
    for k in ('crash', 'timpani', 'frame'):
        s.hit(k, 3, 0, 1.0)
    s.bus(s.track('str', True), 0.12, 0, 0.3)
    s.bus(echo(amp(s.track('lead'), 1.8), s.spb * 0.75, 0.25, 0.15), 0.26, 0.1, 0.2)
    s.bus(amp(s.track('gtr'), 1.4), 0.18, -0.3, 0.2)
    s.bus(amp(s.track('bass'), 1.2, top=2400, mid=800, tight=35), 0.3, 0, 0.02)
    export_music('music_sieg', s.render(ir=hall, wet=0.25, loop=False, fade=12.5), loop=False, vol=0.85, title='Sieg')


def niederlage():
    s = Song('niederlage', 66, 3, tail=3.0)
    for bar, beat, beats, ch, v in ((0, 0, 4, ['D2', 'A2', 'F3', 'D4'], .8), (1, 0, 2, ['A#1', 'A#2', 'D3', 'A#3'], .75),
                                    (1, 2, 2, ['A1', 'A2', 'E3', 'C#4'], .7), (2, 0, 3.5, ['D2', 'A2', 'D3', 'F3'], .65)):
        bowed(s, 'str', ch, bar, beats, v, attack=0.35, beat=beat, release=1.6, bright=1300)
    solo(s, 'gtr', 'F4:1.5 E4:.5 D4:2 | A#3:2 C#4:2 | D4:3.5', 0, 0.85)
    for bar, b, v in ((0, 0, 1.0), (1, 0, .6), (2, 0, .85)):
        s.hit('frame', bar, b, v)
    s.hit('timpani', 0, 0, .9)
    s.hit('timpani', 2, 0, .6)
    s.bus(s.track('str', True), 0.18, 0, 0.35)
    s.bus(echo(amp(s.track('gtr'), 1.05, top=4200), s.spb * 0.75, 0.3, 0.18), 0.3, 0, 0.45)
    export_music('music_niederlage', s.render(ir=hall, wet=0.32, loop=False, fade=12.5), loop=False, vol=0.85, title='Niederlage')


if __name__ == '__main__':
    menu()
    sieg()
    niederlage()
