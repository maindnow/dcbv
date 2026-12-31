# Prüft Kachel-Texturen: Nähte, eingebranntes Licht, Normal-Richtung (three.js braucht OpenGL, Unreal braucht DirectX), ARM-Kanäle. Aufruf: python -I tools/tex/pruefen.py public/assets/tex
import sys,glob,os,numpy as np
from PIL import Image
D=sys.argv[1]
for f in sorted(glob.glob(D+'/*.webp')):
    im=Image.open(f).convert('RGB'); a=np.asarray(im).astype(float)/255; n=os.path.basename(f)
    j=lambda A,ax:(np.abs(np.take(A,0,ax)-np.take(A,-1,ax)).mean())/(np.abs(np.diff(A,axis=ax)).mean()+1e-6)
    o=f'{n:28s}{im.size[0]:5d} Naht x{j(a,1):.2f} y{j(a,0):.2f}'
    if '_d.' in n:
        l=a.mean(2); k=16; s=l.shape[0]//k; b=l[:s*k,:s*k].reshape(k,s,k,s).mean((1,3)); yy,xx=np.mgrid[0:k,0:k]/k-.5; gx=(xx*(b-b.mean())).sum()/(xx**2).sum(); gy=(yy*(b-b.mean())).sum()/(yy**2).sum()
        o+=f'  Helligkeit {l.mean():.2f} dunkel<.04 {100*(l<.04).mean():.1f}% hell>.95 {100*(l>.95).mean():.1f}% Verlauf {np.hypot(gx,gy)/l.mean()*100:.1f}% Fleckigkeit {b.std()/l.mean()*100:.1f}%'
    if '_n.' in n:
        x=a[...,0]*2-1;y=a[...,1]*2-1; z=np.sqrt(np.clip(1-x*x-y*y,0,1))+.05; p=-x/z; q=y/z  # OpenGL: gruen zeigt nach oben
        # Integrierbarkeit: d(p)/dy == d(q)/dx (Bild-y nach unten)
        def rot(q): return np.abs((np.roll(p,-1,0)-np.roll(p,1,0))-(np.roll(q,-1,1)-np.roll(q,1,1))).mean()
        o+=f'  Mittel {x.mean():+.3f} {y.mean():+.3f}  GL-Fehler {rot(q):.4f} DX-Fehler {rot(-q):.4f} -> {"OpenGL" if rot(q)<rot(-q) else "DirectX"}'
    if '_m.' in n: o+='  Kanaele '+' '.join(f'{a[...,c].mean():.2f}±{a[...,c].std():.2f}' for c in range(3))
    print(o)
