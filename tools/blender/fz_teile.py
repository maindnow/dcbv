"""Gemeinsame Bauteile der Bodenfahrzeuge (skarab.py, dogge.py), aufbauend auf dcbv_lib.

Alles wird in Weltkoordinaten gebaut; `with grp(knoten):` haengt die neuen Teile an den Knoten.
"""
import sys, os, math, random, contextlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dcbv_lib as L
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

V = Vector
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PREVDIR = '/tmp/claude-0/s/306127873060/scratchpad/fahrzeuge'
_world = {}

def node(name, pos=(0, 0, 0), parent=None, rot=(0, 0, 0)):
    """Knoten an Weltposition pos (Eltern ohne oder mit Drehung moeglich)."""
    R = Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    W = Matrix.Translation(pos) @ R
    local = _world[parent.name].inverted() @ W if parent else W
    e = L.empty(name, local.to_translation(), parent)
    e.rotation_euler = local.to_euler()
    _world[e.name] = W
    return e

def _soft_layer(me, val):
    a = me.attributes.get('soft') or me.attributes.new('soft', 'INT', 'FACE')
    for d in a.data: d.value = val

@contextlib.contextmanager
def grp(n, local=False):
    """local=True: Teile sind bereits in Knotenkoordinaten gebaut."""
    before = set(bpy.context.scene.collection.objects)
    yield
    for o in [o for o in bpy.context.scene.collection.objects if o not in before and o.type == 'MESH' and not o.parent]:
        if 'soft' not in o.data.attributes: _soft_layer(o.data, 0)
        if not local: o.matrix_basis = _world[n.name].inverted() @ o.matrix_basis
        o.parent = n

def finish(bm, name, m, bevel=0, seg=1, angle=35, sharp=38, soft=0):
    bm.normal_update()   # sonst kippt recalc_face_normals Teile abseits des Ursprungs nach innen
    o = L._finish(bm, name, m, (0, 0, 0), (0, 0, 0), None, bevel, seg, angle=angle)
    if sharp != 38: o.data.set_sharp_from_angle(angle=math.radians(sharp))
    _soft_layer(o.data, soft)
    return o

def orient(o, out):
    """Offene Schalen: recalc raet die Richtung; hier jede Flaeche nach out(mitte, normale) ausrichten."""
    me = o.data
    for p in me.polygons:
        if p.normal.dot(out(V(p.center), V(p.normal))) < 0: p.flip()
    me.update(); return o

def away_from_ring(c, R, x):
    """Richtung weg vom Kreis (Radius R, Versatz x) um die X-Achse durch c."""
    def f(p, n):
        d = p - V(c); r = V((0, d.y, d.z)).normalized()
        return d - (r * R + V((x, 0, 0)))
    return f

def disc_or_cyl(c, s, radial):
    """Scheibenflaechen nach aussen (s*X), Mantelflaechen radial mit Vorzeichen radial(r)."""
    def f(p, n):
        d = p - V(c); r = V((0, d.y, d.z))
        if abs(n.x) > .6: return V((s, 0, 0))
        return r.normalized() * radial(r.length)
    return f

# ---------- Grundkoerper ----------
def box(size, loc, m='paint', rot=(0, 0, 0), bevel=.01, seg=1, taper=None):
    return L.box(size, loc, m, rot=rot, bevel=bevel if min(size) >= .033 else 0, seg=seg, taper=taper)

def cyl(r, h, loc, m='metal', axis='Z', r2=None, n=16, bevel=.004, seg=1, rot=None):
    n = min(n, 7 + int(r * 60)); bevel = bevel if r >= .07 else 0
    o = L.cyl(r, h, loc, m, axis=axis, r2=r2, n=n, bevel=bevel, seg=seg, rot=rot)
    _soft_layer(o.data, 1); return o

def poly_solid(a, b, m='paint', bevel=.012, seg=1):
    """Koerper zwischen zwei gleich langen Punktringen."""
    bm = bmesh.new(); A = [bm.verts.new(p) for p in a]; B = [bm.verts.new(p) for p in b]; n = len(A)
    bm.faces.new(A); bm.faces.new(list(reversed(B)))
    for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    return finish(bm, 'solid', m, bevel, seg)

def plate(pts, th, m='paint', bevel=.008, seg=1):
    """Ebene Platte aus Umrisspunkten, th entlang der Normalen (mittig)."""
    p = [V(x) for x in pts]; nr = V((0, 0, 0))
    for i in range(len(p)): nr += p[i].cross(p[(i + 1) % len(p)])
    nr.normalize(); d = nr * th / 2
    return poly_solid([x - d for x in p], [x + d for x in p], m, bevel if th > .012 else 0, seg)

def sections(rings, m='paint', bevel=.012, seg=1, sharp=38):
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in s] for s in rings]; k = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(k): bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    bm.faces.new(list(reversed(R[0]))); bm.faces.new(R[-1])
    return finish(bm, 'sections', m, bevel, seg, angle=8, sharp=sharp)

def fillet_path(pts, rad, steps=4, closed=False):
    p = [V(x) for x in pts]; n = len(p); out = []
    for i in range(n):
        if not closed and i in (0, n - 1): out.append(p[i]); continue
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]
        u, w = (a - b), (c - b); lu, lw = u.length, w.length; u.normalize(); w.normalize()
        if rad <= 0 or u.angle(w) > math.radians(172): out.append(b); continue
        t = min(rad, lu * .48, lw * .48); s, e = b + u * t, b + w * t
        for j in range(steps + 1):
            k = j / steps; out.append(s.lerp(b, k).lerp(b.lerp(e, k), k))
    q = [out[0]]
    for x in out[1:]:
        if (x - q[-1]).length > 1e-4: q.append(x)
    return q

def pipe(points, r, m='paint', sides=8, fillet=.1, steps=2, closed=False, cap=True):
    """Gebogenes Rohr mit verrundeten Ecken. r: Zahl oder Funktion(Index)."""
    if not callable(r): sides = min(sides, 3 if r < .008 else 4 if r < .013 else 5 if r < .022 else 7 if r < .04 else 10)
    p = fillet_path(points, fillet, steps, closed); n = len(p); bm = bmesh.new(); rings = []; nrm = None
    for i in range(n):
        if closed: t = (p[(i + 1) % n] - p[i - 1])
        else: t = p[min(i + 1, n - 1)] - p[max(i - 1, 0)]
        t.normalize()
        if nrm is None:
            nrm = t.orthogonal().normalized()
        else:
            nrm = (nrm - t * nrm.dot(t)).normalized()
        bi = t.cross(nrm); rr = r(i) if callable(r) else r
        rings.append([bm.verts.new(p[i] + (nrm * math.cos(a) + bi * math.sin(a)) * rr) for a in [2 * math.pi * k / sides for k in range(sides)]])
    pr = list(zip(rings, rings[1:]))
    if closed:
        # Verdrehung am Schluss ausgleichen
        off = min(range(sides), key=lambda o: (rings[-1][0].co - rings[0][o].co).length)
        pr.append((rings[-1], rings[0][off:] + rings[0][:off]))
    for a, b in pr:
        for i in range(sides): bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    if cap and not closed: bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    return finish(bm, 'pipe', m, sharp=65, soft=1)

def rod(a, b, r, m='metal', sides=8, r2=None):
    a, b = V(a), V(b); d = b - a
    if r < .013: sides = min(sides, 4)
    elif r < .025: sides = min(sides, 5)
    elif r < .04: sides = min(sides, 7)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bm.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    return finish(bm, 'rod', m, sharp=50, soft=1)

def torus(c, R, r, axis='Z', m='metal', seg=32, sides=6):
    c = V(c); u, w = {'Z': (V((1, 0, 0)), V((0, 1, 0))), 'Y': (V((1, 0, 0)), V((0, 0, 1))), 'X': (V((0, 1, 0)), V((0, 0, 1)))}[axis]
    return pipe([c + u * math.cos(a) * R + w * math.sin(a) * R for a in [2 * math.pi * i / seg for i in range(seg)]], r, m, sides, 0, closed=True)

def spring(a, b, R, r, turns, m='metal', sides=5, per=9):
    a, b = V(a), V(b); d = b - a; q = d.to_track_quat('Z', 'Y'); n = int(turns * per)
    pts = [a + d * (i / n) + q @ V((math.cos(2 * math.pi * turns * i / n) * R, math.sin(2 * math.pi * turns * i / n) * R, 0)) for i in range(n + 1)]
    return pipe(pts, r, m, sides, 0)

def bolt(p, nrm=(0, 0, 1), r=.012, h=.008, m='metal', washer=False):
    nrm = V(nrm).normalized(); q = nrm.to_track_quat('Z', 'Y'); p = V(p); bm = bmesh.new()
    A = [bm.verts.new(p + q @ V((math.cos(a) * r, math.sin(a) * r, -.002))) for a in [math.pi / 3 * i for i in range(6)]]
    B = [bm.verts.new(p + q @ V((math.cos(a) * r * .8, math.sin(a) * r * .8, h))) for a in [math.pi / 3 * i for i in range(6)]]
    for i in range(6): bm.faces.new((A[i], A[(i + 1) % 6], B[(i + 1) % 6], B[i]))
    bm.faces.new(B)
    o = finish(bm, 'bolt', m)
    for f in o.data.polygons: f.use_smooth = False
    return o

def bolt_row(a, b, n, nrm=(0, 0, 1), r=.012, m='metal'):
    a, b = V(a), V(b)
    for i in range(n): bolt(a.lerp(b, i / max(1, n - 1)), nrm, r, r * .7, m)

def weld(pts, r=.009, m='paint', step=.09, seed=0):
    """Schweissraupe: unregelmaessig dickes Rohr entlang einer Kante."""
    rnd = random.Random(seed); out = [V(pts[0])]
    for a, b in zip(pts, pts[1:]):
        a, b = V(a), V(b); k = max(1, int((b - a).length / step))
        out += [a.lerp(b, i / k) for i in range(1, k + 1)]
    rr = [r * rnd.uniform(.75, 1.2) for _ in out]
    return pipe(out, lambda i: rr[i % len(rr)], m, 3, 0)

def hinge(a, b, r=.014, m='metal'):
    a, b = V(a), V(b)
    for u, w, k in ((0, .3, 1), (.35, .65, 1.15), (.7, 1, 1)): rod(a.lerp(b, u), a.lerp(b, w), r * k, m, 5)

def jerrycan(c, m='paint_dark', rot=0):
    """Kanister 0.16 x 0.34 x 0.44 (breit x tief x hoch), rot um Z in Grad."""
    c = V(c); R = Matrix.Rotation(math.radians(rot), 4, 'Z')
    def P(x, y, z): return c + R @ V((x, y, z))
    poly_solid([P(-.08, y, z) for y, z in ((-.17, -.21), (.17, -.21), (.17, .12), (.09, .2), (-.17, .2))],
               [P(.08, y, z) for y, z in ((-.17, -.21), (.17, -.21), (.17, .12), (.09, .2), (-.17, .2))], m, .022, 1)
    for sx in (-1, 1):
        for dz in (-1, 1): rod(P(sx * .083, -.12, -.14 * dz - .02), P(sx * .083, .12, .14 * dz - .02), .009, m, 5)
    for x in (-.035, 0, .035): pipe([P(x, -.13, .19), P(x, -.12, .245), P(x, .03, .245), P(x, .04, .19)], .011, m, 6, .03, 2)
    rod(P(0, .11, .17), P(0, .16, .24), .032, 'metal', 8)

# ---------- Ablauf ----------
def bake(max_edge=.8, ao_dist=.5, samples=18, seed=1, height=(0, 2)):
    """Wie dcbv_lib.bake_masks, aber Normalen/Farben gesammelt gelesen und geschrieben (dort quadratisch langsam).
    Zusaetzlich: G-Maske an Rundkoerpern (soft) daempfen."""
    bpy.context.view_layer.update(); rnd = random.Random(seed); P = []; F = []
    os_ = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in os_:
        bm = bmesh.new(); bm.from_mesh(o.data)
        for _ in range(4):
            e = [x for x in bm.edges if x.calc_length() > max_edge]
            if not e: break
            bmesh.ops.subdivide_edges(bm, edges=e, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free()
        k = len(P); P += [o.matrix_world @ v.co for v in o.data.vertices]; F += [[k + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(P, F); lo, hi = height; dirs = []
    while len(dirs) < samples:
        d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0, 1)))
        if .05 < d.length < 1: dirs.append(d.normalized())
    for o in os_:
        me = o.data; mw = o.matrix_world; N = mw.to_3x3()
        bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); bm.verts.ensure_lookup_table(); edge = [0.] * len(bm.verts)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.is_convex:
                g = min(1, e.calc_face_angle(0) / math.radians(40))
                for v in e.verts: edge[v.index] = max(edge[v.index], g)
        bm.free()
        nrm = [c.vector.copy() for c in me.corner_normals]; vi = [0] * len(me.loops); me.loops.foreach_get('vertex_index', vi)
        co = [v.co.copy() for v in me.vertices]; a = me.attributes.get('soft'); soft = [0] * len(me.polygons)
        if a: a.data.foreach_get('value', soft)
        # Abrieb nur auf schmalen Fasenstreifen, sonst wuerde er ueber ganze Platten verschmiert
        damp = [1.] * len(me.loops); inset = [None] * len(me.loops)
        for p in me.polygons:
            ids = list(p.vertices); longest = max((co[a_] - co[b_]).length for a_, b_ in zip(ids, ids[1:] + ids[:1]))
            narrow = p.area / max(longest, 1e-6) * (2 if len(ids) == 3 else 1) < .034
            g = .22 if soft[p.index] else 1.
            if not narrow: g = 0.
            c_ = V(p.center)
            for li in p.loop_indices:
                damp[li] = g; d_ = c_ - co[vi[li]]; inset[li] = d_.normalized() * min(.07 if soft[p.index] else .026, d_.length * .5) if d_.length > 1e-5 else d_
        out = [0.] * (4 * len(me.loops)); cache = {}
        for li in range(len(vi)):
            nr = nrm[li]; key = (vi[li], round(nr.x, 1), round(nr.y, 1), round(nr.z, 1))
            c = cache.get(key)
            if c is None:
                n = (N @ nr).normalized(); p = mw @ co[vi[li]]; q = n.to_track_quat('Z', 'Y'); occ = 0
                start = p + n * .006 + N @ inset[li]   # etwas in die Flaeche ruecken, sonst faerben verdeckte Ecken ganze Platten
                for d in dirs:
                    h = tree.ray_cast(start, q @ d, ao_dist)
                    if h[0] is not None: occ += 1 - .7 * h[3] / ao_dist
                c = cache[key] = (max(.05, 1 - occ / samples), edge[vi[li]], 1 - min(1, max(0, (p.z - lo) / (hi - lo + 1e-6))))
            out[4 * li:4 * li + 4] = (c[0], c[1] * damp[li], c[2], 1)
        col = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        col.data.foreach_set('color', out); me.color_attributes.active_color = col

def drop_soft():
    for me in bpy.data.meshes:
        a = me.attributes.get('soft')
        if a: me.attributes.remove(a)

def check_mesh():
    n = {}
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        n[o.parent.name] = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('DREIECKE', L.tris(), n)
    zs = [(o.matrix_world @ v.co) for o in bpy.context.scene.objects if o.type == 'MESH' for v in o.data.vertices]
    print('BOX', [round(min(v[i] for v in zs), 3) for i in range(3)], [round(max(v[i] for v in zs), 3) for i in range(3)])

def print_nodes():
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o.type == 'EMPTY':
            w = o.matrix_world.translation
            print('KNOTEN %-12s parent=%-12s welt=(%.3f, %.3f, %.3f)' % (o.name, o.parent.name if o.parent else '-', w.x, w.y, w.z))

def run(name, build, views, share, height):
    """argv: Ansichtsnamen zum Rendern, oder 'export'."""
    import time; t = time.time(); args = sys.argv[1:]
    L.reset(); _world.clear(); build(); L.merge_by_parent(); bpy.context.view_layer.update()
    print('BAU %.1fs' % (time.time() - t)); check_mesh()
    if 'export' in args:
        bake(height=height); drop_soft()
        for src, dsts in share:
            s = bpy.data.objects[src + '_mesh']
            for d in dsts:
                o = bpy.data.objects[d + '_mesh']; old = o.data; o.data = s.data; bpy.data.meshes.remove(old)
        check_mesh(); print_nodes()
        L.export(os.path.join(ROOT, 'public/assets/models', name + '.glb'))
        print('ZEIT %.1fs' % (time.time() - t))
    for a in args:
        if a in views:
            kw = dict(views[a]); kw.setdefault('samples', 16); kw.setdefault('res', (1000, 640))
            os.makedirs(PREVDIR, exist_ok=True); p = f'{PREVDIR}/{name}_{a}.png'
            L.preview(p, **kw); print('BILD', p, '%.1fs' % (time.time() - t))
