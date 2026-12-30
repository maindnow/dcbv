"""DCBV Soldat: Koerper aus Distanzfeldern (SDF), Ausruestung, Skelett, Animationen. Eigener Entwurf.

Aufruf: /home/user/.venv-bpy/bin/python tools/blender/soldat.py
Ablauf: SDF -> Surface Nets -> DECIMATE -> Hartteile -> Masken -> Gewichte -> Clips -> GLB.
Blender-Achsen: +Y vorne, +X rechts, +Z oben. Suffix _R = +X.
"""
import os, sys, math
for _v in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS'): os.environ.setdefault(_v, '1')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, bmesh
from mathutils import Matrix, Vector
import dcbv_lib as L

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/models/soldat.glb'))
A = lambda *v: np.array(v, float)
def nrm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def frame(a, b):
    """Spalten: x = rechts, y = a, z = b (orthogonalisiert)."""
    y = nrm(a); x = nrm(np.cross(y, b)); return np.stack([x, y, np.cross(x, y)], 1)

# ------------------------------------------------------------------ Skelett (Ruhepose)
AD, FD = nrm((.669, 0, -.743)), nrm((.58, .24, -.777))
J = {'hips': A(0, -.01, .95), 'spine': A(0, -.012, 1.07), 'brust': A(0, -.012, 1.23), 'neck': A(0, -.02, 1.485), 'kopf': A(0, -.004, 1.585), 'top': A(0, 0, 1.80)}
PAR = {'hips': None, 'spine': 'hips', 'brust': 'spine', 'neck': 'brust', 'kopf': 'neck'}
TAIL = {'hips': 'spine', 'spine': 'brust', 'brust': 'neck', 'neck': 'kopf', 'kopf': 'top'}
SIDES = {'L': -1, 'R': 1}
for S, s in SIDES.items():
    m = A(s, 1, 1)
    J['clavicle_' + S] = A(.03, -.005, 1.435) * m; J['upperarm_' + S] = A(.187, -.012, 1.42) * m
    J['forearm_' + S] = J['upperarm_' + S] + .295 * AD * m; J['hand_' + S] = J['forearm_' + S] + .27 * FD * m
    J['handtip_' + S] = J['hand_' + S] + .13 * FD * m
    J['thigh_' + S] = A(.095, 0, .92) * m; J['shin_' + S] = A(.112, .012, .50) * m; J['foot_' + S] = A(.118, -.022, .095) * m
    J['toe_' + S] = A(.126, .115, .03) * m; J['toetip_' + S] = A(.130, .20, .025) * m
    for c, p, t in (('clavicle', 'brust', 'upperarm'), ('upperarm', 'clavicle', 'forearm'), ('forearm', 'upperarm', 'hand'), ('hand', 'forearm', 'handtip'),
                    ('thigh', 'hips', 'shin'), ('shin', 'thigh', 'foot'), ('foot', 'shin', 'toe'), ('toe', 'foot', 'toetip')):
        PAR[f'{c}_{S}'] = p if p == 'brust' or p == 'hips' else f'{p}_{S}'; TAIL[f'{c}_{S}'] = f'{t}_{S}'
BONES = list(PAR); BI = {b: i for i, b in enumerate(BONES)}
# Hand-Ruherahmen: x quer, y Richtung Knoechel, z Daumenseite
HF = {S: frame(FD * A(s, 1, 1), A(0, 1, .25)) for S, s in SIDES.items()}
GRIP = A(0, .078, 0)   # Faustmitte laengs; Handflaechenabstand separat
def palm(S): return HF[S][:, 0] * (-1 if S == 'R' else 1)   # Richtung, in die die Handflaeche zeigt
def grip_rest(S): return J['hand_' + S] + HF[S][:, 1] * .080 + palm(S) * .034
def rx(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
WREST = HF['R'] @ rx(15)     # Waffen-Rahmen in Ruhepose: Lauf 15 Grad ueber der Handachse (schraeger Griff)

# ------------------------------------------------------------------ SDF-Werkzeug
ln = lambda v: np.sqrt((v * v).sum(-1))
def rc(P, a, b, r1, r2, sq=(1, 1, 1)):
    P = P / sq; a = np.asarray(a) / sq; b = np.asarray(b) / sq; pa = P - a; ba = b - a; t = np.clip(pa @ ba / (ba @ ba), 0, 1)
    return ln(pa - t[:, None] * ba) - (r1 + (r2 - r1) * t)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(P, c, r): q = (P - A(*c)); r = A(*r); k0 = ln(q / r); return ln(q) * (1 - 1 / np.maximum(k0, .15))
def rbox(P, c, half, r, R=None):
    q = P - np.asarray(c); q = q @ R if R is not None else q; q = np.abs(q) - np.asarray(half) + r
    return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, k): return a + (b - a) * k
def gau(x, c, w): return np.exp(-((x - c) / w) ** 2)
def noise(P, f, seed=0):
    r = np.random.RandomState(seed); o = 0
    for i in range(5):
        d = nrm(r.normal(size=3)); o = o + np.sin(P @ d * f * r.uniform(.6, 1.6) * 6.283 + r.uniform(0, 6.28))
    return o / 3.2
def fold(s, phi, lam, seed, skew=.5):
    """Gerundete Stoffwuelste mit scharfen Taelern, schraeg laufend und unterbrochen. 0..1"""
    ph = s / lam + skew * np.sin(phi + seed) + .3 * np.sin(2 * phi + seed * 1.7) + .35 * np.sin(s / lam * 1.9 + seed * 2.3)
    return (np.sin(np.pi * ph) ** 2 + .03) ** .42 * (.62 + .38 * np.sin(phi * 1.0 + 1.7 * np.floor(ph) + seed))

def iso(f, lo, hi, h):
    """Surface Nets: glatte Vierecksflaeche der Nullstelle von f."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / h).astype(int) + 1
    ax3 = lambda st, m: np.stack(np.meshgrid(*[lo[i] + st * np.arange(m[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    q4 = 4; m = (n - 1) // q4 + 2; co = f(ax3(h * q4, m)).reshape(m)              # grob abtasten, nur nahe der Flaeche fein rechnen
    near = np.abs(co) < h * q4 * 1.9 + .010; bl = near.copy()
    bl[:-1] |= near[1:]; bl[:, :-1] |= near[:, 1:]; bl[:, :, :-1] |= near[:, :, 1:]
    up = lambda x: np.repeat(np.repeat(np.repeat(x, q4, 0), q4, 1), q4, 2)[:n[0], :n[1], :n[2]]
    V = up(co).astype(float); on = np.argwhere(up(bl)); V[tuple(on.T)] = f(lo + h * on); neg = V < 0
    c = [slice(None, -1), slice(1, None)]; cnt = np.zeros(n - 1); acc = np.zeros((*(n - 1), 3))
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in corners:
        for ax in range(3):
            if a[ax]: continue
            b = list(a); b[ax] = 1
            va, vb = V[c[a[0]], c[a[1]], c[a[2]]], V[c[b[0]], c[b[1]], c[b[2]]]; x = (va < 0) != (vb < 0)
            t = np.where(x, va / np.where(x, va - vb, 1), 0); cnt += x
            for d in range(3): acc[..., d] += x * (a[d] + (t if d == ax else 0))
    on = cnt > 0; idx = -np.ones(n - 1, int); idx[on] = np.arange(on.sum()); ii = np.argwhere(on); vs = lo + h * (ii + acc[on] / cnt[on][:, None]); F = []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3; sl0 = [slice(None)] * 3; sl1 = [slice(None)] * 3; sl0[ax] = slice(None, -1); sl1[ax] = slice(1, None)
        e = np.argwhere(neg[tuple(sl0)] != neg[tuple(sl1)]); e = e[(e[:, u] > 0) & (e[:, v] > 0) & (e[:, u] < n[u] - 1) & (e[:, v] < n[v] - 1)]
        q = []
        for du, dv in ((1, 1), (0, 1), (0, 0), (1, 0)): p = e.copy(); p[:, u] -= du; p[:, v] -= dv; q.append(idx[p[:, 0], p[:, 1], p[:, 2]])
        q = np.stack(q, 1); fl = neg[tuple(e.T)]; q[~fl] = q[~fl][:, ::-1]; F.append(q)
    return vs, np.concatenate(F)
def grad(f, P, e=.004):
    return np.stack([f(P + d) - f(P - d) for d in np.eye(3) * e], 1) / (2 * e)

# ------------------------------------------------------------------ Teile sammeln
PARTS = []
def put(grp, V, F, N, m, W, cav=None): PARTS.append(dict(g=grp, V=V, F=F, N=N, m=m, W=W, cav=np.ones(len(V)) if cav is None else cav))
def skin(grp, f, lo, hi, h, tris, m, W, hide=(), nf=None, hd=.012, cav=None, ne=.006):
    """SDF-Teil: Flaeche bilden, Verdecktes entfernen, reduzieren, Normalen aus dem feinen Feld."""
    V, F = iso(f, lo, hi, h)
    for hf in hide:
        dead = hf(V) < -hd; F = F[~dead[F].all(1)]
    us = np.unique(F); mp = np.zeros(len(V), int); mp[us] = np.arange(len(us)); V = V[us]; F = mp[F]
    me = bpy.data.meshes.new('t'); me.from_pydata(V.tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
    L.modifier(o, 'TRIANGULATE'); L.modifier(o, 'DECIMATE', ratio=min(1, tris / len(o.data.polygons)))
    me = o.data; n = len(me.vertices); v = np.zeros(n * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    t = np.zeros(len(me.polygons) * 3, int); me.loops.foreach_get('vertex_index', t); t = t.reshape(-1, 3); bpy.data.objects.remove(o)
    _, k = np.unique(np.sort(t, 1), axis=0, return_index=True); t = t[np.sort(k)]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]   # doppelte Flaechen weg
    g = grad(nf or f, v, ne); g /= ln(g)[:, None] + 1e-9
    put(grp, v, t, g[t].reshape(-1, 3), m, W(v) if callable(W) else np.repeat(W[None], n, 0), cav(v) if cav else None); print('  Teil', m, len(t))
def hard(grp, o, W, M=None):
    """Bibliotheks-Objekt uebernehmen (starr oder mit Gewichtsfunktion)."""
    bpy.context.view_layer.update(); mw = (M or Matrix.Identity(4)) @ o.matrix_world; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    me = o.data; R = np.array(mw.to_3x3()); v = np.array([mw @ x.co for x in me.vertices]); t = np.array([list(p.vertices) for p in me.polygons]); N = np.array([x.vector[:] for x in me.corner_normals]) @ np.linalg.inv(R)
    N /= ln(N)[:, None] + 1e-9; m = me.materials[0].name; bpy.data.objects.remove(o)
    put(grp, v, t, N, m, W(v) if callable(W) else np.repeat(W[None], len(v), 0))
def one(b): w = np.zeros(len(BONES)); w[BI[b]] = 1; return w
def at(W, p): return W(np.asarray(p, float)[None])[0]
def M4(R, c): m = np.eye(4); m[:3, :3] = R; m[:3, 3] = c; return Matrix(m.tolist())
def ribbon(grp, f, pts, w, th, m, W, seg=10, lift=.002):
    """Gurtband, das auf der Oberflaeche f aufliegt."""
    pts = np.array(pts, float); d = np.r_[0, np.cumsum(ln(np.diff(pts, axis=0)))]; k = np.linspace(0, d[-1], seg + 1); p = np.stack([np.interp(k, d, pts[:, i]) for i in range(3)], 1)
    for _ in range(3): p[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25
    for _ in range(5): g = grad(f, p); g /= ln(g)[:, None] + 1e-9; p = p - g * f(p)[:, None]
    p = p + g * lift; T = np.gradient(p, axis=0); T /= ln(T)[:, None]; B = np.cross(T, g); B /= ln(B)[:, None]
    V = np.concatenate([p - B * w / 2 - g * .006, p - B * w * .44 + g * th, p + B * w * .44 + g * th, p + B * w / 2 - g * .006]); n = seg + 1; F = []; N = []
    for i in range(seg):
        for a, nn in ((0, -B), (1, g), (2, B)):
            q = [a * n + i, a * n + i + 1, (a + 1) * n + i + 1, (a + 1) * n + i]; x = [nn[i], nn[i + 1], nn[i + 1], nn[i]]
            for z in ((0, 1, 2), (0, 2, 3)): F.append([q[j] for j in z]); N += [x[j] for j in z]
    F = np.array(F); N = np.array(N); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fl = (fn * N[::3]).sum(1) < 0
    F[fl] = F[fl][:, ::-1]; N = N.reshape(-1, 3, 3); N[fl] = N[fl][:, ::-1]; put(grp, V, F, N.reshape(-1, 3), m, W(V) if callable(W) else np.repeat(W[None], len(V), 0))

# ------------------------------------------------------------------ Koerperfelder
_Z = np.array([.80, .86, .90, .98, 1.06, 1.15, 1.25, 1.34, 1.40, 1.445, 1.485, 1.52, 1.57]); _T = np.linspace(.78, 1.60, 400)
def _tab(v): t = np.interp(_T, _Z, v); k = np.exp(-np.linspace(-2, 2, 21) ** 2); return np.convolve(np.pad(t, 10, 'edge'), k / k.sum(), 'valid')
TA, TB, TC = _tab([.176, .184, .184, .174, .166, .166, .175, .184, .174, .135, .085, .073, .070]), _tab([.132, .136, .134, .120, .110, .114, .122, .126, .117, .098, .080, .075, .074]), _tab([-.02, -.02, -.018, -.008, .0, .004, .004, .0, -.006, -.012, -.012, -.006, .0])
def f_tor(P):
    z = P[:, 2]; a, b, c = (np.interp(z, _T, t) for t in (TA, TB, TC)); y = P[:, 1] - c; rho = np.hypot(P[:, 0], y) + 1e-6; r = np.sqrt((P[:, 0] / a) ** 2 + (y / b) ** 2)
    return rho * (1 - 1 / np.maximum(r, .12))
def mir(P): return P * A(1, 1, 1) if False else np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
def f_trap(Q): return rc(Q, (.045, -.022, 1.478), (.165, -.016, 1.437), .043, .050)
def limb(P, a, b):
    d = nrm(b - a); u = nrm(np.cross(d, (0, 1, 0))); v = np.cross(d, u); q = P - a; return q @ d, np.arctan2(q @ v, q @ u)
AS, AE, AW = J['upperarm_R'], J['forearm_R'], J['hand_R']; LH, LK, LF = J['thigh_R'], J['shin_R'], J['foot_R']
def f_arm(Q): return smin(smin(rc(Q, AS, AE, .072, .059), rc(Q, AS + A(-.03, 0, -.02), AS + AD * .07, .062, .068), .03), rc(Q, AE, AW - FD * .035, .059, .045), .025)
def f_leg(Q):
    d = smin(rc(Q, LH + A(.0, -.005, -.03), LK, .100, .077), rc(Q, LK, LF + A(0, .0, .175), .074, .069), .03)
    return smin(d, rc(Q, LK + A(0, -.02, -.10), LK + A(0, -.022, -.17), .058, .055), .04)
def f_bum(Q): return ell(Q, (.078, -.062, .915), (.09, .085, .095))
def f_uni(P, folds=True):
    Q = mir(P); sd = np.where(P[:, 0] > 0, 1., 4.7); x, y, z = P.T
    leg = smin(f_leg(Q), f_bum(Q), .05); arm = f_arm(Q); tor = f_tor(P)
    if folds:
        s, ph = limb(Q, LH, LK); t = s / .42; am = .0085 * gau(t, 1.0, .20) + .0075 * gau(t, .08, .22) + .0035
        s2, p2 = limb(Q, LK, LF); t2 = s2 / .41; k = sst(-.05, .05, s2); am = mix(am, .0085 * gau(t2, 0, .18) + .012 * gau(t2, .60, .17) + .003, k)
        leg = leg - 1.9 * am * (mix(fold(s, ph, .062, .4 + sd, .75), fold(s2, p2, .046, 1.3 + sd, .45), k) - .45)
        s, ph = limb(Q, AS, AE); t = s / .295; am = .008 * gau(t, 1, .25) + .006 * gau(t, .12, .2) + .003; s2, p2 = limb(Q, AE, AW); t2 = s2 / .27
        k = sst(-.04, .04, s2); am = mix(am, .008 * gau(t2, 0, .3) + .0055 * gau(t2, .75, .2) + .0025, k); arm = arm - 1.8 * am * (mix(fold(s, ph, .052, .9 + sd, .7), fold(s2, p2, .042, 2.1 + sd, .5), k) - .45)
        ph = np.arctan2(x, y); am = .0075 * gau(z, 1.03, .06) + .006 * gau(z, .89, .05) + .004; tor = tor - 1.7 * am * (fold(z, ph * 2, .05, 3.1, .5) - .45)
        tor = tor - .004 * gau(z, .87, .02)
        # Taschen: Oberschenkel, Aermel; Knopfleiste
    pk = rbox(Q, (.187, -.01, .705), (.020, .062, .075), .014, ry(4)); fl = rbox(Q, (.193, -.01, .765), (.020, .066, .022), .008, ry(4)); leg = smin(leg, np.minimum(pk, fl), .008)
    ep = AS + AD * .13 + nrm((.743, 0, .669)) * .052; Ra = np.stack([nrm((.743, 0, .669)), A(0, 1, 0), AD], 1); arm = smin(arm, rbox(Q, ep, (.018, .045, .052), .010, Ra), .008)
    cr = rc(Q, (0, -.02, .905), (.05, -.01, .885), .088, .088); leg = smin(leg, cr, .03)
    jac = smax(smax(tor, .862 - z + .012 * np.sin(x * 14), .010), z - 1.545, .012)
    up = smin(smin(jac, f_trap(Q), .035), arm, .038)
    return smin(up, leg, .006)
def f_boot(Q):
    d = rc(Q, LF + A(0, .004, .02), LF + A(0, .002, .20), .050, .056); d = smin(d, rc(Q, (.118, -.052, .058), (.120, .03, .070), .044, .046), .03)
    d = smin(d, rc(Q, (.120, .04, .066), (.128, .150, .048), .049, .043), .03); d = smin(d, rc(Q, (.112, .10, .046), (.142, .115, .046), .039, .037), .03)
    d = smin(d, rc(Q, (.118, .03, .10), (.119, .0, .15), .038, .044), .03)
    return smax(d, .020 - Q[:, 2], .008)
def f_vest(P):
    Q = mir(P); ax, y, z = Q.T; dt = smin(f_tor(P), f_trap(Q), .03)
    w = .150 - .058 * sst(1.35, 1.42, z)
    fr = smax(smax(smax(dt - .046, y - .152, .02), ax - w, .016), np.maximum(z - 1.418, np.maximum(1.105 - z, .02 - y)), .014)
    bk = smax(smax(dt - .040, ax - w - .005, .016), np.maximum(z - 1.44, np.maximum(1.105 - z, y - .02)), .014)
    cu = smax(dt - .024, np.maximum(z - 1.245, 1.115 - z), .010); st = smax(dt - .020, np.maximum(np.abs(ax - .092) - .030, 1.36 - z), .010)
    return smin(smin(np.minimum(fr, bk), cu, .008), st, .010)

# ------------------------------------------------------------------ Gewichte
def chain(x, planes):
    """planes: [(mitte, halbbreite)] entlang x, liefert Gewichte fuer len+1 Knochen."""
    s = [np.ones_like(x)] + [sst(c - w, c + w, x) for c, w in planes] + [np.zeros_like(x)]; return [s[i] * (1 - s[i + 1]) if i < len(planes) else s[i] for i in range(len(planes) + 1)]
def w_axis(P):
    W = np.zeros((len(P), len(BONES))); z = P[:, 2] + .55 * np.clip(P[:, 1], 0, .12) * sst(1.44, 1.52, P[:, 2])
    s1, s2, s3, s4 = sst(1.01, 1.13, z), sst(1.17, 1.29, z), sst(1.465, 1.535, z), sst(1.555, 1.615, z)
    for b, w in (('hips', 1 - s1), ('spine', s1 - s1 * s2), ('brust', s1 * s2 * (1 - s3)), ('neck', s2 * s3 * (1 - s4)), ('kopf', s3 * s4)): W[:, BI[b]] = w
    return W / W.sum(1, keepdims=True)
def w_leg(P, S):
    Q = P * A(SIDES[S], 1, 1); W = np.zeros((len(P), len(BONES))); s = (Q - LH) @ nrm(LK - LH) - .35 * np.clip(-Q[:, 1] - .03, 0, .1); k = (Q - LK) @ nrm(LF - LH)
    a = sst(-.06, .10, s); b = sst(-.06, .06, k); c = sst(.0, .055, .145 - Q[:, 2]) ; t = sst(-.025, .025, Q[:, 1] - .115) * sst(0, .03, .10 - Q[:, 2])
    for n, w in (('hips', 1 - a), ('thigh_' + S, a * (1 - b)), ('shin_' + S, a * b * (1 - c)), ('foot_' + S, a * b * c * (1 - t)), ('toe_' + S, a * b * c * t)): W[:, BI[n]] = w
    return W
def w_arm(P, S):
    Q = P * A(SIDES[S], 1, 1); W = np.zeros((len(P), len(BONES))); s = (Q - AS) @ AD; e = (Q - AE) @ nrm(AD + FD); h = (Q - AW) @ FD
    a = sst(-.07, .06, s); b = sst(-.055, .055, e); c = sst(-.045, .005, h)
    for n, w in (('clavicle_' + S, 1 - a), ('upperarm_' + S, a * (1 - b)), ('forearm_' + S, a * b * (1 - c)), ('hand_' + S, a * b * c)): W[:, BI[n]] = w
    return W
def w_uni(P):
    Q = mir(P); D = np.stack([smax(smin(f_tor(P), f_trap(Q), .03), .87 - P[:, 2], .02)] + [f(P * A(s, 1, 1)) for s in (-1, 1) for f in (f_arm, f_leg)], 1); D = np.maximum(D, -.03); E = np.exp(-(D - D.min(1, keepdims=True)) / .016); E /= E.sum(1, keepdims=True)
    W = w_axis(P); c = sst(.05, .14, Q[:, 0]) * sst(1.36, 1.44, P[:, 2]) * .6
    for S, s in SIDES.items(): m = c * (P[:, 0] * s > 0); W[:, BI['clavicle_' + S]] += m; W[:, BI['brust']] *= 1 - m; W[:, BI['neck']] *= 1 - m
    W *= E[:, :1]
    for i, (s, fw) in enumerate(((-1, w_arm), (-1, w_leg), (1, w_arm), (1, w_leg))): W += E[:, 1 + i:2 + i] * fw(P, 'R' if s > 0 else 'L')
    return W

# ------------------------------------------------------------------ Bau
def pouch(grp, f, p, size, m, W, flap=True, tilt=0, out=0, bev=.007):
    """Tasche, sitzt flach auf der Oberflaeche f; size = breit, tief, hoch."""
    p = np.array(p, float)
    for _ in range(5): g = nrm(grad(f, p[None])[0]); p = p - g * f(p[None])[0]
    n = nrm(g * A(1, 1, .25)); R = np.stack([nrm(np.cross(n, (0, 0, 1))), n, A(0, 0, 0)], 1); R[:, 2] = np.cross(R[:, 0], R[:, 1]); R = R @ ry(tilt); c = p + n * (size[1] / 2 - .004 + out)
    hard(grp, L.box(size, (0, 0, 0), m, bevel=bev, seg=1, taper=(1.03, 1.08)), W, M4(R, c))
    if flap: hard(grp, L.box((size[0] * 1.05, size[1] * 1.12, size[2] * .30), (0, .002, size[2] * .37), m, bevel=0), W, M4(R, c))
    return R, c

def hand(S):
    s = SIDES[S]; F = HF[S]; B = np.stack([palm(S), F[:, 1], F[:, 2]], 1); o = J['hand_' + S]   # lokale Achsen: Handflaeche, laengs, Daumen
    def f(P):
        q = (P - o) @ B; d = rbox(q, (.004, .048, .0), (.0165, .046, .043), .015); d = smin(d, rc(q, (0, -.045, 0), (0, .012, 0), .038, .031), .02)
        d = smin(d, rc(q, (.016, .03, .026), (.018, .05, .030), .019, .016), .015)
        for i, t in enumerate((.031, .0105, -.0100, -.0295)):
            r = (.0118, .0122, .0118, .0108)[i]; a = [(.003, .090, t), (.021, .119 - .002 * i, t), (.050, .113 - .003 * i, t * .98), (.060, .088, t * .96)]
            if i == 0 and S == 'R': a = [(.003, .090, t), (.014, .125, t + .003), (.034, .143, t + .003), (.052, .132, t + .001)]
            g = np.minimum(np.minimum(rc(q, a[0], a[1], r + .0012, r), rc(q, a[1], a[2], r, r - .0005)), rc(q, a[2], a[3], r - .0005, r - .0015)); d = smin(d, g, .005)
        th = np.minimum(rc(q, (.016, .032, .034), (.038, .062, .053), .0155, .0135), rc(q, (.038, .062, .053), (.062, .088, .050), .0135, .0115)); d = smin(d, th, .007)
        return smin(d, rbox(q, (-.013, .080, .0), (.006, .017, .040), .005), .003) - .0012 * noise(P, 28, 3)
    c = o + F[:, 1] * .06; skin('koerper', f, c - .15, c + .15, .0042, 430, 'leather', one('hand_' + S), hide=[lambda P: f_uni(P, False)], ne=.003)
    cu = o - F[:, 1] * .026; hard('koerper', L.lathe([(.040, -.016), (.0445, -.013), (.0445, .013), (.040, .016)], m='fabric_dark', axis='Y', n=12), lambda P: w_arm(P, S), M4(F, cu))

def body():
    print('Uniform'); hv = lambda P: f_vest(P); hb = lambda P: smax(f_boot(mir(P)), P[:, 2] - .235, .002)
    smooth = lambda P: f_uni(P, False)
    def cav(V): d = f_uni(V, False); return np.clip(1 + d * 42, .5, 1.0)      # Falten-Taeler dunkler
    skin('koerper', f_uni, (-.63, -.24, .16), (.63, .24, 1.56), .0085, 3440, 'camo', w_uni, hide=[hv, hb], cav=cav, ne=.007)
    print('Weste'); skin('koerper', lambda P: f_vest(P) - .0012 * noise(P, 9, 5), (-.24, -.22, 1.08), (.24, .22, 1.54), .0065, 740, 'fabric', w_axis, hide=[smooth], hd=.008)
    ws = lambda P: w_axis(P)
    # Guertel
    belt = lambda P: smin(f_tor(P) - .004, f_bum(mir(P)), .02)
    ring = [(.2 * math.sin(a), .16 * math.cos(a) - .01, .965) for a in np.linspace(0, 2 * math.pi, 23)]; ribbon('koerper', belt, ring, .046, .010, 'fabric_dark', one('hips'), 20, .004)
    hard('koerper', L.box((.052, .016, .040), (0, .137, .966), 'polymer', bevel=.004, seg=1), one('hips'))
    # Magazintaschen vorn, je drei; Verwaltungstasche oben
    for x in (-.086, 0, .086):
        w = at(ws, (x, .14, 1.2)); R, c = pouch('koerper', f_vest, (x, .2, 1.178), (.074, .036, .128), 'fabric', w, flap=False)
        hard('koerper', L.box((.060, .024, .050), (0, -.002, .072), 'polymer', bevel=.005, seg=1), w, M4(R, c)); hard('koerper', L.box((.022, .006, .125), (0, .020, .012), 'fabric_dark', bevel=0), w, M4(R, c))
    pouch('koerper', f_vest, (-.045, .2, 1.338), (.115, .024, .078), 'fabric', at(ws, (0, .1, 1.34)))
    # Rauchkoerper + Funkgeraet an der Weste
    for x in (.052, .092): p = (x, .172, 1.345); hard('koerper', L.lathe([(.016, -.045), (.018, -.042), (.018, .035), (.010, .042), (.010, .056)], p, 'polymer', 'Z', n=8), one('brust'))
    hard('koerper', L.box((.088, .012, .024), (.072, .180, 1.335), 'fabric_dark', bevel=.003, seg=1), one('brust'))
    for x, y in ((-.187, .02), (.187, .02), (-.17, -.075), (.17, -.075)): pouch('koerper', f_vest, (x * 1.3, y, 1.18), (.085, .045, .115), 'fabric', at(ws, (x, y, 1.18)))
    # Guerteltaschen
    for a, sz in ((-62, (.085, .05, .10)), (-118, (.11, .065, .15)), (118, (.095, .055, .11)), (180, (.15, .05, .09))):
        pouch('koerper', belt, (.26 * math.sin(math.radians(a)), .22 * math.cos(math.radians(a)), .935), sz, 'fabric', one('hips'))
    # Molle-Reihen am Kummerbund
    for z in (1.150, 1.205):
        for s in (-1, 1): ribbon('koerper', f_vest, [(s * .15, .11, z), (s * .20, .02, z), (s * .15, -.12, z)], .018, .003, 'fabric_dark', w_axis, 6)
    # Schultergurt-Polster, Schnallen
    for s in (-1, 1):
        ribbon('koerper', f_vest, [(s * .088, .13, 1.39), (s * .092, .06, 1.49), (s * .092, -.03, 1.53), (s * .09, -.12, 1.44)], .044, .009, 'fabric_dark', lambda P: w_uni(P) * .4 + one('brust') * .6, 8)
        pouch('koerper', f_vest, (s * .086, .2, 1.392), (.036, .010, .026), 'polymer', one('brust'), flap=False, bev=.003)
    print('Rucksack'); br = one('brust')
    def pack(P):
        x, y, z = P.T; d = rbox(P, (0, -.232, 1.300), (.150, .078, .185), .05); d = smin(d, rbox(P, (0, -.315, 1.245), (.105, .035, .095), .03), .012)
        d = smin(d, rbox(P, (0, -.225, 1.468), (.158, .092, .038), .032), .008); d = smin(d, rbox(P, (.158, -.225, 1.22), (.036, .055, .085), .025), .010); d = smin(d, rbox(P, (-.158, -.225, 1.20), (.036, .055, .065), .025), .010)
        return d - .005 * (noise(P * A(.6, .6, 1.5), 7, 8)) - .003 * noise(P, 15, 4) + .006 * gau(np.abs(x), .085, .012) * (y < -.2)
    skin('koerper', pack, (-.22, -.38, 1.07), (.22, -.11, 1.54), .0085, 600, 'fabric_dark', br, hide=[f_vest], ne=.008)
    for s in (-1, 1): ribbon('koerper', pack, [(s * .085, -.13, 1.53), (s * .085, -.24, 1.54), (s * .085, -.34, 1.47), (s * .085, -.38, 1.25), (s * .085, -.32, 1.10)], .024, .004, 'fabric', br, 9)
    def roll(P): d = rc(P, (-.165, -.235, 1.070), (.165, -.235, 1.070), .052, .052); return d - .004 * np.abs(np.sin(P[:, 0] * 75 + noise(P, 6) * 1.5)) + .012 * gau(np.abs(P[:, 0]), .09, .012)
    skin('koerper', roll, (-.24, -.32, .99), (.24, -.16, 1.15), .007, 230, 'fabric', br)
    hard('koerper', L.box((.075, .055, .17), (-.118, -.335, 1.41), 'polymer', bevel=.007, seg=1), br); hard('koerper', L.cyl(.013, .03, (-.138, -.335, 1.505), 'rubber', n=6, bevel=0), br)
    hard('koerper', L.tube([(-.138, -.335, 1.50), (-.140, -.345, 1.70), (-.146, -.375, 1.93)], .0034, 'rubber', n=4, smooth=2), br)
    print('Beine')
    for S, s in SIDES.items():
        m = A(s, 1, 1); wl = lambda P, S=S: w_leg(P, S)
        fb = lambda P: f_boot(P * m) - .0022 * np.maximum(0, fold(P[:, 2], P[:, 1] * 12, .03, 1.) - .4) * gau(P[:, 2], .14, .05)
        c = LF * m; skin('koerper', fb, (c[0] - .09, -.13, -.01), (c[0] + .09, .22, .29), .006, 350, 'leather', wl, hide=[lambda P: f_uni(P, False)], hd=.008, ne=.005)
        ol = [(.032, .205), (.046, .165), (.048, .10), (.040, .04), (.038, -.02), (.040, -.07), (.026, -.098), (-.026, -.098), (-.040, -.07), (-.036, -.02), (-.036, .04), (-.044, .10), (-.040, .165), (-.022, .20)]
        ol = [(x * .97 * s + (.121 + .05 * y) * s, y) for x, y in ol]; ol = ol if s > 0 else ol[::-1]
        so = L.prism(ol, .030, (0, 0, .015), 'rubber', 'XY', bevel=.003, seg=1); hard('koerper', so, wl)
        for i in range(4): z = .115 + i * .028; y = (.062, .040, .030, .030)[i] - .0; hard('koerper', L.box((.052, .008, .007), (s * .1185, y + .010, z), 'fabric_dark', rot=(-40 + i * 12, 0, 0), bevel=0), wl)
        # Knieschoner: Schale folgt dem Bein
        lk = lambda P: f_uni(P, False)
        kp = lambda P: smax(smax(f_leg(P * m) - .030, .035 - P[:, 1], .014), np.abs(P[:, 2] - .497) + .35 * np.abs(P[:, 0] - s * .112) - .092, .012) + .007 * gau(P[:, 2], .497, .008) * (P[:, 1] > .06)
        skin('koerper', kp, (s * .112 - .13, .0, .37), (s * .112 + .13, .16, .62), .006, 180, 'polymer', at(wl, (s * .112, .07, .455)), ne=.004)
        for z in (.545, .442):
            t = [(s * .112 + .11 * math.sin(a), .11 * math.cos(a), z) for a in np.linspace(.75, 2 * math.pi - .75, 9)]; ribbon('koerper', lambda P: f_leg(P * m) - .006, t, .024, .004, 'fabric_dark', wl, 10)
        hand(S)
    # Holster rechts am Oberschenkel, starr
    th = one('thigh_R'); H = M4(ry(5) @ rx(4), (.222, .015, .705))
    hard('koerper', L.prism([(-.040, .055), (.040, .062), (.046, .010), (.022, -.085), (-.016, -.085), (-.030, .0)], .036, m='polymer', bevel=.007, seg=1), th, H)
    hard('koerper', L.prism([(-.075, .115), (-.040, .122), (-.018, .050), (-.046, .040)], .026, m='polymer', bevel=.006, seg=1), th, H)
    for z in (.77, .69): ribbon('koerper', lambda P: f_leg(P) - .010, [(.095 + .13 * math.sin(a), .13 * math.cos(a), z) for a in np.linspace(.9, 2 * math.pi + .9, 13)], .030, .004, 'fabric_dark', w_leg_R, 12)
    ribbon('koerper', lambda P: f_uni(P, False), [(.20, .01, .95), (.215, .01, .86), (.215, .012, .77)], .036, .006, 'fabric_dark', lambda P: w_leg(P, 'R'), 4)
def w_leg_R(P): return w_leg(P, 'R')

# ------------------------------------------------------------------ Koepfe
def f_head(P):
    Q = mir(P); d = smin(ell(P, (0, -.006, 1.706), (.075, .096, .094)), ell(P, (0, .030, 1.632), (.057, .066, .064)), .03); d = smin(d, rc(P, (0, -.018, 1.45), (0, .0, 1.62), .058, .056), .02)
    d = smin(d, rc(P, (0, .094, 1.692), (0, .114, 1.656), .010, .0145), .012); d = smin(d, rc(Q, (.0, .092, 1.712), (.050, .076, 1.712), .011, .010), .012); d = smin(d, ell(Q, (.046, .066, 1.664), (.024, .022, .020)), .015)
    return -smin(-d, ell(Q, (.032, .098, 1.695), (.017, .012, .010)), .008)
def gog2(P, w=1.08, h=.036):
    th = np.arctan2(P[:, 0], P[:, 1] + .0); z = P[:, 2] - 1.696; q = np.stack([np.abs(th) - w, np.abs(z) - h], 1); q = np.stack([(q[:, 0]) * .10 + .02, q[:, 1] + .02], 1)
    d = ln(np.maximum(q, 0)) + np.minimum(q.max(1), 0) - .02; return -np.minimum(-d, rc(np.stack([P[:, 0], 0 * z, P[:, 2]], 1), (0, 0, 1.640), (0, 0, 1.652), .022, .014))   # Nasenausschnitt
def f_blob(P): return ell(P, (0, .004, 1.695), (.084, .104, .17))
def goggles(g):
    k = one('kopf'); fr = lambda P: smax(smax(f_blob(P) - .030, gog2(P), .008), -(f_blob(P) - .002), .004)
    skin(g, fr, (-.13, -.02, 1.63), (.13, .15, 1.76), .005, 200, 'polymer', k, hide=[lambda P: smax(f_blob(P) - .0305, gog2(P, .98, .027), .002)], hd=.003, ne=.003)
    skin(g, lambda P: smax(f_blob(P) - .0315, gog2(P, 1.00, .0285), .003), (-.12, .0, 1.64), (.12, .15, 1.75), .005, 110, 'lens', k, hide=[lambda P: f_blob(P) - .022], hd=.0, nf=lambda P: f_blob(P))
def wn(P, f, s): return noise(P, f, s)

def heads():
    k = one('kopf'); up = lambda P: smax(P[:, 2] - 1.60, 0 * P[:, 2] - 1, .001)
    # ---- Kopf A: Helm
    g = 'kopf_helm'; print('Helm')
    HC = (0, -.010, 1.704); hz = lambda P: 1.742 - .055 * sst(.075, .02, P[:, 1]) - .035 * sst(-.03, -.08, P[:, 1])
    eo = lambda P: ell(P, HC, (.116, .136, .126))
    fold_c = lambda P: .0035 * (wn(P, 6, 11) + .6 * wn(P, 13, 12))
    def helm(P): d = eo(P) - fold_c(P) - .006 * gau(P[:, 2] - hz(P), .006, .012); return smax(smax(d, hz(P) - P[:, 2], .008), -(eo(P) + .017), .004)
    def scarf(P):
        x, y, z = P.T; a = np.arctan2(x, y); top = 1.668 - .022 * sst(.09, .0, y); fc = f_head(P) - .013 - .007 * (fold(z + .10 * np.abs(x), a, .026, 2.2, .35) - .3)
        fc = smax(fc, z - top, .007)
        ar = np.hypot(x / .96, y - .012); rr = .078 + .010 * sst(0, .1, y); t1 = np.hypot(ar - rr, (z - 1.545 + .16 * y) * .85) - .031; t2 = np.hypot(ar - rr - .014, (z - 1.498 + .22 * y) * .9) - .030
        n = .0085 * (fold(z + .25 * y, a * 2, .021, 1.1, .8) - .4) + .003 * wn(P, 10, 6)
        bib = rbox(P, (.012, .120, 1.455), (.070, .020, .055), .018, rx(-18)) + .002; nk = smin(smin(t1, t2, .012), bib, .03) - n
        return smin(fc, nk, .03)
    skin(g, helm, (-.15, -.17, 1.60), (.15, .15, 1.86), .0065, 560, 'camo', k, hide=[lambda P: smax(eo(P) + .012, hz(P) + .02 - P[:, 2], .001)], hd=.0, ne=.006)
    cav = lambda V: np.clip(.92 + .1 * wn(V, 12, 3), .7, 1)
    skin(g, scarf, (-.16, -.14, 1.38), (.16, .20, 1.70), .0062, 640, 'fabric', w_axis, hide=[lambda P: smax(f_vest(P), P[:, 2] - 1.40, .001), lambda P: rc(P, (0, -.01, 1.40), (0, .0, 1.62), .050, .050)], hd=.012, ne=.005, cav=cav)
    skin(g, f_head, (-.11, -.12, 1.58), (.11, .14, 1.78), .006, 150, 'skin', k, hide=[lambda P: scarf(P) + .004, lambda P: smax(eo(P) + .008, hz(P) + .012 - P[:, 2], .001), lambda P: P[:, 1] + .03], hd=.0, ne=.005); goggles(g)
    hs = lambda P: smin(eo(P), f_blob(P) - .024, .004)
    for s in (-1, 1): ribbon(g, hs, [(s * .100, .058, 1.70), (s * .118, .02, 1.712), (s * .115, -.06, 1.715), (0, -.15, 1.72)], .026, .004, 'fabric_dark', k, 7)
    ribbon(g, eo, [(.13 * math.sin(a), .14 * math.cos(a), 1.765 - .012 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 17)], .020, .003, 'fabric_dark', k, 16)
    fs = lambda P: smin(scarf(P), f_head(P), .01)
    for s in (-1, 1): ribbon(g, fs, [(s * .10, .020, 1.695), (s * .09, .045, 1.65), (s * .062, .075, 1.605), (0, .10, 1.585)], .015, .003, 'fabric_dark', k, 6)
    for s in (-1, 1):
        hard(g, L.box((.030, .066, .078), (s * .103, -.012, 1.668), 'polymer', bevel=.013, seg=1), k); hard(g, L.box((.010, .085, .018), (s * .117, .0, 1.735), 'polymer', rot=(4, s * -14, 0), bevel=.003, seg=1), k)
    hard(g, L.box((.036, .014, .040), (0, .121, 1.772), 'polymer', rot=(28, 0, 0), bevel=.004, seg=1), k); hard(g, L.box((.050, .030, .026), (0, -.128, 1.775), 'fabric_dark', rot=(-25, 0, 0), bevel=.005, seg=1), k)
    # ---- Kopf B: gewickeltes Tuch
    g = 'kopf_tuch'; print('Tuch')
    def cloth(P):
        x, y, z = P.T; a = np.arctan2(x, y + .01); wr = ell(P, (0, -.014, 1.722), (.101, .122, .104)); v = z + .32 * x * np.cos(a) ** 2 * np.sign(.2 + np.sin(z * 90)); 
        ph = (z - 1.70) / .027 + .55 * np.sin(a + .6) + .22 * np.sin(3 * a + z * 40); wr = wr - .012 * (np.sin(np.pi * ph) ** 2 + .03) ** .38 * sst(1.825, 1.78, z) + .004
        rollb = np.hypot(np.hypot(x / .84, (y + .008)) - .118, (z - 1.752 - .18 * x + .02 * np.sin(2 * a)) * .8) - .021 - .006 * np.abs(np.sin(a * 4 + (z - 1.75) * 90))
        fc = f_head(P) - .017 - .008 * (fold(z + .22 * x, a, .027, 4.4, .4) - .3); fc = smax(fc, z - 1.76, .01)
        side = rc(P, (0, -.025, 1.72), (0, -.035, 1.56), .096, .086) - .008 * (fold(z - .3 * x, a * 2, .032, 1.9, .6) - .4); side = smax(side, y - .055, .02)
        rr = .084 + .010 * sst(0, .1, y); ar = np.hypot(x / .98, y - .008); nk = np.hypot(ar - rr, (z - 1.522 + .20 * y) * .72) - .036 - .007 * (fold(z + .3 * y - .15 * x, a * 2, .024, 2.7, .7) - .4)
        tail = rbox(P, (.080, .128, 1.400), (.046, .015, .088), .014, ry(-9) @ rx(6)) - .006 * np.abs(np.sin((x + .15 * z) * 95)); tail2 = rbox(P, (-.01, -.112, 1.545), (.066, .020, .10), .02, rx(-6)) - .007 * np.abs(np.sin((x - .2 * z) * 70))
        d = smin(smin(smin(wr, rollb, .006), fc, .010), side, .014); d = smin(d, nk, .035); d = smin(smin(d, tail, .025), tail2, .04)
        op = smax(gog2(P, 1.10, .034) - .002, .03 - y, .01); return smax(d, -op, .008)
    wc = lambda P: w_axis(P)
    skin(g, cloth, (-.18, -.18, 1.28), (.18, .19, 1.88), .0068, 1500, 'fabric', wc, hide=[lambda P: rc(P, (0, -.01, 1.38), (0, .0, 1.62), .050, .050), lambda P: smin(ell(P, (0, -.006, 1.71), (.080, .100, .098)), smax(smax(f_blob(P) - .001, np.abs(P[:, 2] - 1.695) - .045, .004), .02 - P[:, 1], .004), .004)], hd=.008, ne=.0055, cav=cav)
    skin(g, f_head, (-.11, -.12, 1.62), (.11, .14, 1.78), .006, 110, 'skin', k, hide=[lambda P: cloth(P) + .004, lambda P: P[:, 1] - .01], hd=.0, ne=.005); goggles(g)
    cs = lambda P: smin(cloth(P), f_blob(P) - .024, .004)
    for s in (-1, 1): ribbon(g, cs, [(s * .100, .058, 1.698), (s * .125, .01, 1.705), (s * .115, -.07, 1.71), (0, -.16, 1.715)], .024, .005, 'fabric_dark', k, 9)

# ------------------------------------------------------------------ Netze, Masken, Gewichte
CLOTH = {'camo', 'fabric', 'fabric_dark', 'skin'}
def masks(V, F, N, tree, samples=22, dist=.32):
    """Wie dcbv_lib.bake_masks (R = AO, G = Kanten, B = Staub), aber mit den eigenen Normalen und ohne Kantenteilung."""
    r = np.random.RandomState(1); d = r.normal(size=(samples * 4, 3)); d[:, 2] = np.abs(d[:, 2]) + .12; d = (d / ln(d)[:, None])[:samples]
    vi = F.reshape(-1); key = np.concatenate([vi[:, None], np.round(N * 3).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); ao = np.zeros(len(u))
    for i, l in enumerate(first):
        n = N[l]; R = frame(np.cross(n, (.31, .87, .39)), n); p = Vector(V[vi[l]] + n * .005); occ = 0
        for q in d @ R.T:
            h = tree.ray_cast(p, Vector(q), dist)
            if h[0] is not None: occ += 1 - .7 * h[3] / dist
        ao[i] = max(.05, 1 - occ / samples)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fn /= ln(fn)[:, None] + 1e-12; ed = {}; g = np.zeros(len(V)); ce = V[F].mean(1)
    for f, t in enumerate(F.tolist()):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            o = ed.setdefault((min(a, b), max(a, b)), f)
            if o != f and (ce[f] - ce[o]) @ fn[o] < 0:
                w = min(1, math.acos(max(-1, min(1, fn[f] @ fn[o]))) / math.radians(40)); g[a] = max(g[a], w); g[b] = max(g[b], w)
    return np.stack([ao[inv.reshape(-1)], g[vi], 1 - np.clip(V[vi, 2] / 1.8, 0, 1), np.ones(len(vi))], 1)

def assemble():
    from mathutils.bvhtree import BVHTree
    D = {}; obs = {}
    for g in ('koerper', 'kopf_helm', 'kopf_tuch'):
        ps = sorted([p for p in PARTS if p['g'] == g], key=lambda p: p['m']); V = []; F = []; N = []; MN = []; W = []; C = []; k = 0
        for p in ps: V.append(p['V']); F.append(p['F'] + k); N.append(p['N']); MN += [p['m']] * len(p['F']); W.append(p['W']); C.append(p['cav']); k += len(p['V'])
        D[g] = [np.concatenate(x) for x in (V, F, N, W, C)] + [MN]
    def tree(*gs):
        V = []; F = []
        for g in gs: k = len(V); V += D[g][0].tolist(); F += (D[g][1] + k).tolist()
        return BVHTree.FromPolygons(V, F)
    tr = {'koerper': tree('koerper', 'kopf_helm'), 'kopf_helm': tree('koerper', 'kopf_helm'), 'kopf_tuch': tree('koerper', 'kopf_tuch')}   # Koepfe getrennt
    for g, (V, F, N, W, C, MN) in D.items():
        a = masks(V, F, N, tr[g]); ms = sorted(set(MN)); me = bpy.data.meshes.new(g); me.from_pydata(V.tolist(), [], F.tolist())
        for m in ms: me.materials.append(L.mat(m))
        me.polygons.foreach_set('material_index', [ms.index(m) for m in MN]); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.update(); me.normals_split_custom_set(N.tolist())
        cl = np.repeat([m in CLOTH for m in MN], 3); a[:, 0] = np.clip(a[:, 0] ** .85 * C[F.reshape(-1)], .05, 1); a[:, 1] *= np.where(cl, .22, .6)
        c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', a.ravel()); me.color_attributes.active_color = c
        o = bpy.data.objects.new(g, me); bpy.context.scene.collection.objects.link(o)
        W = np.where(W < .02, 0, W); o4 = np.sort(W, 1)[:, -4:-3]; W = np.where(W < o4, 0, W); W /= W.sum(1, keepdims=True); obs[g] = (o, W)
        for i, b in enumerate(BONES):
            vg = o.vertex_groups.new(name=b)
            for v in np.nonzero(W[:, i])[0]: vg.add([int(v)], float(W[v, i]), 'REPLACE')
    return obs

def rig(obs):
    ad = bpy.data.armatures.new('soldat'); ar = bpy.data.objects.new('soldat', ad); bpy.context.scene.collection.objects.link(ar); bpy.context.view_layer.objects.active = ar
    bpy.ops.object.mode_set(mode='EDIT')
    for b in BONES:
        e = ad.edit_bones.new(b); e.head = J[b]; e.tail = J[TAIL[b]]; e.roll = 0
        if PAR[b]: e.parent = ad.edit_bones[PAR[b]]
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in obs: o.parent = ar; m = o.modifiers.new('rig', 'ARMATURE'); m.object = ar
    w = bpy.data.objects.new('waffe', None); w.empty_display_size = .1; bpy.context.scene.collection.objects.link(w); w.parent = ar; w.parent_type = 'BONE'; w.parent_bone = 'hand_R'
    bpy.context.view_layer.update(); w.matrix_world = M4(WREST, grip_rest('R')); return ar

def build():
    L.reset(); PARTS.clear(); body(); heads(); obs = assemble(); ar = rig([o for o, _ in obs.values()])
    for g, (o, W) in obs.items(): print(g, len(o.data.polygons), 'Dreiecke')
    print('gesamt', L.tris()); return ar

if __name__ == '__main__':
    import soldat_anim as SA      # optional: Clipnamen als Argument, z.B. "idle,run"
    ar = build(); SA.bake(ar, only=sys.argv[1].split(',') if len(sys.argv) > 1 else None); SA.export(OUT)
