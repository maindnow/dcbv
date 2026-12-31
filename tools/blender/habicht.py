"""Habicht: zweistrahliger Jagdbomber (eigener Entwurf, kein Vorbild). Baut public/assets/models/habicht.glb.

Merkmale: Rumpf mit Kante (Chine), kleine Entenfluegel, geknickter Deltafluegel mit gesenkten Enden,
zwei nach aussen geneigte Seitenleitwerke, zwei eng liegende Duesen. Ursprung: Rumpfmitte, +Y vorne.
Lackierung kommt aus dem Spiel: 'paint' = Tarnung der Partei, 'warn' = Parteifarbe.

Aufruf: python habicht.py [--export] [ansicht ...]
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector as V
import dcbv_lib as D
import heli_teile as H

D.reset()
B = D.empty('body')

# ---------- Rumpf: Querschnitt mit scharfer Seitenkante ----------
#        y      w    zc    top   bot
RUMPF = [(7.70, .025, .000, .025, -.025), (7.20, .17, -.01, .13, -.11), (6.40, .34, -.02, .25, -.22), (5.20, .55, -.02, .40, -.34),
         (3.90, .72, -.01, .54, -.45), (2.50, .88, 0, .63, -.52), (1.20, 1.12, 0, .66, -.57), (-.80, 1.30, .01, .62, -.60),
         (-2.80, 1.30, .02, .54, -.58), (-4.60, 1.22, .02, .46, -.52), (-5.70, 1.12, .02, .38, -.44)]


def ring(y):
    w, zc, top, bot = H.interp(RUMPF, y)
    h = [(0, bot), (w * .46, bot * .98), (w * .74, bot * .72), (w, zc - .015), (w * .985, zc + .025), (w * .66, zc + (top - zc) * .52), (w * .44, top * .88), (w * .22, top * .985), (0, top)]
    return [V((x, y, z)) for x, z in h] + [V((-x, y, z)) for x, z in reversed(h[1:-1])]


YS = [7.70, 7.45, 7.20, 6.80, 6.40, 5.80, 5.20, 4.55, 3.90, 3.20, 2.50, 1.85, 1.20, .20, -.80, -1.80, -2.80, -3.70, -4.60, -5.15, -5.70]
H.huelle([ring(y) for y in YS], 'paint', B, 'rumpf', sharp=34)

# Nasenkegel (Radom) etwas dunkler, mit Staurohr
H.huelle([[V((p.x * 1.012, p.y, p.z * 1.012)) for p in ring(y)] for y in (7.71, 7.45, 7.20, 6.80, 6.45)], 'paint_dark', B, 'radom', sharp=34)
H.stab((0, 7.65, 0), (0, 8.35, 0), .016, 'gunmetal', B)

# ---------- Kanzel ----------
def bogen(y, w, h, z, n=9):
    return [V((math.cos(math.pi * i / (n - 1)) * w, y, z + math.sin(math.pi * i / (n - 1)) * h)) for i in range(n)]


KANZEL = [(4.75, .10, .02, .48), (4.40, .28, .22, .47), (3.80, .39, .42, .48), (3.10, .42, .48, .52), (2.40, .39, .40, .57), (1.80, .28, .22, .60), (1.40, .12, .04, .63)]
haut = [bogen(y, w, h, z) for y, w, h, z in KANZEL]
verts = [p for r in haut for p in r]; n = 9
faces = [[a * n + j, a * n + j + 1, (a + 1) * n + j + 1, (a + 1) * n + j] for a in range(len(haut) - 1) for j in range(n - 1)]
o = H.mesh('kanzel', verts, faces, 'glass', B, sharp=50)
import bmesh
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
if sum(f.normal.z for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
bm.to_mesh(o.data); bm.free()
# Rahmen: Spant vorne, Bugspriet, Randleiste
D.tube([bogen(3.95, .39, .40, .48)[i] for i in range(n)], .028, 'paint_dark', n=4, parent=B, smooth=0)
for s in (0, n - 1):
    D.tube([r[s] for r in haut], .035, 'paint_dark', n=4, parent=B, smooth=0)
D.tube([r[n // 2] + V((0, 0, .004)) for r in haut[3:]], .018, 'paint_dark', n=4, parent=B, smooth=0)
# Wanne, Sitz, Pilot
H.bx((.62, 2.3, .06), (0, 3.0, .50), 'interior', parent=B)
H.bx((.40, .16, .62), (0, 2.42, .70), 'interior', rot=(14, 0, 0), parent=B)
D.sphere(.17, (0, 2.78, .86), 'fabric_dark', (1, 1.08, 1), 12, B, 'helm')
H.bx((.26, .06, .09), (0, 2.93, .87), 'gunmetal', parent=B)
H.bx((.36, .30, .26), (0, 2.72, .60), 'fabric_dark', parent=B)
H.bx((.46, .34, .16), (0, 3.72, .56), 'gunmetal', rot=(-12, 0, 0), parent=B)

# Ruecken hinter der Kanzel
def ruecken(y, w, h, z):
    return [V((-w, y, z)), V((-w * .72, y, z + h * .72)), V((-w * .3, y, z + h)), V((w * .3, y, z + h)), V((w * .72, y, z + h * .72)), V((w, y, z))]


H.huelle([ruecken(y, w, h, z) for y, w, h, z in ((1.55, .24, .14, .60), (.4, .36, .26, .56), (-1.6, .40, .24, .52), (-3.6, .30, .18, .42), (-5.2, .10, .06, .34))], 'paint', B, 'ruecken', sharp=40)
H.platte([(0, -.6, .76), (0, -1.0, 1.12), (0, -1.28, 1.12), (0, -1.3, .74)], .03, 'paint_dark', B, 0)

# ---------- Einlaeufe unter der Kante ----------
def einlauf(s, y, x0, x1, z0, z1, rake=0.):
    c = .07
    P = [(x0, y + rake, z1), (x1 - c, y, z1), (x1, y, z1 - c), (x1, y - rake, z0 + c), (x1 - c, y - rake, z0), (x0, y - rake * .3, z0)]
    return [V((s * a, b, d)) for a, b, d in P]


for s in (1, -1):
    R = [einlauf(s, 1.95, .42, 1.14, -.80, -.14, .22), einlauf(s, .6, .38, 1.22, -.84, -.10), einlauf(s, -1.6, .34, 1.20, -.78, -.12), einlauf(s, -3.6, .30, 1.02, -.62, -.20)]
    H.huelle(R, 'paint', B, 'einlauf', kappen=False, sharp=30)
    lippe = R[0]
    D.tube(lippe, .030, 'metal', n=4, parent=B, smooth=0, closed=True)
    cen = sum(lippe, V()) / len(lippe)
    innen = [cen + (p - cen) * .93 + V((0, -.30, 0)) for p in lippe]
    H.mesh('schlund', [*lippe, *innen], [[i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i] for i in range(6)] + [[11, 10, 9, 8, 7, 6]], 'gunmetal', B, sharp=30)
    H.stab((s * .9, 1.75, -.74), (s * .9, 1.75, -.20), .016, 'gunmetal', B)

# ---------- Fluegel, Entenfluegel, Leitwerke ----------
def paar(stationen, dicke=.045, mats=None, name='fl', m='paint'):
    for s in (1, -1):
        st = []
        for le, ch, up in stationen:
            st.append(((s * le[0], le[1], le[2]), (s * ch[0], ch[1], ch[2]), (s * up[0], up[1], up[2])))
        H.fluegel(st, m, B, name, dicke, 7, mats)


FL = [((.95, 1.70, -.02), (0, -6.45, 0), (0, 0, 1)), ((2.20, -.95, -.04), (0, -3.85, 0), (0, 0, 1)), ((4.55, -3.05, -.12), (0, -1.62, -.01), (0, 0, 1)), ((5.20, -3.60, -.20), (0, -1.02, -.01), (0, 0, 1))]
paar(FL, .042)
paar([((.72, 3.35, .14), (0, -1.30, 0), (0, 0, 1)), ((1.62, 2.55, .18), (0, -.80, 0), (0, 0, 1)), ((2.20, 2.02, .22), (0, -.40, 0), (0, 0, 1))], .05, name='ente')

K = math.radians(27)                       # Neigung der Seitenleitwerke
up = (math.cos(K), 0, -math.sin(K))
H_ = 2.05
fin = lambda t: ((.98 + math.sin(K) * H_ * t, -3.45 - 2.15 * t, .34 + math.cos(K) * H_ * t), (0, -(2.75 - 1.75 * t), 0), up)
paar([fin(0), fin(.70), fin(.86), fin(1.0)], .05, mats=lambda a, j: 'warn' if a == 1 else 'paint', name='leitwerk')
# Bauchflossen
for s in (1, -1):
    H.platte([(s * .92, -3.7, -.50), (s * 1.16, -4.5, -.98), (s * 1.18, -5.25, -.98), (s * .98, -5.4, -.48)], .045, 'paint', B)

# Ruderfugen und Kanten
def fuge(a, b, w=.026):
    a, b = V(a), V(b); t = (b - a).normalized(); q = V((-t.y, t.x, 0)) * w / 2
    H.mesh('fuge', [a - q, b - q, b + q, a + q], [[0, 1, 2, 3]], 'paint_dark', B)


for s in (1, -1):
    for a, b in (((1.35, -3.95), (2.25, -4.00)), ((2.3, -4.00), (4.4, -4.02)), ((1.35, -3.95), (1.35, -4.55)), ((2.3, -4.0), (2.3, -4.6)), ((4.4, -4.02), (4.4, -4.55)), ((2.25, -1.15), (4.45, -3.15))):
        z = -.02 - max(0, a[0] - 2.2) * .034 + .075
        fuge((s * a[0], a[1], z), (s * b[0], b[1], -.02 - max(0, b[0] - 2.2) * .034 + .075))
for a, b in (((0, 1.25, .805), (0, -.55, .815)), ((-.3, -1.7, .77), (.3, -1.7, .77))):
    fuge(a, b)

# ---------- Duesen ----------
for s in (1, -1):
    x = s * .60
    D.lathe([(.50, -4.6), (.555, -5.5), (.52, -6.15)], (x, 0, -.06), 'paint', 'Y', 20, B, 'gondel')
    D.lathe([(.515, -6.12), (.50, -6.45), (.425, -7.05), (.385, -7.05), (.43, -6.45), (.41, -5.75), (.02, -5.75)], (x, 0, -.06), 'gunmetal', 'Y', 20, B, 'duese', closed=False)
    D.lathe([(.385, -5.80), (.02, -5.82)], (x, 0, -.06), 'light_red', 'Y', 14, B, 'glut')
    for i in range(14):                                  # Duesenklappen
        a = 2 * math.pi * i / 14
        c, sn = math.cos(a), math.sin(a)
        q = V((-sn, 0, c)) * .072
        p0 = V((x + c * .515, -6.35, -.06 + sn * .515)); p1 = V((x + c * .445, -7.12, -.06 + sn * .445))
        H.mesh('klappe', [p0 - q, p0 + q, p1 + q * .7, p1 - q * .7], [[0, 1, 2, 3]], 'metal', B)

# ---------- Fluegelspitzen: Startschienen mit Lenkwaffen, Positionslichter ----------
for s in (1, -1):
    x, z = s * 5.24, -.21
    D.lathe([(.02, -2.75), (.07, -2.95), (.085, -3.4), (.085, -4.75), (.06, -4.95)], (x, 0, z), 'paint_dark', 'Y', 10, B, 'schiene')
    D.sphere(.045, (x, -2.73, z), 'light_red' if s < 0 else 'light', n=8, parent=B)
    D.lathe([(.01, -2.55), (.05, -2.75), (.058, -2.9), (.058, -4.9)], (x + s * .13, 0, z), 'metal', 'Y', 8, B, 'lenkwaffe')
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, sn = math.cos(a), math.sin(a)
        H.platte([(x + s * .13 + c * .05, -4.45, z + sn * .05), (x + s * .13 + c * .19, -4.8, z + sn * .19), (x + s * .13 + c * .19, -4.95, z + sn * .19), (x + s * .13 + c * .05, -4.92, z + sn * .05)], .014, 'paint_dark', B, 0)

# Kanonenschacht, Lueftungen, Antennen, Nasenband
H.bx((.12, .9, .09), (-.62, 4.0, .27), 'gunmetal', rot=(0, -38, 0), parent=B)
for s in (1, -1):
    for i in range(5):
        H.bx((.20, .045, .02), (s * .62, -2.0 - i * .12, .545), 'gunmetal', rot=(0, s * 10, 0), parent=B, bevel=0)
    H.platte([(s * .60, 5.05, .26), (s * .66, 4.6, .29), (s * .68, 4.6, .24), (s * .62, 5.05, .21)], .012, 'warn', B, 0)

# ---------- Aussenlasten ----------
for s, nm in ((-1, 'store_L'), (1, 'store_R')):
    x = s * 2.35
    H.platte([(x, -1.35, -.06), (x, -1.75, -.36), (x, -3.05, -.36), (x, -3.35, -.06)], .09, 'paint_dark', B)
    N = D.empty(nm, (x, -2.35, -.56))
    D.lathe([(.01, 1.15), (.12, .95), (.19, .55), (.19, -.55), (.11, -1.05), (.08, -1.18)], (0, 0, 0), 'paint_dark', 'Y', 12, N, 'bombe')
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, sn = math.cos(a), math.sin(a)
        H.platte([(c * .10, -.75, sn * .10), (c * .30, -1.08, sn * .30), (c * .30, -1.22, sn * .30), (c * .07, -1.18, sn * .07)], .018, 'paint_dark', N, 0)
    D.lathe([(.195, .42), (.195, .30)], (0, 0, 0), 'paint_dark', 'Y', 12, N, 'ring')

# ---------- Schnittstellen ----------
for s, k in ((-1, 'L'), (1, 'R')):
    D.empty('nozzle_' + k, (s * .60, -7.08, -.06))
    D.empty('tip_' + k, (s * 5.24, -4.55, -.21))

args = sys.argv[1:]
D.merge_by_parent()
print('DREIECKE', D.tris())
if '--export' in args:
    D.bake_masks(max_edge=.8, ao_dist=.6, samples=16)
    print('DREIECKE nach bake', D.tris())
    D.export(H.ROOT + '/public/assets/models/habicht.glb')
ANSICHT = {
    'vorne': dict(target=(0, 0, .1), dist=22, yaw=38, pitch=16, lens=60),
    'seite': dict(target=(0, 0, .2), dist=30, yaw=90, pitch=2, lens=70),
    'oben': dict(target=(0, -.3, 0), dist=30, yaw=.1, pitch=89, lens=70),
    'hinten': dict(target=(0, -1.5, .2), dist=19, yaw=-148, pitch=20, lens=60),
    'front': dict(target=(0, 0, .1), dist=20, yaw=0, pitch=1, lens=70),
}
for o in bpy.context.scene.objects:                      # Vorschau: Boden nicht beruehren
    if o.parent is None: o.location.z += 2.2
for a in ANSICHT.values(): a['target'] = (a['target'][0], a['target'][1], a['target'][2] + 2.2)
H.vorschau('habicht', ANSICHT, [a for a in args if a in ANSICHT], res=(900, 560), samples=12)
