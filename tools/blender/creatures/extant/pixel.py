"""The hand-painted pixel skin (CREATURE-BIBLE.md, ODDWORLD look): the baked albedo boxed down to a fixed texel
density, cleaned into flat clusters (a 3x3 majority pass drops lone speckles), and snapped to a small per-species
palette with no dither. The runtime draws it texel-crisp (src/extant/creatures/assets.ts pixTex). build.py calls
skin() and mask(); run alone it re-skins textures already in public/models/creatures without a re-bake:
    tools/blender/.venv/bin/python tools/blender/creatures/extant/pixel.py [ids...]
"""
import json
import math
import os
import re
import sys
import numpy as np
from PIL import Image

PXM = 72          # texels per metre of hide (ODDWORLD props ~48, creatures read closer in EXTANT)
PACK = 0.55       # share of the atlas the islands fill
COLOURS = 40      # palette size per species
AO_DARKEN = 0.15  # R12, the same limit validate.py states


def res_for(area_m2):
    r = math.sqrt(area_m2 / PACK) * PXM
    return int(min(1024, max(256, 2 ** round(math.log2(max(r, 1))))))


def _kmeans(X, k, it=14, seed=7):
    rs = np.random.default_rng(seed)
    S = X[rs.choice(len(X), min(len(X), 30000), replace=False)]
    C = S[rs.choice(len(S), k, replace=False)].copy()
    for _ in range(it):
        d = ((S[:, None, :] - C[None]) ** 2).sum(-1)
        a = d.argmin(1)
        for j in range(k):
            m = a == j
            if m.any():
                C[j] = S[m].mean(0)
    return C


def _assign(X, C):
    out = np.empty(len(X), np.int32)
    for i in range(0, len(X), 65536):
        out[i:i + 65536] = ((X[i:i + 65536, None, :] - C[None]) ** 2).sum(-1).argmin(1)
    return out


def _majority(idx, k):
    """3x3 majority: a texel joins its neighbours' colour when five or more of the nine agree on another"""
    H, W = idx.shape
    pad = np.pad(idx, 1, mode='edge')
    cnt = np.zeros((k, H, W), np.uint8)
    for dy in range(3):
        for dx in range(3):
            sh = pad[dy:dy + H, dx:dx + W]
            np.add.at(cnt, (sh, np.arange(H)[:, None], np.arange(W)[None]), 1)
    best = cnt.argmax(0)
    return np.where(cnt.max(0) >= 5, best, idx)


def skin(col, ao, res, k=COLOURS):
    """col, ao: float arrays (h, w, 3) and (h, w) in 0..1 at bake size -> uint8 (res, res, 3) pixel skin"""
    col = col * (1 - AO_DARKEN + AO_DARKEN * ao[..., None])
    im = Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').resize((res, res), Image.BOX)
    X = np.asarray(im).reshape(-1, 3).astype(np.float32)
    # cluster in a rough perceptual space so dark hide keeps as many steps as the light belly
    Y = np.sqrt(X / 255)
    C = _kmeans(Y, k)
    idx = _majority(_assign(Y, C).reshape(res, res), k)
    pal = (np.clip(C, 0, 1) ** 2 * 255 + 0.5).astype(np.uint8)
    return pal[idx]


def mask(z, res):
    """recolour masks to the skin's texel grid (nearest, so a mask edge lands on a texel edge)"""
    return np.asarray(Image.fromarray(z).resize((res, res), Image.NEAREST))


def save(path, arr, mode):
    Image.fromarray(arr, mode).save(path, 'WEBP', lossless=True, method=6)


def _area_from_roster(rec):
    b = rec['bones']
    a = 0.0
    for p, t, r in zip(b['pos'], b['tip'], b['rad']):
        a += 2 * math.pi * r * math.dist(p, t)
    return a * 1.35  # heads, feet and display parts the bone tubes miss


def retro(ids):
    here = os.path.dirname(os.path.abspath(__file__))
    repo = os.path.abspath(os.path.join(here, '..', '..', '..', '..'))
    out = os.path.join(repo, 'public', 'models', 'creatures')
    gen = open(os.path.join(repo, 'src', 'extant', 'creatures', 'roster.gen.ts')).read()
    for line in gen.splitlines():
        m = re.match(r'\s+(\w+): (\{.*\}) as SpeciesRec,', line)
        if not m or (ids and m.group(1) not in ids):
            continue
        sid, rec = m.group(1), json.loads(m.group(2))
        cp, mp, zp = (os.path.join(out, rec['tex'][k]) for k in 'cmz')
        c = np.asarray(Image.open(cp).convert('RGB')).astype(np.float32) / 255
        if c.shape[0] < 2048:
            print(f'{sid}: already a pixel skin ({c.shape[0]}px), skipped')
            continue
        ao = np.asarray(Image.open(mp).convert('RGB').resize(c.shape[1::-1], Image.BILINEAR)).astype(np.float32)[..., 0] / 255
        c = c / (0.6 + 0.4 * ao[..., None] ** 0.8)  # undo the old 40 % baked AO
        res = res_for(_area_from_roster(rec))
        save(cp, skin(c, ao, res), 'RGB')
        save(zp, mask(np.asarray(Image.open(zp).convert('RGBA')), res), 'RGBA')
        print(f'{sid}: {res}px, c {os.path.getsize(cp) / 1e3:.0f} kB, z {os.path.getsize(zp) / 1e3:.0f} kB')


if __name__ == '__main__':
    retro([a for a in sys.argv[1:] if not a.startswith('--')])
