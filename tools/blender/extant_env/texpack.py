"""Hollow River's textures, packed from the Poly Haven sources (sources.py) and a few generated maps:

    ground_a.webp   the ground layers stacked (1024 x 1024 each, top to bottom in sources.GROUND order): albedo
    ground_n.webp   the same layers: normal x, normal y (OpenGL), height (roughness is a per-layer constant)
    macro.webp      512 x 512 tileable noise for the land's large-scale variation (r: brightness, g: hue,
                    b: patches, a: puddles and wet hollows)
    water.webp      512 x 512 tileable: ripple normal x, y (r, g), caustics (b), foam (a)
    flora_c.webp    2048 x 2048 plant atlas: leaf cards cut from photographed plants, bark strips, cones, bone
    flora_n.webp    its normal map (bark relief; leaves flat)

Each ground layer is balanced to a target mean colour (they meet in one valley under one light) and its height is
stretched to 0..1 (the shader blends layers by height and fills the mud's hollows with water).
"""
import math
import os

import numpy as np
from PIL import Image

import cards
import sources

OUT = os.path.join(sources.REPO, 'public', 'extant', 'env')
S = 1024

# the ground's target mean colours (sRGB 0..255): lush, a little desaturated, as in a painted valley
TARGET = {
    'sparse_grass': (84, 101, 44),
    'forrest_ground_01': (80, 88, 50),
    'mud_forest': (60, 49, 37),
    'brown_mud_02': (64, 54, 43),
    'forrest_sand_01': (146, 134, 110),
    'ganges_river_pebbles': (120, 113, 100),
    'forest_leaves_04': (96, 72, 49),
    'aerial_rocks_02': (122, 118, 102),
    'rock_face_03': (118, 112, 102),
}


# per-layer saturation (the outcrop photo's lilac stone is too loud beside the others)
SAT = {'aerial_rocks_02': 0.5, 'rock_face_03': 0.75, 'ganges_river_pebbles': 0.8}


def srgb2lin(c):
    c = np.asarray(c, np.float32) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin2srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055) * 255.0


def img(path, size=S, mode='RGB'):
    im = Image.open(path).convert(mode)
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def save(arr, name, quality=88, mode=None):
    os.makedirs(OUT, exist_ok=True)
    a = np.clip(arr, 0, 255).astype(np.uint8)
    im = Image.fromarray(a, mode or ('RGBA' if a.shape[2] == 4 else 'RGB'))
    p = os.path.join(OUT, name)
    im.save(p, quality=quality, method=4)
    return p


# ------------------------------------------------------------------------------------------------ ground
def ground():
    A, N, info = [], [], []
    for slug, what in sources.GROUND:
        f = sources.fetch(slug, sources.GROUND_MAPS)
        alb, nor, arm = img(f['Diffuse']), img(f['nor_gl']), img(f['arm'])
        disp = img(f['Displacement'], mode='L')
        lin = srgb2lin(alb)
        mean = lin.reshape(-1, 3).mean(0)
        tgt = srgb2lin(np.array(TARGET[slug], np.float32))
        lin = lin * (tgt / np.maximum(mean, 1e-4))
        sat = SAT.get(slug, 1.0)
        if sat != 1.0:
            l = (lin * np.array([0.2126, 0.7152, 0.0722])).sum(-1, keepdims=True)
            lin = l + (lin - l) * sat
        lo, hi = np.percentile(disp, 1.5), np.percentile(disp, 98.5)
        h = np.clip((disp - lo) / max(1.0, hi - lo), 0, 1) * 255
        A.append(lin2srgb(lin))
        N.append(np.dstack([nor[..., 0], nor[..., 1], h]))
        info.append(dict(slug=slug, what=what, mean=[round(float(x), 4) for x in lin.reshape(-1, 3).mean(0)],
                         rough=round(float(arm[..., 1].mean() / 255), 3)))
    save(np.concatenate(A, 0), 'ground_a.webp', 80)
    save(np.concatenate(N, 0), 'ground_n.webp', 84)
    return info


# ------------------------------------------------------------------------------------------------ noise
def spectral(n, beta, seed, lo=1.0):
    """tileable noise: random phases under a 1/f^beta spectrum, normalised to 0..1"""
    r = np.random.default_rng(seed)
    fx = np.fft.fftfreq(n)[None, :] * n
    fy = np.fft.fftfreq(n)[:, None] * n
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = 1.0 / np.power(np.maximum(f, lo), beta)
    amp[0, 0] = 0
    ph = r.uniform(0, 2 * np.pi, (n, n))
    z = np.real(np.fft.ifft2(amp * np.exp(1j * ph)))
    z -= z.min()
    return z / max(1e-9, z.max())


def worley(n, cells, seed, k=2):
    """tileable Worley distances (F1, F2) on an n x n grid with cells x cells jittered points"""
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1).reshape(-1, 2) + r.uniform(0.1, 0.9, (cells * cells, 2))) / cells
    yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n
    best = np.full((2, n, n), 9.0)
    for p in pts:
        # toroidal distance: the nearest image of the point
        dx = (xx - p[0] + 0.5) % 1.0 - 0.5
        dy = (yy - p[1] + 0.5) % 1.0 - 0.5
        d = np.sqrt(dx * dx + dy * dy)
        best[1] = np.where(d < best[0], best[0], np.minimum(best[1], d))
        best[0] = np.minimum(best[0], d)
    return best * cells


def macro():
    n = 512
    r = spectral(n, 1.9, 11, 2.0)
    g = spectral(n, 1.6, 23, 3.0)
    b = spectral(n, 1.3, 37, 6.0)
    a = spectral(n, 2.2, 41, 4.0)
    m = np.dstack([r, g, b, a]) * 255
    save(m, 'macro.webp', 92)


def water():
    n = 512
    # ripples: a capillary-wave spectrum (no direction: the flow and the wind turn it in the shader)
    hgt = spectral(n, 2.6, 5, 8.0) * 0.6 + spectral(n, 2.0, 6, 24.0) * 0.4
    gy, gx = np.gradient(hgt * 28.0)
    nx, ny = -gx, gy
    l = np.sqrt(nx * nx + ny * ny + 1)
    R, G = (nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255
    # caustics: the bright net of light focused through ripples (F2 - F1 edges, two layers, sharpened)
    w1 = worley(n, 9, 3)
    c = np.clip(1 - (w1[1] - w1[0]) * 2.4, 0, 1) ** 3.2
    w2 = worley(n, 13, 4)
    c = np.maximum(c, np.clip(1 - (w2[1] - w2[0]) * 2.6, 0, 1) ** 3.6 * 0.8)
    # foam: clotted bubbles and streaks
    w3 = worley(n, 22, 8)
    fo = np.clip(1 - w3[0] * 1.35, 0, 1) ** 1.5 * (0.45 + 0.55 * spectral(n, 1.4, 9, 6.0))
    save(np.dstack([R, G, c * 255, fo * 255]), 'water.webp', 92)


# ------------------------------------------------------------------------------------------------ the plant atlas
AW = 2048
BW = 192
LEAF_W = AW - 3 * BW  # leaf cards on the left, three bark strips (BW wide, full height) on the right


class Atlas:
    def __init__(self):
        self.C = np.zeros((AW, AW, 4), np.float32)
        self.N = np.zeros((AW, AW, 3), np.float32)
        self.N[...] = (128, 128, 255)
        self.R = {}
        self.items = []

    def add(self, name, rgba, nrm=None):
        self.items.append((name, rgba, nrm))

    def pack(self):
        """shelf packing of the leaf cards (tallest first) into the left part"""
        x = y = sh = 0
        for name, rgba, nrm in sorted(self.items, key=lambda t: -t[1].shape[0]):
            h, w = rgba.shape[:2]
            if x + w > LEAF_W:
                x, y, sh = 0, y + sh + 4, 0
            if y + h > AW:
                raise RuntimeError(f'atlas full at {name}')
            self.put(name, rgba, x, y, nrm)
            x += w + 4
            sh = max(sh, h)

    def put(self, name, rgba, x, y, nrm=None):
        h, w = rgba.shape[:2]
        self.C[y:y + h, x:x + w] = rgba
        if nrm is not None:
            self.N[y:y + h, x:x + w] = nrm
        # uv rect with v up (three flips the image on upload): u0, v0, u1, v1 (v0 at the piece's bottom edge)
        self.R[name] = (round((x + 0.5) / AW, 6), round(1 - (y + h - 0.5) / AW, 6), round((x + w - 0.5) / AW, 6), round(1 - (y + 0.5) / AW, 6))


def fit(rgba, w, h):
    """scale a cut piece to fit w x h (aspect kept)"""
    ph, pw = rgba.shape[:2]
    k = min(w / pw, h / ph)
    im = Image.fromarray(rgba.astype(np.uint8), 'RGBA').resize((max(2, int(pw * k)), max(2, int(ph * k))), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def recolour(rgba, gain=(1, 1, 1), sat=1.0, lift=0.0):
    c = rgba[..., :3] / 255.0
    l = (c * np.array([0.3, 0.59, 0.11])).sum(-1, keepdims=True)
    c = l + (c - l) * sat
    c = c * np.array(gain) + lift
    out = rgba.copy()
    out[..., :3] = np.clip(c, 0, 1) * 255
    return out


def stamp(dst, src, cx, cy, ang, scale, tint=(1, 1, 1)):
    """alpha-composite src (rgba) rotated by ang (radians, ccw) and scaled, its bottom-centre at (cx, cy)"""
    im = Image.fromarray(np.clip(src, 0, 255).astype(np.uint8), 'RGBA')
    w, h = im.size
    im = im.resize((max(2, int(w * scale)), max(2, int(h * scale))), Image.LANCZOS)
    w, h = im.size
    # pad so the rotation pivots on the piece's base
    pad = Image.new('RGBA', (w, h * 2), (0, 0, 0, 0))
    pad.paste(im, (0, 0))
    rot = pad.rotate(math.degrees(ang), resample=Image.BICUBIC, expand=True)
    rw, rh = rot.size
    r = np.asarray(rot).astype(np.float32)
    r[..., :3] *= np.array(tint)
    x0, y0 = int(cx - rw / 2), int(cy - rh / 2)
    H, W = dst.shape[:2]
    sx0, sy0 = max(0, -x0), max(0, -y0)
    ex, ey = min(rw, W - x0), min(rh, H - y0)
    if ex <= sx0 or ey <= sy0:
        return
    s = r[sy0:ey, sx0:ex]
    d = dst[y0 + sy0:y0 + ey, x0 + sx0:x0 + ex]
    a = s[..., 3:4] / 255.0
    d[..., :3] = s[..., :3] * a + d[..., :3] * (1 - a)
    d[..., 3:4] = np.maximum(d[..., 3:4], s[..., 3:4])


def cycad_frond(blade_src, W=160, H=700, K=4):
    """a cycad frond card (base at the bottom, tip at the top): leaflets ~0.13 of the frond long,
    angled toward the tip, longest a third of the way up, none on the spiny petiole"""
    from PIL import ImageDraw
    rng = np.random.default_rng(29)
    big = Image.new('RGBA', (W * K, H * K), (0, 0, 0, 0))
    dr = ImageDraw.Draw(big)
    cx, y0, y1 = W / 2, H - 14, 16          # rachis base and tip rows
    pet = 0.14                               # petiole fraction with no leaflets
    # the grain: luminance of a photographed blade, tiled along each leaflet
    g = blade_src[..., :3].mean(-1)
    g = g[blade_src[..., 3] > 128]
    gm = float(g.mean()) if g.size else 128.0
    y = y0 - pet * (y0 - y1)
    side = 1
    while y > y1 + 6:
        t = (y0 - y) / (y0 - y1)
        u = (t - pet) / (1 - pet)
        L = (0.25 + 0.75 * math.sin(math.pi * min(1.0, 0.18 + u * 0.95)) ** 0.7) * 0.42 * W
        L *= rng.uniform(0.9, 1.06)
        th = math.radians(62 - 24 * u + rng.uniform(-4, 4))  # angle from the rachis, toward the tip
        wd = (3.6 - 1.4 * u) * rng.uniform(0.85, 1.1)
        for s_ in (-1, 1):
            ang = th
            # base on the rachis, tip out and up; a slight backward curl near the tip
            pts_l, pts_r = [], []
            n = 7
            for k in range(n + 1):
                f = k / n
                a = ang + math.radians(6) * f * f
                px = cx + s_ * (1.5 + f * L * math.sin(a))
                py = y - f * L * math.cos(a)
                hw = wd * 0.5 * (math.sin(math.pi * min(1.0, 0.15 + f * 0.9)) ** 0.6) * (1 - f ** 3)
                nx, ny = math.cos(a) * s_, math.sin(a)
                pts_l.append(((px - nx * hw) * K, (py - ny * hw) * K))
                pts_r.append(((px + nx * hw) * K, (py + ny * hw) * K))
            v = rng.uniform(0.82, 1.12)
            yel = max(0.0, rng.normal(0.0, 0.25)) * (0.3 + 0.7 * u)
            col = np.array([40 + 40 * yel, 70 + 22 * yel, 26 + 8 * yel]) * v
            dr.polygon(pts_l + pts_r[::-1], fill=tuple(int(c) for c in col) + (255,))
            # midrib, a touch lighter
            mid = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(pts_l, pts_r)]
            dr.line(mid[:-1], fill=tuple(int(min(255, c * 1.45 + 8)) for c in col) + (255,), width=max(1, K // 2))
        y -= rng.uniform(4.6, 5.6)
    # rachis: pale olive, tapering, with a darker spiny petiole at the base
    for k in range(0, 40):
        f0, f1 = k / 40, (k + 1) / 40
        ya, yb = y0 - f0 * (y0 - y1), y0 - f1 * (y0 - y1)
        hw = (3.2 - 2.2 * f0) * K / 2
        dr.rectangle((cx * K - hw, yb * K, cx * K + hw, ya * K), fill=(78, 82, 48, 255) if f0 > pet else (70, 62, 40, 255))
    for k in range(10):
        yy = y0 - (k + 0.5) / 10 * pet * (y0 - y1)
        for s_ in (-1, 1):
            dr.line(((cx + s_ * 1.4) * K, yy * K, (cx + s_ * 4.5) * K, (yy - 2.5) * K), fill=(60, 54, 34, 255), width=K)
    im = big.resize((W, H), Image.LANCZOS)
    out = np.asarray(im).astype(np.float32)
    # photographic grain: modulate by a strip of blade luminance (tiled), +-12%
    gr = blade_src[..., :3].mean(-1)
    gr = np.asarray(Image.fromarray(gr.astype(np.uint8)).resize((W, H), Image.BILINEAR)).astype(np.float32)
    out[..., :3] *= np.clip(0.88 + 0.24 * (gr / max(gm, 1.0) - 0.5), 0.7, 1.2)[..., None]
    return np.clip(out, 0, 255)


def strip(path, nrm_path, w=BW):
    """a bark strip: the tileable texture scaled to w x w and repeated down the atlas"""
    c = img(path, w)
    n = img(nrm_path, w)
    reps = -(-AW // w)
    return np.concatenate([c] * reps, 0)[:AW], np.concatenate([n] * reps, 0)[:AW]


def rings(n=128, seed=3):
    """a sawn or broken log end: growth rings, heartwood, cracks, a ragged bark rim"""
    rng = np.random.default_rng(seed)
    yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    r = np.sqrt(xx * xx + yy * yy)
    a = np.arctan2(yy, xx)
    wob = spectral(n, 1.8, seed, 2.0) * 0.08
    rr = r + wob
    ring = 0.5 + 0.5 * np.sin(rr * 46 + np.sin(a * 3) * 0.4)
    base = np.array([0.58, 0.44, 0.30])
    c = base[None, None, :] * (0.78 + 0.22 * ring[..., None])
    c *= (1 - 0.35 * np.clip(rr * 1.2 - 0.1, 0, 1))[..., None]
    crack = np.abs(np.sin(a * 5 + wob * 20)) < 0.035
    c[crack & (r > 0.15)] *= 0.45
    bark = rr > 0.86
    c[bark] = np.array([0.22, 0.17, 0.12]) * (0.8 + 0.4 * rng.random((bark.sum(), 1)))
    alpha = (r < 0.995).astype(np.float32)
    return np.dstack([c * 255, alpha * 255])


def bone(w=128, h=256, seed=5):
    """weathered bone: ivory, stained toward the ground, pitted"""
    n1 = spectral(max(w, h), 1.6, seed, 3.0)[:h, :w]
    n2 = spectral(max(w, h), 1.1, seed + 1, 12.0)[:h, :w]
    c = np.array([0.80, 0.75, 0.63])[None, None, :] * (0.82 + 0.25 * n1[..., None])
    c = c * (1 - 0.25 * np.clip(n2[..., None] - 0.55, 0, 1) * 3)
    c *= (0.85 + 0.15 * np.linspace(0, 1, h))[:, None, None]
    return np.dstack([c * 255, np.full((h, w), 255.0)])


def cone(w=128, h=192, seed=7):
    """a cycad's seed cone: spiralled scales, ochre to rust"""
    yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    u, v = xx * 7, yy * 11
    cell = np.abs(np.sin((u + v * 0.5) * math.pi)) * np.abs(np.sin((v - u * 0.35) * math.pi))
    c = np.array([0.55, 0.36, 0.17])[None, None, :] * (0.5 + 0.55 * cell[..., None] ** 0.7)
    c *= (0.75 + 0.4 * spectral(max(w, h), 1.5, seed, 4.0)[:h, :w][..., None])
    return np.dstack([c * 255, np.full((h, w), 255.0)])


def flora():
    P = {s: sources.fetch(s, m) for s, m in sources.PLANTS}
    B = {s: sources.fetch(s, m) for s, m in sources.BARK}
    at = Atlas()

    def src(slug, d='Diffuse', a='Alpha'):
        return cards.load_rgba(P[slug][d], P[slug][a]).astype(np.float32)

    # ferns: five photographed fronds (sword-fern-like, pinnate)
    fern = src('fern_02')
    fb = sorted(cards.pieces(fern), key=lambda b: b[0])[:5]
    for i, b in enumerate(fb):
        at.add(f'fern{i}', cards.bleed(fit(recolour(cards.cut(fern, b), (0.95, 1.0, 0.9), 1.05), 124, 700).astype(np.uint8)).astype(np.float32))
    # conifer sprays (podocarp and araucaria branchlets)
    fir = src('fir_tree_01', 'twig_diff', 'twig_alpha')
    sp = [b for b in cards.pieces(fir) if (b[2] - b[0]) > 200 and (b[2] - b[0]) < 420 and (b[3] - b[1]) < 420]
    sp = sorted(sp, key=lambda b: (b[1], b[0]))[:4]
    for i, b in enumerate(sp):
        at.add(f'fir{i}', cards.bleed(fit(recolour(cards.cut(fir, b), (0.82, 0.92, 0.78), 1.1), 224, 224).astype(np.uint8)).astype(np.float32))
    # grass: five photographed clumps (their boxes in the source sheet, strays trimmed)
    g1 = src('grass_medium_01')
    for i, b in enumerate(((200, 765, 505, 905), (600, 770, 835, 890), (255, 905, 510, 1018), (590, 900, 805, 1020), (30, 890, 190, 1002))):
        at.add(f'grass{i}', cards.bleed(fit(recolour(cards.cut(g1, b, 0), (0.92, 1.0, 0.82), 1.1), 300, 170).astype(np.uint8)).astype(np.float32))
    # long blades (rushes and reeds), green and dry
    g2 = src('grass_medium_02')
    bl = [b for b in cards.pieces(g2) if (b[3] - b[1]) > 560]
    bl = sorted(bl, key=lambda b: b[0])[:6]
    for i, b in enumerate(bl):
        at.add(f'blade{i}', cards.bleed(fit(cards.cut(g2, b), 64, 640).astype(np.uint8)).astype(np.float32))
    # horsetail shoots (the tall moss sprigs, greened) and low leafy sprigs
    ms = src('moss_01')
    mb = cards.pieces(ms)
    tall = sorted([b for b in mb if (b[3] - b[1]) > 380], key=lambda b: b[0])[:2]
    low = sorted([b for b in mb if (b[3] - b[1]) <= 380], key=lambda b: (b[1], b[0]))[:6]
    for i, b in enumerate(tall):
        at.add(f'shoot{i}', cards.bleed(fit(recolour(cards.cut(ms, b), (0.8, 1.05, 0.7), 1.25, 0.02), 64, 480).astype(np.uint8)).astype(np.float32))
    for i, b in enumerate(low):
        at.add(f'sprig{i}', cards.bleed(fit(cards.cut(ms, b), 128, 180).astype(np.uint8)).astype(np.float32))
    # broadleaf shrub: a cluster card stamped from photographed leaves
    sh = src('shrub_02')
    lv = [cards.cut(sh, b) for b in cards.pieces(sh) if (b[2] - b[0]) < 260 and (b[3] - b[1]) > 300]
    rng = np.random.default_rng(13)
    clus = np.zeros((384, 384, 4), np.float32)
    for k in range(64):
        a = rng.uniform(0, 2 * math.pi)
        d = math.sqrt(rng.uniform(0.0, 1.0)) * 112
        cx, cy = 192 + math.cos(a) * d * 0.6, 192 + math.sin(a) * d * 0.6
        ang = -(a - math.pi / 2) + rng.uniform(-0.5, 0.5)
        t = rng.uniform(0.75, 1.1)
        stamp(clus, lv[k % len(lv)], cx, cy, ang, rng.uniform(0.13, 0.21), (0.82 * t, 0.95 * t, 0.72 * t))
    at.add('leafclump', cards.bleed(clus.astype(np.uint8)).astype(np.float32))
    # cycad frond: a comb of stiff, dark, glossy leaflets on a straight rachis, drawn at 4x and
    # coloured from a photographed blade so each leaflet keeps real tonal grain
    at.add('cycad', cards.bleed(cycad_frond(src('grass_medium_02')).astype(np.uint8)).astype(np.float32))
   # far crowns seen from above (conifer sprays round a centre): the trees' last level of detail
    for name, n, tint, rad in (('crownA', 46, (0.66, 0.8, 0.62), 160), ('crownP', 60, (0.72, 0.84, 0.62), 145)):
        cr = np.zeros((384, 384, 4), np.float32)
        rr = np.random.default_rng(len(name) * 7 + n)
        for k in range(n):
            a = rr.uniform(0, 2 * math.pi)
            d = rr.uniform(0.15, 1.0) * rad
            stamp(cr, at_get(at, f'fir{k % 4}'), 192 + math.cos(a) * d * 0.5, 192 + math.sin(a) * d * 0.5, -(a - math.pi / 2), rr.uniform(0.45, 0.72), tuple(x * rr.uniform(0.8, 1.1) for x in tint))
        at.add(name, cards.bleed(cr.astype(np.uint8)).astype(np.float32))
    # small opaque pieces
    at.add('rings', rings())
    at.add('bone', bone())
    at.add('cone', cone())
    at.pack()
    # bark strips down the right
    for i, (slug, name) in enumerate((('palm_bark', 'palm'), ('pine_bark', 'pine'), ('bark_brown_02', 'brown'))):
        c, n = strip(B[slug]['Diffuse'], B[slug]['nor_gl'])
        x = LEAF_W + BW * i
        at.C[:, x:x + BW, :3] = c
        at.C[:, x:x + BW, 3] = 255
        at.N[:, x:x + BW] = n
        at.R[name] = (round((x + 0.5) / AW, 6), 0.0, round((x + BW - 0.5) / AW, 6), 1.0)
    # balance the bark: darker, a little warmer for the cycad/tree-fern fibre
    at.C[..., 3] = np.clip(at.C[..., 3], 0, 255)
    full = cards.bleed(np.clip(at.C, 0, 255).astype(np.uint8), 12)
    save(full, 'flora_c.webp', 90)
    save(at.N, 'flora_n.webp', 88)
    return at.R


def at_get(at, name):
    for n, rgba, _ in at.items:
        if n == name:
            return rgba
    raise KeyError(name)


def build(log=print):
    import time
    os.makedirs(OUT, exist_ok=True)
    t = time.time()
    info = ground()
    log(f'ground layers {time.time() - t:.1f}s')
    macro()
    water()
    log(f'macro and water {time.time() - t:.1f}s')
    regions = flora()
    log(f'plant atlas {time.time() - t:.1f}s')
    return info, regions


if __name__ == '__main__':
    import json
    i, r = build()
    print(json.dumps(i, indent=1))
    print(json.dumps(r, indent=1))
