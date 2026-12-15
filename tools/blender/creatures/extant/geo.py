"""EXTANT creature geometry (numpy only).

Anatomy is blocked out as signed distance primitives (ellipsoids, elliptical round cones, rounded boxes) smooth-unioned
on a grid, each primitive evaluated only over its own block of the grid; the hide is polygonized with surface nets,
projected onto the zero set and Taubin-smoothed. Thin or hard structures (horns, claws, teeth, quills, plates, sails,
frills, feathers, toes) are parametric meshes: tubes along a path and sheets along a base curve.

Game space: metres, +Y up, +Z forward (the head), +X the animal's left.
"""
import numpy as np

EPS = 1e-9


def nrm(v):
    v = np.asarray(v, dtype=np.float64)
    return v / max(float(np.linalg.norm(v)), EPS)


def nrm_rows(a):
    a = np.asarray(a, dtype=np.float64)
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), EPS)


def frame(fwd, up=(0, 1, 0)):
    """orthonormal 3x3 (columns x, y, z): z along fwd, y toward up"""
    z = nrm(fwd)
    u = nrm(up)
    if abs(float(np.dot(z, u))) > 0.985:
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


def sstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------------ primitives
class Prim:
    """one anatomy primitive: kind 'ell' | 'cone' | 'box'; op 'add' (smooth union) or 'sub' (smooth subtraction)"""
    __slots__ = ('kind', 'a', 'k', 'op', 'solid', 'tag', 'lo', 'hi')

    def __init__(self, kind, a, k, op, solid, tag, lo, hi):
        self.kind, self.a, self.k, self.op, self.solid, self.tag, self.lo, self.hi = kind, a, k, op, solid, tag, lo, hi

    def eval(self, P):
        a = self.a
        if self.kind == 'ell':
            q = (P - a['c']) @ a['R']
            r = a['r']
            k0 = np.linalg.norm(q / r, axis=-1)
            k1 = np.linalg.norm(q / (r * r), axis=-1)
            return k0 * (k0 - 1.0) / np.maximum(k1, EPS)
        if self.kind == 'cone':
            q = (P - a['a']) @ a['R']
            x = np.hypot(q[:, 0] / a['wx'], q[:, 1] / a['wy'])
            z = q[:, 2]
            L, r1, r2 = a['L'], a['r1'], a['r2']
            b = (r1 - r2) / L
            c = np.sqrt(max(1.0 - b * b, 1e-6))
            kk = -b * x + c * z
            d = np.where(kk < 0, np.hypot(x, z) - r1,
                         np.where(kk > c * L, np.hypot(x, z - L) - r2, x * c + z * b - r1))
            return d * min(a['wx'], a['wy'], 1.0)
        if self.kind == 'box':
            q = np.abs((P - a['c']) @ a['R']) - a['h']
            out = np.linalg.norm(np.maximum(q, 0.0), axis=-1)
            return out + np.minimum(q.max(axis=-1), 0.0) - a['rr']
        raise ValueError(self.kind)


def _bounds(c, ext):
    c = np.asarray(c, dtype=np.float64)
    return c - ext, c + ext


def ell(c, r, R=None, k=0.02, op='add', solid=0, tag=''):
    c = np.asarray(c, dtype=np.float64)
    r = np.maximum(np.asarray(r, dtype=np.float64), 1e-4)
    R = np.eye(3) if R is None else np.asarray(R, dtype=np.float64)
    ext = np.abs(R) @ r
    lo, hi = _bounds(c, ext + k)
    return Prim('ell', dict(c=c, r=r, R=R), k, op, solid, tag, lo, hi)


def cone(a, b, r1, r2, wx=1.0, wy=1.0, up=(0, 1, 0), k=0.02, op='add', solid=0, tag=''):
    """a round cone from a (radius r1) to b (r2); its cross-section is squashed to an ellipse wx : wy (x the side,
    y toward `up`)"""
    a = np.asarray(a, dtype=np.float64)
    b = np.asarray(b, dtype=np.float64)
    L = max(float(np.linalg.norm(b - a)), 1e-4)
    if abs(r1 - r2) >= L * 0.97:          # the formula needs |r1 - r2| < L
        if r1 > r2:
            r2 = r1 - L * 0.97
        else:
            r1 = r2 - L * 0.97
    R = frame(b - a, up)
    rr = max(r1, r2) * max(wx, wy, 1.0)
    lo = np.minimum(a, b) - rr - k
    hi = np.maximum(a, b) + rr + k
    return Prim('cone', dict(a=a, R=R, L=L, r1=float(r1), r2=float(r2), wx=float(wx), wy=float(wy)), k, op, solid, tag, lo, hi)


def box(c, h, R=None, rr=0.0, k=0.02, op='add', solid=0, tag=''):
    c = np.asarray(c, dtype=np.float64)
    h = np.asarray(h, dtype=np.float64)
    R = np.eye(3) if R is None else np.asarray(R, dtype=np.float64)
    ext = np.abs(R) @ (h + rr)
    lo, hi = _bounds(c, ext + k)
    return Prim('box', dict(c=c, h=h, R=R, rr=float(rr)), k, op, solid, tag, lo, hi)


def mirror_prim(p):
    """the -X twin of a +X primitive"""
    a = dict(p.a)
    M = np.diag([-1.0, 1.0, 1.0])
    for key in ('c', 'a'):
        if key in a:
            a[key] = a[key] * np.array([-1.0, 1, 1])
    if 'R' in a:
        R = M @ a['R']
        R[:, 0] = -R[:, 0]         # keep it right-handed (x flips with the mirror)
        a['R'] = R
    lo = p.lo.copy()
    hi = p.hi.copy()
    lo[0], hi[0] = -p.hi[0], -p.lo[0]
    return Prim(p.kind, a, p.k, p.op, p.solid, p.tag, lo, hi)


# ------------------------------------------------------------------------------------------------ the grid
class Field:
    """the signed distance of a set of primitives (one solid) sampled on a regular grid"""

    def __init__(self, prims, h, pad=3):
        adds = [p for p in prims if p.op == 'add']
        subs = [p for p in prims if p.op != 'add']
        lo = np.min([p.lo for p in adds], axis=0) - pad * h
        hi = np.max([p.hi for p in adds], axis=0) + pad * h
        self.h = h
        self.o = lo
        self.n = np.ceil((hi - lo) / h).astype(int) + 1
        D = np.full(tuple(self.n), 1e3, dtype=np.float32)
        for p in adds + subs:
            i0 = np.clip(np.floor((p.lo - lo) / h).astype(int) - 1, 0, self.n - 1)
            i1 = np.clip(np.ceil((p.hi - lo) / h).astype(int) + 2, 0, self.n)
            if np.any(i1 <= i0):
                continue
            xs = [lo[a] + h * np.arange(i0[a], i1[a]) for a in range(3)]
            G = np.stack(np.meshgrid(*xs, indexing='ij'), axis=-1).reshape(-1, 3)
            d = p.eval(G).reshape(tuple(i1 - i0)).astype(np.float32)
            blk = D[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]]
            if p.op == 'add':
                D[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]] = smin(blk, d, p.k)
            else:
                D[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]] = smax(blk, -d, p.k)
        self.D = D

    def sample(self, P):
        """trilinear D at points P (n, 3)"""
        g = (np.asarray(P) - self.o) / self.h
        i = np.clip(np.floor(g).astype(int), 0, self.n - 2)
        f = np.clip(g - i, 0.0, 1.0)
        D = self.D
        x, y, z = i[:, 0], i[:, 1], i[:, 2]
        fx, fy, fz = f[:, 0], f[:, 1], f[:, 2]
        c00 = D[x, y, z] * (1 - fx) + D[x + 1, y, z] * fx
        c10 = D[x, y + 1, z] * (1 - fx) + D[x + 1, y + 1, z] * fx
        c01 = D[x, y, z + 1] * (1 - fx) + D[x + 1, y, z + 1] * fx
        c11 = D[x, y + 1, z + 1] * (1 - fx) + D[x + 1, y + 1, z + 1] * fx
        return (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz

    def grad(self, P):
        e = self.h * 0.5
        out = np.zeros((len(P), 3))
        for a in range(3):
            d = np.zeros(3)
            d[a] = e
            out[:, a] = (self.sample(P + d) - self.sample(P - d)) / (2 * e)
        return out

    def project(self, P, iters=2):
        for _ in range(iters):
            g = self.grad(P)
            d = self.sample(P)
            P = P - (d / np.maximum((g * g).sum(-1), 1e-6))[:, None] * g
        return P


def surface_nets(F):
    """polygonize a Field: vertices (n, 3), quads (m, 4) wound counter-clockwise seen from outside"""
    D = F.D
    s = D < 0
    nc = np.array(D.shape) - 1
    corners = [s[i:i + nc[0], j:j + nc[1], k:k + nc[2]] for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    anyin = np.zeros(tuple(nc), bool)
    allin = np.ones(tuple(nc), bool)
    for c in corners:
        anyin |= c
        allin &= c
    act = anyin & ~allin
    cid = -np.ones(tuple(nc), np.int64)
    na = int(act.sum())
    cid[act] = np.arange(na)
    acc = np.zeros((na, 3))
    cnt = np.zeros(na)
    quads = []
    for ax in range(3):
        b, c = (ax + 1) % 3, (ax + 2) % 3
        sl0 = [slice(None)] * 3
        sl1 = [slice(None)] * 3
        sl0[ax] = slice(0, -1)
        sl1[ax] = slice(1, None)
        sa, sb = s[tuple(sl0)], s[tuple(sl1)]
        cross = sa != sb
        idx = np.argwhere(cross)
        da = D[tuple(sl0)][cross].astype(np.float64)
        db = D[tuple(sl1)][cross].astype(np.float64)
        t = da / np.where(np.abs(da - db) < 1e-12, 1e-12, da - db)
        p = idx.astype(np.float64)
        p[:, ax] += t
        p = F.o + p * F.h
        inside_start = sa[cross]
        cells = []
        for (ob, oc) in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            ci = idx.copy()
            ci[:, b] += ob
            ci[:, c] += oc
            ok = np.all(ci >= 0, axis=1) & np.all(ci < nc, axis=1)
            cc = np.full(len(ci), -1, np.int64)
            cc[ok] = cid[ci[ok, 0], ci[ok, 1], ci[ok, 2]]
            cells.append(cc)
            m = cc >= 0
            np.add.at(acc, cc[m], p[m])
            np.add.at(cnt, cc[m], 1)
        Q = np.stack(cells, axis=1)
        good = np.all(Q >= 0, axis=1)
        Q = Q[good]
        flip = ~inside_start[good]
        Q[flip] = Q[flip][:, ::-1]
        quads.append(Q)
    V = acc / np.maximum(cnt, 1)[:, None]
    Q = np.concatenate(quads, axis=0)
    return V, Q


def edges_of(F):
    F = np.asarray(F)
    k = F.shape[1]
    E = np.concatenate([F[:, [i, (i + 1) % k]] for i in range(k)], axis=0)
    E = np.sort(E, axis=1)
    return np.unique(E, axis=0)


def taubin(V, F, iters=8, lam=0.5, mu=-0.53, keep=None):
    E = edges_of(F)
    n = len(V)
    deg = np.bincount(E.ravel(), minlength=n).astype(np.float64)
    deg = np.maximum(deg, 1)
    V = V.copy()
    for it in range(iters * 2):
        f = lam if it % 2 == 0 else mu
        S = np.zeros_like(V)
        np.add.at(S, E[:, 0], V[E[:, 1]])
        np.add.at(S, E[:, 1], V[E[:, 0]])
        L = S / deg[:, None] - V
        if keep is not None:
            L *= (1 - keep)[:, None]
        V = V + f * L
    return V


def vnormals(V, F):
    F = np.asarray(F)
    N = np.zeros_like(V)
    if F.shape[1] == 4:
        T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    else:
        T = F
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for i in range(3):
        np.add.at(N, T[:, i], fn)
    return nrm_rows(N)


def tris_of(F):
    F = np.asarray(F)
    if F.shape[1] == 3:
        return F
    return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])


def polygonize(prims, h, smooth=6):
    """a solid's hide: vertices, quads, normals"""
    F = Field(prims, h)
    V, Q = surface_nets(F)
    V = F.project(V, 2)
    V = taubin(V, Q, smooth)
    V = F.project(V, 1)
    V = taubin(V, Q, 2)
    return V, Q, vnormals(V, Q), F


# ------------------------------------------------------------------------------------------------ curves
def bezier(p0, p1, p2, p3, n):
    t = np.linspace(0, 1, n)[:, None]
    return ((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * t * t * p2 + (t ** 3) * p3


def resample(P, n):
    """n points at equal arc length along polyline P"""
    P = np.asarray(P, dtype=np.float64)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, P[:, a]) for a in range(3)], axis=1)


def arclen(P):
    return float(np.linalg.norm(np.diff(np.asarray(P), axis=0), axis=1).sum())


def transport_frames(P, up):
    """per point frames along a path: tangent T, normal Nn (toward up, parallel transported), binormal B"""
    P = np.asarray(P, dtype=np.float64)
    T = np.gradient(P, axis=0)
    T = nrm_rows(T)
    Nn = np.zeros_like(P)
    u = nrm(up)
    n0 = u - T[0] * np.dot(u, T[0])
    if np.linalg.norm(n0) < 1e-4:
        n0 = np.cross(T[0], [1, 0, 0])
    Nn[0] = nrm(n0)
    for i in range(1, len(P)):
        v = Nn[i - 1] - T[i] * np.dot(Nn[i - 1], T[i])
        Nn[i] = nrm(v) if np.linalg.norm(v) > 1e-6 else Nn[i - 1]
    B = np.cross(T, Nn)
    return T, Nn, B


# ------------------------------------------------------------------------------------------------ parametric meshes
class Mesh:
    """a parametric part: vertices, faces (tris), per vertex attributes (dict name -> (n,) or (n,k))"""

    def __init__(self, V, F, attrs=None):
        self.V = np.asarray(V, dtype=np.float64)
        self.F = np.asarray(F, dtype=np.int64).reshape(-1, 3)
        self.attrs = {k: np.asarray(v, dtype=np.float64) for k, v in (attrs or {}).items()}

    @staticmethod
    def join(ms):
        ms = [m for m in ms if m is not None and len(m.V)]
        if not ms:
            return Mesh(np.zeros((0, 3)), np.zeros((0, 3), np.int64))
        V, F, o = [], [], 0
        keys = set()
        for m in ms:
            keys |= set(m.attrs)
        A = {k: [] for k in keys}
        for m in ms:
            V.append(m.V)
            F.append(m.F + o)
            o += len(m.V)
            for k in keys:
                if k in m.attrs:
                    A[k].append(m.attrs[k])
                else:
                    shp = next(mm.attrs[k].shape[1:] for mm in ms if k in mm.attrs)
                    A[k].append(np.zeros((len(m.V),) + shp))
        return Mesh(np.concatenate(V), np.concatenate(F), {k: np.concatenate(v) for k, v in A.items()})

    def mirrored(self):
        V = self.V * np.array([-1.0, 1, 1])
        A = dict(self.attrs)
        for k, v in A.items():
            if k.endswith('_dir') or k == 'morph':
                A[k] = v * np.array([-1.0, 1, 1])
        return Mesh(V, self.F[:, ::-1], A)

    def with_attr(self, **kw):
        for k, v in kw.items():
            v = np.asarray(v, dtype=np.float64)
            if v.ndim == 0 or (v.ndim == 1 and len(v) != len(self.V)):
                v = np.tile(v, (len(self.V), 1)) if v.ndim == 1 else np.full(len(self.V), float(v))
            self.attrs[k] = v
        return self


def tube(path, radii, m=8, up=(0, 1, 0), tip=True, cap0=True, squash=1.0, twist=0.0, ridge=0.0, ridge_k=None):
    """a tube along `path` (n, 3); radii (n,) or (n, 2) = (side, up) half widths; tip=True closes the far end in a
    point; ridge adds a keel along the `up` edge (fraction of the radius). attrs: u (0 root .. 1 tip), a (angle 0..1)"""
    P = np.asarray(path, dtype=np.float64)
    n = len(P)
    R = np.asarray(radii, dtype=np.float64)
    if R.ndim == 1:
        R = np.stack([R, R * squash], axis=1)
    T, Nn, B = transport_frames(P, up)
    ang = np.linspace(0, 2 * np.pi, m, endpoint=False)
    ring_n = n - 1 if tip else n
    V, U, A = [], [], []
    for i in range(ring_n):
        tw = twist * i / max(1, n - 1)
        for j, a in enumerate(ang):
            ca, sa = np.cos(a + tw), np.sin(a + tw)
            r_up = R[i, 1] * (1 + ridge * max(0.0, ca) ** 6 if ridge else 1)
            V.append(P[i] + B[i] * R[i, 0] * sa + Nn[i] * r_up * ca)
            U.append(i / (n - 1))
            A.append(j / m)
    F = []
    for i in range(ring_n - 1):
        for j in range(m):
            a0, a1 = i * m + j, i * m + (j + 1) % m
            b0, b1 = a0 + m, a1 + m
            F += [(a0, b0, b1), (a0, b1, a1)]
    if tip:
        t = len(V)
        V.append(P[-1])
        U.append(1.0)
        A.append(0.0)
        base = (ring_n - 1) * m
        for j in range(m):
            F.append((base + j, t, base + (j + 1) % m))
    if cap0:
        c = len(V)
        V.append(P[0] - T[0] * 0.3 * R[0].mean())
        U.append(0.0)
        A.append(0.0)
        for j in range(m):
            F.append((c, j, (j + 1) % m))
    # the winding above runs clockwise seen from outside for a right-handed frame: flip once, check by volume
    msh = Mesh(np.array(V), np.array(F)[:, ::-1], dict(u=np.array(U), a=np.array(A)))
    return orient_out(msh)


def orient_out(msh):
    V, F = msh.V, msh.F
    if len(F) == 0:
        return msh
    c = V.mean(axis=0)
    vol = np.einsum('ij,ij->i', V[F[:, 0]] - c, np.cross(V[F[:, 1]] - c, V[F[:, 2]] - c)).sum()
    if vol < 0:
        msh.F = F[:, ::-1].copy()
    return msh


def sheet(base, out, width, normal, thick, nv=5, v0=0.0, rim_round=True, curl=0.0):
    """a thin closed sheet grown from a base curve: point(u, v) = base(u) + out(u) * width(u) * v (v in [v0, 1]),
    thickness thick(u) * (1 - v^2 taper) along normal(u) both ways. attrs: u (0..1 along the base), v (v0..1)."""
    base = np.asarray(base, dtype=np.float64)
    out = nrm_rows(out)
    normal = nrm_rows(normal)
    width = np.asarray(width, dtype=np.float64)
    thick = np.asarray(thick, dtype=np.float64)
    n = len(base)
    vs = np.linspace(v0, 1.0, nv)
    V, U, Vv, S = [], [], [], []
    for side in (1, -1):
        for i in range(n):
            for v in vs:
                tap = 1.0 - (v ** 2 if v > 0 else (v / min(v0, -1e-6)) ** 2 if v0 < 0 else 0.0) * 0.85
                c = curl * v * v
                p = base[i] + out[i] * width[i] * v + normal[i] * (side * thick[i] * 0.5 * max(tap, 0.08) + c * width[i])
                V.append(p)
                U.append(i / max(1, n - 1))
                Vv.append(v)
                S.append(side)
    F = []
    off = n * nv
    for i in range(n - 1):
        for j in range(nv - 1):
            a, b = i * nv + j, i * nv + j + 1
            c2, d = a + nv, b + nv
            F += [(a, c2, d), (a, d, b)]
            F += [(off + a, off + d, off + c2), (off + a, off + b, off + d)]
    # rims: the outer edge (v = 1), the base edge (v = v0), and the two ends
    for i in range(n - 1):
        a, b = i * nv + nv - 1, (i + 1) * nv + nv - 1
        F += [(a, b, off + b), (a, off + b, off + a)]
        a, b = i * nv, (i + 1) * nv
        F += [(a, off + a, off + b), (a, off + b, b)]
    for i, sgn in ((0, 1), (n - 1, -1)):
        for j in range(nv - 1):
            a, b = i * nv + j, i * nv + j + 1
            if sgn > 0:
                F += [(a, b, off + b), (a, off + b, off + a)]
            else:
                F += [(a, off + b, b), (a, off + a, off + b)]
    msh = Mesh(np.array(V), np.array(F), dict(u=np.array(U), v=np.array(Vv), side=np.array(S)))
    return fix_winding(msh)


def fix_winding(msh):
    """make every face wind counter-clockwise from outside by propagating orientation across shared edges, then
    turning the whole shell outward by its signed volume"""
    F = msh.F.copy()
    nf = len(F)
    if nf == 0:
        return msh
    edge_faces = {}
    for fi, f in enumerate(F):
        for k in range(3):
            a, b = int(f[k]), int(f[(k + 1) % 3])
            edge_faces.setdefault((min(a, b), max(a, b)), []).append(fi)
    seen = np.zeros(nf, bool)
    for start in range(nf):
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        while stack:
            fi = stack.pop()
            f = F[fi]
            for k in range(3):
                a, b = int(f[k]), int(f[(k + 1) % 3])
                for gj in edge_faces[(min(a, b), max(a, b))]:
                    if seen[gj]:
                        continue
                    g = F[gj]
                    same = any(int(g[q]) == a and int(g[(q + 1) % 3]) == b for q in range(3))
                    if same:
                        F[gj] = g[::-1]
                    seen[gj] = True
                    stack.append(gj)
    msh.F = F
    return orient_out(msh)


def ellipsoid_mesh(c, r, R=None, seg=12, rings=8):
    R = np.eye(3) if R is None else np.asarray(R)
    V, F = [], []
    for i in range(1, rings):
        th = np.pi * i / rings
        for j in range(seg):
            ph = 2 * np.pi * j / seg
            q = np.array([np.sin(th) * np.cos(ph) * r[0], np.sin(th) * np.sin(ph) * r[1], np.cos(th) * r[2]])
            V.append(c + R @ q)
    top = len(V)
    V.append(c + R @ np.array([0, 0, r[2]]))
    bot = len(V)
    V.append(c + R @ np.array([0, 0, -r[2]]))
    for i in range(rings - 2):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            F += [(a, a + seg, b + seg), (a, b + seg, b)]
    for j in range(seg):
        F.append((top, j, (j + 1) % seg))
        last = (rings - 2) * seg
        F.append((bot, last + (j + 1) % seg, last + j))
    return orient_out(Mesh(np.array(V), np.array(F)))
