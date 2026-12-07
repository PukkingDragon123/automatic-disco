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
    """eight anatomical coat patterns as bit masks (texels of the coat only; the painter ANDs with coat zones).
    s_norm 0 tail tip .. 1 nose, theta 0 dorsal .. 1 ventral, region template region ids, L the body length"""
    bits = np.zeros(T.n, dtype=np.int64)
    q = P / L
    wob = fbm(q * 9.0, 2, 5) - 0.5
    trunk = (region >= 2) & (region <= 4)
    # stripes: vertical bars down the flanks, wavy, thinner toward the belly
    st = np.sin((s_norm + wob * 0.03) * 2 * math.pi * 11) > 0.35 + theta * 0.5
    bits |= np.where(st & (theta < 0.75), 1, 0)
    # spots: rosettes over the back and flanks
    F1, F2, cid = worley(q * 14.0, 11)
    bits |= np.where((F1 < 0.36) & (theta < 0.7), 2, 0)
    # bands: broad rings round the tail and legs and two across the body
    bd = np.sin(s_norm * 2 * math.pi * 4.5 + wob * 1.2) > 0.55
    bits |= np.where(bd, 4, 0)
    # mottled: blotches everywhere above the belly
    bits |= np.where((fbm(q * 7.0, 3, 21) > 0.56) & (theta < 0.8), 8, 0)
    # saddle: a dark saddle over the back from the withers to the loins
    sd = (np.abs(s_norm - 0.48) < 0.16 + wob * 0.05) & (theta < 0.38 + wob * 0.12) & trunk
    bits |= np.where(sd, 16, 0)
    # rings: thin rings round the tail and lower legs
    rg = (np.sin(s_norm * 2 * math.pi * 14) > 0.7) & ((region == 1) | (region >= 7))
    bits |= np.where(rg, 32, 0)
    # flank spots: a scatter of pale spots along the flanks
    F1b, _, _ = worley(q * 11.0, 31)
    bits |= np.where((F1b < 0.3) & (theta > 0.25) & (theta < 0.65) & trunk, 64, 0)
    # shoulder stripes: a few bold stripes over the shoulders and forelegs
    ss = (np.sin((s_norm + wob * 0.02) * 2 * math.pi * 16) > 0.45) & (s_norm > 0.55) & (s_norm < 0.75) & (theta < 0.7)
    bits |= np.where(ss | ((region == 7) & (np.sin(P[:, 1] / L * 2 * math.pi * 9) > 0.5)), 128, 0)
    return bits
