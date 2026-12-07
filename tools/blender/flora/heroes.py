"""The planet's hero plants, built with the flora kit (flib.py) like species.py: the carnivores and the alien growth,
each with its mechanism modelled so it can be seen working from the RTS camera.

  snaptrap   winged petioles ending in hinged jaws (LOBE outside, HVEIN inside: the glandular throat glows at night),
             interlocking cilia on the rims; a flower scape over the rosette. The jaws swing shut on their hinge on the
             per-plant closure (flora.ts traps), teeth and all.
  pitcher    tall trumpets and squat ground pitchers on tendrils: ribbed peristome rims (glowing ribs), translucent
             windows, nectar-specked throats over a glowing pool, and a hinged lid (closes over the mouth on closure).
  sundew     spoon rosettes, rising strap leaves and thread leaves bristling with tentacles (TENTACLE) tipped by drops of
             glue (DEW: they glint by day and glow at night) that curl in over prey.
  sail       a bulbous root, scaly spines fanning out and veined membranes stretched between them (MEMBRANE: the veins
             glow), glowing beads on the spine tips.
  lure       spiral stalks to a pulsing faceted bulb (GLOW) in a ruff of veined membranes, angler stalks dangling theirs,
             filaments of glowing beads.
  bloom      flowering herbs: petals that open by day and close round a glowing heart at night (PETAL round a VEIN
             centre), nodding bells with glowing clappers, buds and seed clocks.
  lily       slit pads with glowing radial veins, upturned rims, water lilies closing over their hearts at night.
  crust      thermophile mats round hot springs: banded, cracked, glowing specks.

Sizes: each variant names its reference size (G.href), so the game scales every variant of a family alike from the
species' height (a lily's and a crust's h is their spread).
"""
from __future__ import annotations

import math

import numpy as np

from flib import (TAU, BARK, LEAF, PETAL, GLOW, SOLID, STEM, LOBE, TENTACLE, MEMBRANE, LIQUID, DEW, LUM, VEIN, HVEIN,
                  R_BARK, R_LEAF, R_LEAF2, R_ACC, R_GLOW, R_STEM, R_PALE, R_ACC2, Atlas, Canvas, Family, G, Rng, _uv,
                  card, floret, lathe, nrm, paint_bark, paint_leaf, paint_strips, perp, ribbon, rot, spline, tube, v3)

UP = v3(0, 1, 0)
LODS = (0, 1, 2)


def sm(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def horiz(d):
    h = v3(d[0], 0, d[2])
    return nrm(h) if np.linalg.norm(h) > 1e-6 else v3(1, 0, 0)


def az_phase(ax):
    return (math.atan2(ax[2], ax[0]) / TAU) % 1.0


def hinge(open_dir, closed_dir):
    """the phase (azimuth) of the horizontal hinge axis that swings open_dir toward closed_dir: the shader turns
    LOBE / HVEIN vertices about it by closure x 0.95 rad x their flut"""
    k = np.cross(open_dir, closed_dir)
    return az_phase(nrm(v3(k[0], 0, k[2])))


def grid(g, P, UV, out=None, kind=LEAF, col=1.0, flut=0.0, branch=0.0, pivot=None, phase=None):
    """a smooth sheet over a grid of points P[j][i] with uvs UV[j][i]: normals from the grid, turned to face out"""
    J, I = len(P), len(P[0])
    base = g.n
    for j in range(J):
        for i in range(I):
            p = P[j][i]
            du = P[j][min(I - 1, i + 1)] - P[j][max(0, i - 1)]
            dv = P[min(J - 1, j + 1)][i] - P[max(0, j - 1)][i]
            n = np.cross(du, dv)
            o = out(p) if callable(out) else out
            if np.linalg.norm(n) < 1e-12:
                n = o if o is not None else UP
            n = nrm(n)
            if o is not None and float(np.dot(n, o)) < 0:
                n = -n
            g.v(p, n, UV[j][i], col=col(j, i) if callable(col) else col, flut=flut(j, i) if callable(flut) else flut,
                kind=kind, branch=branch, pivot=pivot, phase=phase)
    for j in range(J - 1):
        for i in range(I - 1):
            a = base + j * I + i
            b = a + I
            g.quad(a, a + 1, b + 1, b)


def bead(g, c, r, rect, kind=DEW, pivot=None, phase=None, flut=0.0, sides=3, col=1.0, branch=0.6):
    """a faceted drop (dew, a glowing bead)"""
    c = v3(c)
    kw = dict(kind=kind, pivot=pivot, phase=phase, flut=flut, col=col, branch=branch)
    top = g.v(c + v3(0, r * 1.15, 0), UP, _uv(rect, 0.35, 0.15), **kw)
    bot = g.v(c - v3(0, r * 0.85, 0), -UP, _uv(rect, 0.6, 0.9), **kw)
    eq = []
    for m in range(sides):
        a = m / sides * TAU + float(c[0] * 37 + c[2] * 11)
        d = v3(math.cos(a), 0, math.sin(a))
        eq.append(g.v(c + d * r, d, _uv(rect, 0.5 + 0.4 * math.cos(a), 0.5), **kw))
    for m in range(sides):
        g.tri(top, eq[m], eq[(m + 1) % sides])
        g.tri(bot, eq[(m + 1) % sides], eq[m])


def strap_rosette(g, rect, n, L, w, r, up=0.55, lift=0.0, cols=3, seg=2):
    """strap leaves arching out from the crown (rect: cols drawings side by side)"""
    for k in range(n):
        ang = k / n * TAU + r.r(-0.3, 0.3)
        d = v3(math.cos(ang), 0, math.sin(ang))
        LL = L * r.r(0.75, 1.1)
        pts = [d * LL * t * 0.8 + v3(0, lift + LL * (up * t - 0.75 * up * t * t), 0) for t in [i / seg for i in range(seg + 1)]]
        q = k % cols
        sub = (rect[0] + (rect[2] - rect[0]) * q / cols, rect[1], rect[0] + (rect[2] - rect[0]) * (q + 1) / cols, rect[3])
        ribbon(g, pts, [w * (1 - 0.55 * t) for t in [i / seg for i in range(seg + 1)]], [nrm(np.cross(d, UP))] * len(pts), sub,
               kind=LEAF, branch=(0, 0.5), fold=0.4, phase=r.r(0, 1), nfn=lambda p, t, d=d: nrm(d * 0.45 + UP),
               colfn=lambda p, t: 0.55 + 0.45 * t)


def stem_rect(a, name, w=6, h=32, seed=1):
    a.add(name, paint_bark(w, h, 'stem', Rng(seed), role=R_STEM, base=3))


# ================================================================================================ snap trap
def snaptrap(seed=211):
    a = Atlas(64)
    rr = Rng(seed)
    # a winged petiole: a narrow stalk widening into a heart-shaped wing under the trap
    pc = Canvas(12, 32)
    for y in range(32):
        t = 1 - (y + 0.5) / 32
        hw = 1.1 + 4.7 * sm(0.2, 0.85, t) * (1 - 0.4 * sm(0.9, 1.0, t))
        for x in range(12):
            d = abs(x + 0.5 - 6)
            if d > hw:
                continue
            s = 3 + (1 if x < 6 else 0)
            if d < 0.7:
                s = 2
            elif (y + int(d * 1.7)) % 5 == 0:
                s = 2
            if d > hw - 1:
                s = 2 if x >= 6 else 4
            pc.put(x, y, s, R_LEAF if t > 0.15 else R_LEAF2)
    a.add('pet', pc)
    # the lobe's outer face (u along the hinge, v from the rim (top) to the hinge (bottom)): veins fanning from the
    # midrib, the red rim showing over the edge
    lo = Canvas(16, 12)
    for y in range(12):
        for x in range(16):
            w = 1 - (y + 0.5) / 12
            if w > 0.84:
                lo.put(x, y, 3 if x % 3 else 2, R_ACC)
                continue
            s = 3 + (1 if w > 0.45 and (x * 3 + y) % 7 == 0 else 0)
            if (x + int(w * 6)) % 4 == 0:
                s = 2
            if y > 9:
                s = 2
            lo.put(x, y, s, R_LEAF2 if w < 0.25 else R_LEAF)
    a.add('lout', lo)
    # the glandular inside: the accent's flesh, a paler nectar band under the rim, gland dots and trigger hairs that
    # glow at night (GLOW texels of a vein drawing)
    li = Canvas(16, 12)
    for y in range(12):
        for x in range(16):
            w = 1 - (y + 0.5) / 12
            li.put(x, y, 2 if w < 0.35 else 3, R_ACC)
            if w > 0.82:
                li.put(x, y, 4, R_ACC2)
    for x in range(1, 15, 2):
        li.put(x, 2, 4, R_GLOW)
    for k in range(11):
        x, y = rr.i(1, 14), rr.i(4, 10)
        li.put(x, y, rr.pick([4, 5, 6]), R_GLOW)
    for x in (4, 8, 12):
        li.put(x, 6, 6, R_GLOW)
        li.put(x, 7, 5, R_GLOW)
    a.add('lin', li, vein=True)
    tc = Canvas(3, 8)
    for y in range(8):
        for x in range(3):
            tc.put(x, y, 5 if y < 3 else 4 if x == 1 else 3, R_PALE if y < 5 else R_LEAF2)
    a.add('tooth', tc)
    stem_rect(a, 'stem', 6, 32, seed)
    fl = Canvas(10, 10)
    floret(fl, 5, 5, 4, R_PALE, Rng(seed + 3), petals=5, eye_role=R_ACC2)
    a.add('flw', fl)
    a.pack()
    fam = Family('snaptrap', a, 'winged petioles ending in hinged jaws with interlocking cilia (they snap shut), glowing glandular throats, a flower scape')
    for v in range(3):
        H = [0.42, 0.36, 0.5][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            g.href = H * 1.35
            n = [[6, 7, 5][v], 4, 3][lod]
            for k in range(n):
                az = k / n * TAU + r.r(-0.25, 0.25)
                el = r.r(0.3, 0.58)
                L = H * r.r(0.85, 1.0) * (1.0 if k == 0 else r.r(0.85, 1.0)) * (1.08 if lod == 2 else 1)
                dv = v3(math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el))
                ax = horiz(dv)
                side = nrm(np.cross(UP, ax))
                seg = [4, 3, 2][lod]
                pts = [dv * L * 0.42 * t + v3(0, 0.008 + L * 0.06 * math.sin(math.pi * t) * (1 - t), 0) for t in [i / seg for i in range(seg + 1)]]
                h0 = pts[-1]
                ribbon(g, pts, [0.004 + L * 0.11 * sm(0.15, 1.0, t) for t in [i / seg for i in range(seg + 1)]], [side] * len(pts),
                       a.rect('pet'), kind=LEAF, branch=(0, 0.3), fold=0.22, phase=r.r(0, 1), flut=(0.0, 0.3),
                       colfn=lambda p, t: 0.7 + 0.3 * t)
                tl, tw = L * 0.52, L * 0.27
                U, Wn = [6, 4, 3][lod], [3, 2, 1][lod]
                for sg in (1, -1):
                    lobeN = rot(UP, ax, sg * 1.0)
                    inward = rot(lobeN, ax, -sg * math.pi / 2)
                    ph = hinge(lobeN, UP)
                    P = [[h0 + ax * tl * (i / U) + (lobeN * (j / Wn) + inward * 0.32 * (j / Wn) ** 2) * tw * math.sin(math.pi * (0.04 + i / U * 0.92)) ** 0.7
                          for i in range(U + 1)] for j in range(Wn + 1)]
                    for inner in (False, True):
                        off = inward * (0.0012 if inner else -0.0012)
                        rect = a.rect('lin' if inner else 'lout')
                        grid(g, [[p + off for p in row] for row in P], [[_uv(rect, i / U, 1 - j / Wn) for i in range(U + 1)] for j in range(Wn + 1)],
                             out=inward if inner else -inward, kind=HVEIN if inner else LOBE, col=1.0 if inner else 0.88,
                             flut=1.0, branch=0.35, pivot=tuple(h0), phase=ph)
                    # cilia along the free rim (offset half a tooth between the lobes, so they interlock when shut)
                    nt = [11, 6, 0][lod]
                    rect = a.rect('tooth')
                    for m in range(nt):
                        u = (m + (0.25 if sg > 0 else 0.75)) / nt
                        prof = math.sin(math.pi * (0.04 + u * 0.92)) ** 0.7
                        at = h0 + ax * tl * u + (lobeN + inward * 0.32) * tw * prof
                        ln = tw * 0.5 * (0.45 + prof * 0.55)
                        tip = at + nrm(lobeN + inward * 0.22) * ln
                        sd = ax * tl * 0.022
                        kw = dict(kind=LOBE, flut=1.0, pivot=tuple(h0), phase=ph, branch=0.35)
                        g.tri(g.v(at - sd, inward, _uv(rect, 0, 1), **kw), g.v(at + sd, inward, _uv(rect, 1, 1), **kw), g.v(tip, inward, _uv(rect, 0.5, 0), **kw))
            # the flower scape: a bare stalk over the traps (out of the jaws' reach) with a few white flowers
            if v != 1 and lod < 2:
                top = v3(r.r(-0.04, 0.04), H * 1.35, r.r(-0.04, 0.04))
                st = spline([v3(0, 0, 0), v3(top[0] * 0.3, H * 0.7, top[2] * 0.3), top], [3, 2][lod])
                tube(g, st, [0.0055, 0.0045, 0.0035], 3, a.rect('stem'), (6, 32), STEM, (0, 0.6), cap=False)
                nf = [4, 0, 5][v] if lod == 0 else 2
                for f in range(nf):
                    fa = f / nf * TAU + r.r(0, 1)
                    d = v3(math.cos(fa), 0, math.sin(fa))
                    c = top + d * 0.028 + v3(0, r.r(-0.012, 0.012), 0)
                    s = 0.021
                    card(g, c, d * s, nrm(np.cross(UP, d)) * s, a.rect('flw'), kind=PETAL, pivot=tuple(c), branch=0.8,
                         flut=(0.2, 0.5), nfn=lambda q: UP)
            fam.add(g, v, lod)
    return fam


# ================================================================================================ pitcher
def pitcher(seed=223):
    a = Atlas(128)
    rr = Rng(seed)
    # the skin wrapped round (u round, v from the lip (top) to the foot (bottom)): green below, the accent rising up
    # in veins, translucent windows under the lip
    sk = Canvas(24, 32)
    for y in range(32):
        t = 1 - (y + 0.5) / 32
        for x in range(24):
            vein = x % 4 == 0
            edge = 0.38 + 0.09 * math.sin(x * 0.9 + 1.3)
            if t < edge:
                sk.put(x, y, 2 if vein else 3 + (1 if x % 4 == 1 else 0), R_LEAF)
            else:
                sk.put(x, y, 2 if vein else (4 if (t > 0.78 and x % 4 == 2) else 3), R_ACC)
    for k in range(16):
        x, y = rr.i(0, 22), rr.i(2, 9)
        sk.put(x, y, 5, R_PALE)
        sk.put(x + 1, y, 4, R_PALE)
        sk.put(x, y + 1, 4, R_ACC2)
    a.add('skin', sk)
    # the peristome rolled round the mouth: ribs, every third one glowing
    rm = Canvas(24, 6)
    for y in range(6):
        for x in range(24):
            if x % 3 == 0:
                rm.put(x, y, 5 if 0 < y < 5 else 4, R_GLOW)
            else:
                rm.put(x, y, (3 if x % 3 == 1 else 2) + (1 if y == 1 else 0), R_ACC)
    a.add('rim', rm, vein=True)
    # the throat: dark flesh, nectar specks glowing under the lip
    th = Canvas(16, 16)
    for y in range(16):
        for x in range(16):
            th.put(x, y, 1 if y > 6 else 2, R_ACC)
    for k in range(18):
        x, y = rr.i(0, 15), rr.i(0, 6)
        th.put(x, y, rr.pick([4, 5, 6]), R_GLOW)
    a.add('throat', th, vein=True)
    pl = Canvas(8, 8)
    for y in range(8):
        for x in range(8):
            pl.put(x, y, 3 + (1 if (x + y * 2) % 5 == 0 else 0) + (1 if (x, y) in ((2, 2), (3, 2), (5, 5)) else 0), R_GLOW)
    a.add('pool', pl)
    lt = Canvas(16, 16)
    paint_leaf(lt, 8, 15.5, -math.pi / 2, 15, 7.2, 'heart', base=3, role=R_ACC, rib=True)
    for y in range(2, 14, 3):
        for x in range(16):
            if lt.a[y, x] and (x + y) % 4 == 0:
                lt.put(x, y, 2, R_LEAF2)
    a.add('lidt', lt)
    lb = Canvas(16, 16)
    m = paint_leaf(lb, 8, 15.5, -math.pi / 2, 15, 7.2, 'heart', base=3, role=R_ACC2, rib=True)
    for k in range(30):
        x, y = rr.i(1, 14), rr.i(1, 13)
        if m[y, x]:
            lb.put(x, y, rr.pick([4, 5, 6]), R_GLOW)
    a.add('lidb', lb, vein=True)
    a.add('strap', paint_strips(24, 40, 3, 'strap', Rng(seed + 1), p2=0.25))
    stem_rect(a, 'stem', 6, 32, seed + 2)
    a.pack()
    fam = Family('pitcher', a, 'tall trumpets and squat ground pitchers on tendrils: ribbed glowing rims, windows, a glowing pool, hinged lids')
    TRUMP = [(0.3, 0.0), (0.42, 0.22), (0.58, 0.5), (0.78, 0.76), (0.96, 0.92), (1.04, 1.0)]
    SQUAT = [(0.32, 0.0), (0.82, 0.12), (1.0, 0.34), (0.9, 0.56), (0.66, 0.76), (0.7, 0.9), (0.8, 1.0)]

    def one(g, r, lod, c, ph, pr, prof, lean, front):
        axis = nrm(UP + horiz(lean) * float(np.linalg.norm(lean)))
        sides = [10, 7, 5][lod]
        pp = prof if lod < 2 else [prof[0], prof[len(prof) // 2], prof[-1]]
        lathe(g, [c, c + axis], [(q * pr, y * ph) for (q, y) in pp], sides, a.rect('skin'), kind=SOLID,
              colfn=lambda p, t: 0.62 + 0.38 * t, branch=0.25, pivot=(0, 0, 0))
        top = c + axis * ph
        rmz = pp[-1][0] * pr
        # the peristome: a rolled, ribbed lip
        roll = max(0.006, pr * 0.16)
        lathe(g, [top - axis * roll, top + axis], [(rmz * 0.88, 0.0), (rmz + roll * 0.5, roll * 1.25), (rmz + roll * 1.1, roll * 0.95), (rmz + roll * 0.9, 0.0)][:4 if lod < 2 else 3],
              [10, 7, 5][lod], a.rect('rim'), kind=VEIN, branch=0.3, pivot=(0, 0, 0))
        # the throat down to the pool
        lathe(g, [top - axis * ph * 0.34, top], [(rmz * 0.55, 0.0), (rmz * 0.8, ph * 0.2), (rmz * 0.9, ph * 0.34)], sides, a.rect('throat'),
              kind=VEIN, nfn=lambda p, nn, t: -nn, branch=0.25, pivot=(0, 0, 0))
        pc = top - axis * ph * 0.3
        rc = a.rect('pool')
        ctr = g.v(pc, UP, _uv(rc, 0.5, 0.5), kind=LIQUID, branch=0.25, pivot=(0, 0, 0))
        e1 = perp(axis)
        e2 = nrm(np.cross(axis, e1))
        ring = [g.v(pc + (e1 * math.cos(j / sides * TAU) + e2 * math.sin(j / sides * TAU)) * rmz * 0.6, UP,
                    _uv(rc, 0.5 + 0.45 * math.cos(j / sides * TAU), 0.5 + 0.45 * math.sin(j / sides * TAU)), kind=LIQUID, branch=0.25, pivot=(0, 0, 0)) for j in range(sides + 1)]
        for j in range(sides):
            g.tri(ctr, ring[j], ring[j + 1])
        # the lid: hinged at the back of the lip, leaning over the mouth; it swings down over it on closure
        back = -horiz(front)
        hp = top + back * (rmz + roll * 0.6) + axis * roll
        dopen = nrm(UP * math.sin(math.radians(58)) - back * math.cos(math.radians(58)))
        ph_l = hinge(dopen, nrm(-back - UP * 0.12))
        sidev = nrm(np.cross(UP, back))
        lw, wd = rmz * 2.5, rmz * 2.3
        J, I = ([3, 2, 1][lod], [2, 2, 1][lod])
        n0 = nrm(np.cross(dopen, sidev))
        if float(np.dot(n0, back + UP * 0.3)) < 0:
            n0 = -n0
        P = [[hp + dopen * lw * (j / J) + sidev * wd * (i / I - 0.5) + n0 * lw * 0.12 * math.sin(math.pi * j / J) - n0 * wd * 0.18 * (2 * i / I - 1) ** 2
              for i in range(I + 1)] for j in range(J + 1)]
        for under in (False, True):
            off = n0 * (-0.0012 if under else 0.0012)
            rect = a.rect('lidb' if under else 'lidt')
            grid(g, [[p + off for p in row] for row in P], [[_uv(rect, i / I, 1 - j / J) for i in range(I + 1)] for j in range(J + 1)],
                 out=-n0 if under else n0, kind=HVEIN if under else LOBE, flut=1.0, branch=0.3, pivot=tuple(hp), phase=ph_l)
        return top

    for v in range(3):
        H = [1.0, 0.55, 0.85][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            g.href = H
            strap_rosette(g, a.rect('strap'), [[6, 7, 6][v], 4, 3][lod], H * [0.32, 0.55, 0.4][v], H * 0.05, r, up=0.5, seg=[2, 2, 1][lod])
            kinds = [['t'] * 5, ['s'] * 4, ['t', 't', 's', 's']][v]
            if lod == 2:
                kinds = kinds[:3]
            elif lod == 1:
                kinds = kinds[:4]
            n = len(kinds)
            for k, kd in enumerate(kinds):
                ang = k / n * TAU + r.r(-0.35, 0.35)
                d = v3(math.cos(ang), 0, math.sin(ang))
                if kd == 't':
                    ph = H * r.r(0.72, 0.95) * (1.0 if k else 1.05)
                    c = d * H * r.r(0.02, 0.09)
                    one(g, r, lod, c, ph, ph * 0.095, TRUMP, d * r.r(0.12, 0.28), d)
                else:
                    ph = H * r.r(0.48, 0.62) * (0.62 if v == 2 else 1.0)
                    dist = H * r.r(0.42, 0.62) * (0.9 if v == 2 else 1.0)
                    c = d * dist + v3(0, 0.004, 0)
                    # the tendril the pitcher hangs from, coiling down to it
                    tp = spline([v3(0, 0.03, 0), d * dist * 0.5 + v3(0, H * 0.12, 0), d * dist * 0.85 + v3(0, ph * 0.5, 0), c + d * ph * 0.1 + v3(0, ph * 0.7, 0)], [2, 1, 1][lod])
                    if lod < 2:
                        tube(g, tp, [0.006, 0.005, 0.004, 0.0035], 3, a.rect('stem'), (6, 32), STEM, (0, 0.5), cap=False)
                    one(g, r, lod, c, ph, ph * 0.3, SQUAT, d * r.r(0.05, 0.12), d)
            fam.add(g, v, lod)
    return fam


# ================================================================================================ sundew
def sundew(seed=227):
    a = Atlas(64)
    rr = Rng(seed)
    bl = Canvas(10, 16)
    m = paint_leaf(bl, 5, 15.5, -math.pi / 2, 15, 4.7, 'drop', base=3, role=R_ACC, rib=False)
    for k in range(14):
        x, y = rr.i(1, 8), rr.i(1, 11)
        if m[y, x]:
            bl.put(x, y, rr.pick([5, 6]), R_GLOW)
    a.add('blade', bl, vein=True)
    th = Canvas(4, 32)
    for y in range(32):
        for x in range(4):
            th.put(x, y, 3 if x in (1, 2) else 2, R_ACC if y < 24 else R_LEAF2)
    for y in range(1, 22, 3):
        th.put(1 + (y % 2), y, 6, R_GLOW)
    a.add('thread', th, vein=True)
    pt = Canvas(4, 16)
    for y in range(16):
        for x in range(4):
            pt.put(x, y, 3 if x in (1, 2) else 2, R_LEAF2)
    a.add('pet', pt)
    sc = Canvas(2, 6)
    for y in range(6):
        sc.put(0, y, 4, R_ACC)
        sc.put(1, y, 3, R_ACC)
    a.add('stalk', sc)
    dw = Canvas(4, 4)
    for y in range(4):
        for x in range(4):
            dw.put(x, y, 6 if (x, y) == (1, 1) else 5 if x + y < 4 else 4, R_GLOW)
    a.add('dew', dw)
    fl = Canvas(10, 10)
    floret(fl, 5, 5, 4, R_ACC2, Rng(seed + 3), petals=5, eye_role=R_PALE)
    a.add('flw', fl)
    stem_rect(a, 'stem', 4, 32, seed)
    a.pack()
    fam = Family('sundew', a, 'spoon rosettes, rising straps and thread leaves bristling with dew-tipped tentacles that glint by day, glow at night and curl in over prey')

    def tentacle(g, at, lean, ln, toward, lod, side):
        """a glandular hair from at, curling toward `toward` (horizontal) on closure, its drop of glue on the tip"""
        k = nrm(np.cross(UP, toward)) if np.linalg.norm(toward) > 1e-6 else nrm(np.cross(UP, lean))
        ph = az_phase(v3(k[0], 0, k[2]))
        tip = at + lean * ln
        rs = a.rect('stalk')
        nn = nrm(np.cross(lean, side)) if np.linalg.norm(np.cross(lean, side)) > 1e-6 else UP
        if nn[1] < 0:
            nn = -nn
        w = 0.0013 if lod == 0 else 0.002
        kw = dict(kind=TENTACLE, pivot=tuple(at), phase=ph, branch=0.5)
        g.tri(g.v(at - side * w, nn, _uv(rs, 0, 1), flut=0.0, **kw), g.v(at + side * w, nn, _uv(rs, 1, 1), flut=0.0, **kw), g.v(tip, nn, _uv(rs, 0.5, 0), flut=1.0, **kw))
        bead(g, tip, 0.0042 if lod == 0 else 0.0055, a.rect('dew'), kind=DEW, pivot=tuple(at), phase=ph, flut=1.0, sides=3 if lod == 0 else 2)

    for v in range(3):
        H = [0.2, 0.3, 0.36][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            g.href = 0.3
            if v == 0:
                # spoon leaves pressed to the ground
                n = [9, 7, 5][lod]
                for k in range(n):
                    az = k / n * TAU + r.r(-0.15, 0.15)
                    L = H * r.r(0.75, 1.0)
                    dn = nrm(v3(math.cos(az), 0.2, math.sin(az)))
                    side = nrm(np.cross(UP, dn))
                    ribbon(g, [v3(0, 0.004, 0), dn * L * 0.5], [0.003, 0.004], [side, side], a.rect('pet'), kind=LEAF, branch=(0, 0.2), phase=r.r(0, 1))
                    bc = dn * L * 0.5
                    bl_, bw = L * 0.5, L * 0.2
                    tilt = nrm(dn + UP * 0.35)
                    nb = nrm(np.cross(side, tilt))
                    if nb[1] < 0:
                        nb = -nb
                    rb = a.rect('blade')
                    P = [[bc + tilt * bl_ * (j / 2) + side * bw * (i - 1) + nb * bw * 0.25 * (i - 1) ** 2 for i in range(3)] for j in range(3)]
                    grid(g, P, [[_uv(rb, i / 2, 1 - j / 2) for i in range(3)] for j in range(3)], out=nb, kind=VEIN, branch=0.2, phase=r.r(0, 1), col=0.95)
                    nt = [11, 4, 0][lod]
                    mid = bc + tilt * bl_ * 0.5
                    for t in range(nt):
                        u = 0.1 + 0.85 * ((t * 0.618) % 1)
                        s = (((t * 0.382 + 0.5) % 1) * 2 - 1) * math.sin(math.pi * min(1, u * 1.05))
                        at = bc + tilt * bl_ * u + side * bw * s * 0.85 + nb * bw * 0.25 * s * s
                        rim = min(1, abs(s) * 1.3 + max(0, u - 0.78) * 3)
                        lean = nrm(nb + tilt * (u - 0.45) * (0.6 + rim) + side * s * (0.6 + rim))
                        tentacle(g, at, lean, H * (0.06 + rim * 0.07), horiz(mid - at) if np.linalg.norm(horiz(mid - at)) else tilt, lod, side)
            else:
                # v1: strap leaves rising from the crown, curling over at the tips; v2: thread leaves standing up
                n = [[0, 7, 9][v], [0, 5, 6][v], [0, 3, 4][v]][lod]
                for k in range(n):
                    az = k / n * TAU + r.r(-0.3, 0.3)
                    d = v3(math.cos(az), 0, math.sin(az))
                    el = r.r(1.0, 1.2) if v == 1 else r.r(1.25, 1.45)
                    L = H * r.r(0.75, 1.0) * (1.0 if v == 1 else 1.05)
                    seg = [5, 3, 2][lod]
                    pts = []
                    for i in range(seg + 1):
                        t = i / seg
                        curl = 0.55 if v == 1 else 0.2
                        pts.append(d * L * (t * math.cos(el) + curl * 0.35 * t ** 3) + v3(0, L * t * math.sin(el) * (1 - curl * 0.45 * t * t), 0))
                    side = nrm(np.cross(UP, d))
                    wid = 0.006 if v == 1 else 0.0035
                    ribbon(g, pts, [wid] * len(pts), [side] * len(pts), a.rect('thread'), kind=VEIN, branch=(0, 0.6), phase=r.r(0, 1), flut=(0, 0.3),
                           nfn=lambda p, t, d=d: nrm(UP * 0.6 - d * 0.5), colfn=lambda p, t: 0.7 + 0.3 * t)
                    nt = [[0, 12, 14][v], [0, 4, 5][v], [0, 0, 0][v]][lod]
                    for t in range(nt):
                        u = 0.3 + 0.68 * ((t * 0.618) % 1) if v == 1 else 0.12 + 0.86 * ((t * 0.618) % 1)
                        f = u * seg
                        i0 = min(seg - 1, int(f))
                        at = pts[i0] + (pts[i0 + 1] - pts[i0]) * (f - i0)
                        tg = nrm(pts[i0 + 1] - pts[i0])
                        sgn = 1 if t % 2 else -1
                        nl = nrm(np.cross(tg, side))
                        if nl[1] < 0:
                            nl = -nl
                        lean = nrm(side * sgn * (1.0 if v == 2 else 0.6) + nl * (0.4 if v == 2 else 0.9) + tg * 0.15)
                        tentacle(g, at + side * sgn * wid * 0.8, lean, H * (0.05 if v == 2 else 0.06), -side * sgn if v == 2 else -d, lod, tg)
            # a flower scape with a few pink flowers nodding at the top
            if lod < 2 and v != 2:
                top = v3(r.r(-0.03, 0.03), H * (1.45 if v == 0 else 1.25), r.r(-0.03, 0.03))
                st = spline([v3(0, 0, 0), v3(top[0] * 0.4, top[1] * 0.6, top[2] * 0.4), top], 2)
                tube(g, st, [0.003, 0.0025, 0.002], 3, a.rect('stem'), (4, 32), STEM, (0, 0.7), cap=False)
                for f in range(3 if lod == 0 else 1):
                    fa = f / 3 * TAU + r.r(0, 1)
                    dd = v3(math.cos(fa), 0, math.sin(fa))
                    c = top + dd * 0.016 - v3(0, f * 0.012, 0)
                    s = 0.013
                    card(g, c, dd * s, nrm(np.cross(UP, dd)) * s, a.rect('flw'), kind=PETAL, pivot=tuple(c), branch=0.9, flut=(0.2, 0.5), nfn=lambda q: UP)
            fam.add(g, v, lod)
    return fam


# ================================================================================================ sail
def sail(seed=229):
    a = Atlas(128)
    rr = Rng(seed)
    a.add('spine', paint_bark(12, 48, 'scales', Rng(seed), base=3))
    bu = Canvas(24, 16)
    for y in range(16):
        for x in range(24):
            s = 3 + (1 if (x + y // 3) % 6 == 0 else 0) - (1 if y > 12 else 0)
            bu.put(x, y, s, R_PALE)
    for k in range(20):
        bu.put(rr.i(0, 23), rr.i(0, 15), 2, R_BARK)
    for x in range(0, 24, 4):
        for y in range(4, 14):
            if (y + x) % 3 == 0:
                bu.put(x, y, 2, R_ACC2)
    a.add('bulb', bu)
    # the membrane (u from one spine to the next, v from the free edge (top) to the root (bottom)): the accent's
    # translucent skin, veins branching in from both spines, a glowing hem along the free edge
    mc = Canvas(32, 32)
    for y in range(32):
        t = 1 - (y + 0.5) / 32
        for x in range(32):
            mc.put(x, y, 2 if t < 0.3 else 3 if (x + y) % 9 else 4, R_ACC)
    for side in (0, 1):
        for k in range(5):
            y0 = 4 + k * 6 + rr.i(-1, 1)
            x0 = 0 if side == 0 else 31
            pts = []
            for i in range(14):
                q = i / 13
                x = x0 + (1 if side == 0 else -1) * q * 15
                y = y0 - q * q * 9 + math.sin(q * 5 + k) * 0.8
                pts.append((x, y))
            for (x, y) in pts:
                mc.put(x, y, 5, R_GLOW)
            bx, by = pts[7]
            for i in range(5):
                mc.put(bx + (1 if side == 0 else -1) * i * 0.6, by - i, 4, R_GLOW)
    for x in range(32):
        mc.put(x, 0, 4, R_GLOW)
        if x % 2:
            mc.put(x, 1, 4, R_GLOW)
    a.add('mem', mc, vein=True)
    tp = Canvas(6, 6)
    for y in range(6):
        for x in range(6):
            tp.put(x, y, 6 if (x, y) in ((2, 1), (1, 2)) else 5 if x + y < 6 else 4, R_GLOW)
    a.add('tip', tp)
    a.pack()
    fam = Family('sail', a, 'a bulbous root, scaly spines fanning out, veined membranes stretched between (the veins and hems glow), glowing beads on the tips')
    for v in range(3):
        H = [1.8, 1.4, 1.6][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            g.href = H
            g.pivot = (0, H * 0.06, 0)
            lathe(g, [v3(0, -H * 0.02, 0), v3(0, 1, 0)], [(H * 0.04, 0), (H * 0.1, H * 0.035), (H * 0.11, H * 0.08), (H * 0.075, H * 0.13), (H * 0.03, H * 0.16)][:5 if lod < 2 else 4],
                  [9, 6, 5][lod], a.rect('bulb'), kind=SOLID, pivot=(0, H * 0.06, 0), colfn=lambda p, t: 0.7 + 0.3 * t)
            g.pivot = (0, 0, 0)
            if lod == 0:
                for k in range(5):
                    ang = k / 5 * TAU + r.r(-0.3, 0.3)
                    o = v3(math.cos(ang), 0, math.sin(ang))
                    tube(g, [o * H * 0.07 + v3(0, H * 0.05, 0), o * H * 0.15 + v3(0, H * 0.01, 0), o * H * 0.2 + v3(0, -0.03, 0)], [H * 0.022, H * 0.016, H * 0.01], 4,
                         a.rect('spine'), (12, 48), BARK, (0, 0), cap=False)
            ns = [5, 6, 7][v]
            full = v == 2
            fan = TAU if full else [2.3, 3.0][v]
            az0 = r.r(0, TAU)
            spines = []
            for k in range(ns):
                f = (k / ns) if full else (k / (ns - 1) - 0.5)
                az = az0 + f * fan
                L = H * r.r(0.85, 1.0) * ((1 - abs(f) * 0.4) if not full else r.r(0.8, 1.0))
                arc = 0.55 + (abs(f) * 1.2 if not full else 0.5)
                pts = []
                for s in range(7):
                    t = s / 6
                    el = 1.5 - t * arc - (0.15 if full else 0)
                    pts.append(v3(math.cos(az) * math.cos(el) * L * t, H * 0.12 + math.sin(el) * L * t, math.sin(az) * math.cos(el) * L * t) + v3(math.cos(az), 0, math.sin(az)) * H * 0.05)
                spines.append(pts)
                sp3 = pts if lod == 0 else [pts[0], pts[2], pts[4], pts[6]] if lod == 1 else [pts[0], pts[3], pts[6]]
                tube(g, sp3, [max(0.004, H * 0.024 * (1 - i / len(sp3) * 0.8)) for i in range(len(sp3))], [5, 4, 3][lod], a.rect('spine'), (12, 48), BARK, (0.1, 0.5), cap=True)
                if lod < 2:
                    lathe(g, [pts[6] - v3(0, H * 0.012, 0), pts[6] + v3(0, 1, 0)], [(0.0, 0), (H * 0.012, H * 0.008), (H * 0.013, H * 0.02), (0.0, H * 0.03)], [5, 4][lod], a.rect('tip'),
                          kind=LUM, branch=0.6)
            pairs = [(k, (k + 1) % ns) for k in range(ns if full else ns - 1) if not (full and k % 3 == 2)]
            SS = [[1, 2, 3, 4, 5, 6], [2, 4, 6], [3, 6]][lod]
            JJ = [4, 2, 1][lod]
            for (ka, kb) in pairs:
                A, B = spines[ka], spines[kb]
                rows = []
                for s in SS:
                    row = []
                    for j in range(JJ + 1):
                        t = j / JJ
                        sag = math.sin(math.pi * t) * H * (0.16 if s == 6 else 0.05 * (s / 6))
                        row.append(A[s] + (B[s] - A[s]) * t - v3(0, sag, 0))
                    rows.append(row)
                rows = [[A[0] + (B[0] - A[0]) * (j / JJ) for j in range(JJ + 1)]] + rows
                ss = [0] + SS
                mid = horiz((A[3] + B[3]) * 0.5)
                rect = a.rect('mem')
                grid(g, rows, [[_uv(rect, j / JJ, 1 - ss[s] / 6) for j in range(JJ + 1)] for s in range(len(rows))], out=mid, kind=MEMBRANE,
                     flut=lambda s, j: math.sin(math.pi * j / JJ) * (ss[s] / 6), branch=0.4, phase=r.r(0, 1))
            fam.add(g, v, lod)
    return fam


# ================================================================================================ lure
def lure(seed=233):
    a = Atlas(64)
    a.add('strap', paint_strips(24, 40, 3, 'strap', Rng(seed), p2=0.3))
    stem_rect(a, 'stalk', 6, 32, seed + 1)
    bu = Canvas(16, 12)
    for y in range(12):
        for x in range(16):
            s = 5 if y < 3 else 4 if y < 9 else 3
            if x % 4 == 0:
                s -= 1
            if (x, y) in ((5, 2), (6, 2), (5, 3), (13, 4)):
                s = 6
            bu.put(x, y, s, R_GLOW)
    a.add('bulb', bu)
    ru = Canvas(12, 20)
    m = paint_leaf(ru, 6, 19.5, -math.pi / 2, 19, 5.4, 'lance', base=3, role=R_ACC, rib=False)
    for y in range(1, 19):
        if m[y, 6]:
            ru.put(6, y, 5 if y > 3 else 6, R_GLOW)
    for y in range(2, 18, 3):
        for x in range(12):
            if m[y, x] and not m[y, min(11, x + 1)]:
                ru.put(x, y, 5, R_GLOW)
    a.add('ruff', ru, vein=True)
    bd = Canvas(4, 4)
    for y in range(4):
        for x in range(4):
            bd.put(x, y, 6 if (x, y) == (1, 1) else 5, R_GLOW)
    a.add('bead', bd)
    fi = Canvas(2, 16)
    for y in range(16):
        fi.put(0, y, 4, R_PALE)
        fi.put(1, y, 3, R_PALE)
    a.add('fil', fi)
    a.pack()
    fam = Family('lure', a, 'spiral and angler stalks to pulsing faceted bulbs in veined ruffs, filaments of glowing beads')

    def bulb(g, c, rad, axis, lod, r, ruff_n, anchors):
        sides = [7, 6, 5][lod]
        lathe(g, [c - axis * rad, c + axis], [(0.0, 0.0), (rad * 0.75, rad * 0.35), (rad, rad * 1.0), (rad * 0.8, rad * 1.6), (rad * 0.3, rad * 1.95), (0.0, rad * 2.05)][:6 if lod < 2 else 6],
              sides, a.rect('bulb'), kind=GLOW, pivot=tuple(c + axis * rad * 0.0), branch=0.85)
        rect = a.rect('ruff')
        for k in range(ruff_n):
            ang = k / max(1, ruff_n) * TAU + 0.3
            e1 = perp(axis)
            e2 = nrm(np.cross(axis, e1))
            out = e1 * math.cos(ang) + e2 * math.sin(ang)
            d = nrm(out - axis * (0.25 + 0.3 * (k % 2)))
            cc = c - axis * rad * 0.6 + d * rad * 1.3
            card(g, cc, nrm(np.cross(d, axis)) * rad * 0.55, d * rad * 1.35, rect, kind=MEMBRANE, branch=0.85, flut=(0.1, 0.9), nfn=lambda q, d=d: nrm(d + axis))
        if lod < 2:
            for f in range([3, 1][lod]):
                ang = f / 3 * TAU + r.r(0, 1)
                e1 = perp(axis)
                e2 = nrm(np.cross(axis, e1))
                o = (e1 * math.cos(ang) + e2 * math.sin(ang)) * rad * 0.4
                p0 = c - axis * rad * 0.9 + o
                ln = rad * r.r(1.5, 2.6)
                p1 = p0 - UP * ln
                side = nrm(np.cross(UP, o if np.linalg.norm(o) > 1e-6 else v3(1, 0, 0)))
                rf = a.rect('fil')
                kw = dict(kind=LEAF, branch=0.9, flut=0.6)
                g.tri(g.v(p0 - side * 0.0015, side, _uv(rf, 0, 0), **kw), g.v(p0 + side * 0.0015, side, _uv(rf, 1, 0), **kw), g.v(p1, side, _uv(rf, 0.5, 1), **kw))
                bead(g, p1, rad * 0.18, a.rect('bead'), kind=DEW, sides=3, branch=0.9)
        anchors += [tuple(c + v3(rad * 1.8, -rad, 0)), tuple(c + v3(-rad * 1.4, -rad, rad))]

    for v in range(3):
        H = [1.3, 1.1, 1.0][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            g.href = H
            anchors = []
            strap_rosette(g, a.rect('strap'), [6, 4, 3][lod], H * 0.32, H * 0.05, r, up=0.45, seg=[2, 2, 1][lod])
            stalks = [[(1.0, 'spiral')], [(1.0, 'angler')], [(1.0, 'spiral'), (0.74, 'spiral'), (0.55, 'spiral')]][v]
            if lod == 2:
                stalks = stalks[:2]
            for (hk, kind) in stalks:
                h = H * hk
                ang = r.r(0, TAU)
                d = v3(math.cos(ang), 0, math.sin(ang))
                N = [16, 8, 5][lod]
                if kind == 'spiral':
                    turns, rad0 = r.r(1.2, 2.0), h * 0.055
                    pts = [v3(math.cos(ang + t * turns * TAU) * rad0 * (1 - t * 0.7), t * h * 0.86, math.sin(ang + t * turns * TAU) * rad0 * (1 - t * 0.7)) + d * H * 0.16 * (1 if hk < 1 else 0) * (0.3 + t)
                           for t in [i / N for i in range(N + 1)]]
                    axis = UP
                    c = pts[-1] + v3(0, h * 0.02, 0)
                    br = h * 0.062
                else:
                    ctrl = [v3(0, 0, 0), d * h * 0.05 + v3(0, h * 0.55, 0), d * h * 0.25 + v3(0, h * 0.92, 0), d * h * 0.48 + v3(0, h * 0.86, 0), d * h * 0.58 + v3(0, h * 0.66, 0)]
                    pts = spline(ctrl, max(1, N // 4))
                    axis = nrm(-UP + d * 0.25)
                    br = h * 0.07
                    c = pts[-1] + axis * br * 1.1
                tube(g, pts, [0.011 * (1 - i / (len(pts) + 6)) + 0.003 for i in range(len(pts))], [5, 4, 3][lod], a.rect('stalk'), (6, 32), STEM, (0, 0.85), cap=False)
                bulb(g, c, br, axis, lod, r, [7, 5, 3][lod], anchors)
            if lod == 0:
                g.anchors = anchors[:4]
            fam.add(g, v, lod)
    return fam


# ================================================================================================ bloom
def bloom(seed=239):
    a = Atlas(128)
    rr = Rng(seed)
    lf = Canvas(10, 18)
    paint_leaf(lf, 5, 17.5, -math.pi / 2, 17, 4.2, 'oval', base=3, role=R_LEAF)
    a.add('leaf', lf)
    stem_rect(a, 'stem', 6, 32, seed)
    pt = Canvas(8, 16)
    m = paint_leaf(pt, 4, 15.5, -math.pi / 2, 15, 3.7, 'drop', base=4, role=R_ACC, rib_pale=True)
    for y in range(11, 16):
        for x in range(8):
            if m[y, x]:
                pt.put(x, y, 2, R_ACC)
    for y in range(0, 3):
        for x in range(8):
            if m[y, x]:
                pt.put(x, y, 5, R_ACC)
    a.add('petal', pt)
    be = Canvas(16, 16)
    for y in range(16):
        t = 1 - (y + 0.5) / 16
        for x in range(16):
            s = 2 if x % 4 == 0 else 3
            if t > 0.85:
                s = 4
            be.put(x, y, s, R_ACC if t > 0.12 else R_ACC2)
    a.add('bell', be)
    he = Canvas(8, 8)
    for y in range(8):
        for x in range(8):
            d = math.hypot(x - 3.5, y - 3.5)
            if d < 2.2:
                he.put(x, y, 6 if (x + y) % 3 == 0 else 5, R_GLOW)
            else:
                he.put(x, y, 4 if (x * 3 + y) % 4 == 0 else 3, R_ACC2)
                if (x + y) % 3 == 0 and d < 3.6:
                    he.put(x, y, 5, R_GLOW)
    a.add('heart', he, vein=True)
    sd = Canvas(10, 10)
    for k in range(12):
        ang = k / 12 * TAU
        for t in range(1, 5):
            sd.put(5 + math.cos(ang) * t, 5 + math.sin(ang) * t, 5 if t == 4 else 4, R_PALE)
    sd.put(5, 5, 3, R_BARK)
    a.add('seed', sd)
    bd = Canvas(6, 8)
    for y in range(8):
        for x in range(6):
            bd.put(x, y, 3 + (1 if x < 3 else 0), R_ACC if y < 3 else R_LEAF2)
    a.add('bud', bd)
    a.pack()
    fam = Family('bloom', a, 'flowering herbs: petals open by day and close round a glowing heart at night, nodding bells with glowing clappers, buds and seed clocks')

    def flower(g, c, ax, n, plen, pwid, cup, lod, r):
        e1 = perp(ax)
        e2 = nrm(np.cross(ax, e1))
        rp = a.rect('petal')
        for layer in range(2 if (lod == 0 and n <= 6) else 1):
            for k in range(n):
                ang = (k + 0.5 * layer) / n * TAU + r.r(-0.1, 0.1)
                out = e1 * math.cos(ang) + e2 * math.sin(ang)
                d = nrm(out + ax * (cup + 0.35 * layer))
                L = plen * (1 - 0.25 * layer)
                pc = c + d * L * 0.5
                card(g, pc, nrm(np.cross(ax, out)) * pwid * (1 - 0.2 * layer), d * L * 0.5, rp, kind=PETAL, pivot=tuple(c), branch=0.9,
                     flut=(0.2, 1.0), nfn=lambda q, d=d: nrm(ax + d * 0.3), colfn=lambda q: 0.95)
        lathe(g, [c - ax * 0.002, c + ax], [(0.0, 0.0), (plen * 0.26, plen * 0.04), (plen * 0.2, plen * 0.11), (0.0, plen * 0.14)], [6, 5, 4][lod], a.rect('heart'),
              kind=VEIN, branch=0.9)

    for v in range(3):
        H = [0.9, 0.7, 0.8][v]
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(H)
            g.href = H
            anchors = []
            rl = a.rect('leaf')
            for k in range([6, 4, 3][lod]):
                ang = k / 6 * TAU + r.r(0, 0.5)
                d = v3(math.cos(ang), 0, math.sin(ang))
                s = H * r.r(0.13, 0.17) * (1.15 if lod == 2 else 1)
                dd = nrm(d + v3(0, 0.35, 0))
                card(g, d * s * 0.95 + v3(0, 0.02, 0), nrm(np.cross(UP, d)) * s * 0.42, dd * s, rl, kind=LEAF, branch=0.2,
                     nfn=lambda q: UP, colfn=lambda q: 0.72, flut=(0.05, 0.6))
            ns = [[3, 5, 3][v], [3, 4, 3][v], 2][lod]
            for k in range(ns):
                ang = k / ns * TAU + r.r(-0.4, 0.4)
                d = v3(math.cos(ang), 0, math.sin(ang))
                L = H * (0.97 if k == 0 else r.r(0.62, 0.88))
                if v == 2:
                    # an arching stem, the bell hanging from its end
                    ctrl = [v3(0, 0, 0), d * L * 0.08 + v3(0, L * 0.6, 0), d * L * 0.3 + v3(0, L * 0.95, 0), d * L * 0.48 + v3(0, L * 0.82, 0)]
                else:
                    lean = r.r(0.06, 0.25)
                    ctrl = [v3(0, 0, 0), d * L * lean * 0.3 + v3(0, L * 0.5, 0), d * L * lean + v3(0, L, 0)]
                pts = spline(ctrl, [3, 2, 1][lod])
                tube(g, pts, [0.0065 * (1 - 0.4 * i / len(pts)) for i in range(len(pts))], [4, 3, 3][lod], a.rect('stem'), (6, 32), STEM, (0, 0.7), cap=False)
                if lod == 0:
                    for mm in (1, 2):
                        node = pts[min(len(pts) - 1, mm * len(pts) // 4 + 1)]
                        sd_ = ang + (1.6 if mm == 1 else -1.6)
                        dd = nrm(v3(math.cos(sd_), 0.5, math.sin(sd_)))
                        card(g, node + dd * H * 0.06, nrm(np.cross(UP, dd)) * H * 0.028, dd * H * 0.065, rl, kind=LEAF, branch=0.6, colfn=lambda q: 0.9)
                anchors.append(tuple(pts[len(pts) // 2]))
                tip = pts[-1]
                stage = 'open' if (k == 0 or v == 2) else r.pick(['open', 'open', 'bud', 'seed'])
                if v == 2:
                    # a nodding bell (it narrows at night) round a glowing clapper
                    ax = nrm(-UP + d * 0.2)
                    bl = H * 0.11
                    lathe(g, [tip, tip + ax], [(0.004, 0.0), (bl * 0.32, bl * 0.25), (bl * 0.42, bl * 0.65), (bl * 0.55, bl * 0.95), (bl * 0.62, bl * 1.05)][:5 if lod < 2 else 4],
                          [7, 5, 4][lod], a.rect('bell'), kind=PETAL, pivot=tuple(tip), branch=0.9, flut=0.5)
                    bead(g, tip + ax * bl * 1.1, bl * 0.14, a.rect('heart'), kind=LUM, sides=3, branch=0.9)
                elif stage == 'open':
                    n = [6, 5, 6][v]
                    flower(g, tip, nrm(UP + d * 0.3), n, H * [0.11, 0.075, 0.1][v], H * [0.04, 0.03, 0.035][v], [0.25, 0.4, 0.3][v], lod, r)
                elif stage == 'bud':
                    lathe(g, [tip, tip + UP], [(0.004, 0.0), (H * 0.025, H * 0.02), (H * 0.02, H * 0.05), (0.0, H * 0.065)], [5, 4, 3][lod], a.rect('bud'), kind=SOLID, branch=0.9)
                else:
                    rs = a.rect('seed')
                    s = H * 0.05
                    for q in range([3, 2, 1][lod]):
                        aa = q / 3 * math.pi
                        rt = v3(math.cos(aa), 0, math.sin(aa)) * s
                        card(g, tip + v3(0, s * 0.8, 0), rt, v3(0, s, 0), rs, kind=LEAF, branch=0.9, flut=(0.3, 0.6))
                    card(g, tip + v3(0, s * 0.8, 0), v3(s, 0, 0), v3(0, 0, -s), rs, kind=LEAF, branch=0.9, flut=(0.3, 0.6))
            if lod == 0:
                g.anchors = anchors
            fam.add(g, v, lod)
    return fam


# ================================================================================================ lily
def lily(seed=241):
    a = Atlas(128)
    pd = Canvas(32, 32)
    for y in range(32):
        for x in range(32):
            dx, dy = x + 0.5 - 16, y + 0.5 - 16
            d = math.hypot(dx, dy) / 15.5
            if d > 1:
                continue
            ang = math.atan2(dy, dx)
            s = 3 + (1 if (dx + dy) < -6 * d else 0) - (1 if d > 0.93 else 0)
            pd.put(x, y, s, R_LEAF)
            vein = abs(((ang / TAU * 13) % 1) - 0.5) > 0.44 and 0.12 < d < 0.9
            if vein:
                pd.put(x, y, 4 if d < 0.6 else 5, R_GLOW)
    for x in range(32):
        for y in range(32):
            if 0 < math.hypot(x + 0.5 - 16, y + 0.5 - 16) < 1.6:
                pd.put(x, y, 5, R_GLOW)
    a.add('pad', pd, vein=True)
    rm = Canvas(32, 4)
    for y in range(4):
        for x in range(32):
            rm.put(x, y, (2 if x % 3 == 0 else 3) + (1 if y == 0 else 0), R_LEAF2 if y > 0 else R_ACC2)
    a.add('rim', rm)
    pt = Canvas(8, 16)
    m = paint_leaf(pt, 4, 15.5, -math.pi / 2, 15, 3.3, 'lance', base=4, role=R_PALE, rib_pale=False)
    for y in range(0, 5):
        for x in range(8):
            if m[y, x]:
                pt.put(x, y, 4, R_ACC)
    a.add('petal', pt)
    he = Canvas(8, 8)
    for y in range(8):
        for x in range(8):
            d = math.hypot(x - 3.5, y - 3.5)
            he.put(x, y, 6 if d < 1.5 else 5 if (x + y) % 2 else 4, R_GLOW if d < 2.6 else R_ACC2)
    a.add('heart', he, vein=True)
    stem_rect(a, 'stem', 4, 32, seed)
    a.pack()
    fam = Family('lily', a, 'slit pads with glowing radial veins, upturned rims, water lilies that close over their glowing hearts at night')
    for v in range(3):
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(0.3)
            g.href = 1.0
            rimmed = v == 1
            for i in range([5, 4, 4][v] if lod < 2 else 3):
                x, z = r.r(-0.34, 0.34), r.r(-0.34, 0.34)
                rad = r.r(0.17, 0.3)
                slit = r.r(0, TAU)
                seg = [16, 10, 7][lod]
                half = 0.28
                y = 0.03 + r.r(0, 0.006)
                rect = a.rect('pad')
                c = v3(x, y, z)

                def uvp(ang, k):
                    return _uv(rect, 0.5 + math.cos(ang - slit) * 0.47 * k, 0.5 + math.sin(ang - slit) * 0.47 * k)
                ph = r.r(0, 1)
                kw = dict(kind=VEIN, branch=0.0, phase=ph)
                ctr = g.v(c + v3(0, 0.004, 0), UP, uvp(0, 0), flut=0.0, **kw)
                mid, edge = [], []
                for k in range(seg + 1):
                    ang = slit + half + k / seg * (TAU - 2 * half)
                    o = v3(math.cos(ang), 0, math.sin(ang))
                    lift = 0 if rimmed else ((k * 7) % 3) * 0.002
                    if lod < 2:
                        mid.append(g.v(c + o * rad * 0.55 + v3(0, 0.002, 0), UP, uvp(ang, 0.55), flut=0.05, **kw))
                    edge.append(g.v(c + o * rad + v3(0, lift, 0), nrm(o * 0.1 + UP), uvp(ang, 1.0), flut=0.15, **kw))
                for k in range(seg):
                    if lod < 2:
                        g.tri(ctr, mid[k + 1], mid[k])
                        g.quad(mid[k], mid[k + 1], edge[k + 1], edge[k])
                    else:
                        g.tri(ctr, edge[k + 1], edge[k])
                if rimmed and lod < 2:
                    rr_ = a.rect('rim')
                    ids = []
                    for k in range(seg + 1):
                        ang = slit + half + k / seg * (TAU - 2 * half)
                        o = v3(math.cos(ang), 0, math.sin(ang))
                        u = k / seg
                        ids.append((g.v(c + o * rad, o, _uv(rr_, u, 1), kind=LEAF, flut=0.1), g.v(c + o * rad * 1.05 + v3(0, rad * 0.2, 0), o, _uv(rr_, u, 0), kind=LEAF, flut=0.2)))
                    for k in range(seg):
                        g.quad(ids[k][0], ids[k + 1][0], ids[k + 1][1], ids[k][1])
            nf = [1, 1, 2][v]
            for f in range(nf):
                c = v3(r.r(-0.12, 0.12), 0.06 + r.r(0, 0.03), r.r(-0.12, 0.12))
                tube(g, [c * v3(0.8, 0, 0.8) + v3(0, -0.04, 0), c], [0.006, 0.005], 3, a.rect('stem'), (4, 32), STEM, (0, 0.2), cap=False)
                bud = f == 1
                e1, e2 = v3(1, 0, 0), v3(0, 0, 1)
                rp = a.rect('petal')
                L = 0.085 * (0.7 if bud else 1.0)
                for layer in range(2 if lod < 2 else 1):
                    n = [9, 7, 5][lod]
                    for k in range(n):
                        ang = (k + 0.5 * layer) / n * TAU
                        out = e1 * math.cos(ang) + e2 * math.sin(ang)
                        d = nrm(out + UP * ((2.5 if bud else 0.35) + 0.6 * layer))
                        card(g, c + d * L * 0.5, nrm(np.cross(UP, out)) * L * 0.22, d * L * 0.5 * (1 - 0.2 * layer), rp, kind=PETAL, pivot=tuple(c), branch=0.3,
                             flut=(0.1, 0.6), nfn=lambda q, d=d: nrm(UP + d * 0.4), colfn=lambda q: 0.95)
                if not bud:
                    lathe(g, [c, c + UP], [(0.0, 0.0), (0.022, 0.006), (0.016, 0.018), (0.0, 0.022)], [6, 5, 4][lod], a.rect('heart'), kind=VEIN, branch=0.3)
            fam.add(g, v, lod)
    return fam


# ================================================================================================ crust
def crust(seed=251):
    a = Atlas(64)
    rr = Rng(seed)
    for name, role in (('matG', R_LEAF), ('matO', R_ACC2), ('matR', R_ACC)):
        c = Canvas(16, 16)
        for y in range(16):
            for x in range(16):
                d = math.hypot(x + 0.5 - 8, y + 0.5 - 8) / 8
                band = int(d * 4.5 + math.sin(math.atan2(y - 8, x - 8) * 5) * 0.3)
                s = 3 + (1 if band % 2 else 0) - (1 if d > 0.9 else 0)
                c.put(x, y, s, role if d < 0.75 else R_LEAF2 if role != R_LEAF else R_ACC2)
        for k in range(10):
            x, y = rr.i(1, 14), rr.i(1, 14)
            c.put(x, y, 1, R_BARK)
            c.put(x + 1, y, 2, R_BARK)
        for k in range(9):
            c.put(rr.i(2, 13), rr.i(2, 13), rr.pick([5, 6]), R_GLOW)
        a.add(name, c, vein=True)
    a.pack()
    fam = Family('crust', a, 'thermophile mats round hot springs: banded, lobed, cracked, with glowing specks')
    for v in range(3):
        for lod in LODS:
            r = Rng(seed * 100 + v)
            g = G(0.05)
            g.href = 1.0
            n = [[5, 6, 4][v], 3, 2][lod]
            for k in range(n):
                c = v3(r.r(-0.3, 0.3), 0.004 + k * 0.004, r.r(-0.3, 0.3))
                rad = r.r(0.18, 0.34) * (1 - k * 0.08)
                sides = [10, 7, 5][lod]
                rect = a.rect(['matG', 'matO', 'matR'][(k + v) % 3])
                lob = [0.8 + ((i * 7 + k * 3) % 5) * 0.07 for i in range(sides)]
                ph = r.r(0, 1)
                kw = dict(kind=VEIN, phase=ph, branch=0.0)
                top = g.v(c + v3(0, 0.016, 0), UP, _uv(rect, 0.5, 0.5), **kw)
                rings = []
                for (rk, yy) in ((0.4, 0.013), (0.88, 0.009), (1.0, 0.014), (1.06, -0.01))[:4 if lod < 2 else 3]:
                    ring = []
                    for i in range(sides + 1):
                        ang = i / sides * TAU
                        q = rad * rk * lob[i % sides]
                        p = c + v3(math.cos(ang) * q, yy, math.sin(ang) * q)
                        ring.append(g.v(p, nrm(v3(math.cos(ang) * (0.3 if yy < 0 else 0.1), 1, math.sin(ang) * (0.3 if yy < 0 else 0.1))),
                                        _uv(rect, 0.5 + 0.48 * math.cos(ang) * min(1, rk), 0.5 + 0.48 * math.sin(ang) * min(1, rk)), **kw))
                    rings.append(ring)
                for i in range(sides):
                    g.tri(top, rings[0][i + 1], rings[0][i])
                for j in range(len(rings) - 1):
                    for i in range(sides):
                        g.quad(rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i])
            fam.add(g, v, lod)
    return fam


HEROES = {'snaptrap': snaptrap, 'pitcher': pitcher, 'sundew': sundew, 'sail': sail, 'lure': lure, 'bloom': bloom, 'lily': lily, 'crust': crust}
