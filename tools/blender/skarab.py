"""Skarab: offener 4x4-Wuestenbuggy (eigener Entwurf). Aufruf: skarab.py [ansicht ...] [export]"""
from fz_teile import *

WR, WX, YF, YR = .42, .86, 1.35, -1.25   # Radradius, Spurhalbmass, Achsen
RING = V((0, -.42, 1.74)); PIVOT = V((0, .08, 1.90))

# ---------------------------------------------------------------- Rad
def wheel_geo(c=(0, 0, 0), side=1, hub=True):
    """hub=False: ohne Innenseite (Ersatzrad)."""
    """Rad um c, Achse X, Aussenseite = side."""
    c = V(c); s = side
    def P(r, a, x): return c + V((s * x, math.cos(a) * r, math.sin(a) * r))
    def revolve(prof, m, out, n=18, sharp=38):
        bm = bmesh.new(); R = [[bm.verts.new(P(r, 2 * math.pi * i / n, x)) for i in range(n)] for r, x in prof]
        for a, b in zip(R, R[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        return orient(finish(bm, 'rev', m, sharp=sharp, soft=1), out)
    # Karkasse mit Flanke
    revolve([(.262, -.125), (.285, -.15), (.335, -.163), (.372, -.148), (.392, -.115), (.394, 0), (.392, .115), (.372, .148), (.335, .163), (.285, .15), (.262, .125)], 'rubber', away_from_ring(c, .31, 0), 22)
    # Stollenprofil: Pfeilstollen in der Mitte, Schulterstollen ueber die Flanke
    def block(corners, top):
        bm = bmesh.new(); A = [bm.verts.new(P(*q)) for q in corners]; B = [bm.verts.new(P(*q)) for q in top]
        bm.faces.new(B)
        for i in range(4): bm.faces.new((A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]))
        o = finish(bm, 'lug', 'rubber')
        for f in o.data.polygons: f.use_smooth = False
    N = 16; da = 2 * math.pi / N
    for i in range(N):
        a = i * da
        for sx, off in ((1, 0), (-1, .5)):
            a0 = a + off * da
            # schraege Mittelstollen
            q = [(.390, a0, .004 * sx), (.390, a0 + .40 * da, .004 * sx), (.390, a0 + .74 * da, .092 * sx), (.390, a0 + .34 * da, .092 * sx)]
            t = [(.420, a0 + .05 * da, .010 * sx), (.420, a0 + .35 * da, .010 * sx), (.420, a0 + .69 * da, .086 * sx), (.420, a0 + .39 * da, .086 * sx)]
            block(q, t)
            a1 = a0 + .45 * da
            q = [(.388, a1, .098 * sx), (.388, a1 + .52 * da, .098 * sx), (.370, a1 + .52 * da, .150 * sx), (.370, a1, .150 * sx)]
            t = [(.419, a1 + .05 * da, .102 * sx), (.419, a1 + .47 * da, .102 * sx), (.400, a1 + .47 * da, .156 * sx), (.400, a1 + .05 * da, .156 * sx)]
            block(q, t)
            q = [(.370, a1, .150 * sx), (.370, a1 + .52 * da, .150 * sx), (.320, a1 + .44 * da, .164 * sx), (.320, a1 + .08 * da, .164 * sx)]
            t = [(.400, a1 + .05 * da, .156 * sx), (.400, a1 + .47 * da, .156 * sx), (.326, a1 + .40 * da, .174 * sx), (.326, a1 + .12 * da, .174 * sx)]
            block(q, t)
    # Felge: tiefes Bett, Doppelkranz, Nabe
    revolve([(.262, -.125), (.245, -.13), (.235, -.10), (.232, .06), (.268, .13), (.275, .15), (.245, .155), (.235, .13)], 'gunmetal', disc_or_cyl(c, s, lambda r: -1 if r < .262 else 1), 18)
    revolve([(.232, .06), (.21, .045), (.155, .035), (.11, .075), (.085, .085), (.075, .125), (.055, .14), (.001, .145)], 'metal', disc_or_cyl(c, s, lambda r: 1), 16)
    for i in range(10):
        a = 2 * math.pi * i / 10; bolt(P(.256, a, .153), (s, 0, 0), .011, .012)
    for i in range(6):
        a = 2 * math.pi * i / 6 + .2
        poly_solid([P(.09, a - .2, .06), P(.215, a - .09, .035), P(.215, a + .09, .035), P(.09, a + .2, .06)],
                   [P(.09, a - .17, .10), P(.22, a - .07, .09), P(.22, a + .07, .09), P(.09, a + .17, .10)], 'gunmetal', 0)
        if hub: bolt(P(.055, a + .5, .14), (s, 0, 0), .013, .018)
    rod(P(.235, 4.0, .13), P(.215, 4.0, .175), .008, 'gunmetal', 6)
    revolve([(.232, -.10), (.001, -.105)], 'gunmetal', lambda p, n: V((s, 0, 0)), 12)
    if hub: revolve([(.232, -.112), (.001, -.117)], 'gunmetal', lambda p, n: V((-s, 0, 0)), 12)

# ---------------------------------------------------------------- Rahmen und Aufbau
def frame():
    T = .034
    for s in (-1, 1):
        # Unterzuege und Schweller
        pipe([(s * .30, 1.93, .66), (s * .44, 1.62, .52), (s * .46, -1.55, .52), (s * .44, -1.82, .66)], T + .006)
        pipe([(s * .46, .86, .52), (s * .80, .70, .50), (s * .80, -.64, .50), (s * .46, -.80, .52)], T)
        # Ueberrollkaefig, ein gebogenes Rohr
        pipe([(s * .74, .72, .50), (s * .74, .70, 1.06), (s * .64, .34, 1.68), (s * .64, -.46, 1.68), (s * .76, -.60, 1.08), (s * .76, -.64, .50)], T + .004, fillet=.16, steps=2)
        # Tuerrohr und Strebe
        pipe([(s * .74, .70, 1.04), (s * .78, .35, .90), (s * .78, -.25, .90), (s * .76, -.60, 1.08)], T - .006, fillet=.2)
        rod((s * .77, .10, .90), (s * .80, .10, .50), .022, 'paint')
        # Heckkorb ueber dem Motor (Panzer des Kaefers)
        pipe([(s * .64, -.44, 1.68), (s * .60, -1.02, 1.55), (s * .52, -1.60, 1.22), (s * .46, -1.86, .86), (s * .44, -1.82, .62)], T, fillet=.3, steps=2)
        pipe([(s * .46, -1.55, .52), (s * .50, -1.55, 1.24)], T - .008)
        pipe([(s * .76, -.62, 1.02), (s * .55, -1.52, 1.18)], T - .008)
        # Vorderbau, Federbeindom
        pipe([(s * .74, .72, 1.02), (s * .46, 1.30, .98), (s * .36, 1.86, .84), (s * .30, 1.93, .66)], T - .006, fillet=.15)
        pipe([(s * .46, 1.30, .98), (s * .45, 1.32, .52)], T - .008)
        pipe([(s * .46, -1.28, .52), (s * .53, -1.30, 1.12)], T - .01)
        # Schweissmanschetten an den Knoten
        for p in [(s * .74, .72, .53), (s * .76, -.64, .53), (s * .76, -.60, 1.08), (s * .74, .70, 1.05)]:
            torus(p, .040, .008, 'Z', 'paint', 8, 3)
        # Gussets
        plate([(s * .64, .25, 1.66), (s * .64, -.0, 1.68), (s * .665, .26, 1.60), (s * .675, .37, 1.62)], .008, 'paint', .002)
        plate([(s * .64, -.37, 1.66), (s * .64, -.15, 1.68), (s * .665, -.47, 1.54), (s * .655, -.50, 1.58)], .008, 'paint', .002)
    for y, z, w in ((.34, 1.68, .64), (-.46, 1.68, .64), (-1.02, 1.55, .60), (-1.60, 1.22, .52)):
        rod((-w, y, z), (w, y, z), T - .004, 'paint', 8)
    for y, z, w in ((1.62, .52, .44), (.86, .52, .46), (-.80, .52, .46), (-1.55, .52, .46), (.70, 1.04, .74), (-.60, 1.08, .76), (1.86, .84, .36), (1.93, .66, .30)):
        rod((-w, y, z), (w, y, z), T - .008, 'paint', 8)
    pipe([(-.70, -.62, .55), (.70, -.66, 1.05)], .022, 'paint', 6, 0); pipe([(.70, -.60, .55), (-.70, -.64, 1.05)], .022, 'paint', 6, 0)
    # Hebeoesen
    for x in (-.64, .64):
        for y in (.24, -.44):
            torus((x, y, 1.74), .030, .010, 'X', 'metal', 10, 5)
    # Bodenwanne, Spritzwand, Fussraum
    plate([(-.72, .72, .485), (.72, .72, .485), (.76, -.66, .485), (-.76, -.66, .485)], .018, 'interior', .004)
    for x in (-.60, -.45, -.30, -.15, .15, .30, .45, .60):
        box((.035, 1.1, .008), (x, .05, .497), 'metal', bevel=.002)
    plate([(-.72, .72, .50), (.72, .72, .50), (.72, .70, 1.02), (.34, .70, 1.11), (-.34, .70, 1.11), (-.72, .70, 1.02)], .024, 'paint', .006)
    bolt_row((-.66, .712, .98), (.66, .712, .98), 9, (0, -1, 0), .009)
    # Mitteltunnel
    sections([[(-.11, y, .49), (-.085, y, h), (.085, y, h), (.11, y, .49)] for y, h in ((.70, .78), (.25, .66), (-.55, .63))], 'interior', .012)
    # Seitenbleche
    for s in (-1, 1):
        plate([(s * .75, .70, .53), (s * .77, .70, .86), (s * .785, .45, .80), (s * .80, -.20, .80), (s * .78, -.58, .92), (s * .775, -.62, .53)], .014, 'paint', .004)
        plate([(s * .787, .48, .60), (s * .797, .48, .74), (s * .803, -.30, .74), (s * .80, -.30, .60)], .01, 'paint_dark', .003)
        for y in (.62, .2, -.2, -.55):
            bolt((s * .79, y, .56), (s, 0, 0), .010)

def nose():
    def ring(y, wb, wm, wt, zb, zm, zt, zr):
        return [(-wb, y, zb), (-wm, y, zm), (-wt, y, zt), (0, y, zr), (wt, y, zt), (wm, y, zm), (wb, y, zb)]
    sections([ring(.74, .44, .56, .36, .72, .94, 1.10, 1.16), ring(1.18, .40, .52, .31, .72, .90, 1.04, 1.11),
              ring(1.66, .34, .46, .26, .70, .84, .96, 1.01), ring(1.90, .30, .38, .21, .68, .78, .87, .91)], 'paint', .022, 2)
    # Rueckenfuge, Lufthutzen, Schnellverschluesse, Scharniere
    pipe([(0, .76, 1.163), (0, 1.18, 1.113), (0, 1.66, 1.013), (0, 1.89, .915)], .010, 'paint_dark', 5, 0)
    for s in (-1, 1):
        for i in range(5):
            y = .92 + i * .085
            rod((s * .10, y, 1.138 - i * .008), (s * .27, y - .035, 1.103 - i * .0085), .012, 'paint_dark', 6)
        for y, z, x in ((1.55, .985, .265), (.84, 1.095, .35)):
            cyl(.022, .016, (s * x, y, z), 'metal', n=10); box((.008, .034, .006), (s * x, y, z + .012), 'gunmetal', bevel=.001)
        hinge((s * .16, .735, 1.135), (s * .32, .735, 1.10))
        for y in (.95, 1.30, 1.62):
            bolt((s * (.50 - (y - .95) * .09), y, .905 - (y - .95) * .09), (s, 0, .6), .011)
    # Kuehlergrill
    plate([(-.29, 1.915, .69), (.29, 1.915, .69), (.20, 1.915, .86), (-.20, 1.915, .86)], .02, 'paint_dark', .006)
    for i in range(5):
        x = -.16 + i * .08
        box((.018, .022, .15), (x, 1.93, .775), 'metal', bevel=.004)
    # Scheinwerfer mit Schutzgitter
    for s in (-1, 1):
        c = V((s * .40, 1.86, .86))
        cyl(.092, .12, c + V((0, -.02, 0)), 'paint_dark', 'Y', n=18, bevel=.012)
        torus(c + V((0, .045, 0)), .082, .010, 'Y', 'metal', 16, 4)
        cyl(.072, .012, c + V((0, .043, 0)), 'light', 'Y', n=18)
        for dx in (-.035, .035):
            pipe([c + V((dx, .035, .10)), c + V((dx, .085, .06)), c + V((dx, .085, -.06)), c + V((dx, .035, -.10))], .007, 'gunmetal', 5, .03, 2)
        rod(c + V((-s * .07, -.03, -.06)), c + V((-s * .15, -.04, -.14)), .018, 'gunmetal')
    # Stossfaenger mit Mandibeln
    pipe([(-.66, 1.84, .64), (-.44, 2.01, .60), (.44, 2.01, .60), (.66, 1.84, .64)], .042, 'gunmetal', 10, .12)
    for s in (-1, 1):
        pipe([(s * .30, 1.99, .60), (s * .36, 2.09, .72), (s * .46, 2.06, .95), (s * .52, 1.92, 1.03)], .030, 'gunmetal', 8, .1, 3)
        rod((s * .52, 1.92, 1.03), (s * .545, 1.86, 1.055), .022, 'metal', 8, .006)
        rod((s * .44, 1.98, .60), (s * .36, 1.80, .57), .03, 'gunmetal')
        pipe([(s * .50, 1.99, .60), (s * .45, 1.90, .93), (s * .36, 1.86, .84)], .022, 'gunmetal', 6, .08, 2)
        # Schaekel
        torus((s * .22, 2.055, .57), .038, .011, 'X', 'warn', 12, 6); box((.05, .03, .05), (s * .22, 2.02, .59), 'gunmetal', bevel=.006)
    # Unterfahrschutz
    plate([(-.34, 2.0, .565), (.34, 2.0, .565), (.42, 1.62, .46), (-.42, 1.62, .46)], .014, 'metal', .004)
    for x in (-.22, 0, .22): rod((x, 1.97, .565), (x, 1.66, .48), .012, 'metal', 6)
    # Seilwinde
    y, z = 1.97, .665
    cyl(.052, .30, (0, y, z), 'metal', 'X', n=12)
    for i in range(8): torus((-.098 + i * .028, y, z), .058, .013, 'X', 'gunmetal', 10, 4)
    for s in (-1, 1):
        box((.035, .13, .13), (s * .165, y, z), 'gunmetal', bevel=.014)
        bolt((s * .185, y, z), (s, 0, 0), .022, .012)
    cyl(.062, .11, (.24, y, z), 'paint_dark', 'X', n=14, bevel=.01)
    pipe([(0, y + .055, z), (0, y + .10, z - .02), (0, y + .11, z - .09)], .010, 'gunmetal', 6, .03, 2)
    pipe([(0, y + .11, z - .09), (0, y + .125, z - .13), (0, y + .10, z - .15), (0, y + .085, z - .12)], .014, 'warn', 6, .02, 2)

def fender(s, yc, a0, a1, rear=False):
    R = .515; xi, xo = .70, 1.055
    angs = [a0 + (a1 - a0) * i / 5 for i in range(6)]
    def P(x, a, r=R): return (s * x, yc + math.cos(math.radians(a)) * r, WR + math.sin(math.radians(a)) * r)
    for u, v in zip(angs, angs[1:]):
        plate([P(xi, u), P(xo - .04, u), P(xo - .04, v), P(xi, v)], .018, 'paint', .005)
        plate([P(xo - .04, u), P(xo, u, R - .055), P(xo, v, R - .055), P(xo - .04, v)], .012, 'paint')
        pipe([P(xo, u, R - .062), P(xo, v, R - .062)], .012, 'rubber', 5, 0)
        if u in (angs[0], angs[2], angs[4]): bolt(P(xo - .075, (u + v) / 2, R + .01), (0, math.cos(math.radians((u + v) / 2)), math.sin(math.radians((u + v) / 2))), .010)
    # Halter zum Rahmen
    for a in (angs[1], angs[4]):
        x, y, z = P(.72, a, R - .015)
        pipe([(x, y, z), (s * .52, y * .9 + yc * .1, min(z, 1.0))], .016, 'gunmetal', 6, 0)

def suspension(s, yc, front):
    hx = s * .69
    up, lo = V((hx, yc, .55)), V((hx, yc, .31))
    for z0, z1, top in ((.74, .55, True), (.46, .31, False)):
        ball = up if top else lo
        for dy in (.20, -.20):
            a = V((s * .40, yc + dy, z0 - (.0 if top else 0)))
            pipe([a, ball], .022 if not top else .019, 'gunmetal', 7, 0)
            cyl(.030, .07, a, 'metal', 'Y', n=10)
        rod(a.lerp(ball, .0) + V((0, .40, 0)) if False else V((s * .40, yc - .25, z0)), V((s * .40, yc + .25, z0)), .012, 'metal', 6)
        cyl(.030, .06, ball, 'metal', 'Z', n=10)
        if not top:
            plate([(s * .40 + (hx - s * .40) * .62, yc + .075, z0 + (z1 - z0) * .62), (hx - s * .03, yc + .02, z1), (hx - s * .03, yc - .02, z1), (s * .40 + (hx - s * .40) * .62, yc - .075, z0 + (z1 - z0) * .62)], .012, 'gunmetal', .003)
    # Achsschenkel, Bremse
    sections([[(hx - .04, yc - .05, z), (hx + .03, yc - .04, z), (hx + .03, yc + .04, z), (hx - .04, yc + .05, z)] for z in (.29, .57)], 'metal', .012)
    cyl(.15, .022, (s * .715, yc, WR), 'metal', 'X', n=16, bevel=0)
    cyl(.065, .06, (s * .70, yc, WR), 'gunmetal', 'X', n=12)
    box((.07, .10, .12), (s * .70, yc - .12, WR + .05), 'warn', rot=(-35, 0, 0), bevel=.02)
    # Antriebswelle mit Faltenbalg
    a, b = V((s * .26, yc, .46)), V((s * .69, yc, WR))
    rod(a, b, .022, 'metal', 8)
    for t0 in (.10, .72):
        for i, r in enumerate((.052, .040)):
            k = t0 + i * .075
            rod(a.lerp(b, k), a.lerp(b, k + .07), r, 'rubber', 7, r * .65)
    # Federbein
    foot = V((s * .60, yc + .06, .42)); head = V((s * .50, yc + .02, 1.02 if front else 1.06))
    d = head - foot
    rod(foot, foot + d * .55, .042, 'metal', 10); rod(foot + d * .5, head, .020, 'metal', 8)
    spring(foot + d * .22, foot + d * .90, .062, .013, 5.5, 'warn', 3, 8)
    for k in (.20, .92): rod(foot + d * k, foot + d * (k + .03), .072, 'gunmetal', 12)
    cyl(.028, .07, head, 'gunmetal', 'Y', n=10); cyl(.028, .07, foot, 'gunmetal', 'Y', n=10)
    # Ausgleichsbehaelter und Bremsschlauch
    rod(foot + d * .5 + V((0, -.09, 0)), head + V((0, -.09, -.02)), .028, 'gunmetal', 8)
    pipe([foot + d * .5 + V((0, -.09, 0)), foot + V((0, -.09, .1)), foot + d * .3], .009, 'rubber', 5, .05, 2)
    pipe([(s * .40, yc - .18, .70), (s * .52, yc - .22, .78), (s * .66, yc - .17, .62), (s * .70, yc - .12, .52)], .010, 'rubber', 5, .08, 3)
    if front:
        rod((s * .30, yc - .14, .55), (s * .69, yc - .12, .44), .016, 'metal', 6)

def seat(x, y, z):
    """Schalensitz mit Vierpunktgurt. (x,y,z) = Hueftpunkt."""
    def P(dx, dy, dz): return (x + dx, y + dy, z + dz)
    W = .21
    sh = [(.30, -.09), (.26, -.14), (-.10, -.16), (-.17, -.08), (-.27, .50), (-.33, .52), (-.30, -.14), (-.18, -.21), (.28, -.19)]
    poly_solid([P(-W + .03, a, b) for a, b in sh], [P(W - .03, a, b) for a, b in sh], 'polymer', .014)
    for s in (-1, 1):
        # Seitenwangen
        wg = [(.27, -.17), (.24, -.07), (-.02, -.06), (-.11, .06), (-.17, .24), (-.19, .34), (-.245, .50), (-.33, .52), (-.29, -.13), (-.17, -.20)]
        poly_solid([P(s * (W - .035), a, b) for a, b in wg], [P(s * (W + .015), a, b) for a, b in wg], 'polymer', .016)
        pipe([P(s * (W + .015), .27, -.075), P(s * (W + .015), -.02, -.055), P(s * (W + .015), -.19, .34), P(s * (W + .015), -.25, .50)], .014, 'fabric_dark', 6, .08)
    # Polster
    for dz, h in ((.06, .14), (.22, .15), (.37, .12)):
        box((.26, .05, h), P(0, -.165 - dz * .19, dz), 'fabric_dark', rot=(10, 0, 0), bevel=.022, seg=2)
    box((.28, .20, .06), P(0, .02, -.135), 'fabric_dark', bevel=.025, seg=2); box((.28, .12, .065), P(0, .20, -.12), 'fabric_dark', bevel=.025, seg=2)
    box((.24, .09, .17), P(0, -.305, .59), 'fabric_dark', rot=(8, 0, 0), bevel=.035, seg=2)
    for s in (-1, 1): rod(P(s * .06, -.33, .43), P(s * .06, -.32, .53), .012, 'metal', 6)
    # Gurte
    def belt(pts, w=.045):
        p = [V(P(*q)) for q in pts]
        for a, b in zip(p, p[1:]):
            d = (b - a).normalized(); side = d.cross(V((0, 1, .2))).normalized() * w / 2
            if side.length < .001: side = V((w / 2, 0, 0))
            plate([a - side, a + side, b + side, b - side], .006, 'warn', 0)
    for s in (-1, 1):
        belt([(s * .085, -.34, .47), (s * .085, -.21, .44), (s * .065, -.12, .24), (s * .03, -.09, .02)])
        belt([(s * .19, -.10, -.06), (s * .03, -.085, .01)])
    cyl(.035, .018, P(0, -.075, .012), 'metal', 'Y', n=10)
    # Konsole
    for s in (-1, 1): box((.05, .46, .07), P(s * .15, -.02, -.235), 'gunmetal', bevel=.008)

def cockpit():
    # Armaturentafel
    sections([[(x, .70, 1.11), (x, .60, 1.13), (x, .565, 1.07), (x, .60, .94), (x, .70, .93)] for x in (-.68, .68)], 'interior', .014)
    pipe([(-.68, .60, 1.135), (.68, .60, 1.135)], .016, 'polymer', 8, 0)
    def gauge(x, z, r):
        cyl(r, .03, (x, .575, z), 'gunmetal', 'Y', n=16)
        torus((x, .558, z), r * .88, .006, 'Y', 'metal', 12, 4)
        cyl(r * .78, .006, (x, .560, z), 'glass', 'Y', n=16, bevel=0)
        rod((x, .554, z), (x + r * .5, .554, z + r * .4), .003, 'warn', 4)
    gauge(-.46, 1.05, .052); gauge(-.34, 1.075, .038); gauge(-.25, 1.02, .038)
    for i in range(5):
        x = .30 + i * .055
        rod((x, .575, 1.02), (x, .545, 1.035 + (i % 2) * .012), .008, 'metal', 6)
        cyl(.014, .006, (x, .575, 1.02), 'gunmetal', 'Y', n=8, bevel=0)
    for x, m in ((.33, 'light_red'), (.40, 'warn'), (.47, 'light')): cyl(.013, .012, (x, .57, 1.08), m, 'Y', n=8)
    # Kassettenradio
    box((.24, .09, .105), (.02, .575, 1.02), 'gunmetal', bevel=.008)
    box((.22, .012, .088), (.02, .528, 1.02), 'metal', bevel=.004)
    box((.11, .012, .022), (.02, .522, 1.032), 'polymer', bevel=.002)
    box((.10, .006, .018), (.02, .522, 1.0), 'light', bevel=.001)
    for s in (-1, 1):
        cyl(.019, .03, (.02 + s * .08, .515, 1.02), 'polymer', 'Y', n=12); rod((.02 + s * .08, .498, 1.02), (.02 + s * .08, .498, 1.036), .003, 'light', 4)
    for i in range(5): box((.016, .014, .012), (-.025 + i * .022, .522, .982), 'polymer', bevel=.002)
    pipe([(.14, .60, 1.06), (.20, .62, 1.14), (.30, .68, 1.13)], .007, 'rubber', 5, .04)
    # Funkgeraet mit Handhoerer
    box((.20, .12, .11), (.55, .55, .90), 'paint_dark', bevel=.012)
    for i in range(3): cyl(.016, .02, (.49 + i * .06, .485, .92), 'metal', 'Y', n=10)
    box((.045, .045, .14), (.69, .53, .93), 'polymer', rot=(0, 12, 0), bevel=.016, seg=2)
    pipe([(.69, .53, .86), (.70, .50, .78), (.64, .50, .80), (.62, .52, .86)], .008, 'rubber', 5, .04)
    # Haltegriff Beifahrer
    pipe([(.22, .62, 1.12), (.24, .52, 1.17), (.50, .52, 1.17), (.52, .62, 1.12)], .014, 'metal', 8, .05)
    # Lenksaeule
    rod((-.36, .42, 1.085), (-.36, .66, .965), .024, 'gunmetal', 8)
    rod((-.36, .50, 1.045), (-.36, .60, .995), .038, 'polymer', 8)
    rod((-.36, .53, 1.03), (-.25, .52, 1.06), .009, 'metal', 6)
    # Schalthebel, Handbremse, Pedale
    for x, y, h, k in ((-.06, .22, .24, 'polymer'), (.05, .14, .18, 'warn')):
        cyl(.05, .05, (x, y, .66), 'rubber', r2=.02, n=10)
        rod((x, y, .66), (x, y - .05, .66 + h), .012, 'metal', 6); sphere_(k, (x, y - .05, .66 + h + .02), .03)
    rod((.02, -.05, .65), (.02, .10, .80), .014, 'gunmetal', 6)
    for x in (-.50, -.38, -.24):
        box((.07, .03, .11), (x, .60, .66), 'metal', rot=(25, 0, 0), bevel=.006)
        rod((x, .62, .66), (x, .70, .58), .012, 'gunmetal', 6)
    # Feuerloescher
    cyl(.055, .28, (0, -.50, .80), 'light_red', n=14, bevel=.02, seg=2); cyl(.025, .06, (0, -.50, .97), 'gunmetal', n=8)
    torus((0, -.50, .74), .057, .008, 'Z', 'metal', 14, 4); torus((0, -.50, .86), .057, .008, 'Z', 'metal', 14, 4)
    rod((0, -.50, .99), (0, -.44, 1.0), .008, 'gunmetal', 5)
    # Rueckspiegel
    for s in (-1, 1):
        pipe([(s * .74, .66, 1.14), (s * .86, .66, 1.22), (s * .93, .66, 1.25)], .011, 'gunmetal', 6, .03)
        box((.11, .04, .085), (s * .955, .66, 1.26), 'paint_dark', bevel=.016); box((.09, .004, .066), (s * .955, .637, 1.26), 'glass', bevel=0)
    # niedriger Windabweiser
    for s in (-1, 1):
        plate([(s * .08, .71, 1.165), (s * .60, .71, 1.135), (s * .55, .675, 1.19), (s * .10, .675, 1.21)], .008, 'glass', .002)
        pipe([(s * .08, .71, 1.165), (s * .10, .675, 1.212), (s * .55, .675, 1.192), (s * .60, .71, 1.135)], .009, 'gunmetal', 6, .02, 1)

def sphere_(m, p, r):
    o = L.sphere(r, p, m, n=10)

def steering_wheel():
    """in Knotenkoordinaten: Saeule = lokale Y-Achse."""
    R = .165
    torus((0, 0, 0), R, .019, 'Y', 'leather', 24, 6)
    for a in (math.radians(8), math.radians(172), math.radians(270)):
        plate([(math.cos(a - .5) * .04, .012, math.sin(a - .5) * .04), (math.cos(a - .09) * R, 0, math.sin(a - .09) * R),
               (math.cos(a + .09) * R, 0, math.sin(a + .09) * R), (math.cos(a + .5) * .04, .012, math.sin(a + .5) * .04)], .012, 'metal', .003)
    cyl(.052, .035, (0, .006, 0), 'polymer', 'Y', n=14, bevel=.01)
    cyl(.022, .012, (0, -.016, 0), 'warn', 'Y', n=10)
    for i in range(5):
        a = math.radians(55 + i * 72); bolt((math.cos(a) * .037, -.012, math.sin(a) * .037), (0, -1, 0), .006)
    box((.03, .045, .014), (0, 0, R), 'warn', bevel=.004)

# ---------------------------------------------------------------- Heck: Motor, Ersatzrad, Staukisten
def engine():
    # Wanne und Block
    box((.46, .44, .20), (0, -1.36, .66), 'gunmetal', bevel=.03)
    for i in range(6): box((.48, .025, .06), (0, -1.53 + i * .065, .62), 'metal', bevel=.006)
    # zwei Zylinderbaenke in V-Form mit Kuehlrippen und Ventildeckeln
    for s in (-1, 1):
        for i in range(5):
            box((.17 - i * .004, .42, .016), (s * (.15 + i * .018), -1.36, .77 + i * .030), 'metal', rot=(0, s * 30, 0), bevel=.004)
        box((.15, .44, .07), (s * .25, -1.36, .935), 'warn', rot=(0, s * 30, 0), bevel=.025, seg=2)
        for y in (-1.52, -1.20): bolt((s * .272, y, .973), (s * .5, 0, .87), .013, .014)
        # Kruemmer
        for i in range(3):
            y = -1.20 - i * .15
            pipe([(s * .28, y, .82), (s * .42, y - .02, .80), (s * .43, y - .10, .68), (s * .40, -1.62, .62)], .024, 'metal', 7, .07, 3)
        pipe([(s * .40, -1.60, .62), (s * .40, -1.74, .62)], .04, 'metal', 8, 0)
    # Ansaugbruecke und Luftfilter
    cyl(.07, .36, (0, -1.36, .92), 'metal', 'Y', n=14)
    for s in (-1, 1):
        for i in range(3): pipe([(0, -1.22 - i * .14, .93), (s * .09, -1.22 - i * .14, .97), (s * .18, -1.22 - i * .14, .90)], .024, 'metal', 7, .04, 2)
    cyl(.155, .10, (0, -1.34, 1.075), 'paint_dark', n=24, bevel=.02, seg=2)
    for i in range(2): torus((0, -1.34, 1.06 + i * .03), .156, .006, 'Z', 'gunmetal', 18, 4)
    cyl(.05, .03, (0, -1.34, 1.14), 'metal', n=10); bolt((0, -1.34, 1.155), (0, 0, 1), .016, .016)
    # Riementrieb
    for x, z, r in ((0, .68, .085), (.16, .84, .048), (-.14, .86, .038)):
        cyl(r, .03, (x, -1.62, z), 'metal', 'Y', n=18); cyl(r * .35, .05, (x, -1.62, z), 'gunmetal', 'Y', n=8)
    pipe([(-.085, -1.62, .66), (-.175, -1.62, .87), (-.13, -1.62, .898), (.16, -1.62, .89), (.21, -1.62, .835), (.075, -1.62, .63), (0, -1.62, .59)], .010, 'rubber', 5, .04, 2, closed=True)
    # Auspufftopf und Endrohre
    cyl(.085, .62, (0, -1.80, .62), 'gunmetal', 'X', n=16, bevel=.025, seg=2)
    for x in (-.2, .2): torus((x, -1.80, .62), .088, .008, 'X', 'metal', 16, 4)
    pipe([(.30, -1.80, .62), (.46, -1.82, .62), (.55, -1.90, .63), (.57, -2.04, .66)], .042, 'metal', 10, .06, 3)
    torus((.57, -2.04, .66), .044, .007, 'Y', 'gunmetal', 12, 4)
    cyl(.033, .004, (.571, -2.045, .661), 'polymer', 'Y', n=10, bevel=0)
    # Schlaeuche und Kabel
    pipe([(.20, -1.18, .80), (.34, -1.02, .92), (.30, -.86, 1.05), (.10, -.80, 1.02)], .030, 'rubber', 8, .10)
    pipe([(-.20, -1.18, .76), (-.36, -1.00, .80), (-.34, -.82, 1.02)], .030, 'rubber', 8, .10)
    pipe([(-.05, -1.20, 1.0), (-.20, -1.05, 1.12), (-.40, -.90, .95)], .009, 'light_red', 5, .08)
    for s in (-1, 1):
        for i in range(3): pipe([(s * .27, -1.22 - i * .14, .96), (s * .20, -1.22 - i * .14, 1.04), (0, -1.15, 1.02)], .007, 'rubber', 4, .05, 2)
    # Oelkuehler/Ventilator hinter den Sitzen
    box((.62, .08, .34), (0, -.80, .95), 'gunmetal', bevel=.012)
    for i in range(10): box((.014, .09, .29), (-.27 + i * .06, -.80, .95), 'metal', bevel=.0)
    torus((0, -.855, .95), .135, .012, 'Y', 'polymer', 20, 5)
    for i in range(5):
        a = 2 * math.pi * i / 5
        rod((0, -.86, .95), (math.cos(a) * .12, -.855, .95 + math.sin(a) * .12), .018, 'polymer', 4)
    # Batterie
    box((.20, .14, .16), (-.30, -1.02, .63), 'polymer', bevel=.015)
    for x, m in ((-.36, 'light_red'), (-.24, 'gunmetal')): cyl(.018, .03, (x, -1.02, .725), m, n=8)
    # Mittelholm des Heckkorbs
    pipe([(0, -1.02, 1.55), (0, -1.60, 1.22)], .022, 'paint', 8, 0)
    # Heckleuchten, Kennblech
    for s in (-1, 1):
        box((.11, .05, .075), (s * .55, -1.77, 1.02), 'paint_dark', bevel=.012)
        box((.075, .012, .045), (s * .55, -1.80, 1.02), 'light_red', bevel=.004)
        rod((s * .55, -1.75, 1.02), (s * .50, -1.66, 1.02), .014, 'gunmetal', 6)

def spare():
    """Ersatzrad liegt schraeg auf dem Heckkorb, der Motor bleibt darunter frei."""
    c = V((0, -1.62, 1.45)); tilt = -48
    before = set(bpy.context.scene.collection.objects)
    wheel_geo((0, 0, 0), 1, False)
    Rx = Matrix.Rotation(math.radians(tilt), 4, 'X')
    M = Matrix.Translation(c) @ Rx @ Matrix.Rotation(math.radians(-90), 4, 'Z')
    for o in [o for o in bpy.context.scene.collection.objects if o not in before]:
        o.data.transform(M)
    def P(x, out, up): return c + Rx @ V((x, -out, up))
    for s in (-1, 1):
        pipe([(s * .50, -1.55, 1.25), P(s * .14, -.19, -.05), P(s * .07, -.12, 0)], .022, 'gunmetal', 7, .05)
    # Spanngurt
    pipe([P(0, -.17, .46), P(0, .02, .45), P(0, .19, .30), P(0, .19, -.30), P(0, .02, -.45), P(0, -.17, -.46)], .014, 'fabric', 4, .09, 3)

def stowage():
    # linke Seite: zwei Kanister im Halter
    for y in (.33, -.02):
        jerrycan((-.90, y, .74), 'paint_dark')
    for y in (.155, -.205, .51):
        pipe([(-.80, y, .50), (-.99, y, .52), (-.99, y, .88), (-.80, y, .90)], .012, 'gunmetal', 5, .04, 2)
    pipe([(-.99, .51, .80), (-.995, -.205, .80)], .012, 'fabric', 4, 0)
    plate([(-.80, .52, .51), (-.99, .52, .51), (-.99, -.21, .51), (-.80, -.21, .51)], .016, 'gunmetal', .004)
    # Schaufel an der linken Seite oben
    rod((-.82, .42, 1.0), (-.82, -.42, 1.02), .018, 'wood', 8)
    plate([(-.825, -.42, 1.08), (-.825, -.62, 1.06), (-.825, -.65, 1.0), (-.825, -.62, .96), (-.825, -.42, .95)], .012, 'gunmetal', .003)
    for y in (.28, -.30): torus((-.82, y, 1.01), .026, .007, 'Y', 'rubber', 10, 4)
    # rechte Seite: Staukisten mit Deckel, Verschluessen, Scharnieren
    for y, ly in ((.30, .40), (-.20, .52)):
        box((.22, ly, .26), (.905, y, .66), 'paint', bevel=.022, seg=2)
        box((.235, ly + .012, .045), (.905, y, .81), 'paint', bevel=.014)
        for dy in (-ly * .28, ly * .28):
            box((.014, .04, .09), (1.024, y + dy, .77), 'metal', bevel=.004); cyl(.012, .02, (1.035, y + dy, .745), 'gunmetal', 'X', n=8)
            hinge((.80, y + dy - .04, .84), (.80, y + dy + .04, .84), .011)
        box((.012, ly * .7, .10), (1.018, y, .62), 'paint', bevel=.005)
        for dy in (-ly * .42, ly * .42): bolt((1.018, y + dy, .57), (1, 0, 0), .010)
    # Rolle (Tarnnetz) auf dem Heckkorb
    pipe([(-.42, -.80, 1.22), (.42, -.80, 1.22)], .085, 'fabric', 12, 0)
    for x in (-.28, .28): torus((x, -.80, 1.22), .087, .012, 'X', 'leather', 16, 4)
    for x in (-.425, .425): torus((x, -.80, 1.22), .05, .02, 'X', 'fabric', 12, 4)
    # Antenne
    cyl(.035, .09, (-.66, -.62, 1.13), 'gunmetal', n=10)
    spring((-.66, -.62, 1.17), (-.66, -.62, 1.27), .016, .006, 5, 'metal', 4, 7)
    pipe([(-.66, -.62, 1.27), (-.68, -.70, 2.0), (-.72, -.90, 2.75)], lambda i: .008 - .0004 * min(i, 12), 'gunmetal', 5, .5, 3)

def light_bar():
    y, z = .37, 1.76
    rod((-.52, y, z - .02), (.52, y, z - .02), .020, 'gunmetal', 8)
    for x in (-.40, -.135, .135, .40):
        cyl(.072, .085, (x, y, z + .045), 'paint_dark', 'Y', n=16, bevel=.012)
        torus((x, y + .045, z + .045), .064, .008, 'Y', 'metal', 12, 4)
        cyl(.056, .01, (x, y + .044, z + .045), 'light', 'Y', n=16)
        rod((x, y + .056, z - .01), (x, y + .056, z + .10), .004, 'gunmetal', 4)
    for x in (-.52, .52): rod((x, y, z - .02), (x, .34, 1.68), .016, 'gunmetal', 6)

# ---------------------------------------------------------------- Lafette
def ring_static():
    torus(RING + V((0, 0, -.045)), .475, .026, 'Z', 'gunmetal', 28, 6)
    for x, y in ((-.46, -.10), (.46, -.10), (-.33, .34), (.33, .34), (-.40, -.62), (.40, -.62)):
        a = V((x, RING.y + y * 1.0, RING.z - .05))
        a.y = RING.y + (y if abs(y) < .5 else -.25)
        rod((a.x, a.y, 1.69), (a.x, a.y, a.z), .022, 'gunmetal', 8)
    # Haengesitz des Schuetzen
    for s in (-1, 1):
        pipe([(s * .42, -.45, 1.67), (s * .20, -.55, 1.30), (s * .14, -.55, 1.24)], .012, 'fabric_dark', 5, .06, 2)
    box((.32, .20, .05), (0, -.57, 1.21), 'fabric_dark', bevel=.022, seg=2)
    box((.30, .05, .14), (0, -.68, 1.33), 'fabric_dark', rot=(8, 0, 0), bevel=.022, seg=2)

def turret_yaw_geo():
    torus(RING, .478, .028, 'Z', 'paint', 30, 7)
    torus(RING + V((0, 0, .030)), .478, .010, 'Z', 'metal', 28, 4)
    for i in range(16):
        a = 2 * math.pi * i / 16; bolt(RING + V((math.cos(a) * .478, math.sin(a) * .478, .036)), (0, 0, 1), .011)
    # Sperrhebel, Handgriffe
    for a in (math.radians(215), math.radians(325)):
        c = RING + V((math.cos(a) * .50, math.sin(a) * .50, 0))
        box((.07, .07, .06), c, 'gunmetal', bevel=.012); rod(c, c + V((math.cos(a) * .10, math.sin(a) * .10, .05)), .012, 'metal', 6)
    # Lafettensockel und Gabel
    base = V((0, PIVOT.y - .03, RING.z))
    for s in (-1, 1):
        pipe([RING + V((s * .28, .385, .01)), base + V((s * .07, .0, .045))], .026, 'gunmetal', 8, 0)
    cyl(.045, .10, base + V((0, 0, .06)), 'gunmetal', n=12, bevel=.01)
    cyl(.027, .08, base + V((0, 0, .11)), 'metal', n=10)
    box((.17, .07, .035), (0, base.y, PIVOT.z - .085), 'gunmetal', bevel=.01)
    for s in (-1, 1):
        plate([(s * .085, base.y - .04, PIVOT.z - .085), (s * .085, base.y + .045, PIVOT.z - .085), (s * .085, PIVOT.y + .025, PIVOT.z + .025), (s * .085, PIVOT.y - .025, PIVOT.z + .025)], .016, 'gunmetal', .004)
        cyl(.022, .03, (s * .10, PIVOT.y, PIVOT.z), 'metal', 'X', n=10)
    # Schild: zwei gepfeilte Fluegelplatten, offener Sehschlitz auf Augenhoehe
    for s in (-1, 1):
        y0 = PIVOT.y + .13
        def Y(x, z): return y0 + .03 - (x - .10) * .15 - (z - 1.77) * .12
        def Q(x, z): return (s * x, Y(x, z), z)
        for q in ([(.105, 1.77), (.36, 1.77), (.36, 1.985), (.105, 1.985)], [(.105, 1.985), (.14, 1.985), (.14, 2.065), (.105, 2.065)],
                  [(.31, 1.985), (.36, 1.985), (.36, 2.065), (.31, 2.065)], [(.105, 2.065), (.36, 2.065), (.36, 2.085), (.23, 2.15), (.105, 2.12)]):
            plate([Q(*p) for p in q], .022, 'paint', 0)
        plate([Q(.36, 1.77), (s * .60, y0 - .17, 1.79), (s * .57, y0 - .185, 1.99), Q(.36, 2.085)], .022, 'paint', .007)
        weld([Q(.362, 1.78), Q(.362, 2.08)], .008, seed=s + 3)
        pipe([Q(x, z) for x, z in ((.14, 1.985), (.31, 1.985), (.31, 2.065), (.14, 2.065))], .010, 'gunmetal', 4, 0, closed=True)
        for x, z in ((.125, 1.81), (.335, 1.81), (.335, 2.04), (.125, 2.095)):
            bolt((s * x, Y(x, z) + .012, z), (s * .15, 1, .11), .012)
        pipe([(s * .24, y0 - .02, 1.82), (s * .30, RING.y + .40, RING.z + .02)], .018, 'gunmetal', 7, 0)
    # Munitionskasten links am Ring
    c = V((-.24, PIVOT.y - .02, PIVOT.z - .11))
    box((.14, .24, .17), c, 'paint_dark', bevel=.012)
    box((.152, .25, .022), c + V((0, 0, .09)), 'paint_dark', bevel=.006)
    box((.012, .06, .08), c + V((-.076, 0, .02)), 'metal', bevel=.003)
    for dy in (-.07, .07): box((.008, .02, .13), c + V((-.074, dy, -.01)), 'paint_dark', bevel=.003)
    box((.17, .26, .012), c + V((0, 0, -.092)), 'gunmetal', bevel=.003)
    rod(c + V((.08, 0, -.085)), (-.03, PIVOT.y - .02, PIVOT.z - .09), .014, 'gunmetal', 6)
    # Ersatzkasten auf dem Ring
    c = V((.40, RING.y - .24, RING.z + .12))
    box((.13, .25, .16), c, 'paint_dark', rot=(0, 0, 32), bevel=.012)
    box((.14, .26, .02), c + V((0, 0, .085)), 'paint_dark', rot=(0, 0, 32), bevel=.006)

def gun():
    p = PIVOT
    def P(x, y, z): return p + V((x, y, z))
    box((.11, .42, .115), P(0, -.06, 0), 'gunmetal', bevel=.012)
    box((.095, .24, .03), P(0, -.02, .068), 'gunmetal', bevel=.012)
    hinge(P(-.045, .10, .075), P(.045, .10, .075), .010)
    box((.02, .025, .04), P(0, -.14, .095), 'metal', bevel=.003)
    for s in (-1, 1):
        bolt_row(P(s * .056, -.22, -.03), P(s * .056, .10, -.03), 5, (s, 0, 0), .007)
    rod(P(.055, .02, .02), P(.11, .02, .02), .011, 'metal', 6); cyl(.018, .04, P(.11, .02, .02), 'polymer', n=8)
    # Spatengriffe
    box((.09, .05, .09), P(0, -.29, 0), 'gunmetal', bevel=.012)
    for s in (-1, 1):
        pipe([P(s * .03, -.30, .03), P(s * .085, -.36, .045), P(s * .085, -.36, -.055), P(s * .03, -.30, -.035)], .011, 'gunmetal', 6, .025, 2)
        rod(P(s * .085, -.36, .035), P(s * .085, -.36, -.045), .018, 'polymer', 8)
    box((.035, .02, .05), P(0, -.325, 0), 'metal', bevel=.004)
    # Lauf mit Kuehlmantel
    rod(P(0, .15, .01), P(0, .24, .01), .048, 'gunmetal', 14)
    rod(P(0, .22, .01), P(0, .56, .01), .034, 'gunmetal', 12)
    for i in range(6):
        torus(P(0, .26 + i * .05, .01), .036, .008, 'Y', 'gunmetal', 10, 4)
    rod(P(0, .56, .01), P(0, 1.02, .01), .022, 'metal', 10)
    rod(P(0, 1.0, .01), P(0, 1.12, .01), .034, 'gunmetal', 10)
    for y in (1.035, 1.09): torus(P(0, y, .01), .036, .007, 'Y', 'gunmetal', 10, 4)
    cyl(.014, .004, P(0, 1.122, .01), 'polymer', 'Y', n=8, bevel=0)
    pipe([P(0, .50, .035), P(0, .52, .09), P(0, .62, .09), P(0, .66, .035)], .008, 'gunmetal', 5, .02, 2)
    box((.008, .012, .06), P(0, .97, .055), 'metal', bevel=.002)
    # Gurt
    for i in range(9):
        k = i / 8
        x = -.055 - .15 * k; z = .015 + .05 * math.sin(math.pi * k) - .08 * k * k
        rod(P(x, -.075, z), P(x, .035, z), .010, 'brass', 6); rod(P(x, .035, z), P(x, .062, z), .010, 'metal', 6, .003)
    box((.03, .16, .03), P(-.065, -.02, -.02), 'metal', bevel=.006)
    # Huelsensack
    box((.09, .14, .12), P(.11, -.02, -.07), 'fabric', bevel=.035, seg=2)

# ---------------------------------------------------------------- Zusammenbau
def build():
    body = node('body')
    tilt = 27
    steer = node('steering', (-.36, .405, 1.093), body, rot=(-tilt, 0, 0))
    yaw = node('turret_yaw', RING, body); pitch = node('turret_pitch', PIVOT, yaw)
    node('muzzle', PIVOT + V((0, 1.13, .01)), pitch)
    wheels = {n: node(n, (s * WX, y, WR)) for n, s, y in (('wheel_FL', -1, YF), ('wheel_FR', 1, YF), ('wheel_RL', -1, YR), ('wheel_RR', 1, YR))}
    node('seat_driver', (-.36, -.08, .76), body); node('seat_pass', (.36, -.08, .76), body)
    node('seat_gunner', (0, -.55, 1.34), body)
    node('cam_driver', (-.36, -.04, 1.45), body); node('cam_gunner', (0, -.46, 2.07), yaw)
    node('radio', (.02, .52, 1.02), body); node('exhaust', (.57, -2.06, .66), body)
    node('hook', (0, -.05, 2.20), body)
    node('light_L', (-.40, 1.92, .86), body); node('light_R', (.40, 1.92, .86), body)

    for n, w in wheels.items():
        with grp(w, local=True): wheel_geo((0, 0, 0), 1 if n.endswith('R') else -1)
    with grp(body):
        frame(); nose()
        for s in (-1, 1):
            fender(s, YF, 18, 162); fender(s, YR, 22, 158, True)
            suspension(s, YF, True); suspension(s, YR, False)
        for x in (-.36, .36): seat(x, -.08, .76)
        cockpit(); engine(); spare(); stowage(); light_bar(); ring_static()
        # Differentiale, Kardanwelle
        for y in (YF, YR): box((.22, .26, .20), (0, y, .46), 'gunmetal', bevel=.07, seg=2)
        rod((0, YF, .46), (0, YR, .46), .028, 'metal', 8)
    with grp(steer, local=True): steering_wheel()
    with grp(yaw): turret_yaw_geo()
    with grp(pitch): gun()

VIEWS = {
    'vr': dict(target=(0, 0, .95), dist=7.2, yaw=38, pitch=17),
    'seite': dict(target=(0, 0, 1.0), dist=8.0, yaw=90, pitch=6),
    'hl': dict(target=(0, -.2, .95), dist=7.0, yaw=215, pitch=22),
    'oben': dict(target=(0, 0, .8), dist=7.5, yaw=0, pitch=75),
    'vorne': dict(target=(0, 0, 1.0), dist=7.0, yaw=0, pitch=9),
    'cockpit': dict(target=(-.2, .6, 1.0), dist=2.2, yaw=163, pitch=38, lens=32),
    'fahrer': dict(target=(-.36, 2.0, 1.12), dist=2.05, yaw=180, pitch=9, lens=20),
    'schuetze': dict(target=(0, 2.0, 1.90), dist=2.466, yaw=180, pitch=3.95, lens=22),
    'rad': dict(target=(.86, 1.35, .5), dist=2.0, yaw=55, pitch=10),
    'motor': dict(target=(0, -1.3, .9), dist=3.0, yaw=143, pitch=24),
}

if __name__ == '__main__':
    run('skarab', build, VIEWS, [('wheel_FL', ['wheel_RL']), ('wheel_FR', ['wheel_RR'])], (0, 2.1))
