"""Gemeinsame Modellier-Bibliothek fuer alle DCBV-Modelle (Blender als Python-Modul).

Koordinaten in Blender: +Y = vorne, +X = rechts, +Z = oben, Einheit Meter.
Der glTF-Export macht daraus three.js: -Z = vorne, +X = rechts, +Y = oben.

Jeder Vertex bekommt COLOR_0 als Maske: R = Ambient Occlusion (1 = frei),
G = Kantenabnutzung (1 = blankes Metall), B = Staub-Hoehenverlauf (1 = unten).
Das Spiel baut daraus Lack, Abrieb und Staub im Shader. UVs sind unnoetig.
"""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

PREVIEW = {  # nur fuer Vorschau-Render: (Farbe, Metall, Rauheit)
    'paint': ((.36, .29, .19), 0, .55), 'paint_dark': ((.09, .09, .08), .1, .5), 'metal': ((.30, .29, .28), 1, .38),
    'gunmetal': ((.055, .057, .062), .85, .36), 'polymer': ((.035, .036, .036), 0, .55), 'polymer_tan': ((.33, .25, .16), 0, .6),
    'wood': ((.20, .09, .04), 0, .45), 'rubber': ((.022, .021, .02), 0, .85), 'glass': ((.03, .05, .05), 0, .05),
    'lens': ((.10, .02, .12), .4, .04), 'fabric': ((.29, .24, .16), 0, .95), 'fabric_dark': ((.10, .10, .08), 0, .95),
    'brass': ((.70, .46, .16), 1, .3), 'light': ((.9, .85, .7), 0, .2), 'light_red': ((.7, .03, .02), 0, .2),
    'skin': ((.46, .27, .19), 0, .5), 'camo': ((.38, .31, .21), 0, .9), 'track': ((.09, .08, .075), .7, .6),
    'interior': ((.12, .12, .11), 0, .7), 'warn': ((.75, .45, .03), 0, .5), 'leather': ((.13, .07, .04), 0, .6),
}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name):
    m = bpy.data.materials.get(name)
    if not m:
        c, me, ro = PREVIEW[name]
        m = bpy.data.materials.new(name)
        try: m.use_nodes = True
        except Exception: pass
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = me; b.inputs['Roughness'].default_value = ro
        m.diffuse_color = (*c, 1)
    return m

def _finish(bm, name, material, loc, rot, parent, bevel, seg, smooth=True, angle=35):
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
        if ed: bmesh.ops.bevel(bm, geom=ed, offset=bevel, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(me); bm.free()
    if material: me.materials.append(mat(material))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = Euler([math.radians(a) for a in rot])
    if smooth:
        for p in me.polygons: p.use_smooth = True
        try: me.set_sharp_from_angle(angle=math.radians(38))
        except Exception: pass
    if parent: o.parent = parent
    return o

def empty(name, loc=(0, 0, 0), parent=None, rot=(0, 0, 0)):
    """Benannter Knoten: Drehpunkt, Sitz, Muendung ... loc relativ zum parent."""
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o)
    o.empty_display_size = .1; o.location = loc; o.rotation_euler = Euler([math.radians(a) for a in rot])
    if parent: o.parent = parent
    return o

def box(size, loc=(0, 0, 0), m='paint', rot=(0, 0, 0), bevel=.01, seg=2, parent=None, name='box', taper=None):
    """taper=(sx,sy): Oberseite skaliert (Trapez)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        t = taper if (taper and v.co.z > 0) else (1, 1)
        v.co = Vector((v.co.x * size[0] * t[0], v.co.y * size[1] * t[1], v.co.z * size[2]))
    return _finish(bm, name, m, loc, rot, parent, min(bevel, min(size) * .45), seg)

def cyl(r, h, loc=(0, 0, 0), m='metal', axis='Z', r2=None, n=24, bevel=.004, seg=2, parent=None, name='cyl', rot=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    ro = rot or {'Z': (0, 0, 0), 'Y': (-90, 0, 0), 'X': (0, 90, 0)}[axis]
    return _finish(bm, name, m, loc, ro, parent, min(bevel, r * .4, h * .4), seg)

def sphere(r, loc=(0, 0, 0), m='metal', scale=(1, 1, 1), n=24, parent=None, name='sph'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return _finish(bm, name, m, loc, (0, 0, 0), parent, 0, 1)

def lathe(profile, loc=(0, 0, 0), m='metal', axis='Y', n=32, parent=None, name='lathe', bevel=0, closed=False):
    """profile: Liste (radius, laenge). Rotationskoerper: Laeufe, Raeder, Scheinwerfer, Triebwerke."""
    bm = bmesh.new(); rings = []
    for r, h in profile:
        rings.append([bm.verts.new((math.cos(a) * max(r, 1e-5), math.sin(a) * max(r, 1e-5), h)) for a in [2 * math.pi * i / n for i in range(n)]])
    pr = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for a, b in pr:
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if not closed:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return _finish(bm, name, m, loc, {'Z': (0, 0, 0), 'Y': (-90, 0, 0), 'X': (0, 90, 0)}[axis], parent, bevel, 2)

def prism(poly, width, loc=(0, 0, 0), m='paint', plane='YZ', bevel=.01, seg=2, parent=None, name='prism', rot=(0, 0, 0)):
    """2D-Umriss (Liste 2D-Punkte) um width extrudiert, mittig. plane: YZ (Seitenansicht), XY (Draufsicht), XZ (Frontansicht)."""
    f = {'YZ': lambda a, b, w: (w, a, b), 'XY': lambda a, b, w: (a, b, w), 'XZ': lambda a, b, w: (a, w, b)}[plane]
    bm = bmesh.new(); A = [bm.verts.new(f(a, b, -width / 2)) for a, b in poly]; B = [bm.verts.new(f(a, b, width / 2)) for a, b in poly]
    n = len(poly); bm.faces.new(A); bm.faces.new(list(reversed(B)))
    for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    return _finish(bm, name, m, loc, rot, parent, bevel, seg)

def loft(sections, m='paint', loc=(0, 0, 0), parent=None, name='loft', cap=True, subdiv=0, n=None):
    """Haut ueber Querschnitte (Rumpf, Kotfluegel). sections: Liste von Ringen, je gleich viele 3D-Punkte."""
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in s] for s in sections]; k = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(k): bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    if cap: bm.faces.new(list(reversed(R[0]))); bm.faces.new(R[-1])
    o = _finish(bm, name, m, loc, (0, 0, 0), parent, 0, 1)
    if subdiv: modifier(o, 'SUBSURF', levels=subdiv, render_levels=subdiv)
    return o

def superellipse(y, w, h, cz=0, e=2.6, n=20, cx=0, flat=0.0):
    """Ring fuer loft in der XZ-Ebene bei y. e=2 Ellipse, 4+ kastig. flat: Boden abflachen 0..1."""
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a)
        x = math.copysign(abs(c) ** (2 / e), c) * w / 2; z = math.copysign(abs(s) ** (2 / e), s) * h / 2
        if flat and z < 0: z = max(z, -h / 2 * (1 - flat))
        out.append((cx + x, y, cz + z))
    return out

def tube(points, r, m='metal', n=10, parent=None, name='tube', smooth=3, closed=False):
    """Rohr entlang Punkten: Ueberrollbuegel, Leitungen, Kabel, Griffe."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 4); cu.use_fill_caps = True
    if smooth:
        s = cu.splines.new('BEZIER'); s.bezier_points.add(len(points) - 1)
        for p, co in zip(s.bezier_points, points): p.co = co; p.handle_left_type = p.handle_right_type = 'AUTO' if smooth > 1 else 'VECTOR'
        cu.resolution_u = 6
    else:
        s = cu.splines.new('POLY'); s.points.add(len(points) - 1)
        for p, co in zip(s.points, points): p.co = (*co, 1)
    s.use_cyclic_u = closed
    t = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(t)
    me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t)
    me.materials.clear(); me.materials.append(mat(m)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    if parent: o.parent = parent
    return o

def modifier(o, kind, **kw):
    md = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(md, k, v)
    apply_mods(o); return o

def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); o.data = me

def cut(o, *cutters):
    """Boolesches Ausschneiden (Fenster, Luken, Lueftung). Cutter werden geloescht. Gleiche Elternebene noetig."""
    for c in cutters:
        md = o.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; md.solver = 'EXACT'
        bpy.context.view_layer.update(); apply_mods(o); bpy.data.objects.remove(c)
    for p in o.data.polygons: p.use_smooth = True
    try: o.data.set_sharp_from_angle(angle=math.radians(35))
    except Exception: pass
    return o

def dup(o, loc=None, rot=None, mirror=None, parent=None):
    """Kopie; mirror='X' spiegelt Geometrie und Lage an der Mittelebene."""
    c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c)
    if mirror:
        i = 'XYZ'.index(mirror); S = Matrix.Scale(-1, 4, Vector([1 if j == i else 0 for j in range(3)]))
        L = o.matrix_basis.copy(); c.data.transform(S @ L); c.data.flip_normals(); c.matrix_basis = Matrix.Identity(4)
    if loc is not None: c.location = loc
    if rot is not None: c.rotation_euler = Euler([math.radians(a) for a in rot])
    if parent: c.parent = parent
    return c

def bolts(positions, r=.012, h=.008, axis='Z', m='metal', parent=None):
    for p in positions: cyl(r, h, p, m, axis=axis, n=6, bevel=.002, seg=1, parent=parent, name='bolt')

def _meshes(): return [o for o in bpy.context.scene.objects if o.type == 'MESH']

def merge_by_parent():
    """Verschmilzt alle Meshes mit gleichem Elternknoten zu einem Objekt (wenige Draw-Calls)."""
    bpy.context.view_layer.update(); g = {}
    for o in _meshes(): g.setdefault(o.parent.name if o.parent else '', []).append(o)
    for pn, os in g.items():
        par = os[0].parent; bm = bmesh.new(); mats = []
        for o in os:
            t = bmesh.new(); t.from_mesh(o.data); t.transform(o.matrix_basis)
            if o.matrix_basis.determinant() < 0: bmesh.ops.reverse_faces(t, faces=t.faces)
            idx = {}
            for i, mm in enumerate(o.data.materials):
                if mm.name not in mats: mats.append(mm.name)
                idx[i] = mats.index(mm.name)
            for f in t.faces: f.material_index = idx.get(f.material_index, 0)
            tmp = bpy.data.meshes.new('t'); t.to_mesh(tmp); t.free(); bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
        me = bpy.data.meshes.new((pn or 'root') + '_mesh'); bm.to_mesh(me); bm.free()
        for mn in mats: me.materials.append(mat(mn))
        n = bpy.data.objects.new((pn or 'root') + '_mesh', me); bpy.context.scene.collection.objects.link(n); n.parent = par
        for o in os: bpy.data.objects.remove(o)

def bake_masks(max_edge=.25, ao_dist=.6, samples=20, seed=1, height=None):
    """Kanten unterteilen, AO per Raycast, Kantenabrieb per Winkel. Nach merge_by_parent aufrufen."""
    bpy.context.view_layer.update(); rnd = random.Random(seed); V = []; F = []; os = _meshes()
    for o in os:
        bm = bmesh.new(); bm.from_mesh(o.data)
        for _ in range(4):
            e = [x for x in bm.edges if x.calc_length() > max_edge]
            if not e: break
            bmesh.ops.subdivide_edges(bm, edges=e, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free()
        k = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]; F += [[k + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(V, F); zs = [v.z for v in V]; lo, hi = height or (min(zs), max(zs)); dirs = []
    while len(dirs) < samples:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0, 1)))
        if .05 < d.length < 1: dirs.append(d.normalized())
    for o in os:
        me = o.data; mw = o.matrix_world; N = mw.to_3x3(); bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); bm.verts.ensure_lookup_table()
        edge = [0.] * len(bm.verts)
        for v in bm.verts:
            for e in v.link_edges:
                if len(e.link_faces) == 2 and e.is_convex: edge[v.index] = max(edge[v.index], min(1, e.calc_face_angle(0) / math.radians(40)))
        bm.free(); n = len(me.loops)
        # gesammelt lesen und schreiben: Einzelzugriff auf l.normal / col.data ist rund 100-mal langsamer
        cn = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(n, 3).tolist()
        vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi); vi = vi.tolist()
        co = [mw @ v.co for v in me.vertices]; out = np.empty((n, 4), np.float32); cache = {}
        for li in range(n):
            i = vi[li]; nr = cn[li]; key = (i, round(nr[0], 1), round(nr[1], 1), round(nr[2], 1)); c = cache.get(key)
            if c is None:
                w = (N @ Vector(nr)).normalized(); p = co[i]; q = w.to_track_quat('Z', 'Y'); occ = 0
                for d in dirs:
                    h = tree.ray_cast(p + w * .004, q @ d, ao_dist)
                    if h[0] is not None: occ += 1 - .7 * h[3] / ao_dist
                c = cache[key] = (max(.05, 1 - occ / samples), edge[i], 1 - min(1, max(0, (p.z - lo) / (hi - lo + 1e-6))), 1)
            out[li] = c
        col = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        col.data.foreach_set('color', out.ravel()); me.color_attributes.active_color = col

def tris(): return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in _meshes())

def export(path, animations=False, skins=False):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=False,
        export_normals=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT',
        export_animations=animations, export_skins=skins, export_extras=True, export_cameras=False, export_lights=False)
    import os; print('EXPORT', path, tris(), 'Dreiecke', os.path.getsize(path) // 1024, 'KB')

def preview(path, target=(0, 0, 1), dist=7, yaw=35, pitch=18, res=(1000, 640), samples=24, lens=50, hide=()):
    """Cycles-Vorschau (CPU). yaw 0 = von vorne, 90 = von rechts, 180 = von hinten."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    if not sc.world:
        w = bpy.data.worlds.new('w'); sc.world = w
        try: w.use_nodes = True
        except Exception: pass
        bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
        if bg: bg.inputs[0].default_value = (.55, .62, .72, 1); bg.inputs[1].default_value = .9
    tmp = []; s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.5; s.angle = .02; s.color = (1, .92, .8); so = bpy.data.objects.new('s', s); so.rotation_euler = (math.radians(48), 0, math.radians(yaw + 140)); sc.collection.objects.link(so); tmp.append(so)
    zs = [(o.matrix_world @ v.co).z for o in _meshes() for v in o.data.vertices]
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=60); me = bpy.data.meshes.new('gnd'); bm.to_mesh(me); bm.free()
    g = bpy.data.objects.new('gnd', me); me.materials.append(mat('polymer_tan')); g.location.z = min(zs) - .003 if zs else 0; sc.collection.objects.link(g); tmp.append(g)
    c = bpy.data.cameras.new('c'); c.lens = lens; c.clip_start = .01; co = bpy.data.objects.new('c', c); T = Vector(target); y, p = math.radians(yaw), math.radians(pitch)
    co.location = T + Vector((math.sin(y) * math.cos(p), math.cos(y) * math.cos(p), math.sin(p))) * dist; co.rotation_euler = (T - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co; tmp.append(co)
    hidden = [o for o in sc.objects if o.name in hide]
    for o in hidden: o.hide_render = True
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = path; sc.view_settings.view_transform = 'AgX'
    bpy.ops.render.render(write_still=True)
    for o in hidden: o.hide_render = False
    for o in tmp: bpy.data.objects.remove(o)
