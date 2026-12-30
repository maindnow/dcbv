"""Kurzwaffen und Schulterrohr: P9 Sperling, R44 Basalt, RL-3 Donner (fiktive Spielrequisiten)."""
import math
from mathutils import Vector
from waffen_teile import *
from waffen_lang import grip, trigger_group, common_nodes, front_post, ghost_ring, sling_loop, bore, inpoly


# ================================================================ P9 Sperling
def sperling():
    bz, sz = .062, .087
    group('body')
    grip('polymer_tan', top=.047)
    trigger_group(m='polymer_tan')
    # Griffstueck mit Staubschutz und Unterschiene
    fr = P([(-.046, .038), (-.040, .0475), (.146, .0475), (.148, .040), (.140, .031), (.030, .031), (.022, .026), (-.030, .030)],
           .0262, 'polymer_tan', b=.003, seg=2, add=False)
    cut(fr, *[slot(s * .0134, .112, .040, .003, .044, .006) for s in (-1, 1)], w=.0004); reg(fr)
    rail(.078, .136, (0, .0235), 'bottom')
    for y in (.012, .052): pin(y, .039, .0131, .0028)
    # Verschlussfanghebel, Zerlegehebel, Magazinknopf
    B((.0025, .030, .0065), (-.0142, .004, .0455), 'gunmetal', b=.001)
    for i in range(3): B((.0012, .002, .0075), (-.0157, -.006 + i * .0042, .0462), 'gunmetal', b=.0003)
    C(.0048, .0035, (.0140, .022, .017), 'gunmetal', axis='X', n=16)
    B((.0016, .011, .004), (-.0138, .071, .040), 'metal', b=.0006)
    # Lauf (steht leicht vor), Federfuehrung, Patronenlager im Fenster
    LT([(.0050, 0), (.0072, 0), (.0072, .030), (.0064, .034), (.0050, .034)], (0, .1245, bz), 'metal', n=20, closed=True)
    bore(.152, bz, .0048)
    C(.0042, .006, (0, .150, .0505), 'gunmetal', n=12)
    B((.0185, .040, .0145), (.0014, .040, .0665), 'metal', b=.0022)
    # Abzugszuengel
    P([(.0495, .034), (.0525, .034), (.0535, .022), (.0565, .0155), (.053, .014), (.0495, .023)], .0028, 'gunmetal', b=.0005)
    # Schlitten
    group('bolt', (0, .050, .062))
    sl = PX([(-.0142, .0485), (.0142, .0485), (.0142, .0690), (.0095, .0778), (-.0095, .0778), (-.0142, .0690)], -.047, .149, 'gunmetal', b=.0016, add=False)
    cuts = [B((.022, .042, .022), (.0095, .040, .075), 'gunmetal', b=.002, add=False),
            C(.0076, .06, (0, .140, bz), 'polymer', n=20, b=0, add=False),
            B((.020, .048, .016), (0, .040, .060), 'polymer', b=0, add=False),
            P([(.128, .040), (.160, .040), (.160, .058)], .05, 'polymer', b=0, add=False)]
    for s in (-1, 1):
        for i in range(7): cuts.append(B((.0036, .0024, .030), (s * .0142, -.039 + i * .0054, .064), 'polymer', rot=(-16, 0, 0), b=0, add=False))
        for i in range(4): cuts.append(B((.0036, .0024, .026), (s * .0142, .112 + i * .0054, .064), 'polymer', rot=(-16, 0, 0), b=0, add=False))
        cuts.append(slot(s * .0142, .060 + (0 if s < 0 else .022), .0545, .0024, .046 if s < 0 else .020, .005))
    cut(sl, *cuts); reg(sl)
    for s in (-1, 1): P([(-.022, .0505), (.108, .0505), (.104, .0535), (-.022, .0535)], .0010, 'metal', x=s * .0143, b=.0003)
    B((.0012, .022, .004), (.0142, .074, .066), 'metal', b=.0004)
    # Kimme (Kerbe) und Korn (Blatt)
    B((.019, .014, .0035), (0, -.035, .0785), 'gunmetal', b=.0007)
    for s in (-1, 1):
        B((.0050, .0075, sz - .079), (s * .0047, -.036, (sz + .079) / 2), 'gunmetal', b=.0005)
        S(.0010, (s * .0047, -.0400, sz - .0028), 'light', n=8)
    B((.0034, .007, sz - .0765), (0, .136, (sz + .0765) / 2), 'gunmetal', b=.0004)
    S(.0011, (0, .1322, sz - .0022), 'light', n=8)
    B((.008, .012, .002), (0, .136, .0782), 'gunmetal', b=.0005)
    B((.016, .004, .026), (0, -.0475, .063), 'polymer', b=.0012)
    for i in range(5): B((.014, .0012, .0022), (0, -.0497, .053 + i * .005), 'polymer', b=.0003)
    # Magazin (steckt im Griff)
    group('mag', (0, -.012, -.010))
    P([(.010, .040), (-.022, .040), (-.022, .018), (-.033, -.058), (-.004, -.058)], .019, 'gunmetal', b=.002)
    P([(-.043, -.0625), (.009, -.0605), (.013, -.068), (.008, -.075), (-.040, -.077)], .0305, 'polymer', b=.0028, seg=2)
    for i in range(3): B((.031, .0035, .0025), (0, -.028 + i * .011, -.076 + i * .0004), 'polymer_tan', b=.0006)
    cartridge(-.020, .043, .0046, .027, n=10)
    common_nodes((0, .159, bz), (.016, .040, .072), (0, -.005, .0778), (0, .106, .0235), (-.0135, .108, .040), (0, -.340, sz), (0, .000, -.071))
    return .136


# ================================================================ R44 Basalt
def basalt():
    bz, sz = .069, .104
    cz = bz - .0135                       # Trommelachse
    group('body')
    fr = P([(-.038, .044), (-.024, .030), (.012, .022), (.070, .024), (.094, .040), (.096, .079), (.082, .0875), (.000, .0875), (-.020, .080), (-.034, .062)],
           .0190, 'gunmetal', b=.003, seg=2, add=False)
    cut(fr, B((.05, .0505, .0505), (0, .0445, cz + .001), 'polymer', b=.006, add=False), w=.0005); reg(fr)
    for s in (-1, 1):
        C(.0215, .006, (s * .004, .0145, cz), 'gunmetal', n=24, b=.0012)
        P([(-.014, .040), (.010, .034), (.012, .066), (-.008, .074), (-.020, .062)], .0016, 'metal', x=s * .0100, b=.0004)
        for y, z in ((-.012, .046), (.002, .068), (.080, .036)): screw((s * .0106, y, z), ('+X' if s > 0 else '-X'), .0032)
    B((.0035, .011, .013), (-.012, .004, cz + .008), 'metal', b=.001)          # Trommelentriegelung
    for i in range(4): B((.004, .0012, .012), (-.0125, -.0005 + i * .0027, cz + .008), 'gunmetal', b=.0003)
    # Lauf achteckig, ventilierte Schiene, Unterlauf
    br = PX(octa(.0225, .0225, bz, .0062), .095, .228, 'metal', b=.0010, add=False)
    cut(br, C(.0058, .05, (0, .222, bz), 'polymer', n=16, b=0, add=False),
            *[slot(s * .0112, .160, bz, .003, .100, .0046) for s in (-1, 1)])
    reg(br)
    bore(.198, bz, .0056)
    ring(.2285, .0062, .0105, .004, bz, m='gunmetal')
    ring(.098, .0118, .0145, .006, bz, m='gunmetal')
    rb = PX([(-.0050, bz + .010), (.0050, bz + .010), (.0045, bz + .022), (-.0045, bz + .022)], .092, .228, 'gunmetal', b=.0007, add=False)
    cut(rb, *[slot(0, .112 + i * .026, bz + .0158, .02, .019, .0058) for i in range(4)]); reg(rb)
    for i in range(9): B((.0092, .0016, .0012), (0, .190 + i * .0038, bz + .0222), 'gunmetal', b=0)
    lug = PX([(-.0075, .040), (.0075, .040), (.0095, .046), (.0095, .060), (-.0095, .060), (-.0095, .046)], .093, .214, 'gunmetal', b=.0018, add=False)
    cut(lug, P([(.190, .02), (.23, .02), (.23, .062)], .05, 'polymer', b=0, add=False),
             *[slot(s * .0095, .132 + i * .034, .050, .006, .026, .0065) for i in range(3) for s in (-1, 1)], w=.0005)
    reg(lug)
    C(.0042, .030, (0, .083, .043), 'metal', n=12)
    for y in (.104, .198):
        screw((-.0096, y, .056), '-X', .0028); screw((.0096, y, .056), '+X', .0028)
    rail(.010, .074, (0, .0962))
    # Visier: Kerbe hinten, Rampenkorn vorne
    B((.019, .011, .004), (0, -.008, .0885), 'gunmetal', b=.0007)
    for s in (-1, 1):
        B((.0048, .0062, sz - .089), (s * .0046, -.009, (sz + .089) / 2), 'gunmetal', b=.0005)
        S(.0010, (s * .0046, -.0124, sz - .003), 'light', n=8)
    B((.0034, .006, sz - .090), (0, .216, (sz + .090) / 2), 'gunmetal', b=.0004)
    P([(.196, .0900), (.2135, .0900), (.2135, sz - .002)], .0034, 'gunmetal', b=.0004)
    S(.0013, (0, .2128, sz - .0024), 'light_red', n=8)
    # Hahn
    P([(-.018, .060), (-.027, .066), (-.042, .090), (-.051, .0925), (-.049, .0975), (-.033, .0955), (-.020, .080), (-.010, .074)], .0085, 'metal', b=.0012)
    for i in range(3): B((.0095, .0022, .0022), (0, -.047 + i * .004, .0968 - i * .0004), 'gunmetal', b=.0004)
    trigger_group(dz=-.004)
    # Holzgriff
    keys = ((.052, -.020, .030, .019), (.040, -.011, .051, .027), (.020, -.006, .046, .030), (-.008, -.008, .048, .033),
            (-.036, -.016, .052, .034), (-.056, -.022, .055, .032), (-.064, -.024, .050, .027))
    loft([[(x, yc + y, z) for x, _, y in L_super(w, d, 24)] for z, yc, d, w in keys], 'wood')
    P([(-.047, -.0635), (-.001, -.0635), (-.003, -.0685), (-.044, -.0685)], .022, 'gunmetal', b=.0018)
    for s in (-1, 1):
        stipple((s * .0161, -.026, -.044), (0, .020, .0), (0, .006, .040), (s, 0, 0), 8, 14, s=.0022, h=.0009, m='wood')
        C(.0062, .0022, (s * .0162, -.006, .012), 'brass', axis='X', n=20)
        C(.0026, .001, (s * .0176, -.006, .012), 'gunmetal', axis='X', n=6)
    # Trommel
    group('bolt', (0, .044, cz))
    R = .0238
    flute = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        dip = max(0, math.cos(6 * (a - math.pi / 2) + math.pi)) ** .6 if math.cos(6 * (a - math.pi / 2)) < 0 else 0
        rr = R - .0050 * dip
        flute.append((math.cos(a) * rr, cz + math.sin(a) * rr))
    fl = PX(flute, .0350, .0672, 'metal', b=.0006, add=False)
    rd = PX([(math.cos(2 * math.pi * i / 36) * R, cz + math.sin(2 * math.pi * i / 36) * R) for i in range(36)], .0215, .0352, 'metal', b=.0009, add=False)
    holes = [(math.cos(math.pi / 2 + i * math.pi / 3) * .0135, cz + math.sin(math.pi / 2 + i * math.pi / 3) * .0135) for i in range(6)]
    for o in (fl, rd):
        cut(o, *[C(.0060, .08, (x, .044, z), 'polymer', n=16, b=0, add=False) for x, z in holes]); reg(o)
    for i in range(6):                     # Rastkerben
        a = math.pi / 2 + i * math.pi / 3 + .32
        B((.0022, .008, .0022), (math.cos(a) * R, .028, cz + math.sin(a) * R), 'gunmetal', rot=(0, -math.degrees(a), 0), b=.0004)
    C(.0042, .050, (0, .044, cz), 'gunmetal', n=12)
    ring(.0345, R - .0012, R + .0006, .0016, cz, m='gunmetal', n=36)
    group('mag', (0, .044, cz))            # Patronen samt Ladestreifen
    for x, z in holes:
        LT([(.0052, 0), (.0066, 0), (.0066, .0016), (.0056, .0016), (.0056, .044)], (x, .0196, z), 'brass', n=14)
        C(.0022, .0006, (x, .0195, z), 'metal', n=10)
    C(.0075, .0022, (0, .0204, cz), 'gunmetal', n=18)
    common_nodes((0, .2305, bz), (.020, .020, bz), (0, .040, .0962), (0, .165, .040), (-.0097, .160, .050), (0, -.315, sz), (0, -.004, -.075))
    return .216


def L_super(w, d, n=16, e=2.6):
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a)
        out.append((math.copysign(abs(c) ** (2 / e), c) * w / 2, 0, math.copysign(abs(s) ** (2 / e), s) * d / 2))
    return out


# ================================================================ RL-3 Donner
def donner():
    tz = .112                  # Rohrachse
    sx, sz = -.092, .146       # Visierlinie links neben dem Rohr
    group('body')
    LT([(.044, -.450), (.0505, -.450), (.0505, .450), (.044, .450)], (0, 0, tz), 'paint', n=36, closed=True)
    for y, w, r in ((-.450, .030, .0545), (-.335, .014, .0535), (-.190, .010, .0530), (.140, .010, .0530), (.300, .014, .0535), (.442, .024, .0560)):
        ring(y, .0500, r, w, tz, m='gunmetal', n=36, ch=.0015)
    for i in range(10):
        a = 2 * math.pi * i / 10
        for y in (-.450, .442):
            C(.0036, .003, (math.cos(a) * (.0553 if y < 0 else .0566), y, tz + math.sin(a) * (.0553 if y < 0 else .0566)), 'metal', n=8, rot=(0, 90 - math.degrees(a), 0))
    # Duese hinten
    LT([(.040, 0), (.070, -.105), (.0745, -.104), (.0745, -.096), (.047, .004), (.047, .012), (.040, .012)], (0, -.455, tz), 'metal', n=36, closed=True)
    for i in range(6):
        a = 2 * math.pi * i / 6 + .26
        T([(math.cos(a) * .052, -.458, tz + math.sin(a) * .052), (math.cos(a) * .073, -.545, tz + math.sin(a) * .073)], .004, 'gunmetal', n=6, smooth=0)
    # Warnring, Waermeschutz
    ring(-.400, .0502, .0512, .018, tz, m='warn', n=36, ch=.0003)
    for y in (-.135, -.075): ring(y, .0500, .0545, .052, tz, m='fabric', n=36, ch=.002)
    for y in (-.155, -.115, -.095, -.055): ring(y, .0535, .0562, .006, tz, m='leather', n=36, ch=.0008)
    # Laengsrippen
    for a in (25, 155):
        for y0, y1 in ((-.32, -.20), (.155, .285)):
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            B((.008, y1 - y0, .006), (c * .051, (y0 + y1) / 2, tz + s * .051), 'gunmetal', rot=(0, 90 - a, 0), b=.0018)
    # Abzugsgehaeuse, Griff
    hs = P([(-.075, .040), (.105, .040), (.135, .066), (-.095, .066)], .038, 'gunmetal', b=.005, seg=2, add=False)
    cut(hs, slot(.019, .020, .052, .006, .10, .010), slot(-.019, .020, .052, .006, .10, .010), w=.0006); reg(hs)
    for y in (-.062, .098):
        ring(y, .0500, .0545, .016, tz, m='gunmetal', n=36, ch=.0012)
        for s in (-1, 1): screw((s * .0192, y, .058), ('+X' if s > 0 else '-X'), .004)
    grip('polymer', top=.044); trigger_group()
    # Stuetzsattel vorne (Hand liegt darunter)
    PX([(-.020, .022), (-.012, .019), (.012, .019), (.020, .022), (.027, .040), (.024, .062), (-.024, .062), (-.027, .040)], .165, .285, 'polymer', b=.0035)
    for i in range(9):
        y = .178 + i * .0118
        for s in (-1, 1): B((.003, .0055, .022), (s * .0262, y, .041), 'rubber', b=.001)
    # Schulterauflage
    PX([(-.040, .048), (-.028, .040), (0, .050), (.028, .040), (.040, .048), (.034, .068), (0, .074), (-.034, .068)], -.320, -.205, 'rubber', b=.005)
    for i in range(7): B((.064, .006, .004), (0, -.308 + i * .0155, .0425), 'rubber', rot=(0, 0, 0), b=.0012)
    # Visiereinheit links: Ausleger, Traeger, Lochkimme, Korn
    for y, zz in ((.020, sz - .022), (.300, sz - .022)):
        B((.046, .022, .010), (-.070, y, zz - .006), 'gunmetal', b=.002)
        B((.012, .034, .040), (-.050, y, zz - .014), 'gunmetal', b=.003)
        screw((-.0562, y - .009, zz - .024), '-X', .004); screw((-.0562, y + .009, zz - .024), '-X', .004)
    T([(-.070, .030, sz - .030), (-.070, .290, sz - .030)], .0045, 'metal', n=8, smooth=0)
    ghost_ring(.020, sz, sz - .022, ri=.0038, ro=.0072, x=sx, ear=.0125)
    front_post(.300, sz, sz - .016, ear=.0100, x=sx)
    B((.012, .026, .007), (sx, .300, sz - .0215), 'gunmetal', b=.001)
    # Optikkasten und Schiene oben
    B((.026, .10, .008), (0, .060, tz + .0520), 'gunmetal', b=.002)
    rail(.015, .105, (0, tz + .0640))
    rail(.310, .380, (-.0590, tz), 'left'); rail(.320, .390, (0, tz - .0600), 'bottom')
    for y in (.345,):
        ring(y, .0500, .0545, .020, tz, m='gunmetal', n=36, ch=.0012)
    for y in (-.260, .360):
        T([(-.050, y - .016, tz - .010), (-.064, y - .010, tz - .022), (-.064, y + .010, tz - .022), (-.050, y + .016, tz - .010)], .003, 'metal', n=6, smooth=0)
    T([(-.064, -.255, tz - .024), (-.068, -.12, tz - .037), (-.068, .12, tz - .040), (-.064, .352, tz - .024)], .0045, 'fabric_dark', n=8)
    # Spannhebel
    group('bolt', (.020, -.052, .052))
    C(.008, .007, (.0225, -.052, .052), 'metal', axis='X', n=16)
    B((.006, .040, .009), (.0255, -.068, .052), 'metal', rot=(8, 0, 0), b=.0016)
    C(.0058, .018, (.0295, -.087, .050), 'warn', axis='X', n=14, b=.0012)
    # Geschoss vorne
    group('mag', (0, .460, tz))
    LT([(.038, 0), (.0425, .006), (.0425, .060), (.052, .078), (.0585, .100), (.0585, .122), (.052, .124), (.052, .132), (.046, .150), (.028, .176), (.014, .186)],
       (0, .385, tz), 'paint_dark', n=36)
    ring(.500, .0575, .0598, .010, tz, m='warn', n=36, ch=.0006)
    ring(.512, .0540, .0565, .006, tz, m='gunmetal', n=36, ch=.0006)
    LT([(.0145, 0), (.0145, .012), (.009, .016), (.009, .030), (.004, .040), (.0015, .042)], (0, .569, tz), 'metal', n=20)
    for i in range(8):
        a = 2 * math.pi * i / 8
        C(.0032, .003, (math.cos(a) * .0585, .488, tz + math.sin(a) * .0585), 'metal', n=8, rot=(0, 90 - math.degrees(a), 0))
    common_nodes((0, .612, tz), (0, -.565, tz), (0, .050, tz + .0640), (0, .355, tz - .0600), (-.0590, .345, tz), (sx, -.055, sz), (0, .228, .019))
    return .300


MODELS = {'w_sperling': sperling, 'w_basalt': basalt, 'w_donner': donner}
