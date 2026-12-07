"""Appendages: the parts of a beast that are not hide stretched over its anatomy. Eyeballs and pupils, ears with
their inner fold, toes with nails, pads, hooves and claws, horns, teeth. Each is a small mesh in game space, bound to
the rig (one bone, or weights per vertex), with a paint tag the painter reads (paint.py) and the splice region it
belongs to.
"""
from __future__ import annotations

import math

import numpy as np

from sdf import nrm, frame


class Part:
    def __init__(self, name, V, F, bone, tag, region, weights=None, uvmode='unwrap', dens=1.0, smooth=True, info=None):
        self.name = name
        self.V = np.asarray(V, dtype=np.float64)
        self.F = [tuple(f) for f in F]
        self.bone = bone              # bone name (rigid) unless weights are given
        self.weights = weights        # per vertex dict bone name -> w
        self.tag = tag                # paint tag (paint.py): 'eye', 'pupil', 'ear', 'nail', 'pad', 'horn', ...
        self.region = region          # splice region: head, fore, hind, mid, tail, back
        self.uvmode = uvmode          # 'unwrap' (Blender) or 'eye' (a planar disc in the eye block)
        self.dens = dens              # texel density multiplier
        self.smooth = smooth
        self.info = info or {}
        self.vtag = None              # optional per vertex sub-tag (0..1 floats the painter reads)
        self.flare = None             # optional per vertex display-morph delta (n,3)
        # an optional part (a wild base species' gene-driven antlers, horns, tusks, mane, sail, frill, club): drawn only
        # for designs carrying one of `genes` (and none of `none`); `of` > 1 splits the designs that carry them into
        # seeded variants (this part is variant `v`); `scale` the range each design's copy is grown by about `at`
        self.opt = None               # dict(genes=[...], none=[...], v=0, of=1, scale=(lo, hi), at=point) or None

    def mirrored(self, name=None):
        """the -X twin (faces flipped so they stay outward)"""
        V = self.V * np.array([-1, 1, 1])
        F = [tuple(reversed(f)) for f in self.F]
        bone = _mirror_bone(self.bone) if self.bone else None
        W = [{_mirror_bone(b): x for b, x in w.items()} for w in self.weights] if self.weights else None
        p = Part(name or self.name.replace('l', 'r', 1), V, F, bone, self.tag, self.region, W, self.uvmode, self.dens, self.smooth, dict(self.info, mirror=True))
        p.vtag = self.vtag
        p.flare = None if self.flare is None else self.flare * np.array([-1, 1, 1])
        p.opt = None if self.opt is None else dict(self.opt, at=np.asarray(self.opt.get('at', self.V.mean(axis=0))) * np.array([-1, 1, 1]), twin=True)
        return p


def _mirror_bone(b):
    if b is None:
        return None
    if b.endswith('-1'):
        return b[:-2] + '1'
    if b.endswith('1') and not b.endswith('-1') and (b.startswith(('lid', 'eye', 'pupil', 'ear', 'leg', 'foot', 'wing', 'thumb', 'arm', 'hand'))):
        return b[:-1] + '-1'
    return b


# ------------------------------------------------------------------------------------------------ builders
def loft(path, prof, up=(0, 1, 0), cap0=True, cap1=True, frames=None):
    """a tube along `path` (n,3) whose section at station i is prof[i] (m,2) in the frame (side, up) normal to the path;
    returns (V, F); sections are closed loops, counter-clockwise seen from the path's end"""
    path = np.asarray(path, dtype=np.float64)
    n = len(path)
    V, F = [], []
    m = len(prof[0])
    for i in range(n):
        t = nrm(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
        if frames is not None:
            sx, uy = frames[i]
        else:
            Fm = frame(t, up)
            sx, uy = Fm[:, 0], Fm[:, 1]
        for (a, b) in prof[i]:
            V.append(path[i] + sx * a + uy * b)
    for i in range(n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            c, d = b + m, a + m
            F.append((a, b, c, d))
    if cap0:
        c0 = len(V)
        V.append(np.mean([V[j] for j in range(m)], axis=0))
        for j in range(m):
            F.append(((j + 1) % m, j, c0))
    if cap1:
        c1 = len(V)
        base = (n - 1) * m
        V.append(np.mean([V[base + j] for j in range(m)], axis=0))
        for j in range(m):
            F.append((base + j, base + (j + 1) % m, c1))
    return np.array(V), F


def ellipse(rx, ry, m=8, phase=0.0, flat=0.0):
    """an m-point ellipse (side rx, up ry); flat > 0 flattens its lower half (a sole)"""
    out = []
    for j in range(m):
        a = 2 * math.pi * j / m + phase
        x, y = math.cos(a) * rx, math.sin(a) * ry
        if y < 0:
            y *= 1 - flat
        out.append((x, y))
    return out


def uv_sphere(c, r, axis, up, seg=12, rings=8):
    """a sphere whose pole is `axis` (the eye's gaze)"""
    Fm = frame(axis, up)
    sx, uy, z = Fm[:, 0], Fm[:, 1], Fm[:, 2]
    V = [c + z * r]
    for i in range(1, rings):
        th = math.pi * i / rings
        for j in range(seg):
            ph = 2 * math.pi * j / seg
            V.append(c + (z * math.cos(th) + (sx * math.cos(ph) + uy * math.sin(ph)) * math.sin(th)) * r)
    V.append(c - z * r)
    F = []
    for j in range(seg):
        F.append((0, 1 + j, 1 + (j + 1) % seg))
    for i in range(rings - 2):
        for j in range(seg):
            a = 1 + i * seg + j
            b = 1 + i * seg + (j + 1) % seg
            F.append((a, a + seg, b + seg, b))
    last = len(V) - 1
    base = 1 + (rings - 2) * seg
    for j in range(seg):
        F.append((base + j, last, base + (j + 1) % seg))
    return np.array(V), F


def cornea_k(e):
    """the corneal dome: how far the clear cornea stands proud of the eyeball (fraction of its radius) and the half
    angle it covers. Mammals' corneas bulge visibly in profile (a horse's, a goat's), a frog's eye is a near sphere,
    a cat's or an owl's cornea is a tall dome over a deep chamber."""
    k = e.get('cornea', 0.07)
    ang = math.radians(e.get('cornea_ang', 48))
    return k, ang


def eye_radius(e, th):
    """the eye's surface radius at angle th from the gaze (the ball, with the corneal dome blended on)"""
    k, ang = cornea_k(e)
    x = np.clip(np.asarray(th) / ang, 0, 1)
    return e['r'] * (1 + k * (1 - x * x) ** 2)


def eye_parts(B):
    """eyeballs with their corneal dome, and the pupil plates lying on the dome, both sides. The ball is dense
    enough for the wet cornea's highlight to slide smoothly over it (the material makes the highlight, the paint never
    does)."""
    e = B.marks['eye']
    hd = B.marks['head']
    out = []
    pupil = e.get('pupil', 'round')
    for s, sd in ((1, 'l'), (-1, 'r')):
        c = e['c'] * np.array([s, 1, 1])
        g = e['gaze'] * np.array([s, 1, 1])
        V, F = uv_sphere(c, e['r'], g, hd['up'], seg=20, rings=14)
        # the dome: every vertex pushed out along its own direction by the cornea profile
        D = V - c
        L = np.linalg.norm(D, axis=1)
        th = np.arccos(np.clip((D @ g) / np.maximum(L, 1e-12), -1, 1))
        V = c + D / np.maximum(L, 1e-12)[:, None] * eye_radius(e, th)[:, None]
        F = _outward(V, F, c)
        p = Part('eye' + sd, V, F, 'eye%d' % s, 'eye', 'head', uvmode='eye', info=dict(c=c, g=g, r=e['r'], up=hd['up'], fwd=hd['f']))
        if s < 0:
            p.info['mirror'] = True
        out.append(p)
        # the pupil: a thin plate on the cornea, curved to it (the animator scales it to dilate)
        a = nrm(hd['f'] - g * float(hd['f'] @ g))
        b = nrm(np.cross(g, a))
        if b @ hd['up'] < 0:
            b = -b
        pw, ph = pupil_size(pupil)
        m = 16
        ring = []
        for j in range(m):
            t = 2 * math.pi * j / m
            # rounded rectangle for slit pupils (a goat's bar, a cat's slit), an ellipse otherwise
            ct, st = math.cos(t), math.sin(t)
            if pupil in ('h', 'v'):
                ct = np.sign(ct) * abs(ct) ** 0.6
                st = np.sign(st) * abs(st) ** 0.6
            x, y = ct * pw * e['r'], st * ph * e['r']
            d = nrm(g * e['r'] + a * x + b * y)
            thj = math.acos(max(-1.0, min(1.0, float(d @ g))))
            ring.append(c + d * float(eye_radius(e, thj)) * 1.004)
        V2 = [c + g * float(eye_radius(e, 0.0)) * 1.005] + ring
        F2 = _outward(np.array(V2), [(0, 1 + j, 1 + (j + 1) % m) for j in range(m)], c)
        out.append(Part('pupil' + sd, V2, F2, 'pupil%d' % s, 'pupil', 'head', uvmode='eye', smooth=False, info=dict(c=c, g=g, r=e['r'])))
    return out


def _outward(V, F, c):
    """faces wound so their normals point away from c (both eyes, whatever the frame's handedness)"""
    V = np.asarray(V)
    out = []
    for f in F:
        p = V[list(f)]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        out.append(tuple(f) if n @ (p.mean(axis=0) - c) >= 0 else tuple(reversed(f)))
    return out


def pupil_size(pupil):
    """the pupil's half width and half height as fractions of the eye's radius (as seen along the gaze)"""
    if pupil == 'h':
        return 0.32, 0.12      # a goat's or deer's bar: about two thirds of the iris across, never lid to lid
    if pupil == 'v':
        return 0.09, 0.5
    if pupil == 'pinhole':
        return 0.12, 0.12
    if pupil == 'heart':
        return 0.3, 0.24
    return 0.27, 0.27


def ear_leaf(root, out_dir, up, length, width, thick, cup=0.6, curl=0.3, tip=0.25, n=7, m=10, twist=0.0):
    """an ear: a leaf whose front face is hollowed into a cup (the concha) with a rolled rim; `out_dir` the ear's
    direction from its root, `up` the face it shows (the opening), `curl` how far the tip bends forward/in"""
    d0 = nrm(out_dir)
    face = nrm(np.asarray(up) - d0 * float(np.dot(up, d0)))
    side = nrm(np.cross(d0, face))
    path, prof = [], []
    for i in range(n):
        t = i / (n - 1)
        # the axis bends toward the face (and in) along its length
        bend = curl * t * t
        p = root + d0 * length * t + face * length * bend * 0.35
        path.append(p)
        # width: narrow at the root, widest at 40%, tapering to a rounded tip
        w = width * (0.55 + 1.2 * t) if t < 0.4 else width * (1.03 - (t - 0.4) / 0.6 * (1 - tip)) * (1.0 if t < 0.95 else 0.6)
        w *= 0.5
        th = thick * (1 - 0.6 * t) + thick * 0.15
        pts = []
        for j in range(m):
            a = 2 * math.pi * j / m
            x = math.cos(a) * w
            y = math.sin(a) * th
            # the front face (y > 0) is pressed in: the cup, deepest in the middle, the rim standing
            if y > 0:
                y -= cup * th * 2.2 * (1 - abs(math.cos(a)) ** 2) * (1 - t * 0.5)
            pts.append((x, y))
        prof.append(pts)
    # frames: side and the face direction (twisted a little toward the tip)
    frames = []
    for i in range(n):
        t = i / (n - 1)
        a = twist * t
        sx = side * math.cos(a) + face * math.sin(a)
        uy = face * math.cos(a) - side * math.sin(a)
        frames.append((sx, uy))
    V, F = loft(path, prof, frames=frames, cap0=True, cap1=True)
    # per vertex: 1 on the hollow (inner) face, 0 on the back
    vt = np.zeros(len(V))
    for i in range(n):
        for j in range(m):
            a = 2 * math.pi * j / m
            vt[i * m + j] = 1.0 if math.sin(a) > 0.2 else 0.0
    return V, F, vt


def digit(base, fwd, up, length, r0, r1, n=4, m=8, droop=0.0, flat=0.25, splay=None):
    """a toe or finger from `base` along `fwd`: a tapered tube with a flattened sole"""
    path, prof = [], []
    for i in range(n):
        t = i / (n - 1)
        p = base + fwd * length * t - up * droop * length * t * t
        path.append(p)
        r = r0 + (r1 - r0) * t
        prof.append(ellipse(r * 1.1, r * 0.85, m, flat=flat))
    return loft(path, prof, up=up)


def nail(base, fwd, up, length, width, height, curve=0.3, n=4, m=8, hooked=False):
    """a keratin nail, claw or hoof wall: a curved, tapering shell over a digit's tip"""
    path, prof = [], []
    for i in range(n):
        t = i / (n - 1)
        bend = curve * t * t
        p = base + fwd * length * t - up * length * bend * (1.0 if not hooked else 1.8)
        path.append(p)
        w = width * (1 - 0.75 * t ** 1.4) * 0.5
        h = height * (1 - 0.7 * t ** 1.2) * 0.5
        prof.append(ellipse(w, h, m, flat=0.55))
    return loft(path, prof, up=up)


def merge(parts_vf):
    V, F = [], []
    off = 0
    for v, f in parts_vf:
        V.append(np.asarray(v))
        F += [tuple(x + off for x in face) for face in f]
        off += len(v)
    return np.concatenate(V), F


def camel_foot(lb, side):
    """a camelid foot: two long toes on a broad leathery pad, each toe tipped with a curved nail"""
    J3 = lb.J[3] * np.array([side, 1, 1])
    toe = lb.J[4] * np.array([side, 1, 1])
    fwd = nrm(np.array([0, 0, 1.0]))
    up = np.array([0, 1.0, 0])
    sx = np.array([1.0, 0, 0])
    r = lb.radii[3]
    vf, tags = [], []
    # the pastern: from the fetlock down and forward to the toes' base
    base = np.array([J3[0], r * 0.95, toe[2] - r * 1.6])
    pv, pf = loft([J3 + up * r * 0.2, (J3 + base) / 2 + fwd * r * 0.1, base], [ellipse(r * 0.95, r * 0.9, 10), ellipse(r * 0.95, r * 0.85, 10), ellipse(r * 1.15, r * 0.8, 10, flat=0.3)], up=fwd, cap0=False, cap1=False)
    vf.append((pv, pf))
    tags += [0.0] * len(pv)
    for t in (-1, 1):
        b = base + sx * t * r * 0.55
        dv, df = digit(b, nrm(fwd + sx * t * 0.12 - up * 0.25), up, r * 2.6, r * 0.62, r * 0.5, flat=0.5)
        vf.append((dv, df))
        tags += [0.0] * len(dv)
        tip = b + nrm(fwd + sx * t * 0.12 - up * 0.25) * r * 2.1 + up * r * 0.18
        nv, nf = nail(tip, nrm(fwd + sx * t * 0.1 - up * 0.2), up, r * 0.95, r * 0.75, r * 0.5, curve=0.6)
        vf.append((nv, nf))
        tags += [1.0] * len(nv)
    # the sole pad: a broad flattened cushion under both toes
    pc = base + fwd * r * 1.2 - up * r * 0.55
    sv, sf = loft([pc - fwd * r * 1.3, pc, pc + fwd * r * 1.3], [ellipse(r * 1.0, r * 0.3, 10), ellipse(r * 1.45, r * 0.38, 10), ellipse(r * 1.1, r * 0.3, 10)], up=up)
    vf.append((sv, sf))
    tags += [0.5] * len(sv)
    V, F = merge(vf)
    return V, F, np.array(tags)


def paw(lb, side, toes=4, toe_len=0.02, toe_r=0.005, claw=0.005, spread=0.5, heel=True, claw_curve=0.5, hooked=False, webs=False):
    """a padded paw: a sole cushion from the ankle (or ball) forward, `toes` digits fanned over the front, each with a
    claw (vt 1), the soles' pads (vt 0.5), the furred top (vt 0)"""
    J3 = lb.J[3] * np.array([side, 1, 1])
    toe = lb.J[4] * np.array([side, 1, 1])
    fwd = nrm(np.array([0.0, 0, 1.0]) * 1 + (toe - J3) * np.array([1, 0, 1]) * 0.0)
    up = np.array([0, 1.0, 0])
    sx = np.array([1.0, 0, 0])
    r = lb.radii[3]
    vf, tags = [], []
    base = np.array([J3[0], r * 0.6, J3[2]])
    front = np.array([toe[0], r * 0.55, toe[2] - toe_len * 0.6])
    sv, sf = loft([J3 + up * r * 0.4, (J3 + base) / 2 + fwd * r * 0.2, base, front], [ellipse(r * 0.95, r * 0.9, 10), ellipse(r * 1.0, r * 0.8, 10), ellipse(r * 1.15, r * 0.6, 10, flat=0.6), ellipse(r * 1.25, r * 0.55, 10, flat=0.6)], up=up, cap0=False)
    vf.append((sv, sf))
    tags += [0.0] * len(sv)
    for i in range(toes):
        a = (i - (toes - 1) / 2) / max(1, (toes - 1) / 2)
        d = nrm(fwd + sx * a * spread * 0.45)
        b = front + sx * a * r * 1.0
        dv, df = digit(b, d, up, toe_len, toe_r, toe_r * 0.8, flat=0.5, droop=0.15)
        vf.append((dv, df))
        tags += [0.0] * len(dv)
        tip = b + d * toe_len * 0.85 + up * toe_r * 0.2
        nv, nf = nail(tip, nrm(d - up * 0.15), up, claw, toe_r * 1.3, toe_r * 1.0, curve=claw_curve, hooked=hooked)
        vf.append((nv, nf))
        tags += [1.0] * len(nv)
        # the toe's pad under it
        pv, pf = loft([b + d * toe_len * 0.3 - up * toe_r * 0.55, b + d * toe_len * 0.7 - up * toe_r * 0.6], [ellipse(toe_r * 0.8, toe_r * 0.35, 8), ellipse(toe_r * 0.7, toe_r * 0.3, 8)], up=up)
        vf.append((pv, pf))
        tags += [0.5] * len(pv)
    # the main pad under the sole
    pc = (base + front) / 2 - up * r * 0.45
    pv, pf = loft([pc - fwd * r * 0.9, pc, pc + fwd * r * 0.8], [ellipse(r * 0.7, r * 0.25, 10), ellipse(r * 1.0, r * 0.3, 10), ellipse(r * 0.8, r * 0.25, 10)], up=up)
    vf.append((pv, pf))
    tags += [0.5] * len(pv)
    V, F = merge(vf)
    return V, F, np.array(tags)


def bands(P, N, T, rings, kmax, thick, lift=0.0, rim=0.0, flare_up=0.0):
    """armour bands grown over the back from the fitted hide: each band spans a run of rings, from step -kmax to
    +kmax round the dorsal midline, standing `thick` off the hide; its rear edge rides `lift` higher than the next
    band's front, so the bands shingle; `rim` turns each band's lateral edges down and out. Returns (V, F, vt, flare)
    with vt 0 on top faces, 1 on the rear lips and the undersides (paint darker)."""
    from topo import M
    V, F, vt, fl = [], [], [], []
    ks = list(range(-kmax, kmax + 1))
    nk = len(ks)
    for bi, (r0, r1) in enumerate(rings):
        base = len(V)
        rows = list(range(r0, r1 + 1))
        for ri, r in enumerate(rows):
            t = ri / max(1, len(rows) - 1)
            for j, k in enumerate(ks):
                v = _ring_v(T, r, k)
                edge = abs(k) / kmax
                off = thick * (1 + lift * t) * (1 - 0.35 * edge ** 3)
                p = P[v] + N[v] * off
                if rim and edge > 0.8:
                    s = (edge - 0.8) / 0.2
                    p = p + N[v] * rim * s - np.array([0, 1.0, 0]) * rim * s * 0.6
                V.append(p)
                vt.append(0.0)
                fl.append(N[v] * flare_up * (0.3 + t))
        nr = len(rows)
        for ri in range(nr - 1):
            for j in range(nk - 1):
                a = base + ri * nk + j
                F.append((a, a + 1, a + nk + 1, a + nk))
        # the band's rear lip: drops back to the hide (behind the band = lower ring index)
        lip0 = len(V)
        for j, k in enumerate(ks):
            v = _ring_v(T, r0, k)
            V.append(P[v] + N[v] * thick * 0.25)
            vt.append(1.0)
            fl.append(np.zeros(3))
        for j in range(nk - 1):
            a, b = base + j, base + j + 1
            F.append((lip0 + j, lip0 + j + 1, b, a))
        # the band's front edge tucks under the band ahead
        lip1 = len(V)
        for j, k in enumerate(ks):
            v = _ring_v(T, r1, k)
            V.append(P[v] + N[v] * thick * 0.2)
            vt.append(1.0)
            fl.append(np.zeros(3))
        top = base + (nr - 1) * nk
        for j in range(nk - 1):
            F.append((top + j, top + j + 1, lip1 + j + 1, lip1 + j))
    return np.array(V), F, np.array(vt), np.array(fl)


def _ring_v(T, r, k):
    """the template vertex at (ring, step), or over a hole (an eye, a socket) the nearest one toward the midline"""
    from topo import M
    for kk in sorted(range(-abs(k), abs(k) + 1), key=lambda q: abs(q - k)):
        for role in ('ring', 'lip'):
            v = T.index.get((role, r, kk % M))
            if v is not None:
                return v
    raise KeyError(('ring', r, k))


def orient_out(S, V, F):
    """turn every face so its normal leaves the anatomy (the distance field's gradient at its centre)"""
    V = np.asarray(V)
    C = np.array([V[list(f)].mean(axis=0) for f in F])
    G = S.normal(C)
    out = []
    for f, g in zip(F, G):
        p = V[list(f)]
        n = np.zeros(3)
        for i in range(len(f)):
            n += np.cross(p[i], p[(i + 1) % len(f)])
        out.append(tuple(reversed(f)) if n @ g < 0 else tuple(f))
    return out


def _grid_at(P, T, r, k, roles=('ring',)):
    """the hide at a fractional (ring, step): bilinear over the four template vertices round it (None over a hole)"""
    from topo import M
    r0, k0 = int(np.floor(r)), int(np.floor(k))
    fr, fk = r - r0, k - k0
    out = 0.0
    for dr, wr in ((0, 1 - fr), (1, fr)):
        for dk, wk in ((0, 1 - fk), (1, fk)):
            if wr * wk == 0:
                continue
            v = None
            for role in roles:
                v = T.index.get((role, r0 + dr, (k0 + dk) % M))
                if v is not None:
                    break
            if v is None:
                return None, None
            out = out + P[v] * wr * wk
    # the nearest vertex carries the skin weights
    for role in roles:
        v = T.index.get((role, int(round(r)), int(round(k)) % M))
        if v is not None:
            return out, v
    return out, None


def scales(P, N, T, W, sel, thick, length=1.25, width=1.15, lift=0.6, rows=None, kstep=1.0, flare_up=1.0, keel=0.25):
    """overlapping horn scales grown from the hide like a pine cone's: one scale per (ring, step) cell where
    sel(r, k) holds, staggered half a step on alternate rings, each rooted toward the head and lying back over the
    row behind it, its free edge lifted `lift` of its thickness; on display (flare) the free edges rise. Returns
    (V, F, W, vt, flare): vt 0 on the scale's face, 1 on its free rim (the painter's rim line)."""
    from topo import M
    from sdf import nrm
    V, F, Wo, vt, fl = [], [], [], [], []
    rows = rows if rows is not None else range(0, 60)
    for r in rows:
        off = 0.5 * kstep if r % 2 else 0.0
        k = -M / 2 + off
        while k < M / 2:
            if not sel(r, k):
                k += kstep
                continue
            a, va = _grid_at(P, T, r + 0.45, k)
            b, vb = _grid_at(P, T, r - 0.5 * length, k)
            l_, _ = _grid_at(P, T, r, k - 0.5 * width * kstep)
            rr, _ = _grid_at(P, T, r, k + 0.5 * width * kstep)
            m, vm = _grid_at(P, T, r, k)
            if a is None or b is None or l_ is None or rr is None or m is None or vm is None:
                k += kstep
                continue
            n = nrm(N[vm])
            back = b - a
            side = rr - l_
            L = np.linalg.norm(back)
            h = thick
            base = len(V)
            pts = [a + n * h * 0.1,                                                  # 0 root
                   a + side * 0.3 + n * h * 0.25, m + side * 0.5 + n * h * 0.55,   # 1 root right, 2 right
                   b + back * 0.05 + n * h * lift + n * h * 0.4,                     # 3 tip (free, lifted)
                   m - side * 0.5 + n * h * 0.55, a - side * 0.3 + n * h * 0.25,   # 4 left, 5 root left
                   m + back * 0.1 + n * h * (0.9 + keel)]                            # 6 the keel crown
            low = [m + side * 0.48 + n * h * 0.12, b + back * 0.02 + n * h * 0.2, m - side * 0.48 + n * h * 0.12]  # 7 8 9
            V += pts + low
            for i in range(6):
                F.append((base + 6, base + i, base + (i + 1) % 6))
            F.append((base + 2, base + 7, base + 8, base + 3))
            F.append((base + 3, base + 8, base + 9, base + 4))
            w = W[vm]
            Wo += [w] * 10
            vt += [0.0, 0.0, 0.3, 1.0, 0.3, 0.0, 0.0, 1.0, 1.0, 1.0]
            for i, p in enumerate(pts + low):
                t = np.clip(((p - a) @ back) / max(L * L, 1e-9), 0, 1)
                fl.append(n * flare_up * h * 2.2 * t ** 1.5 + back * 0.0)
            k += kstep
    return np.array(V), F, Wo, np.array(vt), np.array(fl)


def quills(P, N, T, W, cells, length, width, lie=0.85, thick=0.35, curve=0.25, erect=1.0):
    """a crest of quills or stiff locks rooted at template cells [(ring, step, scale)], each lying back toward the tail
    (`lie` 0 upright .. 1 flat on the hide), a flattened blade `width` across and `thick` of that deep, curving
    `curve` toward the hide at its tip. On display (flare) they stand: the flare moves each blade to `erect` of
    upright. Returns (V, F, W, vt, flare): vt runs 0 at the root to 1 at the tip."""
    from topo import M
    from sdf import nrm
    V, F, Wo, vt, fl = [], [], [], [], []
    for (r, k, sc) in cells:
        v = T.index.get(('ring', int(r), int(k) % M))
        vb = T.index.get(('ring', max(0, int(r) - 1), int(k) % M))
        if v is None or vb is None:
            continue
        n = nrm(N[v])
        back = nrm((P[vb] - P[v]) - n * float((P[vb] - P[v]) @ n))
        side = nrm(np.cross(n, back))
        L = length * sc
        ang = math.radians(90 * lie)
        d = nrm(n * math.cos(ang) + back * math.sin(ang))
        de = nrm(n * math.cos(math.radians(90 * (1 - erect))) + back * math.sin(math.radians(90 * (1 - erect))))
        root = P[v] - n * L * 0.06
        base = len(V)
        for i, t in enumerate((0.0, 0.5)):
            c = root + d * L * t - n * L * curve * t * t * 0.5
            ce = root + de * L * t
            w = width * sc * (1 - 0.35 * t)
            hh = w * thick
            prof = [side * w * 0.5, n * hh * 0.5 - back * 0, -side * w * 0.5, -n * hh * 0.5]
            pe = [side * w * 0.5, n * hh * 0.5, -side * w * 0.5, -n * hh * 0.5]
            for q, qe in zip(prof, pe):
                V.append(c + q)
                fl.append((ce + qe) - (c + q))
                vt.append(t)
        tip = root + d * L - n * L * curve * 0.5
        tipe = root + de * L
        V.append(tip)
        fl.append(tipe - tip)
        vt.append(1.0)
        for j in range(4):
            a, b = base + j, base + (j + 1) % 4
            F.append((a, b, b + 4, a + 4))
            F.append((a + 4, b + 4, base + 8))
        Wo += [W[v]] * 9
    return np.array(V), F, Wo, np.array(vt), np.array(fl)


def hoof(lb, side, toe_slope=0.55, split=False):
    """an unguligrade hoof: a keratin capsule (vt 1) from the coronet just under the fetlock to the ground, its wall
    sloping forward, a flat sole; above it a short band of skin (vt 0). `split` cleaves it into two claws."""
    J3 = lb.J[3] * np.array([side, 1, 1])
    toe = lb.J[4] * np.array([side, 1, 1])
    up = np.array([0, 1.0, 0])
    r = lb.radii[4]
    fwd = np.array([0, 0, 1.0])
    gnd = np.array([toe[0], 0.0, (J3[2] + toe[2]) / 2])
    cor = gnd + up * r * 1.1 - fwd * r * 0.2
    out, tags = [], []
    claws = ((-0.5, 0.55), (0.5, 0.55)) if split else ((0.0, 1.0),)
    for off, wk in claws:
        sx = np.array([1.0, 0, 0]) * off * r * 1.05
        path = [J3 + sx * 0.3 + up * r * 0.1, cor + sx + up * r * 0.25, cor + sx, gnd + sx + up * r * 0.12 + fwd * r * toe_slope * 0.5, gnd + sx + fwd * r * toe_slope * 0.5 + up * 0.002]
        prof = [ellipse(r * 0.85 * wk + r * 0.1, r * 0.8, 10), ellipse(r * 0.95 * wk + r * 0.08, r * 0.9, 10), ellipse(r * 1.0 * wk + r * 0.05, r * 0.95, 10),
                ellipse(r * 1.15 * wk, r * 1.15, 10, flat=0.2), ellipse(r * 1.18 * wk, r * 1.2, 10, flat=0.3)]
        V, F = loft(path, prof, up=fwd, cap0=False, cap1=True)
        m = 10
        t = [0.0] * (2 * m) + [1.0] * (len(V) - 2 * m)
        out.append((V, F))
        tags += t
    V, F = merge(out)
    return V, F, np.array(tags)
