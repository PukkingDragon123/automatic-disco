"""Hollow River's plants and props, built in Blender (bmesh, modifiers, metaballs) from photographed leaf cards and
bark (texpack.py's atlas). Each builder returns its levels of detail (0 near, 1 mid, 2 far; None where a piece is
not drawn that far) and metadata for the game (size, crown, canopy cover).

Plants carry wind sway in the colour alpha (0 at the root, 1 at the leaf tips); rigid props (logs, stumps, rocks,
bones) carry moss there instead. Leaf normals lean up and out from the plant's centre so a crown lights as a mass."""
import math

import numpy as np

from geo import Geo, TAU, bend_path, card, decimate, frond, heading, nrm, to_blender, from_blender, tube

BARK_TILE = 192 / 2048  # one bark tile (one trunk circumference) of the atlas strip's height


def vpm(r):
    """bark v per metre for a trunk of radius r (one tile per circumference)"""
    return BARK_TILE / max(0.05, TAU * r)


def aspect(R, name):
    u0, v0, u1, v1 = R[name]
    return (u1 - u0) / max(1e-6, v1 - v0)


def pick(R, prefix, rng):
    ks = sorted(k for k in R if k.startswith(prefix) and k[len(prefix):].isdigit())
    return ks[int(rng.integers(len(ks)))]


def lods(fn, *a):
    return {k: fn(k, *a) for k in (0, 1, 2)}


# ------------------------------------------------------------------------------------------------ tree fern
def treefern(R, seed):
    rng0 = np.random.default_rng(seed)
    H = rng0.uniform(2.6, 4.4)
    lean = rng0.normal(0, 0.12, 2)
    fr = [f'fern{i}' for i in range(5)]
    spec = [(rng0.uniform(0, TAU), rng0.uniform(0.45, 1.1), rng0.uniform(1.5, 2.1), rng0.uniform(2.0, 2.8), fr[int(rng0.integers(5))], rng0.uniform(0.85, 1.1)) for _ in range(17)]
    spec.sort(key=lambda s: s[0])

    def build(lod):
        rng = np.random.default_rng(seed + 1)
        g = Geo()
        segs = (7, 4, 2)[lod]
        path = [np.array([lean[0] * (k / segs) ** 1.6 * H * 0.12, H * k / segs, lean[1] * (k / segs) ** 1.6 * H * 0.12]) for k in range(segs + 1)]
        path[0][1] = -0.15
        radii = [0.3 if k == 0 else 0.17 + 0.02 * (k / segs) for k in range(segs + 1)]
        if segs > 2:
            radii[1] = 0.21
        tube(g, path, radii, (9, 6, 4)[lod], R['palm'], vpm(0.18) * 1.6, tint=(0.58, 0.47, 0.37), sway=[0.3 * (k / segs) ** 2 for k in range(segs + 1)], wobble=0.08, seed=seed, ao=0.35)
        top = path[-1]
        n = (17, 10, 6)[lod]
        pick = spec if lod == 0 else spec[::max(1, len(spec) // n)][:n]
        for (yaw, p0, droop, L, rect, tw) in pick:
            w = L * aspect(R, rect) * 1.9
            frond(g, top + heading(yaw, 0) * 0.08 + np.array([0, 0.05, 0]), yaw, L, w, p0, droop, (6, 3, 2)[lod], R[rect],
                  tint=(0.62 * tw, 0.72 * tw, 0.52 * tw), tip=(1.0 * tw, 1.0 * tw, 0.86 * tw), fold=0.14, sway0=0.35, sway1=1.0, twist=rng.uniform(-0.3, 0.3))
        if lod < 2:
            # a skirt of dead fronds hanging down the trunk
            for k in range((6, 3)[lod]):
                yaw = rng.uniform(0, TAU)
                L = rng.uniform(1.0, 1.5)
                frond(g, top + np.array([0, -0.1, 0]), yaw, L, L * 0.2, -1.05 - rng.uniform(0, 0.3), -0.35, 2, R[fr[k % 5]],
                      tint=(0.42, 0.33, 0.2), tip=(0.36, 0.27, 0.16), fold=0.05, sway0=0.3, sway1=0.45)
        if lod == 0:
            # unrolling croziers at the crown's heart
            for k in range(4):
                yaw = k / 4 * TAU + 0.4
                frond(g, top + np.array([0, 0.04, 0]), yaw, 0.45, 0.07, 1.35, -1.2, 3, R['shoot0'], tint=(0.6, 0.55, 0.3), tip=(0.55, 0.5, 0.28), fold=0.0, sway0=0.3, sway1=0.4)
        return g
    return lods(build), dict(h=H + 1.0, r=2.6, crown=(H - 0.3, 2.4, 0.55), shadow=True)


# ------------------------------------------------------------------------------------------------ cycad
def cycad(R, seed, tall=False):
    rng0 = np.random.default_rng(seed)
    H = rng0.uniform(1.4, 2.4) if tall else rng0.uniform(0.35, 0.9)
    r = rng0.uniform(0.24, 0.3)
    spec = [(i / 24 * TAU + rng0.uniform(-0.12, 0.12), rng0.uniform(0.3, 1.05), rng0.uniform(0.3, 0.75), rng0.uniform(1.15, 1.7)) for i in range(24)]

    def build(lod):
        g = Geo()
        segs = (5, 3, 1)[lod]
        path = [np.array([0, -0.1 + (H + 0.1) * k / segs, 0]) for k in range(segs + 1)]
        radii = [r * (1.15 - 0.2 * k / segs) for k in range(segs + 1)]
        tube(g, path, radii, (10, 7, 5)[lod], R['palm'], vpm(r) * 2.2, tint=(0.46, 0.42, 0.33), sway=[0.0] * (segs + 1), wobble=0.06, seed=seed, ao=0.3)
        top = path[-1]
        n = (24, 12, 7)[lod]
        for (yaw, p0, droop, L) in spec[::max(1, 24 // n)][:n]:
            frond(g, top + heading(yaw, 0) * r * 0.5, yaw, L, L * aspect(R, 'cycad') * 1.25, p0, droop, (4, 3, 2)[lod], R['cycad'],
                  tint=(0.62, 0.7, 0.58), tip=(0.95, 1.0, 0.92), fold=0.3, sway0=0.1, sway1=0.55, power=1.2)
        if lod == 0:
            # the fresh flush of fronds still upright in the centre
            for k in range(5):
                yaw = k / 5 * TAU
                frond(g, top, yaw, 0.7, 0.12, 1.3, 0.2, 2, R['cycad'], tint=(0.85, 0.95, 0.6), tip=(0.95, 1.0, 0.7), fold=0.3, sway0=0.1, sway1=0.4)
        return g
    return lods(build), dict(h=H + 1.2, r=1.7, top=H + 0.05, shadow=True)


def cone(R):
    """a cycad seed cone (the food the game counts): lat-long ellipsoid"""
    def build(lod):
        g = Geo()
        nu, nv = (10, 6, 0)[lod], (7, 4, 0)[lod]
        if not nu:
            return None
        P, N, UV, C, I = [], [], [], [], []
        for j in range(nv + 1):
            phi = j / nv * math.pi
            for i in range(nu + 1):
                th = i / nu * TAU
                d = np.array([math.sin(phi) * math.cos(th), -math.cos(phi), math.sin(phi) * math.sin(th)])
                P.append(d * np.array([0.13, 0.21, 0.13]) + np.array([0, 0.2, 0]))
                N.append(nrm(d * np.array([1, 0.6, 1])))
                u0, v0, u1, v1 = R['cone']
                UV.append([u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv])
                C.append([1, 1, 1, 0.15])
        for j in range(nv):
            for i in range(nu):
                a, b = j * (nu + 1) + i, (j + 1) * (nu + 1) + i
                I += [a, b, a + 1, a + 1, b, b + 1]
        g.add(P, N, UV, C, I)
        return g
    return lods(build), dict(h=0.45, r=0.15, shadow=True)


# ------------------------------------------------------------------------------------------------ conifers
def araucaria(R, seed):
    rng0 = np.random.default_rng(seed)
    H = rng0.uniform(17, 24)
    Lmax = rng0.uniform(3.6, 4.6)
    y0 = H * rng0.uniform(0.56, 0.64)
    lean = rng0.normal(0, 0.25, 2)

    def trunk_at(y):
        k = y / H
        return np.array([lean[0] * k * k, y, lean[1] * k * k])

    def build(lod):
        rng = np.random.default_rng(seed + 3)
        g = Geo()
        segs = (9, 5, 2)[lod]
        path = [trunk_at(H * k / segs) for k in range(segs + 1)]
        path[0] = path[0] - np.array([0, 0.3, 0])
        radii = [0.34 * (1 - 0.72 * k / segs) + (0.12 if k == 0 else 0) for k in range(segs + 1)]
        tube(g, path, radii, (9, 6, 4)[lod], R['pine'], vpm(0.3) * 0.6, tint=(0.62, 0.55, 0.5), sway=[0.12 * (k / segs) ** 2 for k in range(segs + 1)], wobble=0.04, seed=seed, ao=0.25)
        if lod == 2:
            for y, s in ((H * 0.84, 2.15), (H * 0.95, 1.5)):
                c = trunk_at(y)
                card(g, c, (1, 0, 0), (0, 0, 1), Lmax * s, Lmax * s, R['crownA'], tint=(0.85, 0.9, 0.8), sway=(0.25, 0.25), normal=(0, 1, 0), base=False)
            return g
        step = (1.25, 2.4)[lod]
        y = y0
        wi = 0
        while y < H - 0.6:
            k = (H - y) / (H - y0)
            L = Lmax * (0.3 + 0.7 * k ** 0.6)
            nb = int(rng.integers(5, 8)) if lod == 0 else 4
            off = rng.uniform(0, TAU)
            for b in range(nb):
                yaw = off + b / nb * TAU + rng.uniform(-0.2, 0.2)
                a = trunk_at(y)
                d = heading(yaw, rng.uniform(-0.12, 0.05))
                tip = a + d * L + np.array([0, L * 0.18, 0])
                bp = bend_path(a, tip, 3, sag=L * 0.06)
                if lod == 0:
                    tube(g, bp, [0.07, 0.05, 0.035, 0.02], 4, R['pine'], vpm(0.05), tint=(0.5, 0.45, 0.4), sway=[0.15, 0.3, 0.5, 0.7])
                ns = (4, 2)[lod]
                for s in range(ns):
                    t = 0.3 + 0.7 * (s + 0.5) / ns
                    p = bp[0] + (bp[-1] - bp[0]) * t + np.array([0, 0.05, 0])
                    out = nrm(d + np.array([0, rng.uniform(0.05, 0.35), 0]))
                    side = nrm(np.cross(np.array([0, 1.0, 0]), out))
                    tilt = rng.uniform(-0.45, 0.45)
                    nn = nrm(np.array([0, 1.0, 0]) * math.cos(tilt) + side * math.sin(tilt))
                    right = nrm(np.cross(out, nn))
                    sz = rng.uniform(1.35, 1.95) * (1 if lod == 0 else 1.35)
                    card(g, p - out * sz * 0.25, right, out, sz, sz, R[pick(R, 'fir', rng)], tint=tuple(np.array([0.62, 0.72, 0.58]) * rng.uniform(0.85, 1.05)), sway=(0.35 + 0.3 * t, 0.6 + 0.4 * t), normal=nrm(nn + out * 0.4))
            y += step * rng.uniform(0.85, 1.15)
            wi += 1
        # the leader's tuft
        top = trunk_at(H)
        for k in range((6, 3)[lod]):
            yaw = k / 6 * TAU + 0.3
            out = heading(yaw, 0.9)
            side = nrm(np.cross(np.array([0, 1.0, 0]), out))
            card(g, top - np.array([0, 0.5, 0]), side, out, 1.4, 1.5, R[f'fir{k % 4}'], tint=(0.7, 0.8, 0.62), sway=(0.5, 0.9), normal=nrm(out + np.array([0, 0.6, 0])))
        return g
    return lods(build), dict(h=H + 0.8, r=Lmax + 0.5, crown=(y0, Lmax * 0.95, 0.85), shadow=True)


def podocarp(R, seed):
    rng0 = np.random.default_rng(seed)
    H = rng0.uniform(8.5, 13)
    Rc = rng0.uniform(2.2, 3.2)
    yc0 = H * rng0.uniform(0.22, 0.32)
    bark = 'brown' if rng0.random() < 0.5 else 'pine'

    def build(lod):
        rng = np.random.default_rng(seed + 5)
        g = Geo()
        segs = (6, 4, 2)[lod]
        path = [np.array([0, -0.2 + (H * 0.92 + 0.2) * k / segs, 0]) for k in range(segs + 1)]
        radii = [0.26 * (1 - 0.75 * k / segs) + (0.1 if k == 0 else 0) for k in range(segs + 1)]
        tube(g, path, radii, (8, 6, 4)[lod], R[bark], vpm(0.22) * 0.8, tint=(0.6, 0.53, 0.47), sway=[0.15 * (k / segs) ** 2 for k in range(segs + 1)], seed=seed, ao=0.25)
        cy, hy = (yc0 + H) / 2, (H - yc0) / 2 + 0.6
        if lod == 2:
            for y, s in ((cy + hy * 0.25, 2.3), (cy + hy * 0.7, 1.6)):
                card(g, np.array([0, y, 0]), (1, 0, 0), (0, 0, 1), Rc * s, Rc * s, R['crownP'], tint=(0.8, 0.86, 0.74), sway=(0.25, 0.25), normal=(0, 1, 0), base=False)
            return g
        n = (78, 28)[lod]
        for k in range(n):
            # points on the crown's ellipsoid (more toward the top: the side seen from above)
            u = rng.uniform(-0.55, 1.0) ** 1 if rng.random() < 0.8 else rng.uniform(-1, 1)
            th = rng.uniform(0, TAU)
            rr = math.sqrt(max(0.0, 1 - u * u))
            surf = np.array([math.cos(th) * rr * Rc, cy + u * hy, math.sin(th) * rr * Rc])
            axis = np.array([0, surf[1], 0])
            out = nrm((surf - axis) / np.array([Rc, hy, Rc]) * np.array([1, 0.6, 1]) + np.array([0, 0.35, 0]))
            base = axis + (surf - axis) * rng.uniform(0.35, 0.6)
            side = nrm(np.cross(np.array([0, 1.0, 0]), out)) if abs(out[1]) < 0.95 else np.array([1.0, 0, 0])
            sz = rng.uniform(1.5, 2.2) * (1 if lod == 0 else 1.45)
            card(g, base, side, out, sz * 0.9, sz, R[pick(R, 'fir', rng)], tint=tuple(np.array([0.58, 0.7, 0.55]) * rng.uniform(0.85, 1.05)), sway=(0.35, 0.8), normal=nrm(out + np.array([0, 0.5, 0])))
        return g
    return lods(build), dict(h=H + 1.0, r=Rc + 0.6, crown=(yc0 + 0.8, Rc, 0.8), shadow=True)


# ------------------------------------------------------------------------------------------------ ground plants
def fern(R, seed, kind):
    rng0 = np.random.default_rng(seed)
    fr = [f'fern{i}' for i in range(5)]

    def build(lod):
        rng = np.random.default_rng(seed + 7)
        g = Geo()
        if kind == 'sword':
            n = (13, 7, 4)[lod]
            for k in range(n):
                yaw = k / n * TAU + rng.uniform(-0.25, 0.25)
                L = rng.uniform(0.75, 1.25)
                rect = fr[int(rng.integers(5))]
                frond(g, heading(yaw, 0) * 0.05, yaw, L, L * aspect(R, rect) * 1.45, rng.uniform(0.8, 1.25), rng.uniform(1.2, 1.9), (4, 3, 1)[lod], R[rect],
                      tint=(0.62, 0.7, 0.55), tip=(1.0, 1.0, 0.88), fold=0.12, sway0=0.0, sway1=1.0)
        elif kind == 'bracken':
            n = (6, 4, 2)[lod]
            for k in range(n):
                yaw = k / n * TAU + rng.uniform(-0.4, 0.4)
                h = rng.uniform(0.35, 0.6)
                base = heading(yaw, 0) * rng.uniform(0.05, 0.25)
                top = base + np.array([0, h, 0]) + heading(yaw, 0) * 0.12
                if lod == 0:
                    tube(g, [base, (base + top) / 2 + heading(yaw, 0) * 0.03, top], [0.012, 0.01, 0.008], 3, R['shoot1'], 0.5, tint=(0.5, 0.5, 0.3), sway=[0, 0.3, 0.5])
                L = rng.uniform(0.9, 1.35)
                rect = fr[int(rng.integers(5))]
                frond(g, top, yaw, L, L * aspect(R, rect) * 2.6, rng.uniform(0.2, 0.5), rng.uniform(0.5, 0.85), (4, 2, 1)[lod], R[rect],
                      tint=(0.72, 0.8, 0.55), tip=(1.05, 1.02, 0.78), fold=0.1, sway0=0.5, sway1=1.0, up_bias=0.6)
        else:  # 'low': leafy sprigs in a rosette
            n = (8, 5, 3)[lod]
            for k in range(n):
                yaw = k / n * TAU + rng.uniform(-0.3, 0.3)
                rect = pick(R, 'sprig', rng)
                h = rng.uniform(0.32, 0.55)
                w = h * aspect(R, rect)
                out = heading(yaw, 0)
                tilt = rng.uniform(0.3, 0.75)
                upv = np.array([0, math.cos(tilt), 0]) + out * math.sin(tilt)
                side = nrm(np.cross(np.array([0, 1.0, 0]), out))
                card(g, out * 0.04, side, upv, w, h, R[rect], tint=(0.75, 0.82, 0.62), sway=(0.0, 0.8), normal=nrm(np.cross(side, upv) + np.array([0, 0.7, 0])))
        return g
    h = {'sword': 1.1, 'bracken': 1.1, 'low': 0.55}[kind]
    return lods(build), dict(h=h, r={'sword': 1.0, 'bracken': 1.4, 'low': 0.5}[kind], shadow=kind != 'low')


def horsetail(R, seed):
    def build(lod):
        rng = np.random.default_rng(seed)
        g = Geo()
        n = (38, 16, 7)[lod]
        for k in range(n):
            a = rng.uniform(0, TAU)
            d = math.sqrt(rng.random()) * 0.5
            p = np.array([math.sin(a) * d, -0.02, math.cos(a) * d])
            rect = pick(R, 'shoot', rng)
            h = rng.uniform(0.65, 1.45) * (1.1 - d * 0.5)
            w = h * aspect(R, rect) * 1.5
            yaw = rng.uniform(0, TAU)
            out = heading(a, 0)
            lean = rng.uniform(0.04, 0.22) * (0.5 + d)
            upv = np.array([0, math.cos(lean), 0]) + out * math.sin(lean)
            side = heading(yaw, 0)
            side = nrm(side - upv * np.dot(side, upv))
            tw = rng.uniform(0.85, 1.1)
            card(g, p, side, upv, w, h, R[rect], tint=(0.75 * tw, 0.9 * tw, 0.62 * tw), sway=(0.0, 0.75), normal=nrm(np.cross(side, upv) + np.array([0, 0.5, 0])))
            if lod == 0 and k % 2 == 0:
                side2 = nrm(np.cross(upv, side))
                card(g, p, side2, upv, w, h, R[rect], tint=(0.75 * tw, 0.9 * tw, 0.62 * tw), sway=(0.0, 0.75), normal=nrm(np.cross(side2, upv) + np.array([0, 0.5, 0])))
        return g
    return lods(build), dict(h=1.5, r=0.7, shadow=False)


def reeds(R, seed, dry=0.2):
    def build(lod):
        rng = np.random.default_rng(seed)
        g = Geo()
        n = (34, 14, 6)[lod]
        for k in range(n):
            a = rng.uniform(0, TAU)
            d = math.sqrt(rng.random()) * 0.55
            p = np.array([math.sin(a) * d, -0.05, math.cos(a) * d])
            rect = pick(R, 'blade', rng)
            L = rng.uniform(1.0, 2.2) * (1.1 - d * 0.4)
            w = rng.uniform(0.05, 0.085)
            dr = rng.random() < dry
            tint = (0.9, 0.82, 0.6) if dr else (0.7, 0.86, 0.55)
            frond(g, p, a + rng.uniform(-0.6, 0.6), L, w, rng.uniform(1.3, 1.52), rng.uniform(0.35, 1.3), (4, 2, 1)[lod], R[rect],
                  tint=tuple(x * 0.75 for x in tint), tip=tint, fold=0.04, sway0=0.0, sway1=1.0, up_bias=0.3, power=2.0)
        return g
    return lods(build), dict(h=2.2, r=0.8, shadow=False)


def grass(R, seed):
    def build(lod):
        rng = np.random.default_rng(seed)
        g = Geo()
        n = (4, 2, 0)[lod]
        if not n:
            return None
        off = rng.uniform(0, TAU)
        for k in range(n):
            rect = pick(R, 'grass', rng)
            w = rng.uniform(0.55, 0.85)
            h = w * aspect(R, rect) ** -1 * 1.0
            h = min(h, 0.6)
            yaw = off + k / n * math.pi + rng.uniform(-0.2, 0.2)
            side = heading(yaw, 0)
            tilt = rng.uniform(-0.25, 0.25)
            fwd = nrm(np.cross(side, np.array([0, 1.0, 0])))
            upv = np.array([0, math.cos(tilt), 0]) + fwd * math.sin(tilt)
            tw = rng.uniform(0.85, 1.1)
            card(g, np.array([0, -0.04, 0]) + rng.normal(0, 0.08, 3) * np.array([1, 0, 1]), side, upv, w, h, R[rect], tint=(0.8 * tw, 0.9 * tw, 0.7 * tw), sway=(0.0, 1.0), normal=nrm(np.array([0, 1.0, 0]) + fwd * 0.3))
        return g
    return lods(build), dict(h=0.6, r=0.5, shadow=False)


def shrub(R, seed):
    """one leafy clump of a browse shrub (the game draws eight per shrub and hides them bite by bite)"""
    def build(lod):
        rng = np.random.default_rng(seed)
        g = Geo()
        n = (11, 6, 3)[lod]
        for k in range(n):
            nn = nrm(np.array([rng.uniform(-1, 1), rng.uniform(-0.15, 1), rng.uniform(-1, 1)]))
            c = nn * 0.5
            t1 = nrm(np.cross(np.array([0, 1.0, 0]), nn)) if abs(nn[1]) < 0.95 else np.array([1.0, 0, 0])
            t2 = np.cross(nn, t1)
            sz = rng.uniform(0.7, 0.95) * (1 if lod == 0 else 1.25)
            tw = 0.75 + max(0.0, nn[1]) * 0.35
            card(g, c, t1, t2, sz, sz, R['leafclump'], tint=(tw * 0.9, tw, tw * 0.85), sway=(0.4 + nn[1] * 0.2, 0.6 + nn[1] * 0.3), normal=nn, base=False)
        return g
    return lods(build), dict(h=1.2, r=0.9, shadow=True)


# ------------------------------------------------------------------------------------------------ dead wood
def _moss_up(g, k=1.0, base=0.0):
    """moss amount in colour alpha: on what faces up"""
    for C, N in zip(g.C, g.N):
        C[:, 3] = np.clip(base + k * np.clip(N[:, 1], 0, 1) ** 1.5, 0, 1)
    return g


def _displace(g, strength, scale, kind='CLOUDS', name='d'):
    """bark lumps and knots: Blender's displace modifier with a procedural texture"""
    import bpy
    o = to_blender(g, name)
    tex = bpy.data.textures.new(name + 't', kind)
    tex.noise_scale = scale
    if kind == 'CLOUDS':
        tex.noise_depth = 2
    m = o.modifiers.new('disp', 'DISPLACE')
    m.texture = tex
    m.strength = strength
    m.mid_level = 0.5
    m.texture_coords = 'LOCAL'
    out = from_blender(o)
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.textures.remove(tex)
    return out


def log(R, seed):
    rng = np.random.default_rng(seed)
    L = rng.uniform(4.0, 8.0)
    r = rng.uniform(0.24, 0.42)
    n = int(L / 0.45)
    path = bend_path((-L / 2, r * 0.7, 0), (L / 2, r * 0.75, 0), n, sag=-0.04 * L, side=(0, 0, rng.uniform(-0.25, 0.25)), rng=rng, jitter=0.02)
    radii = [r * (1.05 - 0.15 * k / n) * (1 + 0.06 * math.sin(k * 1.7 + seed)) for k in range(n + 1)]
    g0 = Geo()
    tube(g0, path[::-1], radii[::-1], 12, R['brown'], vpm(r), tint=(0.72, 0.66, 0.58), cap=R['rings'], wobble=0.08, seed=seed)
    tube(g0, path, radii, 12, R['brown'], vpm(r), tint=(0.72, 0.66, 0.58), cap=R['rings'], wobble=0.0, seed=seed)
    g0 = _displace(g0, 0.06, 0.35, 'CLOUDS', f'log{seed}')
    _moss_up(g0, 0.95)
    out = {0: g0, 1: _moss_up(decimate(g0, 0.3, f'logd{seed}'), 0.95), 2: _moss_up(decimate(g0, 0.08, f'logdd{seed}'), 0.95)}
    return out, dict(h=r * 2, r=L / 2 + 0.3, shadow=True, rigid=True)


def stump(R, seed):
    rng = np.random.default_rng(seed)
    H = rng.uniform(0.6, 1.3)
    r = rng.uniform(0.3, 0.5)
    sides, rings_ = 14, 6
    g = Geo()
    P, N, UV, C, I = [], [], [], [], []
    top_y = []
    for j in range(rings_ + 1):
        y = -0.15 + (H + 0.15) * j / rings_
        for i in range(sides + 1):
            th = i / sides * TAU
            flare = 1 + 0.55 * max(0.0, math.cos(th * 5 + seed)) ** 6 * max(0.0, 1 - (y + 0.15) / 0.55) + 0.25 * max(0.0, 1 - (y + 0.15) / 0.3)
            jag = rng.uniform(0, 0.28) if j == rings_ and i < sides else 0
            if j == rings_ and i == sides:
                jag = top_y[0] - y
            rr = r * flare * (1 + 0.05 * math.sin(th * 3 + y * 4))
            d = np.array([math.cos(th), 0, math.sin(th)])
            P.append(d * rr + np.array([0, y + jag, 0]))
            N.append(d)
            UV.append([R['brown'][0] + (R['brown'][2] - R['brown'][0]) * i / sides, (y + 0.15) * vpm(r)])
            C.append([0.7, 0.64, 0.56, 0])
            if j == rings_:
                top_y.append(y + jag)
    for j in range(rings_):
        for i in range(sides):
            a, b = j * (sides + 1) + i, (j + 1) * (sides + 1) + i
            I += [a, a + 1, b, a + 1, b + 1, b]
    g.add(P, N, UV, C, I)
    # the broken top: rings, dished
    cap = R['rings']
    Pc, Nc, UVc, Cc, Ic = [[0, H - 0.05, 0]], [[0, 1, 0]], [[(cap[0] + cap[2]) / 2, (cap[1] + cap[3]) / 2]], [[0.85, 0.8, 0.75, 0.2]], []
    for i in range(sides):
        th = i / sides * TAU
        Pc.append([math.cos(th) * r * 0.97, top_y[i] - 0.02, math.sin(th) * r * 0.97])
        Nc.append([0, 1, 0])
        Cc.append([0.85, 0.8, 0.75, 0.2])
        Pc[-1] = list(Pc[-1])
        UVc.append([cap[0] + (cap[2] - cap[0]) * (0.5 + 0.5 * math.cos(th)), cap[1] + (cap[3] - cap[1]) * (0.5 + 0.5 * math.sin(th))])
    for i in range(sides):
        Ic += [0, 1 + (i + 1) % sides, 1 + i]
    g.add(Pc, Nc, UVc, Cc, Ic)
    g = _displace(g, 0.05, 0.3, 'CLOUDS', f'stump{seed}')
    _moss_up(g, 0.8, 0.05)
    return {0: g, 1: _moss_up(decimate(g, 0.35, f'stumpd{seed}'), 0.8, 0.05), 2: _moss_up(decimate(g, 0.12, f'stumpdd{seed}'), 0.8, 0.05)}, dict(h=H, r=r * 1.6, shadow=True, rigid=True)


def branch(R, seed):
    rng = np.random.default_rng(seed)
    L = rng.uniform(1.8, 3.4)
    yaw = rng.uniform(0, TAU)

    def build(lod):
        g = Geo()
        sides = (5, 3, 0)[lod]
        if not sides:
            return None
        rr = np.random.default_rng(seed)
        a = np.array([-L / 2, 0.06, 0])
        b = np.array([L / 2, 0.05, 0])
        main = bend_path(a, b, 5, sag=-0.04, side=(0, 0, 0.15), rng=rr, jitter=0.03)
        tube(g, main, list(np.linspace(0.07, 0.025, 6)), sides, R['brown'], vpm(0.06), tint=(0.62, 0.58, 0.52))
        for k in range(3):
            t = rr.uniform(0.25, 0.8)
            p = main[0] + (main[-1] - main[0]) * t
            d = heading(rr.uniform(-1.2, 1.2) + math.pi / 2 * (1 if k % 2 else -1), 0)
            q = p + d * rr.uniform(0.4, 1.0) + np.array([0, rr.uniform(0.0, 0.15), 0])
            tube(g, bend_path(p, q, 2, sag=-0.03), [0.03, 0.02, 0.012], sides, R['brown'], vpm(0.03), tint=(0.6, 0.56, 0.5))
        _moss_up(g, 0.4)
        return g
    return lods(build), dict(h=0.3, r=L / 2 + 0.6, shadow=True, rigid=True)


# ------------------------------------------------------------------------------------------------ stone
def boulder(seed, slab=False):
    """a weathered boulder (or a slab of outcrop rock): a subdivided solid displaced by Blender's voronoi and cloud
    textures, flattened where it sits; drawn with the ground's rock and moss (no uvs: mapped in world space)"""
    import bmesh
    import bpy
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    if slab:
        bmesh.ops.create_cube(bm, size=2.0)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
        sc = (rng.uniform(1.6, 2.2), rng.uniform(0.45, 0.7), rng.uniform(1.0, 1.5))
    else:
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        sc = (rng.uniform(0.95, 1.3), rng.uniform(0.6, 0.85), rng.uniform(0.85, 1.15))
    bmesh.ops.scale(bm, vec=sc, verts=bm.verts[:])
    me = bpy.data.meshes.new(f'rock{seed}')
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    o = bpy.data.objects.new(f'rock{seed}', me)
    bpy.context.scene.collection.objects.link(o)
    # (the textures are read in world space: each boulder sits somewhere else in the noise)
    o.location = (seed * 1.7, 0, seed * 0.9)
    t1 = bpy.data.textures.new(f'rv{seed}', 'VORONOI')
    t1.noise_scale = 0.55 if slab else 0.7
    t2 = bpy.data.textures.new(f'rc{seed}', 'CLOUDS')
    t2.noise_scale = 0.35
    t2.noise_depth = 3
    for tex, s in ((t1, 0.3 if slab else 0.28), (t2, 0.14)):
        m = o.modifiers.new(tex.name, 'DISPLACE')
        m.texture = tex
        m.strength = s
        m.texture_coords = 'GLOBAL'
    bpy.context.view_layer.update()
    g = from_blender(o)
    bpy.data.objects.remove(o, do_unlink=True)
    for t in (t1, t2):
        bpy.data.textures.remove(t)
    P, N, UV, C, I = g.arrays()
    # sit on the ground: flatten what is below, the base a little under y = 0, unit radius
    yb = np.percentile(P[:, 1], 12)
    low = P[:, 1] < yb
    P[low, 1] = yb + (P[low, 1] - yb) * 0.25
    P[:, 1] -= yb + 0.06
    P /= max(np.abs(P[:, 0]).max(), np.abs(P[:, 2]).max())
    UV[:] = 0
    C[:, :3] = 1
    C[:, 3] = np.clip(np.clip(N[:, 1], 0, 1) ** 1.4 * 1.1, 0, 1)
    g = Geo()
    g.add(P, N, UV, C, I)
    return {0: g, 1: decimate(g, 0.3, f'rk1{seed}'), 2: decimate(g, 0.09, f'rk2{seed}')}, dict(h=float(P[:, 1].max()), r=1.0, shadow=True, rigid=True, rock=True)


# ------------------------------------------------------------------------------------------------ bones
def skeleton(R, seed):
    """a big animal's bones, picked over: skull and jaw, a run of vertebrae, a fan of ribs, a pelvis, a femur"""
    import bpy
    rng = np.random.default_rng(seed)
    mb = bpy.data.metaballs.new(f'skel{seed}')
    mb.resolution = 0.07
    mb.threshold = 0.6

    def el(kind, co, r, size=(1, 1, 1), rot=None, neg=False):
        e = mb.elements.new(type=kind)
        e.co = co
        e.radius = r
        if kind in ('ELLIPSOID', 'CAPSULE', 'CUBE'):
            e.size_x, e.size_y, e.size_z = size
        if rot is not None:
            e.rotation = rot
        e.use_negative = neg
        return e

    from mathutils import Quaternion
    # skull: cranium, snout, brow; eye sockets and nostrils cut out
    el('ELLIPSOID', (0, 0.32, -0.15), 0.42, (1.0, 0.75, 1.1))
    el('CAPSULE', (0, 0.24, 0.45), 0.22, (0.55, 1, 1), Quaternion((0, 1, 0), math.pi / 2))
    el('BALL', (0.18, 0.42, 0.1), 0.16, neg=True)
    el('BALL', (-0.18, 0.42, 0.1), 0.16, neg=True)
    el('BALL', (0, 0.3, 0.95), 0.1, neg=True)
    # lower jaw lying beside it
    el('CAPSULE', (0.55, 0.06, 0.35), 0.09, (0.6, 1, 1), Quaternion((0, 1, 0), math.pi / 2 + 0.3))
    # vertebrae down the spine
    for k in range(11):
        z = -0.75 - k * 0.32
        x = math.sin(k * 0.35) * 0.35
        el('ELLIPSOID', (x, 0.14, z), 0.17, (1, 0.8, 0.7))
        el('CAPSULE', (x, 0.3, z), 0.05, (0.12, 1, 1), Quaternion((0, 0, 1), math.pi / 2))
    # pelvis
    el('ELLIPSOID', (0.4, 0.2, -4.4), 0.45, (1.2, 0.5, 0.9))
    # femur
    el('CAPSULE', (1.3, 0.1, -4.2), 0.11, (0.65, 1, 1), Quaternion((0, 1, 0), 0.7))
    o = bpy.data.objects.new(f'skel{seed}', mb)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    eo = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(eo)
    mo = bpy.data.objects.new(f'skm{seed}', me)
    bpy.context.scene.collection.objects.link(mo)
    me.shade_smooth()
    g = from_blender(mo)
    bpy.data.objects.remove(mo, do_unlink=True)
    bpy.data.objects.remove(o, do_unlink=True)
    # ribs: curved tubes arching from the spine, some fallen flat
    rb = Geo()
    for k in range(9):
        z = -1.2 - k * 0.3
        x = math.sin((k + 1.3) * 0.35) * 0.35
        for s in (-1, 1):
            if rng.random() < 0.18:
                continue
            fallen = rng.random() < 0.45
            pts = []
            for j in range(6):
                t = j / 5
                a = t * 2.3
                if fallen:
                    p = (x + s * (0.15 + t * 1.3), 0.06 + 0.05 * math.sin(t * 3), z - t * 0.25)
                else:
                    p = (x + s * (0.1 + math.sin(a) * 0.85), 0.2 + math.sin(t * math.pi) * 0.75 - t * 0.2, z - t * 0.12)
                pts.append(np.array(p))
            tube(rb, pts, [0.045, 0.04, 0.035, 0.03, 0.025, 0.02], 5, R['bone'], 0.4, tint=(0.95, 0.92, 0.86))
    P, N, UV, C, I = g.arrays()
    u0, v0, u1, v1 = R['bone']
    UV[:, 0] = u0 + (u1 - u0) * ((P[:, 0] * 0.4 + P[:, 1] * 0.3) % 1.0)
    UV[:, 1] = v0 + (v1 - v0) * ((P[:, 2] * 0.25) % 1.0)
    C[:] = (0.95, 0.92, 0.86, 0.0)
    g = Geo()
    g.add(P, N, UV, C, I)
    g.extend(rb)
    for Cc in g.C:
        Cc[:, 3] = 0.0
    P2 = np.concatenate(g.P)
    zc = (P2[:, 2].max() + P2[:, 2].min()) / 2
    for Pp in g.P:
        Pp[:, 2] -= zc
    return {0: g, 1: decimate(g, 0.3, f'bn1{seed}'), 2: decimate(g, 0.08, f'bn2{seed}')}, dict(h=1.2, r=3.2, shadow=True, rigid=True)
