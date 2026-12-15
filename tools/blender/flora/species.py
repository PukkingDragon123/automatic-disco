"""The planet's plant families, built in Blender with the flora kit (flib.py). One builder per family (the game's plant
archetypes, src/world/plantArt.ts Arch): each makes its own drawings into one atlas and three variants at three LODs
(0 full, 1 light, 2 low: the same silhouette with fewer cards, sides and limbs).

Every family has its own silhouette: domed broadleaf crowns on forked trunks, flat-topped umbrella trees, ringed palms
with arching fronds and seed pods, weepers whose hanging strands glow at night, flowering shrubs, alien ferns with
glowing fiddleheads, coiled fiddle stalks, reeds with seed heads, bunchgrass, torch spikes, succulent rosettes,
branching coral with glowing polyps, mushroom clusters with glowing gills, lantern bulbs, ribbed barrel cacti,
crystal blooms and stalked eye flowers.
"""
from __future__ import annotations

import math

import numpy as np

from flib import (crozier, TAU, BARK, LEAF, PETAL, SOLID, STEM, CRYSTAL, LUM, R_BARK, R_LEAF, R_LEAF2, R_ACC, R_GLOW, R_STEM,
                  R_PALE, R_ACC2, Atlas, Canvas, Family, G, Rng, card, clump, fib_sphere, grow, lathe, limb_mesh, nrm,
                  paint_bark, paint_cap, paint_cluster, paint_frond, paint_gills, paint_leaf, paint_strips, perp, ribbon,
                  root_flare, rot, spline, tube, v3)

LODS = (0, 1, 2)


def trunk_col(t, p):
    """trunk light: darker at the foot (soil and shade)"""
    return 0.6 + 0.4 * min(1.0, max(0.0, p[1]) / 1.3)


# ================================================================================================ trees
def broadleaf(seed=11):
    r0 = Rng(seed)
    a = Atlas(128)
    a.add('bark', paint_bark(40, 96, 'smooth', r0, base=3))
    a.add('bark2', paint_bark(40, 96, 'plates', r0, base=3))
    for k in range(3):
        a.add('leaf%d' % k, paint_cluster(26, 26, 'oval', Rng(seed * 7 + k), size=(0.42, 0.2), berries=1 if k == 2 else 0))
    a.pack()
    fam = Family('broadleaf', a, 'forked trunk on buttress roots, domed crown of leaf clumps')
    for v in range(3):
        H = [4.2, 3.8, 4.6][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            bk = ['bark', 'bark2', 'bark'][v]
            limbs, tips = [], []
            o = dict(seg=4, bend=0.16, up=0.14, spread=0.6, kids=(2, 3), ratio=0.72, taper=0.7, end=0.66, side=1, side_from=0.55)
            trunk_len = H * 0.4
            grow(r, (0, 0, 0), (r.r(-0.08, 0.08), 1, r.r(-0.08, 0.08)), trunk_len, 0.17, 0, 2, o, limbs, tips)
            limb_mesh(g, limbs, a.rect(bk), (40, 96), [(8, 6, 4), (6, 5, 3), (5, 4, 0)][lod], 2, col=trunk_col)
            if lod < 2:
                root_flare(g, a.rect(bk), (40, 96), 0.19, 5 if lod == 0 else 4, Rng(seed + v), sides=5 if lod == 0 else 4, col=trunk_col, reach=0.42)
            # crown: a clump at every twig tip, sized so the crown closes into a dome
            top = max(t[0][1] for t in tips)
            n_cards, size = [(18, 0.38), (11, 0.48), (6, 0.66)][lod]
            rl = Rng(seed * 31 + v)
            leafs = [a.rect('leaf%d' % k) for k in range(3)]
            cs = []
            for (p, d, dep, lb) in tips:
                hk = (p[1] / top)
                rad = (0.78 * (0.8 + 0.3 * hk), 0.6, 0.78 * (0.8 + 0.3 * hk))
                cs.append((p + d * 0.2 + v3(0, 0.15, 0), rad))
            # the crown's heart: one clump over the forks so the dome closes
            ctr = sum((c for c, _ in cs), v3(0, 0, 0)) / len(cs)
            cs.append((v3(ctr[0] * 0.5, top + 0.05, ctr[2] * 0.5), (0.95, 0.62, 0.95)))
            for (c, rad) in cs:
                clump(g, c, rad, n_cards, size, leafs, rl, branch=0.9, shade=(0.42, 1.0), core=0.3)
                if lod == 0:
                    g.anchors.append(tuple(c - v3(0, rad[1] * 0.7, 0)))
            fam.add(g, v, lod)
    return fam


def umbrella(seed=23):
    r0 = Rng(seed)
    a = Atlas(128)
    a.add('bark', paint_bark(40, 96, 'fibre', r0, base=3))
    for k in range(3):
        c = Canvas(28, 20)
        rr = Rng(seed * 5 + k)
        # a flat spray of tiny paired leaflets on fine twigs, seen from above
        for j in range(5):
            bx, by = rr.r(4, 24), rr.r(4, 16)
            ang = rr.r(0, TAU)
            for s in range(6):
                t = s / 6
                x, y = bx + math.cos(ang) * t * 9, by + math.sin(ang) * t * 9
                for side in (-1, 1):
                    paint_leaf(c, x, y, ang + side * 1.2, 3.2, 1.2, 'lance', base=3 + (s % 2), role=R_LEAF if rr.chance(0.8) else R_LEAF2, rib=False)
            c.line(bx, by, bx + math.cos(ang) * 9, by + math.sin(ang) * 9, 2, R_STEM)
        a.add('leaf%d' % k, c)
    a.pack()
    fam = Family('umbrella', a, 'flat-topped tree: a straight bole, long spreading limbs, layered flat crowns')
    for v in range(3):
        H = [4.4, 4.0, 4.8][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            limbs, tips = [], []
            bole = H * 0.45
            # the bole
            o0 = dict(seg=3, bend=0.06, up=0.2, spread=0.0, kids=(0, 0))
            grow(r, (0, 0, 0), (0, 1, 0), bole, 0.15, 3, 3, o0, limbs, [])
            # spreading limbs from its top, each forking once into flat-ended twigs
            nl = 4 if v != 1 else 3
            o = dict(seg=4, bend=0.1, up=0.06, spread=0.5, kids=(2, 2), ratio=0.6, taper=0.7, end=0.6)
            base = v3(0, bole, 0)
            for k in range(nl):
                ang = k / nl * TAU + r.r(-0.3, 0.3)
                d = nrm(v3(math.cos(ang) * 0.9, 1.0, math.sin(ang) * 0.9))
                grow(r, base, d, H * 0.34, 0.1, 1, 2, o, limbs, tips)
            limb_mesh(g, limbs, a.rect('bark'), (40, 96), [(7, 6, 5, 4), (6, 5, 4, 0), (5, 4, 0, 0)][lod], 3, col=trunk_col)
            n_cards, size = [(20, 0.42), (12, 0.54), (6, 0.72)][lod]
            rl = Rng(seed * 31 + v)
            leafs = [a.rect('leaf%d' % k) for k in range(3)]
            ytop = max(t[0][1] for t in tips)
            for (p, d, dep, lb) in tips:
                c = v3(p[0] * 1.08, ytop * 0.96 + (p[1] - ytop) * 0.25 + 0.15, p[2] * 1.08)
                tube(g, [p, c - v3(0, 0.12, 0)], [0.035, 0.02], 4 if lod < 2 else 3, a.rect('bark'), (40, 96), BARK, (0.6, 0.8), col=0.8) if lod < 2 else None
                clump(g, c, (1.15, 0.24, 1.15), n_cards, size, leafs, rl, branch=0.85, up_bias=1.2, shade=(0.38, 1.0), flat=True, core=0.1, face_up=0.75)
                if lod == 0:
                    g.anchors.append(tuple(c - v3(0, 0.3, 0)))
            fam.add(g, v, lod)
    return fam


def palm(seed=37):
    r0 = Rng(seed)
    a = Atlas(128)
    a.add('bark', paint_bark(32, 96, 'rings', r0, base=3))
    a.add('frond', paint_frond(30, 96, Rng(seed + 1), leaflet='lance', pairs=17))
    a.add('frond2', paint_frond(30, 96, Rng(seed + 2), leaflet='strap', pairs=15))
    dead = paint_frond(30, 96, Rng(seed + 3), leaflet='lance', pairs=14, role=R_LEAF2, role2=R_LEAF2, base=2)
    a.add('dead', dead)
    pod = Canvas(16, 16)
    for y in range(16):
        for x in range(16):
            pod.put(x, y, 3 + (1 if x % 4 == 1 else 0) - (1 if x % 4 == 3 else 0) - (1 if y > 12 else 0), R_ACC)
    a.add('pod', pod)
    a.pack()
    fam = Family('palm', a, 'a leaning ringed trunk, a crown of arching pinnate fronds, a cluster of seed pods')
    for v in range(3):
        H = [4.2, 3.7, 4.7][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            lean = v3(r.r(-1, 1), 0, r.r(-1, 1))
            lean = nrm(lean) * (0.35 + 0.25 * v)
            top_y = H * 0.8
            ctrl = [v3(0, 0, 0), v3(0, top_y * 0.33, 0) + lean * 0.15, v3(0, top_y * 0.7, 0) + lean * 0.55, v3(0, top_y, 0) + lean]
            pts = spline(ctrl, [4, 3, 2][lod])
            n = len(pts)
            radii = [0.2 if i == 0 else 0.15 - 0.05 * i / (n - 1) for i in range(n)]
            radii[1] = max(radii[1], 0.16)
            tube(g, pts, radii, [8, 6, 5][lod], a.rect('bark'), (32, 96), BARK, (0, 0.3), col=trunk_col, cap=True)
            crown = pts[-1]
            nf = [11, 8, 6][lod]
            rf = Rng(seed * 33 + v)
            for k in range(nf):
                ang = k / nf * TAU + rf.r(-0.2, 0.2)
                d = v3(math.cos(ang), 0, math.sin(ang))
                up = rf.r(0.25, 0.85) if k % 3 else rf.r(0.6, 1.0)
                L = rf.r(1.7, 2.3) * H / 4.2
                # the rachis arcs up and out, then droops
                path = []
                seg = [7, 5, 3][lod]
                for i in range(seg + 1):
                    t = i / seg
                    path.append(crown + d * L * t * 0.95 + v3(0, L * (up * t - (0.9 + up * 0.4) * t * t), 0))
                side = nrm(np.cross(d, v3(0, 1, 0)))
                widths = [0.06 + 0.3 * math.sin(math.pi * min(1, t * 1.05)) ** 0.7 for t in [i / seg for i in range(seg + 1)]]
                ribbon(g, path, widths, [side] * len(path), a.rect('frond' if k % 2 else 'frond2'), kind=LEAF,
                       branch=(0.7, 1.0), fold=0.35, phase=rf.r(0, 1),
                       nfn=lambda p, t, cr=crown: nrm(nrm(v3(p) - cr + v3(0, 0.6, 0)) + v3(0, 0.8, 0)),
                       colfn=lambda p, t: 0.62 + 0.38 * t)
            # two old fronds hanging dead against the trunk
            if lod < 2:
                for k in range(2):
                    ang = rf.r(0, TAU)
                    d = v3(math.cos(ang), 0, math.sin(ang))
                    path = [crown - v3(0, 0.1, 0), crown + d * 0.35 - v3(0, 0.5, 0), crown + d * 0.42 - v3(0, 1.3, 0)]
                    ribbon(g, path, [0.05, 0.18, 0.12], [nrm(np.cross(d, v3(0, 1, 0)))] * 3, a.rect('dead'), kind=LEAF, branch=(0.6, 0.8), fold=0.6, colfn=lambda p, t: 0.6)
            # the seed pods hanging under the crown
            npod = [5, 3, 0][lod]
            for k in range(npod):
                ang = k / max(1, npod) * TAU + rf.r(0, 0.5)
                c = crown + v3(math.cos(ang) * 0.16, -0.18 - rf.r(0, 0.12), math.sin(ang) * 0.16)
                g.kind = SOLID
                g.pivot = tuple(c)
                lathe(g, [c + v3(0, 0.1, 0), c - v3(0, 0.2, 0)], [(0.0, 0.1), (0.07, 0.06), (0.09, -0.02), (0.07, -0.12), (0.0, -0.2)][::-1],
                      6, a.rect('pod'), kind=SOLID, branch=0.5, colfn=lambda p, t: 0.7 + 0.3 * t)
                if lod == 0:
                    g.anchors.append(tuple(c))
            g.pivot = (0, 0, 0)
            fam.add(g, v, lod)
    return fam


def weeper(seed=41):
    r0 = Rng(seed)
    a = Atlas(128)
    a.add('bark', paint_bark(40, 96, 'plates', r0, base=2))
    # hanging strands: a thread with small leaves along it, the lowest part glowing (role GLOW, drawn as its own strip)
    st = Canvas(10, 64)
    rr = Rng(seed + 3)
    for y in range(0, 64, 3):
        for side in (-1, 1):
            paint_leaf(st, 5, y + 1.5, math.pi / 2 + side * 0.9 + rr.r(-0.2, 0.2), 4.2, 1.5, 'lance', base=3 + (y // 3) % 2, role=R_LEAF if rr.chance(0.8) else R_LEAF2, rib=False)
    st.line(5, 0, 5, 63, 2, R_STEM)
    a.add('strand', st)
    gl = Canvas(10, 24)
    for y in range(0, 24, 3):
        for side in (-1, 1):
            paint_leaf(gl, 5, y + 1.5, math.pi / 2 + side * 0.9, 3.6, 1.4, 'drop', base=4, role=R_GLOW, rib=False, dark=2)
    gl.line(5, 0, 5, 23, 3, R_GLOW)
    a.add('glowtip', gl)
    for k in range(2):
        a.add('leaf%d' % k, paint_cluster(24, 24, 'lance', Rng(seed * 9 + k), size=(0.45, 0.14)))
    a.pack()
    fam = Family('weeper', a, 'arching limbs curtained in hanging strands whose tips glow at night')
    for v in range(3):
        H = [4.0, 3.6, 4.4][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            limbs, tips = [], []
            o = dict(seg=4, bend=0.12, up=-0.05, spread=0.85, kids=(2, 3), ratio=0.75, taper=0.7, end=0.6)
            grow(r, (0, 0, 0), (0, 1, 0), H * 0.5, 0.18, 0, 2, dict(o, up=0.3), limbs, tips)
            limb_mesh(g, limbs, a.rect('bark'), (40, 96), [(8, 6, 5), (6, 5, 4), (5, 4, 0)][lod], 2, col=trunk_col)
            if lod < 2:
                root_flare(g, a.rect('bark'), (40, 96), 0.18, 4, Rng(seed + v), sides=4, col=trunk_col)
            leafs = [a.rect('leaf0'), a.rect('leaf1')]
            rl = Rng(seed * 21 + v)
            n_str = [3, 2, 1][lod]
            for (p, d, dep, lb) in tips:
                clump(g, p + v3(0, 0.1, 0), (0.6, 0.34, 0.6), [7, 4, 3][lod], [0.36, 0.46, 0.6][lod], leafs, rl, branch=0.9, shade=(0.5, 1.0))
                # strands from points along the outer limb and its tip
                for k in range(n_str):
                    t = rl.r(0.35, 1.0)
                    i = min(len(lb.pts) - 2, int(t * (len(lb.pts) - 1)))
                    q = lb.pts[i] + (lb.pts[i + 1] - lb.pts[i]) * rl.r(0, 1) + v3(rl.r(-0.2, 0.2), 0, rl.r(-0.2, 0.2))
                    L = min(q[1] - 0.25, rl.r(1.4, 2.3))
                    if L < 0.4:
                        continue
                    face = nrm(v3(q[0], 0, q[2]) + v3(rl.r(-0.5, 0.5), 0, rl.r(-0.5, 0.5)))
                    side = nrm(np.cross(face, v3(0, 1, 0)))
                    seg = [4, 2, 1][lod]
                    path = [q - v3(0, L * 0.78 * i2 / seg, 0) + face * 0.05 * math.sin(i2 / seg * 2) for i2 in range(seg + 1)]
                    ph = rl.r(0, 1)
                    nf = lambda p, t, f=face: nrm(f + v3(0, 0.5, 0))
                    ribbon(g, path, [0.09] * len(path), [side] * len(path), a.rect('strand'), kind=LEAF, branch=(0.9, 1.0), flut=(0.3, 1.0), phase=ph, nfn=nf, colfn=lambda p, t: 0.85 - 0.3 * t)
                    tail = [path[-1], path[-1] - v3(0, L * 0.22, 0)]
                    ribbon(g, tail, [0.075, 0.05], [side] * 2, a.rect('glowtip'), kind=LUM, branch=(1.0, 1.0), flut=(1.0, 1.0), phase=ph, nfn=nf)
            fam.add(g, v, lod)
    return fam


# ================================================================================================ shrubs and herbs
def shrub(seed=53):
    r0 = Rng(seed)
    a = Atlas(128)
    a.add('bark', paint_bark(24, 64, 'smooth', r0, base=2))
    for k in range(3):
        a.add('leaf%d' % k, paint_cluster(22, 22, 'round' if k else 'oval', Rng(seed * 3 + k), size=(0.36, 0.22),
                                          flowers=2 if k == 1 else 0))
    # a flower head: petals round a dark eye (PETAL cards open by day, close at night)
    fl = Canvas(14, 14)
    rr = Rng(seed + 9)
    for k in range(6):
        ang = k / 6 * TAU
        paint_leaf(fl, 7, 7, ang, 6.4, 2.4, 'drop', base=4, role=R_ACC, rib=False, dark=2)
    for (dx, dy, s) in ((0, 0, 5), (1, 0, 4), (0, 1, 3), (1, 1, 2)):
        fl.put(6 + dx, 6 + dy, s, R_ACC2)
    a.add('flower', fl)
    a.pack()
    fam = Family('shrub', a, 'a flowering shrub: woody stems fanning from the root, a mound of leaf clumps, flower heads')
    for v in range(3):
        H = [1.4, 1.1, 1.7][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            ns = [5, 4, 6][v]
            leafs = [a.rect('leaf%d' % k) for k in range(3)]
            rl = Rng(seed * 17 + v)
            cents = []
            for k in range(ns):
                ang = k / ns * TAU + r.r(-0.3, 0.3)
                out = r.r(0.25, 0.5) * H
                top = v3(math.cos(ang) * out, H * r.r(0.5, 0.72), math.sin(ang) * out)
                pts = spline([v3(math.cos(ang) * 0.04, 0, math.sin(ang) * 0.04), top * 0.45 + v3(0, 0.08, 0), top], 2 if lod < 2 else 1)
                if lod < 2:
                    tube(g, pts, [0.045] + [0.035] * (len(pts) - 2) + [0.02], [5, 4, 3][lod], a.rect('bark'), (24, 64), BARK, (0.1, 0.7), col=trunk_col)
                cents.append(top)
            cents.append(v3(0, H * 0.78, 0))
            n_cards, size = [(10, 0.3), (7, 0.38), (4, 0.5)][lod]
            for c in cents:
                rad = (0.42 * H / 1.4, 0.36 * H / 1.4, 0.42 * H / 1.4)
                clump(g, c, rad, n_cards, size, leafs, rl, branch=0.8, shade=(0.48, 1.0))
                if lod == 0:
                    g.anchors.append(tuple(c - v3(0, rad[1] * 0.5, 0)))
            # flower heads on the crown's top, facing up and out
            nfl = [9, 6, 3][lod]
            for k in range(nfl):
                c = rl.pick(cents)
                u = fib_sphere(12, rl)[rl.i(0, 5)]
                p = c + u * 0.36 * H / 1.4 + v3(0, 0.06, 0)
                n0 = nrm(u + v3(0, 1.2, 0))
                rt = perp(n0) * 0.11
                upv = nrm(np.cross(n0, rt)) * 0.11
                card(g, p, rt, upv, a.rect('flower'), kind=PETAL, pivot=tuple(p), flut=(0.6, 0.8), branch=0.9, nfn=lambda q, n0=n0: n0, colfn=lambda q: 1.0)
            fam.add(g, v, lod)
    return fam


def fern(seed=61):
    a = Atlas(128)
    a.add('frond', paint_frond(26, 80, Rng(seed), leaflet='lance', pairs=16, curl=0.08))
    a.add('frond2', paint_frond(26, 80, Rng(seed + 1), leaflet='oval', pairs=14))
    a.add('dead', paint_frond(26, 64, Rng(seed + 2), leaflet='lance', pairs=12, role=R_LEAF2, role2=R_LEAF2, base=2))
    a.add('coil', paint_bark(16, 32, 'stem', Rng(seed + 3), role=R_STEM, base=3))
    gl = Canvas(8, 8)
    gl.fill(4, R_GLOW)
    for i in range(8):
        gl.put(i, 0, 5, R_GLOW)
        gl.put(i, 7, 3, R_GLOW)
    a.add('glow', gl)
    a.pack()
    fam = Family('fern', a, 'a crown of arching fronds round young fiddleheads that glow at night')
    for v in range(3):
        H = [1.1, 0.9, 1.35][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            nf = [[10, 8, 12][v], 7, 5][lod]
            for k in range(nf):
                ang = k / nf * TAU + r.r(-0.25, 0.25)
                d = v3(math.cos(ang), 0, math.sin(ang))
                up = r.r(1.2, 1.9)
                L = H * r.r(0.95, 1.25)
                seg = [6, 4, 3][lod]
                path = [v3(0, 0.04, 0) + d * L * t * 0.8 + v3(0, L * (up * t - (up * 0.82) * t * t), 0) for t in [i / seg for i in range(seg + 1)]]
                side = nrm(np.cross(d, v3(0, 1, 0)))
                widths = [0.03 + 0.15 * math.sin(math.pi * min(1, 0.1 + t)) ** 0.8 * H for t in [i / seg for i in range(seg + 1)]]
                ribbon(g, path, widths, [side] * len(path), a.rect('frond' if k % 2 else 'frond2'), kind=LEAF, branch=(0.3, 1.0),
                       fold=0.3, phase=r.r(0, 1), nfn=lambda p, t, d=d: nrm(d * 0.5 + v3(0, 1, 0)), colfn=lambda p, t: 0.55 + 0.45 * t)
            if lod < 2:
                for k in range(2):
                    ang = r.r(0, TAU)
                    d = v3(math.cos(ang), 0, math.sin(ang))
                    path = [v3(0, 0.03, 0), d * 0.3 * H + v3(0, 0.12, 0), d * 0.62 * H + v3(0, 0.02, 0)]
                    ribbon(g, path, [0.03, 0.1, 0.06], [nrm(np.cross(d, v3(0, 1, 0)))] * 3, a.rect('dead'), kind=LEAF, branch=(0.2, 0.5), colfn=lambda p, t: 0.55)
            # young fiddleheads in the middle: an upright stalk ending in a coil, its heart glowing at night
            nfh = [3, 2, 1][lod]
            for k in range(nfh):
                ang = k / nfh * TAU + r.r(0, 1)
                d = v3(math.cos(ang), 0, math.sin(ang))
                h = H * r.r(0.45, 0.65)
                pts = [v3(0, 0, 0) + d * 0.02, d * 0.05 + v3(0, h * 0.5, 0), d * 0.1 + v3(0, h, 0)]
                c0 = d * 0.1 + v3(0, h, 0)
                R0 = 0.06 * H
                nseg = [10, 6, 4][lod]
                coil = [c0] + crozier(c0, d, R0, turns=0.9, n=nseg)
                path = pts + coil[1:]
                radii = [0.018 * H] * len(pts) + [0.018 * H * (1 - 0.5 * i / nseg) for i in range(1, nseg + 1)]
                tube(g, path, radii, [5, 4, 3][lod], a.rect('coil'), (16, 32), STEM, (0.3, 0.8), cap=True, col=0.9)
                cc = coil[nseg // 2]
                g.kind = LUM
                lathe(g, [cc - d * 0.0 - v3(0, 0.025, 0), cc + v3(0, 0.03, 0)], [(0.0, -0.02), (0.022 * H * 1.4, 0.0), (0.0, 0.04)], 4, a.rect('glow'), kind=LUM, branch=0.8)
            fam.add(g, v, lod)
    return fam


def fiddle(seed=67):
    a = Atlas(128)
    a.add('stem', paint_bark(16, 48, 'stem', Rng(seed), role=R_STEM, base=3))
    fr = paint_frond(18, 48, Rng(seed + 1), leaflet='oval', pairs=9)
    a.add('frond', fr)
    gl = Canvas(16, 16)
    for y in range(16):
        for x in range(16):
            gl.put(x, y, 3 + (1 if (x + y // 2) % 4 == 0 else 0), R_GLOW)
    a.add('glow', gl)
    a.pack()
    fam = Family('fiddle', a, 'tall question-mark stalks ending in tight coils, a few leaflets unfurling')
    for v in range(3):
        H = [1.15, 0.95, 1.4][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            n = [4, 3, 5][v] if lod < 2 else 3
            for k in range(n):
                ang = k / n * TAU + r.r(-0.3, 0.3)
                d = v3(math.cos(ang), 0, math.sin(ang))
                h = H * r.r(0.7, 0.95)
                lean = r.r(0.12, 0.3) * H
                stalk = spline([d * 0.03, d * lean * 0.3 + v3(0, h * 0.5, 0), d * lean + v3(0, h * 0.88, 0)], [3, 2, 1][lod])
                R0 = 0.1 * H * r.r(0.85, 1.1)
                nseg = [9, 6, 4][lod]
                coil = crozier(stalk[-1], d, R0, turns=0.95, n=nseg)
                path = stalk + coil
                rad0 = 0.034 * H
                radii = [rad0 * (1 - 0.25 * i / len(stalk)) for i in range(len(stalk))] + [rad0 * 0.75 * (1 - 0.6 * i / nseg) for i in range(1, nseg + 1)]
                tube(g, path, radii, [5, 4, 3][lod], a.rect('stem'), (16, 48), STEM, (0.2, 0.9), col=lambda t, p: 0.65 + 0.35 * t)
                # the coil's heart glows at night
                cc = coil[int(nseg * 0.8)]
                lathe(g, [cc - v3(0, 0.03, 0), cc + v3(0, 0.03, 0)], [(0.0, -0.03), (rad0 * 1.3, 0.0), (0.0, 0.03)], 5, a.rect('glow'), kind=LUM, branch=0.9)
                # two half-unfurled leaflet sprays below the coil
                if lod < 2:
                    for s in (-1, 1):
                        q = stalk[-2]
                        side = nrm(np.cross(d, v3(0, 1, 0))) * s
                        path2 = [q, q + side * 0.12 * H + v3(0, 0.05, 0), q + side * 0.22 * H - v3(0, 0.03, 0)]
                        ribbon(g, path2, [0.02, 0.05 * H, 0.03], [nrm(np.cross(side, v3(0, 1, 0)))] * 3, a.rect('frond'), kind=LEAF, branch=(0.6, 0.9), fold=0.4)
            fam.add(g, v, lod)
    return fam


def reed(seed=71):
    a = Atlas(128)
    a.add('blades', paint_strips(24, 96, 4, 'strap', Rng(seed), p2=0.25))
    a.add('stalk', paint_bark(8, 48, 'stem', Rng(seed + 1), role=R_STEM, base=3))
    hd = Canvas(16, 24)
    for y in range(24):
        for x in range(16):
            hd.put(x, y, 2 + (1 if (x + (y % 2)) % 3 == 0 else 0) + (1 if y < 6 else 0), R_ACC2)
    a.add('head', hd)
    a.pack()
    fam = Family('reed', a, 'a dense clump of tall blades, stalks with velvet seed heads')
    for v in range(3):
        H = [1.3, 1.05, 1.55][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            nb = [[16, 12, 20][v], 10, 6][lod]
            rect = a.rect('blades')
            for k in range(nb):
                ang = r.r(0, TAU)
                d = v3(math.cos(ang), 0, math.sin(ang))
                L = H * r.r(0.7, 1.0)
                lean = r.r(0.05, 0.35)
                seg = [4, 3, 2][lod]
                base = d * r.r(0, 0.12)
                path = [base + d * L * lean * t * t + v3(0, L * t, 0) for t in [i / seg for i in range(seg + 1)]]
                side = nrm(np.cross(d, v3(0, 1, 0)))
                q = k % 4
                u0, u1 = q / 4, (q + 1) / 4
                ribbon(g, path, [0.028 * (1 - 0.6 * t) for t in [i / seg for i in range(seg + 1)]], [side] * len(path),
                       (rect[0] + (rect[2] - rect[0]) * u0, rect[1], rect[0] + (rect[2] - rect[0]) * u1, rect[3]), kind=LEAF,
                       branch=(0, 0.6), flut=(0.0, 1.0), fold=0.5, phase=r.r(0, 1), nfn=lambda p, t, d=d: nrm(d + v3(0, 0.8, 0)),
                       colfn=lambda p, t: 0.55 + 0.45 * t)
            ns = [[3, 2, 4][v], 2, 1][lod]
            for k in range(ns):
                ang = r.r(0, TAU)
                d = v3(math.cos(ang), 0, math.sin(ang))
                top = d * r.r(0.05, 0.15) + v3(0, H * r.r(0.95, 1.1), 0)
                tube(g, [d * 0.03, top * 0.5, top], [0.012, 0.01, 0.008], [4, 3, 3][lod], a.rect('stalk'), (8, 48), STEM, (0, 0.5), cap=False)
                hc = top - v3(0, 0.12 * H, 0)
                lathe(g, [hc - v3(0, 0.08 * H, 0), hc + v3(0, 0.08 * H, 0)], [(0.012, 0.0), (0.03, 0.02), (0.032, 0.12 * H), (0.026, 0.15 * H), (0.008, 0.17 * H)],
                      [6, 5, 4][lod], a.rect('head'), kind=SOLID, branch=0.5)
                if lod == 0:
                    g.anchors.append(tuple(hc))
            fam.add(g, v, lod)
    return fam


def tuft(seed=73):
    a = Atlas(64)
    a.add('blades', paint_strips(20, 24, 5, 'strap', Rng(seed), p2=0.3))
    sd = Canvas(8, 16)
    for y in range(16):
        if y % 3 != 2:
            sd.put(3, y, 3, R_ACC2)
            sd.put(4, y, 4 if y % 2 else 2, R_ACC2)
            if y % 3 == 0:
                sd.put(2, y, 2, R_ACC2)
                sd.put(5, y, 3, R_ACC2)
    a.add('seed', sd)
    a.pack()
    fam = Family('tuft', a, 'bunchgrass: a fountain of blades and a few seed panicles')
    for v in range(3):
        H = [0.45, 0.36, 0.55][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            nb = [[16, 12, 18][v], 10, 6][lod]
            rect = a.rect('blades')
            for k in range(nb):
                ang = k / nb * TAU + r.r(-0.3, 0.3)
                d = v3(math.cos(ang), 0, math.sin(ang))
                L = H * r.r(0.7, 1.05)
                lean = r.r(0.3, 0.75)
                seg = [3, 2, 2][lod]
                path = [d * (0.02 + L * lean * t * t * 0.9) + v3(0, L * (t - lean * 0.35 * t * t), 0) for t in [i / seg for i in range(seg + 1)]]
                side = nrm(np.cross(d, v3(0, 1, 0)))
                q = k % 5
                ribbon(g, path, [0.022 * (1 - 0.7 * t) for t in [i / seg for i in range(seg + 1)]], [side] * len(path),
                       (rect[0] + (rect[2] - rect[0]) * q / 5, rect[1], rect[0] + (rect[2] - rect[0]) * (q + 1) / 5, rect[3]),
                       kind=LEAF, branch=(0, 0.4), flut=(0, 1), fold=0.5, phase=r.r(0, 1), nfn=lambda p, t, d=d: nrm(d * 0.6 + v3(0, 1, 0)),
                       colfn=lambda p, t: 0.6 + 0.4 * t)
            if lod < 2:
                for k in range(3 if v != 1 else 2):
                    ang = r.r(0, TAU)
                    d = v3(math.cos(ang), 0, math.sin(ang))
                    top = d * 0.1 + v3(0, H * 1.25, 0)
                    p = top - v3(0, 0.08, 0)
                    side = nrm(np.cross(d, v3(0, 1, 0)))
                    ribbon(g, [d * 0.02, top * 0.6, top], [0.006, 0.006, 0.004], [side] * 3, rect, kind=LEAF, branch=(0, 0.3), flut=(0, 0.5))
                    card(g, p, side * 0.025, v3(0, 0.07, 0) + d * 0.02, a.rect('seed'), kind=LEAF, flut=(0.6, 1), branch=0.5)
            fam.add(g, v, lod)
    return fam


def spike(seed=79):
    a = Atlas(128)
    a.add('leaves', paint_strips(24, 48, 3, 'lance', Rng(seed), p2=0.2))
    a.add('stalk', paint_bark(8, 48, 'stem', Rng(seed + 1), role=R_STEM, base=3))
    fl = Canvas(10, 10)
    for k in range(5):
        paint_leaf(fl, 5, 7, -math.pi / 2 + (k - 2) * 0.45, 6, 1.8, 'drop', base=4 if k != 2 else 5, role=R_ACC, rib=False, dark=2)
    a.add('floret', fl)
    bud = Canvas(8, 8)
    for k in range(3):
        paint_leaf(bud, 4, 7, -math.pi / 2 + (k - 1) * 0.4, 5, 1.6, 'drop', base=3, role=R_ACC2, rib=False)
    a.add('bud', bud)
    a.pack()
    fam = Family('spike', a, 'a torch plant: arching strap leaves round a tall stalk packed with florets')
    for v in range(3):
        H = [1.3, 1.0, 1.6][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            nl = [9, 6, 4][lod]
            rect = a.rect('leaves')
            for k in range(nl):
                ang = k / nl * TAU + r.r(-0.2, 0.2)
                d = v3(math.cos(ang), 0, math.sin(ang))
                L = H * r.r(0.38, 0.55)
                seg = [4, 3, 2][lod]
                path = [d * L * t * 0.9 + v3(0, L * (1.3 * t - 0.95 * t * t), 0) for t in [i / seg for i in range(seg + 1)]]
                side = nrm(np.cross(d, v3(0, 1, 0)))
                q = k % 3
                ribbon(g, path, [0.05 * math.sin(math.pi * min(1, 0.15 + t * 0.9)) ** 0.6 * H for t in [i / seg for i in range(seg + 1)]], [side] * len(path),
                       (rect[0] + (rect[2] - rect[0]) * q / 3, rect[1], rect[0] + (rect[2] - rect[0]) * (q + 1) / 3, rect[3]), kind=LEAF,
                       branch=(0, 0.5), fold=0.5, phase=r.r(0, 1), nfn=lambda p, t, d=d: nrm(d * 0.4 + v3(0, 1, 0)), colfn=lambda p, t: 0.55 + 0.45 * t)
            lean = v3(r.r(-0.1, 0.1), 0, r.r(-0.1, 0.1))
            stalk = spline([v3(0, 0, 0), v3(0, H * 0.5, 0) + lean * 0.5, v3(0, H, 0) + lean], [3, 2, 1][lod])
            tube(g, stalk, [0.03 * H / 1.3 * (1 - 0.6 * i / (len(stalk) - 1)) for i in range(len(stalk))], [6, 4, 3][lod], a.rect('stalk'), (8, 48), STEM, (0, 0.4))
            # florets in a spiral up the top half, buds at the tip
            nfl = [34, 18, 9][lod]
            for k in range(nfl):
                t = k / nfl
                y = 0.42 + 0.56 * t
                i = min(len(stalk) - 2, int(y * (len(stalk) - 1)))
                f = y * (len(stalk) - 1) - i
                p = stalk[i] + (stalk[i + 1] - stalk[i]) * f
                ang = k * 2.4
                out = v3(math.cos(ang), 0, math.sin(ang))
                rr = 0.05 * H * (1 - 0.6 * t) + 0.01
                q = p + out * rr
                n0 = nrm(out + v3(0, 0.6, 0))
                s = 0.045 * H * (1 - 0.45 * t) * [1, 1.25, 1.6][lod]
                card(g, q, nrm(np.cross(v3(0, 1, 0), out)) * s, nrm(out * 0.5 + v3(0, 1, 0)) * s, a.rect('bud' if t > 0.82 else 'floret'),
                     kind=LEAF, flut=(0.3, 0.6), branch=0.6, nfn=lambda x, n0=n0: n0, colfn=lambda x, t=t: 0.75 + 0.25 * t)
            g.anchors.append(tuple(stalk[-1] - v3(0, 0.15 * H, 0)))
            fam.add(g, v, lod)
    return fam


def rosette(seed=83):
    a = Atlas(128)
    lv = Canvas(36, 48)
    rr = Rng(seed)
    for k in range(3):
        x = 6 + k * 12
        paint_leaf(lv, x, 47.5, -math.pi / 2, 47, 5.6, 'lance', base=3, role=R_LEAF if k != 1 else R_LEAF2, rib_pale=True)
        # a pale toothed margin and a dark spine tip
        for y in range(4, 47, 5):
            lv.put(x - 5 + (y / 47) * 4, y, 5, R_LEAF2)
        for y in range(0, 4):
            lv.put(x, y, 1, R_ACC)
    a.add('leaves', lv)
    a.pack()
    fam = Family('rosette', a, 'a succulent rosette: thick keeled leaves in whorls, red spine tips')
    for v in range(3):
        H = [0.8, 0.65, 1.0][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            rect = a.rect('leaves')
            whorls = [[(9, 1.0, 0.25), (8, 0.85, 0.6), (6, 0.6, 1.1), (4, 0.4, 1.5)], [(7, 1.0, 0.3), (6, 0.8, 0.75), (4, 0.55, 1.3)], [(6, 1.0, 0.35), (4, 0.7, 1.0)]][lod]
            for wi, (n, Lk, up) in enumerate(whorls):
                for k in range(n):
                    ang = (k + wi * 0.5) / n * TAU + r.r(-0.15, 0.15)
                    d = v3(math.cos(ang), 0, math.sin(ang))
                    L = H * 0.95 * Lk * r.r(0.9, 1.1)
                    seg = [3, 2, 2][lod]
                    path = [d * L * t * math.cos(math.atan(up)) * 1.0 + v3(0, L * t * math.sin(math.atan(up)) * (1.1 - 0.3 * t), 0) + v3(0, 0.02, 0) for t in [i / seg for i in range(seg + 1)]]
                    side = nrm(np.cross(d, v3(0, 1, 0)))
                    q = (k + wi) % 3
                    ribbon(g, path, [0.11 * H * (1 - 0.85 * t) + 0.01 for t in [i / seg for i in range(seg + 1)]], [side] * len(path),
                           (rect[0] + (rect[2] - rect[0]) * q / 3, rect[1], rect[0] + (rect[2] - rect[0]) * (q + 1) / 3, rect[3]),
                           kind=SOLID, branch=(0, 0.2), fold=0.55, flut=(0, 0.1),
                           nfn=lambda p, t, d=d: nrm(d * 0.6 + v3(0, 1, 0)), colfn=lambda p, t, wi=wi: (0.62 + 0.38 * t) * (1 - 0.08 * wi))
            g.anchors.append((0.0, H * 0.4, 0.0))
            fam.add(g, v, lod)
    return fam


def coral(seed=89):
    a = Atlas(128)
    a.add('skin', paint_bark(24, 48, 'scales', Rng(seed), role=R_LEAF, base=3))
    tip = Canvas(12, 12)
    for y in range(12):
        for x in range(12):
            tip.put(x, y, 4 if (x + y) % 4 else 5, R_GLOW)
    a.add('tip', tip)
    a.pack()
    fam = Family('coral', a, 'land coral: forking scaly tubes with soft polyp tips that glow at night')
    for v in range(3):
        H = [1.2, 0.95, 1.45][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            limbs, tips = [], []
            o = dict(seg=3, bend=0.12, up=0.35, spread=0.5, kids=(2, 2), ratio=0.8, taper=0.82, end=0.8)
            nstem = [3, 2, 3][v]
            for k in range(nstem):
                ang = k / nstem * TAU + r.r(0, 1)
                d = nrm(v3(math.cos(ang) * 0.4, 1, math.sin(ang) * 0.4))
                grow(r, v3(math.cos(ang) * 0.05, 0, math.sin(ang) * 0.05), d, H * 0.36, 0.055 * H, 0, 2, o, limbs, tips)
            g.kind = SOLID
            for lb in limbs:
                sd = [5, 4, 3][lod]
                pts, radii = list(lb.pts), list(lb.radii)
                if lod == 2 and len(pts) > 3:
                    keep = list(range(0, len(pts) - 1, 2)) + [len(pts) - 1]
                    pts, radii = [pts[i] for i in keep], [radii[i] for i in keep]
                if lb.parent is not None:
                    pts[0] = pts[0] - nrm(pts[1] - pts[0]) * radii[0]
                tube(g, pts, radii, sd, a.rect('skin'), (24, 48), SOLID, (lb.depth / 3, (lb.depth + 1) / 3), cap=False,
                     col=lambda t, p: 0.6 + 0.4 * min(1, p[1] / H))
            for (p, d, dep, lb) in tips:
                rr = lb.radii[-1]
                lathe(g, [p - d * 0.01, p + d * rr * 2.2], [(rr * 1.05, 0), (rr * 1.25, rr * 0.8), (rr * 0.9, rr * 1.7), (0.0, rr * 2.2)], [5, 4, 3][lod], a.rect('tip'), kind=LUM, branch=0.9)
                if lod == 0:
                    g.anchors.append(tuple(p))
            fam.add(g, v, lod)
    return fam


def fungus(seed=97):
    a = Atlas(128)
    # close-up density (V9 4.1): the caps' texels, fibrils, warts and gill lines read one by one near the camera
    a.add('cap', paint_cap(96, 32, Rng(seed), role=R_ACC, spots=9))
    a.add('cap2', paint_cap(96, 32, Rng(seed + 1), role=R_ACC, spots=0, streaks=True))
    a.add('gills', paint_gills(80, 16, glow=False))
    a.add('gillsg', paint_gills(80, 16, glow=True))
    a.add('stalk', paint_bark(16, 24, 'fibre', Rng(seed + 2), role=R_PALE, base=4))
    a.pack()
    fam = Family('fungus', a, 'a cluster of capped mushrooms on fibrous stalks; some gills glow at night')
    for v in range(3):
        H = [0.55, 0.4, 0.75][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            n = [[5, 4, 6][v], 3, 2][lod]
            for k in range(n):
                big = k == 0
                h = H * (1.0 if big else r.r(0.35, 0.75))
                cr = h * r.r(0.42, 0.55) if big else h * r.r(0.4, 0.6)
                ang = r.r(0, TAU)
                off = 0 if big else r.r(0.08, 0.2) * H / 0.55
                base = v3(math.cos(ang) * off, 0, math.sin(ang) * off)
                tilt = nrm(v3(math.cos(ang) * (0 if big else 0.35), 1, math.sin(ang) * (0 if big else 0.35)))
                top = base + tilt * h
                sr = cr * 0.22
                sides = [6, 5, 4][lod]
                # caps keep a round silhouette at every LOD: a four-sided far cap read as a flat square on the floor
                csides = [12, 10, 6][lod]
                tube(g, spline([base, base + tilt * h * 0.5 + v3(r.r(-0.02, 0.02), 0, r.r(-0.02, 0.02)), top], 2 if lod < 2 else 1),
                     [sr * 1.25, sr, sr * 0.9] if lod < 2 else [sr * 1.2, sr * 0.9], sides, a.rect('stalk'), (16, 24), STEM, (0, 0.2), cap=False, col=lambda t, p: 0.7 + 0.3 * t)
                glowk = (k + v) % 2 == 0
                # the gills: under the cap from the stalk out to the rim
                g.pivot = tuple(top)
                lathe(g, [top, top + tilt], [(sr * 0.9, -0.01), (cr * 0.97, -0.02 - cr * 0.1)][::-1], csides, a.rect('gillsg' if glowk else 'gills'),
                      kind=LUM if glowk else SOLID, branch=0.3, colfn=lambda p, t: 0.6, pivot=tuple(top), nfn=lambda p, nn, t, tl=tilt: -tl)
                # the cap: the big one a parasol with an umbo, the others cones or upturned funnels; wavy rims
                form = 'parasol' if big else ('cone', 'funnel', 'parasol')[(k + v) % 3]
                if form == 'parasol':
                    prof = [(cr, -0.02 - cr * 0.1), (cr * 1.04, 0.0), (cr * 0.86, cr * 0.2), (cr * 0.45, cr * 0.32), (cr * 0.16, cr * 0.42), (0.0, cr * 0.46)]
                elif form == 'cone':
                    prof = [(cr * 0.85, -0.02 - cr * 0.05), (cr * 0.88, 0.0), (cr * 0.66, cr * 0.36), (cr * 0.34, cr * 0.78), (0.0, cr * 1.08)]
                else:
                    prof = [(cr, cr * 0.22), (cr * 1.02, cr * 0.3), (cr * 0.7, cr * 0.16), (cr * 0.3, cr * 0.06), (0.0, cr * 0.08)]
                if lod == 2:
                    prof = [prof[1], prof[len(prof) // 2], prof[-1]]
                rings = lathe(g, [top, top + tilt], prof, csides, a.rect('cap' if k % 2 == 0 else 'cap2'), kind=SOLID, branch=0.3,
                              pivot=tuple(top), colfn=lambda p, t: 0.62 + 0.38 * t)
                wav = r.r(4, 7)
                for ri, ring in enumerate(rings[:2]):
                    for j, vi in enumerate(ring):
                        ang2 = j / (len(ring) - 1) * TAU
                        P = v3(g.P[vi])
                        dv = P - top
                        dv = dv - tilt * float(np.dot(dv, tilt))
                        w = math.sin(ang2 * round(wav)) * cr
                        Q = P + nrm(dv) * w * 0.05 + tilt * w * 0.06
                        g.P[vi] = tuple(Q)
                # a ring (annulus) round the big ones' stalks
                if big and lod < 2:
                    q = base + tilt * h * 0.72
                    lathe(g, [q, q + tilt], [(sr * 0.95, 0.01), (sr * 1.9, -0.035 * H / 0.55), (sr * 1.7, -0.05 * H / 0.55)][::-1], sides, a.rect('stalk'), kind=SOLID, branch=0.2, colfn=lambda p, t: 0.75)
                g.pivot = (0, 0, 0)
                if lod == 0:
                    g.anchors.append(tuple(top))
            fam.add(g, v, lod)
    return fam


def bulb(seed=101):
    a = Atlas(128)
    a.add('leaves', paint_strips(24, 40, 3, 'strap', Rng(seed), p2=0.2))
    a.add('stalk', paint_bark(8, 32, 'stem', Rng(seed + 1), role=R_STEM, base=3))
    sk = Canvas(32, 24)
    for y in range(24):
        for x in range(32):
            rib = x % 8
            sk.put(x, y, (5 if rib in (2, 3) else 4 if rib in (1, 4) else 3) - (1 if y > 19 else 0), R_GLOW)
    a.add('skin', sk)
    cx = Canvas(12, 10)
    for k in range(3):
        paint_leaf(cx, 6, 9.5, -math.pi / 2 + (k - 1) * 0.55, 9, 2.6, 'lance', base=3, role=R_LEAF2, rib=False)
    a.add('calyx', cx)
    a.pack()
    fam = Family('bulb', a, 'lantern bulbs on nodding stalks over strap leaves; the lanterns glow at night')
    for v in range(3):
        H = [0.95, 0.75, 1.15][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            rect = a.rect('leaves')
            nl = [7, 5, 3][lod]
            for k in range(nl):
                ang = k / nl * TAU + r.r(-0.3, 0.3)
                d = v3(math.cos(ang), 0, math.sin(ang))
                L = H * r.r(0.45, 0.65)
                seg = [3, 2, 2][lod]
                path = [d * L * t * 0.75 + v3(0, L * (1.0 * t - 0.6 * t * t), 0) for t in [i / seg for i in range(seg + 1)]]
                q = k % 3
                ribbon(g, path, [0.045 * H * (1 - 0.6 * t) for t in [i / seg for i in range(seg + 1)]], [nrm(np.cross(d, v3(0, 1, 0)))] * len(path),
                       (rect[0] + (rect[2] - rect[0]) * q / 3, rect[1], rect[0] + (rect[2] - rect[0]) * (q + 1) / 3, rect[3]), kind=LEAF,
                       branch=(0, 0.5), fold=0.45, phase=r.r(0, 1), nfn=lambda p, t, d=d: nrm(d * 0.5 + v3(0, 1, 0)), colfn=lambda p, t: 0.55 + 0.45 * t)
            nb = [[3, 2, 4][v], 2, 1][lod]
            for k in range(nb):
                ang = k / nb * TAU + r.r(0, 1)
                d = v3(math.cos(ang), 0, math.sin(ang))
                h = H * r.r(0.75, 1.0)
                # a nodding stalk: up, then over
                top = d * 0.18 * H + v3(0, h, 0)
                stalk = spline([d * 0.02, d * 0.04 + v3(0, h * 0.6, 0), d * 0.1 * H + v3(0, h * 1.02, 0), top], [2, 2, 1][lod])
                tube(g, stalk, [0.016 * H * (1 - 0.5 * i / (len(stalk) - 1)) + 0.004 for i in range(len(stalk))], [5, 4, 3][lod], a.rect('stalk'), (8, 32), STEM, (0, 0.8))
                br = 0.075 * H * r.r(0.85, 1.15)
                c = top - v3(0, br * 0.4, 0)
                prof = [(0.0, br * 0.5), (br * 0.7, br * 0.35), (br, -br * 0.3), (br * 0.85, -br * 1.1), (br * 0.4, -br * 1.6), (0.0, -br * 1.75)]
                lathe(g, [c, c - v3(0, 1, 0)], [(rr, -hh) for (rr, hh) in prof], [8, 6, 5][lod], a.rect('skin'), kind=LUM, branch=0.9, pivot=tuple(c))
                if lod < 2:
                    for s in range(3):
                        a2 = s / 3 * TAU
                        out = v3(math.cos(a2), 0, math.sin(a2))
                        card(g, c + out * br * 0.45 + v3(0, br * 0.25, 0), nrm(np.cross(v3(0, 1, 0), out)) * br * 0.55, (out * 0.6 + v3(0, -0.8, 0)) * br * 0.7,
                             a.rect('calyx'), kind=LEAF, branch=0.9, flut=(0.2, 0.5))
                if lod == 0:
                    g.anchors.append(tuple(c - v3(0, br, 0)))
            fam.add(g, v, lod)
    return fam


def barrel(seed=103):
    a = Atlas(128)
    sk = Canvas(64, 40)
    for y in range(40):
        for x in range(64):
            rib = x % 8
            s = 4 if rib in (0, 1) else 3 if rib in (2, 6, 7) else 2
            sk.put(x, y, s, R_LEAF)
        for x in range(0, 64, 8):
            if y % 5 == 2:
                sk.put(x, y, 5, R_PALE); sk.put(x + 1, y - 1, 4, R_PALE); sk.put(x - 1, y + 1, 1, R_ACC2)
    a.add('skin', sk)
    fl = Canvas(14, 14)
    for k in range(8):
        paint_leaf(fl, 7, 7, k / 8 * TAU, 6.5, 1.9, 'lance', base=4, role=R_ACC, rib=False, dark=2)
    fl.put(7, 7, 5, R_ACC2); fl.put(6, 7, 4, R_ACC2)
    a.add('flower', fl)
    a.pack()
    fam = Family('barrel', a, 'a ribbed barrel cactus with spine rows, a ring of flowers and pups at its foot')
    for v in range(3):
        H = [1.1, 0.8, 1.4][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            bodies = [(v3(0, 0, 0), H, H * 0.34)]
            if lod < 2:
                for k in range([2, 1, 3][v]):
                    ang = r.r(0, TAU)
                    s = r.r(0.25, 0.4)
                    bodies.append((v3(math.cos(ang), 0, math.sin(ang)) * H * 0.4, H * s, H * 0.34 * s * 1.3))
            for (b, h, rad) in bodies:
                ribs = 12 if lod == 0 else 8
                sides = ribs * 2
                prof = [(rad * 0.8, 0), (rad, h * 0.15), (rad * 1.02, h * 0.5), (rad * 0.85, h * 0.85), (rad * 0.45, h * 0.98), (0.0, h)]
                rings = lathe(g, [b, b + v3(0, 1, 0)], prof, sides, a.rect('skin'), kind=SOLID, branch=0.0, colfn=lambda p, t: 0.65 + 0.35 * t)
                # ribs: every other vertex pushed in
                for ring in rings:
                    for j, vi in enumerate(ring):
                        if j % 2 == 1:
                            P = g.P[vi]
                            g.P[vi] = (b[0] + (P[0] - b[0]) * 0.86, P[1], b[2] + (P[2] - b[2]) * 0.86)
                if h == H:
                    nfl = [8, 5, 3][lod]
                    for k in range(nfl):
                        a2 = k / nfl * TAU
                        out = v3(math.cos(a2), 0, math.sin(a2))
                        p = b + out * rad * 0.35 + v3(0, h * 0.99, 0)
                        n0 = nrm(out * 0.5 + v3(0, 1, 0))
                        card(g, p, nrm(np.cross(v3(0, 1, 0), out)) * 0.07 * H, nrm(out + v3(0, 1.5, 0)) * 0.07 * H, a.rect('flower'), kind=PETAL,
                             pivot=tuple(p), flut=(0.3, 0.6), nfn=lambda q, n0=n0: n0)
                    g.anchors.append(tuple(b + v3(0, h, 0)))
            fam.add(g, v, lod)
    return fam


def crystalbloom(seed=107):
    a = Atlas(64)
    cr = Canvas(24, 40)
    for y in range(40):
        for x in range(24):
            f = x // 4
            cr.put(x, y, [3, 5, 4, 2, 3, 4][f] + (1 if y < 8 else 0) - (1 if y > 34 else 0), R_GLOW)
        if y % 9 == 4:
            for x in range(24):
                if x % 4 == 2:
                    cr.put(x, y, 6, R_GLOW)
    a.add('crystal', cr)
    lf = paint_strips(16, 20, 2, 'lance', Rng(seed), p2=0.3)
    a.add('leaves', lf)
    a.pack()
    fam = Family('crystalbloom', a, 'a bloom of six-sided crystal shards from a leafy foot; they glow')
    for v in range(3):
        H = [0.8, 0.6, 1.0][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            n = [[7, 5, 9][v], 5, 3][lod]
            for k in range(n):
                big = k == 0
                ang = r.r(0, TAU)
                tilt = 0.0 if big else r.r(0.3, 0.75)
                d = nrm(v3(math.cos(ang) * tilt, 1, math.sin(ang) * tilt))
                L = H * (1.0 if big else r.r(0.4, 0.75))
                rr = L * 0.13
                base = v3(math.cos(ang), 0, math.sin(ang)) * (0 if big else r.r(0.03, 0.1))
                # a hexagonal prism with a pyramid tip, flat-shaded facets
                e1 = perp(d)
                e2 = nrm(np.cross(d, e1))
                rect = a.rect('crystal')
                for j in range(6):
                    a0, a1 = j / 6 * TAU, (j + 1) / 6 * TAU
                    q0 = e1 * math.cos(a0) + e2 * math.sin(a0)
                    q1 = e1 * math.cos(a1) + e2 * math.sin(a1)
                    fn = nrm(q0 + q1)
                    u0, u1 = j / 6, (j + 1) / 6
                    p00, p01 = base + q0 * rr, base + q1 * rr
                    p10, p11 = base + q0 * rr + d * L * 0.78, base + q1 * rr + d * L * 0.78
                    tip = base + d * L
                    uvf = lambda u, vv: (rect[0] + (rect[2] - rect[0]) * u, rect[1] + (rect[3] - rect[1]) * vv)
                    i0 = g.v(p00, fn, uvf(u0, 1), kind=CRYSTAL, col=0.7)
                    i1 = g.v(p01, fn, uvf(u1, 1), kind=CRYSTAL, col=0.7)
                    i2 = g.v(p11, fn, uvf(u1, 0.2), kind=CRYSTAL)
                    i3 = g.v(p10, fn, uvf(u0, 0.2), kind=CRYSTAL)
                    g.quad(i0, i1, i2, i3)
                    fn2 = nrm(fn + d * 0.8)
                    j0 = g.v(p10, fn2, uvf(u0, 0.2), kind=CRYSTAL)
                    j1 = g.v(p11, fn2, uvf(u1, 0.2), kind=CRYSTAL)
                    j2 = g.v(tip, fn2, uvf((u0 + u1) / 2, 0.0), kind=CRYSTAL)
                    g.tri(j0, j1, j2)
            if lod < 2:
                rect = a.rect('leaves')
                for k in range(5):
                    ang = k / 5 * TAU + r.r(0, 0.5)
                    d = v3(math.cos(ang), 0, math.sin(ang))
                    path = [d * 0.02, d * 0.12 * H / 0.8 + v3(0, 0.08, 0), d * 0.24 * H / 0.8 + v3(0, 0.03, 0)]
                    ribbon(g, path, [0.02, 0.035, 0.01], [nrm(np.cross(d, v3(0, 1, 0)))] * 3, (rect[0], rect[1], (rect[0] + rect[2]) / 2, rect[3]), kind=LEAF, fold=0.4)
            g.anchors.append((0.0, H * 0.5, 0.0))
            fam.add(g, v, lod)
    return fam


def eyeflower(seed=109):
    a = Atlas(128)
    a.add('stalk', paint_bark(8, 48, 'stem', Rng(seed), role=R_STEM, base=3))
    pt = Canvas(12, 20)
    paint_leaf(pt, 6, 19.5, -math.pi / 2, 19, 5.2, 'oval', base=4, role=R_ACC, rib_pale=True, dark=2)
    a.add('petal', pt)
    ey = Canvas(24, 8)
    for y in range(8):
        for x in range(24):
            ey.put(x, y, 5 if y < 2 else 4 if y < 5 else 2, R_GLOW if y < 5 else R_ACC2)
    a.add('eye', ey)
    lv = paint_cluster(20, 20, 'heart', Rng(seed + 1), n=5, size=(0.48, 0.3))
    a.add('leaf', lv)
    a.pack()
    fam = Family('eyeflower', a, 'tall nodding stalks, each a cup of petals round a glowing eye')
    for v in range(3):
        H = [1.25, 1.0, 1.5][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            # basal leaves
            for k in range([5, 4, 3][lod]):
                ang = k / 5 * TAU + r.r(0, 0.4)
                d = v3(math.cos(ang), 0, math.sin(ang))
                s = 0.16 * H
                card(g, d * 0.17 * H + v3(0, 0.07, 0), nrm(np.cross(v3(0, 1, 0), d)) * s, nrm(d + v3(0, 0.35, 0)) * s, a.rect('leaf'), kind=LEAF,
                     branch=0.2, nfn=lambda q: v3(0, 1, 0), colfn=lambda q: 0.7)
            nst = [[2, 1, 3][v], [2, 1, 2][v], 1][lod]
            for k in range(nst):
                ang = r.r(0, TAU)
                d = v3(math.cos(ang), 0, math.sin(ang))
                h = H * (1.0 if k == 0 else r.r(0.65, 0.85))
                top = d * 0.25 * h + v3(0, h, 0)
                stalk = spline([v3(0, 0, 0), d * 0.05 + v3(0, h * 0.55, 0), top], [3, 2, 1][lod])
                tube(g, stalk, [0.022 * H, 0.018 * H, 0.014 * H][:len(stalk)] + [0.012 * H] * max(0, len(stalk) - 3), [5, 4, 3][lod], a.rect('stalk'), (8, 48), STEM, (0, 0.8))
                face = nrm(d * 0.8 + v3(0, 0.6, 0))
                c = top
                np_ = [9, 7, 5][lod]
                rs = 0.13 * H
                for j in range(np_):
                    a2 = j / np_ * TAU
                    e1 = perp(face)
                    e2 = nrm(np.cross(face, e1))
                    out = e1 * math.cos(a2) + e2 * math.sin(a2)
                    pdir = nrm(out + face * 0.75)
                    pc = c + pdir * rs * 0.55
                    card(g, pc, nrm(np.cross(face, out)) * rs * 0.3, pdir * rs * 0.55, a.rect('petal'), kind=PETAL, pivot=tuple(c), branch=0.9,
                         flut=(0.3, 1.0), nfn=lambda q, f=face: f, colfn=lambda q: 0.9)
                lathe(g, [c - face * 0.02, c + face], [(0.0, -0.01), (rs * 0.38, 0.01), (rs * 0.3, rs * 0.16), (0.0, rs * 0.2)], [8, 6, 4][lod], a.rect('eye'), kind=LUM, branch=0.9)
                if lod == 0:
                    g.anchors.append(tuple(c))
            fam.add(g, v, lod)
    return fam


BUILDERS = {
    'broadleaf': broadleaf, 'umbrella': umbrella, 'palm': palm, 'weeper': weeper,
    'shrub': shrub, 'fern': fern, 'fiddle': fiddle, 'reed': reed, 'tuft': tuft, 'spike': spike, 'rosette': rosette,
    'coral': coral, 'fungus': fungus, 'bulb': bulb, 'barrel': barrel, 'crystalbloom': crystalbloom, 'eyeflower': eyeflower,
}
# the carnivores and alien growth (heroes.py)
from heroes import HEROES  # noqa: E402
BUILDERS.update(HEROES)
