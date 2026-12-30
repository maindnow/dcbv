"""Rauch-Atlas 4x4: echtes 3D-Rauschen, Licht von rechts (R) und oben (G) durch das Volumen gerechnet, Hitze (B), Deckung (A)."""
import numpy as np; from scipy.ndimage import gaussian_filter, zoom; from PIL import Image; import os
S, D = 128, 64; out = np.zeros((S * 4, S * 4, 4), np.uint8); r = np.random.default_rng(5); g = np.linspace(-1, 1, D); z, y, x = np.meshgrid(g, g, g, indexing='ij')
for k in range(16):
    n = np.zeros((D,) * 3); a = 1
    for o in (4, 8, 16, 32): n += zoom(r.normal(size=(o,) * 3), D / o, order=3, mode='wrap', grid_mode=True)[:D, :D, :D] * a; a *= .55
    n /= n.std(); rad = np.sqrt(x * x + y * y + z * z) + n * .17; d = np.clip((.72 - rad) * 5, 0, 1) * np.clip(.75 + n * .4, .1, 1.6); s = 2 / D * 5.5
    lit = lambda ax, rev: np.exp(-(np.flip(np.cumsum(np.flip(d, ax), ax), ax) if rev else np.cumsum(d, ax)) * s * .55)
    T = np.exp(-np.cumsum(d, 0) * s); w = d * T * s; al = 1 - T[-1]; f = lambda l: (w * l).sum(0) / np.maximum(w.sum(0), 1e-4)
    R, G, B = f(lit(2, True)), f(lit(1, False)), f(np.clip(d * .8, 0, 1)); im = np.stack([R, G, B, gaussian_filter(al, .6)], -1); im = np.clip(zoom(im, (S / D, S / D, 1), order=1), 0, 1); e = np.clip(np.minimum.reduce([np.arange(S), np.arange(S)[::-1]]) / 6, 0, 1); im[..., 3] *= e[:, None] * e[None]
    j, i = divmod(k, 4); out[j * S:(j + 1) * S, i * S:(i + 1) * S] = im * 255
Image.fromarray(out).save(os.path.join(os.path.dirname(__file__), '../../public/assets/fx/smoke.png'))
