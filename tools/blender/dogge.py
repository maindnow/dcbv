"""Dogge: leichter Kettenpanzer (eigener Entwurf). Aufruf: dogge.py [ansicht ...] [export]"""
from fz_teile import *
from fz_teile import _soft_layer

TX = 1.33                                   # Kettenmitte
WZ, WR = .41, .34                           # Laufrollen
WY = [-1.75 + .70 * i for i in range(6)]
IDLER, SPROCKET, IR, SR = (2.40, .70), (-2.42, .70), .29, .30
ROLLERS = (-1.05, 0.0, 1.05)
RING = V((0, -.25, 1.50)); PIVOT = V((0, .66, 1.88))
HATCH = (-.55, 1.30); CUP = V((.48, -.55, 2.20))

def revolve(c, s, prof, m, n=22, sharp=38, out=None):
    """Drehkoerper um die X-Achse bei c; prof: (radius, x nach aussen)."""
    c = V(c); bm = bmesh.new()
    R = [[bm.verts.new(c + V((s * x, math.cos(a) * r, math.sin(a) * r))) for a in [2 * math.pi * i / n for i in range(n)]] for r, x in prof]
    for a, b in zip(R, R[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    o = finish(bm, 'rev', m, sharp=sharp, soft=1)
    return orient(o, out) if out else o

# ---------------------------------------------------------------- Laufwerk
def road_wheel(s):
    """Doppelscheibenrolle in Knotenkoordinaten, Aussenseite s."""
    o = (0, 0, 0)
    for x0 in (-.135, .065):
        revolve(o, s, [(.275, x0), (.322, x0), (.34, x0 + .018), (.34, x0 + .052), (.322, x0 + .07), (.275, x0 + .07)], 'rubber', 18, 50, away_from_ring(o, .30, s * (x0 + .035)))
    revolve(o, s, [(.11, -.10), (.28, -.11), (.28, -.07), (.10, -.04)], 'paint', 10, out=away_from_ring(o, .19, -s * .08))
    revolve(o, s, [(.285, .075), (.285, .14), (.255, .14), (.235, .105), (.13, .085), (.115, .15), (.085, .175), (.001, .18)], 'paint', 16, out=disc_or_cyl(o, s, lambda r: 1 if r > .27 or r < .14 else -1))
    for i in range(6):
        a = 2 * math.pi * i / 6
        c, sn = math.cos(a), math.sin(a)
        # Versteifungsrippe und Erleichterungsloch
        poly_solid([V((s * x, c * r - sn * w, sn * r + c * w)) for x, r, w in ((.085, .12, -.018), (.10, .25, -.012), (.10, .25, .012), (.085, .12, .018))],
                   [V((s * x, c * r - sn * w, sn * r + c * w)) for x, r, w in ((.13, .12, -.012), (.125, .245, -.008), (.125, .245, .008), (.13, .12, .012))], 'paint', 0)
        a2 = a + math.pi / 6
        revolve((0, math.cos(a2) * .19, math.sin(a2) * .19), s, [(.038, .10), (.001, .106)], 'rubber', 6, out=lambda p, n: V((s, 0, 0)))
        bolt((s * .172, math.cos(a2) * .065, math.sin(a2) * .065), (s, 0, 0), .014, .016, 'paint')
    bolt((s * .178, 0, 0), (s, 0, 0), .032, .022, 'paint')

def sprocket(side):
    y, z = SPROCKET
    for dx in (-.155, .155):
        pts = []
        N = 13
        for i in range(N):
            for k, r in ((0, .245), (.18, .315), (.38, .315), (.56, .245)):
                a = 2 * math.pi * (i + k) / N; pts.append((y + math.cos(a) * r, z + math.sin(a) * r))
        poly_solid([(side * TX + dx - .0225, *p) for p in pts], [(side * TX + dx + .0225, *p) for p in pts], 'metal', 0)
    revolve((side * TX, y, z), side, [(.001, -.24), (.13, -.23), (.19, -.14), (.19, .14), (.21, .185), (.16, .20), (.10, .23), (.001, .24)], 'paint', 18)
    for i in range(8):
        a = 2 * math.pi * i / 8; bolt((side * (TX + .196), y + math.cos(a) * .155, z + math.sin(a) * .155), (side, 0, 0), .016, .018)

def idler(side):
    y, z = IDLER; c = (side * TX, y, z)
    for x0 in (-.135, .065):
        revolve(c, side, [(.23, x0), (.29, x0), (.29, x0 + .07), (.23, x0 + .07)], 'metal', 20, 40, away_from_ring(c, .25, side * (x0 + .035)))
    revolve(c, side, [(.001, -.13), (.09, -.12), (.236, -.10), (.236, .132), (.21, .14), (.11, .095), (.09, .15), (.001, .16)], 'paint', 20)
    for i in range(5):
        a = 2 * math.pi * i / 5 + .3
        revolve((c[0], y + math.cos(a) * .15, z + math.sin(a) * .15), side, [(.035, .112), (.026, .119), (.001, .117)], 'interior', 8)

def suspension(side):
    for y in WY:
        # Schwingarm zur Wanne
        a, b = V((side * 1.09, y, WZ)), V((side * 1.09, y + .30, WZ + .20))
        rod(b, a, .055, 'gunmetal', 8, .045)
        rod((side * 1.04, y + .30, WZ + .20), (side * 1.14, y + .30, WZ + .20), .085, 'gunmetal', 10)
        rod((side * 1.07, y, WZ), (side * 1.25, y, WZ), .045, 'metal', 8)
    for i in (0, 1, 4, 5):
        y = WY[i]
        rod((side * 1.09, y - .02, WZ + .06), (side * 1.09, y - .24, .90), .030, 'metal', 8)
        rod((side * 1.09, y - .12, WZ + .33), (side * 1.09, y - .24, .90), .044, 'gunmetal', 8)
    for y in ROLLERS:
        revolve((side * TX, y, .895), side, [(.001, -.15), (.085, -.15), (.095, -.13), (.095, .13), (.085, .15), (.04, .16), (.001, .165)], 'rubber', 12)
        rod((side * 1.04, y, .895), (side * 1.20, y, .895), .04, 'gunmetal', 8)
    rod((side * 1.04, IDLER[0], IDLER[1]), (side * 1.22, IDLER[0], IDLER[1]), .08, 'gunmetal', 10)
    rod((side * 1.03, SPROCKET[0], SPROCKET[1]), (side * 1.12, SPROCKET[0], SPROCKET[1]), .24, 'paint', 16)

def track_path(n_off=0.0):
    """Geschlossene Bahn der Kettenmitte in (y,z): konvexe Huelle aller Raeder, oben mit Durchhang."""
    circles = [(WY[0], WZ, WR + .022), (WY[-1], WZ, WR + .022), (*IDLER, IR + .025), (*SPROCKET, SR + .025)]
    pts = [(cy + math.cos(a) * r, cz + math.sin(a) * r) for cy, cz, r in circles for a in [2 * math.pi * i / 48 for i in range(48)]]
    pts = sorted(set(pts))
    def half(seq):
        h = []
        for p in seq:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0: h.pop()
            h.append(p)
        return h[:-1]
    hull = half(pts) + half(pts[::-1])
    out = []
    for a, b in zip(hull, hull[1:] + hull[:1]):
        k = max(1, int(math.dist(a, b) / .04))
        for i in range(k):
            y, z = a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k
            if z > .95 and ROLLERS[0] - 1.2 < y < ROLLERS[-1] + 1.2:
                sup = [SPROCKET[0], *ROLLERS, IDLER[0]]
                for u, v in zip(sup, sup[1:]):
                    if u <= y <= v:
                        t = (y - u) / (v - u); line = 1.015 - .006
                        zr = z if u in (SPROCKET[0],) or v == IDLER[0] else 1.010
                        if u == SPROCKET[0]: zr = z + (1.010 - z) * t
                        elif v == IDLER[0]: zr = 1.010 + (z - 1.010) * t
                        z = zr - .022 * math.sin(math.pi * t)
            out.append((y, z))
    return out

def link_parts():
    """Ein Kettenglied lokal: x = Breite, y = Laufrichtung, z = nach aussen. Liste (8 Ecken)."""
    def hexa(x0, x1, y0, y1, z0, z1, ix=0, iy=0):
        return [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0 + ix, y0 + iy, z1), (x1 - ix, y0 + iy, z1), (x1 - ix, y1 - iy, z1), (x0 + ix, y1 - iy, z1)]
    out = [hexa(-.215, .215, -.064, .064, -.018, .022, .008, .012)]
    for s in (-1, 1):
        # Pfeilstollen
        g = hexa(min(.012 * s, .205 * s), max(.012 * s, .205 * s), -.022, .022, .020, .045, 0, .010)
        out.append([(x, y + (abs(x) - .11) * .22, z) for x, y, z in g])
        out.append(hexa(min(s * .075, s * .175), max(s * .075, s * .175), -.045, .045, -.030, -.016, .0, .006))
    out.append(hexa(-.022, .022, -.035, .035, -.095, -.018, .012, .022))
    return out

def connector(x0, x1, y):
    r = .030
    ring = [(y + math.cos(a) * r, math.sin(a) * r) for a in [math.pi / 3 * i for i in range(6)]]
    return [(x0, *p) for p in ring], [(x1, *p) for p in ring]

def add_link(bm, M):
    F = ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
    for i, h in enumerate(link_parts()):
        v = [bm.verts.new(M @ V(p)) for p in h]
        for j, f in enumerate(F):
            if i > 0 and j == (0 if h[4][2] > .02 else 1): continue   # Ansatzflaeche liegt im Glied
            bm.faces.new([v[k] for k in f])
    for x0, x1 in ((-.245, -.205), (.205, .245)):
        a, b = connector(x0, x1, .078)
        A = [bm.verts.new(M @ V(p)) for p in a]; B = [bm.verts.new(M @ V(p)) for p in b]
        bm.faces.new(A); bm.faces.new(list(reversed(B)))
        for i in range(6): bm.faces.new((A[i], B[i], B[(i + 1) % 6], A[(i + 1) % 6]))

def link_matrix(p, t):
    t = V((0, t[0], t[1])).normalized(); n = V((0, t.z, -t.y)); X = V((-1, 0, 0))
    M = Matrix((X, t, n)).transposed().to_4x4(); M.translation = V(p)
    return M

def track(side, pitch=.156):
    path = track_path(); seg = [math.dist(a, b) for a, b in zip(path, path[1:] + path[:1])]; total = sum(seg)
    n = round(total / pitch); step = total / n; bm = bmesh.new()
    def at(d):
        d %= total
        for i, l in enumerate(seg):
            if d <= l:
                a, b = path[i], path[(i + 1) % len(path)]; k = d / l if l else 0
                return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
            d -= l
        return path[0]
    for i in range(n):
        a, b = at(i * step - step * .35), at(i * step + step * .35); c = at(i * step)
        add_link(bm, link_matrix((side * TX, c[0], c[1]), (b[0] - a[0], b[1] - a[1])))
    o = finish(bm, 'kette', 'track')
    for f in o.data.polygons: f.use_smooth = False
    print('KETTE', n, 'Glieder, Teilung %.4f m, Laenge %.3f m' % (step, total))

# ---------------------------------------------------------------- Wanne
def hull():
    lower = L.prism([(-2.56, .44), (2.22, .44), (2.80, .88), (2.70, 1.07), (-2.74, 1.07), (-2.80, .84)], 2.06, m='paint', bevel=.025)
    _soft_layer(lower.data, 0)
    def ring(y, w, wt, zt, zb=1.04, zm=1.28):
        return [(-w, y, zb), (-w, y, min(zm, zt - .04)), (-wt, y, zt), (wt, y, zt), (w, y, min(zm, zt - .04)), (w, y, zb)]
    upper = sections([ring(-2.78, 1.50, 1.36, 1.44, 1.08), ring(-2.55, 1.56, 1.42, 1.50), ring(1.70, 1.56, 1.42, 1.50),
                      ring(2.28, 1.34, 1.20, 1.34, 1.02, 1.20), ring(2.86, 1.02, .92, 1.10, .98, 1.05)], 'paint', .022, 1, 14)
    # Fahrerluke ausschneiden
    for o in (lower, upper):
        c = L.cyl(.30, 1.4, (HATCH[0], HATCH[1], 1.30), 'paint', n=20, bevel=0)
        L.cut(o, c); o.data.set_sharp_from_angle(angle=math.radians(14)); _soft_layer(o.data, 0)

def driver_compartment():
    hx, hy = HATCH
    def shell(z0, z1, r, m):
        bm = bmesh.new(); A = []; B = []
        for i in range(20):
            a = 2 * math.pi * i / 20
            A.append(bm.verts.new((hx + math.cos(a) * r, hy + math.sin(a) * r, z0))); B.append(bm.verts.new((hx + math.cos(a) * r, hy + math.sin(a) * r, z1)))
        for i in range(20): bm.faces.new((A[i], B[i], B[(i + 1) % 20], A[(i + 1) % 20]))
        bm.faces.new(A)
        o = finish(bm, 'shell', m, sharp=40, soft=1); o.data.flip_normals()
    shell(.56, 1.47, .297, 'interior')
    # Sitz
    box((.34, .32, .07), (hx, hy - .04, .96), 'fabric_dark', bevel=.025)
    box((.34, .07, .34), (hx, hy - .22, 1.16), 'fabric_dark', rot=(8, 0, 0), bevel=.025)
    rod((hx, hy - .04, .56), (hx, hy - .04, .93), .05, 'gunmetal', 8)
    # Lenkhebel
    for s in (-1, 1):
        pipe([(hx + s * .13, hy + .22, .62), (hx + s * .14, hy + .17, 1.02), (hx + s * .12, hy + .09, 1.16)], .018, 'metal', 8, .06)
        rod((hx + s * .12, hy + .10, 1.13), (hx + s * .11, hy + .06, 1.20), .028, 'polymer', 8)
        box((.09, .14, .02), (hx + s * .09, hy + .18, .62), 'metal', rot=(20, 0, 0))
    # Instrumentenbrett
    box((.36, .06, .16), (hx, hy + .25, 1.23), 'gunmetal', rot=(-18, 0, 0), bevel=.012)
    for i, x in enumerate((-.11, 0, .11)):
        cyl(.038, .02, (hx + x, hy + .215, 1.245), 'metal', 'Y', n=12); cyl(.030, .006, (hx + x, hy + .202, 1.245), 'glass', 'Y', n=12)
        rod((hx + x, hy + .197, 1.245), (hx + x + .018, hy + .197, 1.262), .004, 'warn', 4)
        cyl(.012, .02, (hx + x, hy + .215, 1.175), 'light_red' if i == 0 else 'warn', 'Y', n=8)
    # Funkgeraet / Kassettenradio
    box((.07, .22, .12), (hx - .245, hy + .02, 1.27), 'paint_dark', bevel=.012)
    for i, dy in enumerate((-.07, -.02)): cyl(.016, .02, (hx - .20, hy + .02 + dy, 1.29), 'metal', 'X', n=8)
    box((.006, .09, .03), (hx - .208, hy + .07, 1.29), 'light')
    box((.006, .12, .016), (hx - .208, hy + .02, 1.245), 'polymer')

def hatches_front():
    hx, hy = HATCH
    torus((hx, hy, 1.515), .325, .028, 'Z', 'paint', 24, 6)
    # aufgeklappter Lukendeckel nach links
    hinge((hx - .36, hy - .14, 1.53), (hx - .36, hy + .14, 1.53), .024)
    c = V((hx - .47, hy, 1.66)); ax = V((.80, 0, .60)).normalized()
    rod(c - ax * .025, c + ax * .025, .31, 'paint', 20)
    rod(c - ax * .045, c - ax * .02, .22, 'paint', 16)
    torus_dir = [c + ax * .03 + V((-ax.z * math.cos(a), math.sin(a), ax.x * math.cos(a))) * .22 for a in [2 * math.pi * i / 16 for i in range(16)]]
    pipe(torus_dir, .014, 'rubber', 4, 0, closed=True)
    pipe([c + ax * .03 + V((0, -.08, -.03)), c + ax * .08 + V((0, -.08, -.03)), c + ax * .08 + V((0, .08, -.03)), c + ax * .03 + V((0, .08, -.03))], .012, 'metal', 6, .02)
    # Winkelspiegel
    for ang in (-48, 0, 48):
        a = math.radians(ang); R = .42
        p = V((hx - math.sin(a) * R * -1, hy + math.cos(a) * R, 1.535))
        box((.14, .08, .065), p, 'paint', rot=(0, 0, -ang), bevel=.014, taper=(.8, .65))
        out = V((math.sin(a), math.cos(a), 0))
        box((.11, .012, .032), p + out * .047 + V((0, 0, .006)), 'glass', rot=(0, 0, -ang))
        box((.11, .012, .026), p - out * .047 + V((0, 0, .012)), 'glass', rot=(0, 0, -ang))
        box((.12, .05, .012), p + V((0, 0, .036)), 'gunmetal', rot=(0, 0, -ang))

def engine_deck():
    z = 1.505
    # Lueftungsgitter
    for x0 in (-1.02, .12):
        x1 = x0 + .90
        box((.90, .62, .012), ((x0 + x1) / 2, -2.15, z - .002), 'interior', bevel=0)
        for i in range(9):
            box((.84, .026, .022), ((x0 + x1) / 2, -2.42 + i * .068, z + .016), 'paint', rot=(28, 0, 0), bevel=0)
        for x in (x0, (x0 + x1) / 2, x1):
            box((.045, .66, .045), (x, -2.15, z + .012), 'paint', bevel=.012)
        for y in (-2.47, -1.83):
            box((.95, .045, .045), ((x0 + x1) / 2, y, z + .012), 'paint', bevel=.012)
            bolt_row((x0 + .05, y, z + .035), (x1 - .05, y, z + .035), 4, r=.012)
    # Wartungsklappen
    for x, w in ((-.55, .8), (.55, .8)):
        box((w, .50, .022), (x, -1.45, z + .008), 'paint', bevel=.008)
        hinge((x - .25, -1.19, z + .022), (x - .10, -1.19, z + .022), .016); hinge((x + .10, -1.19, z + .022), (x + .25, -1.19, z + .022), .016)
        pipe([(x - .12, -1.60, z + .015), (x - .12, -1.60, z + .065), (x + .12, -1.60, z + .065), (x + .12, -1.60, z + .015)], .012, 'metal', 6, .02)
        for dx in (-.35, .35):
            for dy in (-.20, .20): bolt((x + dx, -1.45 + dy, z + .02), (0, 0, 1), .014)
    cyl(.09, .05, (0, -1.45, z + .02), 'gunmetal', n=14); box((.03, .12, .02), (0, -1.45, z + .055), 'metal')

def rear():
    # Heckplatte: Abschleppkupplung, Oesen, Leuchten, Auspuff
    box((.30, .12, .20), (0, -2.80, .80), 'gunmetal', bevel=.03)
    torus((0, -2.89, .80), .065, .022, 'X', 'metal', 14, 6)
    for x in (-.80, .80):
        box((.10, .08, .18), (x, -2.80, .74), 'paint', bevel=.02); torus((x, -2.86, .72), .062, .018, 'X', 'metal', 12, 5)
    for s in (-1, 1):
        box((.20, .06, .10), (s * 1.30, -2.79, 1.22), 'paint_dark', bevel=.014)
        box((.12, .014, .05), (s * 1.31, -2.825, 1.22), 'light_red')
        # Auspufftoepfe mit Hitzeschild
        x = s * .80
        rod((x - .32, -2.86, 1.25), (x + .32, -2.86, 1.25), .115, 'gunmetal', 12)
        for dx in (-.24, 0, .24): torus((x + dx, -2.86, 1.25), .118, .010, 'X', 'metal', 14, 4)
        for k in range(5):
            a = math.radians(95 + k * 22)
            rod((x - .28, -2.86 + math.cos(a) * .15, 1.25 + math.sin(a) * .15), (x + .28, -2.86 + math.cos(a) * .15, 1.25 + math.sin(a) * .15), .012, 'metal', 4)
    pipe([(-1.10, -2.84, 1.25), (-1.20, -2.86, 1.25), (-1.22, -2.96, 1.24)], .065, 'gunmetal', 10, .07, 3)
    torus((-1.22, -2.96, 1.24), .068, .010, 'Y', 'metal', 12, 4); cyl(.052, .006, (-1.22, -2.962, 1.24), 'polymer', 'Y', n=10)
    bolt_row((-1.3, -2.79, 1.12), (1.3, -2.79, 1.12), 12, (0, -1, 0), .014)
    jerrycan((0, -2.87, 1.22), 'paint_dark', 90)
    pipe([(-.19, -2.77, 1.1), (-.19, -2.97, 1.12), (.19, -2.97, 1.12), (.19, -2.77, 1.1)], .012, 'gunmetal', 5, .03)

def glacis_z(y):
    pts = ((1.70, 1.50), (2.28, 1.34), (2.86, 1.10))
    for (a, b), (c, d) in zip(pts, pts[1:]):
        if y <= c: return b + (d - b) * (y - a) / (c - a)
    return 1.10

def front():
    # Ersatzglieder auf der Bugplatte
    bm = bmesh.new()
    y0 = 2.56; slope = V((0, .58, -.24)).normalized(); nr = V((0, .38, .92)).normalized()
    for i in range(3):
        c = V((.22 + i * .165, y0, glacis_z(y0) + .033))
        M = Matrix((V((0, 1, -.414)).normalized(), V((1, 0, 0)), nr)).transposed().to_4x4(); M.translation = c
        add_link(bm, M)
    o = finish(bm, 'ersatz', 'track')
    for f in o.data.polygons: f.use_smooth = False
    box((.56, .05, .03), (.385, 2.69, glacis_z(2.69) + .03), 'gunmetal', rot=(-22, 0, 0))
    # Schwallblech
    for s in (-1, 1):
        plate([(s * .06, 2.12, glacis_z(2.12)), (s * 1.12, 1.95, glacis_z(1.95)), (s * 1.12, 1.98, glacis_z(1.95) + .09), (s * .06, 2.16, glacis_z(2.12) + .09)], .022, 'paint', .008)
    # Abschleposen und Haken am Bug
    for s in (-1, 1):
        box((.09, .14, .16), (s * .74, 2.79, .84), 'paint', rot=(-30, 0, 0), bevel=.022)
        torus((s * .74, 2.89, .80), .062, .020, 'X', 'metal', 12, 5)
        # Scheinwerfer mit Schutzbuegel
        x = s * .95; y = 2.50; z = glacis_z(2.50) + .12
        box((.10, .08, .09), (x, y - .03, z - .085), 'paint', bevel=.016)
        cyl(.078, .11, (x, y, z), 'paint', 'Y', n=16, bevel=.012)
        torus((x, y + .058, z), .066, .010, 'Y', 'metal', 16, 4)
        cyl(.058, .012, (x, y + .058, z), 'light', 'Y', n=16)
        pipe([(x - .13, y - .02, z - .13), (x - .11, y + .11, z + .08), (x + .11, y + .11, z + .08), (x + .13, y - .02, z - .13)], .014, 'gunmetal', 6, .06)
        rod((x, y + .11, z + .08), (x, y - .10, z + .02), .010, 'gunmetal', 5)
        pipe([(x, y - .09, z), (x - s * .08, y - .18, z - .06), (x - s * .14, y - .30, glacis_z(y - .30) + .015)], .011, 'rubber', 5, .05)
    # Unterbugplatte: Bolzen und Schweissnaehte
    bolt_row((-.9, 2.52, .66), (.9, 2.52, .66), 8, (0, .60, -.80), .018)
    weld([(-1.01, 2.805, .885), (1.01, 2.805, .885)], .012, seed=2)
    weld([(-1.02, 2.855, 1.085), (-.92, 2.862, 1.103), (.92, 2.862, 1.103), (1.02, 2.855, 1.085)], .011, seed=3)
    for s in (-1, 1):
        weld([(s * 1.02, 2.84, 1.10), (s * 1.34, 2.28, 1.315), (s * 1.42, 1.70, 1.502), (s * 1.42, -2.55, 1.502), (s * 1.36, -2.76, 1.445)], .010, seed=4 + s)
    weld([(-1.18, 2.28, 1.345), (1.18, 2.28, 1.345)], .009, seed=9)
    weld([(-1.40, 1.70, 1.505), (-.90, 1.70, 1.505)], .009, seed=10); weld([(-.20, 1.70, 1.505), (1.40, 1.70, 1.505)], .009, seed=11)

def fenders(side):
    s = side
    # Kotschutz vorne und hinten mit Gummilappen
    for pts, flap in ((((2.40, 1.19), (2.78, 1.12), (2.98, .96)), (2.985, .96, .74)), (((-2.52, 1.14), (-2.82, 1.10), (-2.96, .96)), (-2.965, .96, .66))):
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            plate([(s * 1.06, y0, z0), (s * 1.61, y0, z0), (s * 1.61, y1, z1), (s * 1.06, y1, z1)], .022, 'paint', .007)
        y, z0, z1 = flap
        box((.50, .02, z0 - z1), (s * 1.33, y, (z0 + z1) / 2), 'rubber', bevel=0)
        box((.52, .03, .035), (s * 1.33, y, z0 - .02), 'metal')
        bolt_row((s * 1.10, y + (.018 if y > 0 else -.018), z0 - .02), (s * 1.56, y + (.018 if y > 0 else -.018), z0 - .02), 4, (0, 1 if y > 0 else -1, 0), .012)
    # Schuerzen: fuenf Segmente mit schraeg gekappter Unterkante
    x = s * 1.625; edges = [2.38, 1.44, .50, -.44, -1.38, -2.34]
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        a -= .012; b += .012; low = .66
        pts = [(x, a, 1.13), (x, a, low + .14), (x, a - .17, low), (x, b + .06, low), (x, b, low + .07), (x, b, 1.13)]
        plate(pts, .028, 'paint', .010)
        for y in (a - .16, b + .16):
            rod((s * 1.595, y - .07, 1.145), (s * 1.595, y + .07, 1.145), .024, 'metal', 6)
            box((.012, .07, .11), (s * 1.643, y, 1.075), 'paint', bevel=0); bolt((s * 1.65, y, 1.10), (s, 0, 0), .015); bolt((s * 1.65, y, 1.045), (s, 0, 0), .015)
        for k in (.22, .5, .78):
            bolt((s * 1.64, a + (b - a) * k, low + .085), (s, 0, 0), .016)
        box((.014, (a - b) * .62, .03), (s * 1.643, (a + b) / 2, .90), 'paint', bevel=0)
    # Staukisten auf den Kettenabdeckungen
    for y, ly in ((-1.58, .52), (-2.13, .0), (.55, .66)):
        if not ly: continue
        box((.28, ly, .17), (s * 1.26, y, 1.585), 'paint', bevel=.022)
        box((.295, ly + .014, .035), (s * 1.26, y, 1.682), 'paint', bevel=.012)
        for dy in (-ly * .3, ly * .3):
            box((.016, .05, .075), (s * 1.412, y + dy, 1.645), 'metal'); bolt((s * 1.42, y + dy, 1.62), (s, 0, 0), .012)
            rod((s * 1.112, y + dy - .05, 1.705), (s * 1.112, y + dy + .05, 1.705), .015, 'metal', 6)

def flanks(s):
    """Schraege Seitenflaeche der Wanne: Fugen, Klappen, Luftauslass, Haltegriffe, Tarnnetz."""
    def P(y, v, off=0.0):
        nr = V((s * .844, 0, .537))
        return V((s * (1.56 - .14 * v), y, 1.28 + .22 * v)) + nr * off
    for y in (1.62, .08, -1.22):
        rod(P(y, .02, .002), P(y, .98, .002), .009, 'gunmetal', 4)
    # Staukastendeckel auf der Schraege
    for y0, y1 in ((.22, .92), (-1.08, -.20)):
        plate([P(y0, .16, .012), P(y1, .16, .012), P(y1, .82, .012), P(y0, .82, .012)], .024, 'paint', .008)
        for y in (y0 + .09, y1 - .09):
            rod(P(y - .05, .84, .03), P(y + .05, .84, .03), .016, 'metal', 6)
            bolt(P(y, .26, .024), (s * .844, 0, .537), .017, .018)
        ym = (y0 + y1) / 2
        pipe([P(ym - .09, .45, .02), P(ym - .09, .45, .06), P(ym + .09, .45, .06), P(ym + .09, .45, .02)], .012, 'metal', 6, .02)
    # Kuehlluft-Auslass neben dem Motor
    plate([P(-2.42, .14, .006), P(-1.42, .14, .006), P(-1.42, .88, .006), P(-2.42, .88, .006)], .012, 'interior')
    for i in range(8):
        y = -2.36 + i * .125
        rod(P(y, .16, .024), P(y + .06, .86, .024), .017, 'paint', 4)
    for v in (.10, .92): rod(P(-2.46, v, .022), P(-1.38, v, .022), .022, 'paint', 4)
    # Haltestangen an der Kante
    for y0, y1 in ((1.05, 1.50), (-.05, -.50 - .55), (1.90, 2.20)):
        if y0 > 1.8: continue
        pipe([V((s * 1.555, y0, 1.215)), V((s * 1.60, y0 - .03, 1.215)), V((s * 1.60, y1 + .03, 1.215)), V((s * 1.555, y1, 1.215))], .013, 'metal', 6, .02)
    if s < 0:
        # eingerolltes Tarnnetz mit Riemen
        pipe([(-1.60, -2.20, 1.19), (-1.60, -1.30, 1.19)], .075, 'fabric', 10, 0)
        for y in (-2.02, -1.75, -1.48): torus((-1.60, y, 1.19), .078, .011, 'Y', 'leather', 10, 4)

def tools():
    z = 1.53
    # Schaufel, Axt, Brecheisen rechts
    def clamp(x, y): box((.07, .04, .05), (x, y, z), 'gunmetal', bevel=0); bolt((x + .045, y, 1.50), (0, 0, 1), .011); bolt((x - .045, y, 1.50), (0, 0, 1), .011)
    rod((1.27, -.95, z), (1.27, -.05, z), .022, 'wood', 8)
    plate([(1.21, -.05, z), (1.21, .17, z), (1.27, .23, z), (1.33, .17, z), (1.33, -.05, z)], .016, 'gunmetal', 0)
    pipe([(1.27, -.94, z), (1.22, -1.02, z), (1.32, -1.02, z), (1.27, -.94, z)], .012, 'metal', 5, .02)
    clamp(1.27, -.75); clamp(1.27, -.20)
    rod((1.37, -.90, z), (1.37, -.25, z), .02, 'wood', 8)
    plate([(1.37, -.33, z), (1.45, -.34, z), (1.45, -.20, z), (1.37, -.25, z)], .03, 'metal', .008)
    clamp(1.37, -.70)
    pipe([(1.15, -1.0, z), (1.15, .12, z), (1.15, .18, z + .05)], .014, 'metal', 6, .05)
    clamp(1.15, -.55)
    # Abschleppseil links mit Kauschen
    x = -1.28
    pipe([(-.96, 2.18, glacis_z(2.18) + .03), (-1.22, 1.75, 1.525), (x, 1.0, 1.53), (x - .03, .2, 1.53), (x, -.6, 1.53), (-1.20, -1.0, 1.53), (-1.33, -1.25, 1.53)], .024, 'metal', 8, .3, 3)
    for p, q in (((-.96, 2.18, glacis_z(2.18) + .03), (-.90, 2.27, glacis_z(2.27) + .03)), ((-1.33, -1.25, 1.53), (-1.38, -1.33, 1.53))):
        rod(p, q, .036, 'gunmetal', 8); torus((V(q) + (V(q) - V(p)) * .55), .05, .017, 'Z', 'metal', 12, 5)
    for y in (.75, -.35): box((.09, .05, .05), (x - .01, y, 1.525), 'gunmetal', bevel=0)
    # Antennenfuss/Hupe am Bug
    cyl(.06, .08, (.95, 1.80, 1.53), 'paint', 'Y', n=12); torus((.95, 1.845, 1.53), .045, .012, 'Y', 'metal', 12, 4)
    # Hebeoesen
    for x in (-1.32, 1.32):
        for y in (1.55, -2.62):
            box((.09, .12, .03), (x, y, 1.51), 'gunmetal'); torus((x, y, 1.56), .045, .015, 'X', 'metal', 10, 5)

def ring_static():
    cyl(.93, .07, (0, RING.y, 1.515), 'gunmetal', n=40, bevel=.012)
    for i in range(16):
        a = 2 * math.pi * i / 16; bolt((math.cos(a) * .965, RING.y + math.sin(a) * .965, 1.50), (0, 0, 1), .016)
    torus((0, RING.y, 1.51), .965, .018, 'Z', 'paint', 28, 5)

# ---------------------------------------------------------------- Turm
def plan(z, sx=1.0, front=1.0, back=1.0):
    pts = [(.30, 1.08), (.80, .72), (1.04, -.02), (.92, -.82), (.66, -1.14), (-.66, -1.14), (-.92, -.82), (-1.04, -.02), (-.80, .72), (-.30, 1.08)]
    return [(x * sx, RING.y + y * (front if y > 0 else back), z) for x, y in pts]

def turret_body():
    A, B, C, D = plan(1.55, .86, .93, .90), plan(1.77, 1.0, 1.0, 1.0), plan(2.10, .80, .72, .98), plan(2.18, .70, .62, .93)
    sections([A, B, C, D], 'paint', .018, 1, 12)
    # Schweissnaehte entlang der Fasen
    for i in (0, 1, 2, 3, 6, 7, 8, 9):
        weld([V(A[i]) + V((0, 0, .005)), B[i], C[i], D[i]], .009, seed=20 + i)
    weld([B[i] for i in (8, 9, 0, 1)], .008, seed=31)
    weld([C[i] for i in (1, 2, 3, 4, 5, 6, 7, 8)], .009, seed=32)
    # Zusatzpanzer auf den Wangen (Schraubplatten)
    for s, i, j in ((1, 1, 2), (-1, 8, 7)):
        b0, b1, c0, c1 = V(B[i]), V(B[j]), V(C[i]), V(C[j])
        def P(u, v, off=.035):
            nr = (b1 - b0).cross(c0 - b0).normalized()
            if nr.x * s < 0: nr = -nr
            return b0.lerp(b1, u).lerp(c0.lerp(c1, u), v) + nr * off, nr
        for u0, u1 in ((.06, .47), (.53, .94)):
            plate([P(u0, .12)[0], P(u1, .12)[0], P(u1, .80)[0], P(u0, .88)[0]], .040, 'paint', .012)
            for u, v in ((u0 + .06, .22), (u1 - .06, .22), (u1 - .06, .70), (u0 + .06, .76)):
                p, nr = P(u, v, .056); bolt(p, nr, .022, .020)
    # Dachdetails: Ladeschuetzenluke, Optik, Luefter
    hx, hy = -.40, RING.y - .30
    cyl(.31, .05, (hx, hy, 2.19), 'paint', n=24, bevel=.012); cyl(.26, .035, (hx, hy, 2.228), 'paint', n=24, bevel=.010)
    hinge((hx - .16, hy - .30, 2.23), (hx + .16, hy - .30, 2.23), .022)
    pipe([(hx - .09, hy + .10, 2.245), (hx - .09, hy + .10, 2.285), (hx + .09, hy + .10, 2.285), (hx + .09, hy + .10, 2.245)], .012, 'metal', 6, .02)
    for i in range(10):
        a = 2 * math.pi * i / 10; bolt((hx + math.cos(a) * .285, hy + math.sin(a) * .285, 2.215), (0, 0, 1), .013)
    box((.24, .22, .15), (-.38, RING.y + .34, 2.245), 'paint', bevel=.03)
    box((.17, .016, .085), (-.38, RING.y + .455, 2.25), 'glass')
    box((.27, .10, .02), (-.38, RING.y + .45, 2.33), 'paint')
    cyl(.13, .06, (.02, RING.y - .76, 2.20), 'paint', n=16, bevel=.02); cyl(.08, .03, (.02, RING.y - .76, 2.235), 'paint', n=12)
    for s in (-1, 1):
        x = s * .60; torus((x, RING.y + .26, 2.20), .048, .015, 'Y', 'metal', 10, 5); torus((x, RING.y - .88, 2.20), .048, .015, 'Y', 'metal', 10, 5)
        pipe([(s * .72, RING.y + .12, 2.15), (s * .73, RING.y + .12, 2.23), (s * .73, RING.y - .28, 2.23), (s * .72, RING.y - .28, 2.15)], .014, 'metal', 6, .03)

def cupola():
    c = CUP
    cyl(.335, .12, (c.x, c.y, 2.215), 'paint', n=28, bevel=.02)
    cyl(.235, .004, (c.x, c.y, 2.277), 'polymer', n=24, bevel=0)
    torus((c.x, c.y, 2.279), .17, .008, 'Z', 'fabric_dark', 16, 4)
    for s in (-1, 1): box((.05, .13, .13), (c.x + s * .12, c.y - .39, 2.33), 'paint', rot=(30, 0, 0), bevel=.014)
    torus((c.x, c.y, 2.285), .255, .022, 'Z', 'paint', 24, 6)
    for i in range(7):
        a = math.radians(90 + (i - 3) * 46)
        u = V((math.cos(a), math.sin(a), 0)); p = V((c.x, c.y, 2.305)) + u * .325
        rz = math.degrees(a) - 90
        box((.14, .075, .07), p, 'paint', rot=(0, 0, rz), bevel=.014, taper=(.82, .7))
        box((.10, .010, .030), p + u * .041, 'glass', rot=(0, 0, rz))
        box((.12, .06, .012), p + V((0, 0, .040)), 'paint', rot=(0, 0, rz))
    # aufgeklappter Deckel nach hinten
    hinge((c.x - .14, c.y - .40, 2.30), (c.x + .14, c.y - .40, 2.30), .022)
    ax = V((0, .55, .84)).normalized(); d = V((c.x, c.y - .53, 2.48))
    rod(d - ax * .024, d + ax * .024, .25, 'paint', 20); rod(d + ax * .02, d + ax * .045, .17, 'paint', 16)
    u = V((1, 0, 0)); w = ax.cross(u)
    pipe([d + ax * .05 + (u * math.cos(a) * .09 + w * math.sin(a) * .09) for a in [2 * math.pi * i / 10 for i in range(10)]], .010, 'metal', 4, 0, closed=True)
    for s in (-1, 1): rod((c.x + s * .12, c.y - .40, 2.30), d + V((s * .12, .0, -.10)), .016, 'metal', 6)

def smoke_launchers():
    for s in (-1, 1):
        base = V((s * 1.00, RING.y - .30, 1.98))
        box((.08, .46, .07), base + V((-s * .06, 0, -.07)), 'gunmetal', rot=(0, s * 20, 0), bevel=.014)
        for i in range(4):
            a = base + V((0, -.165 + i * .11, -.02))
            d = V((s * .62, .50 - i * .10, .60)).normalized()
            rod(a, a + d * .20, .046, 'paint_dark', 10); rod(a + d * .19, a + d * .215, .052, 'gunmetal', 10); rod(a + d * .213, a + d * .222, .034, 'polymer', 8)
        pipe([base + V((-s * .02, -.2, -.05)), base + V((-s * .10, -.34, -.05)), base + V((-s * .16, -.38, .02))], .010, 'rubber', 4, .05)

def basket():
    z0, z1 = 1.72, 2.02
    def U(z, off=0):
        return [(.95 + off, RING.y - .72, z), (.93 + off, RING.y - 1.20, z), (.62, RING.y - 1.46 - off, z), (-.62, RING.y - 1.46 - off, z), (-.93 - off, RING.y - 1.20, z), (-.95 - off, RING.y - .72, z)]
    pipe(U(z1, .02), .022, 'paint', 8, .09); pipe(U(z0), .020, 'paint', 8, .09)
    path = fillet_path(U(z1), .09)
    pts = U(z0)
    for a, b, k in ((0, 1, 3), (1, 2, 3), (2, 3, 7), (3, 4, 3), (4, 5, 3)):
        for i in range(k):
            t = i / k; p = V(pts[a]).lerp(V(pts[b]), t)
            rod(p, p + V((0, 0, z1 - z0)), .012, 'paint', 4)
    pipe(U((z0 + z1) / 2, .01), .010, 'paint', 4, .09)
    for x in (-.55, -.2, .2, .55): rod((x, RING.y - 1.10, z0), (x, RING.y - 1.46, z0), .014, 'paint', 5)
    rod((-.93, RING.y - 1.20, z0), (.93, RING.y - 1.20, z0), .014, 'paint', 5)
    # Ladung: Planenrolle, Kiste, Kanister
    pipe([(-.60, RING.y - 1.33, 1.85), (.20, RING.y - 1.33, 1.85)], .11, 'fabric', 12, 0)
    for x in (-.45, .05): torus((x, RING.y - 1.33, 1.85), .113, .013, 'X', 'leather', 12, 4)
    for x in (-.605, .205): torus((x, RING.y - 1.33, 1.85), .065, .024, 'X', 'fabric', 10, 4)
    box((.34, .22, .20), (.45, RING.y - 1.30, 1.84), 'paint_dark', bevel=.025)
    box((.36, .235, .03), (.45, RING.y - 1.30, 1.95), 'paint_dark', bevel=.01)
    jerrycan((-.80, RING.y - 1.12, 1.95), 'paint_dark', -30)

def antennas():
    for x, h in ((-.62, 3.55), (.10, 3.05)):
        y = RING.y - 1.02
        cyl(.045, .08, (x, y, 2.20), 'gunmetal', n=10)
        spring((x, y, 2.24), (x, y, 2.34), .018, .007, 5, 'metal', 4, 7)
        pipe([(x, y, 2.33), (x - .01, y - .08, 2.9), (x - .04, y - .26, h)], lambda i: .009 - .0005 * min(i, 10), 'gunmetal', 5, .4, 3)

def mantlet():
    p = PIVOT
    def Q(x, y, z): return p + V((x, y, z))
    # keilfoermige Blende
    def face(y, x0, x1, z0, z1): return [Q(x0, y, z0), Q(x1, y, z0), Q(x1, y, z1), Q(x0, y, z1)]
    sections([face(-.12, -.40, .44, -.23, .22), face(.20, -.42, .46, -.24, .23), face(.36, -.28, .40, -.17, .16), face(.46, -.20, .36, -.13, .12)], 'paint', .022, 1, 14)
    for x, z in ((-.36, -.17), (-.36, .16), (-.18, .175), (-.18, -.185), (.21, .175), (.21, -.185)):
        bolt(Q(x, .245 if abs(x) > .2 else .27, z * .96), (0, 1, 0), .022, .022)
    weld([Q(-.41, .21, -.235), Q(-.41, .21, .225), Q(.45, .21, .225), Q(.45, .21, -.235), Q(-.41, .21, -.235)], .010, seed=40)
    # Koax-MG und Zieloptik
    rod(Q(.29, .42, .02), Q(.29, .56, .02), .032, 'gunmetal', 10); rod(Q(.29, .54, .02), Q(.29, .60, .02), .020, 'gunmetal', 8)
    cyl(.010, .004, Q(.29, .602, .02), 'polymer', 'Y', n=8)
    cyl(.045, .05, Q(-.27, .39, .03), 'gunmetal', 'Y', n=12); cyl(.033, .008, Q(-.27, .417, .03), 'lens', 'Y', n=12)
    # Staubbalg am Rohransatz
    for i, r in enumerate((.165, .150, .140)):
        rod(Q(0, .44 + i * .055, 0), Q(0, .50 + i * .055, 0), r, 'fabric_dark', 14, r * .82)

def gun():
    p = PIVOT; y0 = .0
    prof = [(.115, .58), (.115, .80), (.095, .84), (.088, 1.30), (.080, 1.36), (.080, 1.50), (.092, 1.52), (.128, 1.60), (.128, 1.94), (.092, 2.02),
            (.076, 2.06), (.068, 2.60), (.066, 2.66), (.080, 2.68), (.080, 2.72), (.064, 2.74), (.064, 2.74)]
    L.lathe(prof, (p.x, p.y, p.z), 'paint', axis='Y', n=20, bevel=0); _soft_layer(bpy.context.scene.collection.objects[-1].data, 1)
    for y in (1.58, 1.96): torus(p + V((0, y, 0)), .122 if y < 1.7 else .10, .012, 'Y', 'gunmetal', 20, 4)
    for y in (.90, 1.32): torus(p + V((0, y, 0)), .092, .013, 'Y', 'metal', 18, 4)
    # Muendungsbremse: zwei Kammern mit seitlichen Fenstern
    def Q(y): return p + V((0, y, 0))
    rod(Q(2.72), Q(2.78), .095, 'gunmetal', 14)
    rod(Q(2.86), Q(2.90), .110, 'gunmetal', 14); rod(Q(2.96), Q(3.00), .100, 'gunmetal', 14)
    for z in (-.062, .062):
        box((.13, .24, .048), p + V((0, 2.87, z)), 'gunmetal', bevel=.016)
    rod(Q(2.76), Q(2.98), .046, 'polymer', 10)
    torus(Q(3.00), .062, .016, 'Y', 'gunmetal', 16, 5)
    cyl(.042, .006, Q(3.012), 'polymer', 'Y', n=12)

# ---------------------------------------------------------------- Zusammenbau
def build():
    body = node('body')
    tl, tr = node('track_L', (-TX, 0, 0)), node('track_R', (TX, 0, 0))
    wheels = [(node(f'wheels_{n}_{i}', (s * TX, y, WZ)), s) for n, s in (('L', -1), ('R', 1)) for i, y in enumerate(WY)]
    yaw = node('turret_yaw', RING, body); pitch = node('turret_pitch', PIVOT, yaw)
    node('muzzle', PIVOT + V((0, 3.02, 0)), pitch); node('muzzle_coax', PIVOT + V((.29, .61, .02)), pitch)
    node('seat_driver', (HATCH[0], HATCH[1] - .06, 1.06), body); node('cam_driver', (HATCH[0], HATCH[1] + .06, 1.76), body)
    node('seat_gunner', (CUP.x, CUP.y, 1.84), yaw); node('cam_gunner', (CUP.x, CUP.y + .05, 2.56), yaw)
    node('radio', (HATCH[0] - .22, HATCH[1] + .02, 1.27), body); node('exhaust', (-1.22, -2.98, 1.24), body)
    node('hook', (0, -2.91, .80), body)
    node('light_L', (-.95, 2.57, glacis_z(2.50) + .12), body); node('light_R', (.95, 2.57, glacis_z(2.50) + .12), body)

    for w, s in wheels:
        with grp(w, local=True): road_wheel(s)
    for n, s in ((tl, -1), (tr, 1)):
        with grp(n): track(s)
    with grp(body):
        hull(); driver_compartment(); hatches_front(); engine_deck(); rear(); front(); tools(); ring_static()
        for s in (-1, 1): suspension(s); sprocket(s); idler(s); fenders(s); flanks(s)
    with grp(yaw):
        turret_body(); cupola(); smoke_launchers(); basket(); antennas()
    with grp(pitch):
        mantlet(); gun()

VIEWS = {
    'vr': dict(target=(0, .2, 1.1), dist=10.5, yaw=38, pitch=18),
    'seite': dict(target=(0, .2, 1.3), dist=11.5, yaw=90, pitch=5),
    'hl': dict(target=(0, -.3, 1.2), dist=10.0, yaw=218, pitch=24),
    'oben': dict(target=(0, .2, 1.0), dist=11.0, yaw=0, pitch=78),
    'vorne': dict(target=(0, 0, 1.2), dist=9.0, yaw=0, pitch=9),
    'links': dict(target=(0, -.3, 1.2), dist=9.5, yaw=292, pitch=20),
    'turm': dict(target=(0, -.3, 2.0), dist=5.0, yaw=325, pitch=28),
    'kette': dict(target=(1.4, 1.9, .65), dist=3.3, yaw=62, pitch=12),
    'luke': dict(target=(-.55, 1.35, 1.35), dist=2.4, yaw=15, pitch=46),
    'fahrer': dict(target=(-.55, 4.36, 1.55), dist=3.01, yaw=180, pitch=4, lens=22),
    'kommandant': dict(target=(.48, 2.5, 2.2), dist=3.02, yaw=180, pitch=6.1, lens=22),
}

if __name__ == '__main__':
    run('dogge', build, VIEWS, [('track_L', ['track_R']), ('wheels_L_0', [f'wheels_L_{i}' for i in range(1, 6)]), ('wheels_R_0', [f'wheels_R_{i}' for i in range(1, 6)])], (0, 2.3))
