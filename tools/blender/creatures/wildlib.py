"""The wild base species' shared kit (species/cervid.py, suid.py, ursid.py, felid.py, varanid.py, testudo.py,
ankylo.py, frog.py, newt.py, theropod.py; the runtime picks a base per procedural design in
src/life/anatomy/real/wild.ts). Every gene-driven structure of the procedural kinds is built here as an OPTIONAL PART
(parts.Part.opt): antlers (two growth stages), palmate antlers, horns (lyre and scimitar), ram's horns, tusks, a mane,
a sail, a frill, a crest, a tail club, a dewlap and a tail brush. A design draws only the options its genes name, in
a seeded variant and size, so the procedural variety survives on the realistic bodies.

Option parts carry tag 'misc' and a sub-tag vt = KIND + f (f 0 at the root .. 1 at the tip or rim), so paint_options()
can paint every kind the way the real structure looks: velvet-shed antler bone, ridged horn sheaths with growth rings,
ivory, a lion's mane in locks, a sail's membrane between its spines with lit spine tips, a frill's ribs and its lit
rim, keratin scutes on a club.
"""
from __future__ import annotations

import math

import numpy as np

import parts as PT
from parts import loft, ellipse
from sdf import nrm
from topo import M, RINGS
from paint import ZONES as Z, worley, vnoise, fbm
import coat as CT

ANTLER, HORN, TUSK, MANE, SAIL, FRILL, CREST, CLUB, DEWLAP, BRUSH, QUILL, GILL = 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14


def vtag(kind, f):
    """an option part's paint sub-tag: its kind and its run 0..1 (kept under the next kind)"""
    return kind + np.clip(np.asarray(f, dtype=np.float64), 0.0, 0.995)


def opt(p, oid, genes, none=(), v=0, of=1, scale=(0.85, 1.2), at=None):
    p.opt = dict(id=oid, genes=list(genes), none=list(none), v=v, of=of, scale=scale)
    if at is not None:
        p.opt['at'] = np.asarray(at, dtype=np.float64)
    return p


def nearest_w(F, pts):
    """skin weights for free points: those of the nearest fitted hide vertex"""
    P, W = F.info['Pc'], F.info['W']
    out = []
    for p in np.asarray(pts):
        i = int(np.argmin(((P - p) ** 2).sum(1)))
        out.append(dict(W[i]))
    return out


def _tube(path, radii, m=8, flat=0.0):
    prof = [ellipse(r, r * (1 - flat), m) for r in radii]
    V, F = loft(path, prof, up=(0, 1, 0), cap0=True, cap1=True)
    n = len(path)
    vt = np.concatenate([np.full(m, i / (n - 1)) for i in range(n)] + [np.array([0.0, 1.0])])
    return V, F, vt


def _curve(pts, n):
    """a smooth curve through control points (Catmull-Rom), n samples"""
    P = [np.asarray(p, dtype=np.float64) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    segs = len(P) - 3
    for i in range(n):
        t = i / (n - 1) * segs
        j = min(int(t), segs - 1)
        u = t - j
        p0, p1, p2, p3 = P[j], P[j + 1], P[j + 2], P[j + 3]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
    return np.array(out)


def _merge(items):
    V, F, vt = [], [], []
    off = 0
    for v, f, t in items:
        V.append(np.asarray(v))
        F += [tuple(x + off for x in face) for face in f]
        vt.append(np.asarray(t))
        off += len(v)
    return np.concatenate(V), F, np.concatenate(vt)


# ------------------------------------------------------------------------------------------------ head ornaments
def antlers(root, f, u, o, L, r, stage=1):
    """a cervid's antlers on the +X pedicle: the beam sweeps up, out and back in a long curve and its top turns
    forward. The mature stage (a royal) carries a brow and a bez tine low over the face, a trez tine at mid beam and a
    crown of three points cupped round the beam's end; the young stage a brow tine and a fork at the top."""
    top = 1.0 if stage else 0.82
    beam = _curve([root, root + u * 0.24 * L + o * 0.1 * L - f * 0.1 * L, root + u * 0.5 * L + o * 0.28 * L - f * 0.2 * L,
                   root + u * 0.76 * L + o * 0.36 * L - f * 0.14 * L, root + u * top * L + o * 0.34 * L + f * 0.02 * L], 16)
    items = []
    n = len(beam)
    items.append(_tube(beam, [r * (1.2 if i == 0 else 1.05 - 0.55 * (i / (n - 1)) ** 1.2) for i in range(n)], m=9))
    # the burr: a knobbly coronet at the base
    bv, bf, bt = _tube([root - u * 0.012 * L, root + u * 0.03 * L], [r * 1.5, r * 1.38], m=11)
    items.append((bv, bf, bt * 0))
    if stage:
        tines = [(0.08, f * 0.95 + u * 0.32 + o * 0.08, 0.34), (0.17, f * 0.9 + u * 0.42 + o * 0.14, 0.27),
                 (0.5, f * 0.75 + u * 0.55 + o * 0.18, 0.24),
                 (0.84, f * 0.55 + u * 0.8 + o * 0.08, 0.2), (0.88, -f * 0.35 + u * 0.85 + o * 0.35, 0.18), (0.93, f * 0.15 + u * 0.9 - o * 0.3, 0.15)]
    else:
        tines = [(0.1, f * 0.95 + u * 0.35 + o * 0.1, 0.3), (0.8, u * 0.75 + f * 0.6 + o * 0.12, 0.22)]
    for at, d, ln in tines:
        i = int(round(at * (n - 1)))
        b = beam[i]
        d = nrm(d)
        path = _curve([b - d * r * 0.4, b + d * ln * L * 0.45 + u * ln * L * 0.06, b + d * ln * L * 0.85 + u * ln * L * 0.22,
                       b + d * ln * L + u * ln * L * 0.36], 7)
        rr = r * (1.0 - 0.45 * at) * 0.85
        tv, tf, tt = _tube(path, [rr * (1 - 0.82 * (k / 6) ** 1.1) for k in range(7)], m=7)
        items.append((tv, tf, 0.35 + tt * 0.65))
    return _merge(items)


def palm_antlers(root, f, u, o, L, r):
    """a moose's palmate antler on the +X pedicle: a short beam straight out to the side, then a broad plate cupped
    upward, spreading out sideways and fanned from a forward brow palm round to the rear, tilted up off the level, its
    rim a row of points"""
    beam = _curve([root, root + o * 0.14 * L + u * 0.05 * L, root + o * 0.26 * L + u * 0.08 * L - f * 0.02 * L], 6)
    items = [_tube(beam, [r * 1.25, r * 1.1, r * 1.0, r * 0.95, r * 0.95, r * 0.9], m=9)]
    c0 = beam[-1]
    na, nb = 11, 6
    top, bot = [], []
    for i in range(na):
        a = i / (na - 1)                                  # 0 the brow palm (forward) .. 1 the rear of the main palm
        ang = 0.85 - 1.95 * a
        d = nrm(o * 0.9 + u * (0.1 + 0.22 * a) + f * math.sin(ang) * 0.95)
        rim = L * (0.42 + 0.22 * math.sin(math.pi * min(1.0, a * 1.15)))
        if a < 0.22:
            rim *= 0.78                                   # the brow palm, parted from the main palm by a notch
        for j in range(nb):
            t = j / (nb - 1)
            p = c0 + d * rim * t + u * (t * t) * L * 0.2
            h = r * 0.42 * (1 - t * 0.6)
            top.append(p + u * h)
            bot.append(p - u * h)
    V = np.array(top + bot)
    F = []
    k = na * nb
    for i in range(na - 1):
        for j in range(nb - 1):
            a_, b_ = i * nb + j, (i + 1) * nb + j
            F.append((a_, b_, b_ + 1, a_ + 1))
            F.append((k + a_ + 1, k + b_ + 1, k + b_, k + a_))
    for i in range(na - 1):
        a_, b_ = i * nb + nb - 1, (i + 1) * nb + nb - 1
        F.append((a_, b_, k + b_, k + a_))
    for j in range(nb - 1):                           # close the fan's two edges
        F.append((j + 1, j, k + j, k + j + 1))
        a_ = (na - 1) * nb + j
        F.append((a_, a_ + 1, k + a_ + 1, k + a_))
    vt = np.concatenate([np.tile(np.linspace(0.3, 0.9, nb), na), np.tile(np.linspace(0.3, 0.9, nb), na)])
    items.append((V, F, vt))
    # the points round the rim, longest on the rear palm's crown
    for i in range(na):
        if i == 2:
            continue                                  # the notch between the brow palm and the main palm
        q = (top[i * nb + nb - 1] + bot[i * nb + nb - 1]) * 0.5
        d = nrm(q - c0 + u * L * 0.25)
        ln = L * (0.07 + 0.06 * math.sin(math.pi * i / (na - 1)))
        pv, pf, pt = _tube([q - d * r * 0.4, q + d * ln * 0.6, q + d * ln + u * ln * 0.25], [r * 0.4, r * 0.25, r * 0.06], m=6)
        items.append((pv, pf, 0.9 + pt * 0.1))
    return _merge(items)


def horns(root, f, u, o, L, r, kind='lyre'):
    """a bovid's horn sheath on the +X horn core: 'lyre' rises in an S (out, back, then up and in at the tips, as on an
    impala), 'scimitar' sweeps straight back in one long arc (an oryx's, an ibex's)"""
    if kind == 'lyre':
        ctrl = [root, root + u * 0.3 * L + o * 0.08 * L - f * 0.12 * L, root + u * 0.55 * L + o * 0.26 * L - f * 0.22 * L,
                root + u * 0.8 * L + o * 0.24 * L - f * 0.18 * L, root + u * 1.0 * L + o * 0.12 * L - f * 0.05 * L]
    else:
        ctrl = [root, root + u * 0.32 * L + o * 0.06 * L - f * 0.2 * L, root + u * 0.52 * L + o * 0.1 * L - f * 0.52 * L,
                root + u * 0.6 * L + o * 0.12 * L - f * 0.82 * L]
    path = _curve(ctrl, 14)
    n = len(path)
    return _tube(path, [r * (1 - 0.88 * (i / (n - 1)) ** 1.3) for i in range(n)], m=8)


def ram_horns(root, f, u, o, L, r):
    """a ram's horn on the +X horn core: a massive ridged spiral that rises off the poll, sweeps back and curls down
    round the ear and forward under it past the cheek, drifting outward as it turns (one and a half turns of a
    tightening spiral, the triangular section flattened against the head)"""
    R0 = L * 0.36
    up_back = nrm(u * 0.9 - f * 0.25)
    fwd = nrm(f - up_back * float(f @ up_back))
    C = root - fwd * R0 + o * L * 0.04
    pts = []
    n = 26
    for i in range(n):
        th = i / (n - 1) * 1.6 * math.pi
        R = R0 * (1 - 0.3 * th / (2 * math.pi))
        pts.append(C + R * (math.cos(th) * fwd + math.sin(th) * up_back) + o * (L * 0.03 + L * 0.34 * (th / (1.6 * math.pi)) ** 1.3))
    path = np.array(pts)
    V, F, vt = _tube(path, [r * (1 - 0.8 * (i / (n - 1)) ** 1.15) for i in range(n)], m=9, flat=0.3)
    return V, F, vt


def tusks(root, f, u, o, L, r):
    """a suid's lower tusk on the +X jaw: it leaves the lip at the mouth's corner, curves up and out and back over the
    snout in a sharp arc"""
    path = _curve([root, root + u * 0.35 * L + o * 0.18 * L + f * 0.1 * L, root + u * 0.75 * L + o * 0.3 * L - f * 0.05 * L,
                   root + u * 0.95 * L + o * 0.28 * L - f * 0.3 * L], 9)
    n = len(path)
    return _tube(path, [r * (1 - 0.9 * (i / (n - 1)) ** 1.5) for i in range(n)], m=7, flat=0.2)


# ------------------------------------------------------------------------------------------------ hide shells
def shell(F, sel, thick, lumps=0.4, cell=0.05, seed=3, with_flare=False):
    """a coat laid over the fitted hide (a mane, a crest of bristles): the template's faces whose vertices pass
    sel(r, k, th) (ring, step, 0 dorsal .. 1 ventral), each lifted along the normal by thick(r, k, th) metres (0 at the
    edges, so it grows out of the hide), the surface lumped into locks. Returns (V, F, weights, vt 0..1 by thickness)"""
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    vids, off = {}, []
    for v, role in enumerate(T.roles):
        if role[0] not in ('ring', 'lip'):
            continue
        r, k = role[1], role[2]
        kk = k if k <= M // 2 else k - M
        th = abs(kk) / (M / 2)
        if sel(r, kk, th):
            vids[v] = len(off)
            off.append(thick(r, kk, th))
    faces = [f for f in T.faces if all(v in vids for v in f)]
    used = sorted({v for f in faces for v in f})
    remap = {v: i for i, v in enumerate(used)}
    q = P[used] / cell
    F1, _, _ = worley(q, seed)
    lump = 1 + lumps * (0.6 - np.clip(F1, 0, 1)) + (fbm(P[used] / cell * 0.5, 2, seed + 3) - 0.5) * lumps
    t = np.array([off[vids[v]] for v in used])
    V = P[used] + N[used] * (t * lump)[:, None]
    Fo = [tuple(remap[v] for v in f) for f in faces]
    Wo = [dict(W[v]) for v in used]
    vt = t / max(t.max(), 1e-6)
    if with_flare:
        return V, Fo, Wo, vt, N[used] * (t * lump * 0.7)[:, None]
    return V, Fo, Wo, vt


SAIL_RAYS = []


def ring_k(T, r, k):
    return PT._ring_v(T, r, k)


def sail(F, r0, r1, height, rays=9):
    """a sail on the dorsal midline from ring r0 to r1: a membrane between `rays` spines, highest in the middle, its top
    edge scalloped between the spine tips. Returns (V, F, weights, vt 0 base .. 1 top, flare)"""
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    ns, nh = (r1 - r0) * 4 + 1, 6
    SAIL_RAYS.clear()
    V, Wt, vt, fl = [], [], [], []
    up = np.array([0, 1.0, 0])
    for i in range(ns):
        rr = r0 + i / 4
        ia, ib = int(math.floor(rr)), int(math.ceil(rr))
        a, b = ring_k(T, ia, 0), ring_k(T, ib, 0)
        fr = rr - ia
        base = P[a] * (1 - fr) + P[b] * fr
        w = {kx: W[a].get(kx, 0) * (1 - fr) + W[b].get(kx, 0) * fr for kx in set(W[a]) | set(W[b])}
        s = i / (ns - 1)
        hmax = height * math.sin(math.pi * (0.08 + 0.84 * s)) ** 0.8
        ph = (s * (rays - 1)) % 1.0
        if ph < 1e-6 or ph > 1 - 1e-6:
            SAIL_RAYS.append(float(base[2]))
        top = hmax * (1 - 0.18 * math.sin(math.pi * ph))      # scalloped between the spines
        for j in range(nh):
            h = top * j / (nh - 1)
            V.append(base + up * (h + 0.004) - np.array([0, 0, 1.0]) * h * 0.12)
            Wt.append(dict(w))
            vt.append(h / max(height, 1e-6))
            fl.append(up * h * 0.25)
    Fo = []
    for i in range(ns - 1):
        for j in range(nh - 1):
            a, b = i * nh + j, (i + 1) * nh + j
            Fo.append((a, b, b + 1, a + 1))
    V = np.array(V)
    # two faces back to back (thin skin)
    n = len(V)
    V2 = np.concatenate([V + np.array([0.003, 0, 0]), V - np.array([0.003, 0, 0])])
    Fo = Fo + [tuple(reversed([x + n for x in f])) for f in Fo]
    return V2, Fo, Wt + Wt, np.array(vt + vt), np.array(fl + fl)


def frill(F, ring, radius, k0=-(M // 2) + 3, k1=(M // 2) - 3, ribs=11, fold=0.85):
    """a frill round the neck from ring `ring`: a fan of skin on ribs from step k0 to k1 (round the dorsal side), at
    rest folded back flat along the neck (fold 0..1), flared open into a disc by the display morph. Returns (V, F,
    weights, vt 0 root .. 1 rim, flare)"""
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    ks = np.linspace(k0, k1, ribs * 2 - 1)
    nr = 6
    back = np.array([0, 0, -1.0])
    V, Wt, vt, fl = [], [], [], []
    c = np.mean([P[ring_k(T, ring, k)] for k in range(-M // 2 + 1, M // 2)], axis=0)
    for i, k in enumerate(ks):
        v = ring_k(T, ring, int(round(k)))
        base = P[v]
        out = nrm((base - c) * np.array([1, 1, 0.2]))
        rib = i % 2 == 0
        rim = radius * (1.0 if rib else 0.86)
        for j in range(nr):
            t = j / (nr - 1)
            open_ = base + out * rim * t + back * rim * t * 0.12
            shut = base + nrm(out * (1 - fold) + back * fold) * rim * t + out * 0.006
            V.append(shut)
            fl.append(open_ - shut)
            Wt.append(dict(W[v]))
            vt.append(t)
    Fo = []
    for i in range(len(ks) - 1):
        for j in range(nr - 1):
            a, b = i * nr + j, (i + 1) * nr + j
            Fo.append((a, b, b + 1, a + 1))
    V = np.array(V)
    n = len(V)
    N2 = np.zeros_like(V)
    V2 = np.concatenate([V, V - np.array([0, 0, 0.004])])
    Fo = Fo + [tuple(reversed([x + n for x in f])) for f in Fo]
    return V2, Fo, Wt + Wt, np.array(vt + vt), np.concatenate([np.array(fl), np.array(fl)])


def dewlap(F, r0, r1, depth, thick=0.012):
    """a dewlap: a fold of skin hanging from the throat's ventral midline between rings r0 and r1, deepest in the
    middle (a lizard's fan, an elk's bell): two skins `thick` apart at the root, thinning to a closed, rounded lower
    edge. Returns (V, F, weights, vt 0 root .. 1 edge, flare)"""
    T, P, W = F.T, F.info['Pc'], F.info['W']
    ns, nh = (r1 - r0) * 2 + 1, 6
    rows = []
    for i in range(ns):
        rr = r0 + i / 2
        va, vb = ring_k(T, int(math.floor(rr)), M // 2), ring_k(T, int(math.ceil(rr)), M // 2)
        fr = rr - math.floor(rr)
        p0 = P[va] * (1 - fr) + P[vb] * fr
        w = {}
        for v, x in ((va, 1 - fr), (vb, fr)):
            for bn, y in W[v].items():
                w[bn] = w.get(bn, 0.0) + y * x
        s = i / (ns - 1)
        rows.append((p0, w, depth * math.sin(math.pi * s) ** 0.7))
    V, Wt, vt, fl = [], [], [], []
    for side in (1, -1):
        for p0, w, h in rows:
            for j in range(nh):
                t = j / (nh - 1)
                half = (thick * (1 - t) ** 0.7 + 0.0015) * 0.5 * min(1.0, h / max(depth * 0.2, 1e-6))
                V.append(p0 - np.array([0, 1.0, 0]) * (h * t + 0.003) + np.array([0, 0, 1.0]) * h * t * 0.15 + np.array([side * half, 0, 0]))
                Wt.append(dict(w))
                vt.append(t)
                fl.append(np.array([0, -0.6, 0.5]) * h * t * 0.8)
    n1 = ns * nh
    Fo = []
    for i in range(ns - 1):
        for j in range(nh - 1):
            a, b = i * nh + j, (i + 1) * nh + j
            Fo.append((a, b, b + 1, a + 1))
            Fo.append(tuple(reversed((a + n1, b + n1, b + 1 + n1, a + 1 + n1))))
        # the lower edge: the two skins joined
        a, b = i * nh + nh - 1, (i + 1) * nh + nh - 1
        Fo.append((a, b, b + n1, a + n1))
    return np.array(V), Fo, Wt, np.array(vt), np.array(fl)


def club(F, r, scale):
    """a tail club: paired bony lobes round the tail's last rings, two keeled knobs each side and a cap"""
    T, P, N, W = F.T, F.info['Pc'], F.info['Nc'], F.info['W']
    ax0, ax1 = np.mean([P[ring_k(T, r + 1, k)] for k in range(M)], axis=0), np.mean([P[ring_k(T, max(0, r - 2), k)] for k in range(M)], axis=0)
    c = (ax0 + ax1) / 2
    d = nrm(ax1 - ax0)
    items = []
    for s in (1, -1):
        side = np.array([s, 0, 0.0])
        for j, (at, sz) in enumerate(((0.3, 1.0), (0.75, 0.8))):
            p = ax0 + (ax1 - ax0) * at
            V, Fc = PT.uv_sphere(p + side * scale * 0.55 * sz, scale * 0.6 * sz, side, np.array([0, 1.0, 0]), seg=10, rings=7)
            V = (V - p) * np.array([1.0, 0.7, 1.25]) + p
            items.append((V, Fc, np.full(len(V), 0.5 + 0.2 * j)))
    V, Fc = PT.uv_sphere(c + d * scale * 0.2, scale * 0.75, d, np.array([0, 1.0, 0]), seg=10, rings=7)
    items.append((V, Fc, np.full(len(V), 0.3)))
    V, Fo, vt = _merge(items)
    v = ring_k(T, r, 0)
    return V, Fo, [dict(W[v])] * len(V), vt


def brush(F, scale):
    """a tuft of long hair at the tail's tip"""
    T, P, W = F.T, F.info['Pc'], F.info['W']
    tip = P[T.index[('tailtip',)]]
    r1 = np.mean([P[ring_k(T, 2, k)] for k in range(M)], axis=0)
    d = nrm(tip - r1)
    path = [r1 + d * 0.0, tip - d * scale * 0.2, tip + d * scale * 0.6, tip + d * scale * 1.3]
    V, Fc, vt = _tube(path, [scale * 0.25, scale * 0.42, scale * 0.35, scale * 0.04], m=8)
    v = ring_k(T, 1, 0)
    return V, Fc, [dict(W[v])] * len(V), vt


# ------------------------------------------------------------------------------------------------ painting
def paint_options(T, C, zone, tone, glow, horn_zone=None, glow_on=True):
    """paint every option part by its kind (vt's whole part) and its run (vt's fraction)"""
    misc = T.tag == C['TAGS'].index('misc')
    if not misc.any():
        return
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    R = CT._abs_x(T.R)
    tx = CT.texel_size(T, C)
    hz = Z['horn'] if horn_zone is None else horn_zone
    # antlers: bone, rough and grooved along the beam, darker at the burr and base, the tine tips polished pale
    m = misc & (kind == ANTLER)
    if m.any():
        g = vnoise(np.stack([R[:, 0] * 900, R[:, 1] * 120, R[:, 2] * 900], 1), 3)
        zone[m] = hz
        tone[m] = CT.quant(-1.2 + f[m] * 1.8 + (g[m] - 0.5) * 1.6 + (f[m] > 0.92) * 1.0, T.dither[m], 0.35)
    # horns: keratin sheaths ridged with growth rings, dark at the base, pale and smooth at the tips
    m = misc & (kind == HORN)
    if m.any():
        ring = np.sin(f * 60.0 + vnoise(R * 300, 4) * 2.0) > 0.55
        zone[m] = hz
        tone[m] = CT.quant(-1.0 + f[m] * 2.2, T.dither[m], 0.3) - (ring[m] & (f[m] < 0.8))
    # tusks: ivory, yellowed at the root, worn bright at the point
    m = misc & (kind == TUSK)
    if m.any():
        zone[m] = Z['teeth']
        tone[m] = CT.quant(-1.2 + f[m] * 1.6, T.dither[m], 0.3)
    # a mane or a crest of bristles: locks in the coat's darker step, the tips sun-paler, strokes along their fall
    for kd in (MANE, CREST, BRUSH):
        m = misc & (kind == kd)
        if m.any():
            st = CT.strokes(T, C['B'], max(0.008, tx * 2.5), length=8.0, seed=31 + kd)
            zone[m] = Z['pattern']
            tone[m] = CT.quant((st[m] - 0.5) * 3.0 + f[m] * 0.8 - 0.4, T.dither[m], 0.3)
    # sails and frills: membrane between the spines, the spines a dark ridge, a fine vein net; the rim and spine tips
    # carry the lights (photophores at each spine tip, a lit thread along the rim)
    for kd in (SAIL, FRILL, DEWLAP):
        m = misc & (kind == kd)
        if not m.any():
            continue
        zone[m] = Z['accent']
        F1, F2, _ = worley(R / 0.03, 17 + kd)
        vein = np.clip(1 - (F2 - F1) / 0.08, 0, 1)
        tone[m] = CT.quant(f[m] * 1.4 - 0.6 - vein[m] * 0.8, T.dither[m], 0.3)
        if kd == SAIL and SAIL_RAYS:
            # the spines: dark ridges up through the membrane, each tip a photophore
            dz = np.min(np.abs(T.R[:, 2][:, None] - np.array(SAIL_RAYS)[None, :]), axis=1)
            sp = m & (dz < max(0.006, tx * 1.2))
            zone[sp] = Z['pattern']
            tone[sp] = CT.quant(f[sp] * 1.0 - 0.8, T.dither[sp], 0.3)
            if glow_on:
                tipm = sp & (f > 0.86)
                glow[tipm] = np.maximum(glow[tipm], 6)
        if glow_on:
            rim = m & (f > 0.93)
            glow[rim] = np.maximum(glow[rim], 4)
            zone[rim] = Z['accent']
            tone[rim] = 2
            halo = m & (f > 0.86) & (f <= 0.93)
            glow[halo] = np.maximum(glow[halo], 2)
    # quills: banded dark and pale like a porcupine's, the points pale; at night the points are lit
    m = misc & (kind == QUILL)
    if m.any():
        zone[m] = np.where(np.sin(f[m] * 14.0) > 0.2, Z['belly'], Z['pattern'])
        tone[m] = CT.quant(f[m] * 1.2 - 0.6, T.dither[m], 0.3)
        tp = m & (f > 0.88)
        zone[tp] = Z['belly']
        if glow_on:
            glow[tp] = np.maximum(glow[tp], 4)
    # external gills: feathery red filaments on their stalks, lit along the stalk's spine
    m = misc & (kind == GILL)
    if m.any():
        zone[m] = Z['accent']
        tone[m] = CT.quant(np.sin(f[m] * 40.0) * 0.8 + f[m] * 0.6, T.dither[m], 0.3)
        if glow_on:
            glow[m & (f > 0.85)] = np.maximum(glow[m & (f > 0.85)], 3)
    # a club: keratin scutes over bone
    m = misc & (kind == CLUB)
    if m.any():
        F1, F2, cid = worley(R / 0.05, 77)
        zone[m] = hz
        tone[m] = CT.quant((cid[m] - 0.5) * 1.2 - (np.clip(F2 - F1, 0, 1)[m] < 0.1) * 1.5, T.dither[m], 0.4)
