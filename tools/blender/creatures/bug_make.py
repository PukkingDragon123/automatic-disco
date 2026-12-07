"""INVERTEBRATES (fauna): the arthropod and cephalopod body plans, built per species and exported to
public/models/v9/creatures/bug_<id>.glb, with src/life/invert/bugs.gen.ts (skeleton, sizes, sockets, wing hinges) for
the runtime.

    tools/blender/.venv/bin/python tools/blender/creatures/bug_make.py [ids...] [--proof] [--out dir] [--views 3q,side]

Two kinds:
  SWARMS (rigid, one 'body' bone, drawn instanced): glimmerfly (a firefly: soft elytra raised, the hind wings beating,
  the ventral lantern segments glowing), sailwing (a swallowtail: patterned fore- and hindwings with tails, a clubbed
  antenna pair, a coiled proboscis), glassdarter (a darter dragonfly: four veined glass wings with their pterostigma,
  the huge wrap-round compound eyes, a ringed abdomen) and weaverant (an orange weaver ant: heart-shaped head, toothed
  mandibles, elbowed antennae, petiole node, long legs). The vertex attribute _WING (+-1 forewing, +-2 hindwing) lets
  the runtime's shader beat the wings about their hinges, _LEG (tripod group +-1 times the distance down the leg) lets
  it walk the legs.
  GIANTS (skinned, posed procedurally): ironhorn (a rhinoceros beetle: pronotal and cephalic horns, iridescent striate
  elytra on their own bones, the hind wings folded under them and spread by the 'flare' morph), lanternpede (a
  scolopendrid centipede: 21 trunk segments of overlapping tergites on a bone chain, a leg pair each, forcipules,
  ocelli, ultimate legs, lantern spiracles), siegetail (a scorpion: carapace with median and lateral eyes, seven
  mesosomal tergites, the five-segment metasoma curled over the back with its vesicle and aculeus, chelate pedipalps
  with a movable finger, chelicerae) and mirecrawler (a land octopus: mantle, bulging eyes with bar pupils, eight
  arms of four bones each with sucker rows, the web, skin papillae that rise with the 'flare' morph, glowing blue
  rings).
CHITIN is painted as pixel art from the master palette: each tergite lit as a plate (its tucked front in shadow, its
overhanging rear margin catching the light, the intersegmental groove dark), punctures, setae, hard glints, the
pleural membrane, sternites; compound eyes in hexagonal ommatidia with a dark pseudopupil and wet facets (alpha 253, the
creature standard's cornea glint); glowing texels (alpha 191) follow the creature standard's night glow.
"""
from __future__ import annotations

import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402

from bird_lib import Build, V, nrm, tone, shade, hash2, REPO, proof  # noqa: E402

GEN = os.path.join(REPO, 'src', 'life', 'invert', 'bugs.gen.ts')
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
GLOW_A, WET_A = 191, 253
SIDES = ((1, 'L'), (-1, 'R'))


def C(name, i):
    return np.array(tone(name, i), dtype=np.float64)


def rot_y(v, a):
    c, s = math.cos(a), math.sin(a)
    return V(v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c)


def mx(p, sg):
    q = np.array(p, dtype=np.float64)
    q[0] *= sg
    return q


def frames(pts, up0=Y):
    """parallel-transport frames (tangent, left, up) along a polyline"""
    pts = [np.asarray(p, dtype=np.float64) for p in pts]
    n = len(pts)
    T = [nrm(pts[min(j + 1, n - 1)] - pts[max(j - 1, 0)]) for j in range(n)]
    s = np.cross(up0, T[0])
    s = nrm(s) if np.linalg.norm(s) > 1e-6 else X.copy()
    out = []
    for t in T:
        s = nrm(s - t * np.dot(s, t))
        out.append((t, s, nrm(np.cross(t, s))))
    return out


def cumul(pts):
    d = [0.0]
    for a, b in zip(pts[:-1], pts[1:]):
        d.append(d[-1] + float(np.linalg.norm(np.asarray(b) - np.asarray(a))))
    tot = d[-1] or 1.0
    return [x / tot for x in d]


def spline(P, n):
    """Catmull-Rom through the control points, n samples"""
    P = np.asarray(P, dtype=np.float64)
    K = len(P)
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(n):
        u = i / (n - 1) * (K - 1)
        k = min(int(u), K - 2)
        f = u - k
        p0, p1, p2, p3 = ext[k], ext[k + 1], ext[k + 2], ext[k + 3]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3))
    return out


def plates(t, bounds):
    """which plate a texel row is on and where in it (0 the plate's front edge .. 1 its rear margin)"""
    b = np.asarray(bounds, dtype=np.float64)
    i = np.clip(np.searchsorted(b, t, side='right') - 1, 0, len(b) - 2)
    v = (t - b[i]) / np.maximum(1e-6, b[i + 1] - b[i])
    return i, v


def where(m, a, b):
    return np.where(np.asarray(m)[..., None], a, b)


# ------------------------------------------------------------------------------------------------ painters
def chitin(s, t, px, py, bounds, top, bot, alt=None, ventral=0.66, punct=0.07, seed=0, glint=True, midline=True, sheen=1.2):
    """hard plates: the dorsum lit from above and falling off down the flanks, each plate's tucked front in shadow under
    the one before, its rear margin catching the light, the groove between dark; punctures, hard glints; the pleural
    membrane, the sternites below. Returns rgb, plate index, position in the plate."""
    i, v = plates(t, bounds)
    fall = np.clip(s / ventral, 0, 1) ** 1.3
    k = sheen * (1 - fall) - 0.5 - np.where(v < 0.16, 1.1, 0.0) + np.where((v > 0.74) & (v < 0.9), 0.8, 0.0)
    k = k - (hash2(px, py, seed) < punct) * 0.9
    rgb = shade(top[0], top[1] + k, px, py)
    if alt is not None:
        rgb = where((i % 2) == 1, shade(alt[0], alt[1] + k, px, py), rgb)
    kb = bot[1] + 0.3 - np.where(v < 0.16, 0.9, 0.0) + np.where((v > 0.74) & (v < 0.9), 0.5, 0.0) - (hash2(px, py, seed + 1) < punct * 0.6) * 0.7
    rgb = where(s > ventral, shade(bot[0], kb, px, py), rgb)
    pl = (s > ventral - 0.08) & (s <= ventral)
    rgb = where(pl, shade(bot[0], bot[1] - 0.6 + (py % 2) * 0.8, px, py), rgb)
    rgb = where(v > 0.93, C('ink', 1), rgb)
    if midline:
        rgb = where((s < 0.035) & (v > 0.18) & (v < 0.9), shade(top[0], top[1] - 0.8, px, py), rgb)
    if glint:
        g = (np.abs(s - 0.17) < 0.04) & (v > 0.3) & (v < 0.72) & (hash2(px // 2, py, seed + 5) > 0.45)
        rgb = where(g, shade(top[0], top[1] + 2.6, px, py), rgb)
    return rgb, i, v


def facets(base, pupil=0.2, seed=0, look=(-0.3, -0.3)):
    """compound eye: hexagonal ommatidia two texels across (each lens a wet glint texel, alpha 253), the dark lattice
    between, a dark pseudopupil where the facets look straight out, the light falling over the dome"""
    def fn(s, t, px, py):
        x, y = (s - 0.5) * 2, (t - 0.5) * 2
        r = np.sqrt(x * x + y * y)
        row = py // 2
        col = (px + (row % 2)) // 2
        cen = (((px + (row % 2)) % 2) == 0) & ((py % 2) == 0)
        k = base[1] + 0.8 - r * 1.4 - y * 0.6 + (hash2(col, row, seed) - 0.5) * 0.9
        rgb = shade(base[0], k, px, py)
        rgb = where(~cen & (((px + py) % 2) == 1), shade(base[0], k - 1.6, px, py), rgb)
        pp = np.sqrt((x - look[0] * 0.3) ** 2 + (y - look[1] * 0.3) ** 2) < pupil
        rgb = where(pp, C('ink', 0), rgb)
        hl = (np.abs(x - look[0]) < 0.16) & (np.abs(y - look[1]) < 0.12)
        rgb = where(hl, C('paper', 5), rgb)
        return rgb, np.where(cen | hl, WET_A, 255)
    return fn


def simple_eye(base, pupil=None):
    """an ocellus or a median eye: a glossy black lens (or a cephalopod eye: an iris with a bar pupil)"""
    def fn(s, t, px, py):
        x, y = (s - 0.5) * 2, (t - 0.5) * 2
        r = np.sqrt(x * x + y * y)
        rgb = shade(base[0], base[1] - r * 1.2 - y * 0.8, px, py)
        if pupil:
            bar = (np.abs(y) < pupil[1]) & (np.abs(x) < pupil[0])
            notch = (np.abs(y) < pupil[1] * 1.7) & (np.abs(x) < pupil[0] * 0.35)
            rgb = where(bar | notch, C('ink', 0), rgb)
            rgb = where((r > 0.86) & ~bar, shade(base[0], base[1] - 2.5, px, py), rgb)
        hl = (np.abs(x + 0.32) < 0.17) & (np.abs(y + 0.36) < 0.14)
        rgb = where(hl, C('paper', 5), rgb)
        return rgb, np.full(s.shape, WET_A)
    return fn


def jointed_leg(base, tip, joints, setae=('ochre', 3), membrane=('clay', 4), seed=0):
    """a leg's sclerites, lit along their length, pale joint membranes and a dark ring at each joint, setae flecks,
    the tarsus shading to the tip colour"""
    def fn(s, t, px, py):
        k = base[1] + 0.9 * (1 - s) - 0.3
        rgb = shade(base[0], k - (hash2(px, py, seed) < 0.08) * 0.8, px, py)
        for j in joints:
            rgb = where(np.abs(t - j) < 0.02, shade(membrane[0], membrane[1], px, py), rgb)
            rgb = where((t - j > 0.02) & (t - j < 0.045), C('ink', 1), rgb)
        rgb = where((hash2(px, py, seed + 3) < 0.07) & (s > 0.4), shade(setae[0], setae[1], px, py), rgb)
        rgb = where(t > joints[-1] + 0.05, shade(tip[0], tip[1] + 0.6 * (1 - s) - (t > 0.93) * 1.2, px, py), rgb)
        return rgb, np.full(s.shape, 255)
    return fn


def ringed(a, b, n, tip=None):
    """antenna: alternate segments in two tones, darker at the joints"""
    def fn(s, t, px, py):
        j = np.round(t * (n - 1)).astype(np.int64)
        rgb = where(j % 2 == 0, shade(a[0], a[1] + 0.8 * (1 - s), px, py), shade(b[0], b[1] + 0.8 * (1 - s), px, py))
        if tip is not None:
            rgb = where(t > 0.8, shade(tip[0], tip[1] + 0.6 * (1 - s), px, py), rgb)
        return rgb, np.full(s.shape, 255)
    return fn


def flat(col, dk=0.8):
    def fn(s, t, px, py):
        return shade(col[0], col[1] + dk * (1 - s) - dk * 0.5, px, py), np.full(s.shape, 255)
    return fn


# ------------------------------------------------------------------------------------------------ the bug build
class Bug:
    def __init__(self, bid, tex, kind):
        self.id, self.kind = bid, kind
        self.b = Build('bug_' + bid, tex=tex)
        self.A = self.b.atlas
        self.hinge = None

    def sweep(self, pts, w, h, d, rect, W, n=12, t0=1.0, t1=0.0, cap0=True, cap1=True, sq=0.0, up0=Y, s0=0.0, s1=1.0):
        """rings round a path (tail -> head): half-width w, height above h and depth below d per point; uv: s round the
        body (0 the dorsal midline, 1 the ventral, mirrored), t from t0 at the first ring to t1 at the last"""
        b, A = self.b, self.A
        F = frames(pts, up0)
        cu = cumul(pts)
        rings, uvs = [], []
        for j, p in enumerate(pts):
            _, S, U = F[j]
            ring, ruv = [], []
            for k in range(n):
                a = k / n * 2 * math.pi
                ca, sa = math.cos(a), math.sin(a)
                if sq:
                    ca, sa = math.copysign(abs(ca) ** (1 - sq), ca), math.copysign(abs(sa) ** (1 - sq), sa)
                ring.append(np.asarray(p) + U * ca * (h[j] if ca > 0 else d[j]) + S * sa * w[j])
                ruv.append(A.uv(rect, s0 + (s1 - s0) * min(k, n - k) / (n / 2), t0 + (t1 - t0) * cu[j]))
            rings.append(ring)
            uvs.append(ruv)
        c0 = (np.asarray(pts[0]) - F[0][0] * min(w[0], h[0]) * 0.4, A.uv(rect, 0.5, t0), W[0]) if cap0 else None
        c1 = (np.asarray(pts[-1]) + F[-1][0] * min(w[-1], h[-1]) * 0.4, A.uv(rect, 0.5, t1), W[-1]) if cap1 else None
        return b.loft(np.array(rings), np.array(uvs), W, cap0=c0, cap1=c1)

    def eye(self, c, ax, r, rect, W, deep=0.3, n=10):
        """a dome (compound eye, ocellus, cephalopod eye) on its axis, its uv a disc"""
        b, A = self.b, self.A
        ax = nrm(ax)
        u1 = nrm(np.cross(ax, Y if abs(ax[1]) < 0.9 else Z))
        v1 = nrm(np.cross(ax, u1))
        R, U = [], []
        for h_ in (-deep, 0.2, 0.55, 0.82, 0.96):
            rr = math.sqrt(max(0.0, 1 - h_ * h_))
            ring, ruv = [], []
            for k in range(n):
                a = k / n * 2 * math.pi
                ring.append(np.asarray(c) + ax * h_ * r + (u1 * math.cos(a) + v1 * math.sin(a)) * rr * r)
                ruv.append(A.uv(rect, 0.5 + 0.49 * rr * math.cos(a), 0.5 + 0.49 * rr * math.sin(a)))
            R.append(ring)
            U.append(ruv)
        return b.loft(np.array(R), np.array(U), [W] * 5, cap1=(np.asarray(c) + ax * r, A.uv(rect, 0.5, 0.5), W))

    def leg(self, keys, radii, bones, rect, n=6, claws=None, gait=None):
        """a jointed leg through its joints (root .. tip): each podomere a narrow joint membrane, its sclerite's bulge
        and its end; paired tarsal claws. bones: one per podomere. gait: (group) writes _LEG for the swarm shader"""
        pts, rads, W = [], [], []
        for i in range(len(keys) - 1):
            a, b_ = np.asarray(keys[i], dtype=np.float64), np.asarray(keys[i + 1], dtype=np.float64)
            ra, rb = radii[i], radii[i + 1]
            for f, k in ((0.0, 0.7), (0.12, 1.0), (0.55, 1.08), (0.9, 0.95)):
                pts.append(a + (b_ - a) * f)
                rads.append((ra + (rb - ra) * f) * k)
                W.append({bones[i]: 1.0})
        pts.append(np.asarray(keys[-1], dtype=np.float64))
        rads.append(radii[-1] * 0.75)
        W.append({bones[-1]: 1.0})
        nv0 = len(self.b.P)
        self.b.tube(pts, rads, W, rect, n=n, cap=claws is None)
        if claws is not None:
            tip, d = pts[-1], nrm(pts[-1] - pts[-2])
            sd = nrm(np.cross(d, Y)) if abs(d[1]) < 0.95 else X
            cl = claws
            for sg in (1, -1):
                c1 = tip + d * cl * 0.5 + sd * sg * cl * 0.28 + Y * cl * 0.08
                c2 = c1 + d * cl * 0.35 + sd * sg * cl * 0.1 - Y * cl * 0.45
                self.b.tube([tip, c1, c2], [radii[-1] * 0.55, radii[-1] * 0.4, radii[-1] * 0.08], [W[-1]] * 3, rect, n=4, cap=True, s0=0.96, s1=1.0)
        if gait is not None:
            P = np.array(self.b.P[nv0:])
            root = np.asarray(keys[0])
            L = max(1e-6, max(np.linalg.norm(np.asarray(k) - root) for k in keys))
            m = self.b.vattr.setdefault('leg', {})
            for j, p in enumerate(P):
                m[nv0 + j] = float(gait * min(1.0, np.linalg.norm(p - root) / L))
        return len(pts)

    def antenna(self, ctrl, nseg, r0, r1, rect, W, club=0.0, n=5):
        P = spline(ctrl, nseg * 2 + 1)
        rads = []
        for j in range(len(P)):
            u = j / (len(P) - 1)
            r = r0 + (r1 - r0) * u
            if club:
                r *= 1 + club * max(0.0, (u - 0.72) / 0.28) ** 1.4
            rads.append(r * (1.0 if j % 2 == 0 else 0.72))
        Ws = [W(j / (len(P) - 1)) if callable(W) else W for j in range(len(P))]
        return self.b.tube(P, rads, Ws, rect, n=n, cap=True)

    def wing(self, root, along, side, length, widths, rect, W, attr=None, bend=0.0, twist=0.0):
        i0, nv = self.b.card(root, along, side, length, widths, rect, W, bend=bend, twist=twist)
        if attr is not None:
            self.b.attr('wing', range(i0, i0 + nv), attr)
        return i0, nv

    def rec(self, extra=None):
        b = self.b
        P = np.array(b.P)
        lo, hi = P.min(axis=0), P.max(axis=0)
        r = dict(file='models/v9/creatures/bug_%s.glb' % self.id, kind=self.kind, tris=len(b.F),
                 length=round(float(hi[2] - lo[2]), 4), height=round(float(hi[1]), 4), width=round(float(hi[0] - lo[0]), 4),
                 bones=b.names, sockets=b.sockets, morphs=list(b.morphs.keys()), attrs=list(b.vattr.keys()))
        if self.hinge is not None:
            r['hinge'] = [round(float(x), 4) for x in self.hinge]
        r.update(extra or {})
        path, nbytes, _ = b.export(dict(bug=self.id, kind=self.kind))
        r['bytes'] = nbytes
        return r, path


# ================================================================================================ GIANTS
def ironhorn():
    """a rhinoceros beetle the size of a boar: Dynastes' pronotal horn over a toothed cephalic horn (the pincer they
    wrestle with), a domed pronotum, striate iridescent elytra with rows of glowing pores, the membranous hind wings
    folded beneath (the 'flare' morph spreads them; the runtime lifts the elytra and beats them)"""
    g = Bug('ironhorn', (512, 512), 'giant')
    b, A = g.b, g.A
    th = b.bone('thorax', -1, (0, 0.27, 0.15))
    hd = b.bone('head', th, (0, 0.25, 0.36))
    ab = b.bone('abd', th, (0, 0.26, 0.03))
    ely = {sg: b.bone('ely' + nm, th, (0.035 * sg, 0.43, 0.04)) for sg, nm in SIDES}
    hw = {sg: b.bone('hw' + nm, th, (0.07 * sg, 0.4, 0.0)) for sg, nm in SIDES}
    md = {sg: b.bone('mand' + nm, hd, (0.04 * sg, 0.2, 0.44)) for sg, nm in SIDES}

    # body: abdomen (under the elytra), the pronotum's shield, the head -------------------------------------------
    body_r = A.alloc(64, 168)
    st = [  # z, y, w, h, d, bone
        (-0.55, 0.25, 0.05, 0.03, 0.03, ab), (-0.52, 0.25, 0.13, 0.06, 0.07, ab), (-0.42, 0.26, 0.2, 0.08, 0.11, ab),
        (-0.3, 0.26, 0.24, 0.1, 0.13, ab), (-0.16, 0.26, 0.26, 0.11, 0.13, ab), (0.0, 0.26, 0.26, 0.11, 0.13, ab),
        (0.03, 0.26, 0.22, 0.1, 0.11, ab),
        (0.034, 0.27, 0.285, 0.19, 0.12, th), (0.1, 0.28, 0.285, 0.205, 0.12, th), (0.2, 0.27, 0.28, 0.2, 0.12, th),
        (0.29, 0.22, 0.26, 0.16, 0.1, th), (0.34, 0.17, 0.24, 0.12, 0.08, th),
        (0.345, 0.24, 0.11, 0.06, 0.07, hd), (0.4, 0.245, 0.105, 0.065, 0.07, hd), (0.45, 0.235, 0.08, 0.05, 0.05, hd)]
    zz = [s_[0] for s_ in st]
    t_of = lambda z: (0.47 - z) / 1.02  # noqa: E731
    bounds = sorted({0.0, t_of(0.345), t_of(0.034), t_of(-0.08), t_of(-0.2), t_of(-0.32), t_of(-0.44), 1.0})

    def paint_body(s, t, px, py):
        rgb, i, v = chitin(s, t, px, py, bounds, ('slate', 2), ('basalt', 3), ventral=0.6, punct=0.05, seed=11, sheen=1.6)
        # the pronotum: a mirror-black shield, an iron-blue sheen and a band of glow pores along its rim
        pr = (t > t_of(0.34)) & (t < t_of(0.034)) & (s < 0.6)
        rgb = where(pr, shade('slate', 0.7 + 1.7 * (1 - s / 0.6) ** 3 - (hash2(px, py, 4) < 0.05), px, py), rgb)
        rgb = where(pr & (np.abs(s - 0.2) < 0.025) & (hash2(px, py // 2, 5) > 0.5), C('slate', 4), rgb)
        # the sternites' rear margins fringed with ochre setae
        rgb = where((s > 0.6) & (v > 0.8) & (hash2(px, py, 6) < 0.5), shade('ochre', 3, px, py), rgb)
        # the head: black, roughened
        hdm = t < t_of(0.345)
        rgb = where(hdm, shade('basalt', 1.6 + (1 - s) - (hash2(px, py, 8) < 0.2), px, py), rgb)
        a = np.full(s.shape, 255)
        pore = pr & (np.abs(s - 0.42) < 0.03) & ((py % 5) == 0)
        rgb = where(pore, C('glowTeal', 3), rgb)
        a = np.where(pore, GLOW_A, a)
        return rgb, a
    A.paint(body_r, paint_body)
    g.sweep([V(0, s_[1], s_[0]) for s_ in st], [s_[2] for s_ in st], [s_[3] for s_ in st], [s_[4] for s_ in st], body_r,
            [s_[5] for s_ in st], n=16, t0=t_of(zz[0]), t1=t_of(zz[-1]))

    # elytra --------------------------------------------------------------------------------------------------
    ely_r = A.alloc(48, 128)

    def paint_ely(s, t, px, py):
        # oil-slick iridescence: the hue drifts over the shell (sapphire -> malachite -> amethyst), dithered between
        hue = (s * 0.9 + t * 1.3 + 0.18 * np.sin(t * 9 + s * 4)) % 3.0
        k = 2.4 + 1.6 * (1 - s) ** 2 - t * 0.8 - (hash2(px, py, 21) < 0.06) * 0.8
        ra, rb, rc = shade('sapphire', k, px, py), shade('malachite', k - 0.3, px, py), shade('amethyst', k, px, py)
        th_ = np.asarray(hash2(px // 2, py // 2, 3))
        fr = hue % 1.0
        pick = np.floor(hue).astype(np.int64)
        nxt = (pick + (fr > th_)) % 3
        rgb = where(nxt == 0, ra, where(nxt == 1, rb, rc))
        # striae: eight grooves of punctures from base to apex, the suture and the bead of the margin
        sx = s * 9
        groove = (np.abs(sx - np.round(sx)) < 0.09) & (s > 0.05) & (s < 0.93)
        rgb = where(groove, shade('sapphire', k - 2.2, px, py), rgb)
        rgb = where(groove & ((py % 3) == 0), C('ink', 0), rgb)
        rgb = where((s < 0.035) | (s > 0.95), C('ink', 1), rgb)
        rgb = where((s > 0.9) & (s <= 0.95), shade('slate', 3, px, py), rgb)
        # glossy highlight down the crown
        hl = (np.abs(s - 0.22) < 0.03) & (t > 0.08) & (t < 0.5) & (hash2(px, py // 2, 9) > 0.6)
        rgb = where(hl, C('sapphire', 6), rgb)
        # rows of glowing pores on the interstriae, a constellation brightest toward the apex
        ci = np.floor(sx)
        pore = (np.abs(sx - ci - 0.5) < 0.12) & ((py + ci.astype(np.int64) * 3) % 9 == 0) & (ci % 2 == 1) & (s < 0.9)
        rgb = where(pore, shade('glowTeal', 3 + (t > 0.6), px, py), rgb)
        return rgb, np.where(pore, GLOW_A, 255)
    A.paint(ely_r, paint_ely)
    m, R_ = 10, 14
    for sg, _ in SIDES:
        rings, uvs = [], []
        for j in range(R_):
            u = j / (R_ - 1)  # 0 base .. 1 apex
            z = 0.045 - u * 0.6
            w = 0.295 * math.sqrt(max(0.0, 1 - u ** 2.6)) + 0.004
            yt = 0.27 + 0.18 * max(0.0, 1 - u * u) ** 0.55
            yc = 0.25
            ring, ruv = [], []
            for k in range(m):
                a = k / (m - 2) * (math.pi / 2 + 0.25) if k < m - 1 else math.pi / 2 + 0.25
                x = w * math.sin(a)
                y = yc + (yt - yc) * math.cos(a) if math.cos(a) > 0 else yc + 0.05 * math.cos(a)
                if k == m - 1:  # the epipleuron: the shell's edge turned under
                    x, y = w * 0.86, yc - 0.03
                ring.append(V(x * sg, y, z))
                ruv.append(A.uv(ely_r, min(1.0, k / (m - 2)), u))
            rings.append(ring)
            uvs.append(ruv)
        b.loft(np.array(rings), np.array(uvs), [ely[sg]] * R_, closed=False)

    # hind wings: folded under the elytra; 'flare' spreads them --------------------------------------------------
    wing_r = A.alloc(80, 176)

    def paint_wing(s, t, px, py):
        t = 1 - t  # (a card's rect runs tip (top) -> root)
        # smoky amber membrane (screen-door translucent), the costa a dark spar, radial veins, the fold lines
        rgb = shade('ochre', 2.6 + (1 - t) * 0.8, px, py)
        a = np.where(np.asarray(hash2(px, py, 31)) < 0.58 - t * 0.12, 255, 0)
        vein = (s > 0.9) | (np.abs((s * 6 + t * 1.5) % 1.0 - 0.5) < 0.06) | (np.abs(t - 0.55) < 0.012) | (np.abs(s * 2.5 - t * 1.2 - 0.3) < 0.03)
        rgb = where(vein, shade('clay', 1.2 + (s > 0.9) * 0.6, px, py), rgb)
        a = np.where(vein, 255, a)
        tipr = np.sqrt(((s - 0.6) / 0.6) ** 2 + ((t - 0.86) / 0.16) ** 2)
        a = np.where((t > 0.86) & (tipr > 1.0), 0, a)
        return rgb, a
    A.paint(wing_r, paint_wing)
    widths = [0.06, 0.2, 0.28, 0.3, 0.28, 0.2, 0.06]
    for sg, _ in SIDES:
        root = V(0.07 * sg, 0.4, 0.0)
        alongS, L = nrm(V(sg, 0.06, -0.3)), 0.8
        i0, nv = g.wing(root, alongS, Z, L, widths, wing_r, hw[sg])
        spread = [np.array(b.P[i]) for i in range(i0, i0 + nv)]
        # fold: the same card laid back along the abdomen, pleated narrow, under the elytra
        alongF, Lf = nrm(V(0.14 * sg, -0.02, -1)), 0.5
        sideF = nrm(np.cross(Y, alongF)) * sg
        rootF = V(0.07 * sg, 0.395, 0.0)
        for j in range(len(widths)):
            tt = j / (len(widths) - 1)
            for q, s_ in enumerate((-1, 1)):
                vi = i0 + 2 * j + q
                b.P[vi] = rootF + alongF * Lf * tt - sideF * widths[j] * 0.5 * s_ * 0.16 * sg + Y * 0.004 * s_
        b.morph('flare', list(range(i0, i0 + nv)), spread)

    # horns ---------------------------------------------------------------------------------------------------
    horn_r = A.alloc(24, 96)

    def paint_horn(s, t, px, py):
        k = 1.4 + 2.0 * (1 - s) ** 2 - (hash2(px, py, 41) < 0.06)
        rgb = shade('basalt', k, px, py)
        rgb = where(t > 0.82, shade('clay', 0.4 + k * 0.4, px, py), rgb)
        brush = (s > 0.7) & (t > 0.35) & (t < 0.85) & (hash2(px, py, 42) < 0.6)
        rgb = where(brush, shade('ochre', 3.5 - (py % 2), px, py), rgb)
        rgb = where((np.abs(s - 0.2) < 0.04) & (hash2(px, py // 3, 43) > 0.7), C('stone', 5), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(horn_r, paint_horn)
    P = spline([V(0, 0.44, 0.18), V(0, 0.5, 0.34), V(0, 0.52, 0.52), V(0, 0.49, 0.68), V(0, 0.43, 0.78)], 9)
    b.tube(P, [0.07, 0.058, 0.046, 0.038, 0.03, 0.024, 0.018, 0.012, 0.006], [th] * 9, horn_r, n=8)
    P = spline([V(0, 0.25, 0.42), V(0, 0.28, 0.54), V(0, 0.35, 0.64), V(0, 0.44, 0.7), V(0, 0.47, 0.71)], 9)
    b.tube(P, [0.05, 0.045, 0.04, 0.034, 0.028, 0.022, 0.016, 0.01, 0.005], [hd] * 9, horn_r, n=8)
    for f in (0.35, 0.55):  # the cephalic horn's teeth
        q = spline([V(0, 0.25, 0.42), V(0, 0.28, 0.54), V(0, 0.35, 0.64), V(0, 0.44, 0.7)], 21)[int(f * 20)]
        b.tube([q, q + V(0, 0.045, -0.01)], [0.016, 0.003], [hd, hd], horn_r, n=5, s0=0.8, s1=1.0)
    for sg, _ in SIDES:  # the pronotum's paired lateral tubercles
        b.tube([V(0.17 * sg, 0.43, 0.2), V(0.21 * sg, 0.47, 0.27)], [0.025, 0.004], [th, th], horn_r, n=5)

    # head: compound eyes, lamellate antennae, mandibles ------------------------------------------------------
    eye_r = A.alloc(24, 24)
    A.paint(eye_r, facets(('basalt', 3), seed=5))
    ant_r = A.alloc(8, 32)
    A.paint(ant_r, ringed(('rust', 2), ('rust', 1), 9, tip=('ochre', 3)))
    for sg, nm in SIDES:
        c = V(0.085 * sg, 0.265, 0.415)
        g.eye(c, V(sg, 0.25, 0.35), 0.03, eye_r, hd)
        b.socket('eye' + nm, 'head', c + nrm(V(sg, 0.25, 0.35)) * 0.03)
        g.antenna([V(0.07 * sg, 0.225, 0.45), V(0.12 * sg, 0.24, 0.5), V(0.16 * sg, 0.25, 0.52)], 4, 0.008, 0.007, ant_r, hd, club=2.2)
        b.tube(spline([V(0.045 * sg, 0.2, 0.445), V(0.055 * sg, 0.19, 0.49), V(0.02 * sg, 0.185, 0.52)], 5),
               [0.02, 0.016, 0.012, 0.008, 0.003], [md[sg]] * 5, horn_r, n=6, s0=0.75, s1=1.0)

    # legs ----------------------------------------------------------------------------------------------------
    leg_r = A.alloc(16, 112)
    A.paint(leg_r, jointed_leg(('basalt', 2.5), ('rust', 1), [4 / 20, 8 / 20, 12 / 20, 16 / 20], setae=('rust', 3), membrane=('clay', 1.5), seed=51))
    claw_r = leg_r
    LEGS = [  # root, trochanter, knee, ankle, tarsus mid, tip
        [(0.12, 0.17, 0.27), (0.17, 0.15, 0.3), (0.33, 0.31, 0.43), (0.47, 0.06, 0.6), (0.5, 0.015, 0.7), (0.52, 0.0, 0.79)],
        [(0.14, 0.15, 0.05), (0.2, 0.14, 0.06), (0.43, 0.31, 0.12), (0.63, 0.05, 0.1), (0.71, 0.012, 0.08), (0.77, 0.0, 0.05)],
        [(0.12, 0.15, -0.08), (0.19, 0.14, -0.1), (0.4, 0.31, -0.24), (0.56, 0.05, -0.42), (0.6, 0.012, -0.51), (0.62, 0.0, -0.6)]]
    for i, keys in enumerate(LEGS):
        for sg, nm in SIDES:
            K = [mx(k, sg) for k in keys]
            ba = b.bone('l%d%sa' % (i, nm), th, K[0])
            bb = b.bone('l%d%sb' % (i, nm), ba, K[2])
            bc = b.bone('l%d%sc' % (i, nm), bb, K[3])
            g.leg(K, [0.042, 0.05, 0.044, 0.032, 0.016, 0.011], [ba, ba, bb, bc, bc], leg_r, n=6, claws=0.05)
            if i == 0:  # the digging teeth of the fore tibia
                for f in (0.3, 0.55, 0.8):
                    q = K[2] + (K[3] - K[2]) * f
                    o = nrm(np.cross(K[3] - K[2], Z)) * -sg
                    b.tube([q, q + o * 0.035 + Y * 0.01], [0.01, 0.002], [bb, bb], claw_r, n=4, s0=0.9, s1=1.0)
    b.socket('mouth', 'head', V(0, 0.19, 0.5))
    b.socket('head', 'head', V(0, 0.32, 0.4))
    b.socket('back', 'thorax', V(0, 0.47, -0.12))
    b.socket('chest', 'thorax', V(0, 0.14, 0.2))
    b.socket('tailTip', 'abd', V(0, 0.25, -0.56))
    b.socket('horn', 'head', V(0, 0.47, 0.71))
    return g.rec(dict(legs=3))


def lanternpede():
    """a scolopendrid centipede three metres long: a flat red head capsule with four ocelli a side, 17-segment
    antennae, the forcipules (venom claws) under the head, 21 trunk segments of alternating long and short tergites on a
    bone chain, a leg pair on each, the long ultimate legs trailing; spiracle lanterns glowing amber down the flanks"""
    g = Bug('lanternpede', (512, 512), 'giant')
    b, A = g.b, g.A
    NS = 21
    hd = b.bone('head', -1, (0, 0.13, 1.33))
    # segment boundaries front -> back, alternating long and short tergites
    lens = [0.14 if i % 2 == 0 else 0.108 for i in range(NS)]
    scale = 2.6 / sum(lens)
    lens = [x * scale for x in lens]
    zf = [1.3]
    for x in lens:
        zf.append(zf[-1] - x)
    segb = []
    par = hd
    for i in range(NS):
        bi = b.bone('s%d' % i, par, (0, 0.13, zf[i]))
        segb.append(bi)
        par = bi
    width = lambda i: 0.13 + 0.03 * math.sin(min(1.0, (i + 1) / 6) * math.pi / 2) - 0.035 * max(0.0, (i - 15) / 6)  # noqa: E731

    body_r = A.alloc(48, 256)
    t_of = lambda z: (1.47 - z) / (1.47 - zf[-1] + 0.02)  # noqa: E731
    bounds = [0.0, t_of(1.3)] + [t_of(z) for z in zf[1:-1]] + [1.0]

    def paint_body(s, t, px, py):
        rgb, i, v = chitin(s, t, px, py, bounds, ('violet', 2.4), ('ochre', 2), alt=('violet', 1.8), ventral=0.64, seed=61, sheen=1.5)
        # paired paramedian sutures and a dark posterior band on each tergite
        rgb = where((np.abs(s - 0.2) < 0.02) & (v > 0.2) & (v < 0.85), shade('violet', 1, px, py), rgb)
        rgb = where((v > 0.84) & (v <= 0.93) & (s < 0.6), shade('plum', 1.5, px, py), rgb)
        # head and first tergite red
        red = t < bounds[2]
        rgb = where(red & (s < 0.64), shade('ruby', 2.8 + (1 - s) * 1.6 - (hash2(px, py, 62) < 0.06), px, py), rgb)
        # the spiracle lanterns: an amber pore on the pleura of every other segment
        lamp = (np.abs(s - 0.55) < 0.05) & (np.abs(v - 0.45) < 0.2) & (i % 2 == 1) & ~red
        rgb = where(lamp, C('glowAmber', 3), rgb)
        rgb = where(lamp & (np.abs(v - 0.45) < 0.07), C('glowAmber', 4), rgb)
        return rgb, np.where(lamp, GLOW_A, 255)
    A.paint(body_r, paint_body)
    pts, W_, H, D, Wb = [], [], [], [], []

    def ring(z, w, h, d, bone):
        pts.append(V(0, 0.13 + (h - d) * 0.15, z))
        W_.append(w)
        H.append(h)
        D.append(d)
        Wb.append(bone)
    for i in range(NS - 1, -1, -1):  # tail -> head
        zb, za = zf[i + 1], zf[i]
        w = width(i)
        L = za - zb
        ring(zb - 0.012 if i < NS - 1 else zb + 0.004, w * 0.96, 0.058, 0.045, segb[i])
        ring(zb + L * 0.3, w * 1.03, 0.064, 0.05, segb[i])
        ring(za - L * 0.18, w * 0.98, 0.06, 0.048, segb[i])
        ring(za - 0.004, w * 0.84, 0.05, 0.04, segb[i])
    ring(1.288, 0.135, 0.056, 0.044, hd)
    ring(1.36, 0.14, 0.055, 0.045, hd)
    ring(1.43, 0.12, 0.045, 0.04, hd)
    ring(1.47, 0.07, 0.03, 0.03, hd)
    g.sweep(pts, W_, H, D, body_r, Wb, n=12, t0=t_of(pts[0][2]), t1=t_of(pts[-1][2]))

    # legs: one pair per trunk segment; the last pair the long trailing ultimate legs ------------------------------
    leg_r = A.alloc(12, 96)
    A.paint(leg_r, jointed_leg(('gold', 3.4), ('rust', 3), [4 / 16, 8 / 16, 12 / 16], setae=('ochre', 5), membrane=('straw', 4), seed=71))
    for i in range(NS):
        zm = (zf[i] + zf[i + 1]) / 2
        w = width(i)
        back = (i / (NS - 1)) * 0.12
        for sg, nm in SIDES:
            gi = b.bone('g%d%s' % (i, nm), segb[i], (w * 0.9 * sg, 0.1, zm))
            if i < NS - 1:
                K = [V(w * 0.9, 0.1, zm), V(w + 0.13, 0.21, zm + 0.03 - back * 0.3), V(w + 0.25, 0.06, zm - 0.02 - back),
                     V(w + 0.3, 0.0, zm - 0.07 - back)]
                g.leg([mx(k, sg) for k in K], [0.022, 0.02, 0.013, 0.006], [gi, gi, gi], leg_r, n=4)
            else:
                K = [V(w * 0.8, 0.11, zm), V(w + 0.1, 0.13, zm - 0.22), V(w + 0.17, 0.11, zm - 0.45), V(w + 0.2, 0.08, zm - 0.62)]
                g.leg([mx(k, sg) for k in K], [0.03, 0.027, 0.02, 0.009], [gi, gi, gi], leg_r, n=6)

    # head: antennae, ocelli, forcipules -----------------------------------------------------------------------
    ant_r = A.alloc(8, 64)
    A.paint(ant_r, ringed(('gold', 3), ('ochre', 3), 35))
    eye_r = A.alloc(12, 12)
    A.paint(eye_r, simple_eye(('basalt', 3)))
    fc_r = A.alloc(12, 48)

    def paint_fc(s, t, px, py):
        rgb = shade('ruby', 2.5 + (1 - s) * 1.5 - (hash2(px, py, 81) < 0.08), px, py)
        rgb = where(t > 0.75, shade('basalt', 1 + (1 - s), px, py), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(fc_r, paint_fc)
    for sg, nm in SIDES:
        an = b.bone('ant' + nm, hd, (0.05 * sg, 0.15, 1.45))
        g.antenna([V(0.05 * sg, 0.15, 1.45), V(0.12 * sg, 0.2, 1.6), V(0.21 * sg, 0.23, 1.78), V(0.31 * sg, 0.21, 1.95)], 17, 0.014, 0.005, ant_r, an)
        for k, (dx, dz) in enumerate(((0.0, 0.0), (0.018, -0.02), (0.0, -0.035), (0.022, -0.05))):
            c = V((0.1 + dx) * sg, 0.17, 1.42 + dz)
            g.eye(c, V(sg, 0.6, 0.3), 0.011, eye_r, hd, n=8)
            if k == 0:
                b.socket('eye' + nm, 'head', c + nrm(V(sg, 0.6, 0.3)) * 0.011)
        fc = b.bone('fc' + nm, hd, (0.07 * sg, 0.08, 1.33))
        b.tube(spline([V(0.07 * sg, 0.085, 1.32), V(0.13 * sg, 0.075, 1.41), V(0.11 * sg, 0.07, 1.5), V(0.035 * sg, 0.075, 1.55)], 7),
               [0.032, 0.03, 0.026, 0.02, 0.014, 0.008, 0.003], [fc] * 7, fc_r, n=6)
    b.socket('mouth', 'head', V(0, 0.08, 1.54))
    b.socket('head', 'head', V(0, 0.2, 1.38))
    b.socket('chest', 's1', V(0, 0.08, 1.1))
    b.socket('back', 's8', V(0, 0.2, 0.3))
    b.socket('tailTip', 's%d' % (NS - 1), V(0, 0.13, zf[-1]))
    return g.rec(dict(segments=NS))


def siegetail():
    """a scorpion two metres long: a carapace with its pair of median eyes and the lateral eye clusters, chelicerae,
    chelate pedipalps (the movable finger on its own bone), four walking leg pairs, seven keeled mesosomal tergites,
    the five-segment metasoma curled over the back, the vesicle and its curved aculeus. Its keels and sutures
    fluoresce at night (the cuticle's hyaline layer) and the venom vesicle glows"""
    g = Bug('siegetail', (512, 512), 'giant')
    b, A = g.b, g.A
    pro = b.bone('pro', -1, (0, 0.26, 0.5))
    me = b.bone('meso', pro, (0, 0.26, 0.2))
    me2 = b.bone('meso2', me, (0, 0.26, -0.15))

    body_r = A.alloc(64, 160)
    t_of = lambda z: (0.76 - z) / 1.24  # noqa: E731
    mz = [0.24, 0.13, 0.03, -0.07, -0.17, -0.27, -0.37, -0.48]
    bounds = [0.0, t_of(0.24)] + [t_of(z) for z in mz[1:-1]] + [1.0]

    def keels(s, v):
        return ((np.abs(s - 0.0) < 0.03) | (np.abs(s - 0.24) < 0.025) | (np.abs(s - 0.42) < 0.025)) & (v > 0.15) & (v < 0.9)

    def paint_body(s, t, px, py):
        rgb, i, v = chitin(s, t, px, py, bounds, ('iron', 2.2), ('bone', 2), ventral=0.62, seed=91, sheen=1.4)
        kl = keels(s, v) & (t > bounds[1])
        rgb = where(kl, shade('copper', 2.5, px, py), rgb)
        # the carapace: granular, a median furrow, the ocular tubercle
        car = (t < bounds[1]) & (s < 0.62)
        rgb = where(car, shade('iron', 2 + 1.5 * (1 - s / 0.62) - (hash2(px, py, 92) < 0.2) * 0.9, px, py), rgb)
        rgb = where(car & (s < 0.03), C('ink', 1), rgb)
        glow = (kl & (hash2(px, py, 93) < 0.7)) | ((v > 0.89) & (v <= 0.93) & (s < 0.6))
        rgb = where(glow, C('glowTeal', 2), rgb)
        return rgb, np.where(glow, GLOW_A, 255)
    A.paint(body_r, paint_body)
    pts, W_, H, D, Wb = [], [], [], [], []

    def ring(z, w, h, d, bone):
        pts.append(V(0, 0.26 + (h - d) * 0.2, z))
        W_.append(w)
        H.append(h)
        D.append(d)
        Wb.append(bone)
    ring(-0.49, 0.1, 0.07, 0.07, me2)
    for k in range(len(mz) - 1, 0, -1):  # the mesosoma, tail -> head
        za, zb = mz[k - 1], mz[k]
        u = (k - 1) / 6
        w = 0.25 - 0.13 * max(0.0, (u - 0.66) / 0.34) ** 1.2
        bone = me2 if za < -0.15 else me
        ring(zb + 0.003, w * 0.97, 0.1, 0.09, bone)
        ring((za + zb) / 2, w * 1.02, 0.11, 0.1, bone)
        ring(za - 0.012, w * 0.94, 0.1, 0.09, bone)
        ring(za - 0.004, w * 0.88, 0.09, 0.085, bone)
    for z, w, h, d in ((0.243, 0.245, 0.12, 0.085), (0.4, 0.23, 0.13, 0.08), (0.56, 0.2, 0.12, 0.075), (0.7, 0.16, 0.09, 0.06), (0.76, 0.1, 0.05, 0.04)):
        ring(z, w, h, d, pro)
    g.sweep(pts, W_, H, D, body_r, Wb, n=14, t0=t_of(pts[0][2]), t1=t_of(pts[-1][2]), sq=0.2)

    # the metasoma: five keeled segments on a chain curling over the back, the telson -------------------------------
    tail_r = A.alloc(40, 128)
    Cc, R = V(0, 0.68, -0.48), 0.42
    tp = lambda ph: Cc + R * V(0, -math.cos(math.radians(ph)), -math.sin(math.radians(ph)))  # noqa: E731
    phs = [0, 36, 74, 113, 152, 192]
    tb = []
    par = me2
    for k, ph in enumerate(phs[:-1]):
        bi = b.bone('t%d' % k, par, tp(ph))
        tb.append(bi)
        par = bi
    tel = b.bone('tel', par, tp(phs[-1]))
    tb.append(tel)
    nseg = 5
    tbounds = [k / (nseg + 1) for k in range(nseg + 2)]

    def paint_tail(s, t, px, py):
        i, v = plates(t, tbounds)
        rgb = shade('iron', 2 + 1.4 * (1 - s) - np.where(v < 0.12, 1.0, 0) + np.where((v > 0.78) & (v < 0.92), 0.7, 0) - (hash2(px, py, 101) < 0.08), px, py)
        kl = ((np.abs(s - 0.25) < 0.035) | (np.abs(s - 0.6) < 0.035) | (s < 0.03)) & (i < nseg)
        rgb = where(kl, shade('copper', 2.6, px, py), rgb)
        rgb = where(v > 0.93, C('ink', 1), rgb)
        # the vesicle: swollen, venom-red under a translucent glowing skin
        ves = i >= nseg
        rgb = where(ves, shade('ruby', 2.4 + 1.6 * (1 - s) - (hash2(px, py, 102) < 0.1), px, py), rgb)
        glow = (kl & (hash2(px, py, 103) < 0.75)) | (ves & (s > 0.35) & (s < 0.7) & ((py % 3) != 0))
        rgb = where(glow & ves, C('glowAmber', 2), where(glow, C('glowTeal', 2), rgb))
        return rgb, np.where(glow, GLOW_A, 255)
    A.paint(tail_r, paint_tail)
    pts, W_, H, D, Wb = [], [], [], [], []
    for k in range(nseg):
        a0, a1 = phs[k], phs[k + 1]
        r_ = 0.085 - k * 0.003
        for f, kk in ((0.0, 0.85), (0.08, 1.0), (0.5, 1.06), (0.88, 1.0), (0.96, 0.88)):
            ph = a0 + (a1 - a0) * f
            pts.append(tp(ph))
            W_.append(r_ * kk)
            H.append(r_ * kk * 1.05)
            D.append(r_ * kk * 0.95)
            Wb.append(tb[k])
    t1 = nseg / (nseg + 1)
    # the telson: the vesicle bulb
    for ph, r_ in ((193, 0.06), (200, 0.095), (210, 0.11), (220, 0.1), (230, 0.07), (236, 0.04)):
        pts.append(tp(ph))
        W_.append(r_)
        H.append(r_)
        D.append(r_ * 1.05)
        Wb.append(tel)
    # tail runs base -> tip: reverse the uv direction (t 0 at the base)
    g.sweep(pts, W_, H, D, tail_r, Wb, n=10, t0=0.0, t1=1.0, cap1=False, sq=0.3, up0=Y)
    del t1
    tip0 = tp(236)
    tg = nrm(tp(237) - tp(235))
    ac = spline([tip0, tip0 + tg * 0.08, tip0 + tg * 0.14 + nrm(V(0, -1, -0.6)) * 0.05, tip0 + tg * 0.15 + V(0, -0.1, -0.06)], 6)
    ac_r = A.alloc(8, 24)
    A.paint(ac_r, flat(('basalt', 2.5), 1.4))
    b.tube(ac, [0.04, 0.03, 0.022, 0.014, 0.008, 0.002], [tel] * 6, ac_r, n=6)
    b.socket('tailTip', 'tel', ac[-1])

    # pedipalps and chelae ---------------------------------------------------------------------------------------
    palp_r = A.alloc(40, 112)

    def paint_palp(s, t, px, py):
        rgb = shade('iron', 2.2 + 1.6 * (1 - s) ** 1.5 - (hash2(px, py, 111) < 0.12) * 0.9, px, py)
        kl = (np.abs(s - 0.3) < 0.03) | (np.abs(s - 0.7) < 0.03)
        rgb = where(kl, shade('copper', 2.5, px, py), rgb)
        rgb = where((t > 0.82), shade('copper', 1.5 + (1 - s) * 1.5, px, py), rgb)
        teeth = (s > 0.85) & (t > 0.6) & ((py % 2) == 0)
        rgb = where(teeth, C('bone', 4), rgb)
        glow = kl & (hash2(px, py, 112) < 0.6)
        rgb = where(glow, C('glowTeal', 2), rgb)
        return rgb, np.where(glow, GLOW_A, 255)
    A.paint(palp_r, paint_palp)
    for sg, nm in SIDES:
        root = V(0.1 * sg, 0.22, 0.7)
        fem = V(0.36 * sg, 0.3, 0.8)
        pat = V(0.43 * sg, 0.28, 1.0)
        hand0 = V(0.41 * sg, 0.26, 1.04)
        hand1 = V(0.3 * sg, 0.22, 1.36)
        p1 = b.bone('p%s1' % nm, pro, root)
        p2 = b.bone('p%s2' % nm, p1, fem)
        p3 = b.bone('p%s3' % nm, p2, pat)
        p4 = b.bone('p%s4' % nm, p3, hand1 + V(0.035 * sg, 0, 0))
        g.leg([root, fem, pat, hand0], [0.045, 0.055, 0.055, 0.06], [p1, p2, p3], palp_r, n=7)
        # the hand (manus): a swollen keeled bulb
        ax = nrm(hand1 - hand0)
        hp = [hand0 + (hand1 - hand0) * f for f in (0.0, 0.1, 0.35, 0.65, 0.9, 1.0)]
        g.sweep(hp, [0.07, 0.12, 0.155, 0.15, 0.115, 0.08], [0.06, 0.09, 0.11, 0.105, 0.085, 0.06], [0.06, 0.09, 0.11, 0.105, 0.085, 0.06],
                palp_r, [p3] * 6, n=10, t0=0.4, t1=0.8, s0=0.0, s1=1.0)
        sd = nrm(np.cross(Y, ax)) * sg  # outward
        fixed = spline([hand1 - sd * 0.04, hand1 + ax * 0.15 - sd * 0.055, hand1 + ax * 0.3 - sd * 0.03, hand1 + ax * 0.38 - sd * 0.06], 7)
        b.tube(fixed, [0.06, 0.05, 0.04, 0.03, 0.02, 0.012, 0.004], [p3] * 7, palp_r, n=6, s0=0.8, s1=1.0)
        mov = spline([hand1 + sd * 0.045, hand1 + ax * 0.15 + sd * 0.06, hand1 + ax * 0.3 + sd * 0.035, hand1 + ax * 0.38 + sd * 0.065], 7)
        b.tube(mov, [0.06, 0.05, 0.04, 0.03, 0.02, 0.012, 0.004], [p4] * 7, palp_r, n=6, s0=0.8, s1=1.0)
        b.socket('claw' + nm, 'p%s3' % nm, hand1 + ax * 0.2)
        # chelicerae: the small pincers before the carapace
        b.tube([V(0.035 * sg, 0.24, 0.74), V(0.04 * sg, 0.24, 0.8), V(0.025 * sg, 0.23, 0.84)], [0.03, 0.022, 0.006], [pro] * 3, palp_r, n=6, s0=0.82, s1=1.0)

    # eyes: the median pair on the ocular tubercle, three lateral eyes at each front corner --------------------------------
    eye_r = A.alloc(12, 12)
    A.paint(eye_r, simple_eye(('basalt', 3)))
    for sg, nm in SIDES:
        c = V(0.03 * sg, 0.385, 0.54)
        g.eye(c, V(sg * 0.6, 1, 0.25), 0.022, eye_r, pro)
        b.socket('eye' + nm, 'pro', c + nrm(V(sg * 0.6, 1, 0.25)) * 0.022)
        for k in range(3):
            g.eye(V((0.135 + k * 0.012) * sg, 0.32 - k * 0.006, 0.7 - k * 0.022), V(sg, 0.5, 0.6), 0.011, eye_r, pro, n=8)

    # walking legs --------------------------------------------------------------------------------------------
    leg_r = A.alloc(16, 112)
    A.paint(leg_r, jointed_leg(('iron', 2.6), ('copper', 3), [4 / 20, 8 / 20, 12 / 20, 16 / 20], setae=('copper', 4), membrane=('bone', 4), seed=121))
    for i, (z, a) in enumerate(((0.62, -38), (0.52, -12), (0.42, 14), (0.32, 40))):
        for sg, nm in SIDES:
            d = rot_y(X, math.radians(a)) if sg > 0 else mx(rot_y(X, math.radians(a)), -1)
            d = nrm(V(d[0], 0, d[2]))
            if sg < 0:
                d = V(-abs(d[0]), 0, d[2])
            root = V(0.15 * sg, 0.18, z)
            K = [root, root + d * 0.06 + Y * 0.02, root + d * 0.3 + Y * 0.25, root + d * 0.56 + V(0, -0.1, 0), root + d * 0.66 + V(0, -0.16, 0),
                 root + d * 0.74 + V(0, -0.18, 0)]
            ba = b.bone('l%d%sa' % (i, nm), pro, K[0])
            bb = b.bone('l%d%sb' % (i, nm), ba, K[2])
            bc = b.bone('l%d%sc' % (i, nm), bb, K[3])
            g.leg(K, [0.03, 0.034, 0.03, 0.022, 0.012, 0.008], [ba, ba, bb, bc, bc], leg_r, n=6, claws=0.04)
    b.socket('mouth', 'pro', V(0, 0.23, 0.84))
    b.socket('head', 'pro', V(0, 0.4, 0.6))
    b.socket('back', 'meso', V(0, 0.38, -0.05))
    b.socket('chest', 'pro', V(0, 0.15, 0.45))
    return g.rec(dict(legs=4))


def mirecrawler():
    """a land octopus: the mantle sac trailing up behind, bulging eyes with gold irises and bar pupils, a funnel, eight
    arms of four bones each, sucker rows on their oral side, the web between their bases; chromatophore-mottled skin
    with blue rings that glow (the warning flash), skin papillae and the horns over the eyes that rise with 'flare'"""
    g = Bug('mirecrawler', (512, 512), 'giant')
    b, A = g.b, g.A
    bd = b.bone('body', -1, (0, 0.27, 0.08))
    mt = b.bone('mantle', bd, (0, 0.4, -0.08))
    skin_r = A.alloc(96, 160)

    def skin(s, t, px, py, seed=0, suckers=False):
        # mottled chromatophores (coral, ochre) over plum, the underside paler, blue rings that glow
        k = 2.2 + 1.2 * (1 - s) - (hash2(px // 2, py // 2, seed) < 0.3) * 0.9
        rgb = shade('plum', k, px, py)
        ch = np.asarray(hash2(px, py, seed + 1))
        rgb = where(ch < 0.1, shade('coral', 3, px, py), where(ch > 0.94, shade('ochre', 3.5, px, py), rgb))
        rgb = where(s > 0.62, shade('flesh', 3.2 + (s - 0.62) * 2, px, py), rgb)
        # rings: centre on a jittered grid, a dark rim round a glowing blue annulus
        gx, gy = px // 9, py // 9
        cx = gx * 9 + 2 + np.floor(hash2(gx, gy, seed + 2) * 5)
        cy = gy * 9 + 2 + np.floor(hash2(gx, gy, seed + 3) * 5)
        r = np.sqrt((px - cx) ** 2 + (py - cy) ** 2)
        on = (hash2(gx, gy, seed + 4) < 0.38) & (s < 0.6)
        rim = on & (r >= 2.6) & (r < 3.4)
        ann = on & (r >= 1.6) & (r < 2.6)
        rgb = where(rim, C('ink', 1), rgb)
        rgb = where(ann, C('sapphire', 5), rgb)
        a = np.where(ann, GLOW_A, 255)
        if suckers:
            # two alternating rows of suckers down the oral face: a pale rim, a dark cup
            row = (s > 0.7)
            sx = np.where(s > 0.86, 1, 0)
            period = 4
            cyy = (py + sx * 2) % period
            cup = row & (cyy < 3) & (np.abs(s - np.where(sx == 1, 0.93, 0.78)) < 0.07)
            rgb = where(cup, C('flesh', 5), rgb)
            rgb = where(cup & (cyy == 1) & (np.abs(s - np.where(sx == 1, 0.93, 0.78)) < 0.035), C('flesh', 1), rgb)
        return rgb, a

    def paint_skin(s, t, px, py):
        rgb, a = skin(s, t, px, py, seed=131)
        # the papillae: little raised warts, lit on top
        w_ = (hash2(px // 3, py // 3, 135) < 0.12) & ((px % 3) == 1) & ((py % 3) == 1)
        rgb = where(w_ & (a == 255), shade('plum', 4.5, px, py), rgb)
        return rgb, a
    A.paint(skin_r, paint_skin)
    # head and mantle: one sac from the mantle tip forward to the arm crown
    axis = [V(0, 0.58, -0.6), V(0, 0.6, -0.52), V(0, 0.58, -0.38), V(0, 0.52, -0.22), V(0, 0.44, -0.07), V(0, 0.38, 0.04),
            V(0, 0.31, 0.12), V(0, 0.22, 0.16), V(0, 0.15, 0.16)]
    w = [0.03, 0.12, 0.19, 0.22, 0.2, 0.16, 0.18, 0.16, 0.1]
    h = [0.03, 0.11, 0.17, 0.19, 0.17, 0.13, 0.15, 0.13, 0.08]
    W = [{mt: 1.0}, {mt: 1.0}, {mt: 1.0}, {mt: 1.0}, {mt: 0.6, bd: 0.4}, {bd: 1.0}, {bd: 1.0}, {bd: 1.0}, {bd: 1.0}]
    g.sweep(axis, w, h, h, skin_r, W, n=16, t0=0.0, t1=0.62, up0=nrm(V(0, 1, 0.3)))
    # eyes
    eye_r = A.alloc(24, 24)
    A.paint(eye_r, simple_eye(('gold', 4), pupil=(0.5, 0.12)))
    for sg, nm in SIDES:
        c = V(0.135 * sg, 0.4, 0.09)
        ax = nrm(V(sg, 0.45, 0.35))
        g.eye(c, ax, 0.06, eye_r, bd, deep=0.45, n=12)
        b.socket('eye' + nm, 'body', c + ax * 0.06)
    # papillae (the horns over the eyes, warts on the mantle): erect with 'flare'
    pap_ids, pap_to = [], []
    spots = [(0.11, 0.47, 0.06, 0.06, bd), (-0.11, 0.47, 0.06, 0.06, bd)]
    for k in range(14):
        u = hash2(k, 7, 141)
        a = (hash2(k, 9, 142) - 0.5) * 2.4
        z = -0.42 + u * 0.36
        yy = 0.55 - (z + 0.2) * 0.2
        r_ = 0.17 * math.cos(a * 0.6)
        spots.append((math.sin(a) * r_, yy + math.cos(a) * 0.05 + 0.08, z, 0.02 + 0.015 * hash2(k, 3, 143), mt))
    for x, yy, z, hgt, bone in spots:
        base = V(x, yy - 0.02, z)
        nrm_ = nrm(V(x * 2.5, 1, (z + 0.2) * 0.5))
        i0 = len(b.P)
        b.tube([base, base + nrm_ * hgt * 0.3, base + nrm_ * hgt * 0.6], [hgt * 0.5, hgt * 0.35, hgt * 0.12], [bone] * 3, skin_r, n=5)
        for j in range(i0, len(b.P)):
            p = np.array(b.P[j])
            lift = np.dot(p - base, nrm_)
            pap_ids.append(j)
            pap_to.append(p + nrm_ * max(0.0, lift) * 2.2)
    b.morph('flare', pap_ids, pap_to)
    # funnel (siphon) on the left flank
    b.tube([V(0.12, 0.25, 0.0), V(0.17, 0.24, -0.06), V(0.2, 0.25, -0.1)], [0.035, 0.03, 0.026], [bd] * 3, skin_r, n=8, cap=False, s0=0.65, s1=0.7)
    b.socket('siphon', 'body', V(0.2, 0.25, -0.1))

    # arms --------------------------------------------------------------------------------------------------
    arm_r = A.alloc(48, 160)

    def paint_arm(s, t, px, py):
        rgb, a = skin(s, t, px, py, seed=151, suckers=True)
        rgb = where(t > 0.94, shade('coral', 3.5, px, py), rgb)
        return rgb, a
    A.paint(arm_r, paint_arm)
    crown = V(0, 0.15, 0.1)
    arm_samples = []
    for i in range(8):
        th_ = math.radians(22.5 + 45 * i)
        dirh = V(math.sin(th_), 0, math.cos(th_))
        fwd = math.cos(th_)
        L = 1.0 + 0.12 * fwd
        lat = nrm(np.cross(Y, dirh))
        curl = 1 if i % 2 == 0 else -1
        ctrl = [crown + dirh * 0.1 + Y * 0.0, crown + dirh * 0.28 - Y * 0.08, crown + dirh * 0.5 * L - Y * 0.11 + lat * 0.06 * curl,
                crown + dirh * 0.75 * L - Y * 0.11 - lat * 0.05 * curl, crown + dirh * 0.92 * L - Y * 0.1 + lat * 0.06 * curl,
                crown + dirh * 0.98 * L - Y * 0.04 + lat * 0.12 * curl, crown + dirh * 0.92 * L + Y * 0.02 + lat * 0.14 * curl]
        P = spline(ctrl, 18)
        cu = cumul(P)
        bones = []
        par = bd
        for k in range(4):
            q = P[int(round(k / 4 * 17 * 0.92))]
            bi = b.bone('a%d_%d' % (i, k), par, q)
            bones.append(bi)
            par = bi
        Ws = []
        for u in cu:
            f = min(3.0, u / 0.25)
            k0 = int(min(3, math.floor(f)))
            fr = f - k0
            Ws.append({bones[k0]: 1 - fr, bones[min(3, k0 + 1)]: fr} if k0 < 3 else {bones[3]: 1.0})
        rr = [0.065 * (1 - u) ** 1.1 + 0.005 for u in cu]
        g.sweep(P, rr, [r_ * 0.9 for r_ in rr], [r_ * 0.85 for r_ in rr], arm_r, Ws, n=8, t0=0.0, t1=1.0, cap0=False, up0=Y)
        arm_samples.append((P, rr, Ws))
    # the web between the arm bases
    for i in range(8):
        P1, r1, W1 = arm_samples[i]
        P2, r2, W2 = arm_samples[(i + 1) % 8]
        top = [P1[j] + Y * r1[j] * 0.4 for j in range(5)]
        top2 = [P2[j] + Y * r2[j] * 0.4 for j in range(5)]
        mids = [(top[j] + top2[j]) / 2 - Y * 0.02 * j for j in range(5)]
        uvs = []
        ids = []
        for j in range(5):
            for q, p in enumerate((top[j], mids[j], top2[j])):
                ids.append(b.verts([p], [A.uv(skin_r, 0.2 + q * 0.1, 0.7 + j * 0.05)], [W1[j] if q == 0 else W2[j] if q == 2 else {**{k_: v_ * 0.5 for k_, v_ in W1[j].items()}, **{k_: v_ * 0.5 for k_, v_ in W2[j].items()}}]))
        for j in range(4):
            for q in range(2):
                a0, a1 = ids[j * 3 + q], ids[j * 3 + q + 1]
                c0, c1 = ids[(j + 1) * 3 + q], ids[(j + 1) * 3 + q + 1]
                b.quad(a0, c0, c1, a1)
        del uvs
    b.socket('mouth', 'body', V(0, 0.1, 0.12))
    b.socket('head', 'body', V(0, 0.47, 0.1))
    b.socket('back', 'mantle', V(0, 0.72, -0.3))
    b.socket('chest', 'body', V(0, 0.2, 0.16))
    b.socket('tailTip', 'mantle', V(0, 0.6, -0.62))
    return g.rec(dict(arms=8))


# ================================================================================================ SWARMS
def glimmerfly():
    """a firefly (Lampyridae): the pronotum a pale shield over the head, soft dark elytra with pale margins raised in
    flight, smoky hind wings beating (_WING), big compound eyes, filiform antennae, the last abdominal sternites the
    lantern (glowing texels)"""
    S = 0.065
    g = Bug('glimmerfly', (128, 128), 'swarm')
    b, A = g.b, g.A
    bo = b.bone('body', -1, (0, 0, 0))
    P = lambda x, y, z: V(x, y, z) * S  # noqa: E731
    body_r = A.alloc(32, 48)
    t_of = lambda z: (0.5 - z) / 1.0  # noqa: E731
    bounds = [0.0, t_of(0.38), t_of(0.05), t_of(-0.08), t_of(-0.18), t_of(-0.28), t_of(-0.38), 1.0]

    def paint_body(s, t, px, py):
        rgb, i, v = chitin(s, t, px, py, bounds, ('basalt', 2), ('straw', 3), ventral=0.55, seed=161, glint=False)
        pron = (t > t_of(0.48)) & (t < t_of(0.05)) & (s < 0.55)
        rgb = where(pron, shade('coral', 3.6 - s * 2, px, py), rgb)
        rgb = where(pron & (s < 0.12) & (t > 0.2), C('ink', 1), rgb)  # the dark central spot
        lamp = (t > t_of(-0.26)) & (s > 0.42)
        rgb = where(lamp, C('glowAmber', 4), rgb)
        return rgb, np.where(lamp, GLOW_A, 255)
    A.paint(body_r, paint_body)
    st = [(-0.5, 0.02, 0.04, 0.03, 0.03), (-0.45, 0.03, 0.12, 0.06, 0.06), (-0.25, 0.04, 0.15, 0.07, 0.07), (0.0, 0.05, 0.15, 0.07, 0.07),
          (0.06, 0.06, 0.17, 0.09, 0.06), (0.25, 0.06, 0.17, 0.09, 0.06), (0.4, 0.06, 0.16, 0.08, 0.05), (0.48, 0.06, 0.12, 0.05, 0.04)]
    g.sweep([P(0, s_[1], s_[0]) for s_ in st], [s_[2] * S for s_ in st], [s_[3] * S for s_ in st], [s_[4] * S for s_ in st], body_r, [bo] * len(st),
            n=10, t0=t_of(-0.5), t1=t_of(0.48))
    eye_r = A.alloc(12, 12)
    A.paint(eye_r, facets(('basalt', 3), seed=7, pupil=0.25))
    ant_r = A.alloc(4, 24)
    A.paint(ant_r, ringed(('basalt', 2), ('basalt', 1), 23))
    ely_r = A.alloc(16, 40)

    def paint_ely(s, t, px, py):
        rgb = shade('basalt', 1.5 + (1 - s) * 1.2 - (hash2(px, py, 171) < 0.1), px, py)
        rgb = where((s > 0.85) | (s < 0.08), shade('straw', 3.5, px, py), rgb)
        rgb = where(np.abs(s - 0.45) < 0.04, shade('basalt', 0.5, px, py), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(ely_r, paint_ely)
    hw_r = A.alloc(24, 40)

    def paint_hw(s, t, px, py):
        t = 1 - t
        rgb = shade('stone', 3.2 + (1 - t), px, py)
        a = np.where(np.asarray(hash2(px, py, 181)) < 0.55, 255, 0)
        vein = (s > 0.88) | (np.abs((s * 4 + t) % 1.0 - 0.5) < 0.08)
        rgb = where(vein, shade('stone', 1.5, px, py), rgb)
        a = np.where(vein, 255, a)
        tipr = np.sqrt(((s - 0.55) / 0.55) ** 2 + ((t - 0.82) / 0.2) ** 2)
        return rgb, np.where((t > 0.82) & (tipr > 1), 0, a)
    A.paint(hw_r, paint_hw)
    leg_r = A.alloc(6, 32)
    A.paint(leg_r, jointed_leg(('basalt', 2), ('straw', 2), [4 / 12, 8 / 12], seed=191))
    for sg, nm in SIDES:
        c = P(0.08 * sg, 0.045, 0.43)
        g.eye(c, V(sg, 0.1, 0.5), 0.065 * S, eye_r, bo, n=8)
        b.socket('eye' + nm, 'body', c)
        g.antenna([P(0.04 * sg, 0.07, 0.48), P(0.12 * sg, 0.12, 0.62), P(0.24 * sg, 0.16, 0.78)], 11, 0.012 * S, 0.008 * S, ant_r, bo, n=4)
        # elytra raised in a V (flight)
        g.wing(P(0.03 * sg, 0.11, 0.06), nrm(V(0.45 * sg, 0.55, -1)), nrm(V(sg, -0.4, 0.2)), 0.52 * S, [0.14 * S, 0.17 * S, 0.16 * S, 0.1 * S],
               ely_r, bo, bend=0.02 * S)
        g.wing(P(0.05 * sg, 0.1, 0.02), nrm(V(sg, 0.05, -0.25)), Z, 0.62 * S, [0.06 * S, 0.2 * S, 0.24 * S, 0.22 * S, 0.12 * S], hw_r, bo, attr=sg)
        for i, (z, a) in enumerate(((0.3, -30), (0.15, 0), (0.02, 30))):
            d = rot_y(X, math.radians(a))
            r0 = P(0.08 * sg, 0.0, z)
            K = [r0, r0 + mx(d, sg) * 0.12 * S - Y * 0.04 * S, r0 + mx(d, sg) * 0.2 * S - Y * 0.1 * S]
            g.leg(K, [0.02 * S, 0.016 * S, 0.008 * S], [bo, bo], leg_r, n=4)
    g.hinge = (0.05 * S, 0.1 * S)
    b.socket('tailTip', 'body', P(0, 0.02, -0.5))
    b.socket('lamp', 'body', P(0, -0.03, -0.38))
    return g.rec()


def sailwing():
    """a swallowtail butterfly: cream wings striped black like a sail's battens, black margins with blue lunules, an
    orange-and-blue eyespot by each tail, iridescent teal scales at the base; a furred thorax, a slender abdomen, a
    clubbed antenna pair, a coiled proboscis"""
    S = 0.05
    g = Bug('sailwing', (256, 128), 'swarm')
    b, A = g.b, g.A
    bo = b.bone('body', -1, (0, 0, 0))
    P = lambda x, y, z: V(x, y, z) * S  # noqa: E731
    body_r = A.alloc(16, 40)

    def paint_body(s, t, px, py):
        rgb = shade('basalt', 1.8 + (1 - s) - (hash2(px, py, 201) < 0.25), px, py)
        rgb = where((s > 0.5) & (t > 0.45), shade('paper', 3.5, px, py), rgb)
        rgb = where((np.abs(s - 0.4) < 0.08) & (t > 0.4), shade('paper', 4, px, py), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(body_r, paint_body)
    st = [(-0.55, 0.0, 0.02, 0.02, 0.02), (-0.5, 0.0, 0.05, 0.05, 0.05), (-0.1, 0.02, 0.07, 0.07, 0.07), (0.0, 0.03, 0.09, 0.09, 0.08),
          (0.18, 0.03, 0.1, 0.1, 0.09), (0.26, 0.03, 0.07, 0.07, 0.06), (0.32, 0.03, 0.07, 0.065, 0.06), (0.37, 0.03, 0.04, 0.04, 0.04)]
    g.sweep([P(0, s_[1], s_[0]) for s_ in st], [s_[2] * S for s_ in st], [s_[3] * S for s_ in st], [s_[4] * S for s_ in st], body_r, [bo] * len(st),
            n=8, t0=1.0, t1=0.0)
    eye_r = A.alloc(10, 10)
    A.paint(eye_r, facets(('olive', 3), seed=9, pupil=0.25))
    ant_r = A.alloc(4, 24)
    A.paint(ant_r, ringed(('basalt', 2), ('paper', 3), 25, tip=('basalt', 1)))
    fw_r = A.alloc(48, 64)
    hw_r = A.alloc(48, 64)

    def wing_paint(fore):
        def fn(s, t, px, py):
            # wing coordinates: T along the span (root 0 .. tip 1), s across the chord (0 the hind edge .. 1 the costa)
            T = 1 - t
            rgb = shade('paper', 4.4 - T * 0.6 + (hash2(px, py, 211) < 0.08) * 0.5, px, py)
            if fore:
                # the outer margin slants back from the apex to the tornus; the apex rounded
                edge = 0.98 - 0.3 * (1 - s) ** 1.2 - 0.12 * np.clip((s - 0.8) / 0.2, 0, 1) ** 2
                a = np.where(T < edge, 255, 0)
                # sail battens: black wedges from the costa toward the hind edge, narrowing
                for c_, w_ in ((0.16, 0.05), (0.33, 0.06), (0.5, 0.045), (0.64, 0.055), (0.76, 0.04)):
                    rgb = where((np.abs(T - c_ - (1 - s) * 0.05) < w_ * (0.35 + s * 0.85)) & (s > 0.12 + 0.3 * (c_ > 0.55)), C('ink', 1), rgb)
                band = T > edge - 0.12
                rgb = where(band, C('ink', 0), rgb)
                rgb = where(band & (np.abs(T - edge + 0.06) < 0.025) & ((np.floor(s * 9) % 2) == 0), shade('paper', 3, px, py), rgb)
            else:
                # rounded, scalloped outer margin; the anal margin folds along the abdomen
                rr = np.sqrt((T / 0.97) ** 2 + ((s - 0.58) / 0.62) ** 2)
                scal = 0.02 * np.sin(s * 40)
                a = np.where(rr < 1.0 + scal, 255, 0)
                for c_, w_ in ((0.14, 0.06), (0.34, 0.07)):
                    rgb = where((np.abs(T - c_ - (1 - s) * 0.1) < w_) & (s > 0.25), C('ink', 1), rgb)
                band = rr > 0.74
                rgb = where(band, C('ink', 0), rgb)
                lun = band & (np.abs(rr - 0.86) < 0.045) & ((np.floor(s * 8) % 2) == 0) & (s > 0.2)
                rgb = where(lun, C('sapphire', 5), rgb)
                # the eyespot at the anal angle: orange crescent over blue over black
                ex = np.sqrt(((T - 0.7) / 0.12) ** 2 + ((s - 0.13) / 0.11) ** 2)
                rgb = where(ex < 1.0, C('rust', 5), rgb)
                rgb = where(ex < 0.65, C('sapphire', 4), rgb)
                rgb = where(ex < 0.35, C('ink', 0), rgb)
                a = np.where(ex < 1.0, 255, a)
            vein = (np.abs((s * 6 + T * 2) % 1.0 - 0.5) < 0.05) & (T > 0.12)
            rgb = where(vein & (a > 0), shade('basalt', 2, px, py), rgb)
            rgb = where((T < 0.13) & (a > 0), shade('teal', 3 + (hash2(px, py, 212) < 0.3) * 1.5, px, py), rgb)
            return rgb, a
        return fn
    A.paint(fw_r, wing_paint(True))
    A.paint(hw_r, wing_paint(False))
    tail_r = A.alloc(8, 32)

    def paint_tail(s, t, px, py):
        t = 1 - t
        rgb = shade('basalt', 1.5, px, py)
        rgb = where(t > 0.75, shade('paper', 4, px, py), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(tail_r, paint_tail)
    leg_r = A.alloc(4, 24)
    A.paint(leg_r, jointed_leg(('basalt', 2), ('paper', 3), [4 / 12, 8 / 12], seed=221))
    for sg, nm in SIDES:
        c = P(0.05 * sg, 0.04, 0.33)
        g.eye(c, V(sg, 0.2, 0.4), 0.045 * S, eye_r, bo, n=8)
        b.socket('eye' + nm, 'body', c)
        g.antenna([P(0.02 * sg, 0.08, 0.36), P(0.15 * sg, 0.3, 0.7), P(0.3 * sg, 0.45, 1.0)], 12, 0.012 * S, 0.01 * S, ant_r, bo, club=2.5, n=4)
        g.wing(P(0.04 * sg, 0.06, 0.12), nrm(V(sg, 0.0, 0.32)), Z, 1.55 * S, [0.45 * S, 0.7 * S, 0.85 * S, 0.88 * S, 0.8 * S], fw_r, bo, attr=sg)
        i0, nv = g.wing(P(0.04 * sg, 0.055, -0.0), nrm(V(sg, 0.0, -0.8)), Z, 1.2 * S, [0.4 * S, 0.8 * S, 0.95 * S, 0.9 * S, 0.7 * S], hw_r, bo, attr=sg)
        # the tail from the hindwing's outer margin
        root = P(0.6 * sg, 0.055, -0.95)
        g.wing(root, nrm(V(0.25 * sg, 0.0, -1)), X, 0.7 * S, [0.12 * S, 0.1 * S, 0.09 * S, 0.11 * S], tail_r, bo, attr=sg)
        for i, z in enumerate((0.22, 0.12, 0.03)):
            r0 = P(0.05 * sg, -0.02, z)
            K = [r0, r0 + P(0.12 * sg, -0.06, 0.05 - i * 0.05), r0 + P(0.2 * sg, -0.2, 0.03 - i * 0.08)]
            g.leg(K, [0.016 * S, 0.012 * S, 0.006 * S], [bo, bo], leg_r, n=4)
    # the proboscis, coiled like a watch spring under the head
    pr = [P(0.0, -0.03 - 0.06 * (1 - u) * math.cos(u * 10), 0.36 + 0.06 * (1 - u) * math.sin(u * 10) * 0.6) for u in np.linspace(0, 1, 9)]
    b.tube(pr, [0.012 * S] * 9, [bo] * 9, ant_r, n=4)
    g.hinge = (0.04 * S, 0.06 * S)
    b.socket('tailTip', 'body', P(0, 0, -0.55))
    return g.rec()


def glassdarter():
    """a darter dragonfly: wrap-round compound eyes of malachite meeting on the crown, an apple-green thorax with black
    humeral stripes, a slender sky-blue abdomen ringed black at each segment, four glass wings (dithered membrane, a
    lattice of veins, the dark pterostigma, amber at the hindwing base) beating in their own phases (_WING 1 fore, 2 hind)"""
    S = 0.13
    g = Bug('glassdarter', (128, 128), 'swarm')
    b, A = g.b, g.A
    bo = b.bone('body', -1, (0, 0, 0))
    P = lambda x, y, z: V(x, y, z) * S  # noqa: E731
    body_r = A.alloc(16, 96)
    zs = [-0.62, -0.55, -0.47, -0.39, -0.31, -0.23, -0.15, -0.07, 0.0, 0.05]
    t_of = lambda z: (0.38 - z) / 1.0  # noqa: E731
    bounds = [0.0, t_of(0.28), t_of(0.05)] + [t_of(z) for z in zs[-2::-1][:-1]] + [1.0]
    bounds = sorted(set(bounds))

    def paint_body(s, t, px, py):
        rgb, i, v = chitin(s, t, px, py, bounds, ('sapphire', 4.2), ('slate', 2), ventral=0.7, seed=231, sheen=1.0, midline=False)
        thx = (t > t_of(0.28)) & (t < t_of(0.05))
        rgb = where(thx, shade('malachite', 4.2 + (1 - s), px, py), rgb)
        rgb = where(thx & ((np.abs(s - 0.25) < 0.06) | (np.abs(s - 0.5) < 0.05)), C('ink', 1), rgb)
        ab_ = t >= t_of(0.05)
        rgb = where(ab_ & (s < 0.06), C('ink', 1), rgb)
        rgb = where(ab_ & (v > 0.8), C('ink', 0), rgb)
        rgb = where(t < t_of(0.28), shade('malachite', 4, px, py), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(body_r, paint_body)
    st = [(-0.62, 0.02, 0.015, 0.015, 0.015), (-0.6, 0.02, 0.028, 0.028, 0.026)]
    for z in zs[1:-1]:
        st += [(z - 0.005, 0.025, 0.03, 0.03, 0.028), (z + 0.03, 0.025, 0.034, 0.034, 0.03)]
    st += [(-0.02, 0.03, 0.045, 0.05, 0.04), (0.03, 0.04, 0.06, 0.07, 0.06), (0.15, 0.05, 0.075, 0.09, 0.08), (0.26, 0.05, 0.065, 0.075, 0.06),
           (0.3, 0.05, 0.04, 0.04, 0.04), (0.36, 0.05, 0.05, 0.05, 0.05), (0.4, 0.05, 0.03, 0.03, 0.03)]
    g.sweep([P(0, s_[1], s_[0]) for s_ in st], [s_[2] * S for s_ in st], [s_[3] * S for s_ in st], [s_[4] * S for s_ in st], body_r, [bo] * len(st),
            n=8, t0=t_of(-0.62), t1=t_of(0.4))
    eye_r = A.alloc(16, 16)
    A.paint(eye_r, facets(('malachite', 4), seed=13, pupil=0.18))
    wing_r = A.alloc(24, 96)
    hwing_r = A.alloc(32, 96)

    def glass(hind):
        def fn(s, t, px, py):
            t = 1 - t
            # glass: a sparse dither of pale tint, so the wing shimmers; the costa and the main veins; cross veins
            rgb = shade('sky', 5, px, py)
            a = np.where(np.asarray(hash2(px, py, 241 + hind)) < 0.22, 255, 0)
            lon = (s > 0.9) | (np.abs(s - 0.72) < 0.03) | (np.abs(s - 0.52) < 0.025) | (np.abs(s - 0.3) < 0.025)
            cross = ((py % 3) == 0) & (s > 0.3)
            vein = lon | cross | (t < 0.03)
            rgb = where(vein, shade('basalt', 1.5 + (s > 0.9), px, py), rgb)
            a = np.where(vein, 255, a)
            ptero = (t > 0.8) & (t < 0.88) & (s > 0.8)
            rgb = where(ptero, C('rust', 2), rgb)
            a = np.where(ptero, 255, a)
            if hind:
                amb = (t < 0.18) & (s < 0.7) & (np.asarray(hash2(px, py, 249)) < 0.6)
                rgb = where(amb, C('glowAmber', 2), rgb)
                a = np.where(amb, 255, a)
            tip = np.sqrt(((t - 0.85) / 0.15) ** 2 + ((s - 0.55) / 0.55) ** 2)
            return rgb, np.where((t > 0.85) & (tip > 1.0), 0, a)
        return fn
    A.paint(wing_r, glass(0))
    A.paint(hwing_r, glass(1))
    leg_r = A.alloc(4, 24)
    A.paint(leg_r, jointed_leg(('basalt', 1.5), ('basalt', 1), [4 / 12, 8 / 12], seed=251))
    for sg, nm in SIDES:
        c = P(0.045 * sg, 0.08, 0.33)
        g.eye(c, V(sg, 0.55, 0.45), 0.075 * S, eye_r, bo, deep=0.2, n=10)
        b.socket('eye' + nm, 'body', c)
        g.wing(P(0.03 * sg, 0.11, 0.2), nrm(V(sg, 0.02, 0.06)), Z, 0.62 * S, [0.06 * S, 0.12 * S, 0.13 * S, 0.13 * S, 0.12 * S, 0.08 * S], wing_r, bo, attr=sg)
        g.wing(P(0.03 * sg, 0.11, 0.09), nrm(V(sg, 0.02, -0.1)), Z, 0.6 * S, [0.12 * S, 0.17 * S, 0.15 * S, 0.13 * S, 0.11 * S, 0.07 * S], hwing_r, bo, attr=2 * sg)
        for i, z in enumerate((0.24, 0.17, 0.1)):
            r0 = P(0.03 * sg, 0.0, z)
            K = [r0, r0 + P(0.07 * sg, -0.04, 0.04), r0 + P(0.06 * sg, -0.1, 0.1 - i * 0.02)]
            g.leg(K, [0.014 * S, 0.011 * S, 0.005 * S], [bo, bo], leg_r, n=4)
    g.hinge = (0.03 * S, 0.11 * S)
    b.socket('tailTip', 'body', P(0, 0.02, -0.62))
    return g.rec()


def weaverant():
    """an orange weaver ant (Oecophylla): heart-shaped head with black compound eyes, long toothed mandibles, elbowed
    antennae (a long scape, then the funiculus), a slender mesosoma, the petiole's node, the oval gaster in bands;
    long legs that walk in tripods (_LEG)"""
    S = 0.045
    g = Bug('weaverant', (128, 128), 'swarm')
    b, A = g.b, g.A
    bo = b.bone('body', -1, (0, 0, 0))
    P = lambda x, y, z: V(x, y, z) * S  # noqa: E731
    body_r = A.alloc(24, 64)
    t_of = lambda z: (0.5 - z) / 1.02  # noqa: E731
    bounds = [0.0, t_of(0.28), t_of(-0.05), t_of(-0.14), t_of(-0.22), t_of(-0.3), t_of(-0.38), 1.0]

    def paint_body(s, t, px, py):
        rgb, i, v = chitin(s, t, px, py, bounds, ('rust', 4.2), ('rust', 3.5), ventral=0.7, seed=261, sheen=1.3, midline=False)
        gas = t > t_of(-0.14)
        rgb = where(gas & (v > 0.85), shade('ochre', 4.5, px, py), rgb)
        rgb = where(gas & (s < 0.5) & (hash2(px, py, 262) < 0.06), C('ochre', 6), rgb)
        return rgb, np.full(s.shape, 255)
    A.paint(body_r, paint_body)
    st = [(-0.5, 0.06, 0.03, 0.03, 0.03), (-0.46, 0.07, 0.09, 0.08, 0.07), (-0.32, 0.08, 0.13, 0.11, 0.09), (-0.2, 0.08, 0.12, 0.1, 0.08),
          (-0.14, 0.08, 0.06, 0.05, 0.05), (-0.12, 0.08, 0.025, 0.025, 0.025), (-0.09, 0.09, 0.03, 0.05, 0.02), (-0.06, 0.08, 0.025, 0.025, 0.025),
          (-0.03, 0.08, 0.04, 0.04, 0.04), (0.05, 0.08, 0.05, 0.05, 0.05), (0.16, 0.085, 0.06, 0.06, 0.05), (0.27, 0.09, 0.04, 0.04, 0.04),
          (0.29, 0.09, 0.025, 0.025, 0.025), (0.31, 0.09, 0.08, 0.06, 0.06), (0.4, 0.09, 0.12, 0.08, 0.07), (0.47, 0.085, 0.09, 0.06, 0.05),
          (0.5, 0.08, 0.04, 0.03, 0.03)]
    g.sweep([P(0, s_[1], s_[0]) for s_ in st], [s_[2] * S for s_ in st], [s_[3] * S for s_ in st], [s_[4] * S for s_ in st], body_r, [bo] * len(st),
            n=8, t0=t_of(-0.5), t1=t_of(0.5))
    eye_r = A.alloc(8, 8)
    A.paint(eye_r, facets(('basalt', 2), seed=17, pupil=0.3))
    ant_r = A.alloc(4, 32)
    A.paint(ant_r, ringed(('rust', 3), ('rust', 2), 25))
    md_r = A.alloc(6, 16)
    A.paint(md_r, jointed_leg(('rust', 3), ('basalt', 1), [0.5], seed=271))
    leg_r = A.alloc(6, 40)
    A.paint(leg_r, jointed_leg(('rust', 4), ('rust', 2), [4 / 16, 8 / 16, 12 / 16], seed=281))
    for sg, nm in SIDES:
        c = P(0.095 * sg, 0.11, 0.38)
        g.eye(c, V(sg, 0.3, 0.2), 0.03 * S, eye_r, bo, n=6)
        b.socket('eye' + nm, 'body', c)
        # elbowed antenna: the scape up and out, then the funiculus forward and down
        g.antenna([P(0.05 * sg, 0.12, 0.47), P(0.12 * sg, 0.2, 0.55), P(0.18 * sg, 0.26, 0.62)], 2, 0.012 * S, 0.012 * S, ant_r, bo, n=4)
        g.antenna([P(0.18 * sg, 0.26, 0.62), P(0.22 * sg, 0.24, 0.75), P(0.26 * sg, 0.18, 0.88), P(0.28 * sg, 0.12, 0.95)], 10, 0.01 * S, 0.012 * S, ant_r, bo, n=4, club=0.5)
        b.tube([P(0.04 * sg, 0.07, 0.49), P(0.07 * sg, 0.07, 0.56), P(0.03 * sg, 0.065, 0.63)], [0.025 * S, 0.02 * S, 0.004 * S], [bo] * 3, md_r, n=4)
        for i, (z, a, L) in enumerate(((0.22, -35, 0.55), (0.1, 5, 0.6), (0.0, 40, 0.7))):
            d = mx(rot_y(X, math.radians(a)), sg)
            r0 = P(0.04 * sg, 0.07, z)
            K = [r0, r0 + d * 0.06 * S + Y * 0.02 * S, r0 + d * L * 0.4 * S + Y * 0.1 * S, r0 + d * L * 0.8 * S - Y * 0.06 * S,
                 r0 + d * L * S - Y * 0.07 * S + V(0, 0, 0)]
            K[-1][1] = 0.0
            K[-2][1] = max(0.003 * S, K[-2][1])
            grp = 1 if (i % 2 == 0) == (sg > 0) else -1
            g.leg(K, [0.022 * S, 0.02 * S, 0.016 * S, 0.01 * S, 0.006 * S], [bo] * 4, leg_r, n=4, gait=grp)
    b.socket('mouth', 'body', P(0, 0.065, 0.6))
    b.socket('tailTip', 'body', P(0, 0.06, -0.5))
    return g.rec()


SPECIES = dict(ironhorn=ironhorn, lanternpede=lanternpede, siegetail=siegetail, mirecrawler=mirecrawler,
               glimmerfly=glimmerfly, sailwing=sailwing, glassdarter=glassdarter, weaverant=weaverant)


def write_gen(recs):
    old = {}
    if os.path.exists(GEN):
        src = open(GEN, encoding='utf8').read()
        i = src.find('= {')
        if i >= 0:
            try:
                old = json.loads(src[i + 2:src.rindex('};') + 1])
            except Exception:
                old = {}
    old.update(recs)
    os.makedirs(os.path.dirname(GEN), exist_ok=True)
    with open(GEN, 'w', encoding='utf8') as f:
        f.write('// GENERATED by tools/blender/creatures/bug_make.py: do not edit. The invertebrates\' models (one .glb per species in\n'
                '// public/models/v9/creatures/bug_<id>.glb): kind (swarm: rigid, instanced; giant: skinned), bones, sizes, sockets,\n'
                '// morph targets, custom vertex attributes (_WING, _LEG) and the wing hinge (x, y) of a swarm species.\n'
                'export interface BugRec { file: string; kind: \'swarm\' | \'giant\'; bytes: number; tris: number; length: number; height: number; width: number;\n'
                '  bones: string[]; sockets: Record<string, { bone: string; pos: [number, number, number] }>; morphs: string[]; attrs: string[];\n'
                '  hinge?: [number, number]; legs?: number; segments?: number; arms?: number }\n'
                'export const BUG_MODELS: Record<string, BugRec> = ' + json.dumps(old, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    args = sys.argv[1:]
    ids = [a for a in args if a in SPECIES] or list(SPECIES)
    views = args[args.index('--views') + 1].split(',') if '--views' in args else ['3q', 'side', 'top', 'close']
    recs = {}
    for bid in ids:
        t0 = time.time()
        rec, path = SPECIES[bid]()
        recs[bid] = rec
        print('%s: %d tris, %d KB, %.1fs' % (bid, rec['tris'], rec['bytes'] // 1024, time.time() - t0))
        if '--proof' in args:
            out = os.path.join(args[args.index('--out') + 1] if '--out' in args else os.path.join(HERE, '..', 'out'), 'bug_%s.png' % bid)
            m = {'flare': 1.0} if '--flare' in args else {}
            proof(path, out, views=views, morphs=m, size=int(args[args.index('--size') + 1]) if '--size' in args else 360)
            print('proof', out)
    write_gen(recs)
