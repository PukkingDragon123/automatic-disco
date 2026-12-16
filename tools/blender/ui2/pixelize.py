"""Reduce the dock's 4x renders (dock_px.py) to crisp pixel art and cut the HUD's sprites.

    tools/blender/.venv/bin/python tools/blender/ui2/pixelize.py RAW_DIR [OUT_DIR=public/ui/mach]

Per layer: an alpha-weighted 4 x 4 box reduction in linear light, a hard alpha edge, every colour snapped (OKLab
nearest) to the master palette's ramps (src/art/palette.ts, read by tools/blender/tex.py), lone pixels folded into
their neighbours, and a 1 px ink outline round the machine. No dither, no blur: the sprites are drawn 2 CSS px a pixel
with image-rendering: pixelated.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import tex  # noqa: E402

RAW = os.path.abspath(sys.argv[1])
OUT = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', '..', 'public', 'ui', 'mach')
MT = json.load(open(os.path.join(RAW, 'meta.json')))
SS = MT['ss']
FX0, FY0, FX1, FY1 = MT['frame']
# each material snaps only to its own ramps (the ID pass says which material a pixel is)
MAT_RAMPS = {
    'olive': ['olive', 'steel'], 'frame': ['basalt', 'steel'], 'deck': ['basalt', 'ink'], 'dark': ['basalt', 'ink'],
    'paper': ['paper'], 'yellow': ['signalYellow', 'steel'], 'steel': ['steel'], 'polished': ['steel', 'quartz'],
    'gear': ['steel', 'iron'], 'collar': ['steel', 'basalt'], 'bronze': ['brass'], 'bolt': ['steel'], 'brass': ['brass'], 'oil': ['ink'],
    'lens': ['basalt', 'ink'], 'lamp_off': ['soil'], 'thread': ['steel'], 'clamp': ['glowAmber'],
    'lit_yellow': ['signalYellow'], 'lit_green': ['malachite'], 'lit_blue': ['sapphire'], 'lit_orange': ['signalOrange'],
    'lit_red': ['ruby'], 'lamp_amber': ['glowAmber'], 'lamp_green': ['malachite'], 'lamp_red': ['ruby'],
}
RAMPS = sorted({r for v in MAT_RAMPS.values() for r in v} | {'steel', 'basalt', 'ink'})
INK = np.array([0x10, 0x12, 0x11], np.float32) / 255


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def oklab(c):
    """linear sRGB (..., 3) to OKLab"""
    m1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
    m2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
    lms = np.cbrt(np.maximum(c @ m1.T, 0))
    return lms @ m2.T


PAL = np.array([[(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255] for r in RAMPS for v in tex.RAMPS[r]], np.float32)
PAL_LAB = oklab(lin(PAL))
_ROWS = {}
_i = 0
for _r in RAMPS:
    _ROWS[_r] = list(range(_i, _i + len(tex.RAMPS[_r])))
    _i += len(tex.RAMPS[_r])


def allowed(mat):
    base = mat.split('.')[0]
    rs = MAT_RAMPS.get(base) or next((v for k, v in MAT_RAMPS.items() if base.startswith(k)), ['steel', 'basalt'])
    return np.array(sorted({i for r in rs for i in _ROWS[r]}))


def load(name):
    return np.asarray(Image.open(os.path.join(RAW, name + '.png')).convert('RGBA'), np.float32) / 255


def reduce(a):
    """4x4 box in linear light, weighted by alpha: (colour linear, alpha)"""
    h, w = a.shape[0] // SS, a.shape[1] // SS
    a = a[:h * SS, :w * SS].reshape(h, SS, w, SS, 4)
    al = a[..., 3]
    c = lin(a[..., :3]) * al[..., None]
    A = al.sum(axis=(1, 3))
    C = c.sum(axis=(1, 3)) / np.maximum(A, 1e-6)[..., None]
    return C, A / (SS * SS)


def ids(name):
    """the material each art pixel shows most (from the ID pass), as a material name per pixel"""
    p = os.path.join(RAW, name + '_id.png')
    if not os.path.exists(p):
        return None
    names = json.load(open(os.path.join(RAW, name + '_id.json')))
    a = np.asarray(Image.open(p).convert('RGBA'))
    k = np.clip(np.round((a[..., 0].astype(int) - 8) / 6), 0, len(names) - 1).astype(int)
    k[a[..., 3] < 128] = -1
    h, w = a.shape[0] // SS, a.shape[1] // SS
    k = k[:h * SS, :w * SS].reshape(h, SS, w, SS)
    cnt = np.stack([(k == i).sum(axis=(1, 3)) for i in range(len(names))], -1)
    return np.array(names, dtype=object)[cnt.argmax(-1)]


def quant(C, mat=None):
    lab = oklab(C)
    d = ((lab[:, :, None, :] - PAL_LAB[None, None]) ** 2 * np.array([1.4, 1.0, 1.0])).sum(-1)
    if mat is not None:
        mask = np.full(d.shape, np.inf)
        for m in set(mat.ravel()):
            sel = mat == m
            mask[sel[..., None] & np.isin(np.arange(len(PAL)), allowed(m))[None, None]] = 0
        d = d + mask
    return d.argmin(-1)


def fold(idx, solid):
    """a pixel unlike all four neighbours, three or four of which agree, takes their colour"""
    out = idx.copy()
    h, w = idx.shape
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not solid[y, x]:
                continue
            n = [idx[y - 1, x], idx[y + 1, x], idx[y, x - 1], idx[y, x + 1]]
            ns = [solid[y - 1, x], solid[y + 1, x], solid[y, x - 1], solid[y, x + 1]]
            if not all(ns) or idx[y, x] in n:
                continue
            vals, cnt = np.unique(n, return_counts=True)
            if cnt.max() >= 3:
                out[y, x] = vals[cnt.argmax()]
    return out


def tiles(C, A, mat):
    """make the bays one tile: every pixel but the module plates (olive_m*, each bay's own wear) becomes the mean of
    the bays in linear light, so render noise cannot step at a seam and the shared parts read the same in every bay"""
    B = MT['bay']
    cols = [slice(int(k * B - FX0), int((k + 1) * B - FX0)) for k in range(MT['bays'])]
    Cm, Am = np.mean([C[:, c] for c in cols], 0), np.mean([A[:, c] for c in cols], 0)
    own = np.vectorize(lambda m: str(m).startswith('olive_m'))(mat)
    for c in cols:
        C[:, c] = np.where(own[:, c, None], C[:, c], Cm)
        A[:, c] = np.where(own[:, c], A[:, c], Am)


def pixel(name, cut=0.5, shadow=False, outline=False, tile=False):
    """a layer to an RGBA uint8 image of art pixels (the whole frame)"""
    C, A = reduce(load(name))
    mat = ids(name)
    if tile and mat is not None:
        tiles(C, A, mat)
    solid = A >= (0.85 if shadow else cut)
    idx = fold(quant(C, mat), solid)
    rgb = PAL[idx]
    img = np.zeros(A.shape + (4,), np.float32)
    img[solid, :3] = rgb[solid]
    img[solid, 3] = 1
    if shadow:
        sh = (~solid) & (A >= 0.18)
        img[sh, :3] = INK * 0.6
        img[sh, 3] = np.where(A[sh] > 0.5, 0.55, 0.35)
    if outline:
        o = np.zeros_like(solid)
        o[1:] |= solid[:-1]; o[:-1] |= solid[1:]; o[:, 1:] |= solid[:, :-1]; o[:, :-1] |= solid[:, 1:]
        o &= ~solid
        img[o, :3] = INK
        img[o, 3] = 1
    return (img * 255 + 0.5).astype(np.uint8)


def box(img, x0, y0, x1, y1):
    """crop by unit coordinates (y up)"""
    c0, c1 = int(round(x0 - FX0)), int(round(x1 - FX0))
    r0, r1 = int(round(FY1 - y1)), int(round(FY1 - y0))
    return img[r0:r1, c0:c1]


def save(arr, name, d=None):
    Image.fromarray(arr).save(os.path.join(d or OUT, name + '.png'))
    print('wrote', name, arr.shape[1], 'x', arr.shape[0])


# the padlock a locked mode shows on its lens, set by hand pixel by pixel (k ink, s/m steel, b/B/d brass)
LOCK = ['..kkkk..', '.kmssmk.', '.ks..sk.', '.km..mk.', 'kkkkkkkk', 'kbbbbbBk', 'kbBkkBBk', 'kbBkdBdk', 'kBBBBddk', 'kkkkkkkk']
LOCK_C = {'k': 0x13161c, 's': 0xb1b2aa, 'm': 0x6e7373, 'b': 0xcea457, 'B': 0x946c21, 'd': 0x4f3e13}


def padlock():
    a = np.zeros((len(LOCK), len(LOCK[0]), 4), np.uint8)
    for y, row in enumerate(LOCK):
        for x, ch in enumerate(row):
            if ch in LOCK_C:
                v = LOCK_C[ch]
                a[y, x] = (v >> 16 & 255, v >> 8 & 255, v & 255, 255)
    return a


# hand-set wear on each bay tile so neighbours never read as copies: (x, row, colour), colours from the ramps
MARKS = {
    0: [(8, 55, 0xb1b2aa), (9, 55, 0xb1b2aa), (10, 55, 0x8e9190), (30, 64, 0x773717), (31, 64, 0x4e2817)],
    1: [(3, 16, 0x2a2f32), (4, 16, 0x4e2817), (3, 17, 0x2a2f32), (21, 64, 0x4e2817)],
    2: [(40, 28, 0xb1b2aa), (40, 29, 0x8e9190), (40, 30, 0x8e9190), (3, 57, 0x35351e), (4, 57, 0x222316)],
}


def strip(frames):
    return np.concatenate(frames, axis=1)


def main():
    os.makedirs(OUT, exist_ok=True)
    B, H, X0, X1, NB = MT['bay'], MT['h'], MT['x0'], MT['x1'], MT['bays']
    out = {'px': 2, 'h': H + 2, 'bay': B}
    have = lambda n: os.path.exists(os.path.join(RAW, n + '.png'))  # noqa: E731
    if have('base'):
        base = pixel('base', outline=True, tile=True)
        save(base, 'full', RAW)
        save(box(base, X0 - 1, -1, 0, H + 1), 'cap_l')
        for b in range(NB):
            t = box(base, b * B, -1, (b + 1) * B, H + 1).copy()
            for x, y, c in MARKS.get(b, []):
                t[y, x] = (c >> 16 & 255, c >> 8 & 255, c & 255, 255)
            save(t, f'bay_{b}')
        save(box(base, NB * B, -1, X1 + 1, H + 1), 'cap_r')
        out.update(cap_l=X0 - 1, cap_r=X1 + 1 - NB * B)
    gx0, gy0, gx1, gy1 = MT['gw']
    if have('gears_0'):
        save(strip([box(pixel(f'gears_{f}'), gx0, gy0, gx1, gy1) for f in range(MT['frames'])]), 'gears')
        out['gears'] = dict(x=gx0 - (X0 - 1), y=H + 1 - gy1, w=gx1 - gx0, h=gy1 - gy0, n=MT['frames'])
    (ex, ey), er = [int(v) for v in MT['ec']], int(MT['er'])
    if have('enc_0'):
        save(strip([box(pixel(f'enc_{f}'), ex - er, ey - er, ex + er, ey + er) for f in range(MT['frames'])]), 'enc')
        out['enc'] = dict(x=ex - er - NB * B, y=H + 1 - (ey + er), w=2 * er, h=2 * er, n=MT['frames'])
    sy = MT['screw_y']
    if have('screw'):
        save(box(pixel('screw'), B, sy - 2, 2 * B, sy + 2), 'screw')
        out['screw'] = dict(y=H + 1 - (sy + 2), h=4, pitch=4, pad=4)
    mid = B + 22
    d0 = MT['deck'][0]
    if have('carriage'):
        save(box(pixel('carriage', shadow=True), mid - 9, d0 - 5, mid + 10, H + 1), 'carriage')
        out['carriage'] = dict(x=22 - 9, y=0, w=19, h=H + 1 - (d0 - 5))
    wc, wo, _ = MT['well']
    if have('btn_up_off'):
        rows = []
        for st in ('up', 'dn'):
            rows.append(strip([box(pixel(f'btn_{st}_{c}'), mid - wo / 2, wc - wo / 2, mid + wo / 2, wc + wo / 2) for c in ['off'] + MT['lens']]))
        save(np.concatenate(rows, axis=0), 'btn')
        out['btn'] = dict(x=22 - wo // 2, y=H + 1 - (wc + wo // 2), s=wo, cols=['off'] + MT['lens'])
    if have('lamp_amber'):
        save(strip([box(pixel(f'lamp_{c}', cut=0.4), B + 37, 2, B + 42, 7) for c in MT['lamps']]), 'lamp')
        out['lamp'] = dict(x=37, y=H + 1 - 7, s=5, cols=MT['lamps'])
    save(padlock(), 'lock')
    out['lock'] = dict(w=8, h=10)
    out['label'] = dict(tag=[2, 10], name=[11, 36], y=H + 1 - MT['label'][1], h=MT['label'][1] - MT['label'][0])
    out['icon'] = dict(x=22 - 16, y=H + 1 - (wc + 16), s=32)
    mp = os.path.join(OUT, 'dock.json')
    old = json.load(open(mp)) if os.path.exists(mp) else {}
    old.update(out)
    json.dump(old, open(mp, 'w'), indent=1)


main()
