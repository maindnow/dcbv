"""Bausteine fuer die Waffen-, Geraete- und Zubehoermodelle (nutzt dcbv_lib, aendert sie nicht).

Alles wird in Waffenkoordinaten gebaut (+Y vorne, +X rechts, +Z oben, Griffmitte = 0).
`group(name, pivot)` bestimmt, unter welchem Knoten die folgenden Teile landen.
"""
import os, math, bpy, bmesh
from mathutils import Vector, Matrix
import dcbv_lib as L

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'models'))
_groups, _cur, _pivots, _nodes = {}, ['body'], {}, {}


def reset():
    L.reset(); _groups.clear(); _pivots.clear(); _nodes.clear(); _cur[0] = 'body'


def group(name, pivot=(0, 0, 0)):
    _cur[0] = name; _pivots.setdefault(name, Vector(pivot))


def node(name, loc):
    _nodes[name] = Vector(loc)


def shift(name, dy):
    """Ganze Baugruppe samt Drehpunkt nach vorne schieben."""
    for o in _groups[name]: o.location.y += dy
    _pivots[name] = _pivots[name] + Vector((0, dy, 0))


def reg(o, add=True):
    if add:
        _pivots.setdefault(_cur[0], Vector((0, 0, 0))); _groups.setdefault(_cur[0], []).append(o)
    return o


# ---------------------------------------------------------------- Grundformen
def B(size, loc, m='gunmetal', rot=(0, 0, 0), b=.0012, seg=1, add=True):
    return reg(L.box(size, loc, m, rot=rot, bevel=b, seg=seg), add)


def C(r, h, loc, m='metal', axis='Y', n=20, b=.0007, r2=None, seg=1, rot=None, add=True):
    if r < .0046 or h < .0017: b = 0            # Kleinteile ohne Fase (Dreiecksbudget)
    return reg(L.cyl(r, h, loc, m, axis=axis, r2=r2, n=n, bevel=b, seg=seg, rot=rot), add)


def LT(profile, loc=(0, 0, 0), m='metal', axis='Y', n=24, closed=False, b=0, add=True):
    return reg(L.lathe(profile, loc, m, axis=axis, n=n, closed=closed, bevel=b), add)


def P(poly, width, m='gunmetal', x=0, b=.0012, seg=1, add=True):
    """Seitenansicht-Umriss [(y,z)...], mittig um width in X extrudiert."""
    return reg(L.prism(poly, width, (x, 0, 0), m, plane='YZ', bevel=min(b, width * .45), seg=seg), add)


def PX(poly, y0, y1, m='gunmetal', b=.0012, seg=1, add=True):
    """Querschnitt [(x,z)...] von y0 bis y1."""
    return reg(L.prism(poly, y1 - y0, (0, (y0 + y1) / 2, 0), m, plane='XZ', bevel=b, seg=seg), add)


def PT(poly, z0, z1, m='gunmetal', b=.001, add=True):
    """Draufsicht [(x,y)...] von z0 bis z1."""
    return reg(L.prism(poly, z1 - z0, (0, 0, (z0 + z1) / 2), m, plane='XY', bevel=b, seg=1), add)


def T(points, r, m='metal', n=8, smooth=2, closed=False, add=True):
    return reg(L.tube(points, r, m, n=n, smooth=smooth, closed=closed), add)


def sweep(points, r, m='leather', sides=4, closed=False, add=True):
    """Sparsames duennes Rohr (Naehte, Zierstreifen, Buegel)."""
    P_ = [Vector(p) for p in points]; n = len(P_); V, F = [], []
    ref = Vector((.31, .52, .79)).normalized()
    for i, p in enumerate(P_):
        a = P_[(i - 1) % n] if (closed or i > 0) else p; b = P_[(i + 1) % n] if (closed or i < n - 1) else p
        d = (b - a).normalized(); u = d.cross(ref)
        if u.length < .2: u = d.cross(Vector((1, 0, 0)))
        u.normalize(); w = d.cross(u)
        V += [p + (u * math.cos(2 * math.pi * k / sides) + w * math.sin(2 * math.pi * k / sides)) * r for k in range(sides)]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        F += [(i * sides + k, i * sides + (k + 1) % sides, j * sides + (k + 1) % sides, j * sides + k) for k in range(sides)]
    if not closed:
        F += [tuple(range(sides - 1, -1, -1)), tuple((n - 1) * sides + k for k in range(sides))]
    return mesh('sweep', V, F, m, add)


def S(r, loc, m='metal', scale=(1, 1, 1), n=16, add=True):
    return reg(L.sphere(r, loc, m, scale=scale, n=n), add)


def loft(rings, m='polymer', cap=True, subdiv=0, add=True):
    return reg(L.loft(rings, m, cap=cap, subdiv=subdiv), add)


def octa(w, h, cz, c, cx=0):
    """Achteck-Querschnitt (XZ) mit Fase c."""
    a, b = w / 2, h / 2
    return [(cx - a, cz - b + c), (cx - a + c, cz - b), (cx + a - c, cz - b), (cx + a, cz - b + c),
            (cx + a, cz + b - c), (cx + a - c, cz + b), (cx - a + c, cz + b), (cx - a, cz + b - c)]


def mesh(name, verts, faces, m, add=True, smooth=True):
    bm = bmesh.new(); V = [bm.verts.new(v) for v in verts]
    for f in faces: bm.faces.new([V[i] for i in f])
    return reg(L._finish(bm, name, m, (0, 0, 0), (0, 0, 0), None, 0, 1, smooth=smooth), add)


# ---------------------------------------------------------------- Bearbeiten
def bevel(o, w=.0007, angle=40):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if ed: bmesh.ops.bevel(bm, geom=ed, offset=w, segments=1, profile=.5, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth = True
    return o


def cut(o, *cutters, w=0):
    """Ausschneiden mit dem MANIFOLD-Loeser (der EXACT-Loeser lieferte bei Langloechern leere Netze)."""
    for c in cutters:
        md = o.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; md.solver = 'MANIFOLD'
        bpy.context.view_layer.update(); L.apply_mods(o); bpy.data.objects.remove(c)
        if not len(o.data.polygons): raise RuntimeError('Ausschnitt leer: ' + o.name)
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(35))
    if w: bevel(o, w)
    return o


def slot(cx, cy, cz, lx, ly, lz):
    """Langloch-Cutter (Enden rund) entlang Y; lx = Tiefe quer, lz = Hoehe."""
    assert ly >= lz, 'slot: Laenge ly muss >= Hoehe lz sein'
    r = lz / 2
    pts = []
    for i in range(6):
        a = -math.pi / 2 + math.pi * i / 5
        pts.append((cy + ly / 2 - r + math.cos(a) * r, cz + math.sin(a) * r))
    for i in range(6):
        a = math.pi / 2 + math.pi * i / 5
        pts.append((cy - ly / 2 + r + math.cos(a) * r, cz + math.sin(a) * r))
    return P(pts, lx, 'polymer', x=cx, b=0, add=False)


# ---------------------------------------------------------------- Details
def screw(pos, d='-X', r=.0034, m='metal'):
    """Schraubenkopf mit Innensechskant, sitzt auf der Flaeche bei pos, zeigt nach d."""
    ax = d[1]; s = 1 if d[0] == '+' else -1
    v = Vector((s if ax == 'X' else 0, s if ax == 'Y' else 0, s if ax == 'Z' else 0)); p = Vector(pos)
    C(r, .0016, p + v * .0006, m, axis=ax, n=10, b=0)
    C(r * .52, .0006, p + v * .0015, 'polymer', axis=ax, n=6, b=0)


def pin(y, z, halfw, r=.003, m='metal'):
    for s in (-1, 1):
        C(r, .0016, (s * (halfw + .0004), y, z), m, axis='X', n=12, b=.0004)
        C(r * .45, .0006, (s * (halfw + .0013), y, z), 'polymer', axis='X', n=8, b=0)


def star(r_out, r_in, teeth, y0, y1, center=(0, 0), m='metal', duty=.5, b=.0005, add=True):
    """Geriffelte/kannelierte Welle entlang Y."""
    pts = []
    for i in range(teeth):
        a = 2 * math.pi * i / teeth; st = 2 * math.pi / teeth
        for k, r in ((0, r_out), (duty, r_out), (duty + .12, r_in), (.88, r_in)):
            pts.append((center[0] + math.cos(a + st * k) * r, center[1] + math.sin(a + st * k) * r))
    return PX(pts, y0, y1, m, b=b, add=add)


def knob(pos, axis, r, h, m='gunmetal', teeth=16):
    """Geriffelter Drehknopf."""
    n = teeth
    poly = []
    for i in range(n * 2):
        a = math.pi * i / n; rr = r if i % 2 == 0 else r * .9
        poly.append((math.cos(a) * rr, math.sin(a) * rr))
    plane = {'X': 'YZ', 'Y': 'XZ', 'Z': 'XY'}[axis]
    o = reg(L.prism(poly, h, pos, m, plane=plane, bevel=.0004, seg=1))
    ax = 'XYZ'.index(axis); v = Vector((0, 0, 0)); v[ax] = 1
    for s in (-1, 1): C(r * .66, .0012, Vector(pos) + v * s * (h / 2 + .0004), m, axis=axis, n=n, b=.0004)
    return o


def rail(y0, y1, at=(0, 0), side='top', m='gunmetal'):
    """Montageschiene mit Quernuten. at=(x,z) der Deckflaeche; side: top|bottom|left|right."""
    pitch, gap, gd, H = .0102, .0046, .0028, .0085
    pts = [(y0, -.0052), (y1, -.0052)]
    n = max(1, int((y1 - y0 - gap) / pitch))
    pad = (y1 - y0 - (n * pitch - gap)) / 2
    top = []
    y = y0 + pad
    top.append((y0, 0))
    for i in range(n):
        if i: top += [(y - gap, -gd), (y, 0)]
        y += pitch - gap; top.append((y, 0)); y += gap
    top[-1] = (y1, 0)
    pts += list(reversed(top))
    a = P(pts, .021, m, b=.0007)
    b_ = P([(y0, -H), (y1, -H), (y1, -.0048), (y0, -.0048)], .0152, m, b=.0005)
    ang = {'top': 0, 'bottom': 180, 'left': -90, 'right': 90}[side]
    R = Matrix.Rotation(math.radians(ang), 4, 'Y'); Tm = Matrix.Translation((at[0], 0, at[1]))
    for o in (a, b_):
        o.data.transform(Tm @ R @ Matrix.Translation(o.location)); o.location = (0, 0, 0)


def stipple(origin, u, v, normal, nu, nv, s=.0017, h=.0007, m='rubber', inside=None):
    """Griffstruktur: Feld kleiner Pyramiden."""
    o = Vector(origin); u = Vector(u); v = Vector(v); n = Vector(normal).normalized()
    eu = u.normalized() * s / 2; ev = v.normalized() * s / 2
    V, F = [], []
    for i in range(nu):
        for j in range(nv):
            c = o + u * ((i + (j % 2) * .5) / max(1, nu - 1)) + v * (j / max(1, nv - 1))
            if inside and not inside(c): continue
            k = len(V)
            V += [c - eu - ev * .2, c - ev, c + eu - ev * .2, c + ev, c + n * h]
            V[-5:] = [c - eu, c - ev, c + eu, c + ev, c + n * h]
            F += [(k, k + 1, k + 4), (k + 1, k + 2, k + 4), (k + 2, k + 3, k + 4), (k + 3, k, k + 4), (k + 3, k + 2, k + 1, k)]
    if V: mesh('stip', V, F, m)


def ribs(y0, n, pitch, size, x, z, m='rubber', rot=(0, 0, 0), b=.0008):
    for i in range(n): B(size, (x, y0 + i * pitch, z), m, rot=rot, b=b)


def ring(y, r_in, r_out, length, cz, cx=0, m='gunmetal', n=20, ch=.0007):
    """Hohlring/Rohrstueck entlang Y (durchsehbar)."""
    h = length / 2
    LT([(r_in, -h + ch), (r_in + ch, -h), (r_out - ch, -h), (r_out, -h + ch), (r_out, h - ch), (r_out - ch, h), (r_in + ch, h), (r_in, h - ch)],
       (cx, y, cz), m, n=n, closed=True)


def cartridge(y, z, r, length, x=0, tip=True, n=10):
    """Liegende Patrone entlang Y (Requisit)."""
    a = length * (.68 if tip else 1)
    LT([(r * .9, 0), (r, .0015), (r * .8, .003), (r, .0045), (r, a)] + ([(r * .72, a + .004), (r * .66, a + .005)] if tip else []), (x, y, z), 'brass', n=n)
    if tip:
        LT([(r * .66, a + .004), (r * .6, a + (length - a) * .55), (r * .12, length)], (x, y, z), 'metal', n=n)


# ---------------------------------------------------------------- Abschluss
def assemble():
    for objs in _groups.values():   # N-Ecke vorab zerlegen: das Unterteilen beim Backen wuerde Ausschnitte sonst zudecken
        for o in objs:
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free()
    nodes = {}
    for g, objs in _groups.items():
        e = L.empty(g, _pivots[g]); nodes[g] = e
        for o in objs:
            o.parent = e; o.location = Vector(o.location) - _pivots[g]
    for n, p in _nodes.items():
        if n not in nodes: L.empty(n, p)
    bpy.context.view_layer.update()


def finalize(name, max_edge=.075, ao_dist=.06, samples=20):
    """Zusammenbauen, Masken backen, Normalen gewichten, exportieren."""
    assemble()
    L.merge_by_parent()
    for o in L._meshes(): o.data.validate()
    apart = bpy.data.objects.get('arm_L') if name == 'fp_arms' else None   # Arme sollen sich nicht gegenseitig abschatten
    if apart: apart.location.x += 3
    L.bake_masks(max_edge=max_edge, ao_dist=ao_dist, samples=samples)
    if apart: apart.location.x -= 3; bpy.context.view_layer.update()
    for o in L._meshes():
        me = o.data
        import numpy as np
        col = me.color_attributes['Col']; n = len(me.loops)
        c = np.empty(n * 4, np.float32); col.data.foreach_get('color', c); c = c.reshape(n, 4)
        soft = {i for i, m in enumerate(me.materials) if m.name in ('rubber', 'fabric', 'fabric_dark', 'leather', 'camo', 'skin', 'glass', 'lens')}
        flat = np.zeros(n, bool)
        for p in me.polygons:
            if p.material_index in soft: flat[list(p.loop_indices)] = True
        c[(c[:, 1] < .45) | flat, 1] = 0          # Abrieb nur an echten harten Kanten
        col.data.foreach_set('color', c.ravel())
        a = me.attributes.get('sharp_edge')
        if a: me.attributes.remove(a)
        me.set_sharp_from_angle(angle=math.radians(50))
        md = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.mode = 'FACE_AREA'
        L.apply_mods(o)
    path = os.path.join(OUT, name + '.glb')
    os.makedirs(OUT, exist_ok=True)
    L.export(path)
    bpy.context.view_layer.update()
    lo = [1e9] * 3; hi = [-1e9] * 3
    for o in L._meshes():
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            for i in range(3): lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
    print('MASS %s x %.3f..%.3f y %.3f..%.3f z %.3f..%.3f' % (name, lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]))
    return lo, hi


def sight_check(name, front_y):
    """Strahlen vom aim-Knoten: knapp ueber der Visierlinie frei bis hinter das Korn,
    knapp darunter trifft das Korn bei front_y."""
    from mathutils.bvhtree import BVHTree
    V, F = [], []
    for o in L._meshes():
        k = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]; F += [[k + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(V, F); a = _nodes['aim']
    out = []
    for dz in (.0006, -.0006):
        h = tree.ray_cast(a + Vector((0, 0, dz)), Vector((0, 1, 0)), 3)
        out.append(None if h[0] is None else round(h[0].y, 4))
    ok = out[1] is not None and abs(out[1] - front_y) < .012 and (out[0] is None or out[0] > front_y + .01)
    print('VISIER %s: oben=%s unten=%s soll Korn y=%.3f -> %s' % (name, out[0], out[1], front_y, 'OK' if ok else 'FEHLER'))
    return ok


# ---------------------------------------------------------------- Vorschau
PDIR = os.environ.get('DCBV_PREVIEW')


def views(name, lo, hi, which, lens=70, res=(1300, 700), samples=12):
    if not PDIR: return
    os.makedirs(PDIR, exist_ok=True)
    c = [(lo[i] + hi[i]) / 2 for i in range(3)]
    size = max(hi[1] - lo[1], (hi[2] - lo[2]) * 1.8, (hi[0] - lo[0]))
    d = size * 1.12 / (36 / lens)
    for v in which:
        p = os.path.join(PDIR, '%s_%s.png' % (name, v))
        if v == 'r': L.preview(p, c, d, 90, 6, res, samples, lens)
        elif v == 'l': L.preview(p, c, d, -90, 8, res, samples, lens)
        elif v == 'q': L.preview(p, c, d * .93, 48, 22, res, samples, lens)
        elif v == 'h': L.preview(p, c, d * .93, -140, 24, res, samples, lens)
        elif v == 'v': L.preview(p, c, d * .9, 18, 14, res, samples, lens)
        elif v == 'e':   # Ego-Sicht Huefte
            t = (lo[0] - .02, hi[1] - .1, hi[2] - .02)
            L.preview(p, (-.02, .2, .06), .72, 193, 17, res, samples, 32)
        elif v == 'aim':
            a = _nodes['aim']
            L.preview(p, (a.x, a.y + .5, a.z), .5, 180, 0, (1000, 640), samples, 34)
        elif v.startswith('z:'):   # Nahaufnahme z:x/y/z/abstand/yaw/pitch
            x, y, z, dd, yw, pt = [float(t) for t in v[2:].split('/')]
            p = os.path.join(PDIR, '%s_z.png' % name)
            L.preview(p, (x, y, z), dd, yw, pt, (1000, 640), samples, 70)
        elif v == 'ao':
            _ao_debug(p, c, d, res, lens)
        print('PREVIEW', p)


def _ao_debug(path, c, d, res, lens):
    saved = [(o, list(o.data.materials)) for o in L._meshes()]
    m = bpy.data.materials.new('ao'); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Col'
    sep = nt.nodes.new('ShaderNodeSeparateColor'); em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(at.outputs['Color'], sep.inputs[0]); nt.links.new(sep.outputs[0], em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs[0])
    for o, ms in saved:
        for i in range(len(ms)): o.data.materials[i] = m
    L.preview(path, c, d, -90, 8, res, 8, lens)
    for o, ms in saved:
        for i, mm in enumerate(ms): o.data.materials[i] = mm
