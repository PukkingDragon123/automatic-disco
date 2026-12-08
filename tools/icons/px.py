"""PIXEL ICONS · the drawing rules (Minecraft item style, 32 x 32). A sprite is first a PAINT: per pixel a palette ramp,
a continuous light level along it and a part id (plus flags). Paints come from three places: an underpaint render
quantized to the ramps (under.py), a parametric family generator (gen.py) or a hand-authored map (hand/*.txt). Every
paint is then finished by the same rules:
  light     top-left key: a per-part bevel (lit top/left rim, dark bottom/right rim) and a gentle form gradient
  quantize  4-6 tones of the part's hue-shifted ramp; a narrow checker dither where a gradient crosses a tone
  clean     orphan pixels (one tone or one ramp alone among agreeing neighbours) are folded into their neighbours
  inner     selective inner outline: a part edge on its shadow side (below / right of another part) goes two tones darker,
            on its lit side one tone; depth steps from the underpaint count as part edges
  shine     metal / glass / gem parts get a top-tone glint near their top-left and a one-tone streak
  outline   a 1 px 4-connected outline round the silhouette in the darkest tone of the touching ramp pushed toward ink
            (dark, hue-kept, never pure black)
No anti-aliasing anywhere: every output pixel is a palette colour or clear.
"""
import os
import re

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
N = 32


def _ramps():
    src = open(os.path.join(REPO, 'src', 'art', 'palette.ts'), encoding='utf8').read()
    out = {}
    for m in re.finditer(r"^\s+(\w+): R\(([^)]*)\)", src, re.M):
        out[m.group(1)] = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in re.findall(r"'(#[0-9a-fA-F]{6})'", m.group(2))]
    return out


RAMPS = _ramps()
NAMES = list(RAMPS)
RID = {k: i for i, k in enumerate(NAMES)}
SHINY = {'steel', 'iron', 'copper', 'gold', 'brass', 'quartz', 'malachite', 'amethyst', 'ruby', 'sapphire', 'water', 'snow', 'glowTeal', 'glowAmber'}
GLOW = {'glowTeal', 'glowAmber'}
INK = np.array(RAMPS['ink'][0], float)


def outline_rgb(rname):
    """the outline tone of a ramp: its darkest colour pushed 55% toward ink (hue kept, near black)"""
    c = np.array(RAMPS[rname][0], float)
    return tuple(int(round(v)) for v in c * 0.45 + INK * 0.55 * 0.8)


# ------------------------------------------------------------------ colour space (OKLab) for ramp matching
def _lin(c):
    c = np.asarray(c, float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def oklab(rgb):
    r, g, b = np.moveaxis(_lin(rgb), -1, 0)
    l = np.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    m = np.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    s = np.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return np.stack([0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
                     1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
                     0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s], -1)


RLAB = {k: oklab(np.array(v)) for k, v in RAMPS.items()}


def match(rgb, allow=None, glow=False):
    """(ramp name, fractional level) for a colour: the ramp whose tones pass nearest in hue/chroma (lightness weighs
    less: shading moves along a ramp, not across ramps), the level interpolated by lightness along it"""
    lab = oklab(np.array(rgb, float))
    best, bd = 'stone', 1e9
    for k, L in RLAB.items():
        if allow is not None and k not in allow:
            continue
        if k in ('ink', 'stampRed') and allow is None:
            continue
        if (k in GLOW) != glow and allow is None:
            continue
        d = ((L[:, 0] - lab[0]) ** 2 * 0.35 + (L[:, 1] - lab[1]) ** 2 * 1.6 + (L[:, 2] - lab[2]) ** 2 * 1.6).min()
        if d < bd:
            bd, best = d, k
    Ls = RLAB[best][:, 0]
    lv = float(np.interp(lab[0], Ls, np.arange(len(Ls)))) if np.all(np.diff(Ls) > 0) else float(np.argmin(abs(Ls - lab[0])))
    return best, lv


# ------------------------------------------------------------------ the paint
class Paint:
    def __init__(self):
        self.ramp = np.full((N, N), -1, int)       # ramp index, -1 = clear
        self.lv = np.zeros((N, N))                 # continuous level along the ramp
        self.part = np.zeros((N, N), int)          # part id (inner outlines run between parts)
        self.depth = np.full((N, N), 0.5)          # view depth 0 near .. 1 far (underpaints)
        self.flat = np.zeros((N, N), bool)         # no bevel / no light offset (painted already, glow)
        self.lock = np.zeros((N, N), bool)         # hand-placed tone: keep exactly
        self.bevel = 1.0                           # bevel strength (hand maps 1, underpaints with real shade less)

    @property
    def mask(self):
        return self.ramp >= 0


def _dist_in(m):
    """chamfer distance (px) of each pixel of mask m to the nearest pixel outside it"""
    INF = 99
    d = np.where(m, INF, 0).astype(float)
    for _ in range(2):
        for y in range(N):
            for x in range(N):
                if d[y, x] == 0:
                    continue
                v = d[y, x]
                if y > 0: v = min(v, d[y - 1, x] + 1)
                if x > 0: v = min(v, d[y, x - 1] + 1)
                if y > 0 and x > 0: v = min(v, d[y - 1, x - 1] + 1.41)
                if y > 0 and x < N - 1: v = min(v, d[y - 1, x + 1] + 1.41)
                d[y, x] = v
        for y in range(N - 1, -1, -1):
            for x in range(N - 1, -1, -1):
                if d[y, x] == 0:
                    continue
                v = d[y, x]
                if y < N - 1: v = min(v, d[y + 1, x] + 1)
                if x < N - 1: v = min(v, d[y, x + 1] + 1)
                if y < N - 1 and x < N - 1: v = min(v, d[y + 1, x + 1] + 1.41)
                if y < N - 1 and x > 0: v = min(v, d[y + 1, x - 1] + 1.41)
                d[y, x] = v
    return d


def light(p, k=1.0):
    """the top-left key on each part: a bevel from the part's own height field (distance to its edge) and a form
    gradient across it"""
    off = np.zeros((N, N))
    for pid in np.unique(p.part[p.mask]):
        m = p.mask & (p.part == pid)
        if m.sum() == 0:
            continue
        h = np.minimum(_dist_in(m), 2.6)
        gy, gx = np.gradient(h)
        # the surface faces the light where the height rises toward the bottom-right (i.e. the top-left rim)
        lit = (gx * 0.7 + gy * 0.75)
        ys, xs = np.nonzero(m)
        cx, cy, sz = xs.mean(), ys.mean(), max(4.0, np.sqrt(m.sum()))
        form = (-(np.arange(N)[None, :] - cx) * 0.55 - (np.arange(N)[:, None] - cy) * 0.75) / sz
        off[m] = (lit[m] * 0.95 + form[m] * 0.9) * k * p.bevel
    off[p.flat] = 0
    return off


BAYER = np.array([[0, 2], [3, 1]]) / 4.0


def quantize(p, lv):
    """levels -> tone indices: round, with a checker dither only in a narrow band around each tone boundary"""
    out = np.full((N, N), -1, int)
    for y in range(N):
        for x in range(N):
            r = p.ramp[y, x]
            if r < 0:
                continue
            n = len(RAMPS[NAMES[r]])
            v = lv[y, x]
            f = v - np.floor(v)
            if 0.44 < f < 0.56 and not p.lock[y, x]:
                t = int(np.floor(v)) + (1 if (x + y) % 2 == 0 else 0)
            else:
                t = int(round(v))
            out[y, x] = min(n - 1, max(1, t)) if not p.lock[y, x] else min(n - 1, max(0, int(round(v))))
    return out


N4 = ((0, -1), (-1, 0), (1, 0), (0, 1))


def clean(p, t):
    """fold orphans: a pixel whose 4 neighbours all agree (same ramp and tone) and it alone differs by one tone, or by
    ramp, takes theirs (hand-locked pixels stay)"""
    for _ in range(2):
        t2 = t.copy(); r2 = p.ramp.copy()
        for y in range(1, N - 1):
            for x in range(1, N - 1):
                if p.ramp[y, x] < 0 or p.lock[y, x]:
                    continue
                nb = [(p.ramp[y + dy, x + dx], t[y + dy, x + dx]) for dx, dy in N4]
                if any(r < 0 for r, _ in nb) or len(set(nb)) != 1:
                    continue
                r, tv = nb[0]
                if r != p.ramp[y, x] or abs(tv - t[y, x]) == 1:
                    r2[y, x], t2[y, x] = r, tv
        p.ramp, t = r2, t2
    return t


def inner(p, t, depth_thr=0.06):
    """selective inner outline along part edges and depth steps"""
    t2 = t.copy()
    for y in range(N):
        for x in range(N):
            if p.ramp[y, x] < 0 or p.lock[y, x]:
                continue
            for dx, dy in N4:
                xx, yy = x + dx, y + dy
                if not (0 <= xx < N and 0 <= yy < N) or p.ramp[yy, xx] < 0:
                    continue
                behind = p.depth[y, x] - p.depth[yy, xx] > depth_thr
                edge = p.part[yy, xx] != p.part[y, x] and (p.depth[y, x] >= p.depth[yy, xx] - 1e-6)
                if not (behind or edge):
                    continue
                shadow = dx < 0 or dy < 0     # the other part is up or left of this pixel: this pixel is in its lee
                t2[y, x] = min(t2[y, x], max(0, t[y, x] - (2 if shadow else 1)))
    return t2


def shine(p, t):
    """a glint on shiny parts: the top-left-most pixel among each part's brightest gets the top tone, its right
    neighbour one below"""
    for pid in np.unique(p.part[p.mask]):
        m = p.mask & (p.part == pid) & ~p.lock
        if m.sum() < 4:
            continue
        rn = NAMES[np.bincount(p.ramp[m]).argmax()]
        if rn not in SHINY:
            continue
        top = len(RAMPS[rn]) - 1
        ys, xs = np.nonzero(m)
        hi = t[ys, xs].max()
        cand = [(y + x, y, x) for y, x in zip(ys, xs) if t[y, x] >= hi - 1]
        _, y, x = min(cand)
        y, x = min(N - 2, y + 1), min(N - 2, x + 1) if m.sum() > 20 else x
        if m[y, x]:
            t[y, x] = top
            if x + 1 < N and m[y, x + 1]:
                t[y, x + 1] = max(t[y, x + 1], top - 1)
            if y + 1 < N and x + 1 < N and m[y + 1, x + 1] and m.sum() > 40:
                t[y + 1, x + 1] = max(t[y + 1, x + 1], top - 1)
    return t


def finish(p, light_k=1.0):
    """paint -> 32 x 32 RGBA (uint8)"""
    lv = p.lv + light(p, light_k)
    t = quantize(p, lv)
    t = clean(p, t)
    t = inner(p, t)
    t = shine(p, t)
    img = np.zeros((N, N, 4), np.uint8)
    for y in range(N):
        for x in range(N):
            r = p.ramp[y, x]
            if r >= 0:
                img[y, x, :3] = RAMPS[NAMES[r]][t[y, x]]
                img[y, x, 3] = 255
    # the outline: clear pixels 4-touching the silhouette, in the toughing part's darkest tone toward ink
    m = p.mask
    for y in range(N):
        for x in range(N):
            if m[y, x]:
                continue
            nb = [(y + dy, x + dx) for dx, dy in N4 if 0 <= x + dx < N and 0 <= y + dy < N and m[y + dy, x + dx]]
            if not nb:
                continue
            rr = [p.ramp[a, b] for a, b in nb]
            img[y, x, :3] = outline_rgb(NAMES[max(set(rr), key=rr.count)])
            img[y, x, 3] = 255
    return img


def margin_ok(p):
    """the silhouette leaves a 1 px rim for the outline"""
    m = p.mask
    return not (m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any())


def shrink_to_fit(p):
    """clear the 1 px border so the outline fits"""
    for a in (p.ramp,):
        a[0, :] = a[-1, :] = a[:, 0] = a[:, -1] = -1
    return p
