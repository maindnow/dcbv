"""Reiher: Transportheli (eigener Entwurf). Baut public/assets/models/reiher.glb.

Aufruf: python reiher.py [--export] [--check] [ansicht ...]
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector as V, Matrix
import dcbv_lib as D
import heli_teile as H

D.reset()
body = D.empty('body')
B = body
HUB = V((0, -.10, 3.90))
rotor = D.empty('rotor_main', HUB)
THUB = V((.37, -8.55, 2.98))
heck = D.empty('rotor_tail', THUB)
bx, stab, platte = H.bx, H.stab, H.platte

# ================= Zelle =================
ZELLE = [(4.42, .22, .20, 1.50, 2.2, 0), (4.20, 1.04, .82, 1.52, 2.4, .05), (3.75, 1.76, 1.40, 1.62, 2.5, .08),
         (3.00, 2.24, 1.82, 1.72, 2.6, .12), (2.10, 2.46, 2.02, 1.77, 2.7, .12), (1.45, 2.50, 2.05, 1.77, 2.7, .12),
         (-1.30, 2.50, 2.05, 1.77, 2.7, .12), (-2.10, 2.18, 1.82, 1.86, 2.6, .08), (-2.90, 1.48, 1.34, 2.05, 2.4, 0),
         (-3.50, .94, .94, 2.22, 2.2, 0)]
TH = [-90, -80, -69, -56, -45.5, -31, -17, -3, 11, 24, 35.9, 48, 60, 71, 80, 88, 90]
TH = TH + [180 - t for t in reversed(TH[1:-1])]
NT = len(TH)
def J(deg): return min(range(NT), key=lambda i: abs(TH[i] - deg))
def Jm(j): return (NT - j) % NT  # Spiegelseite

def ring(y):
    w, h, cz, e, flat = H.interp(ZELLE, y)
    out = []
    for t in TH:
        a = math.radians(t); c, s = math.cos(a), math.sin(a)
        x = math.copysign(abs(c) ** (2 / e), c) * w / 2; z = math.copysign(abs(s) ** (2 / e), s) * h / 2
        if flat and z < 0: z = max(z, -h / 2 * (1 - flat))
        out.append((x, y, cz + z))
    return out

YS = [4.42, 4.40, 4.30, 4.20, 4.0, 3.75, 3.45, 3.15, 2.85, 2.72, 2.40, 2.05, 1.70, 1.60, 1.45, 1.30, .70, .10, -.50, -1.00, -1.15, -1.30,
      -1.55, -1.85, -2.10, -2.50, -2.90, -3.20, -3.50]
haut = H.Haut(ring, YS)

def theta(y, p):
    w, h, cz, e, flat = H.interp(ZELLE, y)
    sn = max(-1, min(1, 2 * (p.z - cz) / h))
    return math.degrees(math.asin(math.copysign(abs(sn) ** (e / 2), sn)))

def klasse(y, p):
    x, z, t = abs(p.x), p.z, theta(y, p)
    if -1.15 < y < 1.30 and .98 < z < 2.45 and x > .6: return None                      # Seitentueren
    if 2.72 < y < 4.40 and t > -3 and not (y < 3.15 and t > 60): return 'glass'          # Frontscheiben
    if 1.60 < y < 2.72 and -3 < t < 48: return 'glass'                                  # Cockpitfenster
    if 2.05 < y < 2.72 and 60 < t < 81: return 'glass'                                  # Dachfenster
    if 3.00 < y < 4.40 and t < -17 and x > .10: return 'glass'                          # Kinnfenster
    if -1.85 < y < -1.30 and -3 < t < 35: return 'glass'                                # Heckfenster
    return 'paint'

haut.bauen(klasse, dicke=.05, parent=B, rahmen=.024, kappen=(True, False))

# Fensterholme und Rahmen
D.tube(haut.laengslinie(J(90), 2.72, 4.40)[0], .018, 'paint_dark', n=4, parent=B, smooth=0)
for j in (J(35.9), Jm(J(35.9))):
    D.tube(haut.laengslinie(j, 2.72, 4.40)[0], .022, 'paint_dark', n=4, parent=B, smooth=0)
for y in (3.45,):
    pts = haut.ringlinie(y, range(J(11), Jm(J(11)) + 1))[0]
    D.tube(pts, .016, 'paint_dark', n=4, parent=B, smooth=0)
for js in (range(J(-3), J(48) + 1), range(Jm(J(48)), Jm(J(-3)) + 1)):
    D.tube(haut.ringlinie(2.72, js)[0], .022, 'paint_dark', n=4, parent=B, smooth=0)
# Tuerschienen
for j in (J(48), Jm(J(48))):
    P, N = haut.laengslinie(j, -2.5, 1.45); D.tube([p + n * .025 for p, n in zip(P, N)], .022, 'gunmetal', n=4, parent=B, smooth=0)
    for k in (0, len(P) // 2, len(P) - 1): bx((.06, .09, .06), P[k] + N[k] * .012, 'metal', parent=B)
for j in (J(-56), Jm(J(-56))):
    P, N = haut.laengslinie(j, -1.55, 1.45); D.tube([p + n * .02 for p, n in zip(P, N)], .018, 'gunmetal', n=4, parent=B, smooth=0)
# Haltegriffe an den Tueren
for s in (-1, 1):
    for y in (1.38, -1.23):
        D.tube([(s * 1.24, y, 1.45), (s * 1.31, y, 1.52), (s * 1.31, y, 2.02), (s * 1.24, y, 2.09)], .015, 'metal', n=4, parent=B, smooth=1)

# Fugen und Nieten
def naht(pn, niet=True, v=.035, abst=.13, fugen=True):
    if fugen: H.fuge(pn, B, w=.012, off=.004)
    if niet:
        H.nieten(pn, abst, off=.001, parent=B, versatz=v)
        if v: H.nieten(pn, abst, off=.001, parent=B, versatz=-v)
alle = range(NT + 1)
naht(haut.ringlinie(-2.10, alle)); naht(haut.ringlinie(-2.90, alle))
for y in (1.45, -1.30):
    naht(haut.ringlinie(y, range(J(48), Jm(J(48)) + 1)), v=.04)
    naht(haut.ringlinie(y, range(0, J(-56) + 1)), False); naht(haut.ringlinie(y, range(Jm(J(-56)), NT + 1)), False)
naht(haut.ringlinie(.10, range(J(60), Jm(J(60)) + 1)), v=.03)
for y in (2.72,):
    naht(haut.ringlinie(y, range(0, J(-17) + 1))); naht(haut.ringlinie(y, range(Jm(J(-17)), NT + 1)))
for j in (J(-31), Jm(J(-31))):
    naht(haut.laengslinie(j, -3.2, -1.30), v=.03); naht(haut.laengslinie(j, 1.30, 2.95), v=.03)
for j in (J(60), Jm(J(60))):
    naht(haut.laengslinie(j, -2.9, 1.45), v=.03, abst=.16)
for j in (J(11), Jm(J(11))):
    naht(haut.laengslinie(j, -3.5, -2.10), v=.03)
# Wartungsklappen
for s in (-1, 1):
    for y0, y1, z0, z1 in ((-2.05, -1.55, 1.25, 1.62), (1.75, 2.3, 1.12, 1.42)):
        pts = []
        for y, z in ((y0, z0), (y1, z0), (y1, z1), (y0, z1), (y0, z0)):
            w, h, cz, e, flat = H.interp(ZELLE, y)
            sn = min(1, abs(2 * (z - cz) / h) ** (e / 2)); c = math.sqrt(1 - sn * sn)
            pts.append(V((s * c ** (2 / e) * w / 2, y, z)))
        P = []
        for a, b in zip(pts, pts[1:]): P += [a.lerp(b, k / 4) for k in range(4)]
        P.append(pts[-1]); N = [V((s, 0, -.15)).normalized()] * len(P)
        H.fuge((P, N), B, w=.014, off=.006); H.nieten((P, N), .1, off=.005, parent=B, versatz=.025 * s, m='metal')

# Nase: Sensorfenster, Pitot, Drahtschneider, Scheinwerfer
H.rohr_offen((0, 4.39, 1.50), (0, 4.50, 1.50), .068, .060, .015, 'gunmetal', B, n=14, innen='lens', tiefe=.25)
for s in (-1, 1):
    D.tube([(s * .36, 2.85, .90), (s * .36, 3.00, .78), (s * .36, 3.36, .78)], .014, 'metal', n=4, parent=B, smooth=1)
platte([(0, 2.55, 2.80), (0, 2.95, 3.06), (0, 2.88, 2.74)], .025, 'gunmetal', B)
platte([(0, 3.30, .94), (0, 3.62, .66), (0, 3.62, .98)], .025, 'gunmetal', B)
D.lathe([(.05, -.08), (.11, .0), (.12, .08), (.10, .085)], (-.45, 2.55, .86), 'gunmetal', 'Y', 14, B)
H.cy(.095, .02, (-.45, 2.64, .86), 'light', axis='Y', n=14, parent=B)

# ================= Heckausleger =================
BOOM = [(-3.35, .46, 2.22), (-4.6, .355, 2.33), (-6.6, .265, 2.45), (-8.50, .17, 2.58)]
def boom_pt(y, a, off=0.):
    r, cz = H.interp(BOOM, y); return V((math.cos(a) * (r + off), y, cz + math.sin(a) * (r + off)))
H.huelle([[boom_pt(y, 2 * math.pi * i / 18) for i in range(18)] for y in (-3.35, -4.0, -4.6, -5.6, -6.6, -7.6, -8.50)], 'paint', B, 'ausleger')
def boom_ring(y, n=18):
    return ([boom_pt(y, 2 * math.pi * i / n) for i in range(n + 1)], [V((math.cos(2 * math.pi * i / n), 0, math.sin(2 * math.pi * i / n))) for i in range(n + 1)])
for y in (-4.05, -5.0, -6.0, -7.0, -7.8):
    naht(boom_ring(y), v=.028, abst=.1)
for a in (math.radians(-35), math.radians(215)):
    ys = [-3.5 - .5 * i for i in range(11)]
    naht(([boom_pt(y, a) for y in ys], [V((math.cos(a), 0, math.sin(a))) for y in ys]), v=.025, abst=.15)
# Wellentunnel oben
def tunnel(y, s=1.):
    r, cz = H.interp(BOOM, y); zt = cz + r
    return [V((-.09 * s, y, zt - .04)), V((-.085 * s, y, zt + .04)), V((-.04 * s, y, zt + .085)), V((.04 * s, y, zt + .085)), V((.085 * s, y, zt + .04)), V((.09 * s, y, zt - .04))]
H.huelle([tunnel(y) for y in (-3.3, -4.6, -6.6, -7.9)], 'paint_dark', B, 'tunnel')
for y in (-3.9, -4.9, -5.9, -6.9, -7.7):
    H.huelle([tunnel(y - .03, 1.15), tunnel(y + .03, 1.15)], 'metal', B, 'kupplung')

# Heckfinne mit Getriebe
platte([(0, -7.55, 2.58), (0, -8.35, 3.52), (0, -8.88, 3.52), (0, -8.72, 2.90), (0, -8.66, 2.50)], .13, 'paint', B, bevel=.035)
platte([(0, -7.75, 2.46), (0, -8.66, 2.48), (0, -8.60, 1.78), (0, -8.34, 1.78)], .07, 'paint', B, bevel=.02)
platte([(.0, -8.36, 3.515), (0, -8.87, 3.515), (0, -8.84, 3.40), (0, -8.26, 3.40)], .142, 'warn', B, bevel=.004)
H.cy(.15, .26, (.08, -8.55, 2.98), 'gunmetal', axis='X', n=16, parent=B)
H.cy(.10, .10, (.23, -8.55, 2.98), 'metal', axis='X', n=14, parent=B)
stab((0, -7.9, 2.78), (.06, -8.55, 2.98), .045, 'gunmetal', B, 8)
D.sphere(.06, (0, -8.62, 3.56), 'light_red', (1, 1.5, .8), 10, B)
# Sporn
D.tube([(0, -7.9, 1.95), (0, -8.3, 1.60), (0, -8.75, 1.62)], .028, 'metal', n=8, parent=B, smooth=1)
stab((0, -8.45, 1.62), (0, -8.45, 1.9), .022, 'metal', B)

# Hoehenleitwerk mit Endscheiben
H.fluegel([((x, -6.28 - abs(x) * .06, 2.44), (0, -.62 + abs(x) * .06, 0), (0, 0, 1)) for x in (-1.46, -.7, 0, .7, 1.46)], 'paint', B, 'leitwerk', .12, 6)
for s in (-1, 1):
    st = [((s * 1.48, -6.62, 1.92), (0, -.34, 0), (1, 0, 0)), ((s * 1.48, -6.32, 2.44), (0, -.66, 0), (1, 0, 0)),
          ((s * 1.48, -6.70, 3.02), (0, -.44, 0), (1, 0, 0)), ((s * 1.48, -6.88, 3.14), (0, -.27, 0), (1, 0, 0))]
    H.fluegel(st, 'paint', B, 'endscheibe', .10, 6, mats=lambda a, j: 'warn' if a == 2 else 'paint')
    bx((.05, .09, .05), (s * 1.53, -6.62, 2.62), 'light_red' if s < 0 else 'light', parent=B)
    stab((s * .25, -6.62, 2.30), (s * 1.0, -6.62, 2.42), .022, 'metal', B)

# ================= Dachaufbau, Triebwerke =================
def se(y, x, z, w, h, e=2.6, n=16): return D.superellipse(y, w, h, z, e, n, x)
H.huelle([se(y, 0, z, w, h, 2.8, 18) for y, w, h, z in ((1.55, .34, .12, 2.76), (.95, .74, .55, 2.95), (.25, .80, .78, 3.04), (-.55, .78, .76, 3.03),
          (-1.5, .60, .56, 2.98), (-2.45, .46, .40, 2.72), (-3.35, .30, .24, 2.62))], 'paint', B, 'getriebehaube')
for s in (-1, 1):
    x = s * .66
    H.huelle([se(y, x, z, w, h, 2.7, 18) for y, w, h, z in ((.86, .54, .52, 3.03), (.55, .66, .62, 3.05), (-.55, .66, .62, 3.04), (-1.45, .58, .52, 3.00), (-2.05, .40, .40, 2.99))], 'paint', B, 'gondel')
    # Sattel zum Dach
    H.huelle([se(y, s * .60, 2.73, w, .18, 3.5, 12) for y, w in ((.8, .3), (.4, .6), (-1.3, .6), (-1.9, .25))], 'paint', B, 'sattel')
    # Einlauf
    D.lathe([(.265, -.06), (.305, .03), (.295, .12), (.262, .15), (.222, .11), (.20, -.01)], (x, .86, 3.03), 'metal', 'Y', 24, B, closed=True)
    H.cy(.21, .02, (x, .87, 3.03), 'paint_dark', axis='Y', n=24, parent=B)
    D.lathe([(.10, .0), (.085, .06), (.045, .12), (.004, .14)], (x, .87, 3.03), 'gunmetal', 'Y', 14, B)
    for k in range(9):
        a = 2 * math.pi * k / 9
        stab((x + math.cos(a) * .09, .90, 3.03 + math.sin(a) * .09), (x + math.cos(a + .35) * .205, .89, 3.03 + math.sin(a + .35) * .205), .007, 'metal', B, 4)
    # Auspuff
    H.rohr_offen((x, -1.95, 2.99), (s * .86, -2.55, 3.10), .175, .155, .022, 'gunmetal', B, n=18, tiefe=.9)
    for k, y in enumerate((-2.12, -2.32)):
        t = (y + 1.95) / -.60; c = V((x, -1.95, 2.99)).lerp(V((s * .86, -2.55, 3.10)), t); d = V((s * .20, -.60, .11)).normalized()
        H.rohr_offen(c - d * .02, c + d * .02, .19, .19, .03, 'metal', B, n=18, tiefe=.5)
    # Fugen, Lueftungsschlitze, Griffe
    for y in (.45, -.35, -1.10):
        w, h, z = (.66, .62, 3.045) if y > -.8 else (.62, .56, 3.02)
        P = [V(p) for p in se(y, x, z, w, h, 2.7, 18)]; P.append(P[0])
        N = [(p - V((x, y, z))).normalized() for p in P]; naht((P, N), v=.025, abst=.11)
    for k in range(7):
        bx((.02, .035, .24), (x + s * .333, .25 - k * .085, 3.04), 'paint_dark', (20, 0, 0), B, .004)
    bx((.05, .5, .02), (x + s * .1, -.75, 3.355), 'paint_dark', parent=B)
    D.tube([(x + s * .05, .2, 3.33), (x + s * .05, .2, 3.40), (x + s * .05, -.15, 3.40), (x + s * .05, -.15, 3.33)], .012, 'metal', n=4, parent=B, smooth=1)

# ================= Rotorkopf =================
D.lathe([(.26, -.06), (.24, .02), (.15, .07), (.14, .10)], (HUB.x, HUB.y, 3.40), 'gunmetal', 'Z', 24, B)
H.cy(.105, .22, (HUB.x, HUB.y, 3.53), 'metal', n=18, parent=B)
D.lathe([(.14, -.025), (.31, -.02), (.32, .02), (.14, .025)], (HUB.x, HUB.y, 3.535), 'gunmetal', 'Z', 28, B, closed=True)
for a in (90, 210, 330):
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    stab((c * .32, HUB.y + s * .32, 3.31), (c * .27, HUB.y + s * .27, 3.53), .022, 'metal', B, 8)
    D.sphere(.035, (c * .27, HUB.y + s * .27, 3.52), 'gunmetal', n=8, parent=B)
R = rotor
H.cy(.085, .42, (0, 0, -.19), 'metal', n=18, parent=R)
D.lathe([(.12, -.022), (.30, -.018), (.305, .018), (.12, .022)], (0, 0, -.31), 'metal', 'Z', 28, R, closed=True)
D.lathe([(.09, -.11), (.21, -.085), (.23, -.04), (.23, .05), (.18, .08), (.12, .085)], (0, 0, 0), 'gunmetal', 'Z', 28, R)
D.lathe([(.14, .08), (.13, .13), (.08, .17), (.01, .18)], (0, 0, 0), 'paint_dark', 'Z', 20, R)
for k in range(8):
    a = 2 * math.pi * k / 8; H.cy(.02, .03, (math.cos(a) * .17, math.sin(a) * .17, .09), 'metal', n=6, parent=R)
for w in (45, 135, 225, 315):
    c, s = math.cos(math.radians(w)), math.sin(math.radians(w)); M = Matrix.Rotation(math.radians(w), 4, 'Z')
    def W(x, y, z): return M @ V((x, y, z))
    # Blatthalter
    for dz in (.055, -.055):
        platte([W(.16, -.10, dz), W(.56, -.07, dz), W(.68, -.05, dz), W(.68, .07, dz), W(.56, .09, dz), W(.16, .12, dz)], .028, 'gunmetal', R, bevel=.008)
    stab(W(.19, 0, 0), W(.54, 0, 0), .065, 'metal', R, 12)
    stab(W(.28, 0, 0), W(.38, 0, 0), .085, 'gunmetal', R, 12)
    for x in (.56, .64): stab(W(x, .01, -.095), W(x, .01, .095), .022, 'metal', R, 8)
    # Steuerhorn und Stossstange
    stab(W(.34, .05, 0), W(.30, .20, -.02), .028, 'gunmetal', R, 8)
    stab(W(.30, .20, -.02), W(.24, .17, -.30), .018, 'metal', R, 8)
    D.sphere(.032, W(.30, .20, -.02), 'gunmetal', n=8, parent=R); D.sphere(.032, W(.24, .17, -.30), 'gunmetal', n=8, parent=R)
    # Daempfer
    stab(W(.14, -.17, .0), W(.50, -.09, .0), .022, 'metal', R, 8)
    stab(W(.20, -.158, .0), W(.36, -.122, .0), .036, 'paint_dark', R, 10)
    H.blatt(w, 6.9, .40, R, r0=.66, haengen=.24, anstell=6.)

# Heckrotor (dreht um X)
T = heck
H.cy(.075, .14, (0, 0, 0), 'gunmetal', axis='X', n=18, parent=T)
D.lathe([(.06, .07), (.045, .11), (.004, .13)], (0, 0, 0), 'metal', 'X', 14, T)
for k in range(3):
    o = H.blatt(0, 1.16, .21, T, r0=.22, haengen=0, anstell=0, dicke=.11, nasenband=False)
    o.data.transform(Matrix.Rotation(math.radians(k * 120 + 15), 4, 'X') @ Matrix.Rotation(math.radians(-90), 4, 'Y'))
    d = Matrix.Rotation(math.radians(k * 120 + 15), 4, 'X') @ V((0, 0, 1))
    stab(d * .04, d * .24, .035, 'metal', T, 8)
    e = Matrix.Rotation(math.radians(k * 120 + 15), 4, 'X') @ V((.08, .09, .16))
    stab(d * .16, e, .014, 'metal', T, 6); stab(e, V((.11, 0, 0)), .01, 'gunmetal', T, 6)

# ================= Fahrwerk, Stufen, Lasthaken =================
for s in (-1, 1):
    D.tube([(s * 1.28, 2.98, .40), (s * 1.28, 2.82, .22), (s * 1.28, 2.60, .095), (s * 1.28, 2.30, .058), (s * 1.28, -2.05, .058), (s * 1.28, -2.30, .085)], .058, 'gunmetal', n=10, parent=B, smooth=1)
    for y in (1.35, -1.20):
        bx((.10, .24, .05), (s * 1.28, y, .11), 'metal', parent=B)
        bx((.20, .18, .10), (s * .62, y, .855), 'paint_dark', parent=B, bevel=.02)
        D.bolts([(s * .69, y - .06, .905), (s * .69, y + .06, .905)], .018, .014, parent=B)
    for y in (2.0, .2, -1.8): bx((.075, .34, .014), (s * 1.28, y, .006), 'metal', parent=B, bevel=.003)
    # Trittstufe
    D.tube([(s * 1.40, 1.15, .56), (s * 1.40, -.95, .56)], .026, 'metal', n=8, parent=B, smooth=0)
    for k in range(14): bx((.13, .045, .016), (s * 1.34, 1.02 - k * .145, .575), 'paint_dark', parent=B, bevel=.003)
    D.tube([(s * 1.27, 1.15, .56), (s * 1.27, -.95, .56)], .018, 'metal', n=4, parent=B, smooth=0)
    for y in (1.05, -.85):
        D.tube([(s * 1.40, y, .56), (s * 1.24, y, .60), (s * .96, y, .93)], .022, 'metal', n=8, parent=B, smooth=1)
    # Trittkerbe hinten
    D.tube([(s * 1.05, -1.62, 1.30), (s * 1.19, -1.62, 1.30), (s * 1.19, -1.90, 1.30), (s * 1.02, -1.90, 1.30)], .014, 'metal', n=4, parent=B, smooth=1)
for y in (1.35, -1.20):
    D.tube([(-1.28, y, .065), (-1.17, y, .44), (-.95, y, .74), (-.55, y, .835), (.55, y, .835), (.95, y, .74), (1.17, y, .44), (1.28, y, .065)], .064, 'gunmetal', n=10, parent=B, smooth=2)

# Seitentanks
for s in (-1, 1):
    H.huelle([se(y, s * x, z, w, h, 2.6, 16) for y, x, z, w, h in ((-1.28, 1.14, 1.30, .14, .20), (-1.45, 1.17, 1.30, .36, .46), (-1.75, 1.18, 1.31, .42, .54),
              (-2.30, 1.02, 1.36, .40, .52), (-2.65, .84, 1.42, .28, .36), (-2.82, .72, 1.46, .08, .12))], 'paint', B, 'tank')
    H.cy(.055, .05, (s * 1.37, -1.72, 1.45), 'metal', axis='X', n=12, parent=B)
    for y in (-1.6, -2.2):
        P = [V(p) for p in se(y, s * (1.18 if y > -2 else 1.05), 1.31 if y > -2 else 1.35, .425 if y > -2 else .41, .545 if y > -2 else .53, 2.6, 16)]
        P.append(P[0]); c = sum(P[:-1], V()) / 16
        D.tube(P[:-1], .012, 'gunmetal', n=4, parent=B, smooth=0, closed=True)

# Lasthaken mit Rahmen
for x in (-.46, .46):
    for y in (-.55, .55):
        stab((x, y, .90), (x * .18, y * .18, .66), .024, 'gunmetal', B, 8)
        bx((.14, .14, .03), (x, y, .875), 'metal', parent=B)
    stab((x, -.55, .875), (x, .55, .875), .022, 'gunmetal', B, 8)
D.tube([(-.085, -.10, .66), (.085, -.10, .66), (.085, .10, .66), (-.085, .10, .66)], .022, 'gunmetal', n=6, parent=B, smooth=0, closed=True)
bx((.16, .20, .14), (0, 0, .64), 'warn', parent=B, bevel=.025)
D.tube([(0, -.02, .59), (0, -.075, .52), (0, -.035, .455), (0, .045, .47), (0, .055, .53)], .022, 'metal', n=8, parent=B, smooth=2)
stab((0, -.02, .545), (0, .075, .585), .012, 'metal', B)
D.tube([(.08, .05, .68), (.3, .3, .76), (.3, .5, .88)], .012, 'rubber', n=4, parent=B, smooth=2)
D.empty('hook', (0, 0, .50), B)

# Antennen, Leuchten
for y, z, h in ((-4.5, 2.76, .55), (-5.8, 2.71, .42)):
    platte([(0, y + .08, z - .02), (0, y - .10, z - .02), (0, y - .20, z + h), (0, y - .12, z + h)], .022, 'paint_dark', B, bevel=.006)
for y in (2.0, -2.3):
    platte([(0, y + .1, .90 if y > 0 else 1.02), (0, y - .1, .90 if y > 0 else 1.02), (0, y - .2, .66 if y > 0 else .76), (0, y - .1, .66 if y > 0 else .76)], .02, 'paint_dark', B, bevel=.005)
D.tube([(.55, 1.9, 2.70), (.72, 1.9, 2.98), (.82, 1.7, 3.30)], .009, 'gunmetal', n=4, parent=B, smooth=2)
D.tube([(.0, 1.6, 2.83), (.0, -3.0, 3.20), (0, -8.3, 3.42)], .004, 'gunmetal', n=4, parent=B, smooth=0)
for y, z in ((1.6, 2.80), (-3.0, 2.72)): stab((0, y, z - .02), (0, y, z + (.05 if y > 0 else .48)), .012, 'metal', B, 4)
D.sphere(.065, (0, -2.05, 3.10), 'light_red', (1, 1.3, .75), 10, B)
D.sphere(.06, (0, -.6, .86), 'light_red', (1, 1, .6), 10, B)

# ================= Innenraum =================
I = B
D.prism([(-.96, -1.90), (.96, -1.90), (.99, -1.2), (.99, 1.35), (.93, 2.2), (.62, 2.82), (-.62, 2.82), (-.93, 2.2), (-.99, 1.35), (-.99, -1.2)], .05, (0, 0, .945), 'metal', 'XY', .006, 1, I, 'boden')
def riffel(x0, x1, y0, y1, z, st=.125):
    verts, faces = [], []; i = 0
    y = y0
    while y < y1:
        x = x0 + (st / 2 if i % 2 else 0); k = i
        while x < x1:
            a = math.radians(45 if k % 2 else -45); u = V((math.cos(a), math.sin(a), 0)) * .045; v = V((-math.sin(a), math.cos(a), 0)) * .012
            c = V((x, y, z)); n = len(verts)
            verts += [c - u, c + v, c + u, c - v, c - u * .6 + V((0, 0, .007)), c + u * .6 + V((0, 0, .007))]
            faces += [[n, n + 4, n + 1], [n + 1, n + 4, n + 5], [n + 1, n + 5, n + 2], [n + 2, n + 5, n + 3], [n + 3, n + 5, n + 4], [n + 3, n + 4, n]]
            x += st; k += 1
        y += st * .8; i += 1
    H.mesh('riffel', verts, faces, 'metal', I, sharp=50)
riffel(-.90, .90, -1.20, 1.55, .970)
for s in (-1, 1):
    bx((.07, 2.55, .04), (s * .955, .1, .975), 'paint_dark', parent=I)
    for y in (-.8, .1, 1.0):
        for x in (.38, .8): H.cy(.035, .012, (s * x, y + .06, .975), 'gunmetal', n=10, parent=I)
    D.bolts([(s * .955, -1.1 + k * .2, .997) for k in range(13)], .011, .008, parent=I)

# Rueckschott mit Polster
def innen_ring(y, z0):
    i = haut.iy(y); P = [haut.punkt(i, j, -.045) for j in range(J(-56), Jm(J(-56)) + 1)]
    P = [p for p in P if p.z > z0]
    return [V((P[0].x, y, z0))] + P + [V((P[-1].x, y, z0))]
platte(innen_ring(-1.85, .96), .04, 'interior', I, bevel=0)
for z in (2.12, 2.42):
    stab((-.95, -1.82, z), (.95, -1.82, z), .016, 'metal', I, 6)
for x in (-.9, -.3, .3, .9): bx((.05, .03, 1.45), (x, -1.825, 1.72), 'paint_dark', parent=I)
# Spanten an Decke und Wand
for y in (1.45, .10, -1.30):
    i = haut.iy(y)
    D.tube([haut.punkt(i, j, -.07) for j in range(J(48), Jm(J(48)) + 1)], .028, 'interior', n=4, parent=I, smooth=0)
for s in (-1, 1):
    D.tube([(s * .55, 1.3, 2.66), (s * .55, -1.6, 2.66)], .016, 'metal', n=4, parent=I, smooth=0)
    for y in (1.0, .1, -.8):
        D.tube([(s * .55, y - .1, 2.66), (s * .55, y - .06, 2.55), (s * .55, y + .06, 2.55), (s * .55, y + .1, 2.66)], .012, 'fabric_dark', n=4, parent=I, smooth=1)
# Deckenleitungen
for x, r, m in ((-.2, .022, 'rubber'), (-.13, .014, 'fabric_dark'), (.22, .018, 'metal')):
    D.tube([(x, 1.5, 2.72), (x, .1, 2.73), (x * 1.3, -1.3, 2.71), (x * 1.6, -1.82, 2.5)], r, m, n=4, parent=I, smooth=1)
D.sphere(.07, (0, -.55, 2.75), 'light', (1, 1.4, .45), 10, I)

def gurt(pts, b=.05, m='fabric_dark'):
    P = [V(p) for p in pts]
    for a, c in zip(P, P[1:]):
        d = c - a; q = d.to_track_quat('Z', 'Y')
        o = bx((b, .012, d.length), (a + c) / 2, m, parent=I, bevel=.002); o.rotation_euler = q.to_euler()

# Truppenbank hinten
D.tube([(-.90, -1.30, 1.30), (.90, -1.30, 1.30), (.90, -1.76, 1.30), (-.90, -1.76, 1.30)], .024, 'metal', n=6, parent=I, smooth=0, closed=True)
for x in (-.88, -.3, .3, .88):
    stab((x, -1.32, 1.30), (x, -1.38, .97), .018, 'metal', I, 8); stab((x, -1.74, 1.30), (x, -1.40, .99), .014, 'metal', I, 6)
    stab((x, -1.78, 1.30), (x, -1.78, 2.14), .018, 'metal', I, 8)
stab((-.9, -1.78, 2.12), (.9, -1.78, 2.12), .02, 'metal', I, 8)
for x in (-.59, 0, .59):
    D.box((.54, .42, .06), (x, -1.53, 1.33), 'fabric', bevel=.025, parent=I)
    D.box((.54, .05, .62), (x, -1.77, 1.75), 'fabric', bevel=.022, parent=I)
    for dx in (-.15, .15):
        gurt([(x + dx, -1.74, 2.10), (x + dx * .8, -1.735, 1.66), (x + dx * .3, -1.60, 1.375)])
        gurt([(x + dx * 1.7, -1.62, 1.33), (x + dx * 1.5, -1.45, 1.372), (x + dx * .25, -1.47, 1.375)], .055)
    bx((.075, .075, .025), (x, -1.47, 1.385), 'metal', parent=I)
D.empty('seat_pass0', (-.59, -1.50, 1.46), B); D.empty('seat_pass1', (.59, -1.50, 1.46), B)

# Funkgeraet
bx((.54, .15, .30), (-.42, -1.73, 2.28), 'paint_dark', parent=I, bevel=.02)
bx((.50, .012, .26), (-.42, -1.65, 2.28), 'interior', parent=I, bevel=.004)
bx((.20, .012, .075), (-.52, -1.642, 2.34), 'lens', parent=I, bevel=.002)
for k in range(4):
    H.cy(.024, .035, (-.62 + k * .075, -1.63, 2.21), 'gunmetal', axis='Y', n=10, parent=I)
for k in range(5):
    bx((.11, .008, .012), (-.27, -1.642, 2.37 - k * .028), 'gunmetal', parent=I, bevel=0)
H.cy(.012, .012, (-.27, -1.64, 2.20), 'light_red', axis='Y', n=8, parent=I)
bx((.07, .06, .15), (-.08, -1.72, 2.22), 'polymer', parent=I, bevel=.02)
D.tube([(-.16, -1.66, 2.17), (-.12, -1.62, 2.02), (-.07, -1.66, 2.08), (-.08, -1.72, 2.15)], .007, 'rubber', n=4, parent=I, smooth=2)
D.empty('radio', (-.42, -1.63, 2.28), B)
# Feuerloescher, Sanitaetskasten, Netz
H.cy(.072, .34, (.78, -1.76, 2.18), 'light_red', n=14, parent=I, bevel=.03)
H.cy(.028, .07, (.78, -1.76, 2.38), 'gunmetal', n=10, parent=I)
bx((.14, .02, .03), (.78, -1.69, 2.18), 'metal', parent=I)
bx((.30, .10, .24), (.36, -1.78, 2.30), 'fabric_dark', parent=I, bevel=.025)
bx((.12, .012, .035), (.36, -1.724, 2.30), 'light', parent=I, bevel=.001); bx((.035, .014, .12), (.36, -1.724, 2.30), 'light', parent=I, bevel=.001)

# Sitze der Tuerschuetzen
for s, n in ((-1, 'L'), (1, 'R')):
    x = s * .60
    H.cy(.035, .34, (x, .55, 1.14), 'metal', n=10, parent=I)
    H.cy(.14, .025, (x, .55, .985), 'gunmetal', n=16, parent=I)
    D.box((.38, .42, .07), (x, .55, 1.335), 'fabric', bevel=.03, parent=I)
    D.box((.06, .40, .50), (x - s * .22, .55, 1.72), 'fabric', bevel=.028, parent=I)
    for dy in (-.16, .16): stab((x - s * .24, .55 + dy, 1.32), (x - s * .26, .55 + dy, 2.0), .016, 'metal', I, 8)
    for dy in (-.10, .10): gurt([(x - s * .18, .55 + dy, 1.94), (x - s * .175, .55 + dy, 1.55), (x - s * .08, .55 + dy * .5, 1.375)], .045)
    D.empty(f'seat_gun{n}', (x, .55, 1.46), B)
    # Munitionskiste am Boden
    bx((.26, .40, .22), (s * .66, 1.12, 1.08), 'paint_dark', parent=I, bevel=.018)
    bx((.265, .06, .225), (s * .66, 1.04, 1.08), 'warn', parent=I, bevel=.004)

# ---- Cockpit ----
def pilotensitz(x):
    for dx in (-.19, .19):
        stab((x + dx, 2.05, .97), (x + dx, 2.05, 1.36), .022, 'metal', I, 8); stab((x + dx, 2.38, .97), (x + dx, 2.34, 1.34), .022, 'metal', I, 8)
        stab((x + dx, 2.05, 1.36), (x + dx, 1.93, 2.22), .022, 'metal', I, 8)
    D.box((.46, .44, .09), (x, 2.23, 1.38), 'fabric_dark', bevel=.035, parent=I)
    D.box((.44, .08, .72), (x, 2.015, 1.80), 'fabric_dark', (7, 0, 0), bevel=.03, parent=I)
    D.box((.50, .05, .78), (x, 1.955, 1.80), 'paint_dark', (7, 0, 0), bevel=.02, parent=I)
    D.box((.26, .09, .17), (x, 1.96, 2.24), 'leather', (7, 0, 0), bevel=.035, parent=I)
    for dx in (-.11, .11): gurt([(x + dx, 2.04, 2.13), (x + dx * .9, 2.085, 1.74), (x + dx * .4, 2.16, 1.43)])
    for dx in (-.21, .21): gurt([(x + dx, 2.16, 1.41), (x + dx * .2, 2.24, 1.432)], .055)
    bx((.07, .07, .025), (x, 2.24, 1.44), 'metal', parent=I)
    # Steuerknueppel
    H.cy(.06, .05, (x, 2.66, .99), 'rubber', r2=.025, n=12, parent=I)
    D.tube([(x, 2.66, 1.0), (x, 2.70, 1.22), (x, 2.60, 1.46), (x, 2.57, 1.54)], .019, 'gunmetal', n=8, parent=I, smooth=2)
    D.tube([(x, 2.575, 1.52), (x, 2.555, 1.60), (x, 2.565, 1.655)], .032, 'polymer', n=8, parent=I, smooth=2)
    D.sphere(.016, (x, 2.535, 1.665), 'light_red', n=8, parent=I)
    bx((.02, .02, .05), (x, 2.60, 1.59), 'metal', parent=I, bevel=.003)
    # Pitchhebel
    cx = x - .30
    D.tube([(cx, 2.05, 1.08), (cx, 2.30, 1.22), (cx, 2.50, 1.38)], .019, 'gunmetal', n=8, parent=I, smooth=1)
    D.tube([(cx, 2.48, 1.365), (cx, 2.62, 1.47)], .032, 'polymer', n=8, parent=I, smooth=0)
    bx((.06, .08, .14), (cx, 2.05, 1.04), 'paint_dark', parent=I)
    # Pedale
    for dx in (-.15, .15):
        bx((.11, .03, .17), (x + dx, 3.18, 1.13), 'metal', (-22, 0, 0), I, .006)
        for k in range(4): bx((.10, .012, .012), (x + dx, 3.157 - k * .001 + (k - 1.5) * .015, 1.13 + (k - 1.5) * .037), 'rubber', (-22, 0, 0), I, 0)
        stab((x + dx, 3.20, 1.12), (x + dx * .7, 3.30, 1.0), .014, 'gunmetal', I, 6)
    stab((x - .2, 3.30, 1.0), (x + .2, 3.30, 1.0), .02, 'gunmetal', I, 8)
    stab((x, 2.94, .95), (x, 3.30, 1.0), .03, 'gunmetal', I, 8)
pilotensitz(.52); pilotensitz(-.52)
D.empty('seat_driver', (.52, 2.22, 1.52), B)
D.empty('cam_driver', (.52, 2.34, 2.22), B)

# Instrumentenbrett (niedrig: freie Sicht nach vorne und durch die Kinnfenster)
PY = 3.36
DZ = -.11
D.prism([(-.70, 1.50), (-.30, 1.46), (-.16, 1.28), (.16, 1.28), (.30, 1.46), (.70, 1.50), (.74, 1.66), (.62, 1.78), (.24, 1.80), (.10, 1.74), (-.10, 1.74), (-.24, 1.80), (-.62, 1.78), (-.74, 1.66)],
        .09, (0, PY, DZ), 'interior', 'XZ', .012, 1, I, 'brett')
for x0, x1 in ((-.66, -.20), (.20, .66)):
    D.tube([(x0, PY - .02, 1.775 + DZ), (x0 + .06, PY - .09, 1.805 + DZ), (x1 - .06, PY - .09, 1.805 + DZ), (x1, PY - .02, 1.775 + DZ)], .016, 'leather', n=6, parent=I, smooth=1)
    platte([(x0 + .02, PY - .085, 1.803 + DZ), (x1 - .02, PY - .085, 1.803 + DZ), (x1, PY + .06, 1.795 + DZ), (x0, PY + .06, 1.795 + DZ)], .018, 'paint_dark', I, bevel=.004)
def uhr(x, z, r, a):
    H.cy(r, .022, (x, PY - .052, z), 'gunmetal', axis='Y', n=16, parent=I)
    H.cy(r * .80, .01, (x, PY - .064, z), 'paint_dark', axis='Y', n=16, parent=I, bevel=0)
    for k in range(8):
        b = 2 * math.pi * k / 8; bx((.004, .003, .012), (x + math.sin(b) * r * .65, PY - .070, z + math.cos(b) * r * .65), 'light', (0, math.degrees(b), 0), I, 0)
    bx((.006, .003, r * .7), (x + math.sin(a) * r * .28, PY - .072, z + math.cos(a) * r * .28), 'light', (0, math.degrees(a), 0), I, 0)
    H.cy(.007, .008, (x, PY - .073, z), 'metal', axis='Y', n=8, parent=I)
for s in (-1, 1):
    for x, z, r, a in ((.37, 1.69, .058, .6), (.51, 1.69, .058, -1.9), (.64, 1.66, .048, 2.4), (.37, 1.56, .050, -.4), (.49, 1.56, .050, 1.4), (.61, 1.55, .042, 3.0)):
        uhr(s * x, z + DZ, r, a * s)
    for k in range(5): H.cy(.011, .03, (s * (.34 + k * .055), PY - .055, 1.49 + DZ), 'metal', axis='Y', n=6, parent=I)
for z, h in ((1.535, .13), (1.365, .15)):
    bx((.30, .03, h), (0, PY - .048, z), 'paint_dark', parent=I, bevel=.012)
    bx((.21, .006, h - .045), (0, PY - .066, z), 'lens', parent=I, bevel=.002)
    for k in range(4):
        for x in (-.128, .128): bx((.022, .012, .016), (x, PY - .066, z - h / 2 + .025 + k * (h - .05) / 3), 'metal', parent=I, bevel=0)
for k, m in enumerate(('warn', 'light_red', 'warn', 'light', 'warn')): bx((.035, .008, .018), (-.09 + k * .045, PY - .062, 1.73 + DZ), m, parent=I, bevel=0)
# Mittelkonsole
D.box((.28, .72, .34), (0, 2.66, 1.14), 'interior', bevel=.02, parent=I)
stab((0, 3.02, 1.14), (0, PY - .02, 1.26), .05, 'interior', I, 8)
for s in (-1, 1): stab((s * .5, PY, 1.40), (s * .75, 3.35, 1.02), .022, 'interior', I, 6)
for j, y in enumerate((2.40, 2.56, 2.72, 2.88)):
    bx((.25, .13, .012), (0, y, 1.315), 'paint_dark', parent=I, bevel=.003)
    for k in range(4):
        H.cy(.012 if j % 2 else .018, .025, (-.08 + k * .055, y, 1.33), 'metal' if j % 2 else 'gunmetal', n=8, parent=I)
# Deckenpaneel und Kompass
bx((.46, .62, .06), (0, 2.34, 2.69), 'interior', parent=I, bevel=.015)
for j in range(5):
    for k in range(6):
        H.cy(.009, .03, (-.16 + k * .064, 2.11 + j * .11, 2.65), 'metal', n=6, parent=I, bevel=0)
bx((.09, .07, .075), (0, 3.62, 2.33), 'paint_dark', parent=I, bevel=.012)
bx((.06, .006, .045), (0, 3.58, 2.33), 'lens', parent=I, bevel=0)

# ================= Tuer-MGs =================
for s, n in ((-1, 'L'), (1, 'R')):
    P = V((s * 1.43, .55, 1.50))
    D.tube([(s * 1.06, 1.24, 1.00), (s * 1.30, 1.20, 1.13), (s * 1.43, .90, 1.22), (P.x, .55, 1.27)], .033, 'gunmetal', n=8, parent=B, smooth=1)
    stab((s * 1.14, 1.27, 1.66), (s * 1.42, .88, 1.23), .022, 'gunmetal', B, 8)
    stab((P.x, P.y, 1.22), (P.x, P.y, 1.50), .038, 'metal', B, 12)
    bx((.10, .10, .09), (s * 1.06, 1.24, 1.02), 'metal', parent=B)
    Y = D.empty(f'gun{n}_yaw', P, rot=(0, 0, -90 * s))
    H.cy(.062, .05, (0, 0, .025), 'metal', n=16, parent=Y)
    bx((.17, .07, .04), (0, 0, .065), 'gunmetal', parent=Y)
    for x in (-.078, .078): bx((.02, .075, .20), (x, 0, .165), 'gunmetal', parent=Y, bevel=.006)
    Q = D.empty(f'gun{n}_pitch', (0, 0, .22), Y)
    H.cy(.017, .19, (0, 0, 0), 'metal', axis='X', n=10, parent=Q)
    bx((.105, .44, .115), (0, -.01, .005), 'gunmetal', parent=Q, bevel=.014)
    bx((.085, .30, .03), (0, -.04, .075), 'paint_dark', parent=Q, bevel=.008)
    bx((.11, .10, .012), (0, .05, .093), 'gunmetal', parent=Q)
    D.lathe([(.042, .20), (.042, .46), (.026, .48)], (0, 0, .005), 'paint_dark', 'Y', 14, Q)
    for k in range(5): H.cy(.047, .018, (0, .25 + k * .048, .005), 'gunmetal', axis='Y', n=14, parent=Q, bevel=.002)
    H.cy(.020, .40, (0, .63, .005), 'gunmetal', axis='Y', n=12, parent=Q)
    H.rohr_offen((0, .80, .005), (0, .90, .005), .026, .036, .012, 'gunmetal', Q, n=12, tiefe=.7)
    D.tube([(0, .24, -.05), (0, .60, -.022)], .010, 'gunmetal', n=4, parent=Q, smooth=0)
    for x in (-.072, .072):
        D.tube([(x * .5, -.23, .0), (x, -.29, .035), (x, -.30, -.085)], .014, 'metal', n=6, parent=Q, smooth=1)
        D.tube([(x, -.297, .01), (x, -.30, -.08)], .023, 'polymer', n=8, parent=Q, smooth=0)
    bx((.02, .05, .035), (0, -.25, -.005), 'warn', parent=Q, bevel=.004)
    # Kimme und Ringkorn
    D.tube([(math.cos(a) * .045, .44, .135 + math.sin(a) * .045) for a in [2 * math.pi * i / 12 for i in range(12)]], .005, 'gunmetal', n=4, parent=Q, smooth=0, closed=True)
    stab((0, .44, .045), (0, .44, .09), .006, 'gunmetal', Q, 4)
    for x in (-.02, .02): bx((.008, .02, .045), (x, -.17, .115), 'gunmetal', parent=Q, bevel=0)
    # Kasten und Gurt (links der Waffe)
    bx((.13, .20, .19), (-.165, .01, -.07), 'paint_dark', parent=Q, bevel=.014)
    bx((.134, .05, .194), (-.165, .06, -.07), 'warn', parent=Q, bevel=.003)
    bx((.05, .16, .02), (-.08, .01, -.11), 'metal', parent=Q)
    for k in range(7):
        a = k / 6; c = V((-.17 + .11 * a, .05, .035 + .045 * math.sin(a * math.pi * .8)))
        H.cy(.010, .075, c, 'brass', axis='Y', n=8, parent=Q, bevel=.001, seg=1)
    D.empty(f'muzzle{n}', (0, .91, .005), Q)
    D.empty(f'cam_gun{n}', (s * .90, .55, 2.14), B)
D.empty('exhaust', (.87, -2.58, 3.11), B)

# ================= Ausgabe =================
args = sys.argv[1:]
D.merge_by_parent()
print('DREIECKE', D.tris())
if '--check' in args:
    H.sicht((.52, 2.34, 2.22), (-30, 30), (-60, 15), titel='cam_driver')
    H.sicht((-.90, .55, 2.14), (-40, 40), (-45, 15), richtung=90, titel='cam_gunL')
    H.sicht((.90, .55, 2.14), (-40, 40), (-45, 15), richtung=-90, titel='cam_gunR')
    rest = H.netze_unter(body)
    H.rotorfreiheit(rotor, rest)
    H.heckfreiheit(heck, rest, 1.16)
    bt, _ = H.baum(rest)
    for n, s in (('L', -1), ('R', 1)):
        Y, Q = bpy.data.objects[f'gun{n}_yaw'], bpy.data.objects[f'gun{n}_pitch']; ruhe = Y.rotation_euler.z; schlecht = []; tief = 9e9
        for yaw in (-60, -40, -20, 0, 20, 40, 60):
            for pitch in (20, 0, -20, -45):
                Y.rotation_euler.z = ruhe + math.radians(yaw); Q.rotation_euler.x = math.radians(pitch); bpy.context.view_layer.update()
                t, _ = H.baum(H.netze_unter(Q))
                if t.overlap(bt): schlecht.append((yaw, pitch))
                tief = min(tief, min((o.matrix_world @ v.co).z for o in H.netze_unter(Q) for v in o.data.vertices))
        Y.rotation_euler.z = ruhe; Q.rotation_euler.x = 0; bpy.context.view_layer.update()
        print(f'GUN {n} yaw +-60, pitch +20..-45: Kollision mit Zelle bei {schlecht or "keiner Stellung"}; tiefster Punkt {tief:.2f} m')
    H.knotenliste()
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            zs = [(o.matrix_world @ v.co) for v in o.data.vertices]
            print('BOX', o.name, [round(min(p[i] for p in zs), 2) for i in range(3)], [round(max(p[i] for p in zs), 2) for i in range(3)])
if '--export' in args:
    D.bake_masks(max_edge=.5, ao_dist=.55, samples=18, height=(0, 2.6))
    print('DREIECKE nach bake', D.tris())
    D.export(H.ROOT + '/public/assets/models/reiher.glb')
ANSICHT = {
    'vorne': dict(target=(0, -1.5, 2.0), dist=20, yaw=38, pitch=12, lens=60),
    'seite': dict(target=(0, -2.5, 2.1), dist=27, yaw=90, pitch=2, lens=68),
    'hinten': dict(target=(0, -2.5, 2.2), dist=21, yaw=-142, pitch=22, lens=58),
    'tuer': dict(target=(-.8, 0, 1.6), dist=6.2, yaw=-70, pitch=8, lens=45),
    'kopf': dict(target=(0, -.6, 3.2), dist=6.0, yaw=55, pitch=22, lens=55),
    'bug': dict(target=(0, 3.0, 1.6), dist=6.5, yaw=30, pitch=6, lens=55),
    'heck': dict(target=(0, -7.6, 2.6), dist=7.5, yaw=65, pitch=10, lens=55),
    'cam_driver': dict(cam=((.52, 2.34, 2.22), 180, 14, 18)),
    'cam_gunL': dict(cam=((-.90, .55, 2.14), 90, 16, 20)),
}
H.vorschau('reiher', ANSICHT, [a for a in args if a in ANSICHT])
