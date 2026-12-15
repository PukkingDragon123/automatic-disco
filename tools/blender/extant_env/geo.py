"""Geometry helpers for Hollow River's plants and props: an indexed mesh accumulator (positions, normals, atlas uvs,
colour rgb = tint, a = wind sway for plants or moss for rigid props), the shapes the builders share (curved frond
strips, cards, tubes), and the round trip through Blender (modifiers: displace, decimate; metaballs) and back.

Coordinates are game space: metres, +Y up, +Z forward, the origin on the ground at the base of the piece."""
import math

import numpy as np

TAU = math.tau


def nrm(v):
    v = np.asarray(v, np.float64)
    l = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(l, 1e-9)


def heading(yaw, pitch):
    """unit direction: yaw round +Y from +Z toward +X, pitch above the horizontal"""
    return np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)])


class Geo:
    def __init__(self):
        self.P, self.N, self.UV, self.C, self.I = [], [], [], [], []
        self.n = 0

    def add(self, P, N, UV, C, I):
        P = np.asarray(P, np.float32).reshape(-1, 3)
        self.P.append(P)
        self.N.append(np.asarray(N, np.float32).reshape(-1, 3))
        self.UV.append(np.asarray(UV, np.float32).reshape(-1, 2))
        self.C.append(np.asarray(C, np.float32).reshape(-1, 4))
        self.I.append(np.asarray(I, np.int64).reshape(-1) + self.n)
        self.n += P.shape[0]

    def extend(self, g, M=None):
        if not g.n:
            return
        P, N, UV, C, I = g.arrays()
        if M is not None:
            P = P @ M[:3, :3].T + M[:3, 3]
            N = nrm(N @ np.linalg.inv(M[:3, :3]))
        self.add(P, N, UV, C, I)

    def arrays(self):
        if not self.n:
            z = np.zeros((0, 3), np.float32)
            return z, z, np.zeros((0, 2), np.float32), np.zeros((0, 4), np.float32), np.zeros(0, np.int64)
        return (np.concatenate(self.P), np.concatenate(self.N), np.concatenate(self.UV), np.concatenate(self.C),
                np.concatenate(self.I))

    @property
    def tris(self):
        return sum(len(i) for i in self.I) // 3


def rect_uv(rect, u, v):
    u0, v0, u1, v1 = rect
    return np.stack([u0 + (u1 - u0) * np.asarray(u), v0 + (v1 - v0) * np.asarray(v)], -1)


def frond(g, base, yaw, length, width, pitch0, droop, segs, rect, tint=(1, 1, 1), tip=(1, 1, 1), fold=0.15,
          sway0=0.0, sway1=1.0, roll=0.0, up_bias=0.45, twist=0.0, power=1.6):
    """a leaf card along an arching curve: three vertices across (edges and a raised midrib: a V fold), the atlas
    piece's bottom at the base and its top at the tip; normals lean up so a crown lights as a whole"""
    base = np.asarray(base, np.float64)
    pts, dirs = [base.copy()], []
    p = base.copy()
    for k in range(segs):
        t = (k + 0.5) / segs
        d = heading(yaw, pitch0 - droop * t ** power)
        dirs.append(d)
        p = p + d * (length / segs)
        pts.append(p.copy())
    dirs = [dirs[0]] + [nrm(dirs[k] + dirs[k + 1]) for k in range(segs - 1)] + [dirs[-1]]
    P, N, UV, C, I = [], [], [], [], []
    up = np.array([0.0, 1.0, 0.0])
    for k in range(segs + 1):
        t = k / segs
        d = dirs[k]
        side = nrm(np.cross(up, d)) if abs(d[1]) < 0.98 else np.array([math.cos(yaw), 0, -math.sin(yaw)])
        r = roll + twist * t
        if r:
            # roll the cross-section round the midrib
            n0 = nrm(np.cross(d, side))
            side = side * math.cos(r) + n0 * math.sin(r)
        n_face = nrm(np.cross(d, side))
        if n_face[1] < 0:
            n_face = -n_face
        w = width * 0.5
        mid = pts[k] + n_face * fold * width * (1 - 0.6 * t)
        col = np.array(tint) * (1 - t) + np.array(tip) * t
        sw = sway0 + (sway1 - sway0) * t ** 1.3
        for s, u in ((-1, 0.0), (0, 0.5), (1, 1.0)):
            q = (mid if s == 0 else pts[k] + side * s * w)
            nn = nrm(n_face + side * s * 0.35 + up * up_bias)
            P.append(q); N.append(nn); UV.append(rect_uv(rect, u, t)); C.append([*col, sw])
        if k < segs:
            a = k * 3
            for (i0, i1) in ((0, 1), (1, 2)):
                I += [a + i0, a + i1, a + 3 + i0, a + i1, a + 3 + i1, a + 3 + i0]
    g.add(P, N, UV, C, I)
    return pts[-1]


def card(g, center, right, upv, w, h, rect, tint=(1, 1, 1), sway=(0.0, 1.0), normal=None, base=True):
    """a flat quad: `base` puts the piece's bottom edge at center (plants growing from the ground)"""
    c = np.asarray(center, np.float64)
    r = nrm(right) * w * 0.5
    u = nrm(upv) * h
    n = nrm(normal) if normal is not None else nrm(np.cross(r, u))
    o = c if base else c - u * 0.5
    P = [o - r, o + r, o + r + u, o - r + u]
    UV = [rect_uv(rect, 0, 0), rect_uv(rect, 1, 0), rect_uv(rect, 1, 1), rect_uv(rect, 0, 1)]
    C = [[*tint, sway[0]], [*tint, sway[0]], [*tint, sway[1]], [*tint, sway[1]]]
    g.add(P, [n] * 4, UV, C, [0, 1, 2, 0, 2, 3])


def tube(g, path, radii, sides, rect, v_per_m, tint=(1, 1, 1), sway=None, cap=None, wobble=0.0, seed=0, ao=0.0):
    """a tube along a polyline (trunks, branches, stems): u round the circumference across the bark strip, v up the
    strip at v_per_m; `sway` per path point; `ao` darkens toward the start (the ground)"""
    path = [np.asarray(p, np.float64) for p in path]
    n = len(path)
    rng = np.random.default_rng(seed)
    tang = [nrm(path[min(i + 1, n - 1)] - path[max(i - 1, 0)]) for i in range(n)]
    ref = np.array([1.0, 0, 0]) if abs(tang[0][0]) < 0.9 else np.array([0, 0, 1.0])
    P, N, UV, C, I = [], [], [], [], []
    acc = 0.0
    a_side = nrm(np.cross(tang[0], ref))
    for i in range(n):
        if i:
            acc += float(np.linalg.norm(path[i] - path[i - 1]))
        t = tang[i]
        a_side = nrm(a_side - t * np.dot(a_side, t))
        b_side = np.cross(t, a_side)
        r = radii[i]
        sw = 0.0 if sway is None else sway[i]
        dark = 1 - ao * max(0.0, 1 - acc / 1.2)
        for j in range(sides + 1):
            th = j / sides * TAU
            wob = 1 + wobble * (rng.random() - 0.5) if j < sides else 1
            d = a_side * math.cos(th) + b_side * math.sin(th)
            P.append(path[i] + d * r * wob)
            N.append(d)
            UV.append(rect_uv(rect, j / sides, min(0.999, acc * v_per_m)))
            C.append([tint[0] * dark, tint[1] * dark, tint[2] * dark, sw])
        if i < n - 1:
            a, b = i * (sides + 1), (i + 1) * (sides + 1)
            for j in range(sides):
                I += [a + j, a + j + 1, b + j, a + j + 1, b + j + 1, b + j]
    g.add(P, N, UV, C, I)
    if cap is not None:
        # a cap over the far end (a sawn or broken log face)
        c = path[-1]
        t = tang[-1]
        b0 = len(P)
        Pc, Nc, UVc, Cc, Ic = [c + t * radii[-1] * 0.05], [t], [rect_uv(cap, 0.5, 0.5)], [[*tint, sway[-1] if sway else 0]], []
        for j in range(sides):
            th = j / sides * TAU
            d = a_side * math.cos(th) + b_side * math.sin(th)
            Pc.append(c + d * radii[-1])
            Nc.append(nrm(t + d * 0.25))
            UVc.append(rect_uv(cap, 0.5 + 0.5 * math.cos(th), 0.5 + 0.5 * math.sin(th)))
            Cc.append([*tint, sway[-1] if sway else 0])
        for j in range(sides):
            Ic += [0, 1 + j, 1 + (j + 1) % sides]
        g.add(Pc, Nc, UVc, Cc, Ic)
    return path[-1]


def bend_path(a, b, segs, sag=0.0, side=(0, 0, 0), rng=None, jitter=0.0):
    """a polyline from a to b, sagging (or rising, sag < 0) in the middle and bowed sideways"""
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    pts = []
    for k in range(segs + 1):
        t = k / segs
        p = a + (b - a) * t
        p[1] -= sag * 4 * t * (1 - t)
        p += np.asarray(side, np.float64) * 4 * t * (1 - t)
        if rng is not None and 0 < k < segs:
            p += rng.normal(0, jitter, 3)
        pts.append(p)
    return pts


# ------------------------------------------------------------------------------------------------ Blender round trip
def to_blender(g, name):
    import bpy
    P, N, UV, C, I = g.arrays()
    me = bpy.data.meshes.new(name)
    faces = I.reshape(-1, 3)
    me.vertices.add(len(P))
    me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    me.loops.add(len(faces) * 3)
    me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', np.arange(0, len(faces) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    loops = faces.ravel()
    uv = me.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', UV[loops].astype(np.float32).ravel())
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', C[loops].astype(np.float32).ravel())
    me.shade_smooth()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def from_blender(obj, smooth_normals=True):
    """the evaluated mesh (modifiers applied) as a Geo: triangulated, split where uvs or colours differ"""
    import bpy
    dg = bpy.context.evaluated_depsgraph_get()
    eo = obj.evaluated_get(dg)
    me = eo.to_mesh()
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tl)
    nl = len(me.loops)
    vi = np.empty(nl, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    cn = np.empty(nl * 3, np.float32)
    me.corner_normals.foreach_get('vector', cn)
    cn = cn.reshape(-1, 3)
    if me.uv_layers.active:
        uv = np.empty(nl * 2, np.float32)
        me.uv_layers.active.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
    else:
        uv = np.zeros((nl, 2), np.float32)
    col = np.ones((nl, 4), np.float32)
    ca = me.color_attributes.get('Col')
    if ca is not None:
        if ca.domain == 'CORNER':
            c = np.empty(nl * 4, np.float32)
            ca.data.foreach_get('color', c)
            col = c.reshape(-1, 4)
        else:
            c = np.empty(len(me.vertices) * 4, np.float32)
            ca.data.foreach_get('color', c)
            col = c.reshape(-1, 4)[vi]
    P = co[vi[tl]]
    N = cn[tl]
    UV = uv[tl]
    C = col[tl]
    key = np.concatenate([np.round(P, 4), np.round(N, 2), np.round(UV, 4), np.round(C, 2)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    g = Geo()
    g.add(P[first], N[first], UV[first], C[first], inv.reshape(-1))
    eo.to_mesh_clear()
    return g


def decimate(g, ratio, name='dec'):
    """fewer triangles (Blender's collapse decimation keeps the uvs and colours)"""
    import bpy
    o = to_blender(g, name)
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = ratio
    out = from_blender(o)
    bpy.data.objects.remove(o, do_unlink=True)
    return out


def clear_scene():
    import bpy
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
