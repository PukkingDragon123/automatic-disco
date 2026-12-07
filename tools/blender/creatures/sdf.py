"""Signed distance fields for creature anatomy (numpy, vectorised over points).

A creature's body is modelled the way an anatomist would block it: bones (round cones, capsules), muscle bellies and
fat (oriented ellipsoids) and cut-outs (eye sockets, nostrils), smooth-unioned into one hide. The template mesh
(topo.py) is then fitted onto the zero level set (fit.py), so every species shares one topology.

    S = Scene()
    S.ell(c, (rx, ry, rz), axes=frame(x, y), k=.04, group='trunk')     # an oriented ellipsoid
    S.cone(a, b, ra, rb, k=.03, group='limb_fr')                       # a round cone (tapered capsule)
    S.sub(...)                                                          # smooth subtraction (any primitive)
    d = S.eval(P)                     # (N,) signed distance, negative inside
    d = S.eval(P, groups={'trunk'})   # only some groups (the trunk without its limbs, say)
    n = S.normal(P)                   # outward unit normals (central differences)

Coordinates are game space: metres, +Y up, +Z forward (the head), +X the animal's left.
"""
from __future__ import annotations

import numpy as np

EPS = 1e-9


def nrm(v):
    v = np.asarray(v, dtype=np.float64)
    return v / max(np.linalg.norm(v), EPS)


def frame(fwd, up=(0, 1, 0)):
    """an orthonormal frame (3x3, columns x, y, z) whose z is `fwd` and whose y leans toward `up`"""
    z = nrm(fwd)
    u = np.asarray(up, dtype=np.float64)
    if abs(np.dot(z, nrm(u))) > 0.98:
        u = np.array([1.0, 0, 0]) if abs(z[0]) < 0.9 else np.array([0, 0, 1.0])
    x = nrm(np.cross(u, z))
    y = np.cross(z, x)
    return np.stack([x, y, z], axis=1)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


class Prim:
    __slots__ = ('kind', 'p', 'k', 'group', 'op', 'bbox')

    def __init__(self, kind, p, k, group, op):
        self.kind, self.p, self.k, self.group, self.op = kind, p, k, group, op
        self.bbox = None


def _ell(P, c, r, R):
    q = (P - c) @ R  # local coordinates
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return np.where(k1 > EPS, k0 * (k0 - 1.0) / np.maximum(k1, EPS), -r.min())


def _rcone(P, a, b, r1, r2):
    # Inigo Quilez's exact round cone
    ba = b - a
    l2 = float(ba @ ba)
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / max(l2, EPS)
    pa = P - a
    y = pa @ ba
    z = y - l2
    w = pa * l2 - np.outer(y, ba)
    x2 = np.einsum('ij,ij->i', w, w)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d3 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    d1 = np.sqrt(x2 + z2) * il2 - r2
    d2 = np.sqrt(x2 + y2) * il2 - r1
    out = np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d3))
    return out


class Scene:
    def __init__(self):
        self.prims: list[Prim] = []
        self.offset = 0.0  # a fur or fat coat over everything (grows the hide outward)

    # ---------------------------------------------------------------- primitives
    def ell(self, c, r, axes=None, k=0.04, group='trunk', op='add'):
        R = np.eye(3) if axes is None else np.asarray(axes, dtype=np.float64)
        p = (np.asarray(c, dtype=np.float64), np.maximum(np.asarray(r, dtype=np.float64), 1e-4), R)
        pr = Prim('ell', p, k, group, op)
        m = float(np.max(p[1]))
        pr.bbox = (p[0] - m, p[0] + m)
        self.prims.append(pr)
        return pr

    def ell_ab(self, a, b, rw, rh, up=(0, 1, 0), k=0.04, group='trunk', op='add', ext=0.0):
        """an ellipsoid spanning a..b (its long axis), half-width rw (across, toward the frame's x) and half-height rh"""
        a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
        c = (a + b) / 2
        L = np.linalg.norm(b - a) / 2 + ext
        return self.ell(c, (rw, rh, L), axes=frame(b - a, up), k=k, group=group, op=op)

    def cone(self, a, b, r1, r2, k=0.03, group='trunk', op='add'):
        a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
        pr = Prim('rcone', (a, b, float(r1), float(r2)), k, group, op)
        m = max(r1, r2)
        pr.bbox = (np.minimum(a, b) - m, np.maximum(a, b) + m)
        self.prims.append(pr)
        return pr

    def chain(self, pts, radii, k=0.03, group='trunk'):
        """round cones through a polyline with a radius per point"""
        for i in range(len(pts) - 1):
            self.cone(pts[i], pts[i + 1], radii[i], radii[i + 1], k=k, group=group)

    def sphere(self, c, r, k=0.03, group='trunk', op='add'):
        return self.ell(c, (r, r, r), k=k, group=group, op=op)

    # ---------------------------------------------------------------- evaluation
    @staticmethod
    def _one(pr, P):
        if pr.kind == 'ell':
            return _ell(P, *pr.p)
        return _rcone(P, *pr.p)

    def eval(self, P, groups=None, exclude=None):
        P = np.atleast_2d(np.asarray(P, dtype=np.float64))
        d = np.full(len(P), 1e3)
        for pr in self.prims:
            if groups is not None and not any(pr.group == g or pr.group.startswith(g + ':') for g in groups):
                continue
            if exclude is not None and any(pr.group == g or pr.group.startswith(g + ':') for g in exclude):
                continue
            # far points cannot be changed by this primitive (bbox grown by its blend radius)
            lo, hi = pr.bbox
            pad = pr.k + 0.02
            m = np.all((P >= lo - pad) & (P <= hi + pad), axis=1) if len(P) > 256 else None
            if m is not None:
                if not m.any():
                    if pr.op == 'sub':
                        continue
                    continue
                idx = np.nonzero(m)[0]
                v = self._one(pr, P[idx])
                if pr.op == 'add':
                    d[idx] = smin(d[idx], v, pr.k)
                else:
                    d[idx] = smax(d[idx], -v, pr.k)
            else:
                v = self._one(pr, P)
                d = smin(d, v, pr.k) if pr.op == 'add' else smax(d, -v, pr.k)
        return d - self.offset

    def normal(self, P, groups=None, h=1e-3):
        P = np.atleast_2d(np.asarray(P, dtype=np.float64))
        n = np.zeros_like(P)
        for i in range(3):
            e = np.zeros(3)
            e[i] = h
            n[:, i] = self.eval(P + e, groups) - self.eval(P - e, groups)
        ln = np.linalg.norm(n, axis=1, keepdims=True)
        return n / np.maximum(ln, EPS)

    def project(self, P, groups=None, iters=3):
        """pull points onto the surface along the gradient"""
        P = np.array(P, dtype=np.float64)
        for _ in range(iters):
            d = self.eval(P, groups)
            n = self.normal(P, groups)
            P -= n * d[:, None]
        return P

    def ray(self, O, D, groups=None, smax_=None, steps=48):
        """first exit (inside -> outside) along each ray O + s D; returns s (NaN where none is found within smax)"""
        O = np.asarray(O, dtype=np.float64)
        D = np.asarray(D, dtype=np.float64)
        N = len(O)
        smax_ = np.full(N, 3.0) if smax_ is None else np.broadcast_to(np.asarray(smax_, dtype=np.float64), (N,)).copy()
        s = np.zeros(N)
        lo = np.zeros(N)
        done = np.zeros(N, dtype=bool)
        hit = np.full(N, np.nan)
        d = self.eval(O, groups)
        outside0 = d > 0  # rays that start outside: search inward later
        for _ in range(steps):
            act = ~done & ~outside0
            if not act.any():
                break
            idx = np.nonzero(act)[0]
            step = np.maximum(-d[idx] * 0.85, 0.002 + smax_[idx] * 0.004)
            lo[idx] = s[idx]
            s[idx] = np.minimum(s[idx] + step, smax_[idx])
            d[idx] = self.eval(O[idx] + D[idx] * s[idx, None], groups)
            crossed = d[idx] >= 0
            ended = (s[idx] >= smax_[idx]) & ~crossed
            done[idx[ended]] = True
            ci = idx[crossed]
            if len(ci):
                a, b = lo[ci].copy(), s[ci].copy()
                for _ in range(10):
                    m = (a + b) / 2
                    dm = self.eval(O[ci] + D[ci] * m[:, None], groups)
                    a = np.where(dm < 0, m, a)
                    b = np.where(dm < 0, b, m)
                hit[ci] = (a + b) / 2
                done[ci] = True
        return hit
