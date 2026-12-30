"""Gemeinsame Bauteile der beiden Helikopter (reiher.py, hornisse.py).

Ergaenzt dcbv_lib: Zellenhaut mit Fenstern/Tueren und Rahmen, Rotorblaetter mit Profil,
Nietreihen, Paneelfugen, Vorschau mit durchsichtigem Glas, Sicht- und Freigangspruefung.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import dcbv_lib as D

V = Vector
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get('DCBV_PREVIEW', '/tmp/claude-0/s/306127873060/scratchpad/helikopter')


def mesh(name, verts, faces, mats, parent=None, sharp=38, smooth=True):
    """Mesh aus Rohdaten; mats = Materialname je Flaeche oder ein Name fuer alle."""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces)
    if isinstance(mats, str): mats = [mats] * len(faces)
    names = []
    for i, p in enumerate(me.polygons):
        if mats[i] not in names: names.append(mats[i]); me.materials.append(D.mat(mats[i]))
        p.material_index = names.index(mats[i]); p.use_smooth = smooth
    if smooth:
        try: me.set_sharp_from_angle(angle=math.radians(sharp))
        except Exception: pass
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o


def interp(table, x):
    """Glatte (monotone) Interpolation. table: Liste (x, w1, w2, ...), x absteigend oder aufsteigend."""
    t = sorted(table); n = len(t); k = len(t[0]) - 1
    if x <= t[0][0]: return list(t[0][1:])
    if x >= t[-1][0]: return list(t[-1][1:])
    i = next(i for i in range(n - 1) if t[i][0] <= x <= t[i + 1][0])
    h = t[i + 1][0] - t[i][0]; u = (x - t[i][0]) / h; out = []
    for c in range(1, k + 1):
        def slope(j):
            if j == 0: return (t[1][c] - t[0][c]) / (t[1][0] - t[0][0])
            if j == n - 1: return (t[-1][c] - t[-2][c]) / (t[-1][0] - t[-2][0])
            a = (t[j][c] - t[j - 1][c]) / (t[j][0] - t[j - 1][0]); b = (t[j + 1][c] - t[j][c]) / (t[j + 1][0] - t[j][0])
            return 0 if a * b <= 0 else 2 * a * b / (a + b)
        m0, m1 = slope(i), slope(i + 1); u2, u3 = u * u, u * u * u
        out.append((2 * u3 - 3 * u2 + 1) * t[i][c] + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * t[i + 1][c] + (u3 - u2) * h * m1)
    return out


class Haut:
    """Zellenhaut ueber Querschnitte. ring(y) liefert eine geschlossene Punktliste gleicher Laenge."""

    def __init__(self, ring, ys):
        self.ys = list(ys); self.P = [[V(p) for p in ring(y)] for y in self.ys]; self.N = len(self.P[0])
        P, N, M = self.P, self.N, len(self.ys)
        fn = {}
        for i in range(M - 1):
            for j in range(N):
                a, b, c, d = P[i][j], P[i][(j + 1) % N], P[i + 1][(j + 1) % N], P[i + 1][j]
                fn[i, j] = (c - a).cross(d - b)
        # Orientierung: Normalen zeigen nach aussen
        s = 0
        for (i, j), n in fn.items():
            mid = (P[i][j] + P[i + 1][(j + 1) % N]) / 2; cen = sum(P[i], V()) / N
            s += n.dot(V((mid.x - cen.x, 0, mid.z - cen.z)))
        self.flip = s < 0
        self.Nv = []
        for i in range(M):
            row = []
            for j in range(N):
                n = V()
                for a in (i - 1, i):
                    for b in ((j - 1) % N, j):
                        if (a, b) in fn and fn[a, b].length > 1e-9: n += fn[a, b].normalized()
                n = -n if self.flip else n
                row.append(n.normalized() if n.length > 1e-9 else V((0, 0, 1)))
            self.Nv.append(row)

    def bauen(self, klasse, dicke=.045, parent=None, rahmen=.022, rahmen_m='paint_dark', innen='interior',
              glas_tiefe=.012, kappen=(True, True), lochrahmen=.026, name='haut', sharp=38):
        """klasse(y, p) -> Materialname, 'glass' oder None (Loch); p = Mitte der Flaeche."""
        P, Nv, N, M = self.P, self.Nv, self.N, len(self.ys)
        C = {}
        for i in range(M - 1):
            for j in range(N):
                p = (P[i][j] + P[i][(j + 1) % N] + P[i + 1][(j + 1) % N] + P[i + 1][j]) / 4
                self.j = j; C[i, j] = klasse((self.ys[i] + self.ys[i + 1]) / 2, p)
        self.C = C
        solid = lambda c: c is not None and c != 'glass'
        verts, faces, mats, idx = [], [], [], {}
        def vid(key, co):
            if key not in idx: idx[key] = len(verts); verts.append(co)
            return idx[key]
        def add(keys, cos, m, rev=False):
            f = [vid(k, c) for k, c in zip(keys, cos)]
            if len(set(f)) < 3: return
            faces.append(list(reversed(f)) if rev else f); mats.append(m)
        def corners(i, j): return [(i, j), (i, (j + 1) % N), (i + 1, (j + 1) % N), (i + 1, j)]
        def pt(kind, i, j):
            off = {'o': 0, 'i': dicke, 'g': glas_tiefe}[kind]
            return P[i][j] - Nv[i][j] * off
        for (i, j), c in C.items():
            cs = corners(i, j)
            rv = self.flip
            if c == 'glass':
                add([('g',) + k for k in cs], [pt('g', *k) for k in cs], 'glass', rv)
            elif c is not None:
                add([('o',) + k for k in cs], [pt('o', *k) for k in cs], c, rv)
                add([('i',) + k for k in cs], [pt('i', *k) for k in cs], innen, not rv)
                nb = [(i - 1, j), (i, (j + 1) % N), (i + 1, j), (i, (j - 1) % N)]
                ed = [(cs[0], cs[1]), (cs[1], cs[2]), (cs[2], cs[3]), (cs[3], cs[0])]
                for (a, b), q in zip(ed, nb):
                    if not solid(C.get(q)):
                        add([('o',) + b, ('o',) + a, ('i',) + a, ('i',) + b], [pt('o', *b), pt('o', *a), pt('i', *a), pt('i', *b)], rahmen_m, rv)
        # Endkappen
        for end, i in ((0, 0), (1, M - 1)):
            if kappen[end]:
                ring = [vid(('o', i, j), P[i][j]) for j in range(N)]
                d = (self.ys[i] - self.ys[M - 1 - i])  # Richtung nach aussen
                nn = V()
                for j in range(N): nn += P[i][j].cross(P[i][(j + 1) % N])
                if nn.y * d < 0: ring.reverse()
                cm = C.get((0 if end == 0 else M - 2, 0))
                faces.append(ring); mats.append(cm if solid(cm) else 'paint')
        mesh(name, verts, faces, mats, parent, sharp=sharp)
        # Rahmen an Glas- und Lochraendern
        kg, kl = set(), set()
        def kant(i, j, q):
            a, b = C.get((i, j)), C.get(q)
            return a, b
        for i in range(M - 1):
            for j in range(N):
                for q, e in (((i, (j + 1) % N), ((i, (j + 1) % N), (i + 1, (j + 1) % N))), ((i + 1, j), ((i + 1, j), (i + 1, (j + 1) % N)))):
                    if q not in C: continue
                    a, b = C[i, j], C[q]
                    if (a == 'glass') != (b == 'glass'): kg.add(tuple(sorted(e)))
                    elif (a is None) != (b is None): kl.add(tuple(sorted(e)))
        for kanten, r, m in ((kg, rahmen, rahmen_m), (kl, lochrahmen, 'rubber')):
            if r <= 0: continue
            for kette, zu in ketten(kanten):
                D.tube([P[i][j] + Nv[i][j] * .004 for i, j in kette], r, m, n=4, parent=parent, smooth=0, closed=zu, name=name + '_rahmen')

    def punkt(self, i, j, off=0.): return self.P[i][j] + self.Nv[i][j] * off

    def iy(self, y): return min(range(len(self.ys)), key=lambda i: abs(self.ys[i] - y))

    def ringlinie(self, y, js=None):
        """(Punkte, Normalen) eines Querschnitts."""
        i = self.iy(y); js = list(js if js is not None else range(self.N + 1))
        return [self.P[i][j % self.N] for j in js], [self.Nv[i][j % self.N] for j in js]

    def laengslinie(self, j, y0, y1):
        ii = [i for i, y in enumerate(self.ys) if min(y0, y1) - 1e-6 <= y <= max(y0, y1) + 1e-6]
        return [self.P[i][j % self.N] for i in ii], [self.Nv[i][j % self.N] for i in ii]


def ketten(kanten):
    """Kantenmenge -> Liste (Knotenfolge, geschlossen)."""
    adj = {}
    for a, b in kanten: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    offen = set(kanten); out = []
    def lauf(a, b):
        kette = [a, b]; offen.discard(tuple(sorted((a, b))))
        while len(adj[kette[-1]]) == 2:
            nxt = [n for n in adj[kette[-1]] if tuple(sorted((kette[-1], n))) in offen]
            if not nxt: break
            offen.discard(tuple(sorted((kette[-1], nxt[0])))); kette.append(nxt[0])
        return kette
    for k in sorted(adj):
        if len(adj[k]) != 2:
            for n in adj[k]:
                if tuple(sorted((k, n))) in offen: out.append((lauf(k, n), False))
    while offen:
        a, b = sorted(offen)[0]; kette = lauf(a, b)
        zu = kette[0] == kette[-1]
        out.append((kette[:-1] if zu else kette, zu))
    return out


def fuge(pn, parent=None, w=.014, m='paint_dark', off=.003, name='fuge'):
    """Paneelfuge als schmales Band. pn = (Punkte, Normalen)."""
    P, N = pn; verts, faces = [], []
    for k, (p, n) in enumerate(zip(P, N)):
        t = (P[min(k + 1, len(P) - 1)] - P[max(k - 1, 0)])
        if t.length < 1e-6: t = V((0, 1, 0))
        s = n.cross(t).normalized() * w / 2
        verts += [p + n * off - s, p + n * off + s]
    for k in range(len(P) - 1):
        a = 2 * k; faces.append([a, a + 2, a + 3, a + 1])
    if not faces: return
    o = mesh(name, verts, faces, m, parent)
    f = o.data.polygons[len(faces) // 2]
    if f.normal.dot(N[len(faces) // 2]) < 0: o.data.flip_normals()


def nieten(pn, abstand=.11, off=.0, parent=None, r=.011, h=.007, versatz=.03, m='paint', name='niete'):
    """Nietreihe entlang (Punkte, Normalen); versatz = seitlicher Abstand zur Linie."""
    P, N = pn; verts, faces = [], []; rest = abstand / 2
    for k in range(len(P) - 1):
        a, b = P[k], P[k + 1]; d = b - a; L = d.length
        if L < 1e-6: continue
        while rest < L:
            u = rest / L; p = a + d * u; n = N[k].lerp(N[k + 1], u).normalized()
            t = d.normalized(); s = n.cross(t).normalized(); t = s.cross(n)
            c = p + s * versatz + n * off; base = len(verts)
            verts += [c + t * r, c + s * r, c - t * r, c - s * r, c + n * h]
            faces += [[base + i, base + (i + 1) % 4, base + 4] for i in range(4)]
            rest += abstand
        rest -= L
    if faces:
        o = mesh(name, verts, faces, m, parent, sharp=60)


def stab(a, b, r, m='metal', parent=None, n=6, name='stab'):
    return D.tube([a, b], r, m, n=n, parent=parent, smooth=0, name=name)


def platte(punkte, dicke, m='paint', parent=None, bevel=.008, name='platte'):
    """Ebene Platte aus 3D-Umriss, mit Dicke entlang der Flaechennormalen."""
    P = [V(p) for p in punkte]; n = V()
    for i in range(len(P)): n += P[i].cross(P[(i + 1) % len(P)])
    n.normalize(); k = len(P); h = n * dicke / 2
    verts = [p - h for p in P] + [p + h for p in P]
    faces = [list(range(k - 1, -1, -1)), list(range(k, 2 * k))]
    faces += [[i, (i + 1) % k, (i + 1) % k + k, i + k] for i in range(k)]
    o = mesh(name, verts, faces, m, parent)
    if bevel > 0: fasen(o, bevel)
    return o


def fasen(o, bevel, seg=1, winkel=35):
    bm = bmesh.new(); bm.from_mesh(o.data)
    ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(winkel)]
    if ed: bmesh.ops.bevel(bm, geom=ed, offset=bevel, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(o.data); bm.free()


def huelle(sektionen, m='paint', parent=None, name='huelle', bevel=0, kappen=True, mats=None, sharp=38):
    """Loft ueber Ringe mit sauberer Orientierung; mats(k, j) optional fuer Material je Flaeche."""
    S = [[V(p) for p in s] for s in sektionen]; k = len(S[0]); verts = [p for s in S for p in s]
    faces, fm = [], []
    for a in range(len(S) - 1):
        for j in range(k):
            faces.append([a * k + j, a * k + (j + 1) % k, (a + 1) * k + (j + 1) % k, (a + 1) * k + j])
            fm.append(mats(a, j) if mats else m)
    if kappen:
        faces.append(list(range(k - 1, -1, -1))); fm.append(mats(0, 0) if mats else m)
        faces.append([(len(S) - 1) * k + j for j in range(k)]); fm.append(mats(len(S) - 2, 0) if mats else m)
    o = mesh(name, verts, faces, fm, parent, sharp=sharp)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    if bevel > 0: fasen(o, bevel)
    return o


def profil_ring(n=8, dicke=.12):
    """Symmetrisches Tragflaechenprofil als (u, t): u 0 = Nase, 1 = Hinterkante."""
    def yt(x): return 5 * dicke * (.2969 * math.sqrt(x) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1036 * x ** 4)
    us = [(1 - math.cos(math.pi * i / n)) / 2 for i in range(n + 1)]
    return [(u, yt(u)) for u in us] + [(u, -yt(u)) for u in us[-2:0:-1]]


def fluegel(stationen, m='paint', parent=None, name='fluegel', dicke=.12, n=6, mats=None):
    """stationen: (nasenpunkt, sehne_vektor, dickenrichtung)."""
    ring = profil_ring(n, dicke); S = []
    for le, chord, up in stationen:
        le, chord, up = V(le), V(chord), V(up).normalized(); L = chord.length
        S.append([le + chord * u + up * (t * L) for u, t in ring])
    return huelle(S, m, parent, name, mats=mats, sharp=45)


def blatt(winkel, R, chord, parent, r0=.55, haengen=.2, anstell=6., dicke=.115, name='blatt', nasenband=True):
    """Rotorblatt entlang +X, um Z auf winkel gedreht (Drehsinn links herum, Nase voraus)."""
    rs = [r0, r0 + .18, r0 + .42, R * .38, R * .55, R * .7, R * .82, R * .9, R - .42, R - .38, R - .1, R]
    ring = profil_ring(6, dicke); S = []
    for r in rs:
        u = (r - r0) / (R - r0); c = chord; t = 1.
        if r < r0 + .3: c = chord * .55; t = 1.7
        if r > R - .2: c = chord * (1 - .45 * ((r - R + .2) / .2) ** 1.5)
        z = -haengen * u ** 2.2 + .04 * u
        a = math.radians(anstell * (1 - u))
        sweep = -(chord - c) * .7 if r > R - .2 else 0.
        le_y = c * .3 + sweep
        pts = []
        for x, th in ring:
            y = le_y - x * c; h = th * c * t
            # Anstellen um 30 % der Sehne
            dy = y; pts.append(V((r, dy * math.cos(a) - h * math.sin(a), z + dy * math.sin(a) + h * math.cos(a))))
        S.append(pts)
    k = len(ring)
    def mats(a, j):
        if rs[a] >= R - .44 and rs[a] < R - .39 or rs[a] >= R - .11: return 'warn'
        if nasenband and (j < 2 or j >= k - 2) and rs[a] > R * .37: return 'metal'
        return 'paint_dark'
    o = huelle(S, parent=parent, name=name, mats=mats, sharp=50)
    o.data.transform(Matrix.Rotation(math.radians(winkel), 4, 'Z'))
    # Trimmklappe
    return o


def dreh(o, grad, achse='Z', um=(0, 0, 0)):
    um = V(um); o.data.transform(Matrix.Translation(um) @ Matrix.Rotation(math.radians(grad), 4, achse) @ Matrix.Translation(-um))
    return o


def bx(size, loc=(0, 0, 0), m='paint', rot=(0, 0, 0), parent=None, bevel=.008, name='box', taper=None):
    """Kleiner Kasten mit einstufiger Fase; sehr duenne Teile ohne Fase (spart Dreiecke)."""
    return D.box(size, loc, m, rot, 0 if min(size) < .03 else bevel, 1, parent, name, taper)


def cy(r, h, loc=(0, 0, 0), m='metal', axis='Z', r2=None, n=24, bevel=.004, seg=1, parent=None, name='cyl'):
    """Zylinder mit Segmentzahl nach Radius und hoechstens einstufiger Fase."""
    n = min(n, 8 if r < .025 else 12 if r < .08 else 18)
    return D.cyl(r, h, loc, m, axis, r2, n, 0 if r < .03 else bevel, 1, parent, name)


def rundring(p, r, achse, n):
    a = V(achse).normalized(); u = a.orthogonal().normalized(); w = a.cross(u)
    return [V(p) + (u * math.cos(t) + w * math.sin(t)) * r for t in [2 * math.pi * i / n for i in range(n)]]


def rohr_offen(p0, p1, r0, r1, wand, m='gunmetal', parent=None, n=16, innen='paint_dark', tiefe=.8, name='duese'):
    """Offenes Rohr mit sichtbarer Wandstaerke und dunklem Boden (Duesen, Einlaeufe, Raketenrohre)."""
    p0, p1 = V(p0), V(p1); d = p1 - p0
    ringe = [rundring(p0, r0, d, n), rundring(p1, r1, d, n), rundring(p1, r1 - wand, d, n), rundring(p1 - d * tiefe, r0 - wand, d, n)]
    verts = [p for r in ringe for p in r]; faces, mats = [], []
    for a, mm in enumerate((m, m, innen)):
        for j in range(n):
            faces.append([a * n + j, a * n + (j + 1) % n, (a + 1) * n + (j + 1) % n, (a + 1) * n + j]); mats.append(mm)
    faces.append([3 * n + j for j in range(n)]); mats.append(innen)
    faces.append([n - 1 - j for j in range(n)]); mats.append(m)
    return mesh(name, verts, faces, mats, parent, sharp=45)


def rund(y, x, z, w, h, e=2.6, n=16):
    return D.superellipse(y, w, h, z, e, n, x)


# ---------- Vorschau und Pruefung ----------
def glas(durchsichtig):
    m = bpy.data.materials.get('glass')
    if not m: return
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Alpha'].default_value = .13 if durchsichtig else 1.
    b.inputs['Base Color'].default_value = (*((.25, .42, .40) if durchsichtig else D.PREVIEW['glass'][0]), 1)


def vorschau(name, ansichten, welche, res=(960, 600), samples=20):
    """ansichten: {key: dict fuer D.preview} oder {'cam': (pos, yaw, pitch, lens)}."""
    os.makedirs(OUT, exist_ok=True); glas(True)
    for k in welche:
        a = dict(ansichten[k])
        if 'cam' in a:
            pos, yaw, pitch, lens = a.pop('cam'); d = 1.
            y, p = math.radians(yaw), math.radians(pitch)
            T = V(pos) - V((math.sin(y) * math.cos(p), math.cos(y) * math.cos(p), math.sin(p))) * d
            a.update(target=tuple(T), dist=d, yaw=yaw, pitch=pitch, lens=lens)
        a.setdefault('res', res); a.setdefault('samples', samples)
        D.preview(f'{OUT}/{name}_{k}.png', **a)
        print('BILD', f'{OUT}/{name}_{k}.png')
    glas(False)


def baum(objs):
    Vs, Fs, Fm = [], [], []
    for o in objs:
        mw = o.matrix_world; k = len(Vs); Vs += [mw @ v.co for v in o.data.vertices]
        for p in o.data.polygons: Fs.append([k + i for i in p.vertices]); Fm.append(o.data.materials[p.material_index].name)
    return BVHTree.FromPolygons(Vs, Fs), Fm


def sicht(cam, yaws=(-35, 35), pitches=(-60, 15), schritt=2.5, richtung=0., titel=''):
    """Strahlen ab Augenpunkt; Anteil, der nicht an Glas endet. richtung: Gierwinkel (0 = vorne, 90 = links)."""
    bpy.context.view_layer.update()
    t, fm = baum([o for o in bpy.context.scene.objects if o.type == 'MESH'])
    bpy.context.view_layer.update()
    nah = 0; ges = 0; treffer = {}; zeilen = []
    p = pitches[1]
    while p >= pitches[0] - 1e-6:
        y = yaws[0]; z = ''
        while y <= yaws[1] + 1e-6:
            a, b = math.radians(y - richtung), math.radians(p)
            d = V((math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b))); o = V(cam); dist = 0; hit = None
            for _ in range(12):
                h = t.ray_cast(o, d, 30)
                if h[0] is None: break
                if fm[h[2]] == 'glass': o = h[0] + d * .002; dist += h[3]; continue
                hit = (fm[h[2]], dist + h[3]); break
            ges += 1
            if hit: nah += 1; treffer[hit[0]] = treffer.get(hit[0], 0) + 1; z += '#' if hit[1] < .8 else '+'
            else: z += '.'
            y += schritt
        zeilen.append(f'{p:5.0f} {z}')
        p -= schritt * 2
    print(f'SICHT {titel} {cam}: verdeckt {100 * nah / ges:.0f}%  {treffer}')
    print('\n'.join(zeilen))


def knotenliste():
    bpy.context.view_layer.update()
    for o in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if o.type == 'EMPTY':
            p = o.matrix_world.translation; r = [round(math.degrees(a), 1) for a in o.rotation_euler]
            print(f'KNOTEN {o.name:12s} ({p.x:.2f}, {p.y:.2f}, {p.z:.2f})' + (f' rot {r}' if any(r) else '') + (f' parent {o.parent.name}' if o.parent else ''))


def netze_unter(knoten):
    out = []
    def rec(o):
        for c in o.children:
            if c.type == 'MESH': out.append(c)
            rec(c)
    rec(knoten); return out


def rotorfreiheit(rotor, rest):
    """Kleinster Hoehenabstand zwischen Blattunterseite und Zelle innerhalb der Kreisscheibe."""
    bpy.context.view_layer.update()
    hub = rotor.matrix_world.translation
    punkte = []
    for o in netze_unter(rotor):
        for v in o.data.vertices:
            w = o.matrix_world @ v.co; r = math.hypot(w.x - hub.x, w.y - hub.y)
            if r > 1.0: punkte.append((r, w.z))
    punkte.sort(); rmax = punkte[-1][0]
    # untere Huellkurve ueber dem Radius, zwischen den Blattschnitten interpoliert
    huell = {}
    for r, z in punkte: k = round(r, 0); huell[k] = min(huell.get(k, (9e9, 0)), (z, r))
    kurve = sorted((r, z) for z, r in huell.values()) + [(rmax, min(z for r, z in punkte if r > rmax - .15))]
    worst = 9e9; wo = None
    for o in rest:
        for v in o.data.vertices:
            w = o.matrix_world @ v.co; r = math.hypot(w.x - hub.x, w.y - hub.y)
            if not 1.0 < r <= rmax: continue
            z = interp(sorted(set(kurve)), r)[0]
            if z - w.z < worst: worst = z - w.z; wo = w
    print(f'ROTORFREIHEIT {rotor.name}: Radius {rmax:.2f}, kleinster Abstand {worst:.2f} m bei {tuple(round(c, 2) for c in wo)}')


def heckfreiheit(rotor, rest, R):
    bpy.context.view_layer.update(); hub = rotor.matrix_world.translation
    xs = [(o.matrix_world @ v.co).x - hub.x for o in netze_unter(rotor) for v in o.data.vertices]
    ys = [math.hypot((o.matrix_world @ v.co).y - hub.y, (o.matrix_world @ v.co).z - hub.z) for o in netze_unter(rotor) for v in o.data.vertices]
    bt, _ = baum(rest); rt, _ = baum(netze_unter(rotor))
    n = 0
    base = rotor.rotation_euler.copy()
    for a in range(0, 360, 10):
        rotor.rotation_euler = (math.radians(a), 0, 0); bpy.context.view_layer.update()
        rt, _ = baum(netze_unter(rotor)); n += len(rt.overlap(bt))
    rotor.rotation_euler = base; bpy.context.view_layer.update()
    print(f'HECKROTOR: Radius {max(ys):.2f}, Dicke {min(xs):.2f}..{max(xs):.2f}, Ueberschneidungen beim Drehen: {n}')
