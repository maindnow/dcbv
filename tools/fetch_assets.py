"""Laedt CC0-Material und HDRI-Himmel von Poly Haven, verkleinert und packt sie fuers Spiel.
Himmel: HDR -> log-kodiertes WebP (Sonne entfernt, Richtung und Farbe in sky.json), dient als Hintergrund und Umgebungslicht."""
import json, urllib.request, io, os, sys, concurrent.futures as cf, numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets'); UA = {'User-Agent': 'generic-client'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
TEX = {'sand': 'gravelly_sand', 'hard': 'sandstone_cracks', 'dirt': 'dry_ground_rocks', 'cliff': 'rock_face_03', 'layers': 'cliff_side', 'mud': 'mud_cracked_dry_03', 'road': 'rocky_trail_02', 'grit': 'rocky_trail',
  'plaster': 'plaster_grey_04', 'stucco': 'clay_block_wall', 'blocks': 'white_sandstone_bricks_03', 'concrete': 'concrete_layers_02', 'slab': 'cracked_concrete', 'iron': 'worn_corrugated_iron', 'painted': 'container_side', 'steel': 'metal_plate_02', 'planks': 'brown_planks_03', 'cloth': 'hessian_380'}
# Nachbearbeitung: glatt = grossflaechige Flecken daempfen (0..1, die liefert der Shader in groesserem Massstab), grau = Farbe raus (wird je Bauteil eingefaerbt), metall0 = kein Metall
FEIN = {'plaster': {'glatt': .75, 'grau': .5, 'ao': 1.8, 'eben': 1}, 'stucco': {'glatt': .7}, 'blocks': {'glatt': .5, 'grau': .45}, 'concrete': {'glatt': .6}, 'planks': {'glatt': .5}, 'painted': {'grau': 1, 'hell': .62}, 'cloth': {'grau': .6, 'glatt': .5, 'metall0': 1}}
SKY = {'mittag': 'kloofendal_48d_partly_cloudy_puresky', 'abend': 'wasteland_clouds_puresky', 'sturm': 'kloofendal_28d_misty_puresky'}
def fein(im, key, o):
    a = np.asarray(im).astype(np.float32) / 255
    if key == 'Diffuse':
        if o.get('glatt'): # Tiefpass mit Umlauf, damit die Kachel nahtlos bleibt
            n = a.shape[0]; f = np.fft.fftfreq(n) * n; g = np.exp(-(f[:, None] ** 2 + f[None] ** 2) / (2 * 3.2 ** 2)); lo = np.stack([np.fft.ifft2(np.fft.fft2(a[..., c]) * g).real for c in range(3)], -1); a = a * (a.mean((0, 1)) / np.maximum(lo, .02)) ** o['glatt']
        if o.get('grau'): l = (a @ np.array([.2126, .7152, .0722], np.float32))[..., None]; a = a + (l - a) * o['grau']
        if o.get('hell'): a = a * (o['hell'] / a.mean())
    if key == 'arm': a = a.copy(); a[..., 0] *= o.get('ao', 1); a[..., 2] *= not o.get('metall0')
    if key == 'nor_gl' and o.get('eben'): a = a - np.array([a[..., 0].mean() - .5, a[..., 1].mean() - .5, 0], np.float32) # schiefe Grundneigung raus
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def entlichten(im, r=60):  # grossen Helligkeitsverlauf herausrechnen, damit die Kachel nicht auffaellt
    a = np.asarray(im, np.float32) / 255; h, w, _ = a.shape; l = a.mean(2); b = np.asarray(Image.fromarray(np.uint8(np.tile(l, (3, 3)) * 255)).filter(ImageFilter.GaussianBlur(r)).crop((w, h, 2 * w, 2 * h)), np.float32) / 255; return Image.fromarray(np.uint8(np.clip(a * (l.mean() / np.clip(b, .05, None))[..., None], 0, 1) * 255))
def tex(kv):
    k, n = kv; f = json.loads(get(f'https://api.polyhaven.com/files/{n}'))
    for key, out, size, q in (('Diffuse', 'd', 1024, 82), ('nor_gl', 'n', 1024, 86), ('arm', 'm', 512, 80)):
        im = Image.open(io.BytesIO(get(f[key]['1k']['jpg']['url']))).convert('RGB'); im = im.resize((size, size), Image.LANCZOS); im = fein(im, key, FEIN[k]) if k in FEIN else im
        if key == 'Diffuse' and k in ('layers', 'road'): im = entlichten(im)
        if key == 'arm' and k == 'road': a = np.asarray(im).copy(); g = a[..., 1].astype(float); a[..., 1] = np.clip(g - g.mean() + 215, 170, 250); im = Image.fromarray(a)  # trockene Piste: Rauheit um .84
        im.save(f'{ROOT}/tex/{k}_{out}.webp', quality=q, method=5)
    return k
def hdr(b):
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); d = b[i:j].split(); H, W = int(d[1]), int(d[3]); a = np.frombuffer(b, np.uint8, offset=j + 1); out = np.zeros((H, W, 4), np.uint8); p = 0
    for y in range(H):
        p += 4
        for c in range(4):
            x = 0; row = out[y, :, c]
            while x < W:
                n = int(a[p]); p += 1
                if n > 128: row[x:x + n - 128] = a[p]; p += 1; x += n - 128
                else: row[x:x + n] = a[p:p + n]; p += n; x += n
    return out[..., :3].astype(np.float32) * np.exp2(out[..., 3:].astype(np.float32) - 136)
def sky(kv):
    k, n = kv; raw = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['hdri']['4k']['hdr']['url']; a = hdr(get(raw)); H, W, _ = a.shape
    lum = a @ np.array([.2126, .7152, .0722], np.float32); up = lum[:H // 2 + 60]; y, x = np.unravel_index(np.argmax(up), up.shape)
    th = (y + .5) / H * np.pi; ph = (x + .5) / W * 2 * np.pi  # three: u = atan2(z,x)/2pi + .5
    d = [float(np.sin(th) * np.cos(ph - np.pi)), float(np.cos(th)), float(np.sin(th) * np.sin(ph - np.pi))]
    hz = a[int(H * .455):int(H * .49)]; hor = hz.reshape(-1, 3).mean(0); zen = a[:H // 5].reshape(-1, 3).mean(0); info = {'sun': d, 'elev': float(90 - np.degrees(th)), 'peak': float(lum.max()), 'horizon': hor.tolist(), 'zenith': zen.tolist(), 'mean': float(lum[:H // 2].mean())}
    cap = np.percentile(lum[:H // 2], 99.6) * 2.2; a *= np.minimum(1, cap / np.maximum(lum, 1e-6))[..., None]
    lo, hi = -7.0, 5.0; e = (np.log2(np.maximum(a, 2 ** lo)) - lo) / (hi - lo); e = np.clip(e * 255 + np.random.default_rng(1).uniform(-.5, .5, e.shape), 0, 255).astype(np.uint8)
    Image.fromarray(e).save(f'{ROOT}/hdri/{k}.webp', quality=90, method=5); info['src'] = n; return k, info
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(5) as ex: print(list(ex.map(tex, [kv for kv in TEX.items() if len(sys.argv) < 2 or 'tex' in sys.argv or kv[0] in sys.argv])))
    if len(sys.argv) > 1 and not {'himmel'} & set(sys.argv): sys.exit()
    with cf.ThreadPoolExecutor(3) as ex: r = dict(ex.map(sky, SKY.items()))
    json.dump(r, open(f'{ROOT}/hdri/sky.json', 'w'), indent=1); print(json.dumps(r, indent=1))
