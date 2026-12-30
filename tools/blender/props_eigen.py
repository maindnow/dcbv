"""Eigene Requisiten und Vegetation (eigene Entwuerfe, keine Marken, keine Beschriftungen).

Aufruf:  /home/user/.venv-bpy/bin/python tools/blender/props_eigen.py [name ...]   (ohne Namen: alle)
Ausgabe: public/assets/models/props/<name>.glb (+ _lod1) und Eintrag in index.json.
Blender-Achsen: +Y vorne, +Z oben. Vertexfarbe: R = AO, G = Kante, B = Staub; bei Palmen B = Windgewicht.
"""
import os, sys, math, random
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh
from mathutils import Vector, Matrix, noise
import dcbv_lib as d
from props_scan import OUT, index_update

d.PREVIEW['leaf'] = ((.12, .19, .045), 0, .55)
V = Vector; PI = math.pi
FAR = False   # True = Fernstufe _lod1: weniger Segmente, keine Fasen, Kleinteile weg
def n_(near, far): return far if FAR else near
_orig = {k: getattr(d, k) for k in ('box', 'cyl', 'sphere', 'lathe', 'prism')}

def far_mode(on):
    """Vereinfacht die Grundkoerper der Bibliothek zur Laufzeit (dcbv_lib bleibt unveraendert)."""
    global FAR; FAR = on
    for k, f in _orig.items(): setattr(d, k, f)
    if not on: return
    d.box = lambda *a, **k: _orig['box'](*a, **{**k, 'bevel': 0})
    d.prism = lambda *a, **k: _orig['prism'](*a, **{**k, 'bevel': 0})
    d.cyl = lambda r, h, *a, **k: _orig['cyl'](r, h, *a, **{**k, 'bevel': 0, 'n': min(k.get('n', 24), 8 if r < 1 else 14)})
    d.sphere = lambda r, *a, **k: _orig['sphere'](r, *a, **{**k, 'n': 8})
    d.lathe = lambda p, *a, **k: _orig['lathe'](p, *a, **{**k, 'n': max(6, k.get('n', 32) // 3)})

# ---------------------------------------------------------------- Helfer
def mesh(name, verts, faces, m, parent=None, smooth=True, loc=(0, 0, 0)):
    """Offene Flaechen: Orientierung bleibt wie angegeben (wichtig fuer AO)."""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update(); me.materials.append(d.mat(m))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = loc
    if smooth:
        for p in me.polygons: p.use_smooth = True
        try: me.set_sharp_from_angle(angle=math.radians(50))
        except Exception: pass
    if parent: o.parent = parent
    return o

def surf(fn, nu, nv, m, parent=None, name='surf', flip=False, loc=(0, 0, 0), smooth=True):
    """Parametrisches Gitter fn(u, v) -> Punkt, u/v 0..1. Normale = dfn/du x dfn/dv (flip kehrt um)."""
    vs = [V(fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]; fs = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i; f = (a, a + 1, a + nu + 2, a + nu + 1); fs.append(f[::-1] if flip else f)
    return mesh(name, vs, fs, m, parent, smooth, loc)

def rod(a, b, r, m='metal', n=5, parent=None, r2=None, cap=True):
    """Stab von a nach b mit n Seiten (billiger als tube)."""
    if FAR: n = 3; cap = cap and max(r, r2 or r) > .1
    a, b = V(a), V(b); t = (b - a).normalized(); x = t.orthogonal().normalized(); y = t.cross(x); r2 = r if r2 is None else r2
    vs = [p + (x * math.cos(2 * PI * i / n) + y * math.sin(2 * PI * i / n)) * q for p, q in ((a, r), (b, r2)) for i in range(n)]
    fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if cap: fs += [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    return mesh('rod', vs, fs, m, parent, n > 6)

def pipe(points, r, m='metal', n=8, parent=None, cap=True):
    """Rohr entlang Polylinie mit Gehrung."""
    if FAR:
        big = max(r) if isinstance(r, (list, tuple)) else r
        n = 3 if big < .1 else 5; cap = cap and big >= .1
        if len(points) > 4 and not isinstance(r, (list, tuple)):
            step = max(1, (len(points) - 1) // 4); points = list(points[:-1:step]) + [points[-1]]
    P = [V(p) for p in points]; vs = []; k = len(P); x = None
    for i, p in enumerate(P):
        a = (p - P[i - 1]).normalized() if i else None; b = (P[i + 1] - p).normalized() if i < k - 1 else None
        t = (a + b).normalized() if a and b else (a or b)
        x = t.orthogonal().normalized() if x is None else (x - t * x.dot(t)).normalized(); y = t.cross(x)
        q = r[i] if isinstance(r, (list, tuple)) else r
        vs += [p + (x * math.cos(2 * PI * j / n) + y * math.sin(2 * PI * j / n)) * q for j in range(n)]
    fs = [(s * n + j, s * n + (j + 1) % n, (s + 1) * n + (j + 1) % n, (s + 1) * n + j) for s in range(k - 1) for j in range(n)]
    if cap: fs += [tuple(range(n))[::-1], tuple(range((k - 1) * n, k * n))]
    return mesh('pipe', vs, fs, m, parent, n > 5)

def fbm(p, s=1.0): return noise.fractal(V(p) * s, .9, 2.0, 3)

COL = lambda c, s: (c, s)   # Kollisionsquader in Blender-Koordinaten (Mitte, Groesse)

# ---------------------------------------------------------------- Palmen
def palm(seed, height, lean, lod=False):
    rnd = random.Random(seed)
    def axis(t):  # Stammachse, leicht geschwungen
        return V((lean[0] * t ** 1.8, lean[1] * t ** 1.8, height * t))
    rad = lambda t: .2 + .13 * max(0, 1 - t * 9) ** 2 + .015 * math.sin(t * 17 + seed) - .035 * t
    n = 6 if lod else 12; step = 1.1 if lod else height / 33.5; K = int(height / step); secs = []
    for k in range(K + 1):
        t = k / K; c = axis(t); r = rad(t)
        if lod:
            secs.append([c + V((math.cos(2 * PI * i / n), math.sin(2 * PI * i / n), 0)) * r * 1.08 for i in range(n)]); continue
        off = (k % 2) * PI / n; jit = [rnd.uniform(-.014, .014) for _ in range(n)]
        lip = []; inner = []
        for i in range(n):
            a = 2 * PI * i / n + off; u = V((math.cos(a), math.sin(a), 0)); tip = i % 2 == 0
            lip.append(c + u * (r * (1.3 if tip else 1.06) + jit[i]) + V((0, 0, .06 if tip else -.01)))
            inner.append(c + u * r * .9 + V((0, 0, .075)))
        secs += [lip, inner]
    d.loft(secs, 'wood', name='stamm', cap=True)
    C = axis(1.0)
    # Kopf: alte Blattbasen
    d.sphere(.27, C + V((0, 0, .02)), 'wood', (1, 1, 1.7), n=6 if lod else 12)
    if not lod:
        for i in range(22):
            a = i * 2.39996; h = -.55 + .045 * i; u = V((math.cos(a), math.sin(a), 0))
            rod(C + u * .17 + V((0, 0, h)), C + u * (.42 + rnd.uniform(-.04, .08)) + V((0, 0, h + .32)), .085, 'wood', 4, r2=.035)
    green_v, green_f, dead_v, dead_f = [], [], [], []
    def frond(az, el, L, droop, dead, fr):
        vs, fs = (dead_v, dead_f) if dead else (green_v, green_f)
        h = V((math.cos(az), math.sin(az), 0)); side = V((-h.y, h.x, 0)); N = 4 if lod else 10
        p = C + h * .15 + V((0, 0, .25 if not dead else -.3)); pts = [p.copy()]; tans = []
        for s in range(N):
            e = el - droop * ((s + .5) / N) ** 1.5
            t = h * math.cos(e) + V((0, 0, math.sin(e))); tans.append(t); p = p + t * (L / N); pts.append(p.copy())
        tans.append(tans[-1])
        def at(t):
            i = min(N - 1, int(t * N)); f = t * N - i
            return pts[i].lerp(pts[i + 1], f), tans[i].lerp(tans[i + 1], f).normalized()
        pipe(pts, [.045 * (1 - i / N) + .007 for i in range(N + 1)], 'wood' if dead else 'leaf', 3, cap=False)
        nl = (10 if not dead else 7) if lod else (40 if not dead else 13)
        wid = (.22 if not dead else .12) if lod else (.075 if not dead else .055)
        for sgn in (1, -1):
            for j in range(nl):
                t = .13 + .86 * (j + (.5 if sgn < 0 else 0) + fr.uniform(-.2, .2)) / nl
                t = min(.995, max(.1, t)); q, tan = at(t); up = side.cross(tan).normalized()
                if up.z < 0: up = -up
                a = math.radians(33 + 34 * t + fr.uniform(-8, 8))
                lift = (.55 if j % 3 else .15) * (1 - t * .5) + fr.uniform(-.12, .12)
                if dead: lift = -.5 + fr.uniform(-.3, .2)
                u = (side * sgn * math.cos(a) + tan * math.sin(a) + up * lift).normalized()
                ll = (.95 if not dead else .7) * math.sin(PI * (.12 + .8 * t)) ** .55 * fr.uniform(.82, 1.12)
                if t > .9: ll *= .75
                w = wid * fr.uniform(.8, 1.15); across = u.cross(up).normalized()
                if across.dot(tan) < 0: across = -across
                sag = V((0, 0, -1)) * (.11 if not dead else .2) * ll
                m = q + u * ll * .5 + sag * .28; tip = q + u * ll + sag
                k = len(vs)
                vs.extend([q - across * w * .25, q + across * w * .25, m + across * w * .5, m - across * w * .5, tip])
                quad = (k, k + 1, k + 2, k + 3); tri = (k + 3, k + 2, k + 4)
                nrm = (vs[k + 1] - vs[k]).cross(vs[k + 3] - vs[k])
                if nrm.z < 0: quad = quad[::-1]; tri = tri[::-1]
                fs.extend([quad, tri])
    count = 12 if lod else 17
    for i in range(count):
        fr = random.Random(seed * 100 + i); f = i / (count - 1)
        az = i * 2.39996 + seed + fr.uniform(-.2, .2)
        el = math.radians(76 - 72 * f + fr.uniform(-9, 9))
        L = (2.9 + 1.5 * math.sin(PI * min(1, f * .9 + .12))) * fr.uniform(.9, 1.1) * (height / 7.0) ** .3
        frond(az, el, L, math.radians(55 + 45 * f + fr.uniform(-10, 10)), False, fr)
    for i in range(3 if lod else 5):
        fr = random.Random(seed * 100 + 50 + i)
        frond(i * 2.1 + seed * 2 + fr.uniform(-.3, .3), math.radians(-25 + fr.uniform(-12, 8)), 2.5 * fr.uniform(.85, 1.15), math.radians(58), True, fr)
    mesh('wedel', green_v, green_f, 'leaf', smooth=False); mesh('duerr', dead_v, dead_f, 'wood', smooth=False)
    if not lod:  # Dattelrispen
        for i in range(4):
            a = i * 1.7 + seed; u = V((math.cos(a), math.sin(a), 0)); base = C + u * .25 + V((0, 0, .1))
            end = C + u * .75 + V((0, 0, -.55)); pipe([base, C + u * .62 + V((0, 0, .08)), end], .018, 'brass', 4, cap=False)
            for _ in range(22):
                p = end + V((rnd.uniform(-.13, .13), rnd.uniform(-.13, .13), rnd.uniform(-.22, .2)))
                rod(p, p + V((0, 0, -.075)), .027, 'leather', 4, r2=.015)

    def wind():
        """B-Kanal = Windgewicht: 0 Stammfuss, .2 Krone, 1 Wedelspitze."""
        for o in d._meshes():
            me = o.data; col = me.color_attributes['Col']
            for li, l in enumerate(me.loops):
                p = o.matrix_world @ me.vertices[l.vertex_index].co; t = min(1, max(0, p.z / height)); c = axis(t)
                if p.z < C.z - .5 and math.hypot(p.x - c.x, p.y - c.y) < .45: w = .2 * t * t
                else: w = .2 + .8 * min(1, max(0, ((p - C).length - .35) / 3.4))
                r, g, _, a = col.data[li].color; col.data[li].color = (r, g, w, a)
    mid = axis(.5)
    coll = [((axis(f + .166).x, axis(f + .166).y, height * (f + .166)), (.5, .5, height / 3)) for f in (0, .333, .667)]
    return dict(coll=coll, edge=50, ao=.45, post=wind)

def palm_a(lod=False): return palm(3, 6.3, (.45, .25), lod)
def palm_b(lod=False): return palm(11, 7.5, (-.9, .2), lod)

# ---------------------------------------------------------------- Militaerzelt 6 x 8 m, vorne (+Y) offen
def tent(lod=False):
    W, L, E, R = 6.0, 8.0, 1.9, 3.25; rnd = random.Random(5)
    bay = lambda y: abs(math.sin(PI * (y + L / 2) / 2.0))   # Stuetzen alle 2 m
    wr = lambda x, y, z: fbm((x, y, z), 2.3) * .022
    for s in (-1, 1):
        def roof(u, v, s=s):
            y = -L / 2 - .12 + (L + .24) * v; x = s * (W / 2 + .14) * (1 - u); z = E - .03 + (R - E + .03) * u
            sag = .16 * math.sin(PI * u) * bay(y) + .07 * (1 - u) ** 3 * bay(y)
            sag += .035 * math.sin(PI * u * 3) ** 2 * math.sin(PI * u) * .6
            return (x, y, z - sag + wr(x, y, z))
        surf(roof, n_(14, 4), n_(40, 8), 'fabric', name='dach', flip=(s < 0))
        def wall(u, v, s=s):
            y = -L / 2 + L * u; z = E * v
            sag = .11 * bay(y) * math.sin(PI * min(1, v * 1.05)) + .02 * math.sin(y * 9.5 + s) * (1 - v)
            x = s * (W / 2 - sag + .06 * max(0, .12 - v) / .12)
            return (x, y, z - .05 * bay(y) * v ** 3 + wr(x, y, z) * .6)
        surf(wall, n_(40, 8), n_(8, 2), 'fabric', name='wand', flip=(s < 0))
        def valance(u, v, s=s):
            y = -L / 2 + L * u; z = E - .03 - .07 * bay(y) - (.17 + .035 * abs(math.sin(PI * y / .5))) * (1 - v)
            return (s * (W / 2 + .14 + .015 * math.sin(y * 7)) , y, z)
        surf(valance, n_(64, 8), 1, 'fabric_dark', name='volant', flip=(s < 0))
        for y in (-2.0, 1.0):  # Fenster mit hochgerollter Klappe
            def win(u, v, s=s, y=y):
                yy = y - .45 + .9 * u; z = .95 + .5 * v; sag = .11 * bay(yy) * math.sin(PI * min(1, z / E * 1.05))
                return (s * (W / 2 - sag + .03), yy, z - .05 * bay(yy) * (z / E) ** 3)
            surf(win, n_(6, 1), n_(4, 1), 'fabric_dark', name='fenster', flip=(s < 0))
            pipe([Vector(win(i / 6, 1.0)) + V((s * .05, 0, .05)) for i in range(7)], .055, 'fabric', 6)
        # Gestaenge, Abspannung
        for i in range(5):
            y = -L / 2 + i * 2.0; x = s * (W / 2 - .09)
            rod((x, y, 0), (x, y, E), .035, 'wood', 6); rod((x, y, E - .06), (0, y, R - .09), .03, 'wood', 5)
            ex = s * (W / 2 + .14); peg = V((s * (W / 2 + 1.05), y + rnd.uniform(-.12, .12), .06))
            if FAR: continue
            pipe([(ex, y, E - .03), V((ex, y, E - .03)).lerp(peg, .5) + V((0, 0, -.03)), peg], .009, 'polymer_tan', 3, cap=False)
            rod((peg.x + s * .06, peg.y, 0), (peg.x - s * .02, peg.y, .17), .022, 'wood', 4)
    rod((0, -L / 2, R - .08), (0, L / 2, R - .08), .045, 'wood', 6)
    rod((0, -L / 2 + .14, 0), (0, -L / 2 + .14, R - .08), .045, 'wood', 6)
    rz = lambda x: E + (R - E) * (1 - abs(x) / (W / 2 + .14)) - .04
    # Rueckwand mit Giebel, Mittelnaht und Fenster
    def back(u, v):
        x = -W / 2 + W * u; z = rz(x) * v
        return (x, -L / 2 + .09 * math.sin(PI * u) * math.sin(PI * min(1, v)) + .02 * math.sin(x * 8) * (1 - v) + wr(x, -4, z), z)
    surf(back, n_(24, 6), n_(12, 3), 'fabric', name='rueckwand')
    def rwin(u, v):
        x = -.6 + 1.2 * u; z = 1.25 + .5 * v
        return (x, -L / 2 + .09 * math.sin(PI * (x + 3) / 6) * math.sin(PI * min(1, z / rz(x))) - .045, z)
    surf(rwin, n_(8, 1), n_(4, 1), 'fabric_dark', name='rfenster')
    # Vorderer Giebel, aufgerolltes Tor, seitlich geraffte Vorhaenge
    def gable(u, v):
        x = -W / 2 + W * u; top = rz(x); z0 = min(top - .02, 2.12 - .1 * math.sin(PI * u))
        return (x, L / 2 + wr(x, 4, v) * 2, z0 + (top - z0) * v)
    surf(gable, n_(24, 6), n_(5, 1), 'fabric', name='giebel', flip=True)
    pipe([(x, L / 2 + .09, 2.1 - .1 * math.sin(PI * (x + 3) / 6) + .02 * math.sin(x * 5)) for x in [-2.2 + i * .55 for i in range(9)]], .12, 'fabric', 9)
    for x in (() if FAR else (-1.6, -.45, .7, 1.75)):
        z = 2.1 - .1 * math.sin(PI * (x + 3) / 6)
        pipe([(x, L / 2 - .02, z + .14), (x, L / 2 + .2, z + .08), (x, L / 2 + .24, z - .04), (x, L / 2 + .12, z - .15), (x, L / 2 - .02, z - .12)], .018, 'leather', 4)
    for s in (-1, 1):
        def curtain(u, v, s=s):
            z = 2.06 * v; pinch = 1 - .55 * math.exp(-((v - .48) / .17) ** 2)
            x = s * (W / 2 - .02 - .72 * pinch * u); y = L / 2 + .02 + .13 * math.sin(u * PI * 5) * (.35 + .65 * u) * pinch
            return (x, y, z)
        surf(curtain, n_(20, 4), n_(12, 3), 'fabric', name='vorhang', flip=(s < 0))
        if not FAR: pipe([(s * (W / 2), L / 2 + .14, 1.0), (s * (W / 2 - .2), L / 2 + .19, .97), (s * (W / 2 - .42), L / 2 + .12, 1.0)], .02, 'leather', 4)
        rod((s * (W / 2 - .06), L / 2, 0), (s * (W / 2 - .06), L / 2, E), .045, 'wood', 7)
    # Innenausbau: Plane, Feldbetten, Tisch, Kisten
    surf(lambda u, v: (-2.92 + 5.84 * u, -3.92 + 7.84 * v, .012 + .006 * fbm((u * 9, v * 9, 0))), n_(12, 1), n_(16, 1), 'fabric_dark', name='boden')
    for x, y in ((-2.25, -2.6), (-2.25, -.2), (2.25, -2.6)):
        surf(lambda u, v, x=x, y=y: (x - .38 + .76 * u, y - .95 + 1.9 * v, .43 - .05 * math.sin(PI * u) * math.sin(PI * v)), n_(6, 1), n_(10, 1), 'camo', name='liege')
        for sx in (-.4, .4):
            rod((x + sx, y - .97, .44), (x + sx, y + .97, .44), .022, 'metal', 5)
            for yy in (() if FAR else (-.8, 0, .8)): rod((x + sx, y + yy, .44), (x - sx * .5, y + yy, 0), .018, 'metal', 4)
        if not FAR: d.box((.6, .32, .12), (x, y - .7, .48), 'fabric_dark', bevel=.05)
    d.box((1.5, .8, .045), (1.9, .9, .78), 'wood')
    for sx in (-.65, .65):
        for sy in (-.32, .32): rod((1.9 + sx, .9 + sy, 0), (1.9 + sx, .9 + sy, .77), .025, 'metal', 5)
    d.box((.42, .3, .24), (2.15, .95, .93), 'paint_dark', rot=(0, 0, -12)); d.box((.55, .42, .015), (1.55, .85, .81), 'polymer_tan', rot=(0, 0, 14))
    for x, y, z, r in ((-2.3, 2.4, .2, 8), (-2.3, 3.05, .2, -5), (-2.28, 2.7, .6, 3)):
        d.box((.75, .55, .39), (x, y, z), 'paint', rot=(0, 0, r), bevel=.025)
    coll = [((-W / 2 + .05, 0, E / 2), (.22, L, E)), ((W / 2 - .05, 0, E / 2), (.22, L, E)), ((0, -L / 2 + .06, 1.25), (W, .2, 2.5)),
            ((1.9, .9, .4), (1.5, .8, .8)), ((-2.3, 2.7, .4), (.8, 1.25, .8))]
    return dict(coll=coll, edge=.9, ao=.8, samples=14)

# ---------------------------------------------------------------- Schuettkorb 1.4 x 1.4 x 1.6 m
def hesco(lod=False):
    S, H = 1.4, 1.6; half = S / 2; cell = .35
    def bulge(u, v):
        return .05 * abs(math.sin(PI * u * 4)) ** .6 * abs(math.sin(PI * v * 4)) ** .6 * (1 - .4 * v) + .025 * math.sin(PI * u) * math.sin(PI * v)
    for k in range(4):
        R = Matrix.Rotation(k * PI / 2, 3, 'Z')
        def face(u, v, R=R, k=k):
            out = half - .045 + bulge(u, v) + .012 * fbm((u * 4 + k * 7, v * 5, k), 1.4)
            top = 1 - .045 * abs(math.sin(PI * u * 4))
            return R @ V((-half + .01 + (S - .02) * u, -out, H * v * (top if v > .9 else 1)))
        surf(face, n_(16, 8), n_(16, 4), 'fabric', name='stoff')
        # umgeschlagener Stoffrand
        if not FAR: surf(lambda u, v, R=R: R @ V((-half + S * u, -half + .02 + .14 * v, H - .05 * abs(math.sin(PI * u * 4)) - .09 * v + .01)), 16, 2, 'fabric', name='rand')
        for i in range(5):   # senkrechte Draehte
            x = -half + i * cell
            pipe([R @ V((x, -half - .005, 0)), R @ V((x, -half - .012, H / 2)), R @ V((x, -half - .004, H + .03))], n_(.009, .016), 'metal', 4)
        for j in range(0, 5, n_(1, 2)):   # waagrechte Draehte
            z = .02 + j * (H - .03) / 4
            pipe([R @ V((-half + i * S / 4, -half - .014 - (.012 if i % 4 else 0), z)) for i in range(0, 5, n_(1, 4))], n_(.008, .016), 'metal', 4, cap=False)
        c = R @ V((-half, -half, 0))  # Verbindungsspirale an der Ecke
        if not FAR: pipe([c + V((math.cos(t * PI / 2) * .028, math.sin(t * PI / 2) * .028, t * .05)) for t in range(int(H / .05) + 1)], .006, 'gunmetal', 3, cap=False)
    def sand(u, v):
        x, y = -half + .05 + (S - .1) * u, -half + .05 + (S - .1) * v; edge = min(1, min(u, 1 - u, v, 1 - v) * 4)
        return (x, y, H - .15 + .17 * edge ** .7 + .05 * fbm((x, y, 0), 3.0) + .022 * noise.noise(V((x, y, 1)) * 11))
    surf(sand, n_(14, 4), n_(14, 4), 'polymer_tan', name='sand')
    return dict(coll=[((0, 0, H / 2), (S, S, H))], edge=.75, ao=.35, samples=14)

# ---------------------------------------------------------------- Radar, Kuppel, Oelpumpe
def radar_dish(lod=False):
    # Sockel: Betonplatte, Gittermast, Generatorschrank
    d.box((2.6, 2.6, .25), (0, 0, .125), 'fabric', bevel=.04)
    for sx in (-1, 1):
        for sy in (-1, 1): rod((sx * .95, sy * .95, .25), (sx * .42, sy * .42, 2.2), .065, 'paint', 6)
    for z0, z1 in ((.3, 1.2), (1.2, 2.1)):
        q = lambda z: .95 - .53 * (z - .25) / 1.95
        for k in range(4):
            R = Matrix.Rotation(k * PI / 2, 3, 'Z')
            rod(R @ V((-q(z0), -q(z0), z0)), R @ V((q(z1), -q(z1), z1)), .028, 'metal', 4)
            rod(R @ V((q(z0), -q(z0), z0)), R @ V((-q(z1), -q(z1), z1)), .028, 'metal', 4)
            rod(R @ V((-q(z1), -q(z1), z1)), R @ V((q(z1), -q(z1), z1)), .03, 'paint', 4)
    d.box((1.15, 1.15, .14), (0, 0, 2.27), 'paint', bevel=.02)
    d.box((.7, .45, 1.0), (.0, -.95, .75), 'paint', bevel=.03); d.box((.55, .03, .8), (0, -1.185, .75), 'paint_dark', bevel=.008)
    pipe([(0, -.95, 1.25), (0, -.7, 1.5), (0, -.35, 2.2)], .03, 'rubber', 6)
    d.cyl(.34, .3, (0, 0, 2.48), 'paint_dark', n=16)
    yaw = d.empty('dish_yaw', (0, 0, 2.63))
    d.cyl(.28, .18, (0, 0, .09), 'paint', n=16, parent=yaw)
    for s in (-1, 1):
        d.box((.12, .4, 1.0), (s * .5, 0, .65), 'paint', parent=yaw, taper=(1, .6))
        d.cyl(.09, .18, (s * .57, 0, 1.0), 'gunmetal', axis='X', parent=yaw, n=12)
    d.box((1.1, .42, .14), (0, 0, .2), 'paint', parent=yaw)
    d.cyl(.05, 1.0, (0, 0, 1.0), 'metal', axis='X', parent=yaw, n=10)
    # Spiegel: rechteckig gerundeter Parabolausschnitt 3.2 x 1.8, blickt nach +Y
    def dish(u, v, off=0.0):
        a = 2 * u - 1; b = 2 * v - 1
        x = 1.65 * a * (1 - .12 * abs(b) ** 3); z = .95 * b * (1 - .2 * abs(a) ** 3)
        return (x, .1 + .17 * x * x + .22 * z * z + off, 1.15 + z)
    surf(lambda u, v: dish(u, v, .02), 20, 12, 'paint', yaw, 'spiegel', flip=True)
    surf(lambda u, v: dish(u, v, -.02), 20, 12, 'paint_dark', yaw, 'spiegelr')
    for e in ([dish(i / 20, 0) for i in range(21)], [dish(1, i / 12) for i in range(13)], [dish(1 - i / 20, 1) for i in range(21)], [dish(0, 1 - i / 12) for i in range(13)]):
        pipe(e, .032, 'metal', 6, yaw)
    for v in (.22, .5, .78): pipe([dish(i / 12, v, -.09) for i in range(13)], .025, 'metal', 4, yaw)
    for u in (.3, .7):
        pipe([dish(u, i / 8, -.09) for i in range(9)], .03, 'metal', 4, yaw); rod((dish(u, .5)[0], -.02, 1.0), dish(u, .5, -.09), .04, 'paint', 6, yaw)
    horn = V((0, 1.35, .72))
    for u, v in ((0, 0), (1, 0), (.5, 1)): rod(dish(u, v), horn, .018, 'metal', 4, yaw)
    d.box((.22, .2, .16), horn, 'paint_dark', parent=yaw, bevel=.03)
    rod((-1.2, .35, 2.02), (-1.2, .35, 2.45), .012, 'metal', 4, yaw); d.sphere(.04, (-1.2, .35, 2.47), 'light_red', n=8, parent=yaw)
    return dict(coll=[((0, 0, .125), (2.6, 2.6, .25)), ((0, 0, 1.3), (1.4, 1.4, 2.1)), ((0, -.95, .75), (.75, .55, 1.0))], edge=.8, ao=.6, nodes=['dish_yaw'])

def radome(lod=False):
    R = 4.5; base = 1.1
    d.lathe([(4.25, 0), (4.3, .1), (4.2, base - .12), (4.35, base - .08), (4.35, base + .05)], m='fabric', axis='Z', n=40, name='sockel')
    cz = base + 2.3
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=R)
    bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=(0, 0, base - cz), plane_no=(0, 0, 1), clear_inner=True)
    bm.verts.ensure_lookup_table()
    # Panelfugen: jedes Feld einzeln einziehen, leicht nach aussen gewoelbt
    seams = bm.copy()
    if FAR: inner = set()
    else:
        res = bmesh.ops.inset_individual(bm, faces=list(bm.faces), thickness=.028, depth=0)
        inner = set(bm.faces) - set(res['faces'])
    moved = set()
    for f in inner:
        c = f.calc_center_median()
        for v in f.verts:
            if v not in moved: v.co += c.normalized() * .022; moved.add(v)
    me = bpy.data.meshes.new('kuppel'); bm.to_mesh(me); bm.free(); me.materials.append(d.mat('camo'))
    for p in me.polygons: p.use_smooth = False
    o = bpy.data.objects.new('kuppel', me); bpy.context.scene.collection.objects.link(o); o.location.z = cz; seams.free()
    d.lathe([(math.sqrt(R * R - 2.3 ** 2) + .03, base), (math.sqrt(R * R - 2.3 ** 2) + .03, base + .12)], m='paint_dark', axis='Z', n=40, name='flansch', closed=False)
    # Tuer, Treppe, Technik
    d.box((1.1, .25, 2.0), (0, 4.28, 1.0), 'paint', bevel=.04); d.box((.85, .05, 1.75), (0, 4.42, .93), 'paint_dark', bevel=.015)
    d.box((1.3, .5, .1), (0, 4.45, 2.06), 'paint'); rod((.28, 4.47, .9), (.28, 4.47, 1.12), .02, 'metal', 6)
    d.box((1.4, .5, .18), (0, 4.65, .09), 'fabric_dark', bevel=.02)
    for x, a in ((-1, 150), (1, 205)):
        r = math.radians(a); p = V((math.sin(r) * 4.45, math.cos(r) * 4.45, .6))
        d.box((1.0, .55, 1.0), p, 'paint', rot=(0, 0, -a), bevel=.04)
        for k in range(n_(5, 0)): d.box((.8, .04, .06), p + V((math.sin(r) * .29, math.cos(r) * .29, -.3 + .15 * k)), 'paint_dark', rot=(0, 0, -a), bevel=.008)
    rod((0, 0, cz + R - .05), (0, 0, cz + R + .7), .03, 'metal', 6); d.sphere(.09, (0, 0, cz + R + .75), 'light_red', n=10)
    return dict(coll=[((0, 0, 2.3), (8.0, 4.6, 4.6)), ((0, 0, 2.3), (4.6, 8.0, 4.6)), ((0, 0, 2.3), (7.0, 7.0, 4.6)), ((0, 0, 6.0), (6.0, 6.0, 3.0))], edge=1.6, ao=1.0)

def pumpjack(lod=False):
    # Bohrloch bei +Y (Pferdekopf), Antrieb bei -Y
    d.box((2.4, 8.4, .22), (0, -.3, .11), 'fabric', bevel=.05)
    for s in (-1, 1): d.box((.18, 7.4, .24), (s * .72, -.5, .34), 'paint_dark', bevel=.02)
    for y in (-3.9, -2.4, -.8, .9, 2.4): d.box((1.6, .16, .18), (0, y, .34), 'paint_dark')
    P = V((0, 0, 3.55))   # Drehachse des Balkens
    for s in (-1, 1):
        rod((s * .7, .95, .45), (s * .17, .06, 3.42), .085, 'paint', 8); rod((s * .7, -.95, .45), (s * .17, -.06, 3.42), .085, 'paint', 8)
        rod((s * .5, .56, 1.6), (s * .5, -.56, 1.6), .045, 'paint', 6); rod((s * .66, .9, .6), (s * .5, -.56, 1.6), .03, 'paint', 4)
        d.box((.16, .34, .22), (s * .2, 0, 3.45), 'gunmetal')
    for i in range(n_(10, 0)):
        z = .7 + i * .28; y = -.95 + (z - .45) / 2.97 * .89
        rod((-.2, y - .02, z), (.2, y - .02, z), .016, 'metal', 4)
    beam = d.empty('beam', P)
    d.box((.26, 4.9, .08), (0, .05, .2), 'paint', parent=beam); d.box((.26, 4.9, .08), (0, .05, -.2), 'paint', parent=beam); d.box((.07, 4.9, .36), (0, .05, 0), 'paint', parent=beam)
    for y in (-2.3, -1.2, 0, 1.2, 2.3): d.box((.24, .07, .36), (0, y, 0), 'paint', parent=beam, bevel=.008)
    d.cyl(.11, .62, (0, 0, -.06), 'gunmetal', axis='X', parent=beam, n=14)
    # Pferdekopf: Kreisbogen um die Drehachse, damit das Seil senkrecht bleibt
    arc = [(2.9 * math.cos(a), 2.9 * math.sin(a)) for a in [math.radians(24 - i * 4.4) for i in range(11)]]
    d.prism(arc + [(2.3, -.72), (2.1, -.2), (2.12, .24), (2.35, .7)], .34, m='warn', parent=beam, bevel=.025)
    for s in (() if FAR else (-1, 1)): pipe([(s * .12, y + .012, z) for y, z in arc], .014, 'metal', 4, beam)
    for s in (-1, 1): rod((s * .12, 2.9, -.3), (s * .12, 2.9, -2.35), .012, 'metal', 5, beam)   # Seil
    d.box((.44, .1, .1), (0, 2.9, -2.4), 'gunmetal', parent=beam)
    rod((0, 2.9, -2.4), (0, 2.9, -3.2), .022, 'metal', 8, beam)   # Polierstange
    d.cyl(.075, .82, (0, -2.2, -.3), 'gunmetal', axis='X', parent=beam, n=10)
    for s in (-1, 1): rod((s * .42, -2.2, -.3), (s * .42, -2.05, -2.3), .055, 'paint', 8, beam)   # Pleuel
    # Getriebe und Motor
    C = V((0, -2.15, 1.35))
    d.box((.66, 1.15, .95), (0, -2.15, .95), 'paint', bevel=.12, seg=3); d.box((.9, 1.3, .14), (0, -2.15, .52), 'paint_dark')
    d.cyl(.5, .5, (0, -2.15, 1.25), 'paint', axis='X', n=24, bevel=.04)
    crank = d.empty('crank', C)
    d.cyl(.1, 1.0, (0, 0, 0), 'metal', axis='X', parent=crank, n=12)
    for s in (-1, 1):
        d.box((.1, .34, 1.05), (s * .52, 0, -.4), 'paint_dark', parent=crank, bevel=.03, taper=(1, 1.25))
        d.prism([(math.cos(a) * .66, math.sin(a) * .66 - .62) for a in [math.radians(200 + i * 14) for i in range(11)]] + [(.25, -.45), (-.25, -.45)], .16, (s * .6, 0, 0), 'warn', parent=crank, bevel=.02)
        d.cyl(.07, .22, (s * .5, .08, -.82), 'gunmetal', axis='X', parent=crank, n=10)
    d.box((.7, .75, .55), (0, -3.6, .73), 'paint_dark', bevel=.08, seg=3)
    d.cyl(.24, .1, (.45, -3.6, .8), 'gunmetal', axis='X', n=20); d.cyl(.36, .1, (.45, -2.6, 1.0), 'gunmetal', axis='X', n=24)
    for dz, a, b in (() if FAR else ((.24, (.8, 1.04), (.8, 1.36)), (-.24, (.8, .56), (.8, .64)))): pipe([(.5, -3.6, a[1]), (.5, -2.6, b[1])], .022, 'rubber', 6)
    for y in (() if FAR else (-3.85, -3.7, -3.55, -3.4)): d.box((.74, .04, .5), (0, y, .75), 'metal', bevel=.008)
    # Bohrlochkopf
    y = 2.9
    d.cyl(.3, .1, (0, y, .27), 'gunmetal', n=20); d.cyl(.16, .55, (0, y, .55), 'paint_dark', n=16); d.cyl(.23, .07, (0, y, .84), 'gunmetal', n=16)
    d.cyl(.09, .35, (0, y, 1.0), 'metal', n=12); rod((0, y, 1.1), (0, y, 1.55), .03, 'metal', 8)
    pipe([(0, y, .6), (.55, y, .6), (.75, y + .2, .6), (.75, y + .75, .6), (.75, y + .75, .05)], .075, 'paint_dark', 10)
    d.cyl(.15, .03, (.4, y, .78), 'warn', n=14); rod((.4, y, .6), (.4, y, .78), .025, 'metal', 6)
    # Schutzgelaender um die Kurbel
    for s in (-1, 1):
        for yy in (-3.1, -2.2, -1.3): rod((s * 1.08, yy, .22), (s * 1.08, yy, 1.15), .028, 'warn', 6)
        for z in (.7, 1.15): rod((s * 1.08, -3.1, z), (s * 1.08, -1.3, z), .028, 'warn', 6)
    return dict(coll=[((0, -.3, .2), (2.4, 8.4, .4)), ((0, 0, 1.9), (1.3, 1.8, 3.4)), ((0, -2.15, 1.0), (1.4, 1.5, 1.6)), ((0, -3.6, .75), (1.0, .8, .9)),
                      ((0, .05, 3.55), (.4, 5.0, .6)), ((0, 2.9, .75), (.7, .7, 1.5))], edge=.9, ao=.7, nodes=['beam', 'crank'])

# ---------------------------------------------------------------- Tank, Rohre, Mast
def tank_big(lod=False):
    R, H = 4.0, 6.2
    d.lathe([(R + .15, 0), (R + .15, .2), (R, .22)], m='fabric_dark', axis='Z', n=48, name='fundament')
    prof = [(R, .2)]
    for i in range(1, 4):
        z = .2 + (H - .2) * i / 4; prof += [(R, z - .035), (R + .035, z - .02), (R + .035, z + .02), (R, z + .035)]
    prof += [(R, H - .12), (R + .08, H - .1), (R + .08, H), (R - .1, H + .05), (2.0, H + .38), (.35, H + .55), (.35, H + .62)]
    if FAR: prof = [(R, .2), (R, H), (2.0, H + .38), (.35, H + .55), (.35, H + .62)]
    d.lathe(prof, m='paint', axis='Z', n=n_(48, 60), name='mantel')
    for k in range(n_(16, 0)):   # Blechstoesse und Dachsparren
        a = 2 * PI * (k + .5) / 16; u = V((math.cos(a), math.sin(a), 0))
        for i in range(4):
            aa = a + (i % 2) * PI / 16; w = V((math.cos(aa), math.sin(aa), 0))
            rod(w * (R + .004) + V((0, 0, .25 + i * (H - .2) / 4)), w * (R + .004) + V((0, 0, .15 + (i + 1) * (H - .2) / 4)), .016, 'paint', 4)
        rod(u * (R - .15) + V((0, 0, H + .09)), u * .4 + V((0, 0, H + .58)), .03, 'paint_dark', 4)
    d.cyl(.5, .25, (0, 0, H + .68), 'gunmetal', n=20)
    # Leiter mit Rueckenschutz an +Y
    top = H + .95
    for s in (-1, 1): rod((s * .24, R + .2, .1), (s * .24, R + .2, top), .028, 'metal', 6)
    z = .35
    while z < H + .1: rod((-.24, R + .2, z), (.24, R + .2, z), .016, 'metal', 4); z += n_(.3, .9)
    for z in (() if FAR else (2.4, 3.2, 4.0, 4.8, 5.6, 6.4)):
        pipe([(.38 * math.cos(a), R + .22 + .45 * math.sin(a), z) for a in [PI * i / 8 for i in range(9)]], .018, 'warn', 4)
    for a in (() if FAR else (.25, .5, .75)): rod((.38 * math.cos(PI * a), R + .22 + .45 * math.sin(PI * a), 2.4), (.38 * math.cos(PI * a), R + .22 + .45 * math.sin(PI * a), 6.4), .014, 'warn', 4)
    for z in (() if FAR else (1.0, 3.0, 5.0)): d.box((.6, .26, .05), (0, R + .08, z), 'metal')
    # Gelaender rund ums Dach (Luecke an der Leiter)
    N = n_(28, 14); rr = R - .02; ring = []
    for i in range(N + 1):
        a = PI / 2 + .12 + (2 * PI - .24) * i / N; u = V((math.cos(a) * rr, math.sin(a) * rr, 0)); ring.append(u)
        rod(u + V((0, 0, H)), u + V((0, 0, H + .85)), .025, 'warn', 5)
    for z in ((H + .85,) if FAR else (H + .45, H + .85)): rod_ring = [p + V((0, 0, z)) for p in ring]; [rod(a, b, .022, 'warn', 5, cap=False) for a, b in zip(rod_ring, rod_ring[1:])] if FAR else pipe(rod_ring, .022, 'warn', 5)
    # Stutzen, Ventil, Mannloch
    pipe([(-R + .1, 0, .75), (-R - .6, 0, .75), (-R - .85, 0, .5), (-R - .85, 0, 0)], .17, 'paint_dark', 12)
    for x in (-R - .05, -R - .45): d.cyl(.25, .08, (x, 0, .75), 'gunmetal', axis='X', n=16)
    rod((-R - .45, 0, .75), (-R - .45, 0, 1.2), .03, 'metal', 6); pipe([(-R - .45 + .2 * math.cos(a), .2 * math.sin(a), 1.2) for a in [2 * PI * i / 12 for i in range(13)]], .022, 'warn', 5)
    d.cyl(.4, .1, (R + .02, 0, 1.0), 'gunmetal', axis='X', n=24)
    if not FAR: d.bolts([(R + .08, .32 * math.cos(2 * PI * i / 10), 1.0 + .32 * math.sin(2 * PI * i / 10)) for i in range(10)], .025, .04, 'X')
    s = 2 * R
    return dict(coll=[((0, 0, H / 2), (s * .94, s * .4, H)), ((0, 0, H / 2), (s * .4, s * .94, H)), ((0, 0, H / 2), (s * .74, s * .74, H + .05))], edge=1.4, ao=.8)

def pipes(lod=False):
    """4 m Modul entlang X, Enden buendig zum Aneinanderreihen."""
    lanes = ((-.55, .55, .19, 'paint'), (0, .5, .12, 'paint_dark'), (.45, .42, .09, 'paint'))
    for y, z, r, m in lanes:
        rod((-2, y, z), (2, y, z), r, m, 16, cap=False)
        for x in (-1.94, 0.0, 1.94): d.cyl(r + .05, .06, (x, y, z), 'gunmetal', axis='X', n=16)
        d.bolts([(x, y + (r + .025) * math.cos(a), z + (r + .025) * math.sin(a)) for x in (0.035,) for a in [2 * PI * i / 8 for i in range(8)]], .016, .03, 'X')
    for x in (-1.35, 1.35):
        d.box((.14, 1.55, .12), (x, -.08, .3), 'metal'); d.box((.3, 1.7, .06), (x, -.08, .03), 'fabric_dark')
        for y in (-.75, .6): d.box((.12, .12, .24), (x, y, .16), 'metal')
    def wheel(c, r):
        pipe([V(c) + V((r * math.cos(a), r * math.sin(a), 0)) for a in [2 * PI * i / 16 for i in range(17)]], .022, 'warn', 6)
        for a in (0, PI / 2): rod(V(c) - V((r * math.cos(a), r * math.sin(a), 0)), V(c) + V((r * math.cos(a), r * math.sin(a), 0)), .012, 'warn', 4)
    for x, y, z, r in ((-.7, -.55, .55, .19), (.75, 0, .5, .12)):
        d.sphere(r * 1.35, (x, y, z), 'gunmetal', (1.1, 1, 1), n=16)
        d.cyl(r * .7, r * 1.6, (x, y, z + r * 1.2), 'gunmetal', n=12); rod((x, y, z + r), (x, y, z + r + .38), .02, 'metal', 8)
        wheel((x, y, z + r + .38), r + .06)
    pipe([(.9, .45, .42), (.9, .45, .95), (.9, .3, 1.05), (.9, -.45, 1.05), (.9, -.55, .95), (.9, -.55, .7)], .06, 'paint', 10)
    d.cyl(.075, .05, (.9, -.05, 1.13), 'metal', n=14); d.sphere(.02, (.9, -.05, 1.17), 'light_red', n=8)
    return dict(coll=[((0, -.08, .45), (4.0, 1.5, .9))], edge=.6, ao=.5)

def power_pole(lod=False):
    pipe([(0, 0, 0), (.02, .01, 2.6), (-.015, -.01, 5.4), (.01, 0, 8.0)], [.15, .135, .12, .1], 'wood', 10)
    d.box((1.7, .11, .12), (0, .1, 7.62), 'wood', bevel=.015); d.box((1.15, .1, .11), (0, .1, 6.95), 'wood', bevel=.015)
    for s in (-1, 1):
        rod((s * .55, .17, 7.57), (0, .13, 7.12), .018, 'gunmetal', 4)
        for x, z in ((s * .76, 7.68), (s * .42, 7.68), (s * .48, 7.01)):
            rod((x, .1, z), (x, .1, z + .1), .014, 'metal', 6)
            d.lathe([(.035, 0), (.055, .02), (.035, .045), (.05, .065), (.03, .1), (.012, .12)], (x, .1, z + .07), 'glass', axis='Z', n=10, name='isolator')
    d.box((.32, .28, .5), (0, -.24, 6.0), 'paint', bevel=.07, seg=3)
    for x in (-.08, .08): d.lathe([(.025, 0), (.045, .03), (.02, .06), (.035, .09), (.012, .12)], (x, -.24, 6.25), 'glass', axis='Z', n=8, name='isolator')
    pipe([(.08, -.24, 6.37), (.3, -.1, 6.8), (.42, .1, 7.05)], .008, 'rubber', 4); pipe([(-.08, -.24, 6.37), (-.3, -.1, 6.8), (-.48, .1, 7.05)], .008, 'rubber', 4)
    pipe([(.02, .13, 6.9), (.14, .02, 5.0), (.15, -.02, 1.0)], .01, 'rubber', 4)
    for z in (.9, 1.0): d.cyl(.158, .035, (0, 0, z), 'gunmetal', n=12)
    return dict(coll=[((0, 0, 4.0), (.3, .3, 8.0))], edge=.6, ao=.4)

# ---------------------------------------------------------------- Sandsaecke
def bag(c, yaw, rnd, sx=.56, sy=.3, sz=.15):
    """Ein gefuellter Sandsack: flaches Kissen mit Zipfeln und Falten."""
    R = Matrix.Rotation(yaw + rnd.uniform(-.07, .07), 3, 'Z') @ Matrix.Rotation(rnd.uniform(-.05, .05), 3, 'X')
    c = V(c); k = rnd.uniform(0, 50); L = sx * rnd.uniform(.94, 1.06)
    if FAR:   # Sechseck mit gefaster Ober- und Unterseite
        ring = [(math.copysign(abs(math.cos(a)) ** .6, math.cos(a)) * L / 2, math.copysign(abs(math.sin(a)) ** .7, math.sin(a)) * sy / 2) for a in [PI * i / 3 for i in range(6)]]
        vs = [c + R @ V((x * q, y * q, z)) for q, z in ((.82, -sz * .34), (1, 0), (.8, sz * .46)) for x, y in ring]
        fs = [(j * 6 + i, j * 6 + (i + 1) % 6, j * 6 + 6 + (i + 1) % 6, j * 6 + 6 + i) for j in range(2) for i in range(6)] + [(12, 13, 14, 15, 16, 17)]
        mesh('sack', vs, fs, 'fabric' if rnd.random() < .7 else 'polymer_tan'); return
    nu, nv = 10, 7; vs = []; fs = []
    def sp(a, e): return math.copysign(abs(a) ** e, a)
    for j in range(nv + 1):
        ph = -PI / 2 + PI * j / nv
        for i in range(nu):
            th = 2 * PI * i / nu
            x = L / 2 * sp(math.cos(th), .6) * sp(math.cos(ph), .42); y = sy / 2 * sp(math.sin(th), .7) * sp(math.cos(ph), .5); z = sz / 2 * sp(math.sin(ph), .75)
            pinch = max(0, abs(x) / (L / 2) - .72) / .28
            z *= 1 - .55 * pinch; y *= 1 - .12 * pinch
            if z < 0: z *= .7
            n = noise.noise(V((x * 9 + k, y * 9, z * 9)))
            vs.append(c + R @ V((x, y * (1 + .16 * n), z + .022 * n - .012 * math.cos(x / L * PI) * (1 if z < 0 else 0))))
    for j in range(nv):
        for i in range(nu):
            a = j * nu + i; b = j * nu + (i + 1) % nu; fs.append((a, b, b + nu, a + nu))
    mesh('sack', vs, fs, 'fabric' if rnd.random() < .7 else 'polymer_tan')

def sandbags(lod=False):
    rnd = random.Random(2)
    for row in range(6):
        z = .072 + row * .128; shift = (row % 2) * .27
        for y in ((-.13, .13) if row < 3 else (0,)):
            x = -1.0 + shift
            while x <= 1.01 - shift * 0:
                a, b = max(-1.0, x - .27), min(1.0, x + .27)
                if b - a > .2: bag(((a + b) / 2, y, z), 0, rnd, sx=(b - a) * 1.04)
                x += .54
    return dict(coll=[((0, 0, .4), (2.0, .5, .8))], edge=1, ao=.25, samples=20)

def sandbags_corner(lod=False):
    """Viertelbogen, Schenkel etwa 1.6 m; Aussenecke Richtung +X/+Y."""
    rnd = random.Random(9); R = 1.35
    for row in range(6):
        z = .072 + row * .128
        for r in ((R - .13, R + .13) if row < 3 else (R,)):
            n = int(round(r * PI / 2 / .54)); shift = .5 if row % 2 else 0
            cnt = n + (0 if shift else 0)
            for i in range(cnt + (0 if shift else 0)):
                a = (i + .5 + shift) / n * (PI / 2); w = r * PI / 2 / n
                if shift and i == cnt - 1: continue
                bag((-.75 + r * math.sin(a), -.75 + r * math.cos(a), z), -a, rnd, sx=w * 1.06)
            if shift:
                for a, f in ((.25 / n, .5), (1 - .25 / n, .5)):
                    bag((-.75 + r * math.sin(a * PI / 2), -.75 + r * math.cos(a * PI / 2), z), -a * PI / 2, rnd, sx=r * PI / 2 / n * f * 1.1)
    coll = []
    for i in range(3):
        a = (i + .5) / 3 * PI / 2; x, y = -.75 + R * math.sin(a), -.75 + R * math.cos(a)
        coll.append(((x, y, .4), ((.75, .55, .8), (.68, .68, .8), (.55, .75, .8))[i]))
    return dict(coll=coll, edge=1, ao=.25, samples=20)

# ---------------------------------------------------------------- Tarnnetz, Windsack, Flaggenmast, Brunnen
def camo_net(lod=False):
    rnd = random.Random(4); S = 8.0
    poles = [(x, y) for x in (-3.3, 0, 3.3) for y in (-3.3, 0, 3.3)]
    def hz(x, y):
        """Zelthoehe: an den Stangen hoch, dazwischen durchhaengend, Raender abgespannt."""
        z = 1.9 + .25 * math.cos(x * PI / 3.3) * math.cos(y * PI / 3.3) + .3 * math.exp(-(x * x + y * y) / 3)
        for c in (x, y):
            over = max(0, abs(c) - 3.3) / .7; z -= 1.15 * over ** 1.2
        return z + .09 * fbm((x, y, 0), 1.4)
    N = n_(50, 19); step = S / N; vs = []; fs = []; mats = []
    for j in range(N):
        for i in range(N):
            cx, cy = -S / 2 + (i + .5) * step + rnd.uniform(-.05, .05), -S / 2 + (j + .5) * step + rnd.uniform(-.05, .05)
            if noise.noise(V((cx * 2.2, cy * 2.2, 3.7))) < -.2 or max(abs(cx), abs(cy)) > 3.85 + .12 * rnd.random(): continue
            # je Zelle ein spitzes, verdrehtes Blatt; ueberlappt die Nachbarn
            ang = rnd.uniform(0, 2 * PI); u = V((math.cos(ang), math.sin(ang), 0)); w = V((-u.y, u.x, 0)); c = V((cx, cy, 0)); k = len(vs)
            L = rnd.uniform(.11, .17) * n_(1, 2.6); B = rnd.uniform(.055, .095) * n_(1, 2.8)
            for p, drop in ((c - u * L, 0), (c - w * B + u * rnd.uniform(-.04, .04), rnd.uniform(-.03, .05)),
                            (c + u * L, rnd.uniform(0, .12) if rnd.random() < .5 else 0), (c + w * B + u * rnd.uniform(-.04, .04), rnd.uniform(-.05, .03))):
                vs.append((p.x, p.y, hz(p.x, p.y) - drop + rnd.uniform(-.02, .02)))
            fs.append((k, k + 1, k + 2, k + 3))
            mats.append(0 if noise.noise(V((cx * .8, cy * .8, 1))) > .06 else (1 if noise.noise(V((cx, cy, 5))) > -.05 else 2))
    for m, name in enumerate(('camo', 'fabric', 'fabric_dark')):
        sel = [f for f, mm in zip(fs, mats) if mm == m]
        used = sorted({i for f in sel for i in f}); idx = {v: n for n, v in enumerate(used)}
        mesh('netz%d' % m, [vs[i] for i in used], [tuple(idx[i] for i in f) for f in sel], name, smooth=False)
    for t in (() if FAR else (-3.85, -2.2, -.8, .8, 2.2, 3.85)):   # Tragleinen
        pipe([(x, t, hz(x, t) - .02) for x in [-3.95 + i * .395 for i in range(21)]], .012, 'fabric_dark', 3, cap=False)
        pipe([(t, y, hz(t, y) - .02) for y in [-3.95 + i * .395 for i in range(21)]], .012, 'fabric_dark', 3, cap=False)
    for x, y in poles:
        top = hz(x, y)
        rod((x, y, 0), (x, y, top + .06), .035, 'wood', 6)
        if (x, y) != (0, 0) and not FAR:
            out = V((math.copysign(1, x) if x else 0, math.copysign(1, y) if y else 0, 0)).normalized()
            p = V((x, y, top)); peg = V((x, y, .08)) + out * 1.35
            pipe([p, peg], .01, 'polymer_tan', 3, cap=False); rod(peg + V((0, 0, -.08)), peg + V((0, 0, .1)), .022, 'wood', 4)
    return dict(coll=[((x, y, 1.0), (.15, .15, 2.0)) for x, y in poles], edge=1.0, ao=.35, samples=12)

def windsock(lod=False):
    d.box((.5, .5, .2), (0, 0, .1), 'fabric', bevel=.03)
    rod((0, 0, .2), (0, 0, 4.0), .06, 'metal', 10, r2=.045)
    for z in (1.0, 2.0, 3.0): d.cyl(.068, .08, (0, 0, z), 'warn', n=10)
    for k in range(3):
        a = 2 * PI * k / 3; pipe([(0, 0, 2.6), (1.1 * math.cos(a), 1.1 * math.sin(a), .03)], .007, 'gunmetal', 3, cap=False)
    sock = d.empty('sock', (0, 0, 4.0))
    d.cyl(.09, .14, (0, 0, .05), 'gunmetal', parent=sock, n=10)
    rod((0, 0, .1), (0, .32, .1), .022, 'metal', 6, sock)
    pipe([(.27 * math.cos(a), .32, .1 + .27 * math.sin(a)) for a in [2 * PI * i / 16 for i in range(17)]], .018, 'metal', 5, sock)
    L = 1.7
    def cloth(u, v, i=0):   # Sack zeigt nach +Y (Wind), haengt leicht durch
        t = (i + v) / 5; a = 2 * PI * u; r = .27 - .17 * t
        r *= 1 + .07 * math.sin(a * 5 + t * 9) * t
        return (r * math.cos(a), .32 + L * t, .1 + r * math.sin(a) - .42 * t * t)
    for i in range(5):
        surf(lambda u, v, i=i: cloth(u, v, i), 16, 3, 'warn' if i % 2 == 0 else 'camo', sock, 'bahn', flip=True)
    return dict(coll=[((0, 0, 2.0), (.14, .14, 4.0))], edge=.6, ao=.3, nodes=['sock'])

def flagpole(lod=False):
    d.cyl(.32, .18, (0, 0, .09), 'fabric', n=20, bevel=.03); d.cyl(.11, .14, (0, 0, .25), 'gunmetal', n=16)
    rod((0, 0, .3), (0, 0, 6.42), .055, 'metal', 12, r2=.033)
    d.sphere(.062, (0, 0, 6.47), 'brass', n=14)
    d.box((.05, .1, .16), (0, -.07, 1.15), 'gunmetal')
    pipe([(0, -.11, 1.1), (0, -.075, 3.5), (0, -.05, 6.38)], .006, 'fabric', 3); pipe([(0, -.12, 1.1), (.02, -.09, 3.5), (.01, -.04, 6.38)], .006, 'fabric', 3)
    def late():
        # eigener Knoten 'cloth': Ursprung oben am Mast, +X = Flug, haengt 1.1 m nach unten
        nx, nz = 24, 14
        o = surf(lambda u, v: (1.8 * u, 0, -1.1 + 1.1 * v), nx, nz, 'fabric', None, 'cloth', loc=(.045, 0, 6.36))
    return dict(coll=[((0, 0, 3.2), (.14, .14, 6.4))], edge=.7, ao=.3, late=late, nodes=['cloth'])

def well(lod=False):
    rnd = random.Random(6)
    R = .95
    for row in range(4):   # gemauerte Steine
        n = 13; z = .1 + row * .2; a0 = (row % 2) * PI / n
        for i in range(n):
            a = a0 + 2 * PI * i / n; w = 2 * PI * R / n
            rr = R + rnd.uniform(-.02, .025)
            d.box((w * rnd.uniform(.9, .97), .3 + rnd.uniform(-.03, .03), .185), (rr * math.cos(a), rr * math.sin(a), z), 'fabric' if rnd.random() < .65 else 'polymer_tan',
                  rot=(rnd.uniform(-2.5, 2.5), rnd.uniform(-2, 2), math.degrees(a) + 90), bevel=.035, seg=1)
    for i in range(12):
        a = 2 * PI * (i + .25) / 12; rr = R
        d.box((2 * PI * R / 12 * .96, .44, .11), (rr * math.cos(a), rr * math.sin(a), .93 + rnd.uniform(-.008, .008)), 'fabric', rot=(0, 0, math.degrees(a) + 90), bevel=.025, seg=1)
    d.lathe([(.82, .02), (.82, .9)], m='fabric_dark', axis='Z', n=26, name='schacht') if False else None
    surf(lambda u, v: (.81 * v * math.cos(2 * PI * u), .81 * v * math.sin(2 * PI * u), .28), n_(24, 8), n_(3, 1), 'glass', name='wasser')
    d.cyl(1.35, .06, (0, 0, .025), 'fabric_dark', n=24) if False else None
    for s in (-1, 1):
        d.box((.14, .14, 2.3), (s * 1.02, 0, 1.15), 'wood', bevel=.02)
        rod((s * 1.02, 0, 1.75), (s * .62, 0, 2.2), .04, 'wood', 6)
    d.box((2.35, .15, .15), (0, 0, 2.33), 'wood', bevel=.02)
    d.cyl(.09, 1.9, (0, 0, 1.82), 'wood', axis='X', n=12)
    for i in range(n_(9, 0)): pipe([(-.18 + i * .022 + .02 * math.cos(a), .105 * math.cos(a), 1.82 + .105 * math.sin(a)) for a in [2 * PI * k / 12 for k in range(13)]], .012, 'polymer_tan', 3, cap=False)
    pipe([(0, .1, 1.82), (0, .11, 1.45), (0, .11, 1.25)], .012, 'polymer_tan', 5)
    pipe([(1.0, 0, 1.82), (1.22, 0, 1.82), (1.22, .22, 1.82), (1.38, .22, 1.82)], .022, 'gunmetal', 6)
    def bucket(c):
        d.lathe([(.12, 0), (.165, .28), (.172, .29), (.15, .28), (.11, .03)], c, 'wood', axis='Z', n=14, name='eimer')
        for z, r in ((.05, .13), (.23, .158)): d.cyl(r, .02, (c[0], c[1], c[2] + z), 'gunmetal', n=14)
        pipe([(c[0] - .165, c[1], c[2] + .28), (c[0], c[1], c[2] + .42), (c[0] + .165, c[1], c[2] + .28)], .008, 'gunmetal', 4)
    bucket((0, .11, .84 + .02)); bucket((1.25, -.55, 0))
    return dict(coll=[((0, 0, .5), (2.3, 1.7, 1.0)), ((0, 0, .5), (1.7, 2.3, 1.0)), ((-1.02, 0, 1.2), (.16, .16, 2.4)), ((1.02, 0, 1.2), (.16, .16, 2.4))], edge=.5, ao=.4)

# ---------------------------------------------------------------- Flugzeugwrack (eigener Entwurf), halb im Sand
def jet_wreck(lod=False):
    rnd = random.Random(8)
    def hole(x, y, z): return fbm((x + 3.1, y, z), .72) + .12 * noise.noise(V((x, y, z)) * 3.5)
    def shell(secs, n, m, name, tear=.22, keep=lambda c: True, inner=True, parent=None):
        """Aussenhaut mit ausgebrannten Loechern. secs: (y, breite, hoehe, cx, cz)."""
        R = [d.superellipse(y, w, h, cz, 2.4, n, cx) for y, w, h, cx, cz in secs]
        vs = [V(p) for r in R for p in r]; fs = []
        for i, v in enumerate(vs):   # Dellen
            vs[i] = v + V((0, 0, 1)) * .06 * fbm(v, 1.1) + V((.05 * fbm(v + V((7, 0, 0)), 1.6), 0, 0))
        for i, v in enumerate(vs):   # unruhig verzogene Haut, damit Risskanten zackig werden
            vs[i] = v + V((noise.noise(v * 4.1), noise.noise(v * 4.1 + V((5, 0, 0))), noise.noise(v * 4.1 + V((0, 5, 0))))) * .045
        burnt = []; axis = lambda c: V((secs[len(secs) // 2][3], c.y, secs[len(secs) // 2][4]))
        for k in range(len(R) - 1):
            for i in range(n):
                q = (k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
                for f in (((q[0], q[1], q[2]), (q[0], q[2], q[3])) if (i + k) % 2 else ((q[0], q[1], q[3]), (q[1], q[2], q[3]))):
                    c = sum((vs[j] for j in f), V()) / 3; h = hole(c.x, c.y, c.z)
                    if not keep(c) or h > tear: continue
                    if (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]).dot(c - axis(c)) < 0: f = f[::-1]
                    (burnt if h > tear - .09 else fs).append(f)
        for suffix, faces, mm in (('', fs, m), ('_russ', burnt, 'gunmetal')):   # Brandraender dunkel
            used = sorted({j for f in faces for j in f}); idx = {v: a for a, v in enumerate(used)}
            if faces: mesh(name + suffix, [vs[j] for j in used], [tuple(idx[j] for j in f) for f in faces], mm, parent)
        return R
    def ribs(secs, ys, r=.035, sh=.95):
        for y in (ys[2::3] if FAR else ys):
            for k in range(len(secs) - 1):
                a, b = secs[k], secs[k + 1]
                if min(a[0], b[0]) <= y <= max(a[0], b[0]):
                    t = (y - a[0]) / (b[0] - a[0]); w, h, cx, cz = (a[i] + (b[i] - a[i]) * t for i in (1, 2, 3, 4))
                    ring = d.superellipse(y, w * sh, h * sh, cz, 2.4, n_(20, 8), cx); pipe(ring + ring[:1], r, 'gunmetal', 4, cap=False)
    def fine(secs, step=None):
        step = step or n_(.22, .8); out = []
        for a, b in zip(secs, secs[1:]):
            k = max(1, int(abs(b[0] - a[0]) / step))
            out += [tuple(a[i] + (b[i] - a[i]) * j / k for i in range(5)) for j in range(k)]
        return out + [secs[-1]]
    # Bug und vorderer Rumpf (+Y vorne), Nase taucht in den Sand
    front = [(6.2, .04, .04, 0, .28), (5.6, .42, .4, 0, .38), (4.8, .78, .74, 0, .55), (3.8, 1.08, 1.08, 0, .72), (2.6, 1.3, 1.34, 0, .82), (1.2, 1.55, 1.42, 0, .8), (.1, 1.62, 1.4, 0, .74)]
    shell(fine(front), n_(30, 12), 'paint_dark', 'bug', tear=.3, keep=lambda c: not (2.0 < c.y < 3.7 and c.z > 1.12))
    ribs(front, (4.4, 3.7, 2.0, 1.4, .8, .35))
    # Cockpit: Wanne, Sitz, Rahmen
    d.box((.85, 1.6, .08), (0, 2.85, .62), 'interior'); d.box((.5, .12, .85), (0, 2.45, 1.05), 'gunmetal', rot=(-15, 0, 0)); d.box((.5, .5, .12), (0, 2.7, .72), 'leather')
    d.box((.8, .25, .35), (0, 3.55, 1.0), 'paint_dark', rot=(25, 0, 0))
    for y, h in ((3.7, 1.55), (2.95, 1.92)): pipe([(-.52, y, 1.18), (-.33, y - .05, h - .1), (0, y - .08, h), (.33, y - .05, h - .1), (.52, y, 1.18)], .035, 'gunmetal', 5)
    pipe([(0, 3.62, 1.55), (0, 2.87, 1.92), (0, 2.3, 1.72)], .028, 'gunmetal', 5)
    # Lufteinlaesse
    for s in (-1, 1):
        sec = [(2.1, .42, .72, s * .9, .72), (1.0, .55, .85, s * .93, .7), (-.2, .45, .75, s * .84, .65)]
        shell(fine(sec), n_(18, 8), 'paint', 'einlauf', tear=.34)
        pipe(d.superellipse(2.1, .42, .72, .72, 2.4, n_(16, 8), s * .9) + [d.superellipse(2.1, .42, .72, .72, 2.4, n_(16, 8), s * .9)[0]], .04, 'metal', 5, cap=False)
    # Mittel- und Heckrumpf: abgebrochen, versetzt und verdreht
    rear = [(-.55, 1.6, 1.38, -.1, .68), (-1.8, 1.6, 1.3, -.22, .66), (-3.2, 1.5, 1.2, -.38, .68), (-4.4, 1.3, 1.08, -.55, .72), (-5.3, 1.12, .98, -.68, .74)]
    shell(fine(rear), n_(30, 12), 'paint', 'heck', tear=.2, keep=lambda c: not (c.y > -.9 and c.z > .8 and hole(c.x * 3, c.y * 3, c.z * 3) > -.1))
    ribs(rear, (-.6, -.95, -1.7, -2.6, -3.6, -4.6))
    for s in (-1, 1):
        rod((s * .4 - .1, -.45, .9), (s * .45 - .25, -2.4, .8), .05, 'gunmetal', 6)
        if not FAR: pipe([(s * .2, -.5, 1.05), (s * .35 + .1, .0, 1.3 + .2 * s), (s * .2 + .15, .45, .9), (s * .5, .6, .2)], .022, 'rubber', 5)
    pipe([(-.1, -.3, .5), (.25, .2, .35), (.1, .55, .1)], .06, 'metal', 8)
    # Triebwerksduese
    d.lathe([(.5, 0), (.52, .15), (.4, .75), (.33, .72), (.42, .15), (.4, .02)], (-.68, -5.25, .74), 'metal', axis='Y', n=24, name='duese', closed=True).rotation_euler = (math.radians(90), 0, 0)
    d.cyl(.34, .05, (-.68, -5.3, .74), 'paint_dark', axis='Y', n=16)
    for i in range(n_(12, 0)):
        a = 2 * PI * i / 12; rod((-.68, -5.4, .74), (-.68 + .3 * math.cos(a), -5.36, .74 + .3 * math.sin(a)), .025, 'gunmetal', 4)
    # Fluegel: links ganz und in den Sand gebohrt, rechts abgerissen
    def wing(outline, thick, z, tilt, m, name, loc=(0, 0, 0)):
        """outline: (x, y) Draufsicht; Profil duenn, mit Loechern; tilt = Neigung um Y in Grad."""
        o = d.prism(outline, thick, m=m, plane='XY', bevel=thick * .4, seg=1, name=name)
        o.location = (loc[0], loc[1], z); o.rotation_euler = (0, math.radians(tilt), 0); return o
    left = [(0, 1.0), (-1.4, .15), (-3.9, -1.55), (-4.1, -1.9), (-3.95, -2.45), (-2.2, -2.55), (0, -2.7)]
    w = wing(left, .14, .66, -9, 'paint', 'fluegelL', (-.75, 0))
    for c in [] if FAR else [d.cyl(.26, .6, (-2.4, -1.3, .45), 'gunmetal', n=9), d.cyl(.14, .6, (-3.0, -1.95, .35), 'gunmetal', n=7), d.cyl(.11, .7, (-1.75, -.55, .5), 'gunmetal', n=7)]:
        d.cut(w, c)
    torn = [(0, .9), (.9, .35), (1.25, -.05), (1.0, -.5), (1.55, -.85), (1.15, -1.3), (1.7, -1.75), (1.2, -2.2), (1.35, -2.6), (0, -2.65)]
    wing(torn, .14, .7, 4, 'paint', 'stumpf', (.75, 0))
    for y, l in ((.1, .5), (-1.0, .65), (-1.9, .45)): rod((1.9, y, .66), (1.9 + l, y - .12, .7 + rnd.uniform(-.2, .25)), .035, 'gunmetal', 5)
    tip = [(0, 0), (1.7, -.9), (2.0, -1.5), (.55, -1.65), (.2, -1.1), (.45, -.75), (-.1, -.4)]
    wing(tip, .1, .28, -16, 'paint', 'bruchstueck', (3.2, .9))
    # Leitwerk: ein Seitenleitwerk steht schraeg
    fin = d.prism([(-3.1, 0), (-4.6, 0), (-5.35, 2.15), (-4.85, 2.25), (-4.4, 1.75), (-4.25, 2.0), (-3.9, 1.3)], .11, (-.5, 0, 1.15), 'paint', 'YZ', bevel=.04, seg=1, rot=(0, -13, 0), name='leitwerk')
    if not FAR: d.cut(fin, d.cyl(.24, .6, (-.3, -4.35, 2.05), 'gunmetal', axis='X', n=8))
    d.prism([(-3.3, 0), (-4.5, 0), (-4.75, .55), (-4.35, .45), (-4.2, .8), (-3.85, .5)], .1, (.22, 0, 1.1), 'paint_dark', 'YZ', bevel=.035, seg=1, rot=(0, 24, 0), name='leitwerk2')
    wing([(0, -3.7), (-1.55, -4.75), (-1.55, -5.2), (0, -4.9)], .08, .72, -6, 'paint_dark', 'hoehe', (-1.1, 0))
    # Truemmer und Sandverwehungen
    for i in range(n_(26, 8)):
        x, y = rnd.uniform(-3.2, 4.3), rnd.uniform(-4.5, 5.0)
        if abs(x) < 1.0: x += 1.8 if x > 0 else -1.8
        sx, sy = rnd.uniform(.12, .55), rnd.uniform(.1, .4)
        d.prism([(-sx / 2, -sy / 2), (sx / 2, -sy / 3), (sx * .2, sy / 2), (-sx / 3, sy / 3)], .025, (x, y, .05), rnd.choice(['paint', 'paint_dark', 'gunmetal']), 'XY',
                rot=(rnd.uniform(-25, 25), rnd.uniform(-25, 25), rnd.uniform(0, 360)), bevel=0, name='schrott')
    d.lathe([(.3, 0), (.34, .1), (.34, .25), (.3, .34), (.16, .34), (.16, 0)], (2.3, -3.2, -.06), 'rubber', axis='Z', n=20, name='rad', closed=True).rotation_euler = (math.radians(14), math.radians(-9), 0)
    def drift(cx, cy, rx, ry, h, rot):
        R = Matrix.Rotation(rot, 3, 'Z')
        def fn(u, v):
            a = 2 * PI * u; q = V((math.cos(a), math.sin(a), 0))
            r = v * (1 + .32 * noise.noise(q * 2.3 + V((cx, cy, 0))) * v + .14 * noise.noise(q * 6 + V((cy, cx, 3))) * v)
            p = R @ V((rx * r * math.cos(a), ry * r * math.sin(a), 0))
            z = h * max(0, 1 - v ** 1.5) ** 2.2 * (1 + .35 * fbm((p.x + cx, p.y + cy, 0), 1.6)) + .018 * noise.noise(V((p.x * 5, p.y * 5 + cy, 0))) - .025 * v ** 3
            return (cx + p.x, cy + p.y, z)
        surf(fn, n_(40, 12), n_(9, 3), 'polymer_tan', name='sand')
    drift(0, 4.5, 1.25, 2.1, .52, 0); drift(-.2, .6, 1.9, 1.5, .34, .3); drift(-3.9, -1.6, 1.4, 1.1, .42, .5); drift(-.7, -3.4, 1.5, 2.3, .38, -.15); drift(3.6, .1, 1.2, .9, .22, .8)
    return dict(coll=[((0, 4.4, .55), (1.2, 2.6, 1.1)), ((0, 1.6, .75), (2.2, 2.9, 1.5)), ((-.3, -2.4, .7), (1.7, 3.8, 1.4)), ((-.65, -4.6, .75), (1.3, 1.5, 1.2)),
                      ((-2.9, -1.4, .35), (2.8, 2.2, .5)), ((1.75, -.9, .65), (1.7, 3.0, .3)), ((-.75, -4.4, 2.1), (.6, 1.6, 1.8))], edge=.6, ao=.8)

# ---------------------------------------------------------------- Rahmen
MODELS = {f.__name__: f for f in (palm_a, palm_b, tent, hesco, radar_dish, radome, pumpjack, tank_big, pipes, power_pole,
                                  sandbags, sandbags_corner, camo_net, windsock, jet_wreck, flagpole, well)}
# Fernstufen (im Spiel ab 45 m)
LODS = {'palm_a', 'palm_b', 'hesco', 'sandbags', 'sandbags_corner', 'tent', 'camo_net', 'pumpjack', 'tank_big', 'radome', 'jet_wreck', 'well'}

def b2t(c, s):
    r = lambda x: round(float(x), 3)
    return {'c': [r(c[0]), r(c[2]), r(-c[1])], 's': [r(s[0]), r(s[2]), r(s[1])]}

def soften():
    """Fernstufe ohne Fasen und Unterteilung: Kantenabrieb daempfen, AO nicht ganze Flaechen abdunkeln lassen."""
    for o in d._meshes():
        col = o.data.color_attributes['Col']
        for c in col.data: r, g, b, a = c.color; c.color = (.3 + .7 * r, g * .12, b, a)

def one(name, lod):
    d.reset(); far_mode(lod); meta = MODELS[name](lod)
    d.merge_by_parent()
    if meta.get('late'): meta['late']()   # Teile, die eigene Knoten bleiben (Tuchgitter)
    d.bake_masks(max_edge=100 if lod else meta.get('edge', .6), ao_dist=meta.get('ao', .6), samples=meta.get('samples', 16))
    if meta.get('post'): meta['post']()
    if lod and not name.startswith('palm'): soften()
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in d._meshes() for v in o.data.vertices]
    ext = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    fn = name + ('_lod1' if lod else '') + '.glb'; os.makedirs(OUT, exist_ok=True)
    d.export(os.path.join(OUT, fn))
    return fn, d.tris(), [round(ext[0], 3), round(ext[2], 3), round(ext[1], 3)], meta

def build(name):
    fn, t, size, meta = one(name, False)
    e = {'file': fn, 'tris': t, 'size': size, 'collider': [b2t(c, s) for c, s in meta['coll']], 'source': 'eigen:props_eigen.py'}
    if meta.get('nodes'): e['nodes'] = meta['nodes']
    if name in LODS:
        fl, tl, _, _ = one(name, True); e['lod1'] = fl; e['lod1_tris'] = tl
    index_update(name, e)

if __name__ == '__main__':
    for n in sys.argv[1:] or list(MODELS): build(n)
