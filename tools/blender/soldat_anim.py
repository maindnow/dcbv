"""Animationen fuer soldat.py: Posen aus Winkelfunktionen, Zwei-Knochen-IK fuer Beine und Arme, als FK-Kurven gebacken (30 fps)."""
import os
import numpy as np, bpy
from soldat import J, PAR, BONES, HF, WREST, SIDES, A, nrm, frame, rx, ry, rz, grip_rest

FPS = 30; pi2 = 2 * np.pi
sin, cos = (lambda t: float(np.sin(pi2 * t))), (lambda t: float(np.cos(pi2 * t)))
def ss(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)
def mix(a, b, w): return a + (b - a) * w
def rot(ax, a): c, s = np.cos(a), np.sin(a); x, y, z = nrm(ax); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def ypr(yaw, pitch, roll=0): return rz(yaw) @ rx(pitch) @ ry(roll)       # yaw + = links, pitch + = nach hinten/oben, roll + = nach rechts
def keys(t, ks):
    """Weiche Interpolation ueber [(zeit, wert)] mit monotonen Tangenten."""
    T = [k[0] for k in ks]; V = [np.asarray(k[1], float) for k in ks]
    if t <= T[0]: return V[0]
    if t >= T[-1]: return V[-1]
    i = max(j for j in range(len(T) - 1) if T[j] <= t); h = T[i + 1] - T[i]; w = (t - T[i]) / h
    def tan(j):
        if j == 0 or j == len(T) - 1: return V[0] * 0
        a, b = (V[j] - V[j - 1]) / (T[j] - T[j - 1]), (V[j + 1] - V[j]) / (T[j + 1] - T[j]); return np.where(a * b > 0, 2 * a * b / np.where(a + b == 0, 1, a + b), 0)
    return (2 * w**3 - 3 * w**2 + 1) * V[i] + (w**3 - 2 * w**2 + w) * h * tan(i) + (3 * w**2 - 2 * w**3) * V[i + 1] + (w**3 - w**2) * h * tan(i + 1)

def q_of(R):
    from mathutils import Matrix; q = Matrix(R.tolist()).to_quaternion(); return np.array([q.w, q.x, q.y, q.z])
def hkeys(t, ks):
    """Handbahn: ks = [(zeit, r_[ort, handachse, daumen])]. Drehung ueber Quaternionen auf kuerzestem Weg."""
    from mathutils import Quaternion; out = []; last = None
    for tm, v in ks:
        q = q_of(frame(v[3:6], v[6:9])); q = -q if last is not None and q @ last < 0 else q; last = q; out.append((tm, np.r_[v[:3], q]))
    x = keys(t, out); R = np.array(Quaternion(nrm(x[3:])).to_matrix()); return x[:3], R[:, 1], R[:, 2]
REACH, TW = {}, {}
def ik(o, t, pole, l1, l2, tag):
    d = t - o; n = np.linalg.norm(d); REACH[tag] = max(REACH.get(tag, 0), n / (l1 + l2)); n2 = min(n, (l1 + l2) * .997); ax = d / (n + 1e-9)
    b = nrm(pole - ax * (pole @ ax)); a = (l1 * l1 - l2 * l2 + n2 * n2) / (2 * n2); return o + ax * a + b * np.sqrt(max(0, l1 * l1 - a * a)), o + ax * n2, b
def seg(o, m, e, b, o0, m0, e0, b0):
    h, h0 = np.cross(nrm(e - o), b), np.cross(nrm(e0 - o0), b0); return frame(m - o, h) @ frame(m0 - o0, h0).T, frame(e - m, h) @ frame(e0 - m0, h0).T
def bend0(o, m, e): ax = nrm(e - o); q = m - o; return nrm(q - ax * (q @ ax))

GUARD = dict(p=A(0, .305, .036), y=A(.66, .42, .62), t=A(-.30, 1, -.10))      # linke Hand am Vorderschaft, im Waffen-Rahmen
def pose(hips=(0, 0, .93), hr=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), head=(0, -4, 6), feet=None, gun=None, handR=None, handL=None, shrug=(0, 0), elR=(.75, -.35, -1), elL=(-.55, -.1, -1)):
    """Winkel absolut in Weltachsen (yaw, pitch, roll). feet[S] = (Knoechel, yaw, pitch, zehen, kniepol). shrug = Schulter vor (L, R)."""
    D, P = {}, {}; D['hips'] = ypr(*hr); D['spine'] = ypr(*spine); D['brust'] = ypr(*chest); D['kopf'] = ypr(*head)
    D['neck'] = ypr(*[a * .5 + b * .5 for a, b in zip(chest, head)]); P['hips'] = A(*hips)
    for b in ('spine', 'brust', 'neck', 'kopf'): p = PAR[b]; P[b] = P[p] + D[p] @ (J[b] - J[p])
    C, Dc = P['brust'], D['brust']
    for k, (S, s) in enumerate(SIDES.items()):
        c, u = 'clavicle_' + S, 'upperarm_' + S; P[c] = C + Dc @ (J[c] - J['brust']); g = shrug[k]; D[c] = Dc @ rz(s * g) @ ry(-s * abs(g) * .35); P[u] = P[c] + D[c] @ (J[u] - J[c])
    if gun is not None: gp, gR = gun; D['hand_R'] = gR @ WREST.T; P['hand_R'] = gp - D['hand_R'] @ (grip_rest('R') - J['hand_R'])
    else: w, y, t = handR; D['hand_R'] = frame(y, t) @ HF['R'].T; P['hand_R'] = np.asarray(w, float)
    if handL is None: handL = GUARD
    if isinstance(handL, dict):
        D['hand_L'] = frame(gR @ handL['y'], gR @ handL['t']) @ HF['L'].T; P['hand_L'] = gp + gR @ handL['p'] - D['hand_L'] @ (grip_rest('L') - J['hand_L'])
    else: w, y, t = handL; D['hand_L'] = frame(y, t) @ HF['L'].T; P['hand_L'] = np.asarray(w, float)
    for S, el in (('R', elR), ('L', elL)):
        u, f, h = 'upperarm_' + S, 'forearm_' + S, 'hand_' + S; e, w, b = ik(P[u], P[h], nrm(D['brust'] @ A(*el) * .5 + A(*el) * .5), .295, .27, 'arm' + S); P[f] = e; P[h] = w
        D[u], D[f] = seg(P[u], e, w, b, J[u], J[f], J[h], bend0(J[u], J[f], J[h]))
        ax = nrm(w - e); a, c = D[f] @ HF[S][:, 2], D[h] @ HF[S][:, 2]; a, c = nrm(a - ax * (a @ ax)), nrm(c - ax * (c @ ax)); tw = np.arctan2(np.cross(a, c) @ ax, a @ c); D[f] = rot(ax, tw * .5) @ D[f]; TW[S] = max(TW.get(S, 0), abs(np.degrees(tw)))
    for S, s in SIDES.items():
        t, k, f, z = (f'{x}_{S}' for x in ('thigh', 'shin', 'foot', 'toe')); an, yaw, pit, toe, pole = feet[S]; P[t] = P['hips'] + D['hips'] @ (J[t] - J['hips'])
        kn, fo, b = ik(P[t], np.asarray(an, float), np.asarray(pole, float), np.linalg.norm(J[k] - J[t]), np.linalg.norm(J[f] - J[k]), 'bein'); P[k] = kn; P[f] = fo
        D[t], D[k] = seg(P[t], kn, fo, b, J[t], J[k], J[f], bend0(J[t], J[k], J[f])); D[f] = rz(yaw) @ rx(pit); D[z] = rz(yaw) @ rx(toe)
    return P['hips'], D

# ------------------------------------------------------------------ Bausteine
ANK = .095; HEEL, BALL = A(0, -.073, -ANK), A(0, .137, -ANK)
def foot_at(c, yaw, ph):
    """Knoechel, wenn der Fuss flach mit Knoechel ueber c (xy) stuende; ph > 0 rollt ueber die Ferse, ph < 0 ueber den Ballen."""
    pv = HEEL if ph > 0 else BALL; return A(c[0], c[1], ANK) + rz(yaw) @ (pv - rx(ph) @ pv)
def gait(u, v, T, S, mv, base, yaw, land=18, off=-38, lift=.09, kick=10, peak=.75, fwd=0.):
    """Ein Fuss, u = Phase ab Aufsetzen. Bodenkontakt laeuft exakt mit -v; Schwung als Hermite mit passenden Tangenten."""
    u %= 1; mv = A(*mv, 0); base = A(*base, 0)
    def st(x):
        ph = land * (1 - ss(x / (S * .22))) if x < S * .22 else off * ss((x - S * .5) / (S * .5)) ** 1.25 if x > S * .5 else 0.
        return foot_at(base + mv * (v * T * (S / 2 - x) + fwd), yaw, ph), ph
    if u < S: a, ph = st(u); toe = max(ph, 0)
    else:
        w = (u - S) / (1 - S); e = 1e-4; p0, f0 = st(S - 1e-9); p1, f1 = st(0); m0 = (p0 - st(S - e)[0]) / e * (1 - S); m1 = (st(e)[0] - p1) / e * (1 - S); m0[2] *= .35; m1[2] *= .35
        a = (2 * w**3 - 3 * w**2 + 1) * p0 + (w**3 - 2 * w**2 + w) * m0 + (3 * w**2 - 2 * w**3) * p1 + (w**3 - w**2) * m1; a[2] += lift * np.sin(np.pi * w ** peak) ** 1.3
        ph = f0 + (f1 - f0) * ss(w * 1.05) - (kick * np.sin(np.pi * w * 1.5) ** 2 if w < .667 else 0); toe = ph * ss(w * 3)
    return a, yaw, ph, toe, rz(yaw) @ A(0, 1, .12)
def stand(x, y, yaw): return A(x, y, ANK), yaw, 0, 0, rz(yaw) @ A(0, 1, .1)
def brust_pos(h, hr, sp): c = A(*h) + ypr(*hr) @ (J['spine'] - J['hips']); return c + ypr(*sp) @ (J['brust'] - J['spine'])
def ready(h, hr, sp, ch, off=(.085, .315, .245), yaw=0, pitch=0, roll=0):
    """Gewehr an der Schulter: Griffpunkt relativ zum Brustknochen, Lauf in Weltrichtung."""
    lean = -np.radians(ch[1]); return brust_pos(h, hr, sp) + A(off[0], off[1] + .12 * lean, off[2] - .03 * lean), ypr(yaw, pitch, roll)
STAND = lambda: {'L': stand(-.13, .15, 4), 'R': stand(.14, -.17, -32)}

def c_idle(t, n):
    b, b2 = sin(t), sin(2 * t + .1); h = (.012 * b, -.02, .918 + .003 * b2); hr = (-22, -2, .8 * b); sp = (-26, -7, 0); ch = (-30, -9 + b2, 0)
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(-2 + 1.5 * sin(t + .2), -12, 12), feet=STAND(), gun=ready(h, hr, sp, ch, (.085 + .002 * b, .315, .245 + .005 * b2), .5 * b, .4 * b2), shrug=(18, 6))
def loco(v, S, z, bob, lean, sway=.022, hipyaw=7, chestyaw=5, step=.075, run=False, ld=18, off=-38, lift=.09, kick=10, peak=.75, fwd=.02, off3=(.085, .315, .245), headp=-11, cy0=-14):
    def f(t, n):
        T = n / FPS; bz = (-bob if run else bob) * cos(2 * (t - S / 2)); h = (-sway * cos(t - S / 2), 0, z + bz)
        hr = (-hipyaw * cos(t) + cy0 * .35, lean * .45, 2.2 * cos(t - S / 2 - .06)); sp = (cy0 * .7 - 1, lean * .8, -.5 * cos(t - S / 2)); ch = (cy0 + chestyaw * cos(t), lean + 1.2 * cos(2 * t), -1.2 * cos(t - S / 2))
        g = ready(h, hr, sp, ch, (off3[0] + .006 * sin(t), off3[1], off3[2] - .4 * bz + .004 * sin(2 * t)), 1.6 * sin(t), .9 * cos(2 * t + .1), 1.2 * sin(t))
        ft = {'L': gait(t, v, T, S, (0, 1), (-step, 0), 4, ld, off, lift, kick, peak, fwd), 'R': gait(t + .5, v, T, S, (0, 1), (step, 0), -5, ld, off, lift, kick, peak, fwd)}
        return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(0, headp, 10), feet=ft, gun=g, shrug=(16, 6))
    return f
c_walk = loco(1.9, .54, .888, .014, -9, fwd=-.03)
c_run = loco(4.2, .30, .850, .026, -14, .014, 10, 6, .060, True, 8, -46, .20, 34, .62, -.08, headp=-9)
_spr = loco(6.2, .24, .850, .030, -22, .010, 14, 11, .050, True, 4, -52, .30, 46, .60, -.10)
def c_sprint(t, n):
    """Gewehr quer vor der Brust, pendelt gegen die Beine."""
    d = _spr(t, n); s = cos(t); C = A(*d['hips']) + A(0, .06, .28); d['gun'] = (C + A(.150 + .028 * s, .235 + .055 * s, .035 + .02 * cos(2 * t)), ypr(52 + 7 * s, 27 + 5 * s, -12))
    d.update(head=(0, -5 + 2 * cos(2 * t), 0), handL=dict(GUARD, p=A(0, .30, .03)), shrug=(8, 6)); return d
_bck = loco(1.9, .58, .885, .012, -7, .020, 5, 3, .085, False, 14, -26, .07, 4, .9, -.02)
def c_back(t, n): return _bck(-t, n)
def strafe(s):
    def f(t, n):
        T = n / FPS; S = .58; y = -s * 38; bz = .014 * cos(2 * (t - S / 2)); h = (0, -.01, .878 + bz); hr = (y * .75 - 5 * cos(t) * s, -4, s * 2); sp = (y * .42 - 6, -7, 0); ch = (-16, -9, -s)
        ft = {'L': gait(t, 1.9, T, S, (s, 0), (0, .085 * s + .02), y - 4 * s + 6, 8, -24, .065, 6, .8), 'R': gait(t + .5, 1.9, T, S, (s, 0), (0, -.085 * s + .02), y - 6, 8, -24, .065, 6, .8)}
        return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(0, -9, 10), feet=ft, gun=ready(h, hr, sp, ch, (.085, .315, .245 - .4 * bz), 1.2 * sin(t), .8 * cos(2 * t), sin(t)), shrug=(17, 6))
    return f
def c_crouch(t, n):
    b, b2 = sin(t), sin(2 * t + .1); h = (.02 + .006 * b, -.10, .46 + .003 * b2); hr = (-24, -8, 0); sp = (-26, -15, 0); ch = (-28, -14 + b2, 0)
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(-1 + 1.5 * sin(t + .2), -10, 10), gun=ready(h, hr, sp, ch, (.085, .315, .235 + .004 * b2), .5 * b, .4 * b2), shrug=(18, 6), elL=(-.45, .1, -1),
                feet={'L': stand(-.15, .20, 8), 'R': (foot_at((.15, -.13), -20, -40), -20, -40, 0, A(.28, 1, -.45))})
c_cwalk = loco(1.6, .60, .635, .012, -24, .020, 7, 4, .10, False, 12, -32, .08, 6, .8, .05, off3=(.085, .315, .225))
def c_reload(t, n):
    h = (.005, -.02, .915); hr = (-20, -2, 0); sp = (-22, -7, 0); ch = (-25, float(keys(t, [(0, -9), (.2, -12), (.8, -12), (1, -9)])), 0); k = ss(t / .14) * (1 - ss((t - .86) / .14))
    kick = .022 * np.exp(-((t - .655) / .02) ** 2) + .012 * np.exp(-((t - .80) / .02) ** 2); gp, gR = ready(h, hr, sp, ch, (.085 - .02 * k, .315 - .045 * k, .185 - .045 * k + kick), 9 * k, 17 * k + kick * 160, -24 * k); C = brust_pos(h, hr, sp); Rc = ypr(*ch)
    q = lambda p, y, z: np.concatenate([gp + gR @ A(*p), gR @ nrm(y), gR @ nrm(z)]); w = lambda p, y, z: np.concatenate([C + Rc @ A(*p), Rc @ nrm(y), Rc @ nrm(z)])
    gd = q(GUARD['p'], GUARD['y'], GUARD['t']); mg = q((0, .105, -.085), (.62, .55, .55), (-.75, .25, .62)); lo = q((-.04, .07, -.24), (.6, .55, .5), (-.75, .3, .6)); pc = w((-.075, .215, -.015), (.55, .35, -.75), (-.7, .6, -.1)); bo = q((-.035, .10, .075), (.80, .55, .15), (-.35, .3, .88))
    vp, vy, vt = hkeys(t, [(0, gd), (.04, gd), (.17, mg), (.21, mg), (.30, lo), (.42, pc), (.47, pc), (.60, lo), (.655, mg), (.69, mg), (.78, bo), (.82, bo + np.r_[gR @ A(0, -.05, 0), np.zeros(6)]), (.95, gd), (1, gd)])
    Dl = frame(vy, vt) @ HF['L'].T; wr = vp - Dl @ (grip_rest('L') - J['hand_L'])
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(-2 + 6 * k, -12 - 7 * k, 12 - 4 * k), feet=STAND(), gun=(gp, gR), handL=(wr, vy, vt), shrug=(18 - 8 * k, 6))
def c_throw(t, n):
    """Wurf mit links, das Gewehr bleibt in der rechten Hand."""
    K = lambda *a: keys(t, a); F = lambda *a: float(keys(t, a)); hy = F((0, -20), (.40, 26), (.58, -34), (.8, -30), (1, -20)); cy = F((0, -26), (.22, -18), (.42, 44), (.58, -48), (.75, -44), (1, -26)); cp = F((0, -9), (.40, 9), (.60, -24), (.75, -20), (1, -9))
    h = K((0, (.005, -.02, .915)), (.40, (.02, -.09, .895)), (.60, (-.01, .07, .885)), (1, (.005, -.02, .915))); hr = (hy, cp * .3, 0); sp = (hy * .4 + cy * .6, cp * .7, 0); ch = (cy, cp, F((0, 0), (.42, 6), (.6, -6), (1, 0))); k = ss(t / .22) * (1 - ss((t - .74) / .26))
    C = brust_pos(h, hr, sp); g0 = ready(h, hr, sp, ch); g = (mix(g0[0], C + ypr(cy * .5, 0) @ A(.21, .27, .02), k), ypr(12 * k, 34 * k, -8 * k)); Rc = ypr(*ch); Dl = frame(g[1] @ GUARD['y'], g[1] @ GUARD['t']) @ HF['L'].T
    gw = np.concatenate([g[0] + g[1] @ GUARD['p'] - Dl @ (grip_rest('L') - J['hand_L']), g[1] @ nrm(GUARD['y']), g[1] @ nrm(GUARD['t'])]); w = lambda p, y, z: np.concatenate([C + Rc @ A(*p), Rc @ nrm(y), Rc @ nrm(z)])
    v = hkeys(t, ((0, gw), (.17, w((-.13, .22, 0), (.6, .4, -.5), (-.4, .6, .5))), (.30, w((-.36, .05, .16), (-.3, .1, .9), (.2, -.9, .2))), (.43, w((-.36, -.17, .33), (-.1, -.5, .8), (.55, -.8, -.2))), (.51, w((-.27, .16, .52), (0, .35, .95), (.7, -.6, .2))), (.58, w((-.13, .44, .34), (.1, .9, .3), (.85, -.2, .5))), (.68, w((.05, .38, 0), (.3, .7, -.6), (.8, .1, .5))), (1, gw)))
    heel = -F((0, 0), (.42, 0), (.6, 34), (.78, 28), (1, 0))
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(-2, -12 + F((0, 0), (.4, 13), (.6, 3), (1, 0)), 12 - 9 * k), gun=g, handL=v, shrug=(18 - 6 * k, 6), elL=tuple(mix(A(-.55, -.1, -1), A(-1, -.3, -.45), k)), feet={'L': stand(-.13, .17, 4), 'R': (foot_at((.14, -.19), -30, heel), -30, heel, 0, rz(-26) @ A(0, 1, .1))})
def c_sit(t, n):
    """Hueftknochen 0.5 m ueber dem Ursprung, Haende am Lenkrad."""
    b, b2 = sin(t), sin(2 * t); h = (0, 0, .50 + .003 * b2); hr = (0, 10, .6 * b); sp = (0, 9, .8 * b); ch = (b, 4 + .8 * b2, b)
    hd = lambda s: (A(s * .165, .355, .815 + s * .165 * np.sin(np.radians(3 * b))), A(-s * .30, .80, .45), A(-s * .45, -.35, .85))
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(3 * sin(t + .15), -3, .5 * b), handR=hd(1), handL=hd(-1), feet={S: (A(s * .15, .50, .125), -s * 6, 14, 14, A(s * .22, .3, 1)) for S, s in SIDES.items()}, elR=(.6, -.2, -1), elL=(-.6, -.2, -1), shrug=(7, 7))
def c_swim(t, n):
    """Brustschwimmen: Koerper schraeg, Wasserlinie rund 1.35 m ueber dem Ursprung."""
    h = (0, -.32 + .02 * sin(t), 1.03 + .025 * cos(t)); hr = (0, -62 + 3 * sin(t), 0); sp = (0, -58 + 4 * sin(t + .1), 0); ch = (0, -50 + 7 * sin(t + .12), 0); Rc = ypr(*ch); C = brust_pos(h, hr, sp); Hh = ypr(*hr); ft = {}
    p = keys(t, [(0, (.09, .06, .74)), (.28, (.44, .20, .52)), (.50, (.34, .30, .12)), (.70, (.12, .30, .16)), (1, (.09, .06, .74))]); y = keys(t, [(0, (0, .1, 1)), (.28, (.6, .3, .6)), (.5, (-.2, .9, .2)), (.7, (-.3, .5, .8)), (1, (0, .1, 1))]); z = keys(t, [(0, (-1, .2, 0)), (.28, (-.5, -.5, .6)), (.5, (-.8, .1, .5)), (.7, (-1, .3, .1)), (1, (-1, .2, 0))])
    hd = lambda s: (C + Rc @ (p * A(s, 1, 1)), Rc @ (y * A(s, 1, 1)), Rc @ (z * A(s, 1, 1)))
    for S, s in SIDES.items():
        q = keys(t, [(0, (.10, -.04, -.80)), (.45, (.11, -.02, -.79)), (.68, (.13, -.12, -.52)), (.84, (.27, -.05, -.66)), (1, (.10, -.04, -.80))]); pit = float(keys(t, [(0, -62), (.5, -60), (.7, -30), (.85, -25), (1, -62)])) + hr[1]; ft[S] = (A(*h) + Hh @ (q * A(s, 1, 1)), -s * 12, pit, pit, Hh @ A(s * .55, 1, .1))
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(0, -10 - 5 * sin(t), 0), handR=hd(1), handL=hd(-1), feet=ft, elR=(1, -.2, -.4), elL=(-1, -.2, -.4), shrug=(8, 8))
def c_fall(t, n):
    h = (0, -.02, .97); hr = (-6 + 3 * sin(t), -9, 3 * cos(t)); sp = (-4, -13, 0); ch = (-4 - 4 * sin(t), -15 + 2 * cos(t), -3 * cos(t)); C = A(*h) + A(0, .06, .28); w = .035; ft = {}
    for S, s in SIDES.items(): o = 0 if s < 0 else .5; pit = (-18 if s < 0 else -34) + 8 * sin(t); ft[S] = (A(s * .16, (.10 if s < 0 else -.16) + .07 * sin(t + o), (.30 if s < 0 else .24) + .05 * cos(t + o)), -s * 8, pit, pit, A(s * .25, 1, .1))
    return dict(hips=h, hr=hr, spine=sp, chest=ch, head=(0, -14, 0), gun=(C + A(.27 + w * sin(t), .27, .05 + w * cos(t)), ypr(-8, 22 + 5 * sin(t), 10)), handL=(C + A(-.46 + .04 * cos(t), .16 + .05 * sin(t), .20 + .06 * sin(t)), A(-.75, .45, .45), A(.35, .8, .3)), feet=ft, elL=(-.4, -.8, -.7), elR=(.8, -.6, -.5), shrug=(6, 6))
def dead(ks, fk, hR, hL, poles):
    """Sterbeclip: ks = [(t, hips, hr, spine, chest, head)], fk[S] = [(t, knoechel, yaw, pitch, zehen, pol)], Haende (t, ort, y, daumen) im Brust-Rahmen."""
    _, h0, hr0, sp0, ch0, hd0 = ks[0]; g0 = ready(h0, hr0, sp0, ch0); C0 = brust_pos(h0, hr0, sp0); R0 = ypr(*ch0); D0 = pose(hips=h0, hr=hr0, spine=sp0, chest=ch0, head=hd0, feet=STAND(), gun=g0, shrug=(18, 6))[1]; start = {}
    for S, gp in (('R', g0[0]), ('L', g0[0] + g0[1] @ GUARD['p'])): Dh = D0['hand_' + S]; start[S] = np.concatenate([R0.T @ (gp - Dh @ (grip_rest(S) - J['hand_' + S]) - C0), R0.T @ Dh @ HF[S][:, 1], R0.T @ Dh @ HF[S][:, 2]])
    def f(t, n):
        h, hr, sp, ch, hd = (keys(t, [(k[0], k[i]) for k in ks]) for i in range(1, 6)); C = brust_pos(h, hr, sp); Rc = ypr(*ch); ft = {}; out = {}
        for S in SIDES: q = keys(t, [(k[0], np.r_[k[1], k[2], k[3], k[4], k[5]]) for k in fk[S]]); ft[S] = (q[:3], q[3], q[4], q[5], q[6:9])
        for S, l in (('R', hR), ('L', hL)): v = hkeys(t, [(0, start[S])] + [(k[0], np.r_[k[1], nrm(k[2]), nrm(k[3])]) for k in l]); out[S] = (C + Rc @ v[0], Rc @ v[1], Rc @ v[2])
        w = ss(t * 3); return dict(hips=h, hr=hr, spine=sp, chest=ch, head=hd, feet=ft, handR=out['R'], handL=out['L'], shrug=(18 * (1 - w) + 4 * w, 6), elR=tuple(mix(A(.75, -.35, -1), A(*poles[0]), w)), elL=tuple(mix(A(-.55, -.1, -1), A(*poles[1]), w)))
    return f
I0 = (0, (0, -.02, .918), (-22, -2, 0), (-26, -7, 0), (-30, -9, 0), (-2, -12, 12)); PL, PR = (-.07, 1, .1), (.53, .85, .1)
# 1: Treffer von vorn, faellt nach hinten auf den Rucksack
c_d1 = dead([I0, (.10, (.01, -.06, .905), (-20, 6, 0), (-22, 12, 0), (-16, 20, -4), (-6, 26, -4)), (.30, (.03, -.26, .74), (-14, 8, 3), (-12, 14, 3), (-10, 18, 4), (-6, -6, 8)), (.52, (.05, -.50, .30), (-8, 24, 4), (-8, 32, 4), (-6, 38, 4), (-4, 18, 6)),
             (.66, (.05, -.60, .205), (-6, 50, 3), (-6, 53, 3), (-4, 54, 3), (0, 44, 6)), (.80, (.05, -.62, .200), (-6, 68, 3), (-6, 62, 3), (-4, 57, 3), (10, 78, 10)), (1, (.05, -.62, .198), (-6, 72, 3), (-6, 63, 3), (-4, 55, 3), (24, 70, 14))],
            {'L': [(0, (-.13, .15, ANK), 4, 0, 0, PL), (.30, (-.14, .15, ANK), 6, 0, 0, PL), (.55, (-.17, .10, ANK), 12, 0, 0, (-.2, .5, 1)), (.72, (-.20, .10, .105), 18, 12, 12, (-.45, .3, 1)), (1, (-.24, .15, .110), 26, 38, 38, (-.9, .2, .8))],
             'R': [(0, (.14, -.17, ANK), -32, 0, 0, PR), (.18, (.15, -.17, ANK), -30, 0, 0, PR), (.34, (.16, .02, .16), -22, 10, 10, (.3, .8, .4)), (.55, (.17, .20, .22), -20, 30, 30, (.2, .6, 1)), (.75, (.19, .20, .105), -28, 60, 60, (.3, .2, 1)), (1, (.20, .20, .105), -42, 66, 66, (.5, .1, 1))]},
            [(.14, (.30, .34, .22), (.2, .8, .6), (-.4, -.4, .8)), (.40, (.48, .26, .30), (.7, .4, .6), (-.3, .6, .5)), (.72, (.50, -.06, .14), (.85, .1, .35), (-.2, .9, .2)), (1, (.47, -.17, .06), (.85, -.05, .25), (-.2, .9, .2))],
            [(.14, (-.28, .38, .26), (-.1, .7, .7), (.5, -.3, .7)), (.40, (-.44, .24, .36), (-.6, .3, .8), (.3, .8, .3)), (.72, (-.45, -.08, .34), (-.6, 0, .8), (.2, 1, .1)), (1, (-.42, -.20, .30), (-.6, -.05, .8), (.2, 1, .1))], ((.7, -1, -.2), (-.7, -1, -.2)))
# 2: sackt auf die Knie, kippt nach vorn auf die Brust
c_d2 = dead([I0, (.12, (0, -.03, .88), (-20, -10, 0), (-22, -22, 0), (-20, -30, 4), (-8, -34, 6)), (.36, (0, -.02, .575), (-12, 0, 2), (-12, -8, 2), (-10, -14, 4), (-6, -34, 8)), (.50, (0, .03, .555), (-10, -8, 2), (-10, -16, 3), (-9, -24, 4), (-4, -46, 8)),
             (.72, (0, .20, .43), (-8, -48, 3), (-8, -66, 4), (-8, -74, 5), (-4, -70, 8)), (.82, (0, .27, .30), (-8, -82, 3), (-8, -86, 4), (-8, -88, 5), (14, -86, 8)), (1, (0, .28, .205), (-8, -86, 3), (-8, -87, 4), (-8, -88, 5), (34, -84, 6))],
            {'L': [(0, (-.13, .15, ANK), 4, 0, 0, PL), (.20, (-.13, .10, .11), 4, -12, 0, PL), (.38, (-.13, -.34, .165), 4, -72, -5, (-.1, 1, -.5)), (.55, (-.13, -.36, .17), 4, -88, -30, (-.1, 1, -.5)), (.75, (-.14, -.46, .155), 8, -125, -115, (-.6, .5, -1)), (1, (-.16, -.52, .135), 16, -150, -150, (-1, .2, -.35))],
             'R': [(0, (.14, -.17, ANK), -32, 0, 0, PR), (.20, (.14, -.19, .12), -24, -22, 0, PR), (.38, (.14, -.40, .165), -12, -76, -5, (.1, 1, -.5)), (.55, (.14, -.40, .17), -10, -90, -30, (.1, 1, -.5)), (.75, (.16, -.46, .155), -14, -125, -115, (.6, .5, -1)), (1, (.20, -.50, .135), -24, -150, -150, (1, .2, -.35))]},
            [(.16, (.20, .26, .04), (0, .8, .3), (-.3, -.2, .9)), (.42, (.26, .12, -.16), (.2, .6, -.6), (-.4, .7, .4)), (.62, (.34, .30, .10), (.3, .8, .4), (-.7, .1, .7)), (.80, (.42, .14, .30), (.5, .1, .85), (-.9, .1, .4)), (1, (.43, .12, .31), (.5, .05, .85), (-.9, .1, .4))],
            [(.16, (-.08, .24, 0), (.6, .5, .1), (-.2, .4, .8)), (.42, (-.07, .20, -.10), (.7, .4, -.2), (0, .5, .8)), (.62, (-.24, .32, .08), (-.1, .8, .4), (.7, .1, .7)), (.80, (-.38, .14, -.02), (-.6, .1, -.6), (.6, .1, -.7)), (1, (-.40, .11, -.06), (-.6, .05, -.6), (.6, .05, -.7))], ((1, -.2, -.5), (-1, -.2, -.3)))

# Bilder, Funktion, Schleife
CLIPS = {'idle': (90, c_idle, 1), 'walk': (24, c_walk, 1), 'run': (20, c_run, 1), 'sprint': (17, c_sprint, 1), 'strafe_L': (20, strafe(-1), 1), 'strafe_R': (20, strafe(1), 1), 'back': (24, c_back, 1),
         'crouch': (90, c_crouch, 1), 'crouch_walk': (26, c_cwalk, 1), 'reload': (72, c_reload, 0), 'throw': (36, c_throw, 0), 'sit': (60, c_sit, 1), 'swim': (45, c_swim, 1), 'fall': (30, c_fall, 1), 'death_1': (48, c_d1, 0), 'death_2': (54, c_d2, 0)}

def world(hp, D):
    P = {'hips': hp}
    for b in BONES[1:]: p = PAR[b]; P[b] = P[p] + D[p] @ (J[b] - J[p])
    return P
def lbs(V, W, hp, D):
    P = world(hp, D); o = np.zeros_like(V)
    for i, b in enumerate(BONES): w = W[:, i]; k = w > 0; o[k] += w[k, None] * ((V[k] - J[b]) @ D[b].T + P[b])
    return o
def mesh_np(names=('koerper', 'kopf_helm')):
    V = []; W = []
    for n in names:
        o = bpy.data.objects[n]; v = np.array([x.co for x in o.data.vertices]); w = np.zeros((len(v), len(BONES))); mp = [BONES.index(g.name) for g in o.vertex_groups]
        for x in o.data.vertices:
            for g in x.groups: w[x.index, mp[g.group]] = g.weight
        V.append(v); W.append(w)
    return np.concatenate(V), np.concatenate(W)
def frames(name, V, W):
    """Alle Bilder eines Clips; Sterbeclips werden falls noetig auf den Boden gehoben."""
    n, f, loop = CLIPS[name]; out = [pose(**f((i % n if loop else i) / n, n)) for i in range(n + 1)]
    if name.startswith('death'):
        lift = np.array([max(0, .004 - lbs(V, W, *o)[:, 2].min()) for o in out]); k = np.array([1, 2, 3, 2, 1.]) / 9; lift = np.maximum(lift, np.convolve(np.pad(lift, 2, 'edge'), k, 'valid')); out = [(h + A(0, 0, l), D) for (h, D), l in zip(out, lift)]; print('  Boden-Korrektur', name, 'max %.3f m' % lift.max())
    return out

def bake(ar, only=None):
    sc = bpy.context.scene; sc.render.fps = FPS; R0 = {b: np.array(ar.data.bones[b].matrix_local.to_3x3()) for b in BONES}; V, W = mesh_np(); ar.animation_data_create()
    for b in ar.pose.bones: b.rotation_mode = 'QUATERNION'
    for name, (n, _, loop) in CLIPS.items():
        if only and name not in only: continue
        REACH.clear(); TW.clear(); fr = frames(name, V, W); act = bpy.data.actions.new(name); act.use_fake_user = True; ar.animation_data.action = act; tr = {b: [] for b in BONES}; loc = []
        for hp, D in fr:
            for b in BONES: q = q_of(R0[b].T @ (D[PAR[b]].T if PAR[b] else np.eye(3)) @ D[b] @ R0[b]); tr[b].append(-q if tr[b] and q @ tr[b][-1] < 0 else q)
            loc.append(R0['hips'].T @ (hp - J['hips']))
        for path, arr in [(f'pose.bones["{b}"].rotation_quaternion', tr[b]) for b in BONES] + [('pose.bones["hips"].location', loc)]:
            arr = np.array(arr)
            for i in range(arr.shape[1]):
                fc = act.fcurve_ensure_for_datablock(ar, path, index=i); fc.keyframe_points.add(len(arr)); fc.keyframe_points.foreach_set('co', np.stack([np.arange(len(arr)), arr[:, i]], 1).ravel()); fc.update()
        zs = [lbs(V[::2], W[::2], *o)[:, 2].min() for o in fr]; mx = max((np.degrees(np.arccos(np.clip((np.trace(a[1][b].T @ c[1][b]) - 1) / 2, -1, 1))), b) for a, c in zip(fr, fr[1:]) for b in BONES)
        print(f"{name:12s} {n / FPS:.2f}s  tiefster Punkt {min(zs):+.3f}..{max(zs):+.3f}  Reichweite Bein {REACH['bein']:.3f} ArmL {REACH['armL']:.3f} ArmR {REACH['armR']:.3f}  Drall L {TW['L']:.0f} R {TW['R']:.0f}  max Drehung/Bild {mx[0]:.0f} {mx[1]}")
    a = bpy.data.actions.get('idle') or act; ar.animation_data.action = a; sc.frame_start = 0; sc.frame_end = 90; sc.frame_set(0)

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_materials='EXPORT', export_animations=True, export_animation_mode='ACTIONS', export_skins=True, export_def_bones=False, export_force_sampling=True, export_optimize_animation_size=True, export_extras=False, export_cameras=False, export_lights=False)
    print('EXPORT', path, os.path.getsize(path) // 1024, 'KB')
