"""Hornisse: schwerer Tandem-Kampfheli (eigener Entwurf). Baut public/assets/models/hornisse.glb.

Aufruf: python hornisse.py [--export] [--check] [ansicht ...]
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
HUB = V((0, -.30, 3.80))
rotor = D.empty('rotor_main', HUB)
THUB = V((0, -6.85, 2.30))
heck = D.empty('rotor_tail', THUB)
TUR = V((0, 3.45, 1.12))
bx, stab, platte, cy = H.bx, H.stab, H.platte, H.cy

# ================= Zelle: facettierte Panzerhaut =================
#       y     wb   zb    wc   zc    ws   zs    wt   zsh   zt
ZELLE = [(4.90, .10, 1.55, .20, 1.66, .18, 1.76, .10, 1.86, 1.90),
         (4.60, .24, 1.34, .44, 1.55, .42, 1.78, .27, 2.06, 2.13),
         (4.05, .34, 1.20, .58, 1.52, .56, 1.90, .37, 2.50, 2.60),
         (3.15, .40, 1.14, .65, 1.50, .61, 2.00, .41, 2.66, 2.76),
         (2.70, .42, 1.13, .66, 1.52, .63, 2.32, .43, 3.06, 3.15),
         (2.15, .44, 1.12, .68, 1.55, .64, 2.42, .44, 3.18, 3.28),
         (1.35, .46, 1.12, .70, 1.60, .64, 2.45, .42, 3.12, 3.22),
         (.60, .48, 1.12, .72, 1.66, .62, 2.48, .40, 2.86, 2.95),
         (-1.00, .46, 1.18, .68, 1.70, .54, 2.38, .34, 2.70, 2.78),
         (-2.40, .28, 1.55, .44, 1.92, .34, 2.33, .22, 2.52, 2.57),
         (-3.20, .19, 1.80, .28, 2.05, .22, 2.33, .14, 2.45, 2.48)]

def halb(y):
    wb, zb, wc, zc, ws, zs, wt, zsh, zt = H.interp(ZELLE, y)
    return [(0, zb), (wb, zb), (wc, zc), (ws, zs), (wt, zsh), (0, zt)]

def ring(y):
    p = halb(y); r = []
    for k in range(5):
        a, b = p[k], p[k + 1]; r += [a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)]
    r.append(p[5])
    return [V((x, y, z)) for x, z in r] + [V((-x, y, z)) for x, z in reversed(r[1:-1])]

YS = [4.90, 4.75, 4.60, 4.35, 4.05, 3.95, 3.60, 3.15, 2.95, 2.70, 2.42, 2.15, 1.75, 1.35, .95, .60, .05, -.50, -1.00, -1.70, -2.40, -2.80, -3.20]
haut = H.Haut(ring, YS)

def klasse(y, p):
    j = haut.j; s = j // 2 if j < 10 else (19 - j) // 2   # 0 Boden .. 4 Dach
    if 2.95 < y:
        if s >= 3: return 'glass'
        if s == 2 and y > 3.60: return 'glass'
        if s <= 1 and y > 3.95: return 'glass'
    elif y > 1.35 and s >= 3: return 'glass'
    if s == 0: return 'paint_dark'
    return 'paint'

haut.bauen(klasse, dicke=.05, parent=B, rahmen=.026, kappen=(False, True), sharp=22)
# Stirnscheibe
vorn = haut.P[0]
H.mesh('stirn', vorn, [list(range(len(vorn) - 1, -1, -1))], 'glass', B, smooth=False)
f = bpy.data.objects['stirn'].data
if f.polygons[0].normal.y < 0: f.flip_normals()
D.tube(vorn, .016, 'paint_dark', n=4, parent=B, smooth=0, closed=True)

# Holme der Kanzeln
def holm(j, y0, y1, r=.022): D.tube([p for p in haut.laengslinie(j, y0, y1)[0]], r, 'paint_dark', n=4, parent=B, smooth=0)
def bogen(y, j0, j1, r=.026): D.tube(haut.ringlinie(y, range(j0, j1 + 1))[0], r, 'paint_dark', n=4, parent=B, smooth=0)
for j in (8, 12): holm(j, 3.15, 4.90, .018); holm(j, 1.35, 3.15, .024)
for j in (4, 16): holm(j, 3.95, 4.90, .018)
holm(6, 3.95, 4.90, .018); holm(14, 3.95, 4.90, .018)
bogen(4.05, 6, 14, .014)
bogen(1.35, 6, 14, .034); bogen(3.15, 6, 14, .022)

# Fugen und Nieten
def naht(pn, niet=True, v=.035, abst=.14):
    H.fuge(pn, B, w=.012, off=.004)
    if niet: H.nieten(pn, abst, off=.001, parent=B, versatz=v)
for y in (.60, -1.00, -2.40):
    naht(haut.ringlinie(y, range(0, 21)), v=.04)
naht(haut.ringlinie(2.95, range(0, 7))); naht(haut.ringlinie(2.95, range(14, 21)))
naht(haut.ringlinie(1.35, range(0, 7))); naht(haut.ringlinie(1.35, range(14, 21)))
for j in (4, 16): naht(haut.laengslinie(j, -3.2, 3.60), v=.035 if j == 4 else -.035)
for j in (6, 14): naht(haut.laengslinie(j, -2.4, 3.60), v=-.035 if j == 6 else .035)

# Aufgesetzte Panzerplatten mit Schrauben
def seite(y, k, u, off=.02):
    """Punkt auf der Facette k (0..4) rechts, u 0..1."""
    p = halb(y); a, b = V((p[k][0], p[k][1])), V((p[k + 1][0], p[k + 1][1])); q = a.lerp(b, u); d = (b - a).normalized()
    return V((q.x + d.y * off, y, q.y - d.x * off))
def panzer(y0, y1, k, u0, u1, m='paint'):
    for s in (1, -1):
        pts = [seite(y0, k, u0), seite(y1, k, u0), seite(y1, k, u1), seite(y0, k, u1)]
        pts = [V((s * p.x, p.y, p.z)) for p in pts]
        if s < 0: pts.reverse()
        platte(pts, .028, m, B, bevel=.008)
        c = sum(pts, V()) / 4
        D.bolts([p.lerp(c, .12) + V((s * .016, 0, 0)) for p in pts], .016, .012, 'X', parent=B)
panzer(2.20, 2.88, 2, .14, .80); panzer(1.45, 2.12, 2, .14, .80)
panzer(3.08, 3.55, 2, .12, .82)
panzer(-.90, -.15, 1, .10, .85)

# Nase: Sensorstutzen, Pitotrohre, Drahtschneider
for s in (-1, 1):
    D.tube([(s * .40, 4.52, 1.55), (s * .56, 4.62, 1.55), (s * .56, 5.02, 1.55)], .013, 'metal', n=4, parent=B, smooth=1)
    bx((.035, .14, .07), (s * .40, 4.50, 1.55), 'gunmetal', parent=B)
platte([(0, 1.22, 3.21), (0, 1.52, 3.46), (0, 1.42, 3.19)], .025, 'gunmetal', B, bevel=0)

# ================= Heckausleger =================
BOOM = [(-3.00, .22, 1.76, 2.50), (-4.60, .16, 1.98, 2.52), (-6.08, .11, 2.13, 2.54)]
def acht(y, off=0.):
    w, lo, hi = H.interp(BOOM, y); w += off; lo -= off; hi += off; h = hi - lo
    return [V((x, y, z)) for x, z in ((w * .5, lo), (w, lo + h * .25), (w, hi - h * .3), (w * .5, hi), (-w * .5, hi), (-w, hi - h * .3), (-w, lo + h * .25), (-w * .5, lo))]
H.huelle([acht(y) for y in (-3.0, -3.8, -4.6, -5.4, -6.08)], 'paint', B, 'ausleger', sharp=25)
for y in (-3.6, -4.3, -5.0, -5.7):
    P = acht(y); P.append(P[0]); c = sum(P[:-1], V()) / 8
    naht((P, [(p - c).normalized() for p in P]), v=.03, abst=.09)
H.huelle([[V((x, y, z + H.interp(BOOM, y)[2])) for x, z in ((-.07, -.02), (-.05, .08), (.05, .08), (.07, -.02))] for y in (-2.9, -4.5, -6.02)], 'paint_dark', B, 'wellentunnel', sharp=25)
for y in (-3.5, -4.3, -5.1, -5.8):
    z = H.interp(BOOM, y)[2] + .085; bx((.15, .06, .035), (0, y, z), 'metal', parent=B)
# Taeuschkoerperwerfer
for s in (-1, 1):
    bx((.09, .46, .26), (s * .23, -3.75, 2.14), 'paint_dark', parent=B, bevel=.012)
    for i in range(6):
        for k in range(3):
            bx((.012, .05, .05), (s * .279, -3.93 + i * .072, 2.06 + k * .075), 'gunmetal', parent=B)

# Ummantelter Heckrotor: Ring, Finne, Stator
PROF = [(.66, -.15), (.70, -.19), (.79, -.18), (.87, -.09), (.87, .09), (.79, .18), (.70, .19), (.66, .15)]
NR = 32
def rr(a, r, x): return V((x, THUB.y + math.cos(a) * r, THUB.z + math.sin(a) * r))
H.huelle([[rr(2 * math.pi * i / NR, r, x) for r, x in PROF] for i in range(NR + 1)], 'paint', B, 'mantel', kappen=False, sharp=30)
for r, x in ((.79, .186), (.79, -.186)):
    H.nieten(([rr(2 * math.pi * i / NR, r, x) for i in range(NR + 1)], [V((1 if x > 0 else -1, 0, 0))] * (NR + 1)), .13, parent=B, versatz=0)
for a in (math.radians(90), math.radians(215), math.radians(325)):
    stab(rr(a, .09, -.15), rr(a + .12, .68, -.15), .028, 'gunmetal', B, 8)
cy(.11, .08, (-.15, THUB.y, THUB.z), 'gunmetal', axis='X', n=16, parent=B)
platte([(0, -6.12, 2.96), (0, -7.00, 3.66), (0, -7.62, 3.66), (0, -7.55, 2.88), (0, -7.05, 3.08), (0, -6.55, 3.08)], .14, 'paint', B, bevel=.035)
platte([(0, -6.93, 3.655), (0, -7.61, 3.655), (0, -7.595, 3.52), (0, -6.76, 3.52)], .152, 'warn', B, bevel=.004)
D.sphere(.06, (0, -7.35, 3.70), 'light_red', (1, 1.5, .8), 10, B)
platte([(0, -6.50, 1.55), (0, -7.25, 1.55), (0, -7.05, 1.18), (0, -6.66, 1.18)], .08, 'paint', B, bevel=.02)

# Heckrotor (um X): 9 Blaetter
T = heck
cy(.12, .16, (0, 0, 0), 'gunmetal', axis='X', n=18, parent=T)
D.lathe([(.11, .08), (.08, .14), (.008, .175)], (0, 0, 0), 'metal', 'X', 16, T)
for k in range(9):
    M = Matrix.Rotation(2 * math.pi * k / 9, 4, 'X')
    pts = [M @ V(p) for p in ((.016, -.05, .11), (-.016, .05, .11), (-.008, .085, .63), (.008, -.075, .63))]
    platte(pts, .014, 'paint_dark', T, bevel=0)
    stab(M @ V((0, 0, .08)), M @ V((0, 0, .17)), .022, 'metal', T, 6)

# Hoehenleitwerk (haengend) mit geneigten Endscheiben
H.fluegel([((x, -5.10 - abs(x) * .22, 2.34 - abs(x) * .20), (0, -.66 + abs(x) * .16, 0), (x * .2, 0, 1)) for x in (-1.40, -.7, 0, .7, 1.40)], 'paint', B, 'leitwerk', .11, 6)
for s in (-1, 1):
    st = [((s * 1.36, -5.66, 1.78), (0, -.30, 0), (1, 0, -s * .25)), ((s * 1.43, -5.38, 2.08), (0, -.60, 0), (1, 0, -s * .25)),
          ((s * 1.60, -5.82, 2.68), (0, -.34, 0), (1, 0, -s * .25))]
    H.fluegel(st, 'paint', B, 'endscheibe', .10, 5)
    platte([(s * 1.557, -5.68, 2.53), (s * 1.6, -5.82, 2.69), (s * 1.6, -6.16, 2.69), (s * 1.557, -6.12, 2.53)], .055, 'warn', B, bevel=0)

# ================= Triebwerke und Getriebe =================
def se(y, x, z, w, h, e=4.0, n=16): return D.superellipse(y, w, h, z, e, n, x)
H.huelle([se(y, 0, z, w, h, 3.6, 16) for y, w, h, z in ((1.33, .60, .25, 3.02), (.80, .80, .66, 2.98), (-.10, .86, .80, 3.02), (-1.00, .74, .66, 2.96), (-2.20, .46, .36, 2.66), (-3.05, .24, .20, 2.48))], 'paint', B, 'getriebehaube', sharp=25)
for s in (-1, 1):
    x = s * .93
    H.huelle([se(y, x, z, w, h) for y, w, h, z in ((.72, .60, .64, 2.40), (.35, .68, .72, 2.42), (-.90, .66, .70, 2.42), (-1.45, .52, .54, 2.44), (-1.72, .38, .40, 2.46))], 'paint', B, 'gondel', sharp=30)
    # Anschluss zum Rumpf
    H.huelle([se(y, s * .66, 2.30, .40, h, 3.0, 12) for y, h in ((.55, .30), (.2, .46), (-1.0, .46), (-1.4, .24))], 'paint', B, 'schulter')
    # Einlauf mit Fangkragen und Gitter
    H.huelle([se(y, x, 2.40, w, h) for y, w, h in ((.70, .62, .66), (.92, .58, .62), (.93, .48, .52), (.76, .44, .48))], 'gunmetal', B, 'kragen', kappen=False, sharp=30)
    platte([V(p) for p in se(.77, x, 2.40, .45, .49)], .012, 'paint_dark', B, bevel=0)
    for k in range(-2, 3):
        stab((x + k * .085, .90, 2.17), (x + k * .085, .90, 2.63), .010, 'metal', B, 4)
    for z in (2.30, 2.50): stab((x - .23, .905, z), (x + .23, .905, z), .010, 'metal', B, 4)
    # Abgasduese mit Infrarotblende
    a, b = V((x, -1.66, 2.46)), V((s * 1.22, -2.22, 2.74)); d = (b - a).normalized()
    H.rohr_offen(a, b, .20, .17, .025, 'gunmetal', B, n=12, tiefe=.9)
    for t in (.45, .72):
        c = a.lerp(b, t); H.rohr_offen(c, c + d * .07, .235 - t * .05, .23 - t * .05, .025, 'metal', B, n=12, tiefe=.6)
    # Lueftungsschlitze, Fugen, Deckel
    for k in range(6):
        bx((.016, .04, .30), (x + s * .338, .05 - k * .10, 2.42), 'paint_dark', (25, 0, 0), B)
    for y in (.30, -.75):
        P = [V(p) for p in se(y, x, 2.42, .675, .715)]; P.append(P[0])
        naht((P, [(p - V((x, y, 2.42))).normalized() for p in P]), v=.03, abst=.11)
    bx((.36, .55, .03), (x, -.30, 2.78), 'paint_dark', parent=B)
    D.bolts([(x + dx, -.30 + dy, 2.80) for dx in (-.14, .14) for dy in (-.22, .22)], .016, .012, parent=B)
D.empty('exhaust', (1.26, -2.30, 2.78), B)
HAUBE = ((1.33, .60, .25, 3.02), (.80, .80, .66, 2.98), (-.10, .86, .80, 3.02), (-1.00, .74, .66, 2.96), (-2.20, .46, .36, 2.66), (-3.05, .24, .20, 2.48))
for y in (.55, -.62, -1.45):
    w, h, z = H.interp(HAUBE, y)
    P = [V(p) for p in se(y, 0, z, w + .012, h + .012, 3.6, 16)][:9]
    naht((P, [(p - V((0, y, z))).normalized() for p in P]), v=.028, abst=.1)
for s in (-1, 1):
    for k in range(5):
        y = -.02 - k * .09; w, h, z = H.interp(HAUBE, y)
        bx((.02, .035, .22), (s * (w / 2 + .004), y, z + .02), 'paint_dark', (22, 0, 0), B)
    D.tube([(s * .24, .42, 3.33), (s * .24, .42, 3.45), (s * .24, .05, 3.45), (s * .24, .05, 3.37)], .012, 'metal', n=4, parent=B, smooth=1)
    bx((.16, .34, .035), (s * .17, -1.12, 3.27), 'paint_dark', (-7, 0, 0), B)

# ================= Rotorkopf: fuenf Blaetter =================
cy(.20, .12, (0, HUB.y, 3.42), 'gunmetal', n=20, parent=B)
cy(.11, .26, (0, HUB.y, 3.52), 'metal', n=18, parent=B)
D.lathe([(.13, -.025), (.29, -.02), (.295, .018), (.13, .022)], (0, HUB.y, 3.53), 'gunmetal', 'Z', 24, B, closed=True)
for a in (90, 210, 330):
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    stab((c * .34, HUB.y + s * .34, 3.34), (c * .25, HUB.y + s * .25, 3.52), .022, 'metal', B, 8)
R = rotor
cy(.09, .36, (0, 0, -.16), 'metal', n=18, parent=R)
D.lathe([(.11, -.018), (.27, -.015), (.275, .015), (.11, .018)], (0, 0, -.22), 'metal', 'Z', 24, R, closed=True)
def fuenfeck(r, z, dreh=0): return [V((math.cos(math.radians(54 + 72 * i + dreh)) * r, math.sin(math.radians(54 + 72 * i + dreh)) * r, z)) for i in range(5)]
H.huelle([fuenfeck(.30, -.075), fuenfeck(.34, -.03), fuenfeck(.34, .045), fuenfeck(.22, .10)], 'gunmetal', R, 'nabe', sharp=25)
H.huelle([fuenfeck(.17, .10, 36), fuenfeck(.15, .15, 36), fuenfeck(.07, .19, 36)], 'paint_dark', R, 'haube', sharp=25)
for p in fuenfeck(.24, .10, 36): cy(.028, .04, p, 'metal', n=8, parent=R)
for w in range(54, 360, 72):
    M = Matrix.Rotation(math.radians(w), 4, 'Z')
    def W(x, y, z): return M @ V((x, y, z))
    platte([W(.24, -.11, 0), W(.52, -.075, 0), W(.52, .075, 0), W(.24, .11, 0)], .07, 'gunmetal', R, bevel=.012)
    stab(W(.46, 0, 0), W(.70, 0, 0), .07, 'metal', R, 12)
    stab(W(.52, 0, 0), W(.60, 0, 0), .092, 'gunmetal', R, 12)
    for x in (.66, .73): stab(W(x, .01, -.085), W(x, .01, .085), .021, 'metal', R, 8)
    stab(W(.50, .06, 0), W(.44, .20, -.01), .026, 'gunmetal', R, 8)
    stab(W(.44, .20, -.01), W(.24, .10, -.21), .017, 'metal', R, 8)
    stab(W(.30, -.20, .0), W(.68, -.09, .0), .020, 'metal', R, 8); stab(W(.36, -.18, .0), W(.54, -.13, .0), .036, 'paint_dark', R, 10)
    H.blatt(w, 6.2, .38, R, r0=.74, haengen=.19, anstell=6.)

# ================= Stummelfluegel und Bewaffnung =================
for s in (-1, 1):
    H.fluegel([((s * .55, .98, 1.86), (0, -1.12, 0), (0, 0, 1)), ((s * 1.55, .84, 1.80), (0, -.94, 0), (0, 0, 1)), ((s * 2.34, .72, 1.75), (0, -.76, 0), (0, 0, 1))], 'paint', B, 'stummel', .13, 7)
    # Raketenbehaelter: sieben offene Rohre
    x, z = s * 1.52, 1.38; vorne = 1.30
    H.rohr_offen((x, -.35, z), (x, vorne, z), .285, .285, .028, 'paint_dark', B, n=20, innen='gunmetal', tiefe=.2)
    D.lathe([(.10, -.66), (.20, -.55), (.285, -.35)], (x, 0, z), 'paint_dark', 'Y', 20, B)
    for y in (-.20, .45, 1.12): H.rohr_offen((x, y, z), (x, y + .09, z), .297, .297, .02, 'metal', B, n=20, tiefe=.3)
    for dx, dz in [(0, 0)] + [(math.cos(a) * .172, math.sin(a) * .172) for a in [math.pi / 3 * i for i in range(6)]]:
        H.rohr_offen((x + dx, vorne - .42, z + dz), (x + dx, vorne + .015, z + dz), .078, .078, .014, 'metal', B, n=10, tiefe=.75)
        D.lathe([(.048, 0), (.042, .05), (.006, .13)], (x + dx, vorne - .20, z + dz), 'warn', 'Y', 8, B)
    bx((.10, .72, .12), (x, .36, 1.70), 'gunmetal', parent=B, bevel=.02)
    D.empty('rocket_' + ('L' if s < 0 else 'R'), (x, vorne + .03, z), B)
    # Aussenlast: vier versiegelte Lenkflugkoerper
    x = s * 2.14
    bx((.07, .60, .24), (x, .34, 1.62), 'gunmetal', parent=B, bevel=.015)
    bx((.34, .08, .34), (x, .72, 1.34), 'metal', parent=B); bx((.34, .08, .34), (x, -.06, 1.34), 'metal', parent=B)
    for dx in (-.105, .105):
        for dz in (-.105, .105):
            cy(.098, 1.30, (x + dx, .36, 1.34 + dz), 'paint', axis='Y', n=12, parent=B, bevel=.012)
            cy(.082, .02, (x + dx, 1.02, 1.34 + dz), 'lens', axis='Y', n=12, parent=B)
            cy(.101, .05, (x + dx, .88, 1.34 + dz), 'warn', axis='Y', n=12, parent=B)
    # Randleuchte
    bx((.08, .50, .10), (s * 2.37, .36, 1.75), 'paint_dark', parent=B, bevel=.025)
    D.sphere(.045, (s * 2.42, .60, 1.75), 'light_red' if s < 0 else 'light', (.8, 1.3, .8), 8, B)

# ================= Radfahrwerk =================
def rad(p, r, breite, parent):
    b = breite / 2
    D.lathe([(r * .55, -b * .7), (r * .80, -b), (r * .95, -b * .85), (r, -b * .4), (r, b * .4), (r * .95, b * .85), (r * .80, b), (r * .55, b * .7)], p, 'rubber', 'X', 22, parent)
    cy(r * .57, breite * .72, p, 'metal', axis='X', n=18, parent=parent, bevel=.01)
    cy(r * .24, breite * 1.05, p, 'gunmetal', axis='X', n=12, parent=parent)
    for k in range(6):
        a = k * math.pi / 3
        for dx in (-b * .76, b * .76): cy(.018, .02, (p[0] + dx, p[1] + math.cos(a) * r * .40, p[2] + math.sin(a) * r * .40), 'gunmetal', axis='X', n=6, parent=parent)
for s in (-1, 1):
    axle = V((s * 1.24, 1.05, .36))
    rad(axle, .36, .24, B)
    stab((s * .90, 1.05, .36), (s * 1.16, 1.05, .36), .055, 'gunmetal', B, 10)
    stab((s * .40, .25, 1.16), (s * .94, 1.05, .36), .070, 'paint', B, 10)
    stab((s * .40, 1.00, 1.14), (s * .90, 1.05, .38), .042, 'gunmetal', B, 8)
    a, b = V((s * .94, 1.08, .40)), V((s * .70, 1.45, 1.55))
    stab(a, a.lerp(b, .5), .048, 'metal', B, 12); stab(a.lerp(b, .45), b, .070, 'paint_dark', B, 12)
    for t in (.46, .93): stab(a.lerp(b, t), a.lerp(b, t + .05), .085, 'gunmetal', B, 12)
    bx((.14, .22, .16), (s * .68, 1.46, 1.55), 'paint', parent=B, bevel=.03)
    D.tube([(s * .66, 1.2, 1.3), (s * .92, 1.2, .85), (s * 1.0, 1.08, .46)], .009, 'rubber', n=4, parent=B, smooth=2)
    # Trittstufe
    D.tube([(s * .66, 2.30, 1.45), (s * .86, 2.30, 1.22), (s * .86, 1.95, 1.22), (s * .66, 1.95, 1.45)], .018, 'metal', n=6, parent=B, smooth=0)
rad(V((0, -6.05, .24)), .24, .16, B)
for s in (-1, 1): stab((s * .11, -6.05, .24), (s * .09, -5.86, .66), .028, 'gunmetal', B, 8)
stab((-.11, -5.86, .66), (.11, -5.86, .66), .035, 'gunmetal', B, 8)
stab((0, -5.86, .66), (0, -5.62, 1.35), .058, 'metal', B, 12); stab((0, -5.72, 1.06), (0, -5.46, 2.14), .095, 'paint', B, 12)
stab((0, -5.74, .98), (0, -5.69, 1.12), .11, 'gunmetal', B, 12)
stab((0, -5.86, .68), (0, -4.90, 2.08), .032, 'gunmetal', B, 8)

# ================= Bugkanone =================
cy(.27, .07, (0, TUR.y, 1.150), 'metal', n=20, parent=B, bevel=.012)
Y = D.empty('turret_yaw', TUR)
cy(.22, .065, (0, 0, -.045), 'gunmetal', n=20, parent=Y, bevel=.012)
for s in (-1, 1):
    platte([(s * .125, -.13, -.07), (s * .125, .15, -.07), (s * .125, .06, -.31), (s * .125, -.07, -.31)], .04, 'paint', Y, bevel=.012)
    cy(.052, .035, (s * .157, 0, -.26), 'metal', axis='X', n=12, parent=Y)
Q = D.empty('turret_pitch', (0, 0, -.26), Y)
cy(.03, .25, (0, 0, 0), 'metal', axis='X', n=10, parent=Q)
bx((.17, .40, .135), (0, .02, 0), 'gunmetal', parent=Q, bevel=.02)
bx((.19, .14, .10), (0, .0, -.005), 'paint_dark', parent=Q, bevel=.015)
for k in range(3):
    a = math.pi / 2 + k * math.tau / 3; dx, dz = math.cos(a) * .036, math.sin(a) * .036
    cy(.023, .70, (dx, .56, dz), 'gunmetal', axis='Y', n=10, parent=Q)
    H.rohr_offen((dx, .90, dz), (dx, .95, dz), .028, .028, .009, 'metal', Q, n=10, tiefe=.8)
for y, r in ((.26, .075), (.60, .065), (.87, .068)): cy(r, .045, (0, y, 0), 'metal', axis='Y', n=18, parent=Q, bevel=.008)
cy(.05, .12, (.115, -.05, .0), 'metal', axis='X', n=12, parent=Q)
D.tube([(.10, -.12, .03), (.20, -.13, .09), (.17, -.02, .18), (.05, -.04, .21)], .030, 'paint_dark', n=8, parent=Y, smooth=2)
D.empty('muzzle', (0, .97, 0), Q)

# Sensorkugel hinter der Kanone
cy(.12, .14, (0, 2.30, 1.08), 'gunmetal', n=16, parent=B, bevel=.01)
D.sphere(.21, (0, 2.30, .90), 'paint_dark', n=20, parent=B)
for x, z, r in ((-.07, .91, .075), (.085, .93, .052), (.075, .82, .035)):
    y = 2.30 + math.sqrt(max(0, .21 ** 2 - x * x - (z - .90) ** 2))
    cy(r + .012, .05, (x, y - .005, z), 'gunmetal', axis='Y', n=14, parent=B)
    cy(r, .012, (x, y + .022, z), 'lens', axis='Y', n=14, parent=B)

# Lasthaken, Antennen, Leuchten
bx((.20, .24, .10), (0, -.50, 1.09), 'warn', parent=B, bevel=.02)
D.tube([(0, -.52, 1.05), (0, -.58, .97), (0, -.52, .91), (0, -.45, .95)], .020, 'metal', n=8, parent=B, smooth=2)
D.empty('hook', (0, -.50, .95), B)
for y, z, h in ((-4.0, 2.50, .42), (-1.9, 2.72, .46)):
    platte([(0, y + .08, z - .03), (0, y - .10, z - .03), (0, y - .22, z + h), (0, y - .14, z + h)], .022, 'paint_dark', B, bevel=0)
for x in (-.3, .3): D.tube([(x, -1.4, 2.62), (x * 1.5, -1.6, 2.95), (x * 1.7, -2.0, 3.20)], .008, 'gunmetal', n=4, parent=B, smooth=2)
platte([(0, -1.6, 1.30), (0, -1.9, 1.38), (0, -2.05, .98), (0, -1.9, .98)], .022, 'paint_dark', B, bevel=0)
D.sphere(.06, (0, -.3, 1.11), 'light_red', (1, 1, .6), 10, B)

# ================= Cockpits =================
I = B
def gurt(pts, b=.05):
    P = [V(p) for p in pts]
    for a, c in zip(P, P[1:]):
        d = c - a; o = bx((b, .012, d.length), (a + c) / 2, 'fabric_dark', parent=I); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()

def sitz(y, z):
    """y = Hueftpunkt, z = Sitzflaeche."""
    D.box((.44, .44, .09), (0, y + .02, z), 'fabric_dark', bevel=.035, parent=I)
    D.box((.42, .09, .70), (0, y - .21, z + .41), 'fabric_dark', (8, 0, 0), bevel=.035, parent=I)
    D.box((.54, .06, .84), (0, y - .28, z + .43), 'paint_dark', (8, 0, 0), bevel=.022, parent=I)
    D.box((.24, .09, .17), (0, y - .28, z + .84), 'leather', (8, 0, 0), bevel=.035, parent=I)
    for s in (-1, 1):
        platte([(s * .265, y - .30, z + .02), (s * .265, y + .12, z + .02), (s * .265, y - .14, z + .50), (s * .265, y - .34, z + .50)], .04, 'paint_dark', I)
        stab((s * .18, y - .12, z - .30), (s * .18, y - .12, z - .03), .024, 'metal', I, 8); stab((s * .18, y + .16, z - .30), (s * .18, y + .16, z - .03), .024, 'metal', I, 8)
        gurt([(s * .10, y - .18, z + .72), (s * .09, y - .145, z + .34), (s * .04, y - .06, z + .055)])
        gurt([(s * .21, y - .06, z + .04), (s * .05, y + .02, z + .06)], .055)
    bx((.075, .075, .025), (0, y + .02, z + .065), 'metal', parent=I)

def knueppel(x, y, z, hoch=.55):
    cy(.055, .05, (x, y, z + .02), 'rubber', r2=.025, n=12, parent=I)
    D.tube([(x, y, z), (x, y + .04, z + hoch * .5), (x, y - .07, z + hoch * .85), (x, y - .09, z + hoch)], .018, 'gunmetal', n=8, parent=I, smooth=2)
    D.tube([(x, y - .088, z + hoch - .02), (x, y - .10, z + hoch + .06), (x, y - .09, z + hoch + .11)], .030, 'polymer', n=8, parent=I, smooth=2)
    D.sphere(.015, (x, y - .12, z + hoch + .12), 'light_red', n=8, parent=I)

def pedale(y, z, boden):
    for x in (-.17, .17):
        bx((.11, .03, .17), (x, y, z), 'metal', (-22, 0, 0), I)
        for k in range(3): bx((.10, .012, .012), (x, y - .025 + (k - 1) * .018, z + (k - 1) * .045), 'rubber', (-22, 0, 0), I)
        stab((x, y + .02, z), (x, y + .08, boden), .016, 'gunmetal', I, 6)
    stab((-.25, y + .08, boden), (.25, y + .08, boden), .022, 'gunmetal', I, 8)

def uhr(x, y, z, r, a):
    cy(r, .022, (x, y + .012, z), 'gunmetal', axis='Y', n=16, parent=I)
    cy(r * .80, .01, (x, y, z), 'paint_dark', axis='Y', n=16, parent=I)
    bx((.006, .003, r * .7), (x + math.sin(a) * r * .28, y - .008, z + math.cos(a) * r * .28), 'light', (0, math.degrees(a), 0), I)
    for k in range(4):
        b = k * math.pi / 2; bx((.005, .003, .012), (x + math.sin(b) * r * .62, y - .007, z + math.cos(b) * r * .62), 'light', (0, math.degrees(b), 0), I)

def schirm(x, y, z, w, h, rot=(0, 0, 0)):
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
    def W(a, b, c): return M @ V((a, b, c))
    bx((w, .04, h), (x, y, z), 'paint_dark', rot, I, .012)
    bx((w - .055, .006, h - .055), W(0, -.022, 0), 'lens', rot, I)
    for k in range(4):
        for a in (-w / 2 + .012, w / 2 - .012): bx((.014, .012, .018), W(a, -.024, -h / 2 + .04 + k * (h - .08) / 3), 'metal', rot, I)

def schalter(x, y0, z, reihen, laenge=.11):
    for j in range(reihen):
        y = y0 + j * laenge
        bx((.13, laenge - .015, .012), (x, y, z), 'paint_dark', parent=I)
        for k in range(3):
            cy(.011 if j % 2 else .019, .028, (x - .04 + k * .04, y, z + .014), 'metal' if j % 2 else 'gunmetal', n=8, parent=I)

# --- Schuetze vorne ---
D.prism([(-.40, 3.05), (.40, 3.05), (.36, 3.95), (-.36, 3.95)], .04, (0, 0, 1.30), 'interior', 'XY', .006, 1, I, 'boden_g')
sitz(3.40, 1.52)
D.empty('seat_gunner', (0, 3.40, 1.62), B)
D.empty('cam_gunner', (0, 3.66, 2.30), B)
for s in (-1, 1):
    D.box((.17, .80, .22), (s * .42, 3.46, 1.66), 'interior', bevel=.025, parent=I)
    schalter(s * .42, 3.20, 1.775, 4)
    stab((s * .42, 3.46, 1.56), (s * .42, 3.46, 1.32), .04, 'interior', I, 8)
    # Arme zur Zieloptik mit Handgriffen
    D.tube([(s * .45, 3.82, 1.72), (s * .37, 4.02, 1.74), (s * .23, 4.10, 1.80), (s * .11, 4.14, 1.83)], .022, 'gunmetal', n=8, parent=I, smooth=1)
    D.tube([(s * .215, 4.085, 1.70), (s * .225, 4.07, 1.79), (s * .215, 4.085, 1.89)], .028, 'polymer', n=8, parent=I, smooth=2)
    D.tube([(s * .215, 4.085, 1.89), (s * .215, 4.085, 1.93)], .022, 'rubber', n=8, parent=I, smooth=0)
    D.sphere(.013, (s * .20, 4.055, 1.905), 'light_red', n=8, parent=I)
    bx((.02, .05, .035), (s * .20, 4.105, 1.81), 'warn', parent=I)
    # seitliche Anzeigen
    schirm(s * .43, 3.92, 1.93, .19, .17, (-12, 0, -s * 28))
    stab((s * .43, 3.93, 1.86), (s * .42, 3.82, 1.74), .018, 'gunmetal', I, 6)
# Zieloptik: flach und schmal, darunter freie Sicht
D.box((.21, .12, .13), (0, 4.16, 1.84), 'paint_dark', bevel=.028, parent=I)
schirm(0, 4.095, 1.84, .17, .11)
H.rohr_offen((0, 4.20, 1.855), (0, 4.30, 1.855), .048, .048, .01, 'gunmetal', I, n=14, innen='lens', tiefe=.3)
bx((.14, .10, .018), (0, 4.085, 1.915), 'rubber', parent=I)
knueppel(.30, 3.62, 1.34, .34)
pedale(3.93, 1.42, 1.32)

# Panzerschott zwischen den Kanzeln mit Splitterschutzscheibe
platte([(-.56, 3.04, 1.34), (.56, 3.04, 1.34), (.59, 3.04, 2.02), (.36, 3.04, 2.34), (-.36, 3.04, 2.34), (-.59, 3.04, 2.02)], .045, 'interior', I, bevel=.01)
H.mesh('schutzscheibe', [(-.34, 3.04, 2.35), (.34, 3.04, 2.35), (.26, 3.01, 2.62), (-.26, 3.01, 2.62)], [[0, 1, 2, 3]], 'glass', I, smooth=False)
D.tube([(-.34, 3.04, 2.35), (-.26, 3.01, 2.62), (.26, 3.01, 2.62), (.34, 3.04, 2.35)], .016, 'gunmetal', n=4, parent=I, smooth=0)
bx((.42, .07, .24), (0, 3.09, 1.72), 'paint_dark', parent=I, bevel=.02)

# --- Pilot hinten, erhoeht ---
D.prism([(-.52, 1.36), (.52, 1.36), (.50, 2.98), (-.50, 2.98)], .04, (0, 0, 1.70), 'interior', 'XY', .006, 1, I, 'boden_p')
sitz(1.92, 2.00)
D.empty('seat_driver', (0, 1.92, 2.10), B)
D.empty('cam_driver', (0, 2.10, 2.86), B)
PY = 2.80
D.prism([(-.52, 2.16), (-.20, 2.14), (-.14, 1.95), (.14, 1.95), (.20, 2.14), (.52, 2.16), (.54, 2.34), (.36, 2.46), (.13, 2.48), (.07, 2.42), (-.07, 2.42), (-.13, 2.48), (-.36, 2.46), (-.54, 2.34)],
        .09, (0, PY, 0), 'interior', 'XZ', .012, 1, I, 'brett_p')
schirm(0, PY - .06, 2.29, .24, .20)
for s in (-1, 1):
    schirm(s * .30, PY - .06, 2.34, .22, .19)
    for x, z, r, a in ((.46, 2.33, .042, .7), (.27, 2.19, .040, -1.8), (.39, 2.19, .040, 2.2), (.50, 2.22, .032, -.6)):
        uhr(s * x, PY - .062, z, r, a * s)
    platte([(s * .10, PY - .09, 2.49), (s * .40, PY - .09, 2.47), (s * .42, PY + .10, 2.46), (s * .10, PY + .10, 2.48)], .018, 'paint_dark', I, bevel=0)
    D.tube([(s * .10, PY - .09, 2.49), (s * .40, PY - .09, 2.47)], .015, 'leather', n=6, parent=I, smooth=0)
    D.box((.15, .95, .24), (s * .47, 2.10, 2.12), 'interior', bevel=.025, parent=I)
    schalter(s * .47, 1.80, 2.245, 6)
    stab((s * .47, 2.10, 2.02), (s * .40, 2.10, 1.72), .04, 'interior', I, 8)
    stab((s * .40, PY, 2.14), (s * .46, 2.90, 1.72), .025, 'interior', I, 6)
for k, m in enumerate(('warn', 'light_red', 'warn', 'light')): bx((.028, .008, .016), (-.051 + k * .034, PY - .05, 2.415), m, parent=I)
knueppel(0, 2.36, 1.72, .50)
D.tube([(-.33, 1.80, 1.95), (-.33, 2.05, 2.12), (-.33, 2.28, 2.30)], .019, 'gunmetal', n=8, parent=I, smooth=1)
D.tube([(-.33, 2.26, 2.29), (-.33, 2.38, 2.37)], .032, 'polymer', n=8, parent=I, smooth=0)
pedale(2.90, 1.86, 1.73)
# Rueckwand, Funkgeraet
platte([(-.60, 1.37, 1.72), (.60, 1.37, 1.72), (.60, 1.37, 2.44), (.38, 1.37, 3.02), (0, 1.37, 3.12), (-.38, 1.37, 3.02), (-.60, 1.37, 2.44)], .04, 'interior', I, bevel=0)
bx((.26, .09, .20), (.35, 1.43, 2.72), 'paint_dark', parent=I, bevel=.018)
bx((.13, .012, .055), (.33, 1.478, 2.76), 'lens', parent=I)
for k in range(3): cy(.018, .03, (.27 + k * .06, 1.49, 2.67), 'gunmetal', axis='Y', n=8, parent=I)
D.empty('radio', (.35, 1.48, 2.72), B)

# ================= Ausgabe =================
args = sys.argv[1:]

def turm_pruefen():
    bpy.context.view_layer.update()
    y, q = bpy.data.objects['turret_yaw'], bpy.data.objects['turret_pitch']
    rest = [o for o in H.netze_unter(body)]
    bt, _ = H.baum(rest)
    gmin = 9e9; schlecht = []
    for yaw in range(-90, 91, 15):
        for pitch in (10, 0, -15, -30, -45, -55):
            y.rotation_euler = (0, 0, math.radians(yaw)); q.rotation_euler = (math.radians(pitch), 0, 0); bpy.context.view_layer.update()
            t, _ = H.baum(H.netze_unter(q)); n = len(t.overlap(bt))
            ty, _ = H.baum([o for o in H.netze_unter(y) if o.parent == y]); 
            if n: schlecht.append((yaw, pitch, n))
            gmin = min(gmin, min((o.matrix_world @ v.co).z for o in H.netze_unter(q) for v in o.data.vertices))
    y.rotation_euler = q.rotation_euler = (0, 0, 0); bpy.context.view_layer.update()
    print(f'TURM yaw -90..90, pitch +10..-55: Ueberschneidungen mit Zelle {schlecht or "keine"}; tiefster Punkt {gmin:.2f} m')

D.merge_by_parent()
print('DREIECKE', D.tris())
if '--check' in args:
    H.sicht((0, 2.10, 2.86), (-30, 30), (-40, 10), titel='cam_driver')
    H.sicht((0, 3.66, 2.30), (-40, 40), (-60, 10), titel='cam_gunner')
    turm_pruefen()
    rest = H.netze_unter(body)
    H.rotorfreiheit(rotor, rest)
    H.heckfreiheit(heck, rest, .63)
    H.knotenliste()
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            zs = [(o.matrix_world @ v.co) for v in o.data.vertices]
            print('BOX', o.name, [round(min(p[i] for p in zs), 2) for i in range(3)], [round(max(p[i] for p in zs), 2) for i in range(3)])
if '--export' in args:
    D.bake_masks(max_edge=.5, ao_dist=.55, samples=18, height=(0, 2.6))
    print('DREIECKE nach bake', D.tris())
    D.export(H.ROOT + '/public/assets/models/hornisse.glb')
ANSICHT = {
    'vorne': dict(target=(0, -.8, 1.9), dist=18, yaw=36, pitch=10, lens=60),
    'seite': dict(target=(0, -1.4, 2.0), dist=26, yaw=90, pitch=1, lens=68),
    'hinten': dict(target=(0, -1.8, 2.2), dist=19, yaw=-140, pitch=22, lens=58),
    'front': dict(target=(0, 0, 1.9), dist=14, yaw=0, pitch=2, lens=65),
    'bug': dict(target=(0, 3.0, 1.7), dist=6.8, yaw=48, pitch=5, lens=55),
    'waffen': dict(target=(1.3, .8, 1.3), dist=6.0, yaw=34, pitch=8, lens=55),
    'kopf': dict(target=(0, -.3, 3.1), dist=6.0, yaw=55, pitch=22, lens=55),
    'heck': dict(target=(0, -6.3, 2.2), dist=8.0, yaw=68, pitch=8, lens=55),
    'cam_driver': dict(cam=((0, 2.10, 2.86), 180, 14, 18)),
    'cam_gunner': dict(cam=((0, 3.66, 2.30), 180, 28, 17)),
    'turm': dict(target=(0, 3.5, .9), dist=4.5, yaw=60, pitch=4, lens=55),
}
H.vorschau('hornisse', ANSICHT, [a for a in args if a in ANSICHT])
