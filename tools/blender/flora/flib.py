"""ODDWORLD flora kit: the planet's plant life as Blender models (realistic low poly, pixel-art textures).

Read src/game/V7.md "MODELS v9" first. This kit sits beside tools/blender/lib.py (machines and props): plants need
alpha-cut leaf clusters, wind weights and recolourable textures, so they get their own builder, painter and writer.

    from flib import *
    a = Atlas(128)                                    # one atlas per species family (pixel art, 32 texels/m)
    bark = a.add('bark', paint_bark(48, 96, 'plates', r))
    leaf = a.add('leafA', paint_cluster(32, 32, 'oval', r))
    g = G(H=4.2)                                      # one mesh (a variant at one LOD)
    tube(g, path, radii, sides=7, rect=bark)          # bark limbs (kind BARK), wind weights from the height
    clump(g, centre, (1.1, .7, 1.1), 16, .7, [leaf], r)
    fam.add(g, variant=0, lod=0)                      # Family('broadleaf').add(...) ... .write()

COORDINATES are game space: metres, +Y up, origin at the plant's foot. Every vertex carries what the flora shader
(src/world/floraGL.ts) moves it by: _WIND = (sway 0 root..1 top, branch weight 0 trunk..1 twig tip, flutter 0..1 on
leaf tips and edges, phase) and _PIVOT = (pivot xyz: petals open round it, pods breathe round it; kind: the vertex
kinds of src/world/floraMesh.ts KIND, plus LUM = bioluminescent tissue that glows at night). COLOR_0 is painted light:
ambient occlusion in the crown, a lit top and a shaded underside on every clump.

TEXTURES are palette INDEX atlases (R = light step 0..6 x 32, G = colour role x 32, A = cut-out): the game recolours
each family per species from the master palette ramps (src/art/palette.ts) at load (src/world/floraGlb.ts), so one
model serves every biome's palette (a dominant hue, a secondary, an accent) and stays exactly on the palette. Roles:
BARK, LEAF (the species' leaf ramp), LEAF2 (its kin: young or shaded leaves), ACC (flowers, fruit, spots), GLOW
(bioluminescence), STEM (green stems), PALE (pale flesh: gills, fungus stalks, pith), ACC2 (a second accent).
Painting is drawn pixel art: leaf shapes from a spine with a midrib and an outline on the shade side, bark plates and
furrows, gills, florets. No noise fills, no dithering.

OUTPUT: public/models/v9/flora/<family>.glb (nodes 'v<variant>_l<lod>', LOD 0 full / 1 light / 2 low; extras: H, R,
tris, fruit anchors; KHR_mesh_quantization: int16 positions in 1/2048 m, int8 normals, uint16 uvs, uint8 colours and
wind) + the atlas preview PNGs in tools/blender/out/flora/.
"""
from __future__ import annotations

import io
import json
import math
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import tex  # noqa: E402  (the master palette, parsed from src/art/palette.ts)

REPO = tex.REPO
OUT = os.path.join(REPO, 'public', 'models', 'v9', 'flora')
OUTD = os.path.join(HERE, '..', 'out', 'flora')
TAU = math.tau
PXM = 32  # texels per metre

# vertex kinds (src/world/floraMesh.ts KIND) + LUM (night bioluminescence, floraGL) + VEIN (a surface whose GLOW-role
# texels glow at night: vein lines, gland dots, rims; its drawing is added with Atlas.add(..., vein=True)) + HVEIN (a
# VEIN surface on a hinge, like LOBE: trap lobes' glandular insides, pitcher lids' undersides)
BARK, LEAF, PETAL, GLOW, SOLID, STEM, CRYSTAL, TINT, LOBE, TENTACLE, MEMBRANE, LIQUID, DEW, MASS, LUM, VEIN, HVEIN = range(17)
# colour roles in the index atlas
R_BARK, R_LEAF, R_LEAF2, R_ACC, R_GLOW, R_STEM, R_PALE, R_ACC2 = range(8)
ROLE_NAMES = ['bark', 'leaf', 'leaf2', 'acc', 'glow', 'stem', 'pale', 'acc2']
# the preview palette (the contact sheets; the game recolours per species)
PREVIEW = {R_BARK: 'fur', R_LEAF: 'moss', R_LEAF2: 'sage', R_ACC: 'coral', R_GLOW: 'glowTeal', R_STEM: 'olive', R_PALE: 'bone', R_ACC2: 'ochre'}
POS_Q = 2048.0  # position quantum: 1/2048 m


def ramp7(name):
    r = tex.RAMPS[name]
    return [r[round(i * (len(r) - 1) / 6)] for i in range(7)]


class Rng:
    """a small deterministic random source (numpy's PCG)"""

    def __init__(self, seed):
        self.g = np.random.default_rng(seed)

    def r(self, a=0.0, b=1.0):
        return float(self.g.uniform(a, b))

    def i(self, a, b):
        return int(self.g.integers(a, b + 1))

    def chance(self, p):
        return self.g.uniform() < p

    def pick(self, xs):
        return xs[int(self.g.integers(0, len(xs)))]


# ------------------------------------------------------------------------------------------------ vectors
def v3(*a):
    if len(a) == 1:
        a = a[0]
    return np.array([float(a[0]), float(a[1]), float(a[2])])


def nrm(a):
    l = float(np.linalg.norm(a))
    return a / l if l > 1e-9 else np.array([0.0, 1.0, 0.0])


def perp(a):
    a = nrm(a)
    return nrm(np.cross(a, [0, 1, 0] if abs(a[1]) < 0.9 else [1, 0, 0]))


def rot(v, axis, ang):
    """rotate v about a unit axis (Rodrigues)"""
    axis = nrm(axis)
    c, s = math.cos(ang), math.sin(ang)
    return v * c + np.cross(axis, v) * s + axis * float(np.dot(axis, v)) * (1 - c)


def spline(ctrl, seg=4):
    """Catmull-Rom through control points (numpy)"""
    P = [v3(p) for p in ctrl]
    if len(P) < 3:
        return P
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(seg):
            t = k / seg
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return out


# ================================================================================================ pixel painting
class Canvas:
    """an index drawing: per texel a light step (0 darkest .. 6 brightest), a colour role and coverage"""

    def __init__(self, w, h):
        self.w, self.h = int(w), int(h)
        self.shade = np.zeros((self.h, self.w), np.int16)
        self.role = np.zeros((self.h, self.w), np.uint8)
        self.a = np.zeros((self.h, self.w), np.uint8)

    def put(self, x, y, s, role):
        x, y = int(math.floor(x)), int(math.floor(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.shade[y, x] = max(0, min(6, int(round(s))))
            self.role[y, x] = role
            self.a[y, x] = 255

    def fill(self, s, role):
        self.shade[:] = s
        self.role[:] = role
        self.a[:] = 255

    def get(self, x, y):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h and self.a[y, x]:
            return int(self.shade[y, x])
        return -1

    def poly(self, pts, fn):
        """scanline fill (even-odd); fn(x, y) -> (shade, role) or None for each covered texel centre"""
        y0 = max(0, int(math.floor(min(p[1] for p in pts))))
        y1 = min(self.h - 1, int(math.ceil(max(p[1] for p in pts))))
        n = len(pts)
        for y in range(y0, y1 + 1):
            cy = y + 0.5
            xs = []
            for i in range(n):
                ax, ay = pts[i]
                bx, by = pts[(i + 1) % n]
                if (ay <= cy < by) or (by <= cy < ay):
                    xs.append(ax + (cy - ay) * (bx - ax) / (by - ay))
            xs.sort()
            for k in range(0, len(xs) - 1, 2):
                for x in range(max(0, int(math.ceil(xs[k] - 0.5))), min(self.w - 1, int(math.floor(xs[k + 1] - 0.5))) + 1):
                    v = fn(x, y)
                    if v is not None:
                        self.put(x, y, v[0], v[1])

    def line(self, x0, y0, x1, y1, s, role):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            t = i / max(1, n)
            self.put(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, s, role)

    def outline(self, mask, dark=1, lit=None, role=None, light=(-0.7, -0.7)):
        """selective outline of a shape (mask: bool HxW): edge texels on the shade side go dark, on the lit side
        (optionally) a step brighter"""
        m = mask
        up = np.zeros_like(m); up[1:] = m[:-1]
        dn = np.zeros_like(m); dn[:-1] = m[1:]
        lf = np.zeros_like(m); lf[:, 1:] = m[:, :-1]
        rt = np.zeros_like(m); rt[:, :-1] = m[:, 1:]
        edge = m & ~(up & dn & lf & rt)
        # outward direction of each edge texel: toward the missing neighbours
        ox = (~rt).astype(np.int8) - (~lf).astype(np.int8)
        oy = (~dn).astype(np.int8) - (~up).astype(np.int8)
        facing = ox * light[0] + oy * light[1]
        shade_side = edge & (facing <= 0)
        self.shade[shade_side] = np.minimum(self.shade[shade_side], dark)
        if lit is not None:
            lit_side = edge & (facing > 0.5)
            self.shade[lit_side] = np.minimum(6, self.shade[lit_side] + lit)
        if role is not None:
            self.role[edge] = role


def leaf_profile(shape, t):
    """half-width (0..1) of a leaf at t (0 base .. 1 tip)"""
    if shape == 'oval':
        return math.sin(math.pi * min(1, t ** 0.85)) ** 0.75
    if shape == 'lance':
        return math.sin(math.pi * min(1, t ** 0.6)) ** 1.1
    if shape == 'heart':
        return (math.sin(math.pi * min(1, t ** 1.25)) ** 0.6) * (1 - 0.25 * max(0, 0.18 - t) / 0.18)
    if shape == 'round':
        return math.sin(math.pi * t) ** 0.5
    if shape == 'strap':
        return min(1, t * 6) * (1 - max(0, t - 0.8) / 0.2) ** 0.7
    if shape == 'needle':
        return 1 - t * 0.85
    if shape == 'fan':
        return math.sin(math.pi * 0.5 * min(1, t * 1.15)) ** 0.6 * (1 - max(0, t - 0.92) / 0.08 * 0.5)
    if shape == 'drop':
        return math.sin(math.pi * min(1, t ** 1.4)) ** 0.7
    return math.sin(math.pi * t)


def paint_leaf(c, bx, by, ang, L, W, shape='oval', base=3, role=R_LEAF, rib=True, rib_pale=False, curve=0.0, lit=1,
               dark=1, keep=None):
    """one leaf: a spine from (bx, by) at angle ang (radians, 0 = +x, texture y down), length L and half-width W (px),
    filled in two planes either side of the midrib, outlined dark on its shade side; returns its mask"""
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    mask = np.zeros((c.h, c.w), bool)
    x0 = int(max(0, math.floor(min(bx, bx + dx * L) - W - 2)))
    x1 = int(min(c.w - 1, math.ceil(max(bx, bx + dx * L) + W + 2)))
    y0 = int(max(0, math.floor(min(by, by + dy * L) - W - 2)))
    y1 = int(min(c.h - 1, math.ceil(max(by, by + dy * L) + W + 2)))
    # which half faces the light (upper left in the drawing)
    lit_side = 1 if (nx * -0.7 + ny * -0.7) > 0 else -1
    # side veins: pairs running out and forward from the midrib, every `per` texels, on leaves long enough to hold them
    per = max(3.0, L / 3.6) if (rib and L >= 7) else 0.0
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px, py = x + 0.5 - bx, y + 0.5 - by
            s = px * dx + py * dy
            t = s / L
            if t < 0 or t > 1:
                continue
            d = px * nx + py * ny - curve * L * (t * (1 - t)) * 4
            w = W * leaf_profile(shape, t)
            if abs(d) > w + 0.15:
                continue
            if keep is not None and not keep(x, y):
                continue
            sh = base + (1 if d * lit_side > 0.5 else 0)
            if t > 0.86:
                sh = base + lit
            if rib and abs(d) < 0.55 and 0.04 < t < 0.88:
                sh = base + 2 if rib_pale else base - 1
            elif per and 1.0 < abs(d) < w - 0.7 and 0.1 < t < 0.82 and (s - abs(d) * 0.85) % per < 0.75:
                sh = (base + 1 if rib_pale else base - 1) + (1 if d * lit_side > 0.5 else 0)
            c.put(x, y, sh, role)
            mask[y, x] = True
    c.outline(mask, dark=dark)
    return mask


def paint_cluster(w, h, shape, rng, n=None, base=3, size=(0.42, 0.18), roles=(R_LEAF,), role2=R_LEAF2, p2=0.22,
                  rib_pale=False, cover=0.62, center=None, flowers=0, flower_role=R_ACC, berries=0, berry_role=R_ACC):
    """a leaf cluster for a crown card: leaves radiating from the middle, the young ones (role2) among them, gaps
    between them (the crown's shade shows through); optional florets and berries drawn over"""
    c = Canvas(w, h)
    cx, cy = (w / 2, h / 2) if center is None else center
    L0 = size[0] * min(w, h)
    n = n or max(5, int(cover * w * h / (L0 * L0 * size[1] / size[0] * 1.6)))
    leaves = []
    for k in range(n):
        a = k / n * TAU + rng.r(-0.35, 0.35)
        dist = rng.r(0.0, 0.32) * min(w, h)
        bx, by = cx + math.cos(a) * dist * 0.5, cy + math.sin(a) * dist * 0.5
        L = L0 * rng.r(0.75, 1.15)
        # stay inside the card
        ex, ey = bx + math.cos(a) * L, by + math.sin(a) * L
        k2 = 1.0
        if not (1 <= ex <= w - 2 and 1 <= ey <= h - 2):
            k2 = 0.75
        leaves.append((bx, by, a, L * k2, L * k2 * size[1] / size[0] * rng.r(0.85, 1.15)))
    # back to front: the leaves pointing down (toward the viewer's shade side) first
    leaves.sort(key=lambda q: -math.sin(q[2]))
    for (bx, by, a, L, W) in leaves:
        role = roles[0] if not rng.chance(p2) else role2
        # the sun side of the clump (its top and left) a step up, the leaves tucked under it a step down
        sun = (cy - by) / max(1.0, h) * 2.4 + (cx - bx) / max(1.0, w) * 0.8
        lift = 1 if sun > 0.28 else (-1 if sun < -0.32 else 0)
        paint_leaf(c, bx, by, a, L, max(1.2, W), shape, base=base + lift + (1 if rng.chance(0.25) else 0), role=role,
                   rib_pale=rib_pale, curve=rng.r(-0.12, 0.12))
    for _ in range(flowers):
        floret(c, rng.r(w * 0.2, w * 0.8), rng.r(h * 0.2, h * 0.8), rng.i(2, 3), flower_role, rng)
    for _ in range(berries):
        berry(c, rng.r(w * 0.25, w * 0.75), rng.r(h * 0.25, h * 0.75), berry_role)
    return c


def floret(c, x, y, r, role, rng, petals=5, eye_role=R_ACC2):
    """a small flower seen from above: petals round a dark-ringed eye"""
    for k in range(petals):
        a = k / petals * TAU + rng.r(0, 0.4)
        for t in range(1, r + 1):
            c.put(x + math.cos(a) * t, y + math.sin(a) * t, 4 if t < r else 5, role)
        c.put(x + math.cos(a + 0.4) * r * 0.7, y + math.sin(a + 0.4) * r * 0.7, 3, role)
    c.put(x, y, 5, eye_role)
    c.put(x + 1, y + 1, 2, eye_role)


def berry(c, x, y, role):
    c.put(x, y, 4, role); c.put(x + 1, y, 3, role); c.put(x, y + 1, 3, role); c.put(x + 1, y + 1, 1, role)
    c.put(x, y - 1, 2, role); c.put(x - 1, y, 2, role); c.put(x, y, 5, role)


def paint_bark(w, h, style, rng, role=R_BARK, base=3):
    """bark that tiles vertically: plates and furrows, smooth skin with lenticels, rings, fibres or scales"""
    c = Canvas(w, h)
    c.fill(base, role)
    if style == 'plates':
        # vertical plates between dark furrows, each lit on its left, cracked across
        x = 0
        cols = []
        while x < w:
            pw = rng.i(4, 7)
            cols.append((x, pw))
            x += pw
        for (x0, pw) in cols:
            y = rng.i(0, h - 1)
            ys = []
            yy = 0
            while yy < h:
                ph = rng.i(7, 16)
                ys.append((yy, ph))
                yy += ph
            for (y0, ph) in ys:
                sh = base + rng.pick([0, 0, 1, -1])
                for yy2 in range(y0, min(h, y0 + ph)):
                    for xx in range(x0, min(w, x0 + pw)):
                        c.put(xx, yy2, sh, role)
                    c.put(x0, yy2, sh + 1, role)  # lit left lip
                    c.put(min(w, x0 + pw) - 1, yy2, sh - 1, role)
                # the crack between plates
                for xx in range(x0, min(w, x0 + pw)):
                    c.put(xx, y0, 1, role)
            # the furrow
            for yy2 in range(h):
                c.put(x0 + pw - 1, yy2, 0 if rng.chance(0.7) else 1, role)
    elif style == 'smooth':
        c.fill(base + 1, role)
        for x in range(w):
            if x % 9 in (6, 7):
                for y in range(h):
                    c.put(x, y, base, role)
        for _ in range(int(w * h / 40)):
            x, y = rng.i(0, w - 3), rng.i(0, h - 1)
            for k in range(rng.i(2, 4)):
                c.put(x + k, y, 1, role)
            c.put(x, y + 1, base + 2, role)
        for _ in range(int(w * h / 300) + 1):
            # knots: an eye with a ring
            x, y = rng.i(2, w - 4), rng.i(3, h - 4)
            for (dx, dy) in ((0, -2), (1, -2), (-1, -1), (2, -1), (-1, 0), (2, 0), (0, 1), (1, 1)):
                c.put(x + dx, y + dy, 1, role)
            c.put(x, y - 1, 0, role); c.put(x + 1, y - 1, 0, role); c.put(x, y, 2, role); c.put(x + 1, y, 0, role)
    elif style == 'rings':
        # palm: leaf-scar rings, each a dark groove with a lit shelf over it, fibre between
        y = 0
        while y < h:
            rh = rng.i(5, 8)
            for x in range(w):
                c.put(x, y, 1, role)
                c.put(x, y + 1, base + 2, role)
                c.put(x, y + 2, base + 1, role)
                for yy in range(y + 3, min(h, y + rh)):
                    c.put(x, yy, base if (x + yy // 3) % 5 else base - 1, role)
            y += rh
    elif style == 'fibre':
        for x in range(w):
            s = base + (1 if x % 4 == 0 else -1 if x % 4 == 2 else 0)
            for y in range(h):
                c.put(x, y, s, role)
        for _ in range(int(w * h / 60)):
            x, y = rng.i(0, w - 1), rng.i(0, h - 6)
            for k in range(rng.i(3, 7)):
                c.put(x, y + k, base + 2, role)
    elif style == 'scales':
        for y in range(0, h, 6):
            off = 3 if (y // 6) % 2 else 0
            for x in range(-3, w, 6):
                for k in range(6):
                    for j in range(5):
                        if abs(k - 2.5) + j * 0.6 < 3.2:
                            c.put(x + off + k, y + j, base + (1 if j < 2 else 0) - (1 if k > 3 else 0), role)
                c.put(x + off + 2, y + 5, 0, role); c.put(x + off + 3, y + 5, 0, role)
    elif style == 'stem':
        for x in range(w):
            s = base + (1 if x < w * 0.35 else 0) - (1 if x > w * 0.8 else 0)
            for y in range(h):
                c.put(x, y, s, role)
        for y in range(0, h, rng.i(9, 14)):
            for x in range(w):
                c.put(x, y, base - 1, role)
                c.put(x, y + 1, base + 1, role)
    return c


def paint_strips(w, h, n, shape, rng, role=R_LEAF, role2=R_LEAF2, base=3, p2=0.2, tip_role=None):
    """long leaves standing side by side (grass blades, reed leaves, strap leaves): each a column with a midrib"""
    c = Canvas(w, h)
    cw = w / n
    for k in range(n):
        x0 = k * cw
        rl = role2 if rng.chance(p2) else role
        Wd = cw * 0.45
        paint_leaf(c, x0 + cw / 2, h - 0.5, -math.pi / 2, h - 1, Wd, shape, base=base, role=rl, curve=0)
        if tip_role is not None:
            for y in range(0, int(h * 0.12)):
                for x in range(int(x0), int(x0 + cw)):
                    if c.a[y, x]:
                        c.role[y, x] = tip_role
    return c


def paint_frond(w, h, rng, leaflet='lance', role=R_LEAF, role2=R_LEAF2, base=3, rach_role=R_STEM, pairs=None, curl=0.0,
                tip_glow=False):
    """a pinnate frond, base at the bottom: a rachis up the middle and paired leaflets angled toward the tip,
    shorter toward both ends"""
    c = Canvas(w, h)
    cx = w / 2
    pairs = pairs or max(5, h // 5)
    for k in range(pairs):
        t = (k + 0.6) / (pairs + 0.4)
        y = h - 1 - t * (h - 3)
        L = (w / 2 - 1) * math.sin(math.pi * min(1, 0.15 + t * 0.95)) ** 0.7 * rng.r(0.85, 1.05)
        for side in (-1, 1):
            ang = -math.pi / 2 + side * (1.05 - t * 0.35)
            rl = role2 if (rng.chance(0.15) or t > 0.85) else role
            paint_leaf(c, cx, y, ang, max(2, L), max(1.0, L * 0.28), leaflet, base=base, role=rl, rib=L > 5,
                       curve=side * curl)
    for y in range(2, h):
        c.put(cx, y, base - 1, rach_role)
        c.put(cx - 1, y, base, rach_role) if y > h * 0.6 else None
    if tip_glow:
        for y in range(0, 4):
            for x in range(int(cx) - 2, int(cx) + 3):
                if c.a[y, x]:
                    c.role[y, x] = R_GLOW
                    c.shade[y, x] = 4
    return c


def paint_cap(w, h, rng, role=R_ACC, spots=0, spot_role=R_PALE, base=3, rings=True, streaks=False):
    """a mushroom cap from above, rolled out as a strip (u round the cap, v from the rim (bottom) to the crown
    (top)) as pixel art at close-up density: a dark curled rim with a lit lip, a lit shoulder dithered into the
    body, a darker crown; radial fibrils (a step down, broken), streak runs or concentric scale rings; flecks; raised
    warts with a lit top-left and a dark foot (spotted caps); the texels read one by one in a forest close-up"""
    c = Canvas(w, h)
    bay = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
    for y in range(h):
        t = 1 - y / max(1, h - 1)  # 0 rim .. 1 crown
        for x in range(w):
            d = bay[y % 4][x % 4] / 16.0
            if t < 0.06:
                st = base - 2
            elif t < 0.12:
                st = base - 1 if d > 0.35 else base
            elif t < 0.2:
                st = base + 1  # the lit lip of the rim's curl
            elif t < 0.55:
                st = base + 1 if d < 1.0 - (t - 0.2) / 0.35 else base
            elif t < 0.82:
                st = base
            else:
                st = base - 1 if d < (t - 0.82) / 0.18 else base
            c.put(x, y, st, role)
    # radial fibrils: from the rim up toward the crown, a step down, broken every few texels
    for x in range(1, w, 2):
        y0 = int(h * rng.r(0.06, 0.2))
        y1 = int(h * rng.r(0.55, 0.9))
        for y in range(y0, y1):
            if (y * 7 + x * 3) % 9 < 6:
                c.put(x, y, int(c.shade[y, x]) - 1, role)
    if streaks:
        for x in range(0, w, 3):
            ln = int(h * rng.r(0.35, 0.75))
            for y in range(int(h * 0.12), int(h * 0.12) + ln):
                if (y + x) % 5 < 3:
                    c.put(x, y, base - 2, role)
                    c.put(x + 1, y, base - 1, role)
    elif rings:
        for y in range(h // 4, h - 2, max(3, h // 5)):
            for x in range(w):
                if (x + y) % 6 < 3:
                    c.put(x, y, base - 1, role)
                    c.put(x, y - 1, base + 1, role)
    # flecks: lit specks on the shoulder, dark ones on the crown
    for _ in range(w * h // 40):
        x, y = rng.i(0, w - 1), rng.i(int(h * 0.15), h - 2)
        c.put(x, y, base + 2 if y < h * 0.55 else base - 2, role)
    # warts: 3 x 3 raised flecks of the veil, lit top-left, a dark foot
    for _ in range(spots * 2):
        x, y = rng.i(1, w - 4), rng.i(int(h * 0.2), h - 5)
        for dx, dy, st in ((0, 0, 5), (1, 0, 5), (2, 0, 4), (0, 1, 5), (1, 1, 4), (2, 1, 3), (0, 2, 4), (1, 2, 3), (2, 2, 2)):
            c.put(x + dx, y + dy, st, spot_role)
        c.put(x + 1, y - 1, base - 2, role)
        c.put(x + 3, y + 1, base - 2, role)
    return c


def paint_gills(w, h, role=R_PALE, base=3, glow=False):
    """the underside of a cap rolled out (u round, v from the stem (top) to the rim (bottom)): radial gill lines,
    a full gill every other texel and short ones between that start part way out, dark in the throat by the stem and
    a lit edge at the rim"""
    c = Canvas(w, h)
    for y in range(h):
        t = y / max(1, h - 1)  # 0 stem .. 1 rim
        for x in range(w):
            full = x % 2 == 0
            short = x % 4 == 1 and t > 0.45
            if y < 2:
                s = 1
            elif full or short:
                s = base + (1 if t > 0.85 else 0)
            else:
                s = base - 2 if t < 0.3 else base - 1
            gl = glow and (full or short) and y > 1
            c.put(x, y, s, R_GLOW if gl else role)
    return c


# ================================================================================================ atlas
class Atlas:
    """shelf-packs the family's drawings into one index atlas (w wide, the height grows to a power of two)"""

    def __init__(self, w=128):
        self.w = w
        self.items = []
        self.rects = {}

    def add(self, name, c, vein=False):
        """vein: the drawing's GLOW-role texels are marked (alpha 255, the rest 200) so the shader lights only them at
        night on VEIN / HVEIN / MEMBRANE surfaces (src/world/floraGL.ts)"""
        self.items.append((name, c))
        if vein:
            self.veins = getattr(self, 'veins', set()) | {name}
        return name

    def pack(self):
        items = sorted(self.items, key=lambda it: -it[1].h)
        x, y, rowh = 1, 1, 0
        pos = {}
        for (name, c) in items:
            if c.w + 2 > self.w:
                raise ValueError('%s (%d px) is wider than the atlas' % (name, c.w))
            if x + c.w + 1 > self.w:
                x, y, rowh = 1, y + rowh + 2, 0
            pos[name] = (x, y)
            x += c.w + 2
            rowh = max(rowh, c.h)
        H = 8
        while H < y + rowh + 1:
            H *= 2
        self.h = H
        self.img = np.zeros((H, self.w, 4), np.uint8)
        for (name, c) in self.items:
            x0, y0 = pos[name]
            sub = self.img[y0:y0 + c.h, x0:x0 + c.w]
            on = c.a > 0
            sub[..., 0] = np.where(on, c.shade.clip(0, 6) * 32 + 16, 0)
            sub[..., 1] = np.where(on, c.role.astype(np.int32) * 32 + 16, 0)
            vein = name in getattr(self, 'veins', ())
            sub[..., 3] = np.where(on, np.where(c.role == R_GLOW, 255, 200) if vein else 255, 0)
            # half-texel inset so nearest sampling never bleeds over the drawing's edge
            self.rects[name] = ((x0 + 0.02) / self.w, (y0 + 0.02) / H, (x0 + c.w - 0.02) / self.w, (y0 + c.h - 0.02) / H)
            # one texel of edge padding (colour only, alpha 0) so magnified edges don't sample black
        return self

    def rect(self, name):
        return self.rects[name]

    def colour(self, roles=None):
        """the atlas painted with preview ramps (or the given {role: ramp name})"""
        roles = roles or PREVIEW
        out = np.zeros_like(self.img)
        sh = np.clip((self.img[..., 0].astype(int) - 16) // 32, 0, 6)
        ro = np.clip((self.img[..., 1].astype(int) - 16) // 32, 0, 7)
        for k, name in roles.items():
            rmp = ramp7(name)
            for s in range(7):
                m = (ro == k) & (sh == s) & (self.img[..., 3] > 0)
                c = rmp[s]
                out[m] = ((c >> 16) & 255, (c >> 8) & 255, c & 255, 255)
        return out


# ================================================================================================ geometry
class G:
    """one plant mesh (a variant at one LOD). Context (kind, pivot, phase, branch) applies to the next vertices."""

    def __init__(self, H):
        self.H = H
        self.P, self.N, self.T, self.C, self.W, self.A, self.I = [], [], [], [], [], [], []
        self.kind = BARK
        self.pivot = (0.0, 0.0, 0.0)
        self.phase = 0.0
        self.anchors = []

    @property
    def n(self):
        return len(self.P)

    def v(self, p, n, uv, col=1.0, sway=-1.0, branch=0.0, flut=0.0, kind=None, pivot=None, phase=None):
        self.P.append((float(p[0]), float(p[1]), float(p[2])))
        nn = nrm(np.asarray(n, float))
        self.N.append((float(nn[0]), float(nn[1]), float(nn[2])))
        self.T.append((float(uv[0]), float(uv[1])))
        c = col if hasattr(col, '__len__') else (col, col, col)
        self.C.append(tuple(float(min(1, max(0, q))) for q in c))
        self.W.append([sway, branch, flut, self.phase if phase is None else phase])
        pv = self.pivot if pivot is None else pivot
        self.A.append((float(pv[0]), float(pv[1]), float(pv[2]), float(self.kind if kind is None else kind)))
        return len(self.P) - 1

    def tri(self, a, b, c):
        self.I.append((a, b, c))

    def quad(self, a, b, c, d):
        self.I.append((a, b, c))
        self.I.append((a, c, d))

    @property
    def tris(self):
        return len(self.I)

    def finish(self, sway_pow=1.6):
        """automatic sway weights (height over the plant's height, rising toward the top), and every triangle wound
        so its front faces along its vertex normals (the shader flips solid kinds' normals on back faces)"""
        H = max(0.05, self.H)
        for i, w in enumerate(self.W):
            if w[0] < 0:
                w[0] = max(0.0, min(1.0, self.P[i][1] / H)) ** sway_pow
        if self.I:
            P = np.array(self.P)
            N = np.array(self.N)
            I = np.array(self.I)
            fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
            vn = N[I[:, 0]] + N[I[:, 1]] + N[I[:, 2]]
            flip = (fn * vn).sum(1) < 0
            I[flip] = I[flip][:, [0, 2, 1]]
            self.I = [tuple(int(x) for x in t) for t in I]
        return self

    def bounds_r(self):
        if not self.P:
            return 0.1
        P = np.array(self.P)
        return float(np.max(np.hypot(P[:, 0], P[:, 2])))


def _uv(rect, u, v):
    """u, v in 0..1 across a drawing (v 0 = top) -> atlas uv"""
    return (rect[0] + (rect[2] - rect[0]) * u, rect[1] + (rect[3] - rect[1]) * v)


def frames(pts):
    """parallel-transport frames along a polyline: (tangent, normal, binormal) per point"""
    P = [v3(p) for p in pts]
    T = []
    for i in range(len(P)):
        a = P[max(0, i - 1)]
        b = P[min(len(P) - 1, i + 1)]
        T.append(nrm(b - a))
    N = [perp(T[0])]
    for i in range(1, len(P)):
        n = N[-1] - T[i] * float(np.dot(N[-1], T[i]))
        N.append(nrm(n) if np.linalg.norm(n) > 1e-6 else perp(T[i]))
    B = [nrm(np.cross(T[i], N[i])) for i in range(len(P))]
    return P, T, N, B


FACET = 0.8


def facet(sides):
    """art bible 4.1 (a little lower poly than before): about 80% of the sides round a limb or a turned part"""
    return max(3, int(round(sides * FACET))) if sides > 4 else sides


def tube(g, pts, radii, sides, rect, rect_px=(48, 96), kind=BARK, branch=(0.0, 0.0), col=None, cap=True, u_span=None,
         flut=None, phase=None, v0=0.0, twist=0.0):
    """a tapered limb along pts (radii per point) wearing a vertically tiling drawing (rect, its size in texels):
    the texture runs round once per u_span (default: the circumference at the texel density), along the limb at the
    texel density, mirrored every repeat so it tiles without a seam. branch = weight at start, end."""
    sides = facet(sides)
    P, T, N, B = frames(pts)
    if len(radii) != len(P):
        # radii given at fewer (control) points: resample along the index
        rr = list(radii)
        radii = [rr[min(len(rr) - 1, int(f))] + (rr[min(len(rr) - 1, int(f) + 1)] - rr[min(len(rr) - 1, int(f))]) * (f - int(f))
                 for f in [i * (len(rr) - 1) / max(1, len(P) - 1) for i in range(len(P))]]
    L = [0.0]
    for i in range(1, len(P)):
        L.append(L[-1] + float(np.linalg.norm(P[i] - P[i - 1])))
    tot = max(1e-6, L[-1])
    rings = []
    for i, p in enumerate(P):
        r = radii[i]
        circ = TAU * max(r, 0.005)
        us = u_span if u_span is not None else min(1.0, circ * PXM / rect_px[0])
        vv = (v0 + L[i] * PXM / rect_px[1])
        vv = vv % 2.0
        vv = vv if vv <= 1.0 else 2.0 - vv
        t = L[i] / tot
        bw = branch[0] + (branch[1] - branch[0]) * t
        c = col(t, p) if callable(col) else (col if col is not None else 1.0)
        ring = []
        for j in range(sides + 1):
            a = j / sides * TAU + twist * t
            d = N[i] * math.cos(a) + B[i] * math.sin(a)
            q = p + d * r
            ring.append(g.v(q, d, _uv(rect, (j / sides) * us + (1 - us) * 0.5, vv), col=c, branch=bw, kind=kind,
                            flut=(flut(t) if flut else 0.0), phase=phase))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(sides):
            g.quad(a[j], a[j + 1], b[j + 1], b[j])
    if cap and radii[-1] > 0.004:
        p, t = P[-1], T[-1]
        tip = g.v(p + t * radii[-1] * 0.6, t, _uv(rect, 0.5, 0.05), col=col(1.0, p) if callable(col) else (col or 1.0),
                  branch=branch[1], kind=kind, phase=phase)
        ring = rings[-1]
        for j in range(sides):
            g.tri(ring[j], ring[j + 1], tip)
    return rings


def card(g, c, right, up, rect, nfn=None, colfn=None, kind=LEAF, flut=(0.15, 1.0), branch=0.0, phase=None, pivot=None,
         uvq=(0, 0, 1, 1), sway=-1.0):
    """a double-sided quad: centre c, half-extent vectors right and up; nfn(p) -> normal, colfn(p) -> colour; the
    drawing's top is +up"""
    c, right, up = v3(c), v3(right), v3(up)
    n0 = nrm(np.cross(right, up))
    pts = [c - right - up, c + right - up, c + right + up, c - right + up]
    uvs = [(uvq[0], uvq[3]), (uvq[2], uvq[3]), (uvq[2], uvq[1]), (uvq[0], uvq[1])]
    fl = [flut[0], flut[0], flut[1], flut[1]]
    ids = []
    for k in range(4):
        p = pts[k]
        ids.append(g.v(p, nfn(p) if nfn else n0, _uv(rect, *uvs[k]), col=colfn(p) if colfn else 1.0, flut=fl[k],
                       kind=kind, branch=branch, phase=phase, pivot=pivot, sway=sway))
    g.quad(ids[0], ids[1], ids[2], ids[3])
    return ids


def ribbon(g, pts, widths, side_vecs, rect, nfn=None, colfn=None, kind=LEAF, branch=(0.0, 0.0), phase=None,
           flut=(0.1, 1.0), fold=0.0, pivot=None, uspan=(0.0, 1.0)):
    """a strip along pts (a frond, a strap leaf, a hanging strand): widths per point, side_vecs per point (unit,
    across the strip); the drawing runs from its bottom (pts[0]) to its top (pts[-1]); fold lifts the edges (a
    keeled blade) by fold x width"""
    n = len(pts)
    L = [0.0]
    for i in range(1, n):
        L.append(L[-1] + float(np.linalg.norm(v3(pts[i]) - v3(pts[i - 1]))))
    tot = max(1e-6, L[-1])
    prev = None
    for i in range(n):
        p, s, w = v3(pts[i]), nrm(v3(side_vecs[i])), widths[i]
        t = L[i] / tot
        tg = nrm(v3(pts[min(n - 1, i + 1)]) - v3(pts[max(0, i - 1)]))
        up_n = nrm(np.cross(s, tg))
        if up_n[1] < 0:
            up_n = -up_n
        lift = up_n * fold * w
        a = p - s * w + lift
        m = p
        b = p + s * w + lift
        vv = 1 - t
        bw = branch[0] + (branch[1] - branch[0]) * t
        fl = flut[0] + (flut[1] - flut[0]) * t
        ia = g.v(a, nfn(a, t) if nfn else up_n, _uv(rect, uspan[0], vv), col=colfn(a, t) if colfn else 1.0, kind=kind, branch=bw, flut=fl, phase=phase, pivot=pivot)
        im = g.v(m, nfn(m, t) if nfn else up_n, _uv(rect, (uspan[0] + uspan[1]) / 2, vv), col=colfn(m, t) if colfn else 1.0, kind=kind, branch=bw, flut=fl * 0.6, phase=phase, pivot=pivot)
        ib = g.v(b, nfn(b, t) if nfn else up_n, _uv(rect, uspan[1], vv), col=colfn(b, t) if colfn else 1.0, kind=kind, branch=bw, flut=fl, phase=phase, pivot=pivot)
        if prev:
            pa, pm, pb = prev
            g.quad(pa, pm, im, ia)
            g.quad(pm, pb, ib, im)
        prev = (ia, im, ib)


def lathe(g, axis_pts, prof, sides, rect, kind=SOLID, colfn=None, nfn=None, branch=0.0, phase=None, pivot=None, cap_top=False,
          frame=None, uspan=1.0, flut=0.0):
    """a surface of revolution about the axis through axis_pts[0] along axis_pts[1]-axis_pts[0]: prof [(r, h)] from
    bottom (v=1) to top (v=0)"""
    sides = facet(sides)
    o = v3(axis_pts[0])
    ax = nrm(v3(axis_pts[1]) - o)
    e1 = perp(ax) if frame is None else nrm(v3(frame))
    e2 = nrm(np.cross(ax, e1))
    rings = []
    m = len(prof)
    for i, (r, h) in enumerate(prof):
        ring = []
        # profile slope for normals
        r0, h0 = prof[max(0, i - 1)]
        r1, h1 = prof[min(m - 1, i + 1)]
        dr, dh = r1 - r0, h1 - h0
        for j in range(sides + 1):
            a = j / sides * TAU
            d = e1 * math.cos(a) + e2 * math.sin(a)
            p = o + ax * h + d * r
            nn = nrm(d * dh - ax * dr) if (abs(dr) + abs(dh)) > 1e-9 else ax
            t = i / max(1, m - 1)
            ring.append(g.v(p, nfn(p, nn, t) if nfn else nn, _uv(rect, j / sides * uspan, 1 - t),
                            col=colfn(p, t) if colfn else 1.0, kind=kind, branch=branch, phase=phase, pivot=pivot, flut=flut * t))
        rings.append(ring)
    for i in range(m - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(sides):
            g.quad(a[j], a[j + 1], b[j + 1], b[j])
    return rings


def fib_sphere(n, rng):
    """n points spread evenly over the unit sphere, jittered"""
    out = []
    ga = math.pi * (3 - math.sqrt(5))
    off = rng.r(0, TAU)
    for i in range(n):
        y = 1 - (i + 0.5) / n * 2
        r = math.sqrt(max(0, 1 - y * y))
        a = i * ga + off
        out.append(v3(math.cos(a) * r, y, math.sin(a) * r))
    return out


def clump(g, c, rad, n, size, rects, rng, kind=LEAF, branch=0.85, up_bias=0.45, shade=(0.5, 1.0), core=0.25,
          flat=False, inner=None, size_jit=(0.8, 1.2), phase=None, rect_w=None, face_up=0.0):
    """a leaf clump: n alpha-cut leaf-cluster cards spread through an ellipsoid (centre c, radii rad), each turned a
    little off the surface so it reads as leaves from any side, every vertex lit like the clump's own volume: the
    normal from the ellipsoid (bent toward the sky by up_bias) and a painted light from shade[0] underneath to shade[1]
    on top (so each clump has a lit top and a shaded underside, the crown's interior darker). core: share of cards
    deep inside (the crown's shade between the leaves). Returns the card centres."""
    c = v3(c)
    rad = v3(rad)
    ph = rng.r(0, 1) if phase is None else phase
    pts = fib_sphere(n, rng)
    cent = []

    def nfn(p):
        q = (v3(p) - c) / (rad * rad)
        nn = nrm(q)
        return nrm(nn + v3(0, up_bias, 0))

    def colfn(p):
        q = (v3(p) - c) / rad
        y = max(-1.0, min(1.0, float(q[1])))
        d = min(1.0, float(np.linalg.norm(q)))
        k = shade[0] + (shade[1] - shade[0]) * (0.5 + 0.5 * y) ** 0.8
        return k * (0.72 + 0.28 * d)

    for k, u in enumerate(pts):
        deep = rng.chance(core)
        rr = rng.r(0.15, 0.5) if deep else rng.r(0.62, 0.95)
        if flat and u[1] < -0.3:
            u = v3(u[0], -0.3, u[2])
        p = c + u * rad * rr
        cent.append(p)
        out = nrm(u * rad)
        # the card plane: mostly facing out, turned randomly about the outward axis and tipped off it
        tip = nrm(v3(rng.r(-1, 1), rng.r(-1, 1), rng.r(-1, 1)))
        nrm_c = nrm(out + tip * rng.r(0.35, 0.75) + v3(0, face_up * 2, 0))
        rt = perp(nrm_c)
        rt = rot(rt, nrm_c, rng.r(0, TAU))
        upv = nrm(np.cross(nrm_c, rt))
        s = size * rng.r(*size_jit) * (0.8 if deep else 1.0)
        rect = rng.pick(rects)
        card(g, p, rt * s, upv * s, rect, nfn=nfn, colfn=colfn, kind=kind, branch=branch, phase=(ph + k * 0.013) % 1)
    return cent


def crozier(c0, d, R0, turns=0.85, n=10, shrink=0.68):
    """a fiddlehead's curl: from c0 (heading up) over toward d and down and back in, the radius shrinking"""
    up = v3(0, 1, 0)
    d = nrm(v3(d[0], 0, d[2]))
    out = []
    for i in range(1, n + 1):
        t = i / n
        phi = math.pi - t * turns * TAU
        R = R0 * (1 - shrink * t)
        centre = c0 + d * R0
        out.append(centre + (d * math.cos(phi) + up * math.sin(phi)) * R + d * (R0 - R) * 0.0)
    return out


# ------------------------------------------------------------------------------------------------ trees
class Limb:
    def __init__(self, pts, radii, depth, parent=None):
        self.pts, self.radii, self.depth, self.parent = pts, radii, depth, parent
        self.kids = []


def grow(rng, p0, d0, length, r0, depth, maxd, o, out, tips, parent=None):
    """a limb and its children: o = dict(seg, bend, up (tropism, + toward the sky, - droops), spread (child angle,
    radians), kids (min, max), ratio (child length), taper (child radius), twist, side (lateral shoots along the
    limb: count), side_from (where along they start))"""
    seg = o.get('seg', 4)
    pts = [v3(p0)]
    d = nrm(v3(d0))
    p = v3(p0)
    radii = [r0]
    end_r = r0 * o.get('end', 0.62)
    for i in range(seg):
        d = nrm(d + v3(rng.r(-1, 1), rng.r(-1, 1), rng.r(-1, 1)) * o.get('bend', 0.18) + v3(0, o.get('up', 0.1), 0))
        p = p + d * (length / seg)
        pts.append(p)
        radii.append(r0 + (end_r - r0) * (i + 1) / seg)
    lb = Limb(pts, radii, depth, parent)
    out.append(lb)
    if depth >= maxd:
        tips.append((p, d, depth, lb))
        return lb
    k0, k1 = o.get('kids', (2, 3))
    nk = rng.i(k0, k1)
    base_ang = rng.r(0, TAU)
    spread = o.get('spread', 0.7)
    for k in range(nk):
        ax = perp(d)
        ax = rot(ax, d, base_ang + k / nk * TAU + rng.r(-0.3, 0.3))
        cd = rot(d, ax, spread * rng.r(0.75, 1.2))
        if k == 0 and o.get('leader', False):
            cd = nrm(d + v3(rng.r(-0.2, 0.2), 0.3, rng.r(-0.2, 0.2)))
        lb.kids.append(grow(rng, p, cd, length * o.get('ratio', 0.72) * rng.r(0.85, 1.1), end_r * o.get('taper', 0.78),
                            depth + 1, maxd, o, out, tips, lb))
    # lateral shoots along the limb
    for s in range(o.get('side', 0) if depth < maxd else 0):
        t = rng.r(o.get('side_from', 0.45), 0.9)
        i = min(seg - 1, int(t * seg))
        q = pts[i] + (pts[i + 1] - pts[i]) * (t * seg - i)
        ax = rot(perp(d), d, rng.r(0, TAU))
        cd = rot(d, ax, spread * 1.2)
        rr = radii[i] * 0.6
        lb.kids.append(grow(rng, q, cd, length * 0.45, rr, maxd, maxd, o, out, tips, lb))
    return lb


def limb_mesh(g, limbs, rect, rect_px, sides_by_depth, maxd, col=None, min_r=0.012):
    """every limb as a bark tube; the branch weight grows with depth (0 at the trunk's foot, 1 at the twig tips)"""
    for lb in limbs:
        sd = sides_by_depth[min(lb.depth, len(sides_by_depth) - 1)]
        if sd < 3 or lb.radii[0] < min_r:
            continue
        b0 = lb.depth / (maxd + 1)
        b1 = (lb.depth + 1) / (maxd + 1)
        # start slightly inside the parent so the joint has no gap
        pts = list(lb.pts)
        if lb.parent is not None:
            pts[0] = pts[0] - nrm(pts[1] - pts[0]) * lb.radii[0] * 0.8
        tube(g, pts, lb.radii, sd, rect, rect_px, BARK, (b0 * b0, b1 * b1), col=col, v0=lb.depth * 0.37)


def root_flare(g, rect, rect_px, r0, n, rng, sides=5, reach=0.7, col=None):
    """buttress roots: short tapering limbs from the trunk's foot out and down into the soil"""
    for k in range(n):
        a = k / n * TAU + rng.r(-0.3, 0.3)
        d = v3(math.cos(a), 0, math.sin(a))
        L = reach * rng.r(0.7, 1.2)
        # high on the trunk and thick there, then down steeply into the soil: a buttress that grows out of the bole,
        # its thin end buried (thin roots lying on the ground read as spider legs from above)
        pts = [v3(0, r0 * 2.6, 0) + d * r0 * 0.25, v3(0, r0 * 1.1, 0) + d * (r0 * 0.95 + L * 0.2), v3(0, 0.0, 0) + d * (r0 + L * 0.55), v3(0, -0.14, 0) + d * (r0 + L * 0.8)]
        tube(g, pts, [r0 * 0.62, r0 * 0.52, r0 * 0.32, r0 * 0.14], sides, rect, rect_px, BARK, (0, 0), col=col, cap=False)


# ================================================================================================ the family file
class Family:
    """every variant and LOD of one species family, one atlas; write() makes the .glb"""

    def __init__(self, name, atlas, notes=''):
        self.name, self.atlas, self.notes = name, atlas, notes
        self.meshes = {}  # (v, lod) -> G

    def add(self, g, v, lod):
        g.finish()
        self.meshes[(v, lod)] = g
        return g

    def variants(self):
        return sorted({v for (v, _) in self.meshes})

    def write(self):
        os.makedirs(OUT, exist_ok=True)
        os.makedirs(OUTD, exist_ok=True)
        from PIL import Image
        bio = io.BytesIO()
        Image.fromarray(self.atlas.img, 'RGBA').save(bio, 'PNG', optimize=True)
        png = bio.getvalue()
        Image.fromarray(self.atlas.colour(), 'RGBA').resize((self.atlas.w * 4, self.atlas.h * 4), Image.NEAREST).save(os.path.join(OUTD, self.name + '_atlas.png'))
        js = {'asset': {'version': '2.0', 'generator': 'oddworld tools/blender/flora'}, 'extensionsUsed': ['KHR_mesh_quantization'],
              'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [],
              'accessors': [], 'bufferViews': [], 'buffers': [], 'materials': [], 'textures': [], 'images': [], 'samplers': []}
        binb = bytearray()

        def view(data, target=None):
            while len(binb) % 4:
                binb.append(0)
            off = len(binb)
            binb.extend(data)
            bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
            if target:
                bv['target'] = target
            js['bufferViews'].append(bv)
            return len(js['bufferViews']) - 1

        def acc(arr, ctype, typ, normalized=False, minmax=False, target=34962):
            bv = view(arr.tobytes(), target)
            a = {'bufferView': bv, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
            if normalized:
                a['normalized'] = True
            if minmax:
                a['min'] = [int(x) for x in arr.min(0)[:3]]
                a['max'] = [int(x) for x in arr.max(0)[:3]]
            js['accessors'].append(a)
            return len(js['accessors']) - 1

        img_bv = view(png)
        js['images'].append({'bufferView': img_bv, 'mimeType': 'image/png', 'name': self.name})
        js['samplers'].append({'magFilter': 9728, 'minFilter': 9728, 'wrapS': 33071, 'wrapT': 33071})
        js['textures'].append({'source': 0, 'sampler': 0})
        js['materials'].append({'name': 'flora', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.5,
                                'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}})
        info = {'name': self.name, 'atlas': [self.atlas.w, self.atlas.h], 'posQ': POS_Q, 'variants': {}, 'notes': self.notes}
        for (v, lod), g in sorted(self.meshes.items()):
            P = np.round(np.array(g.P) * POS_Q).astype(np.int16)
            P4 = np.zeros((len(P), 4), np.int16)
            P4[:, :3] = P
            N = np.round(np.array(g.N) * 127).astype(np.int8)
            N4 = np.zeros((len(N), 4), np.int8)
            N4[:, :3] = N
            T = np.round(np.clip(np.array(g.T), 0, 1) * 65535).astype(np.uint16)
            C = np.round(np.clip(np.array(g.C), 0, 1) * 255).astype(np.uint8)
            C4 = np.full((len(C), 4), 255, np.uint8)
            C4[:, :3] = C
            W = np.array(g.W, float)
            W[:, 3] = W[:, 3] % 1.0
            W8 = np.round(np.clip(W, 0, 1) * 255).astype(np.uint8)
            A = np.array(g.A, float)
            A16 = np.zeros((len(A), 4), np.int16)
            A16[:, :3] = np.round(A[:, :3] * POS_Q)
            A16[:, 3] = A[:, 3].astype(np.int16)
            I = np.array(g.I, np.uint16 if len(g.P) < 65535 else np.uint32).reshape(-1)
            attrs = {}
            # int16 VEC3 positions and int8 VEC3 normals are padded to 4-byte vertex strides
            pbv = view(P4.tobytes(), 34962)
            js['bufferViews'][pbv]['byteStride'] = 8
            js['accessors'].append({'bufferView': pbv, 'componentType': 5122, 'count': len(P), 'type': 'VEC3',
                                    'min': [int(x) for x in P.min(0)], 'max': [int(x) for x in P.max(0)]})
            attrs['POSITION'] = len(js['accessors']) - 1
            nbv = view(N4.tobytes(), 34962)
            js['bufferViews'][nbv]['byteStride'] = 4
            js['accessors'].append({'bufferView': nbv, 'componentType': 5120, 'normalized': True, 'count': len(N), 'type': 'VEC3'})
            attrs['NORMAL'] = len(js['accessors']) - 1
            attrs['TEXCOORD_0'] = acc(T, 5123, 'VEC2', normalized=True)
            attrs['COLOR_0'] = acc(C4, 5121, 'VEC4', normalized=True)
            attrs['_WIND'] = acc(W8, 5121, 'VEC4', normalized=True)
            attrs['_PIVOT'] = acc(A16, 5122, 'VEC4')
            idx = acc(I.reshape(-1, 1)[:, 0].copy(), 5123 if I.dtype == np.uint16 else 5125, 'SCALAR', target=34963)
            js['meshes'].append({'name': 'v%d_l%d' % (v, lod), 'primitives': [{'attributes': attrs, 'indices': idx, 'material': 0}]})
            # (a floating or carpet plant names its own reference size: the game scales it so that is the species' h)
            H = float(getattr(g, 'href', 0) or max(p[1] for p in g.P))
            ex = {'H': round(H, 4), 'R': round(g.bounds_r(), 4), 'tris': g.tris, 'verts': g.n}
            if lod == 0 and g.anchors:
                ex['anchors'] = [[round(float(q), 3) for q in a] for a in g.anchors]
            js['nodes'].append({'name': 'v%d_l%d' % (v, lod), 'mesh': len(js['meshes']) - 1, 'scale': [1 / POS_Q] * 3, 'extras': ex})
            js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
            info['variants'].setdefault(str(v), {})[str(lod)] = ex
        js['buffers'].append({'byteLength': len(binb)})
        js['extras'] = info
        jb = json.dumps(js, separators=(',', ':')).encode()
        while len(jb) % 4:
            jb += b' '
        while len(binb) % 4:
            binb.append(0)
        total = 12 + 8 + len(jb) + 8 + len(binb)
        out = struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(binb), 0x004E4942) + bytes(binb)
        path = os.path.join(OUT, self.name + '.glb')
        open(path, 'wb').write(out)
        tri = {k: g.tris for k, g in self.meshes.items()}
        print('%s: %d KB, atlas %dx%d, tris %s' % (self.name, len(out) // 1024, self.atlas.w, self.atlas.h,
                                                  ' '.join('v%d/%d:%d' % (k[0], k[1], t) for k, t in sorted(tri.items()))), flush=True)
        return info


# ================================================================================================ Blender preview
def to_blender(fam, v, lod, at=(0, 0, 0), roles=None, night=False):
    """the mesh as a Blender object (game +Y up -> Blender +Z up), textured with the preview palette"""
    import bpy
    g = fam.meshes[(v, lod)]
    me = bpy.data.meshes.new('%s_v%d_l%d' % (fam.name, v, lod))
    verts = [(p[0] + at[0], -(p[2] + at[2]), p[1] + at[1]) for p in g.P]
    me.from_pydata(verts, [], [tuple(int(i) for i in f) for f in g.I])
    me.update()
    uvl = me.uv_layers.new(name='UV')
    col = me.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER')
    kinds = me.attributes.new('kind', 'FLOAT', 'CORNER')
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            u, vv = g.T[vi]
            uvl.data[li].uv = (u, 1 - vv)
            c = g.C[vi]
            col.data[li].color = (c[0], c[1], c[2], 1)
            kinds.data[li].value = g.A[vi][3]
    me.normals_split_custom_set([tuple((n[0], -n[2], n[1])) for n in [g.N[me.loops[li].vertex_index] for li in range(len(me.loops))]]) if hasattr(me, 'normals_split_custom_set') else None
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(_preview_mat(fam, roles, night))
    return ob


_MATS = {}


def _preview_mat(fam, roles, night):
    import bpy
    key = (fam.name, str(roles), night)
    if key in _MATS:
        return _MATS[key]
    from PIL import Image
    path = os.path.join(OUTD, '_%s_prev.png' % fam.name)
    os.makedirs(OUTD, exist_ok=True)
    Image.fromarray(fam.atlas.colour(roles), 'RGBA').save(path)
    img = bpy.data.images.load(path)
    m = bpy.data.materials.new(fam.name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = 0.85
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    t.interpolation = 'Closest'
    ao = nt.nodes.new('ShaderNodeVertexColor')
    ao.layer_name = 'ao'
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0
    nt.links.new(t.outputs['Color'], mul.inputs[6])
    nt.links.new(ao.outputs['Color'], mul.inputs[7])
    nt.links.new(mul.outputs[2], bs.inputs['Base Color'])
    nt.links.new(t.outputs['Alpha'], bs.inputs['Alpha'])
    # bioluminescent tissue (kind LUM) glows
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'kind'
    cmp = nt.nodes.new('ShaderNodeMath')
    cmp.operation = 'COMPARE'
    cmp.inputs[1].default_value = float(LUM) + 1.0
    cmp.inputs[2].default_value = 1.6
    nt.links.new(at.outputs['Fac'], cmp.inputs[0])
    em = nt.nodes.new('ShaderNodeMath')
    em.operation = 'MULTIPLY'
    em.inputs[1].default_value = 6.0 if night else 0.6
    # (a vein drawing lights only its GLOW texels: alpha 255 there, 200 elsewhere)
    gt = nt.nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0.9
    nt.links.new(t.outputs['Alpha'], gt.inputs[0])
    mk = nt.nodes.new('ShaderNodeMath')
    mk.operation = 'MULTIPLY'
    nt.links.new(cmp.outputs[0], mk.inputs[0])
    nt.links.new(gt.outputs[0], mk.inputs[1])
    nt.links.new(mk.outputs[0], em.inputs[0])
    nt.links.new(t.outputs['Color'], bs.inputs['Emission Color'])
    nt.links.new(em.outputs[0], bs.inputs['Emission Strength'])
    try:
        m.blend_method = 'CLIP'
    except Exception:
        pass
    _MATS[key] = m
    return m


def contact_sheet(fams, out, size=(1600, 900), night=False, lod=0, view='play', cols=None, spacing=None, roles=None):
    """render families in rows (every variant of each family left to right, the next family behind) on a dark soil
    plane: 'play' is about the RTS camera's angle, 'side' a low look"""
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _MATS.clear()
    sc = bpy.context.scene
    obs = []
    hmax = 0.5
    # a grid: each cell one family (its variants side by side), cols cells to a row
    cells = []
    for fam in fams:
        vs = fam.variants()
        rmax = max(fam.meshes[(v, 0)].bounds_r() for v in vs)
        hm = max(fam.meshes[(v, 0)].H for v in vs)
        w = max(0.8, rmax * 2.1)
        cells.append((fam, vs, w, rmax, hm))
    cw = max(c[2] * len(c[1]) for c in cells) + 0.5
    el0 = math.radians(50 if view == 'play' else 14)
    asp0 = size[0] / size[1]

    def frame(k):
        rs = [cells[i:i + k] for i in range(0, len(cells), k)]
        dp = sum(max(max(c[3] * 2, c[4] * 0.75) for c in r) + 0.5 for r in rs)
        return max(cw * min(k, len(cells)), (dp * math.sin(el0) + max(c[4] for c in cells) * math.cos(el0)) * asp0)
    cols = cols or min(range(1, len(cells) + 1), key=frame)
    rows = [cells[i:i + cols] for i in range(0, len(cells), cols)]
    yrow = 0.0
    for row in rows:
        rd = max(max(c[3] * 2, c[4] * 0.75) for c in row) + 0.5
        for ci, (fam, vs, w, rmax, hm) in enumerate(row):
            x = ci * cw + (cw - w * len(vs)) / 2
            for v in vs:
                obs.append(to_blender(fam, v, lod, at=(x + w / 2, 0, -(yrow + rd / 2)), roles=roles, night=night))
                x += w
            hmax = max(hmax, hm)
        yrow += rd
    width = cw * min(cols, len(cells))
    depth = yrow
    bpy.ops.mesh.primitive_plane_add(size=1, location=(width / 2, depth / 2, 0))
    fl = bpy.context.active_object
    fl.scale = (width + 40, depth + 40, 1)
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.04, 0.03, 1) if not night else (0.01, 0.012, 0.02, 1)
    fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1.0
    fl.data.materials.append(fm)
    world = bpy.data.worlds.new('w')
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.38, 0.45, 0.55, 1) if not night else (0.02, 0.03, 0.07, 1)
    bg.inputs[1].default_value = 0.7 if not night else 0.4
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.4 if not night else 0.15
    sun.color = (1, 0.93, 0.82) if not night else (0.6, 0.7, 1.0)
    so = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(42), math.radians(12), math.radians(-30))
    cam = bpy.data.cameras.new('cam')
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    cam.type = 'ORTHO'
    asp = size[0] / size[1]
    el = math.radians(50 if view == 'play' else 14)
    vis_h = depth * math.sin(el) + hmax * math.cos(el) + 0.6
    cam.ortho_scale = max(width * 1.06, vis_h * 1.06 * asp)
    tgt = Vector((width / 2, depth / 2, hmax * 0.4))
    az = 0.0
    d = 60
    co.location = tgt + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * d
    co.rotation_euler = (tgt - co.location).normalized().to_track_quat('-Z', 'Y').to_euler()
    cam.clip_end = 500
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 20
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('wrote', out, flush=True)
