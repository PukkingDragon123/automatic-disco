"""PIXEL ICONS · a contact sheet of chosen sprites at 4x: view.py out.png key-prefix [key-prefix ...]"""
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make  # noqa: E402
import numpy as np  # noqa: E402

out, pre = sys.argv[1], sys.argv[2:]
fs = sorted(f[:-4] for f in os.listdir(make.OUT) if f.endswith('.png') and f != 'atlas.png')
items = [(f.replace('_', ':', 1), np.asarray(Image.open(os.path.join(make.OUT, f + '.png')).convert('RGBA'))) for f in fs
         if any(f.replace('_', ':', 1).startswith(p) or f.replace('_', ':', 1) == p for p in pre)]
make.sheet(items, out, scale=int(os.environ.get("SC", 4)), cols=int(os.environ.get("COLS", min(12, max(1, len(items))))))
print(len(items))
