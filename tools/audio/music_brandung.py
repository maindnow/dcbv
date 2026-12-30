"""'Brandung ohne Meer' (Die Salzpfannen): eigener Surf-Rock in h-Moll, 160 BPM, 64 Takte."""
from dsp import export_music, reverb, spring_ir, add
from instruments import Song, amp, line, midi, tremolo

s = Song('brandung', 160, 64, tail=3.5)

CH = {'Bm': ('B1', ['B3', 'D4', 'F#4', 'B4']), 'D': ('D2', ['A3', 'D4', 'F#4', 'A4']), 'A': ('A1', ['A3', 'C#4', 'E4', 'A4']),
      'G': ('G1', ['G3', 'B3', 'D4', 'G4']), 'Em': ('E2', ['B3', 'E4', 'G4', 'B4']), 'F#7': ('F#1', ['A#3', 'C#4', 'E4', 'F#4']),
      'F#m': ('F#1', ['A3', 'C#4', 'F#4', 'A4'])}

A_CH = ['Bm', 'Bm', 'D', 'A', 'G', 'Em', 'F#7', 'F#7']
B_CH = ['D', 'F#m', 'G', 'A', 'D', 'F#m', 'Em', 'F#7']
SOLO_CH = ['Bm', 'A', 'G', 'F#7'] * 4
END_CH = ['Bm', 'G', 'A', 'F#7', 'Bm', 'G', 'F#7', 'Bm']
chords = ['Bm'] * 8 + A_CH * 2 + B_CH + SOLO_CH + A_CH + END_CH

THEME = ('F#4:1.5 E4:.5 F#4:1 B4:1 | A4:.5 F#4:.5 D4:2.5 -:.5 | A4:1.5 G4:.5 A4:1 D5:1 | C#5:1 B4:.5 A4:.5 E4:2 | '
         'B4:.75 B4:.25 D5:1 B4:.5 G4:.5 A4:1 | B4:1 G4:1 E4:1.5 -:.5 | F#4:.5 G4:.5 A#4:.5 C#5:.5 E5:1.5 D5:.5 | ')
END1 = 'C#5:2.5 -:.5 F#4:.5 A#4:.5'
END2 = 'C#5:1 A#4:1 F#4:1.5 -:.5'
HARM = ('D4:1.5 C#4:.5 D4:1 F#4:1 | F#4:.5 D4:.5 B3:2.5 -:.5 | F#4:1.5 E4:.5 F#4:1 A4:1 | A4:1 G4:.5 E4:.5 C#4:2 | '
        'G4:.75 G4:.25 B4:1 G4:.5 D4:.5 F#4:1 | G4:1 E4:1 B3:1.5 -:.5 | C#4:.5 E4:.5 F#4:.5 A#4:.5 C#5:1.5 B4:.5 | A#4:1 F#4:1 C#4:1.5 -:.5')


def picked(track, text, bar0, vel=1.0):
    """Tremolo-Picking: jede Note in Sechzehnteln neu angeschlagen."""
    for at, d, m in line(text):
        k = max(1, int(round(d * 4)))
        for i in range(k):
            beat = at + i * d / k
            v = vel * (1.0 if i == 0 else 0.72 if i % 2 else 0.86)
            s.pluck(track, m, bar0, beat, d / k * 1.1, v, jitter=0.0035, t60=1.6, pick=0.12, release=0.02)


def legato(track, text, bar0, vel=1.0, vib=0.28):
    for at, d, m in line(text):
        s.pluck(track, m, bar0, at, d * 0.98, vel, t60=4.5, vib=vib, vib_rate=5.6, bend=0.6 if d >= 3 else 0)


# Intro: Toms und gedaempfte Saite, dann steigendes Tremolo
for bar in range(8):
    for i in range(8):
        s.pluck('rhythm', midi('B2') if i % 4 else midi('F#3'), bar, i / 2, 0.3, 0.75 if i % 2 == 0 else 0.5, t60=0.22, bright=0.35)
picked('lead', 'F#3:4 | B3:4 | D4:2 E4:2 | F#4:3 -:1', 4, 0.8)
# Thema, zweimal
picked('lead', THEME + END1, 8)
picked('lead', THEME + END2, 16)
# Gegenteil: offen, ruhig
legato('clean', 'D5:3 C#5:1 | A4:4 | B4:2 D5:1 B4:1 | C#5:3 E5:1 | F#5:3 E5:1 | C#5:2 A4:2 | G4:1.5 A4:.5 B4:2 | A#4:3.5 -:.5', 24)
# Solo
legato('lead', 'B4:.5 D5:.5 F#5:.5 D5:.5 B4:.5 F#4:.5 B4:1 | C#5:.5 E5:.5 A5:1.5 G5:.5 E5:1 | D5:.5 B4:.5 G4:.5 B4:.5 D5:1 G5:1 | F#5:2 E5:.5 C#5:.5 A#4:1', 32, 1.0, 0.2)
picked('lead', 'B5:1.5 A5:.5 F#5:1 D5:1 | E5:.75 E5:.75 C#5:.5 A4:1 C#5:1 | B4:.5 C#5:.5 D5:.5 E5:.5 G5:.5 F#5:.5 E5:.5 D5:.5 | C#5:3 -:1', 36)
legato('lead', 'B2:.5 B2:.5 D3:.5 B2:.5 F#3:1 E3:1 | A2:.5 A2:.5 C#3:.5 A2:.5 E3:1 C#3:1 | G2:.5 G2:.5 B2:.5 D3:.5 G3:1 F#3:1 | F#2:.5 A#2:.5 C#3:.5 E3:.5 F#3:2', 40, 1.1, 0.15)
picked('lead', 'F#4:1 B4:1 D5:1 F#5:1 | E5:1 C#5:.5 E5:.5 A5:2 | G5:1 F#5:.5 G5:.5 B5:2 | A#5:2 F#5:1 C#5:1', 44, 1.05)
# Reprise mit zweiter Gitarre
picked('lead', THEME + END2, 48)
picked('harm', HARM, 48, 0.85)
# Schluss
picked('lead', 'F#5:4 | D5:4 | C#5:4 | A#4:4 | B4:2 F#4:2 | D4:2 B3:2 | C#4:2 F#3:2', 56, 0.95)
legato('clean', 'B3:3', 63)

# Rhythmusgitarre und Bass
for bar, name in enumerate(chords):
    root, voicing = CH[name]
    notes = [midi(n) for n in voicing]
    soft = 24 <= bar < 32
    if soft:
        for i, m in enumerate(notes + notes[::-1]):
            s.pluck('arp', m, bar, i * 0.5, 1.2, 0.55, t60=2.5, bright=0.4)
    elif 8 <= bar < 63:
        s.strum('rhythm', notes, bar, 1, 0.45, 0.85)
        s.strum('rhythm', notes, bar, 3, 0.45, 0.9)
        s.strum('rhythm', notes, bar, 3.5, 0.3, 0.5, up=True)
    r = midi(root)
    nxt = midi(CH[chords[(bar + 1) % 64]][0])
    third = 3 if name in ('Bm', 'Em', 'F#m') else 4
    if bar < 8:
        walk = [(0, r, 2), (2, r, 2)] if bar >= 4 else []
    elif soft:
        walk = [(0, r, 2), (2, r + 7, 1.5), (3.5, nxt + 2, .5)]
    elif bar == 63:
        walk = [(0, r, 3)]
    else:
        pat = [r, r + third, r + 7, r + 9, r + 12, r + 9, r + 7, nxt + 1]
        walk = [(i / 2, m, .46) for i, m in enumerate(pat)]
    for beat, m, d in walk:
        s.pluck('bass', m + (12 if m < 30 else 0), bar, beat, d, 0.95 if beat == int(beat) else 0.75, t60=2.2, pick=0.22, bright=0.35)

# Schlagzeug
for bar in range(64):
    soft = 24 <= bar < 32
    if bar < 8:
        for i, k in enumerate(['tom3', None, 'tom3', 'tom3', 'tom2', None, 'tom3', 'tom3']):
            if k:
                s.hit(k, bar, i / 2, 1.0 if i % 4 == 0 else 0.7)
        s.hit('kick', bar, 0, 0.8)
        s.hit('kick', bar, 2, 0.7)
        if bar >= 4:
            for i in (1, 3):
                s.hit('snare', bar, i, 0.45 + 0.1 * (bar - 4))
    elif soft:
        for b in range(4):
            s.hit('ride', bar, b, 0.6)
        s.hit('kick', bar, 0, 0.8)
        s.hit('snare', bar, 2, 0.55)
        s.hit('tom3', bar, 3.5, 0.4)
    elif bar < 63:
        for i in range(8):
            s.hit('ride' if (32 <= bar < 48 or bar >= 56) else 'hat', bar, i / 2, 0.95 if i % 2 == 0 else 0.65)
        for b, v in ((0, 1), (2, .95), (2.5, .7)):
            s.hit('kick', bar, b, v)
        for b in (1, 3):
            s.hit('snare', bar, b, 1.0)
        if 40 <= bar < 44:
            for i in range(8):
                s.hit('tom3', bar, i / 2, 0.55)
        elif bar % 2:
            s.hit('snare', bar, 1.75, 0.35)
    if bar in (7, 23, 31, 47, 55) or (bar % 8 == 7 and 8 < bar < 63):
        for i, k in enumerate(['snare', 'snare', 'tom1', 'tom1', 'tom2', 'tom2', 'tom3', 'tom3']):
            s.hit(k, bar, 2 + i / 4, 0.55 + i * 0.06)
    if bar in (8, 16, 32, 40, 48, 56):
        s.hit('crash', bar, 0, 0.85)
s.hit('crash', 63, 0, 1.0)
s.hit('kick', 63, 0, 1.0)
for i in range(8):
    s.hit('tom2' if i < 4 else 'tom3', 63, 2 + i / 4, 0.5 + i * 0.07)

spring = spring_ir('brandung_spring', 2.1)
s.bus(reverb(amp(s.track('lead'), 1.8, top=5600, mid=2600), spring, 0.34), 0.34, -0.08, 0.08)
s.bus(reverb(amp(s.track('harm'), 1.6, top=5000), spring, 0.3), 0.2, 0.45, 0.1)
s.bus(reverb(amp(s.track('clean'), 1.1, top=5200), spring, 0.5), 0.3, -0.15, 0.2)
s.bus(reverb(tremolo(amp(s.track('rhythm'), 1.3, top=4200), 160 / 60 * 2, 0.55), spring, 0.28), 0.19, 0.42, 0.06)
s.bus(reverb(amp(s.track('arp'), 1.0), spring, 0.4), 0.17, 0.35, 0.2)
s.bus(amp(s.track('bass'), 1.2, top=2600, mid=900, tight=40), 0.34, 0, 0.02)

export_music('music_brandung', s.render(wet=0.16), loop=True, vol=0.8, radio=True, order=1,
             title='Brandung ohne Meer', artist='Die Salzpfannen')
