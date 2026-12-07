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

    def mirrored(self, name=None):
        """the -X twin (faces flipped so they stay outward)"""
        V = self.V * np.array([-1, 1, 1])
        F = [tuple(reversed(f)) for f in self.F]
        bone = _mirror_bone(self.bone) if self.bone else None
        W = [{_mirror_bone(b): x for b, x in w.items()} for w in self.weights] if self.weights else None
        p = Part(name or self.name.replace('l', 'r', 1), V, F, bone, self.tag, self.region, W, self.uvmode, self.dens, self.smooth, dict(self.info, mirror=True))
        p.vtag = self.vtag
        p.flare = None if self.flare is None else self.flare * np.array([-1, 1, 1])
        return p


def _mirror_bone(b):
    if b is None:
        return None
    if b.endswith('-1'):
        return b[:-2] + '1'
    if b.endswith('1') and not b.endswith('-1') and (b.startswith(('lid', 'eye', 'pupil', 'ear', 'leg', 'foot'))):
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


def eye_parts(B):
    """eyeballs and pupil plates, both sides"""
    e = B.marks['eye']
    hd = B.marks['head']
    out = []
    pupil = e.get('pupil', 'round')
    for s, sd in ((1, 'l'), (-1, 'r')):
        c = e['c'] * np.array([s, 1, 1])
        g = e['gaze'] * np.array([s, 1, 1])
        V, F = uv_sphere(c, e['r'], g, hd['up'], seg=14, rings=9)
        if s < 0:
            F = [tuple(reversed(f)) for f in F]
        p = Part('eye' + sd, V, F, 'eye%d' % s, 'eye', 'head', uvmode='eye', info=dict(c=c, g=g, r=e['r'], up=hd['up'], fwd=hd['f']))
        if s < 0:
            p.info['mirror'] = True
        out.append(p)
        # the pupil: a thin plate on the cornea, curved to the eyeball (the animator scales it to dilate)
        a = nrm(hd['f'] - g * float(hd['f'] @ g))
        b = nrm(np.cross(g, a))
        if b @ hd['up'] < 0:
            b = -b
        if pupil == 'h':
            pw, ph = 0.5, 0.17
        elif pupil == 'v':
            pw, ph = 0.1, 0.55
        elif pupil == 'pinhole':
            pw, ph = 0.12, 0.12
        else:
            pw, ph = 0.3, 0.3
        m = 12
        R = e['r'] * 1.006
        ring, inner = [], []
        for j in range(m):
            t = 2 * math.pi * j / m
            # rounded rectangle for slit pupils (a camelid's or a goat's bar), an ellipse otherwise
            ct, st = math.cos(t), math.sin(t)
            if pupil in ('h', 'v'):
                ct = np.sign(ct) * abs(ct) ** 0.6
                st = np.sign(st) * abs(st) ** 0.6
            x, y = ct * pw * e['r'], st * ph * e['r']
            d = nrm(g * R + a * x + b * y)
            ring.append(c + d * R)
        V2 = [c + g * R * 1.001] + ring
        F2 = [(0, 1 + j, 1 + (j + 1) % m) for j in range(m)]
        if s < 0:
            F2 = [tuple(reversed(f)) for f in F2]
        out.append(Part('pupil' + sd, V2, F2, 'pupil%d' % s, 'pupil', 'head', uvmode='eye', smooth=False, info=dict(c=c, g=g, r=e['r'])))
    return out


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
                v = T.index[('ring', r, k % M)]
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
            v = T.index[('ring', r0, k % M)]
            V.append(P[v] + N[v] * thick * 0.25)
            vt.append(1.0)
            fl.append(np.zeros(3))
        for j in range(nk - 1):
            a, b = base + j, base + j + 1
            F.append((lip0 + j, lip0 + j + 1, b, a))
        # the band's front edge tucks under the band ahead
        lip1 = len(V)
        for j, k in enumerate(ks):
            v = T.index[('ring', r1, k % M)]
            V.append(P[v] + N[v] * thick * 0.2)
            vt.append(1.0)
            fl.append(np.zeros(3))
        top = base + (nr - 1) * nk
        for j in range(nk - 1):
            F.append((top + j, top + j + 1, lip1 + j + 1, lip1 + j))
    return np.array(V), F, np.array(vt), np.array(fl)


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
