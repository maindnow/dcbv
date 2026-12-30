"""Requisiten aus fotogescannten CC0-Modellen von Poly Haven (siehe docs/QUELLEN.md).

Aufruf:  /home/user/.venv-bpy/bin/python tools/blender/props_scan.py [--dl ORDNER] [name ...]
Ohne Namen: alle Modelle. Fehlende Quelldateien werden nach ORDNER geladen (Standard: $DCBV_DL, sonst Temp-Ordner).
Ausgabe: public/assets/models/props/<name>.glb (+ _lod1) und Eintrag in index.json.
Achsen der Ausgabe: three.js (+Y oben), Ursprung Bodenmitte.

Enthaelt auch die gemeinsamen Helfer (GLB-Schreiber, Kollisionsquader, index.json) fuer props_eigen.py.
"""
import io, os, sys, json, math, random, struct, tempfile, urllib.request
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public/assets/models/props')
DL = os.environ.get('DCBV_DL', os.path.join(tempfile.gettempdir(), 'dcbv_polyhaven'))
UA = {'User-Agent': 'generic-client'}
JPGQ = 82

# ---------------------------------------------------------------- index.json
def index_update(name, entry):
    os.makedirs(OUT, exist_ok=True); p = os.path.join(OUT, 'index.json')
    d = json.load(open(p)) if os.path.exists(p) else {}
    d[name] = entry
    with open(p + '.tmp', 'w') as f:
        f.write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(d[k], separators=(",", ":"))}' for k in sorted(d)) + '\n}\n')
    os.replace(p + '.tmp', p)

# ---------------------------------------------------------------- Kollision
def sample(tris, n=20000, seed=3):
    """Gleichmaessige Oberflaechenpunkte aus Dreiecken (T,3,3)."""
    rnd = np.random.default_rng(seed); a, b, c = tris[:, 0], tris[:, 1], tris[:, 2]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = rnd.choice(len(tris), n, p=area / area.sum())
    r1, r2 = np.sqrt(rnd.random(n))[:, None], rnd.random(n)[:, None]
    return (1 - r1) * a[i] + r1 * (1 - r2) * b[i] + r1 * r2 * c[i]

def box_cs(mn, mx):
    return {'c': [round(float((a + b) / 2), 3) for a, b in zip(mn, mx)], 's': [round(float(b - a), 3) for a, b in zip(mn, mx)]}

def slices(P, n, q=4, top=90):
    """n Quader entlang der laengeren waagrechten Achse; q/top = Perzentile (schmiegt an runde Formen an)."""
    ax = 0 if np.ptp(P[:, 0]) >= np.ptp(P[:, 2]) else 2; other = 2 - ax
    lo, hi = P[:, ax].min(), P[:, ax].max(); out = []
    for i in range(n):
        a, b = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n
        S = P[(P[:, ax] >= a) & (P[:, ax] <= b)]
        if len(S) < 30: continue
        mn = [0, 0, 0]; mx = [0, 0, 0]
        mn[ax], mx[ax] = max(a, S[:, ax].min()), min(b, S[:, ax].max())
        if i == 0: mn[ax] = lo + (b - a) * .08 * (n > 1)
        if i == n - 1: mx[ax] = hi - (b - a) * .08 * (n > 1)
        mn[other], mx[other] = np.percentile(S[:, other], [q, 100 - q])
        mn[1], mx[1] = 0, np.percentile(S[:, 1], top)
        if mx[1] > .05: out.append(box_cs(mn, mx))
    return out

# ---------------------------------------------------------------- GLB schreiben
def write_glb(path, name, prims, mats):
    """prims: [(pos, nrm, uv, idx, matindex)], mats: [dict(diff, nor, arm = (bytes, mime), mask, double)]."""
    g = {'asset': {'version': '2.0', 'generator': 'DCBV props_scan'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
         'nodes': [{'mesh': 0, 'name': name}], 'meshes': [{'name': name, 'primitives': []}], 'materials': [],
         'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
         'accessors': [], 'bufferViews': []}
    blob = bytearray(); cache = {}; webp = False
    def view(data, target=None):
        while len(blob) % 4: blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target: v['target'] = target
        blob.extend(data); g['bufferViews'].append(v); return len(g['bufferViews']) - 1
    def acc(a, ctype, typ, target, minmax=False):
        d = {'bufferView': view(a.tobytes(), target), 'componentType': ctype, 'count': len(a), 'type': typ}
        if minmax: d['min'] = [float(x) for x in a.min(0)]; d['max'] = [float(x) for x in a.max(0)]
        g['accessors'].append(d); return len(g['accessors']) - 1
    def tex(img):
        nonlocal webp
        data, mime = img; k = hash(data)
        if k not in cache:
            g['images'].append({'bufferView': view(data), 'mimeType': mime})
            t = {'sampler': 0}; i = len(g['images']) - 1
            if mime == 'image/webp': webp = True; t['extensions'] = {'EXT_texture_webp': {'source': i}}
            else: t['source'] = i
            g['textures'].append(t); cache[k] = len(g['textures']) - 1
        return cache[k]
    for m in mats:
        mm = {'name': m['name'], 'doubleSided': bool(m.get('double')),
              'pbrMetallicRoughness': {'baseColorTexture': {'index': tex(m['diff'])}, 'metallicRoughnessTexture': {'index': tex(m['arm'])},
                                       'metallicFactor': m.get('metal', 1.0), 'roughnessFactor': 1.0},
              'normalTexture': {'index': tex(m['nor'])}, 'occlusionTexture': {'index': tex(m['arm'])}}
        if m.get('mask'): mm['alphaMode'] = 'MASK'; mm['alphaCutoff'] = .4; mm['doubleSided'] = True
        g['materials'].append(mm)
    for pos, nrm, uv, idx, mi in prims:
        big = len(pos) > 65535
        g['meshes'][0]['primitives'].append({'attributes': {
            'POSITION': acc(pos.astype('<f4'), 5126, 'VEC3', 34962, True), 'NORMAL': acc(nrm.astype('<f4'), 5126, 'VEC3', 34962),
            'TEXCOORD_0': acc(uv.astype('<f4'), 5126, 'VEC2', 34962)},
            'indices': acc(idx.astype('<u4' if big else '<u2'), 5125 if big else 5123, 'SCALAR', 34963), 'material': mi})
    if webp: g['extensionsUsed'] = g['extensionsRequired'] = ['EXT_texture_webp']
    while len(blob) % 4: blob.append(0)
    g['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))

# ---------------------------------------------------------------- Modelle
# tris = Zieldreiecke, lod = Ziel fuer _lod1, tex = Texturkante, pick = Objektnamen im Scan,
# tiny = Kleinteile unter diesem Anteil der Modelldiagonale entfallen, coll = Kollisionsquader entlang der Laengsachse
S = {
    'boulder_a': dict(src='namaqualand_boulder_02', tris=2500, lod=400, tex=1024, coll=3, sink=2),
    'boulder_b': dict(src='namaqualand_boulder_03', tris=2500, lod=400, tex=1024, coll=3, sink=4),
    'boulder_c': dict(src='namaqualand_boulder_05', tris=2500, lod=400, tex=1024, coll=3, sink=9),
    'cliff_a': dict(src='namaqualand_cliff_01', tris=7000, lod=1200, tex=1024, coll=6, back=.3, sink=3),
    'cliff_b': dict(src='namaqualand_cliff_02', tris=7000, lod=1200, tex=1024, coll=10, back=.3, sink=3),
    'barrier': dict(src='concrete_road_barrier', tris=1500, coll=1, box=True),
    'barrel': dict(src='Barrel_01', tris=1200, coll=1, box=True),
    'crate_mil': dict(src='old_military_crate', tris=2500, coll=1, box=True, tiny=.02,
                      pick=['old_military_crate_a', 'old_military_crate_lid_a', 'old_military_crate_latch_a', 'old_military_crate_loop_a', 'old_military_crate_cloth_a']),
    'crate_wood': dict(src='wooden_crate_02', tris=1500, coll=1, box=True, tiny=.012),
    'jerrycan': dict(src='metal_jerrycan', tris=1500, coll=1, box=True),
    'tyre': dict(src='old_tyre', tris=900, coll=1, box=True),
    'car': dict(src='covered_car', tris=6000, tex=1024, coll=4, lod=1200),
    'generator': dict(src='portable_generator', tris=4000, coll=1, box=True, tiny=.03),
    'aircon': dict(src='exterior_aircon_unit', tris=2000, coll=1, box=True, tiny=.025,
                   pick=['exterior_aircon_unit_rusted']),
    'cement_bag': dict(src='cement_bag', tris=300, coll=1, box=True),
    'ammo_box': dict(src='ammo_box', tris=1000, coll=1, box=True, tiny=.02),
    'boombox': dict(src='boombox', tris=2500, coll=1, box=True, tiny=.02),
    'radio': dict(src='vintage_radio_transceiver', tris=3500, coll=1, box=True, tiny=.045,
                  pick=['vintage_radio_transceiver', 'vintage_radio_transceiver_dial', 'vintage_radio_transceiver_antenna',
                        'vintage_radio_transceiver_microphone', 'vintage_radio_transceiver_speaker']),
    'lamp': dict(src='street_lamp_01', tris=2500, coll=0),
    'deadtree': dict(src='dead_tree_trunk_02', tris=3000, coll=4, tiny=.04, lod=600),
    # Pflanzen: ganze Blattinseln/Halme auswaehlen und mehrere Triebe um die Mitte stellen
    'shrub_a': dict(src='shrub_02', plant='shrub02', pick=['shrub_02_b', 'shrub_02_c', 'shrub_02_d'], tris=2500, coll=0, lod=500,
                    place=[(0, 0, 0, 1.0, 0), (.2, .1, 130, .85, 14), (-.18, -.12, 250, .8, 16)]),
    'shrub_b': dict(src='wild_rooibos_bush', plant='rooibos', pick=['wild_rooibos_bush_a', 'wild_rooibos_bush_b'], tris=2500, coll=0, lod=500,
                    scale=1.5, place=[(0, 0, 0, 1.0, 0), (.12, .08, 150, .95, 8)]),
    'shrub_c': dict(src='shrub_04', plant='shrub04', pick=['shrub_04'], tris=2400, coll=0, lod=500, scale=2.0, split=4,
                    place=[(.03, .03, 20, 1.0, 22), (-.05, .03, 105, .9, 30), (-.03, -.05, 200, 1.0, 25), (.05, -.03, 290, .85, 28)]),
    'grass_a': dict(src='grass_medium_01', plant='grass', pick=['grass_medium_01_tall_a_LOD0', 'grass_medium_01_tall_b_LOD0', 'grass_medium_01_tall_c_LOD0'],
                    tris=420, scale=1.6, coll=0, place=[(0, 0, 0, 1.0, 4), (.05, .03, 120, .85, 14), (-.04, -.03, 240, .7, 20)]),
}

def fetch(src, plant=None):
    """Quelldateien holen, nur von dl.polyhaven.org."""
    d = os.path.join(DL, src); gl = os.path.join(d, src + '.gltf')
    def get(url, dst):
        if os.path.exists(dst) and os.path.getsize(dst): return
        assert url.startswith('https://dl.polyhaven.org/'), url
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
        open(dst, 'wb').write(data)
    need = [os.path.join(d, 'textures', f'{src}_alpha_1k.png')] if plant else []
    if plant == 'grass': need.append(os.path.join(d, 'textures', f'{src}_dry_diff_1k.jpg'))
    if os.path.exists(gl) and all(os.path.exists(x) for x in need): return d
    meta = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + src, headers=UA), timeout=60))
    e = meta['gltf']['1k']['gltf']; get(e['url'], gl)
    for k, v in e['include'].items():
        assert '..' not in k and not k.startswith('/'); get(v['url'], os.path.join(d, k))
    if plant: get(meta['Alpha']['1k']['png']['url'], need[0])
    if plant == 'grass': get(meta['dry_diff']['1k']['jpg']['url'], need[1])
    return d

# ---------------------------------------------------------------- Texturen
def enc(im, fmt='JPEG'):
    b = io.BytesIO()
    if fmt == 'WEBP': im.save(b, 'WEBP', quality=84, method=4, exact=True); return (b.getvalue(), 'image/webp')
    im.save(b, 'JPEG', quality=JPGQ, optimize=True); return (b.getvalue(), 'image/jpeg')

def materials(srcdir, spec, keys, size):
    """keys: (diff, nor, arm, opacity) Dateipfade je Material."""
    from PIL import Image, ImageEnhance
    out = []
    for i, (diff, nor, arm, opa) in enumerate(keys):
        def load(p, s=size): return Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS) if p else Image.new('RGB', (8, 8), (128, 128, 255))
        plant = spec.get('plant'); alpha = opa
        if plant:
            alpha = os.path.join(srcdir, 'textures', spec['src'] + '_alpha_1k.png')
            if plant == 'grass': diff = os.path.join(srcdir, 'textures', spec['src'] + '_dry_diff_1k.jpg')
        col = load(diff)
        if plant and plant != 'grass':  # Richtung trockenes Wuestenoliv verschieben
            col = ImageEnhance.Color(col).enhance(.72)
            a = np.asarray(col, np.float32) * np.array([1.22, 1.13, .9], np.float32)
            col = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        if plant == 'grass':
            a = np.asarray(col, np.float32) * np.array([1.25, 1.15, .95], np.float32)
            col = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        m = {'name': f"{spec['src']}_{i}", 'double': True if plant else False, 'nor': enc(load(nor)), 'arm': enc(load(arm))}
        if plant: m['metal'] = 0.0
        if alpha and os.path.exists(alpha):
            al = Image.open(alpha)
            if al.mode.startswith('I'): al = Image.fromarray((np.asarray(al) >> 8).astype(np.uint8))
            al = al.convert('L').resize((size, size), Image.LANCZOS)
            col.putalpha(al); m['mask'] = True; m['diff'] = enc(col, 'WEBP')
        else: m['diff'] = enc(col)
        out.append(m)
    return out

# ---------------------------------------------------------------- Geometrie (Blender)
def islands(bm):
    seen = set(); out = []
    for f in bm.faces:
        if f in seen: continue
        st = [f]; seen.add(f); fs = []
        while st:
            x = st.pop(); fs.append(x)
            for e in x.edges:
                for h in e.link_faces:
                    if h not in seen: seen.add(h); st.append(h)
        out.append(fs)
    return out

def ntris(obj): return sum(len(p.vertices) - 2 for p in obj.data.polygons)

def new_obj(name, me):
    import bpy
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def decimate(obj, target):
    import bpy
    t = ntris(obj)
    if t <= target: return
    md = obj.modifiers.new('d', 'DECIMATE'); md.decimate_type = 'COLLAPSE'; md.ratio = target / t; md.use_collapse_triangulate = True
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    obj.modifiers.clear(); obj.data = me

def load_source(name, spec, groups=None):
    """Importiert den Scan, gibt ein verschmolzenes Objekt (je Gruppe eines) und die Materialschluessel zurueck."""
    import bpy, bmesh
    d = fetch(spec['src'], spec.get('plant'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(d, spec['src'] + '.gltf'))
    bpy.context.view_layer.update()
    gj = json.load(open(os.path.join(d, spec['src'] + '.gltf')))
    def uri(t): return os.path.join(d, gj['images'][gj['textures'][t['index']]['source']]['uri'])
    info = {}
    for m in gj['materials']:
        p = m['pbrMetallicRoughness']; diff = uri(p['baseColorTexture']); opa = None
        if diff.endswith('_opacity_1k.jpg'):  # Poly-Haven legt die Deckkraft in den Farbslot
            opa = diff; diff = diff.replace('_opacity_', '_diff_')
            if not os.path.exists(diff): diff = opa; opa = None
        if m.get('name', '').endswith(('_glass', '_bulb')): m2 = gj['materials'][0]['pbrMetallicRoughness']; diff = uri(m2['baseColorTexture']); p = m2; m = gj['materials'][0]
        info[m.get('name', '')] = (diff, uri(m['normalTexture']) if 'normalTexture' in m else None, uri(p['metallicRoughnessTexture']), opa)
    first = info[gj['materials'][0]['name']]
    scene = [o for o in bpy.context.scene.objects]
    keys = []; out = []
    for names in groups or [spec.get('pick')]:
        objs = [o for o in scene if o.type == 'MESH' and (not names or o.name in names)]
        assert objs, (names, [o.name for o in scene])
        bm = bmesh.new()
        for o in objs:
            me = o.data.copy(); me.transform(o.matrix_world)
            if o.matrix_world.determinant() < 0: me.flip_normals()
            idx = {}
            for i, mm in enumerate(me.materials):
                k = info.get(mm.name) or info.get(mm.name.rsplit('.', 1)[0]) or first
                if k not in keys: keys.append(k)
                idx[i] = keys.index(k)
            t = bmesh.new(); t.from_mesh(me)
            for f in t.faces: f.material_index = idx.get(f.material_index, 0)
            t.to_mesh(me); t.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); out.append(me)
    for o in scene: bpy.data.objects.remove(o)
    out = [new_obj(name, me) for me in out]
    return (out if groups else out[0]), keys, d

def clean(obj, spec):
    """Nahtpunkte schweissen (UVs bleiben je Ecke erhalten), Kleinteile entfernen."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4 if spec.get('tex') == 1024 else 5e-5)
    if spec.get('tiny'):
        co = np.array([v.co for v in bm.verts]); diag = np.linalg.norm(np.ptp(co, axis=0)); dead = []
        for fs in islands(bm):
            c = np.array([v.co for f in fs for v in f.verts])
            if np.ptp(c, axis=0).max() < spec['tiny'] * diag: dead += fs
        bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(obj.data); bm.free()

# ---------------------------------------------------------------- Pflanzen
def plant_lod(obj, bm, isl, keep, B, rnd):
    """Fernstufe aus denselben Blaettern wie LOD0: jedes Blatt ein Viereck durch seine Aussenpunkte, Zweige als Baender."""
    import bmesh
    from mathutils import Vector
    uv = bm.loops.layers.uv.active
    out = bmesh.new(); ouv = out.loops.layers.uv.new(uv.name)
    def face(pts, uvs, mi):
        f = out.faces.new([out.verts.new(p) for p in pts]); f.material_index = mi
        for l, t in zip(f.loops, uvs): l[ouv].uv = t
    def data(fs):
        vs = {}
        for f in fs:
            for l in f.loops: vs[l.vert] = l[uv].uv.copy()
        P = np.array([v.co for v in vs]); c = P.mean(0); ax = np.linalg.svd(P - c, full_matrices=False)[2]
        return P, list(vs.values()), c, ax
    stems = sorted((x for x in isl if x[0] == 'stem'), key=lambda x: -x[1])
    nstem = min(len(stems), max(3, int(B * .2) // 6))
    for _, _, fs in stems[:nstem]:
        P, U, c, ax = data(fs); t = (P - c) @ ax[0]; edges = np.linspace(t.min(), t.max(), 4)
        side = Vector(ax[1 if rnd.random() < .5 else 2]); st = []
        for k, e in enumerate(edges):
            near = np.argsort(np.abs(t - e))[:8]; m = P[near].mean(0)
            w = max(.0015, float(np.linalg.norm(P[near] - m, axis=1).mean())) * 1.3
            i = int(near[0]); j = int(max(near, key=lambda q: np.linalg.norm(P[q] - P[i])))
            st.append((Vector(m) - side * w, Vector(m) + side * w, U[i], U[j]))
        for a, b in zip(st, st[1:]): face([a[0], a[1], b[1], b[0]], [a[2], a[3], b[3], b[2]], fs[0].material_index)
    leaves = [x for x in keep if x[0] == 'leaf']
    n = min(len(leaves), max(1, (B - nstem * 6) // 2)); grow = min(1.7, (len(leaves) / n) ** .5) * 1.15
    for _, _, fs in leaves[:n]:
        P, U, c, ax = data(fs); a = (P - c) @ ax[0]; b = (P - c) @ ax[1]
        if len(P) > 8: idx = [int(a.argmin()), int(b.argmin()), int(a.argmax()), int(b.argmax())]
        else:  # kleine rechteckige Karte (Nadelbueschel): die vier Ecken
            x = a / max(1e-6, np.ptp(a)); y = b / max(1e-6, np.ptp(b))
            idx = [int((-x - y).argmax()), int((x - y).argmax()), int((x + y).argmax()), int((y - x).argmax())]
        idx = list(dict.fromkeys(idx))
        if len(idx) < 3: continue
        face([Vector(c + (P[i] - c) * grow) for i in idx], [U[i] for i in idx], fs[0].material_index)
    bm.free(); out.to_mesh(obj.data); out.free()

def plant_geo(obj, spec, B, seed, lod=0):
    """Ein Trieb: ganze Blattinseln auswaehlen, Rest leicht vergroessern, auf B Dreiecke bringen."""
    import bpy, bmesh
    from mathutils import Vector
    from mathutils.kdtree import KDTree
    rnd = random.Random(seed); kind = spec['plant']
    bm = bmesh.new(); bm.from_mesh(obj.data); uv = bm.loops.layers.uv.active
    isl = []
    for fs in islands(bm):
        t = sum(len(f.verts) - 2 for f in fs)
        u = np.mean([l[uv].uv.x for f in fs for l in f.loops]); v = np.mean([l[uv].uv.y for f in fs for l in f.loops])
        if kind == 'shrub02': cls = 'stem' if u < .22 else 'leaf'
        elif kind == 'shrub04': cls = 'stem' if (t >= 80 and u > .7) else 'leaf'
        elif kind == 'rooibos': cls = 'stem' if u > .7 else ('leaf' if v > .8 else 'twig')
        else: cls = 'leaf'
        isl.append((cls, t, fs))
    total = {c: sum(t for k, t, _ in isl if k == c) for c in ('stem', 'leaf', 'twig')}
    # budget = Enddreiecke, thin = Dezimierfaktor je Blatt (Umriss macht die Alpha-Maske)
    share, thin, grow = {'shrub02': ({'stem': .2, 'leaf': .8}, .27, 1.6), 'shrub04': ({'stem': .22, 'leaf': .78}, .45, 1.5),
                         'rooibos': ({'stem': .24, 'twig': .34, 'leaf': .42}, 1.0, 2.6), 'grass': ({'leaf': 1.0}, .42, 1.0)}[kind]
    budget = {c: int(B * f) for c, f in share.items()}
    sv = [v.co.copy() for k, _, fs in isl if k == 'stem' for f in fs for v in f.verts]
    kd = KDTree(len(sv) or 1)
    for i, c in enumerate(sv or [Vector()]): kd.insert(c, i)
    kd.balance()
    keep = []
    for cls in ('leaf', 'twig'):
        L = [x for x in isl if x[0] == cls]
        if not L: continue
        rnd.shuffle(L)
        cap = budget[cls] / (thin if cls == 'leaf' else 1.0); s = 0; sel = []
        for x in L:
            if s + x[1] > cap: continue
            sel.append(x); s += x[1]
        g = min(grow, max(1.0, (total[cls] / max(1, s)) ** .5))
        for _, _, fs in sel:
            vs = {v for f in fs for v in f.verts}
            piv = min(vs, key=(lambda v: kd.find(v.co)[2]) if sv else (lambda v: v.co.z)).co.copy()
            for v in vs: v.co = piv + (v.co - piv) * g
        keep += sel
    if lod: plant_lod(obj, bm, isl, keep, lod, rnd); return
    parts = {}
    bm.faces.index_update()
    for cls in ('leaf', 'twig', 'stem'):
        idx = {f.index for k, _, fs in (isl if cls == 'stem' else keep) if k == cls for f in fs}
        if not idx: continue
        t = bm.copy(); t.faces.ensure_lookup_table()
        bmesh.ops.delete(t, geom=[f for i, f in enumerate(t.faces) if i not in idx], context='FACES')
        me = bpy.data.meshes.new('p'); t.to_mesh(me); t.free()
        for m in obj.data.materials: me.materials.append(m)
        parts[cls] = new_obj('p', me)
    bm.free()
    j = bmesh.new()
    for cls, o in parts.items():
        t = bmesh.new(); t.from_mesh(o.data); bmesh.ops.remove_doubles(t, verts=t.verts, dist=1e-5); t.to_mesh(o.data); t.free()
        decimate(o, budget[cls]); j.from_mesh(o.data); bpy.data.objects.remove(o)
    j.to_mesh(obj.data); j.free()

def plant_load(name, spec, lod=0):
    """Varianten des Scans einzeln laden, ausduennen, an place=(x, y, Drehung, Groesse, Neigung) stellen."""
    import bpy, bmesh
    from mathutils import Matrix
    place = spec['place']; B = spec['tris'] // len(place); geo = []; split = spec.get('split')
    groups = [[spec['pick'][0 if split else i % len(spec['pick'])]] for i in range(len(place))]
    objs, keys, d = load_source(name, spec, groups)
    for i, ((x, y, yaw, sc, tilt), obj) in enumerate(zip(place, objs)):
        if split:  # mehrere Triebe in einem Scan-Objekt: nach x trennen
            bm = bmesh.new(); bm.from_mesh(obj.data); xs = [v.co.x for v in bm.verts]; lo, hi = min(xs), max(xs); w = (hi - lo) / split
            dead = [f for f in bm.faces if min(split - 1, int((f.calc_center_median().x - lo) / w)) != i]
            bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(obj.data); bm.free()
        plant_geo(obj, spec, B, 7 + i, lod // len(place))
        co = np.array([v.co for v in obj.data.vertices]); low = co[co[:, 2] < co[:, 2].min() + .02]
        foot = low.mean(0); foot[2] = co[:, 2].min()
        M = (Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'Y')
             @ Matrix.Scale(sc, 4) @ Matrix.Translation((-float(foot[0]), -float(foot[1]), -float(foot[2]))))
        me = obj.data.copy(); me.transform(M); geo.append(me)
    bm = bmesh.new()
    for me in geo: bm.from_mesh(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in objs[0].data.materials: me.materials.append(m)
    for o in objs: bpy.data.objects.remove(o)
    return new_obj(name, me), keys, d

def mirror_back(obj, frac):
    """Scan-Felswaende sind hinten offen. Ebene durch den offenen Rand bestimmen, diese senkrecht stellen
    (Oeffnung nach +Y) und eine ausgeduennte Spiegelung als Rueckseite ansetzen."""
    import bpy, bmesh
    from mathutils import Vector
    bm = bmesh.new(); bm.from_mesh(obj.data); bm.normal_update()
    E = np.array([v.co for e in bm.edges if len(e.link_faces) == 1 for v in e.verts])
    c = E.mean(0); n = np.linalg.svd(E - c, full_matrices=False)[2][2]
    front = sum((f.normal * f.calc_area() for f in bm.faces), Vector())
    if front.dot(Vector(n)) > 0: n = -n
    R = Vector(n).rotation_difference(Vector((0, 1, 0))).to_matrix()
    for v in bm.verts: v.co = R @ (v.co - Vector(c)); v.co.y *= 1.4  # etwas wuchtiger
    bm.to_mesh(obj.data)
    ys = [v.co.y for v in bm.verts]; d = .07 * (max(ys) - min(ys))  # Schalen durchdringen sich leicht
    zlo = min(v.co.z for v in bm.verts)
    for v in bm.verts: v.co.y = -v.co.y - d; v.co.z = zlo + (v.co.z - zlo) * .96; v.co.x *= .97
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('back'); bm.to_mesh(me); bm.free()
    for m in obj.data.materials: me.materials.append(m)
    return new_obj('back', me)

def join(a, b):
    import bpy, bmesh
    bm = bmesh.new(); bm.from_mesh(a.data); bm.from_mesh(b.data); bm.to_mesh(a.data); bm.free(); bpy.data.objects.remove(b)

# ---------------------------------------------------------------- Ausgabe
def center(obj, scale=1.0, sink=0, off=None):
    """Ursprung Bodenmitte; off uebernehmen, damit die Fernstufe deckungsgleich bleibt."""
    co = np.empty(len(obj.data.vertices) * 3, np.float32); obj.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    if off is None:
        used = np.zeros(len(co), bool)
        for p in obj.data.polygons: used[list(p.vertices)] = True
        u = co[used]; mn, mx = u.min(0), u.max(0)
        z0 = np.percentile(u[:, 2], sink) if sink else mn[2]  # sink: Felsen stecken leicht im Sand
        off = np.array([(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, z0], np.float32)
    co = (co - off) * scale; obj.data.vertices.foreach_set('co', co.ravel()); obj.data.update()
    return off

def arrays(obj, nmat, sharp):
    """Blender-Mesh -> je Material (pos, nrm, uv, idx) in three-Achsen."""
    import bpy
    me = obj.data
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(sharp))
    except Exception: pass
    if sharp < 60:  # flaechengewichtet: keine Schattenflecken auf ebenen Flaechen nach dem Dezimieren
        md = obj.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 100; md.mode = 'FACE_AREA'
        me = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        obj.modifiers.clear(); obj.data = me
    me.update(); me.calc_loop_triangles()
    nl = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    uv = np.empty(nl * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm); tl = tl.reshape(-1, 3)
    P = co[lv]; P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); N = np.stack([cn[:, 0], cn[:, 2], -cn[:, 1]], 1)
    U = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
    out = []; allt = []
    for m in range(nmat):
        sel = tl[tm == m].ravel()
        if not len(sel): continue
        V = np.concatenate([P[sel], np.round(N[sel], 3), U[sel]], 1)
        uq, inv = np.unique(np.round(V, 5), axis=0, return_inverse=True)
        n = uq[:, 3:6].copy(); n[np.linalg.norm(n, axis=1) < 1e-3] = (0, 1, 0)  # entartete Dreiecke
        n = n / np.linalg.norm(n, axis=1)[:, None]
        out.append((uq[:, :3], n, uq[:, 6:8], inv.ravel(), m)); allt.append(uq[:, :3][inv.ravel()].reshape(-1, 3, 3))
    return out, np.concatenate(allt)

def save(path, name, obj, mats, sharp):
    prims, T = arrays(obj, len(mats), sharp)
    used = sorted({p[4] for p in prims})
    prims = [(a, b, c, d, used.index(m)) for a, b, c, d, m in prims]
    write_glb(path, name, prims, [mats[i] for i in used])
    print(f'{os.path.basename(path):22s} {len(T):6d} Dreiecke {os.path.getsize(path) // 1024:5d} KB')
    return T

def build(name):
    spec = S[name]; size = spec.get('tex', 512); rock = name.startswith(('boulder', 'cliff'))
    plant = spec.get('plant')
    if plant: obj, keys, srcdir = plant_load(name, spec)
    else:
        obj, keys, srcdir = load_source(name, spec)
        clean(obj, spec)
        if spec.get('back'):
            back = mirror_back(obj, spec['back'])
            decimate(back, int(spec['tris'] * spec['back'])); decimate(obj, int(spec['tris'] * (1 - spec['back']))); join(obj, back)
        else: decimate(obj, spec['tris'])
    off = center(obj, spec.get('scale', 1.0), spec.get('sink', 0))
    mats = materials(srcdir, spec, keys, size)
    sharp = 75 if rock else (180 if plant else 40)
    T = save(os.path.join(OUT, name + '.glb'), name, obj, mats, sharp)
    mn, mx = T.reshape(-1, 3).min(0), T.reshape(-1, 3).max(0)
    if spec.get('box'): coll = [box_cs(mn, mx)]
    elif name == 'lamp': coll = [box_cs([-.12, 0, -.12], [.12, mx[1], .12])]
    elif spec['coll']: coll = slices(sample(T), spec['coll'], q=6 if rock else 3, top=88 if rock else 97)
    else: coll = []
    e = {'file': name + '.glb', 'tris': len(T), 'size': [round(float(x), 3) for x in (mx - mn)], 'collider': coll,
         'source': 'polyhaven:' + spec['src']}
    if spec.get('lod'):
        if plant:
            obj, keys, srcdir = plant_load(name, spec, spec['lod']); center(obj, spec.get('scale', 1.0), off=off)
        else: decimate(obj, spec['lod'])
        small = materials(srcdir, spec, keys, 256)
        L = save(os.path.join(OUT, name + '_lod1.glb'), name, obj, small, 80)
        e['lod1'] = name + '_lod1.glb'; e['lod1_tris'] = len(L)
    index_update(name, e)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--dl']: DL = a[1]; a = a[2:]
    for n in a or list(S): build(n)
