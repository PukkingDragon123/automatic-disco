"""The pixel painter: rasterises the mesh into its atlas (each texel knows its rest-pose point, normal and body
coordinates), then a species' coat function decides each texel's ZONE (which colour of the design it takes: coat,
belly, bare skin, keratin, iris...) and TONE (palette steps up or down from that colour: fur strokes, locks, folds,
cavities). The runtime colourises zones with the design's colours (src/life/anatomy/real), so one painted map serves
every individual, breed and splice of the species.

Output PNG (RGBA, A = 255 everywhere): R = zone, G = 128 + 16 * tone, B = pattern bits (which of the eight coat
patterns cover the texel: stripes, spots, bands, mottled, saddle, rings, flankSpots, shoulderStripes).
"""
from __future__ import annotations

import math

import numpy as np

ZONES = dict(none=0, base=1, belly=2, pattern=3, accent=4, skin=5, keratin=6, iris=7, pupil=8, sclera=9, mouth=10,
             teeth=11, inner=12, nose=13, rim=14, pad=15, scar=16, horn=17, dark=18)
PATTERNS = ['stripes', 'spots', 'bands', 'mottled', 'saddle', 'rings', 'flankSpots', 'shoulderStripes']


# ------------------------------------------------------------------------------------------------ noise
def _hash3(ix, iy, iz, seed=0):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + iz.astype(np.int64) * 1274126177 + seed * 1013904223) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / float(0xFFFFFF)


def vnoise(P, seed=0):
    """value noise in [0,1] at points P (n,3)"""
    P = np.asarray(P, dtype=np.float64)
    i = np.floor(P).astype(np.int64)
    f = P - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash3(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(P, oct=3, seed=0):
    a, s, tot, out = 1.0, 1.0, 0.0, 0.0
    for o in range(oct):
        out = out + vnoise(P * s, seed + o * 17) * a
        tot += a
        a *= 0.5
        s *= 2.03
    return out / tot


def worley(P, seed=0, jitter=0.85):
    """cellular noise: (F1, F2, cell id hash) at points P (n,3), cells of size 1"""
    P = np.asarray(P, dtype=np.float64)
    i = np.floor(P).astype(np.int64)
    F1 = np.full(len(P), 9.0)
    F2 = np.full(len(P), 9.0)
    cid = np.zeros(len(P))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                cx, cy, cz = i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz
                jx = _hash3(cx, cy, cz, seed) * jitter + (1 - jitter) / 2
                jy = _hash3(cx, cy, cz, seed + 1) * jitter + (1 - jitter) / 2
                jz = _hash3(cx, cy, cz, seed + 2) * jitter + (1 - jitter) / 2
                d = np.sqrt((cx + jx - P[:, 0]) ** 2 + (cy + jy - P[:, 1]) ** 2 + (cz + jz - P[:, 2]) ** 2)
                closer = d < F1
                F2 = np.where(closer, F1, np.minimum(F2, d))
                cid = np.where(closer, _hash3(cx, cy, cz, seed + 3), cid)
                F1 = np.where(closer, d, F1)
    return F1, F2, cid


BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0 - 0.5


# ------------------------------------------------------------------------------------------------ raster
class Texels:
    """every covered texel of the atlas with what it shows"""

    def __init__(self, size):
        self.size = size
        self.mask = np.zeros((size, size), dtype=bool)
        self.attrs = {}

    def flat(self, name):
        return self.attrs[name][self.iy, self.ix]

    def finish(self):
        self.iy, self.ix = np.nonzero(self.mask)
        self.n = len(self.iy)
        for k, a in self.attrs.items():
            setattr(self, k, a[self.iy, self.ix])
        # a few derived values every painter wants
        self.ny = self.N[:, 1]
        self.dither = BAYER4[self.iy % 4, self.ix % 4]


def rasterise(size, tris_uv, tris_attr, names, dims, pad=3):
    """tris_uv (t,3,2) in 0..1 (v up); tris_attr dict name -> (t,3,d) per-corner values (interpolated) or (t,d) per-face
    (constant); returns Texels"""
    T = Texels(size)
    for nm in names:
        T.attrs[nm] = np.zeros((size, size, dims[nm]))
    T.attrs['face'] = np.full((size, size, 1), -1.0)
    UV = tris_uv * size
    UV[..., 1] = size - UV[..., 1]   # rows go down
    for t in range(len(UV)):
        a, b, c = UV[t]
        x0, x1 = int(max(0, math.floor(min(a[0], b[0], c[0]) - 0.5))), int(min(size - 1, math.ceil(max(a[0], b[0], c[0]) + 0.5)))
        y0, y1 = int(max(0, math.floor(min(a[1], b[1], c[1]) - 0.5))), int(min(size - 1, math.ceil(max(a[1], b[1], c[1]) + 0.5)))
        if x1 < x0 or y1 < y0:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(det) < 1e-12:
            continue
        l0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / det
        l1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / det
        l2 = 1 - l0 - l1
        eps = 0.02
        inside = (l0 >= -eps) & (l1 >= -eps) & (l2 >= -eps)
        if not inside.any():
            continue
        yy, xx = (ys[inside] - 0.5).astype(int), (xs[inside] - 0.5).astype(int)
        L0, L1, L2 = np.clip(l0[inside], 0, 1), np.clip(l1[inside], 0, 1), np.clip(l2[inside], 0, 1)
        s = L0 + L1 + L2
        L0, L1, L2 = L0 / s, L1 / s, L2 / s
        for nm in names:
            v = tris_attr[nm][t]
            if v.ndim == 2:
                T.attrs[nm][yy, xx] = L0[:, None] * v[0] + L1[:, None] * v[1] + L2[:, None] * v[2]
            else:
                T.attrs[nm][yy, xx] = v
        T.attrs['face'][yy, xx, 0] = t
        T.mask[yy, xx] = True
    # pad islands outward so filtering at the seams never reads an empty texel
    for _ in range(pad):
        m = T.mask
        grow = np.zeros_like(m)
        src_y = np.zeros(m.shape, dtype=int)
        src_x = np.zeros(m.shape, dtype=int)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sh = np.roll(np.roll(m, dy, 0), dx, 1)
            new = sh & ~m & ~grow
            yy, xx = np.nonzero(new)
            src_y[yy, xx] = (yy - dy) % m.shape[0]
            src_x[yy, xx] = (xx - dx) % m.shape[1]
            grow |= new
        yy, xx = np.nonzero(grow)
        for nm in list(T.attrs):
            T.attrs[nm][yy, xx] = T.attrs[nm][src_y[yy, xx], src_x[yy, xx]]
        T.mask |= grow
    for nm in list(T.attrs):
        if T.attrs[nm].shape[-1] == 1:
            T.attrs[nm] = T.attrs[nm][..., 0]
    T.finish()
    return T


def ao(S, P, N, scale, groups=None):
    """ambient occlusion from the anatomy's distance field: how much hide crowds the space just off the surface"""
    occ = np.zeros(len(P))
    for h, w in ((0.25, 0.45), (0.6, 0.35), (1.2, 0.2)):
        d = S.eval(P + N * h * scale, groups)
        occ += w * np.clip(1 - d / (h * scale), 0, 1)
    return np.clip(occ, 0, 1)


def encode(T, zone, tone, pat, glow=None):
    img = np.zeros((T.size, T.size, 4), dtype=np.uint8)
    img[..., 3] = 255
    g = np.zeros(T.n, dtype=np.int64) if glow is None else np.clip(np.round(glow), 0, 7).astype(np.int64)
    img[T.iy, T.ix, 0] = (zone.astype(np.int64) | (g << 5)).astype(np.uint8)
    img[T.iy, T.ix, 1] = np.clip(128 + np.round(tone).astype(int) * 16, 0, 255).astype(np.uint8)
    img[T.iy, T.ix, 2] = pat.astype(np.uint8)
    return img


def preview(img, zone_rgb, steps=7):
    """a quick colour proof of an encoded map: zone -> (ramp colours, base step)"""
    out = np.zeros(img.shape[:2] + (3,), dtype=np.uint8)
    z, t = img[..., 0] & 31, (img[..., 1].astype(int) - 128) // 16
    for zid, (ramp, step) in zone_rgb.items():
        m = z == zid
        if not m.any():
            continue
        idx = np.clip(step + t[m], 0, len(ramp) - 1)
        out[m] = np.array(ramp)[idx]
    return out


# ------------------------------------------------------------------------------------------------ patterns
def pattern_bits(T, s_norm, theta, region, P, L):
    """eight coat patterns as bit masks (texels of the coat only; the painter ANDs with coat zones), each laid out the
    way it lies on real animals: s_norm 0 tail tip .. 1 nose, theta 0 dorsal .. 1 ventral, region template region ids,
    L the body length. Edges are warped by noise so nothing is a perfect circle or a ruled line.

    stripes          tiger bars from the spine down the flanks, tapering to points before the belly; bars round the
                     outsides of the legs, rings on the tail, fine lines on the face
    spots            leopard rosettes (broken rings) on the trunk, solid spots shrinking down the legs and on the head
    bands            broad saddle bands across the back and rings down the tail (a genet's or an okapi's)
    mottled          irregular blotches over back and flanks, finer toward the extremities (a giraffe's or a toad's)
    saddle           a dark saddle from the withers to the loins, its edge feathered down the flanks
    rings            rings round the tail and the lower legs (a ring-tailed lemur's, a raccoon's)
    flankSpots       pale dapples in rows along the flanks and a pale flank line under them (a chital's, a fallow deer's)
    shoulderStripes  a quagga's bold stripes over the neck and shoulders fading out along the barrel
    """
    lf = getattr(T, 'lf', np.full(T.n, -1.0))
    bits = np.zeros(T.n, dtype=np.int64)
    q = P / L
    w1 = fbm(q * 7.0, 3, 5) - 0.5
    w2 = fbm(q * 7.0 + 17.3, 3, 6) - 0.5
    trunk = (region >= 2) & (region <= 4)
    limb = region >= 7
    head = (region == 5) | (region == 6)
    tail = region == 1
    # stripes
    ph = s_norm * 17.0 + w1 * 1.1 + theta * 0.35
    sv = 0.5 + 0.5 * np.cos(2 * math.pi * ph)
    width = 0.34 * np.clip(1 - (theta - 0.2) / 0.5, 0, 1)
    st = trunk & (sv > 1 - width)
    lph = lf * 7.5 + w2 * 0.8
    st |= limb & (theta < 0.62) & (0.5 + 0.5 * np.cos(2 * math.pi * lph) > 0.72 + theta * 0.2) & (lf < 0.85)
    st |= tail & (0.5 + 0.5 * np.cos(2 * math.pi * (s_norm * 40.0 + w1 * 0.4)) > 0.62)
    st |= head & (0.5 + 0.5 * np.cos(2 * math.pi * (theta * 6.0 + w2 * 1.5)) > 0.85) & (theta < 0.5)
    bits |= np.where(st, 1, 0)
    # spots: rosettes on the trunk, solid spots elsewhere
    Qw = q + np.stack([w1, w2, w1 * 0.5], 1) * 0.06
    F1, F2, cid = worley(Qw * 15.0, 11)
    brk = fbm(q * 40.0, 2, 13)
    ros = trunk & (theta < 0.78) & (F1 > 0.17 + cid * 0.04) & (F1 < 0.33 + cid * 0.04) & (brk > 0.36)
    F1s, _, _ = worley(Qw * 26.0, 12)
    sol = (limb & (lf < 0.9) & (F1s < 0.27 - np.clip(lf, 0, 1) * 0.1)) | (head & (F1s < 0.2)) | (tail & (F1s < 0.3))
    sol |= trunk & (theta > 0.6) & (theta < 0.85) & (F1s < 0.22)
    bits |= np.where(ros | sol, 2, 0)
    # bands
    bd = (np.sin(s_norm * 2 * math.pi * 4.5 + w1 * 2.2) > 0.45) & ((theta < 0.62 + w2 * 0.2) | tail)
    bits |= np.where(bd & ~head, 4, 0)
    # mottled
    sc = np.where(trunk, 5.0, 9.0)
    mo = fbm(q * sc[:, None] + np.stack([w2, w1, w2], 1) * 0.5, 3, 21) > 0.55 + theta * 0.1
    bits |= np.where(mo & (theta < 0.82), 8, 0)
    # saddle
    edge = 0.36 + w2 * 0.16 + 0.06 * np.sin(s_norm * 40)
    sd = (np.abs(s_norm - 0.5) < 0.15 + w1 * 0.05) & (theta < edge) & trunk
    bits |= np.where(sd, 16, 0)
    # rings
    rg = (tail & (np.sin(s_norm * 2 * math.pi * 16 + w1) > 0.25)) | (limb & (lf > 0.45) & (np.sin(lf * 2 * math.pi * 6 + w2) > 0.3))
    bits |= np.where(rg, 32, 0)
    # flank spots: dapples in rows, a pale line under them
    fs = np.zeros(T.n, bool)
    for th0, k in ((0.27, 0.0), (0.37, 0.5), (0.47, 0.25)):
        row = np.abs(theta - th0 - w1 * 0.03) < 0.035
        dots = 0.5 + 0.5 * np.cos(2 * math.pi * (s_norm * 34.0 + k + w2 * 0.5)) > 0.62
        fs |= row & dots & (np.abs(s_norm - 0.5) < 0.2)
    fs |= (np.abs(theta - 0.57 - w1 * 0.02) < 0.018) & (np.abs(s_norm - 0.5) < 0.2)
    bits |= np.where(fs & trunk, 64, 0)
    # shoulder stripes
    ss = trunk & (np.sin((s_norm + w1 * 0.015) * 2 * math.pi * 22) > 0.2 + np.clip((0.62 - s_norm) * 6, 0, 1.2)) & (theta < 0.75)
    ss |= (region == 7) & (np.sin(lf * 2 * math.pi * 6 + w2) > 0.35) & (theta < 0.6)
    bits |= np.where(ss, 128, 0)
    return bits
