"""Erzeugt alle Waffen-, Geraete-, Zubehoer- und Arm-Modelle nach public/assets/models/.

  /home/user/.venv-bpy/bin/python tools/blender/waffen.py [namen...] [--views=r,l,q,h,aim,e,ao]
  Vorschaubilder nur, wenn DCBV_PREVIEW=<ordner> gesetzt ist.
"""
import os, sys, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import waffen_teile as W

MODELS = {}
for mod in ('waffen_lang', 'waffen_kurz', 'waffen_zubehoer', 'waffen_arme'):
    try:
        MODELS.update(importlib.import_module(mod).MODELS)
    except ModuleNotFoundError as e:
        if e.name != mod: raise

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    vw = next((a.split('=', 1)[1].split(',') for a in sys.argv[1:] if a.startswith('--views=')), [])
    for name in args or list(MODELS):
        t = time.time()
        W.reset()
        front = MODELS[name]()
        lo, hi = W.finalize(name)
        print('ZEIT bau+backen %.1fs' % (time.time() - t))
        if front is not None and name.startswith('w_'): W.sight_check(name, front)
        W.views(name, lo, hi, vw)
        print('FERTIG %s %.1fs' % (name, time.time() - t))
