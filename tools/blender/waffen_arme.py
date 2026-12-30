"""Ego-Arme: zwei Handschuhhaende mit Unterarmen (arm_R am Pistolengriff, arm_L unter dem Vorderschaft)."""
import math, bpy, bmesh
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from waffen_teile import *
import dcbv_lib as L

V3 = Vector


def capsule(bm, a, b, ra, rb, n=14):
    a, b = V3(a), V3(b); d = b - a
    for p, r in ((a, ra), (b, rb)):
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=Matrix.Translation(p))
    if d.length > 1e-4:
        R = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=ra, radius2=rb, depth=d.length, matrix=Matrix.Translation((a + b) / 2) @ R)


def glove_mesh(segments, target, name):
    """Kapseln verschmelzen (Voxel-Remesh), glaetten, ausduennen."""
    bm = bmesh.new()
    for a, b, ra, rb in segments: capsule(bm, a, b, ra, rb)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    L.modifier(o, 'REMESH', mode='VOXEL', voxel_size=.0017)
    L.modifier(o, 'SMOOTH', factor=.6, iterations=5)
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    L.modifier(o, 'DECIMATE', ratio=min(1.0, target / n))
    for p in o.data.polygons: p.use_smooth = True
    return o


def finger(joints, radii):
    out = []
    for i in range(3):
        a, b = V3(joints[i]), V3(joints[i + 1]); m = a.lerp(b, .5); rm = (radii[i] + radii[i + 1]) / 2 * .91
        out += [(a, m, radii[i], rm), (m, b, rm, radii[i + 1])]
    return out


class Hand:
    def __init__(s, obj, axis_fn):
        s.o = obj; s.axis = axis_fn
        s.tree = BVHTree.FromPolygons([v.co for v in obj.data.vertices], [list(p.vertices) for p in obj.data.polygons])

    def out(s, p):
        v = V3(p) - s.axis(V3(p)); return v.normalized()

    def surf(s, p, d=None, off=0.0):
        """Punkt auf der Handschuhoberflaeche, von aussen angepeilt."""
        d = V3(d).normalized() if d else s.out(p)
        h = s.tree.ray_cast(V3(p) + d * .045, -d, .08)
        if h[0] is None:
            h = s.tree.find_nearest(V3(p))
        n = h[1] if h[1].dot(d) > 0 else -h[1]
        return h[0] + d * off, n


def seam(hand, pts, d=None, r=.00075, m='leather', steps=4, off=.00032):
    path = []
    for i in range(len(pts) - 1):
        a, b = V3(pts[i]), V3(pts[i + 1])
        for k in range(steps): path.append(a.lerp(b, k / steps))
    path.append(V3(pts[-1]))
    snapped = []
    for p in path:   # naechster Oberflaechenpunkt: springt nicht auf Nachbarfinger
        h = hand.tree.find_nearest(p); n = h[1] if h[1].dot(p - hand.axis(p)) > 0 else -h[1]
        snapped.append(h[0] + n * off)
    sweep(snapped, r, m, 3)


def pad(hand, p, fwd, length, width, thick, m='rubber', d=None, lift=0.0):
    """Gewoelbtes Polster, an die Oberflaeche geschmiegt."""
    d = V3(d).normalized() if d else hand.out(p)
    fwd = V3(fwd).normalized(); fwd = (fwd - d * fwd.dot(d)).normalized(); side = d.cross(fwd).normalized()
    nu, nv = 6, 5
    top, base = [], []
    for i in range(nu):
        u = i / (nu - 1) * 2 - 1
        for j in range(nv):
            v = j / (nv - 1) * 2 - 1
            uu, vv = u * math.sqrt(1 - .28 * v * v), v * math.sqrt(1 - .28 * u * u)
            q = V3(p) + fwd * uu * length / 2 + side * vv * width / 2
            s, n = hand.surf(q, d)
            dome = max(0, 1 - max(abs(u), abs(v)) ** 4)
            top.append(s + d * (lift + thick * (.35 + .65 * dome)))
            base.append(s - d * .0012)
    V = top + base; F = []; k = nu * nv
    for i in range(nu - 1):
        for j in range(nv - 1):
            a = i * nv + j
            F.append((a, a + nv, a + nv + 1, a + 1)); F.append((k + a + 1, k + a + nv + 1, k + a + nv, k + a))
    edge = [(i * nv) for i in range(nu)] + [(nu - 1) * nv + j for j in range(1, nv)] + [i * nv + nv - 1 for i in range(nu - 2, -1, -1)] + [j for j in range(nv - 2, 0, -1)]
    for a, b in zip(edge, edge[1:] + edge[:1]): F.append((a, b, k + b, k + a))
    mesh('pad', V, F, m)


def forearm(wrist, direction, bend, seed, dorsal_hint):
    """Handschuhstulpe, Gurt und Aermel. Liefert Querschnitt-Funktion."""
    W0, d0 = V3(wrist), V3(direction).normalized(); bend = V3(bend)
    up = V3((0, 0, 1)); side = d0.cross(up).normalized(); up = side.cross(d0).normalized()

    def path(t): return W0 + d0 * t + bend * (max(0, t) / .45) ** 2

    def rad(t):
        keys = [(-.02, .0285, .022), (.02, .0300, .0232), (.06, .0345, .0280), (.14, .0440, .0390), (.24, .0520, .0480), (.34, .0540, .0520), (.46, .0580, .0560)]
        for (a, w1, h1), (b, w2, h2) in zip(keys, keys[1:]):
            if t <= b:
                f = max(0, (t - a) / (b - a)); return w1 + (w2 - w1) * f, h1 + (h2 - h1) * f
        return keys[-1][1:]

    def ring_at(t, grow, k, wrink=0.0):
        c = path(t); w, h = rad(t); pts = []
        for i in range(k):
            a = 2 * math.pi * i / k
            g = 1 + grow / w
            if wrink:
                fold = max(0, math.sin(t * 118 + 2.2 * math.sin(a + seed) + 1.4 * math.sin(a * 3 + t * 40))) ** 3   # scharfe Stauchfalten
                wave = fold * 1.5 - .45 + noise.noise(V3((math.cos(a) * 1.7 + seed, math.sin(a) * 1.7, t * 34))) * 1.2
                g *= 1 + wrink * wave
            pts.append(c + side * math.cos(a) * w * g + up * math.sin(a) * h * g)
        return pts

    def band(ts, grows, m, k=28, wrink=0.0, cap=True):
        rings = [ring_at(t, g, k, wrink) for t, g in zip(ts, grows)]
        loft(rings, m, cap=cap)

    # Stulpe
    band([-.012, .008, .024, .042, .060, .068], [.0, .0004, .0006, .0008, .0006, -.001], 'fabric_dark')
    # Klettgurt mit Lasche
    band([.012, .014, .030, .032], [.0006, .0028, .0028, .0006], 'leather', cap=False)
    for g in (.016, .028):
        sweep(ring_at(g, .0031, 24), .0006, 'fabric_dark', 3, True)
    # Aermelbuendchen (umgeschlagen) und Aermel
    band([.052, .056, .063, .070, .073, .078, .088, .092], [.001, .0055, .0064, .0042, .0062, .0066, .0050, .001], 'camo', k=30, wrink=.012, cap=False)
    ts = [.086 + i * .0115 for i in range(33)]
    band(ts, [.001 + .0022 * min(1, i / 5) for i in range(33)], 'camo', k=24, wrink=.068)

    def surf(t, ang, lift=0.0):
        c = path(t); w, h = rad(t); v = side * math.cos(ang) * w + up * math.sin(ang) * h
        return c + v * (1 + lift / v.length)

    dh = V3(dorsal_hint).normalized(); ang = math.atan2(dh.dot(up), dh.dot(side))
    # Naht am Aermel
    sweep([surf(.095 + i * .025, ang + .55, .0058 if i else .008) for i in range(15)], .0013, 'camo', 3)
    sweep([surf(.095 + i * .025, ang - 1.9, .006) for i in range(15)], .0011, 'camo', 3)
    return surf, ang, path, d0, side, up


def hand_R():
    group('arm_R')
    fingers = {
        'index':  [(.0285, .006, .028), (.0272, .045, .0325), (.0185, .0648, .029), (.0035, .0615, .0262)],
        'middle': [(.0295, .013, .006), (.0145, .0355, .0035), (-.0090, .0345, .0005), (-.0245, .0200, -.001)],
        'ring':   [(.0285, .010, -.0155), (.0135, .0310, -.0185), (-.0090, .0300, -.021), (-.0235, .0165, -.022)],
        'little': [(.0260, .003, -.0355), (.0125, .0240, -.0385), (-.0070, .0235, -.0405), (-.0200, .0120, -.0415)],
    }
    radii = {'index': [.0112, .0100, .0091, .0082], 'middle': [.0114, .0103, .0094, .0084], 'ring': [.0110, .0100, .0091, .0082], 'little': [.0100, .0090, .0082, .0075]}
    thumb = [(.0140, -.0420, .022), (-.0070, -.0405, .0400), (-.0245, -.0120, .0425), (-.0265, .0185, .0435)]
    W = V3((.0410, -.0680, -.0060))
    seg = []
    for k, j in fingers.items(): seg += finger(j, radii[k])
    seg += finger(thumb, [.0165, .0128, .0108, .0090])
    mcp = [V3(fingers[k][0]) for k in ('index', 'middle', 'ring', 'little')]
    for i, p in enumerate(mcp):
        root = W + V3((-.006, .006, (.014, .005, -.006, -.016)[i]))
        seg.append((root, p, .0185, .0122))
        seg.append((root.lerp(p, .55) + V3((-.004, 0, 0)), p, .0135, .0105))
    for a, b in zip(mcp, mcp[1:]): seg.append((a, b, .0098, .0098))
    seg += [(W + V3((-.010, .008, .012)), thumb[1], .0200, .0130), (thumb[0], thumb[1], .0170, .0135),
            (thumb[1], mcp[0], .0100, .0098), (W + V3((-.008, .006, -.014)), mcp[3], .0170, .0100),
            (W, W + V3((-.012, .022, .004)), .0270, .0220), (W, W + V3((.006, -.022, -.008)), .0265, .0255),
            ((.0175, -.035, .016), (.0240, -.012, .012), .0140, .0140)]
    o = glove_mesh(seg, 4750, 'glove_R')

    def axis(p): return V3((0, -.004 + p.z * .18, max(-.030, min(.022, p.z))))
    finish_hand(o, axis, fingers, radii, thumb, W)
    return W, o


def hand_L():
    group('arm_L')
    ys = {'index': .0335, 'middle': .0112, 'ring': -.0110, 'little': -.0322}
    fingers, radii = {}, {}
    for k, y in ys.items():
        sh = -.003 if k == 'little' else 0
        fingers[k] = [(.0100, y * .93, -.0170 + sh * .3), (.0330 + sh, y, -.0035), (.0362 + sh, y + .002, .0205), (.0292 + sh * 2, y + .004, .0385 + sh * 2)]
    radii = {'index': [.0112, .0100, .0091, .0082], 'middle': [.0114, .0103, .0094, .0084], 'ring': [.0110, .0100, .0091, .0082], 'little': [.0100, .0090, .0082, .0075]}
    thumb = [(-.0315, -.0185, -.0180), (-.0385, .0140, .0015), (-.0378, .0400, .0105), (-.0348, .0610, .0150)]
    W = V3((-.0500, -.0360, -.0360))
    seg = []
    for k, j in fingers.items(): seg += finger(j, radii[k])
    seg += finger(thumb, [.0175, .0132, .0110, .0090])
    mcp = [V3(fingers[k][0]) for k in ('index', 'middle', 'ring', 'little')]
    for i, p in enumerate(mcp):
        root = W + V3((.010, (.014, .006, -.004, -.012)[i], .004))
        seg.append((root, p, .0180, .0122))
        seg.append((root.lerp(p, .5) + V3((0, 0, -.002)), p, .0140, .0112))
    for a, b in zip(mcp, mcp[1:]): seg.append((a, b, .0105, .0105))
    seg += [(W + V3((.010, .010, .006)), thumb[1], .0200, .0135), (thumb[1], mcp[0], .0115, .0105),
            (W, W + V3((.022, .014, .012)), .0270, .0200), (W, W + V3((-.016, -.020, -.008)), .0265, .0260),
            ((-.022, -.004, -.0175), (.004, .006, -.0165), .0165, .0155), ((-.020, -.022, -.022), (.004, -.022, -.018), .0150, .0130)]
    o = glove_mesh(seg, 4750, 'glove_L')

    def axis(p): return V3((0, p.y, .026))
    finish_hand(o, axis, fingers, radii, thumb, W)
    return W, o


def finish_hand(o, axis, fingers, radii, thumb, W):
    h = Hand(o, axis)
    # Material je Flaeche: Innenseite und Kuppen Leder, Ruecken Gewebe
    me = o.data; me.materials.clear()
    for n in ('fabric_dark', 'leather', 'rubber'): me.materials.append(L.mat(n))
    tips = [(V3(j[2]).lerp(V3(j[3]), .45), V3(j[3])) for j in list(fingers.values()) + [thumb]]
    bm = bmesh.new(); bm.from_mesh(me)          # saubere Kante fuer die Fingerkuppen
    for a, b in tips:
        near_f = [f for f in bm.faces if (f.calc_center_median() - b).length < .016]
        geom = list({e for f in near_f for e in f.edges}) + list({v for f in near_f for v in f.verts}) + near_f
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=a, plane_no=(b - a).normalized())
    bm.to_mesh(me); bm.free()
    bones = [(V3(j[i]), V3(j[i + 1])) for j in list(fingers.values()) + [thumb] for i in range(3)]
    bones += [(W, V3(j[0])) for j in fingers.values()]
    for p in me.polygons:
        c = p.center
        def near(seg):
            a, b = seg; t = max(0, min(1, (c - a).dot(b - a) / (b - a).length_squared)); return a.lerp(b, t)
        q = min((near(sg) for sg in bones), key=lambda v: (v - c).length)
        inward = (axis(q) - q).normalized()
        palm = (c - q).length > .004 and (c - q).normalized().dot(inward) > .62
        p.material_index = 1 if palm else 0
    nb = [[] for _ in me.polygons]; ek = {}
    for p in me.polygons:
        for e in p.edge_keys: ek.setdefault(e, []).append(p.index)
    for f in ek.values():
        for a in f: nb[a] += [b for b in f if b != a]
    idx = [p.material_index for p in me.polygons]
    for _ in range(4):   # Mehrheitsfilter: glatte Materialgrenzen
        idx = [max(set(v), key=lambda m: (v.count(m), m == idx[i])) for i, v in ((i, [idx[b] for b in nb[i]] + [idx[i]]) for i in range(len(idx)))]
    for p in me.polygons:
        c = p.center
        if any((c - b).length < .0135 and (c - a).dot(b - a) > 0 for a, b in tips): idx[p.index] = 2
    me.polygons.foreach_set('material_index', idx)
    reg(o)
    # Naehte entlang der Finger (Ruecken und Seiten), Gelenkpolster
    for k, j in list(fingers.items()) + [('thumb', thumb)]:
        J = [V3(p) for p in j]
        for side_sign in (-1, 1):
            pts = []
            for i, p in enumerate(J):
                d = (J[min(i + 1, 3)] - J[max(i - 1, 0)]).normalized()
                out = h.out(p); out = (out - d * out.dot(d)).normalized(); lat = d.cross(out)
                pts.append(p + (out * .55 + lat * side_sign * .83).normalized() * .008)
            pts[-1] = J[2].lerp(J[3], .08)
            seam(h, pts[0:], None, m='leather', r=.0007)
        # Quernaht vor der Kuppe (nur auf dem Ruecken)
        a, b = J[2], J[3]; d = (b - a).normalized(); c = a.lerp(b, .12)
        out = h.out(c); out = (out - d * out.dot(d)).normalized(); lat = d.cross(out)
        seam(h, [c + (out * math.cos(t) + lat * math.sin(t)) * .0095 for t in (-1.1, -.55, 0, .55, 1.1)], m='fabric_dark', r=.0007, steps=2)
        if k != 'thumb':
            pad(h, J[0].lerp(J[1], .58), J[1] - J[0], .017, .0125, .0028)
            pad(h, J[1].lerp(J[2], .55), J[2] - J[1], .011, .0105, .0020, 'fabric_dark')
    # Knoechelschutz: Traegerband plus vier harte Schalen
    mc = [V3(fingers[k][0]) for k in ('index', 'middle', 'ring', 'little')]
    for i, k in enumerate(('index', 'middle', 'ring', 'little')):
        J = [V3(p) for p in fingers[k]]
        pad(h, J[0], J[1] - J[0], .0215, .0185 if i < 3 else .0165, .0052, 'polymer', lift=.0006)
        pad(h, J[0], J[1] - J[0], .0275, .0225, .0016, 'rubber')
    # drei Ziernaehte auf dem Handruecken
    for i in (0, 1, 2):
        a = mc[i].lerp(mc[i + 1], .5); b = W.lerp(a, .25)
        seam(h, [a.lerp(b, .22), b], None, m='leather', r=.0008)


def watch(surf, ang):
    """Feldarmbanduhr (fiktiv) am linken Handgelenk."""
    t = .046; c = surf(t, ang, .0095); n = (surf(t, ang, .02) - c).normalized()
    q = n.to_track_quat('Z', 'Y'); rot = [math.degrees(a) for a in q.to_euler()]
    C(.0215, .0095, c, 'gunmetal', axis='Z', n=28, b=.0018, rot=rot)
    C(.0172, .002, c + n * .0052, 'glass', axis='Z', n=28, b=.0005, rot=rot)
    ringpts = [c + n * .0056 + q @ V3((math.cos(a) * .0188, math.sin(a) * .0188, 0)) for a in [i * math.pi / 14 for i in range(28)]]
    sweep(ringpts, .0012, 'metal', 5, True)
    for i in range(12):
        a = i * math.pi / 6
        S(.0009, c + n * .0062 + q @ V3((math.cos(a) * .0135, math.sin(a) * .0135, 0)), 'brass', n=8)
    for a, ln in ((.6, .012), (2.4, .0085)):
        sweep([c + n * .0066, c + n * .0066 + q @ V3((math.cos(a) * ln, math.sin(a) * ln, 0))], .0006, 'light', 4)
    for a in (-.35, .35):
        S(.0028, c + q @ V3((math.cos(a) * .0225, math.sin(a) * .0225, 0)), 'metal', n=10)
    sweep([surf(t, ang + i * math.pi / 12, .0062) for i in range(24)], .0042, 'rubber', 6, True)


def arms():
    hand_R()
    W = V3((.0410, -.0680, -.0060))
    surf, ang, path, d, side, up = forearm(W + V3((.002, -.004, -.001)), (.34, -.86, -.38), (.030, .0, -.050), 1.3, (.7, 0, .7))
    pad_on_sleeve(surf, ang - .15)
    hand_L()
    W = V3((-.0500, -.0360, -.0360))
    surf, ang, path, d, side, up = forearm(W + V3((-.003, -.004, -.002)), (-.52, -.76, -.40), (-.030, .0, -.050), 4.7, (-.5, 0, .85))
    watch(surf, ang)
    pad_on_sleeve(surf, ang + .2, t0=.20)


def pad_on_sleeve(surf, ang, t0=.17):
    """Aufgesetzte Aermeltasche mit Klappe und Knoepfen."""
    def sheet(a0, a1, t_a, t_b, lift, m):
        nu, nv = 9, 7
        V = [surf(t_a + (t_b - t_a) * i / (nu - 1), ang + a0 + (a1 - a0) * j / (nv - 1), lift if 0 < i < nu - 1 and 0 < j < nv - 1 else -.001) for i in range(nu) for j in range(nv)]
        F = [(i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv - 1)]
        mesh('pocket', V, F, m)
    sheet(-.75, .75, t0, t0 + .085, .0095, 'camo')
    sheet(-.82, .82, t0 - .012, t0 + .016, .0122, 'camo')
    sweep([surf(t0 + .074, ang - .55 + i * .11, .0102) for i in range(11)], .0007, 'fabric_dark', 3)
    sweep([surf(t0 + .010, ang - .6 + i * .12, .0128) for i in range(11)], .0007, 'fabric_dark', 3)
    for a in (-.45, .45):
        S(.0042, surf(t0 + .006, ang + a, .0128), 'polymer', scale=(1, 1, .6), n=10)


MODELS = {'fp_arms': arms}
