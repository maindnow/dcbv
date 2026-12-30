"""'Staubteufel' (Fuzz Karawane): eigener Psychedelic Rock in d, 104 BPM, 44 Takte."""
from dsp import export_music, reverb, make_ir
from instruments import Song, amp, fuzz, organ, leslie, phaser, echo, line, midi, hz

s = Song('staubteufel', 104, 44, tail=4.0)

RIFF = ('D2:.5 D3:.5 -:.25 C3:.25 A2:.5 A#2:1 A2:.5 F2:.5 | '
        'D2:.5 D3:.5 -:.25 C3:.25 D#3:.5 D3:.75 G#2:.25 G2:.5 C2:.5')
THEME = ('A4:1.5 C5:.5 D5:2 | E5:1 D5:.5 C5:.5 G4:2 | B4:1.5 A4:.5 G4:1 B4:1 | A4:3 -:1 | '
         'F5:1 E5:1 D5:1 A4:1 | C5:.75 D5:.75 E5:.5 G5:2 | D5:1 B4:1 G4:.5 A4:.5 B4:1 | D5:3.5 -:.5')
T_CH = [['D3', 'F4', 'A4'], ['C3', 'E4', 'G4'], ['G2', 'D4', 'G4', 'B4'], ['D3', 'D4', 'F4', 'A4']] * 2
B_CH = [['G2', 'G3', 'A#3', 'D4'], ['G2', 'G3', 'A#3', 'D4'], ['D#2', 'G3', 'A#3', 'D#4'], ['D#2', 'G3', 'A#3', 'D#4'],
        ['A#1', 'F3', 'A#3', 'D4'], ['A#1', 'F3', 'A#3', 'D4'], ['A1', 'E3', 'A3', 'C#4'], ['A1', 'E3', 'G3', 'C#4']]


def riff(bar, vel=1.0, octave=0, track='riff'):
    for at, d, m in line(RIFF):
        s.pluck(track, m + octave, bar, at, d * 0.94, vel, jitter=0.004, t60=3.2, pick=0.2, bright=0.6,
                bend=0.5 if at == 2.0 else 0, vib=0.2 if d >= 0.75 else 0)
        if d >= 0.75:
            s.pluck(track, m + 7 + octave, bar, at, d * 0.94, vel * 0.6, t60=3.0, bright=0.5)


def lead(text, bar, vel=1.0, vib=0.35, track='lead'):
    for at, d, m in line(text):
        s.pluck(track, m, bar, at, d * 1.0, vel, t60=6, vib=vib, vib_rate=5.2, bend=1.0 if d >= 1.5 else 0, bend_time=0.18)


def pad(notes, bar, beats, vel=1.0, beat=0.0, track='organ'):
    for n in notes:
        s.put(track, organ(hz(midi(n) if isinstance(n, str) else n), beats * s.spb * 0.97, s.r), s.t(bar, beat), vel * 0.4)


# Intro (0-3): Orgelschwellung, Riff deutet sich an
for i, b in enumerate((0, 2)):
    pad(['D3', 'A3', 'D4'] if i == 0 else ['D3', 'A3', 'F4'], b, 8, 1.3 + i * 0.3)
    s.hit('frame', b, 0, 0.9)
    s.hit('crash', b, 0, 0.35)
riff(2, 0.6)
# Riff (4-11)
for b in (4, 6, 8, 10):
    riff(b)
    pad(['D4', 'A4'], b, 3, 0.45, 0.0)
    pad(['D4', 'F4', 'A4'], b + 1, 1.0, 0.7, 2.0)
# Thema (12-19): Orgelmelodie ueber gebrochenen Akkorden
for at, d, m in line(THEME):
    s.put('organlead', organ(hz(m), d * s.spb * 0.96, s.r), s.t(12, at), 0.9)
for i, ch in enumerate(T_CH):
    bar = 12 + i
    notes = [midi(n) for n in ch]
    s.strum('crunch', notes[1:], bar, 0, 1.4, 0.8)
    s.strum('crunch', notes[1:], bar, 1.5, 0.4, 0.6, up=True)
    s.strum('crunch', notes[1:], bar, 2.5, 1.2, 0.75)
    r = notes[0]
    for beat, m, d in ((0, r, .7), (1, r + 12, .4), (1.5, r + 7, .5), (2, r, .7), (3, r + 10, .45), (3.5, r + 7, .45)):
        s.pluck('bass', m if m >= 33 else m + 12, bar, beat, d, 0.9, t60=2.0, bright=0.4, pick=0.2)
# Gegenteil (20-27): leise, schwebend
for i, ch in enumerate(B_CH):
    bar = 20 + i
    notes = [midi(n) for n in ch]
    for k, m in enumerate([notes[1], notes[2], notes[3], notes[2] + 12, notes[3], notes[2], notes[1], notes[3]]):
        s.pluck('clean', m, bar, k * 0.5, 1.4, 0.55 + 0.2 * (i >= 6), t60=3.0, bright=0.4)
    pad(notes[1:], bar, 4, 0.3 + 0.05 * i)
    s.pluck('bass', notes[0] if notes[0] >= 33 else notes[0] + 12, bar, 0, 3.6, 0.8, t60=4, bright=0.3)
lead('A#4:3 A4:1 | G4:2 D5:2 | D#5:3 D5:1 | A#4:3.5 -:.5 | D5:2 F5:2 | D#5:1 D5:1 A#4:2 | C#5:4 | E5:2 A5:2', 20, 0.8, 0.45)
# Solo (28-35)
for b in (28, 30, 32, 34):
    riff(b, 0.85)
    pad(['D4', 'F4', 'A4'], b, 8, 0.35)
lead('D5:.25 F5:.25 G5:.5 A5:1.5 G5:.5 F5:.5 D5:.5 | C5:.5 D5:.5 F5:.25 D5:.25 C5:.5 A4:2 | '
     'D5:.25 F5:.25 G5:.25 G#5:.25 A5:1 C6:1 A5:1 | A#5:.75 A5:.75 F5:.5 D#5:.5 D5:1.5 | '
     'A5:.25 G5:.25 F5:.25 D5:.25 F5:.25 D5:.25 C5:.25 A4:.25 C5:.25 A4:.25 G4:.25 F4:.25 D4:1 | '
     'F4:.5 G4:.5 A4:.5 C5:.5 D5:.5 F5:.5 G5:.5 A5:.5 | D6:2.5 C6:.5 A5:1 | A#5:1 G5:1 D#5:1 D5:1', 28, 1.0, 0.4)
# Reprise (36-39)
for b in (36, 38):
    riff(b)
    riff(b, 0.55, 12, 'double')
    pad(['D4', 'F4', 'A4'], b, 1.0, 0.7)
    pad(['D4', 'A4'], b + 1, 2.0, 0.55, 2.0)
# Schluss (40-43)
for bar, ch in ((40, ['A#1', 'A#2', 'F3', 'A#3', 'D4']), (41, ['C2', 'C3', 'G3', 'C4', 'E4']), (42, ['D2', 'D3', 'A3', 'D4', 'A4'])):
    beats = 4 if bar < 42 else 6
    s.strum('riff', [midi(n) for n in ch[1:4]], bar, 0, beats, 1.1, spread=0.02, t60=6)
    s.pluck('bass', midi(ch[0]) + (12 if midi(ch[0]) < 33 else 0), bar, 0, beats, 1.0, t60=5)
    pad(ch[1:], bar, beats, 0.7)
lead('D5:2 F5:2 | E5:2 G5:2 | A5:5', 40, 0.9, 0.6)

# Schlagzeug: schwerer Beat
for bar in range(44):
    if bar < 4:
        if bar >= 2:
            for b in range(4):
                s.hit('tom3', bar, b, 0.4 + 0.1 * b)
                s.hit('tom2', bar, b + 0.75, 0.3)
        continue
    if 20 <= bar < 28:
        for i in range(8):
            s.hit('hat', bar, i / 2, 0.4 if i % 2 else 0.6)
        s.hit('kick', bar, 0, 0.6)
        s.hit('tek', bar, 2, 0.5)
        if bar == 27:
            for i in range(16):
                s.hit('snare' if i < 8 else 'tom1' if i < 12 else 'tom3', bar, i / 4, 0.3 + i * 0.05)
        continue
    if bar >= 40:
        if bar < 43:
            s.hit('crash', bar, 0, 0.9)
            s.hit('kick', bar, 0, 1.0)
            for i in range(10):
                s.hit(('tom1', 'tom2', 'tom3')[i % 3], bar, 1.5 + i * 0.25, 0.4 + i * 0.05)
        continue
    for b, v in ((0, 1.0), (0.75, 0.6), (2.0, 0.95), (2.5, 0.85)):
        s.hit('kick', bar, b, v)
    s.hit('snare', bar, 1, 1.1, 0.008)
    s.hit('snare', bar, 3, 1.15, 0.008)
    for i in range(8):
        s.hit('ride' if 28 <= bar < 36 else 'ohat' if (bar >= 36 and i % 2 == 0) else 'hat', bar, i / 2, 0.9 if i % 2 == 0 else 0.55)
    if bar in (4, 12, 28, 36):
        s.hit('crash', bar, 0, 0.95)
    if bar in (11, 19, 35, 39):
        for i, k in enumerate(['tom1', 'tom1', 'tom1', 'tom2', 'tom2', 'tom3', 'tom3', 'tom3']):
            s.hit(k, bar, 2 + i / 4, 0.6 + i * 0.05)

# Bass zum Riff
for b in (4, 6, 8, 10, 28, 30, 32, 34, 36, 38):
    for at, d, m in line(RIFF):
        s.pluck('bass', m if m >= 33 else m + 12, b, at, d * 0.9, 0.95, t60=2.4, bright=0.45, pick=0.22)

room = make_ir('staub_room', 1.4, 0.015, 5500)
s.bus(fuzz(s.track('riff')), 0.24, -0.25, 0.08)
s.bus(fuzz(s.track('double')), 0.12, 0.5, 0.1)
s.bus(echo(fuzz(s.track('lead')), 3 * s.spb / 4, 0.4, 0.3), 0.24, 0, 0.18)
s.bus(amp(s.track('crunch'), 2.2, top=4600), 0.2, 0.35, 0.12)
s.bus(phaser(amp(s.track('clean'), 1.0, top=5500), 0.22), 0.34, -0.1, 0.25)
s.bus(phaser(s.track('organ'), 0.13, mix=0.9), 0.22, 0.2, 0.25)
s.bus(leslie(shaped := s.track('organlead')), 0.36, 0, 0.22)
s.bus(amp(s.track('bass'), 1.8, top=2400, mid=800, tight=40), 0.33, 0, 0.02)

export_music('music_staubteufel', s.render(wet=0.2), loop=True, vol=0.8, radio=True, order=2,
             title='Staubteufel', artist='Fuzz Karawane')
