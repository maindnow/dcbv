"""Bodenschichten fuers Splatting: Poly Haven (CC0) laden, Farben auf eine Wuestenpalette bringen, eingebranntes Grosslicht
herausrechnen. Ausgabe je Schicht: _d (Farbe, sRGB), _m (R Verdeckung, G Rauheit, B Metall), _nh (drei graue Drittel nebeneinander: Normale x, Normale y
OpenGL gruen nach oben, Hoehe; grau, weil WebP Farbkanaele nur in halber Schaerfe speichert). Dazu selbst gerechnet: Reifenprofil und Trittspuren.
python3 tools/world/boden.py            Ergebnis: public/assets/boden/<schicht>_{d,m,nh}.webp"""
import json, urllib.request, io, os, concurrent.futures as cf, numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'boden'); UA = {'User-Agent': 'generic-client'}; S = 1024
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=180).read()
# Schicht: Vorlage, Zielfarbe (linear, Mittelwert), Kontrast
LAY = {'sand': ('sandy_gravel_02', (.500, .365, .232), 1.25), 'kies': ('rocky_trail', (.395, .300, .205), 1.15), 'erde': ('dry_ground_rocks', (.425, .300, .182), 1.0), 'platte': ('sandstone_cracks', (.520, .385, .250), 1.1),
  'schlamm': ('mud_cracked_dry_03', (.490, .385, .272), 1.15), 'piste': ('rocky_trail_02', (.520, .400, .272), 1.3), 'geroell': ('dry_river_pebbles', (.400, .312, .222), .55), 'fels': ('rock_face_03', (.400, .245, .152), 1.15), 'baender': ('cliff_side', (.400, .255, .165), 1.0)}
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, None) ** (1 / 2.4) - .055)
def norm(h, m):  # h: Hoehe in Metern, m: Kachelgroesse in Metern; Rueckgabe nx, nz (Richtung wachsender Bildkoordinate)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * S / (2 * m); dz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * S / (2 * m); l = 1 / np.sqrt(dx * dx + dz * dz + 1); return -dx * l, -dz * l
def packen(k, nx, ny, h, ao, ra):
    u = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); Image.fromarray(np.hstack([u(nx * .5 + .5), u(ny * .5 + .5), u(h)]), 'L').convert('RGB').save(f'{ROOT}/{k}_nh.webp', quality=74, method=6)
    Image.fromarray(np.dstack([u(ao), u(ra), np.zeros((S, S), np.uint8)])).resize((512, 512), Image.LANCZOS).save(f'{ROOT}/{k}_m.webp', quality=82, method=6)
def tex(kv):
    k, (n, ziel, kon) = kv; f = json.loads(get(f'https://api.polyhaven.com/files/{n}')); bild = lambda key, mode: np.asarray(Image.open(io.BytesIO(get(f[key]['2k']['jpg']['url']))).convert(mode).resize((S, S), Image.LANCZOS), np.float32) / 255
    d = lin(bild('Diffuse', 'RGB')); mean = d.reshape(-1, 3).mean(0); lum = d @ np.array([.2126, .7152, .0722]); low = np.asarray(Image.fromarray(np.uint8(np.clip(np.tile(lum, (3, 3)) * 255, 0, 255))).filter(ImageFilter.GaussianBlur(110 if k != 'baender' else 60)).crop((S, S, 2 * S, 2 * S)), np.float32) / 255
    d = d / mean * (lum.mean() / np.clip(low, .02, None))[..., None] ** (1 if k in ('sand', 'baender') else .7); d = np.clip(d, .02, None) ** kon; d = d / d.reshape(-1, 3).mean(0) * np.array(ziel)  # grosse Flecken heraus, damit die Kachel nicht auffaellt
    Image.fromarray(np.uint8(np.clip(srgb(np.clip(d, 0, 1)) * 255 + .5, 0, 255))).save(f'{ROOT}/{k}_d.webp', quality=70, method=6)
    nr = bild('nor_gl', 'RGB') * 2 - 1; h = bild('Displacement', 'L'); h = h - .8 * weich(h, 70 if k == 'sand' else 130); a, b = np.percentile(h, 1), np.percentile(h, 99); nr = nr - nr.mean((0, 1)) * np.array([1, 1, 0]); ao = bild('AO', 'L'); ra = bild('Rough', 'L'); ra = np.clip(ra - ra.mean() + np.clip(ra.mean(), .78, .95), .45, 1)  # trockener Boden glaenzt nie
    packen(k, nr[..., 0], nr[..., 1], (h - a) / (b - a), np.clip(ao / np.percentile(ao, 92), 0, 1), ra); return k
def weich(a, r):  # nahtloser Weichzeichner
    f = np.fft.fft2(a); y = np.fft.fftfreq(S)[:, None]; x = np.fft.fftfreq(S)[None]; return np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y))))
def reifen():  # Kachel 2.56 m: zwei Reifenspuren quer (u), Fahrtrichtung v; Hoehe .5 = unberuehrt, 1 Einheit = 8 cm
    m = 2.56; rng = np.random.default_rng(4); v, u = np.mgrid[0:S, 0:S] / S * m; u -= m / 2; r = lambda q: (lambda a: a / a.std())(weich(rng.normal(size=(S, S)), q)); wob = r(60) * .008; h = np.zeros((S, S))
    for c in (-.76, .76):
        x = u - c + wob; w = .135; inn = 1 / (1 + np.exp((np.abs(x) - w) / .006)); chev = (v + np.abs(x) * .75 + (x > 0) * .04) % .08; stolle = 1 / (1 + np.exp((np.abs(chev - .04) - .021) / .0022)); mitte = 1 / (1 + np.exp((np.abs(x) - .012) / .002)); rille = 1 / (1 + np.exp((np.abs(np.abs(x) - .075) - .005) / .0015))
        halt = np.clip(.75 + r(34) * .35, .15, 1); h += inn * (-.018 - .014 * stolle * (1 - mitte) * (1 - rille) * halt); h += np.exp(-((np.abs(x) - w - .028) / .022) ** 2) * .012 * np.clip(1 + r(9) * .45, .2, 2)
    h += r(2.2) * .0009 * (h < -.005) + r(4) * .0006; nx, nz = norm(h, m); packen('reifen', nx, -nz, .5 + h / .08, 1 - np.clip(-h / .045, 0, 1) * .5, .92 + h * 2)
def tritte():  # Kachel 4 m: Schrittfolgen mit Stiefelprofil, ueber den Rand umlaufend
    m = 4.0; rng = np.random.default_rng(11); v, u = np.mgrid[0:S, 0:S] / S * m; h = np.zeros((S, S)); r = lambda q: (lambda a: a / a.std())(weich(rng.normal(size=(S, S)), q))
    for a, ox, oz in ((.35, .4, .3), (1.45, 2.9, .2), (2.7, 3.4, 2.4), (.8, .6, 2.6), (2.05, 1.7, 1.6), (-.3, 2.2, 3.4)):
        c, s = np.cos(a), np.sin(a)
        for i in range(6):
            side = 1 if i % 2 else -1; q = i * .68 + rng.normal() * .04; px = ox + c * q - s * side * .11; pz = oz + s * q + c * side * .11; b = a + side * .13 + rng.normal() * .08; cb, sb = np.cos(b), np.sin(b)
            dx = (u - px + m / 2) % m - m / 2; dz = (v - pz + m / 2) % m - m / 2; x = dx * cb + dz * sb; y = -dx * sb + dz * cb; brt = np.where(x > -.02, .048 - .018 * np.clip((x - .06) / .09, 0, 1) ** 2, .036); sole = 1 / (1 + np.exp((np.sqrt((np.clip(np.abs(x) - .10, 0, None) / .045) ** 2 + (y / brt) ** 2) - 1) / .07)); steg = 1 / (1 + np.exp((np.abs(x + .045) - .016) / .004))
            prof = 1 / (1 + np.exp((np.abs(((x + np.abs(y) * .5) % .032) - .016) - .009) / .0014)); t = rng.uniform(.55, 1); h = np.minimum(h, -sole * t * (.013 + .010 * prof) * (1 - steg * .6)) + np.exp(-((np.sqrt((x / .165) ** 2 + (y / .068) ** 2) - 1) / .14) ** 2) * .007 * t * np.clip(1 + r(8) * .4, .2, 2)
    h += r(2) * .0007 + r(5) * .0008; nx, nz = norm(h, m); packen('tritte', nx, -nz, .5 + h / .08, 1 - np.clip(-h / .03, 0, 1) * .45, .92 + h * 2)
if __name__ == '__main__':
    os.makedirs(ROOT, exist_ok=True); reifen(); tritte()
    with cf.ThreadPoolExecutor(3) as ex: print(list(ex.map(tex, LAY.items())))
