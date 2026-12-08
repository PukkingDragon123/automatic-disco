"""PIXEL ICONS · family generators: ores and rocks (blocky lumps with mineral flecks), ingots, vials and flasks,
crystal clusters and the food set. Each returns a px.Paint; px.finish lights, dithers, outlines and shines it."""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

import px

N = px.N


class G:
    """a paint with a few aliased shape brushes"""

    def __init__(self, seed=1):
        self.p = px.Paint()
        self.rng = random.Random(seed)
        self.nid = 0

    def _mask(self, draw):
        im = Image.new('L', (N, N), 0)
        draw(ImageDraw.Draw(im))
        return np.asarray(im) > 0

    def fill(self, m, ramp, lv, part=None, flat=False, lock=False, noise=0.0):
        if part is None:
            self.nid += 1
            part = self.nid
        p = self.p
        p.ramp[m] = px.RID[ramp]
        p.lv[m] = lv + (np.array([self.rng.uniform(-noise, noise) for _ in range(int(m.sum()))]) if noise else 0)
        p.part[m] = part
        p.flat[m] = flat
        p.lock[m] = lock
        return part

    def poly(self, pts, ramp, lv, **k):
        return self.fill(self._mask(lambda d: d.polygon([tuple(q) for q in pts], fill=1)), ramp, lv, **k)

    def ell(self, cx, cy, rx, ry, ramp, lv, **k):
        return self.fill(self._mask(lambda d: d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=1)), ramp, lv, **k)

    def line(self, pts, ramp, lv, w=1, **k):
        return self.fill(self._mask(lambda d: d.line([tuple(q) for q in pts], fill=1, width=w)), ramp, lv, **k)

    def dot(self, x, y, ramp, lv, part=None, lock=True):
        if 0 <= x < N and 0 <= y < N:
            self.p.ramp[y, x] = px.RID[ramp]
            self.p.lv[y, x] = lv
            self.p.lock[y, x] = lock
            if part is not None:
                self.p.part[y, x] = part

    def blob(self, cx, cy, r, ramp, lv, n=9, jag=0.25, **k):
        pts = []
        for i in range(n):
            a = i / n * math.tau + self.rng.uniform(-0.2, 0.2)
            rr = r * (1 + self.rng.uniform(-jag, jag))
            pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * 0.92))
        return self.poly(pts, ramp, lv, **k)


# ------------------------------------------------------------------ ores and rocks
def lump(seed, rock, mineral=None, flecks=0, rlv=3.0, mlv=3.5, size=11.5, chunks=2, crystal=False):
    g = G(seed)
    # a main lump and a smaller chunk or two stuck to it (raw ore pieces read as a cluster)
    g.blob(15.5, 17, size, rock, rlv, n=10, jag=0.18, noise=0.75)
    main = g.nid
    for i in range(chunks):
        a = g.rng.uniform(0, math.tau)
        g.blob(15.5 + math.cos(a) * size * 0.75, 17 + math.sin(a) * size * 0.6, size * 0.5, rock, rlv - 0.3, n=7, jag=0.25, noise=0.75, part=main if i else None)
    px.shrink_to_fit(g.p)
    m = g.p.mask.copy()
    for _ in range(flecks):
        for _try in range(30):
            x, y = g.rng.randint(5, 26), g.rng.randint(5, 26)
            if m[y - 1:y + 2, x - 1:x + 2].all():
                break
        if crystal:
            g.poly([(x, y - 2), (x + 1, y), (x, y + 1), (x - 1, y)], mineral, mlv)
        else:
            sh = g.rng.choice([[(0, 0), (1, 0), (0, 1)], [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 0), (1, 0), (2, 0), (1, 1)], [(0, 0), (0, 1), (1, 1)]])
            g.nid += 1
            for dx, dy in sh:
                if m[y + dy, x + dx]:
                    g.dot(x + dx, y + dy, mineral, mlv, part=g.nid, lock=False)
            g.dot(x, y, mineral, mlv + 1.5, part=g.nid, lock=True)
    return g.p


def crystals(seed, ramp, base='stone', glow=None, n=3):
    g = G(seed)
    g.blob(16, 24, 8.5, base, 2.6, n=8, jag=0.15, noise=0.6)
    specs = [(16, 25, 0.0, 15, 3.6), (10, 25, -0.45, 10, 3.0), (22, 25, 0.5, 11, 3.0)][:n]
    for cx, cy, tilt, h, w in specs:
        top = (cx + math.sin(tilt) * h, cy - math.cos(tilt) * h)
        nx, ny = math.cos(tilt) * w, math.sin(tilt) * w
        body = [(cx - nx, cy - ny), (cx + nx, cy + ny), (top[0] + nx * 0.9 + math.sin(tilt) * -3, top[1] + ny * 0.9 + 3),
                top, (top[0] - nx * 0.9 + math.sin(tilt) * -3, top[1] - ny * 0.9 + 3)]
        pid = g.poly(body, ramp, 3.4)
        # the lit facet: left half a tone up, a bright edge
        g.poly([(cx - nx, cy - ny), (cx, cy), top, (top[0] - nx * 0.9 + math.sin(tilt) * -3, top[1] - ny * 0.9 + 3)], ramp, 4.4, part=pid)
        g.line([(cx, cy - 1), top], ramp, 5.2, part=pid)
        if glow:
            g.dot(int(cx), int(cy - h * 0.45), glow, 4, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def ingot(ramp, top=4.6, front=3.0, side=2.0):
    g = G(7)
    pid = g.poly([(4, 17), (17, 10), (28, 15), (15, 22)], ramp, top, flat=True)
    g.poly([(4, 17), (15, 22), (15, 27), (4, 22)], ramp, front, part=pid, flat=True)
    g.poly([(15, 22), (28, 15), (28, 20), (15, 27)], ramp, side, part=pid, flat=True)
    g.line([(5, 17), (14, 21)], ramp, top + 1.2, part=pid)
    g.line([(16, 11), (26, 15)], ramp, top + 0.6, part=pid)
    for x, y in ((8, 16), (9, 16), (18, 12)):
        g.dot(x, y, ramp, 6, part=pid)
    # a stamped mark on the top face
    g.line([(14, 15), (18, 17)], ramp, top - 1.4, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def vial(liquid, lvl=3.0, cork='fur', glow=False, fill=0.62, tilt=0.38):
    """a stoppered test tube, tilted, liquid to `fill`, a glass glint down its lit side"""
    g = G(3)
    ca, sa = math.cos(tilt), math.sin(tilt)
    def at(u, v):    # u across, v along (0 bottom .. 1 top); the tube's axis from (19, 27) up-left
        L = 22
        return (19 - sa * v * L + ca * u, 27 - ca * v * L - sa * u)
    w = 4.2
    glass = [at(-w, 0.12), at(-w, 0.86), at(w, 0.86), at(w, 0.12), at(w * 0.7, 0.03), at(0, 0.0), at(-w * 0.7, 0.03)]
    gp = g.poly(glass, 'sky', 3.6)
    liq = [at(-w + 1, 0.12), at(-w + 1, fill), at(w - 1, fill), at(w - 1, 0.12), at(w * 0.6, 0.05), at(0, 0.03), at(-w * 0.6, 0.05)]
    g.poly(liq, liquid, lvl, flat=glow)
    g.line([at(-w + 1, fill), at(w - 1, fill)], liquid, lvl + 1.4, part=g.nid)       # the meniscus
    g.poly([at(-w - 1, 0.86), at(-w - 1, 1.02), at(w + 1, 1.02), at(w + 1, 0.86)], cork, 3.0)  # the cork
    g.line([at(-w - 1, 0.94), at(w + 1, 0.94)], cork, 1.6, part=g.nid)
    g.line([at(-w + 1.6, 0.18), at(-w + 1.6, 0.8)], 'snow', 5, part=gp)               # the glint
    px.shrink_to_fit(g.p)
    return g.p


def flask(liquid, lvl=3.0, cork='fur', glow=False):
    """a round-bottomed flask with a neck (Minecraft-potion read)"""
    g = G(5)
    gp = g.ell(16, 20, 9.5, 8.5, 'sky', 3.4)
    g.poly([(13, 4), (19, 4), (19, 13), (13, 13)], 'sky', 3.6, part=gp)
    g.ell(16, 21.5, 7.5, 6, liquid, lvl, flat=glow)
    g.line([(10, 17), (22, 17)], liquid, lvl + 1.3, part=g.nid)
    g.poly([(12, 2), (20, 2), (20, 5), (12, 5)], cork, 3.0)
    g.line([(11, 6), (21, 6)], 'sky', 4.6, part=gp)
    g.line([(10, 18), (10, 22)], 'snow', 5, part=gp)
    g.dot(11, 16, 'snow', 5, part=gp)
    px.shrink_to_fit(g.p)
    return g.p


# ------------------------------------------------------------------ food
def berries(ramp, leaf='moss', n=6, seed=4):
    g = G(seed)
    g.line([(16, 3), (15, 10)], 'olive', 2.6, w=2)
    g.poly([(16, 6), (23, 3), (25, 6), (19, 9)], leaf, 3.4)
    g.line([(17, 7), (23, 5)], leaf, 4.6, part=g.nid)
    spots = [(11, 14), (19, 13), (15, 19), (8, 21), (22, 20), (14, 25), (20, 26), (9, 27)][:n + 1]
    for x, y in spots:
        g.ell(x, y, 4.2, 4.2, ramp, 3.2)
        g.dot(x - 2, y - 2, ramp, 5, part=g.nid)
    px.shrink_to_fit(g.p)
    return g.p


def fruit(ramp, seed=2):
    g = G(seed)
    g.ell(16, 18, 11, 10.5, ramp, 3.2)
    g.line([(16, 8), (17, 3)], 'fur', 2.5, w=2)
    g.poly([(18, 6), (25, 2), (27, 5), (21, 8)], 'moss', 3.5)
    g.line([(19, 6), (25, 4)], 'moss', 4.8, part=g.nid)
    g.ell(10, 14, 2, 2.6, ramp, 5.0, part=1)
    g.dot(9, 13, 'straw', 5, part=1)
    px.shrink_to_fit(g.p)
    return g.p


def egg(ramp='bone', spots='fur'):
    g = G(6)
    pid = g.poly([(16, 3), (22, 6), (26, 14), (26, 21), (22, 27), (16, 29), (10, 27), (6, 21), (6, 14), (10, 6)], ramp, 3.3)
    rng = random.Random(9)
    for _ in range(9):
        x, y = rng.randint(9, 23), rng.randint(8, 26)
        g.dot(x, y, spots, 2.4, part=pid)
        if rng.random() < 0.5:
            g.dot(x + 1, y, spots, 3, part=pid)
    g.dot(11, 9, ramp, 5, part=pid)
    g.dot(10, 10, ramp, 5, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def mushroom(cap='rust', gills='bone'):
    g = G(8)
    g.poly([(12, 18), (20, 18), (21, 28), (11, 28)], 'bone', 3.6)
    g.line([(13, 19), (13, 27)], 'bone', 5, part=g.nid)
    g.poly([(3, 17), (7, 9), (12, 5), (20, 5), (25, 9), (29, 17), (24, 19), (8, 19)], cap, 3.4, noise=0.4)
    capid = g.nid
    g.line([(8, 19), (24, 19)], gills, 2.2)
    for x, y in ((10, 10), (11, 10), (19, 8), (24, 13), (15, 13), (16, 13), (7, 14)):
        g.dot(x, y, 'bone', 5, part=capid)
    px.shrink_to_fit(g.p)
    return g.p


def meat():
    g = G(10)
    g.line([(17, 18), (27, 27)], 'bone', 4.2, w=4)
    g.ell(27, 28, 2.5, 2.5, 'bone', 4.5, part=g.nid)
    g.ell(29, 26, 2.2, 2.2, 'bone', 4.5, part=g.nid)
    g.blob(13, 13, 10.5, 'flesh', 3.4, n=11, jag=0.1, noise=0.5)
    pid = g.nid
    g.ell(12, 12, 6.5, 5.5, 'flesh', 4.4, part=pid)
    for x, y in ((9, 9), (10, 9), (15, 8), (8, 14), (17, 15), (13, 17)):
        g.dot(x, y, 'coral', 5, part=pid)
    g.line([(5, 18), (12, 22), (19, 20)], 'plum', 2.2, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def tuber():
    g = G(11)
    g.blob(16, 17, 11, 'soil', 4.0, n=9, jag=0.2, noise=0.5)
    pid = g.nid
    for x, y in ((11, 12), (19, 15), (14, 21), (22, 22), (9, 19)):
        g.dot(x, y, 'soil', 2, part=pid)
        g.dot(x + 1, y + 1, 'soil', 5, part=pid)
    g.line([(24, 8), (27, 4)], 'moss', 3.5, w=2)
    g.line([(25, 7), (29, 7)], 'moss', 4.2)
    px.shrink_to_fit(g.p)
    return g.p


# ------------------------------------------------------------------ the things with no 3D form yet
def sack(ramp='sand', mark=None, mark_ramp='moss', tie='fur'):
    g = G(31)
    pid = g.poly([(9, 9), (23, 9), (27, 16), (28, 24), (25, 29), (7, 29), (4, 24), (5, 16)], ramp, 3.2, noise=0.6)
    g.poly([(11, 4), (21, 4), (19, 9), (13, 9)], ramp, 3.6, part=pid, noise=0.5)
    g.line([(11, 9), (21, 9)], tie, 3.2, w=2)
    g.line([(8, 15), (10, 26)], ramp, 2.2, part=pid)
    g.line([(23, 14), (24, 26)], ramp, 2.2, part=pid)
    if mark == 'leaf':
        g.poly([(13, 22), (16, 15), (20, 18), (18, 23)], mark_ramp, 3.4, flat=True)
        g.line([(13, 23), (18, 18)], mark_ramp, 1.6, part=g.nid)
    elif mark == 'grain':
        for x, y in ((12, 18), (15, 16), (18, 19), (14, 22), (19, 23)):
            g.ell(x, y, 1.2, 1.6, mark_ramp, 4.4, part=99)
    px.shrink_to_fit(g.p)
    return g.p


def bale():
    g = G(32)
    pid = g.poly([(4, 13), (17, 7), (29, 12), (29, 22), (16, 28), (4, 22)], 'straw', 3.0, noise=0.9)
    g.poly([(4, 13), (17, 7), (29, 12), (16, 18)], 'straw', 4.2, part=pid, noise=0.9)
    for x0 in (9, 21):
        g.line([(x0, 10 + (x0 - 9) // 4), (x0, 25 - (x0 - 9) // 4)], 'fur', 2.4)
    for i in range(10):
        x = g.rng.randint(5, 28); y = g.rng.randint(9, 25)
        if g.p.mask[y, x]:
            g.dot(x, y, 'ochre', 2.4, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def grass_bundle():
    g = G(33)
    for i, x in enumerate(range(8, 25, 2)):
        tip = (x + g.rng.randint(-4, 4), g.rng.randint(2, 6))
        g.line([(16, 27), (x, 16), tip], 'moss', 3.2 + (i % 3) * 0.6, w=2)
    g.line([(12, 22), (20, 22)], 'fur', 3.0, w=3)
    px.shrink_to_fit(g.p)
    return g.p


def ink_pot():
    g = G(34)
    pid = g.poly([(7, 14), (25, 14), (27, 18), (27, 27), (5, 27), (5, 18)], 'slate', 2.6)
    g.poly([(11, 9), (21, 9), (21, 14), (11, 14)], 'slate', 3.0, part=pid)
    g.poly([(10, 6), (22, 6), (22, 9), (10, 9)], 'fur', 3.2)
    g.poly([(9, 19), (23, 19), (23, 24), (9, 24)], 'paper', 4.0, flat=True)
    g.line([(11, 21), (20, 21)], 'ink', 1.6, part=g.nid)
    g.line([(7, 17), (7, 25)], 'sky', 4.6, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def oil_can():
    g = G(35)
    pid = g.poly([(6, 9), (22, 9), (22, 29), (6, 29)], 'stampRed', 2.4)
    g.poly([(6, 9), (22, 9), (19, 5), (9, 5)], 'stampRed', 3.2, part=pid)
    g.line([(20, 7), (28, 2)], 'steel', 3.6, w=2)
    g.poly([(8, 3), (13, 3), (13, 6), (8, 6)], 'steel', 3.0)
    g.poly([(8, 15), (20, 15), (20, 23), (8, 23)], 'ochre', 4.4, flat=True)
    g.ell(14, 19, 2.2, 2.2, 'basalt', 2, part=g.nid)
    for y in (12, 26):
        g.line([(6, y), (22, y)], 'stampRed', 1.5, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def paper_stack():
    g = G(36)
    for i, dy in enumerate((6, 3, 0)):
        pid = g.poly([(4, 16 + dy), (18, 9 + dy), (28, 14 + dy), (14, 21 + dy)], 'paper', 3.2 + i * 0.7)
        g.line([(14, 21 + dy), (28, 14 + dy)], 'paper', 1.6 + i * 0.4, part=pid)
    for k in range(4):
        g.line([(9 + k * 2, 15 - k + 0), (20 + k * 2, 20 - k - 6)], 'ink', 2, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def puff():
    g = G(37)
    pid = None
    for x, y, r in ((12, 20, 7), (20, 18, 7.5), (16, 12, 7), (24, 24, 5), (8, 25, 4.5)):
        pid = g.ell(x, y, r, r * 0.9, 'snow', 3.6, part=pid if pid else None)
    px.shrink_to_fit(g.p)
    return g.p


def skein():
    g = G(38)
    pid = g.ell(16, 17, 12, 10, 'bone', 3.6, noise=0.7)
    for k in range(-3, 4):
        g.line([(9 + k * 2, 8), (14 + k * 2, 27)], 'bone', 2.4, part=pid)
    g.line([(20, 7), (27, 3)], 'bone', 3, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def engine():
    g = G(39)
    pid = g.poly([(5, 12), (21, 12), (21, 26), (5, 26)], 'olive', 2.8)
    g.poly([(5, 12), (21, 12), (24, 9), (8, 9)], 'olive', 4.0, part=pid)
    g.poly([(21, 12), (24, 9), (24, 23), (21, 26)], 'olive', 1.8, part=pid)
    for y in range(14, 25, 3):
        g.line([(6, y), (20, y)], 'steel', 2.2)
    g.ell(25, 20, 5, 6, 'steel', 3.0)
    g.ell(25, 20, 1.5, 1.5, 'basalt', 2, part=g.nid)
    g.line([(10, 8), (11, 3)], 'rust', 3.4, w=2)
    g.dot(11, 2, 'basalt', 2)
    px.shrink_to_fit(g.p)
    return g.p


def chip(core='glowTeal', size=9, pins=4, crown=False):
    g = G(40)
    c = 16
    pid = g.poly([(c - size, c - size + 2), (c + size, c - size + 2), (c + size, c + size + 2), (c - size, c + size + 2)], 'basalt', 2.6)
    for i in range(pins):
        t = c - size + 2 + (2 * size) * (i + 0.5) / pins
        for (x0, y0, x1, y1) in ((c - size - 3, t, c - size, t), (c + size, t, c + size + 3, t), (t - 2, c - size - 1, t - 2, c - size + 2), (t - 2, c + size + 2, t - 2, c + size + 5)):
            g.line([(x0, y0), (x1, y1)], 'gold', 4, part=90)
    g.poly([(c - 4, c - 2), (c + 4, c - 2), (c + 4, c + 6), (c - 4, c + 6)], core, 3, flat=True)
    g.line([(c - size + 1, c - size + 3), (c + size - 1, c - size + 3)], 'basalt', 4.5, part=pid)
    px.shrink_to_fit(g.p)
    return g.p


def lattice():
    g = G(41)
    nodes = [(7, 8), (16, 5), (25, 9), (6, 17), (16, 15), (26, 18), (9, 26), (18, 26), (26, 26)]
    for a, b in ((0, 1), (1, 2), (0, 3), (1, 4), (2, 5), (3, 4), (4, 5), (3, 6), (4, 7), (5, 8), (6, 7), (7, 8), (0, 4), (4, 8)):
        g.line([nodes[a], nodes[b]], 'copper', 3.4, part=1)
    for x, y in nodes:
        g.ell(x, y, 1.6, 1.6, 'glowTeal', 3.5, part=2, flat=True)
    px.shrink_to_fit(g.p)
    return g.p


def crown():
    g = G(42)
    pid = g.ell(16, 21, 12.5, 6.5, 'steel', 3.4)
    g.ell(16, 20, 8.5, 3.5, 'basalt', 1.4, part=50)
    for i, x in enumerate((6, 11, 16, 21, 26)):
        h = 9 if i % 2 == 0 else 6
        g.poly([(x - 2, 19), (x + 2, 19), (x, 19 - h)], 'steel', 4, part=pid)
        g.ell(x, 19 - h + 1, 1.4, 1.4, 'glowTeal', 3.6, part=60, flat=True)
    g.line([(5, 23), (27, 23)], 'brass', 4, part=70)
    px.shrink_to_fit(g.p)
    return g.p


# ------------------------------------------------------------------ the table
GEN = {
    'item:ore': lambda: lump(11, 'iron', 'rust', 6, rlv=3.0, mlv=3.6),
    'item:copper_ore': lambda: lump(12, 'stone', 'copper', 6, mlv=3.8),
    'item:gold_ore': lambda: lump(13, 'stone', 'gold', 6, mlv=4.0),
    'item:coal': lambda: lump(14, 'basalt', 'slate', 4, rlv=2.4, mlv=3.6),
    'item:sulphur': lambda: lump(15, 'straw', 'ochre', 5, rlv=3.4, mlv=5, crystal=True),
    'item:gravium': lambda: lump(16, 'basalt', 'amethyst', 6, rlv=3.0, mlv=4.4, crystal=True),
    'item:malachite': lambda: lump(17, 'malachite', 'malachite', 5, rlv=2.6, mlv=5),
    'item:saltpetre': lambda: lump(18, 'sand', 'snow', 6, rlv=2.8, mlv=4),
    'item:crushed_ore': lambda: lump(19, 'iron', 'rust', 4, size=9, chunks=3),
    'item:crystal': lambda: crystals(21, 'quartz'),
    'item:lumen_crystal': lambda: crystals(22, 'glowTeal', glow='glowTeal'),
    'item:amethyst': lambda: crystals(23, 'amethyst'),
    'item:ruby': lambda: crystals(24, 'ruby', n=2),
    'item:iron_ingot': lambda: ingot('iron'),
    'item:copper_ingot': lambda: ingot('copper'),
    'item:steel_ingot': lambda: ingot('steel'),
    'item:gold_ingot': lambda: ingot('gold'),
    'item:blood_sample': lambda: vial('blood', 3.2),
    'item:gene_vial': lambda: vial('glowTeal', 2.6, cork='steel', glow=True),
    'item:tissue_sample': lambda: vial('flesh', 3.6, cork='steel', fill=0.5),
    'item:reagent': lambda: flask('amethyst', 3.4),
    'item:acid': lambda: flask('ichor', 4.0, cork='clay'),
    'item:venom_gland': lambda: flask('malachite', 4.0, cork='bone'),
    'item:berries': lambda: berries('violet'),
    'item:fruit': lambda: fruit('coral'),
    'item:egg': lambda: egg(),
    'item:mushroom': lambda: mushroom(),
    'item:meat': lambda: meat(),
    'item:tuber': lambda: tuber(),
    'item:fertilizer': lambda: sack('sand', 'leaf'),
    'item:feed': lambda: sack('fur', 'grain', 'straw'),
    'item:fodder': lambda: bale(),
    'item:grass': lambda: grass_bundle(),
    'item:ink': lambda: ink_pot(),
    'item:oil': lambda: oil_can(),
    'item:paper': lambda: paper_stack(),
    'item:steam': lambda: puff(),
    'item:wool': lambda: skein(),
    'item:burner_engine': lambda: engine(),
    'item:cortex_chip': lambda: chip(),
    'item:neural_tab': lambda: chip('glowAmber', size=6, pins=3),
    'item:cortex_lattice': lambda: lattice(),
    'item:mind_crown': lambda: crown(),
}
