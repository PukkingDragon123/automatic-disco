"""FAUNA body plans the creature template does not cover: birds (bird_make.py) and invertebrates (bug_make.py).
Built the way tools/blender/creatures builds the beasts: numpy geometry in GAME SPACE (metres, +Y up, +Z forward, +X
the animal's left), a skeleton whose bones have identity rest rotations (the runtime poses them), pixel-art textures
painted texel by texel from the master palette (tools/blender/tex.py RAMPS, src/art/palette.ts), a skinned .glb with
named morph targets (glTF extras.targetNames) written to public/models/v9/creatures/, and a Cycles proof render in
Blender of the exported file itself.

    from bird_lib import Build, tone, ramp
    b = Build('bird_x', tex=(256, 256))
    hips = b.bone('hips', -1, (0, .3, 0)); ...
    i = b.loft(rings, uv, weights)                # lofted tube (body, neck, beak, legs, antennae)
    b.card(root, along, side, length, w0, w1, rect, weights, bend=...)   # a textured card (feather, wing membrane)
    b.morph('fold', vertex_ids, target_positions)  # a morph target (birds: wings and tail folded)
    b.export()                                     # -> public/models/v9/creatures/bird_x.glb
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..'))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(REPO, 'public', 'models', 'v9', 'creatures')

from tex import RAMPS  # noqa: E402

V = lambda *a: np.array(a, dtype=np.float64)  # noqa: E731


def ramp(name):
    return [((c >> 16) & 255, (c >> 8) & 255, c & 255) for c in RAMPS[name]]


def tone(name, i):
    r = ramp(name)
    return r[max(0, min(len(r) - 1, int(round(i))))]


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float64) / 16.0 + 1 / 32


def nrm(v):
    v = np.asarray(v, dtype=np.float64)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def hash2(x, y, s=0):
    """a stable per-cell hash in 0..1"""
    h = (np.asarray(x, dtype=np.int64) * 374761393 + np.asarray(y, dtype=np.int64) * 668265263 + s * 2246822519) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)) / 4294967295.0


# ------------------------------------------------------------------------------------------------ texture atlas
class Atlas:
    """an RGBA texture (row 0 at the top: glTF uv (0,0) is the image's top left) with a shelf packer"""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = np.zeros((h, w, 4), dtype=np.uint8)
        self.sky = np.zeros(w, dtype=np.int64)   # skyline: the filled height of each texel column

    def alloc(self, w, h):
        """bottom-left skyline packing (a texel of gutter right and below)"""
        best = None
        for x in range(0, self.w - w + 1, 2):
            y = int(self.sky[x:x + w + 1].max()) if x + w < self.w else int(self.sky[x:x + w].max())
            if y + h <= self.h and (best is None or y < best[1]):
                best = (x, y)
        if best is None:
            raise RuntimeError('atlas full (%dx%d wanted)' % (w, h))
        x, y = best
        self.sky[x:min(self.w, x + w + 1)] = y + h + 1
        return (x, y, w, h)

    def uv(self, rect, s, t):
        """rect-local 0..1 (s across, t down) -> atlas uv (texel centres at the rect's edges)"""
        x, y, w, h = rect
        return ((x + 0.5 + s * (w - 1)) / self.w, (y + 0.5 + t * (h - 1)) / self.h)

    def paint(self, rect, fn):
        """fn(s, t, px, py) over the rect's texels (arrays) -> (rgb (h, w, 3), alpha (h, w))"""
        x, y, w, h = rect
        py, px = np.mgrid[0:h, 0:w]
        s = px / max(1, w - 1)
        t = py / max(1, h - 1)
        rgb, a = fn(s, t, px, py)
        self.img[y:y + h, x:x + w, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
        self.img[y:y + h, x:x + w, 3] = np.clip(a, 0, 255).astype(np.uint8)


def shade(rampname, k, px, py):
    """a ramp sampled at a fractional tone k (array) with ordered dithering between steps: rgb (h, w, 3)"""
    r = np.array(ramp(rampname), dtype=np.float64)
    k = np.clip(np.asarray(k, dtype=np.float64), 0, len(r) - 1)
    lo = np.floor(k)
    fr = k - lo
    th = BAYER[np.asarray(py) % 4, np.asarray(px) % 4]
    i = np.clip(lo + (fr > th), 0, len(r) - 1).astype(np.int64)
    return r[i]


def mix_rgb(a, b, m):
    m = np.asarray(m, dtype=np.float64)[..., None]
    return a * (1 - m) + b * m


# ------------------------------------------------------------------------------------------------ the build
class Build:
    def __init__(self, name, tex=(256, 256)):
        self.name = name
        self.P, self.UV, self.W = [], [], []
        self.F = []
        self.names, self.parent, self.pos = [], [], []
        self.morphs = {}
        self.atlas = Atlas(*tex)
        self.smooth_groups = []   # (start, end) vertex ranges to smooth-shade together (lofts)
        self.sockets = {}
        self.vattr = {}           # custom per-vertex float attributes (glTF _NAME): name -> {vertex: value}

    # skeleton --------------------------------------------------------------------------------------------
    def bone(self, name, parent, pos):
        if isinstance(parent, str):
            parent = self.names.index(parent)
        self.names.append(name)
        self.parent.append(parent)
        self.pos.append(np.asarray(pos, dtype=np.float64))
        return len(self.names) - 1

    def b(self, name):
        return self.names.index(name)

    def socket(self, name, bone, pos):
        self.sockets[name] = dict(bone=bone, pos=[round(float(x), 4) for x in pos])

    # geometry --------------------------------------------------------------------------------------------
    def verts(self, P, UV, W):
        i0 = len(self.P)
        for p, uv, w in zip(P, UV, W):
            self.P.append(np.asarray(p, dtype=np.float64))
            self.UV.append(uv)
            self.W.append(w if isinstance(w, dict) else {w: 1.0})
        return i0

    def tri(self, a, b, c):
        self.F.append((a, b, c))

    def quad(self, a, b, c, d):
        self.F.append((a, b, c))
        self.F.append((a, c, d))

    def loft(self, rings, uv, W, closed=True, cap0=None, cap1=None, smooth=True):
        """rings (R, N, 3), uv (R, N, 2) per vertex, W per ring (dict bone -> w) or per vertex (R, N) of dicts.
        Faces wind outward when the rings run tail -> head and each ring turns +up -> +left -> -up (counter-clockwise
        seen from the front). cap0 / cap1: a point that closes the first / last ring with a fan."""
        rings = np.asarray(rings, dtype=np.float64)
        R, N = rings.shape[:2]
        Ws = []
        for r in range(R):
            row = W[r] if isinstance(W[r], list) else [W[r]] * N
            Ws.append([x if isinstance(x, dict) else {x: 1.0} for x in row])
        i0 = self.verts(rings.reshape(-1, 3), [tuple(x) for x in np.asarray(uv).reshape(-1, 2)], [w for row in Ws for w in row])
        idx = lambda r, k: i0 + r * N + (k % N)  # noqa: E731
        kk = N if closed else N - 1
        for r in range(R - 1):
            for k in range(kk):
                self.quad(idx(r, k), idx(r + 1, k), idx(r + 1, k + 1), idx(r, k + 1))
        if cap0 is not None:
            p, uvp, w = cap0
            c = self.verts([p], [uvp], [w])
            for k in range(kk):
                self.tri(c, idx(0, k), idx(0, k + 1))
        if cap1 is not None:
            p, uvp, w = cap1
            c = self.verts([p], [uvp], [w])
            for k in range(kk):
                self.tri(c, idx(R - 1, k + 1), idx(R - 1, k))
        if smooth:
            self.smooth_groups.append((i0, len(self.P)))
        return i0

    def card(self, root, along, side, length, widths, rect, W, bend=0.0, twist=0.0, segs=None, flip=False):
        """a flat textured card (a feather, a wing membrane, a plume): from root along `along` for `length`, `widths`
        across (one per station, root -> tip) in the plane of along x side; `bend` curls the tip toward the card's
        normal (metres at the tip). The rect's bottom is the root, its top the tip. W: dict, or a callable(t)->dict.
        Returns (first vertex, vertex count)."""
        along, side = nrm(along), nrm(side)
        n = nrm(np.cross(along, side))
        side = nrm(np.cross(n, along))
        st = len(widths)
        segs = segs or st
        P, UV, Ws = [], [], []
        for j in range(st):
            t = j / (st - 1)
            c = np.asarray(root) + along * length * t + n * bend * t * t
            sd = side
            if twist:
                a = twist * t
                sd = side * math.cos(a) + n * math.sin(a)
            w = widths[j]
            for s in (-1, 1):
                P.append(c + sd * w * 0.5 * s)
                u = 0.5 + 0.5 * s
                if flip:
                    u = 1 - u
                UV.append(self.atlas.uv(rect, u, 1 - t))
                Ws.append(W(t) if callable(W) else W)
        i0 = self.verts(P, UV, Ws)
        for j in range(st - 1):
            a, b, c, d = i0 + 2 * j, i0 + 2 * j + 1, i0 + 2 * j + 3, i0 + 2 * j + 2
            self.quad(a, b, c, d)
        return i0, len(P)

    def tube(self, pts, rads, W, rect, n=6, cap=True, s0=0.0, s1=1.0, ref=None):
        """a tapered tube through pts (legs, toes, antennae, claws), rings of n; W per point (dict or bone index);
        uv: across the rect round the tube (mirrored), s0..s1 down its length. ref: a reference direction for the
        rings' frame (default: whichever of X, Z is less along the tube)"""
        rings, uvs = [], []
        pts = [np.asarray(p, dtype=np.float64) for p in pts]
        prev = None
        for j, p in enumerate(pts):
            tg = nrm(pts[min(j + 1, len(pts) - 1)] - pts[max(j - 1, 0)])
            if prev is None:
                r0 = ref if ref is not None else (V(1, 0, 0) if abs(tg[0]) < 0.9 else V(0, 0, 1))
                a_ = nrm(np.cross(tg, r0))
            else:
                a_ = nrm(prev - tg * np.dot(prev, tg))
            prev = a_
            b_ = nrm(np.cross(a_, tg))  # (a, b, along) right-handed: the faces wind outward
            ring, ruv = [], []
            for k in range(n):
                a = k / n * 2 * math.pi
                ring.append(p + (a_ * math.cos(a) + b_ * math.sin(a)) * rads[j])
                ruv.append(self.atlas.uv(rect, min(k, n - k) / (n / 2), s0 + (s1 - s0) * j / max(1, len(pts) - 1)))
            rings.append(ring)
            uvs.append(ruv)
        Ws = [w if isinstance(w, dict) else {w: 1.0} for w in W]
        capp = None
        if cap:
            capp = (pts[-1] + nrm(pts[-1] - pts[-2]) * rads[-1] * 0.6, self.atlas.uv(rect, 0.5, s1), Ws[-1])
        return self.loft(np.array(rings), np.array(uvs), Ws, cap1=capp)

    def attr(self, name, ids, value):
        m = self.vattr.setdefault(name, {})
        for i in ids:
            m[int(i)] = float(value)

    def morph(self, name, ids, P):
        m = self.morphs.setdefault(name, {})
        for i, p in zip(ids, P):
            m[int(i)] = np.asarray(p, dtype=np.float64)

    # output ----------------------------------------------------------------------------------------------
    def normals(self, P):
        P = np.asarray(P)
        F = np.asarray(self.F)
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, F[:, k], fn)
        return nrm(N)

    def arrays(self):
        P = np.array(self.P)
        UV = np.array(self.UV, dtype=np.float64)
        nv = len(P)
        J = np.zeros((nv, 4), dtype=np.uint16)
        Wt = np.zeros((nv, 4), dtype=np.float32)
        for i, w in enumerate(self.W):
            items = sorted(w.items(), key=lambda kv: -kv[1])[:4]
            tot = sum(v for _, v in items) or 1
            for k, (bi, v) in enumerate(items):
                J[i, k] = bi
                Wt[i, k] = v / tot
        return P, UV, J, Wt

    def export(self, extra_json=None):
        P, UV, J, Wt = self.arrays()
        N = self.normals(P)
        idx = np.array(self.F, dtype=np.uint32).reshape(-1)
        targets, names = [], []
        for name, m in self.morphs.items():
            Q = P.copy()
            for i, p in m.items():
                Q[i] = p
            NQ = self.normals(Q)
            targets.append((Q - P, NQ - N))
            names.append(name)
        os.makedirs(OUT, exist_ok=True)
        path = os.path.join(OUT, self.name + '.glb')
        extra = {}
        for an, m in self.vattr.items():
            a = np.zeros((len(P), 1), dtype=np.float32)
            for i, v in m.items():
                a[i, 0] = v
            extra['_' + an.upper()] = (a, 5126, 'SCALAR')
        n = write_glb(path, P, N, UV, J, Wt, idx, png_bytes(self.atlas.img), (self.names, self.parent, np.array(self.pos)), targets, names,
                      extras=dict(sockets=self.sockets, **(extra_json or {})), attrs=extra)
        return path, n, len(self.F)


def png_bytes(img):
    import io
    from PIL import Image
    b = io.BytesIO()
    Image.fromarray(img, 'RGBA').save(b, 'PNG', optimize=True)
    return b.getvalue()


def write_glb(path, P, N, UV, J, Wt, idx, png, bones, targets, tnames, extras=None, attrs=None):
    """glTF 2.0 binary: one skinned, alpha-tested, double-sided mesh; the skeleton as nodes; morph targets (named in
    the mesh's extras.targetNames, as three.js reads them); nearest-filtered texture; extras on the scene"""
    bin_ = bytearray()
    views, accs = [], []

    def push(arr, ctype, typ, target=None, minmax=False):
        nonlocal bin_
        while len(bin_) % 4:
            bin_ += b'\0'
        b = np.ascontiguousarray(arr).tobytes()
        v = dict(buffer=0, byteOffset=len(bin_), byteLength=len(b))
        if target:
            v['target'] = target
        views.append(v)
        bin_ += b
        a = dict(bufferView=len(views) - 1, componentType=ctype, count=int(arr.shape[0]), type=typ)
        if minmax:
            a['min'] = [float(x) for x in arr.min(axis=0)]
            a['max'] = [float(x) for x in arr.max(axis=0)]
        accs.append(a)
        return len(accs) - 1

    attributes = dict(POSITION=push(P.astype(np.float32), 5126, 'VEC3', 34962, True), NORMAL=push(N.astype(np.float32), 5126, 'VEC3', 34962),
                 TEXCOORD_0=push(UV.astype(np.float32), 5126, 'VEC2', 34962), JOINTS_0=push(J.astype(np.uint16), 5123, 'VEC4', 34962),
                 WEIGHTS_0=push(Wt.astype(np.float32), 5126, 'VEC4', 34962))
    for an, (arr, ct, typ) in (attrs or {}).items():
        attributes[an] = push(np.asarray(arr, dtype=np.float32), ct, typ, 34962)
    def sparse(arr, minmax=False):
        """a morph delta as a sparse accessor (only the moved vertices are stored)"""
        nonlocal bin_
        nz = np.nonzero(np.abs(arr).max(axis=1) > 1e-7)[0].astype(np.uint32)
        if not len(nz):
            nz = np.array([0], dtype=np.uint32)
        vals = arr[nz].astype(np.float32)
        while len(bin_) % 4:
            bin_ += b'\0'
        views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=nz.nbytes))
        bin_ += nz.tobytes()
        iv = len(views) - 1
        views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=vals.nbytes))
        bin_ += vals.tobytes()
        a = dict(componentType=5126, count=int(arr.shape[0]), type='VEC3',
                 sparse=dict(count=int(len(nz)), indices=dict(bufferView=iv, componentType=5125), values=dict(bufferView=len(views) - 1)))
        if minmax:
            a['min'] = [float(x) for x in arr.min(axis=0)]
            a['max'] = [float(x) for x in arr.max(axis=0)]
        accs.append(a)
        return len(accs) - 1

    tg = [dict(POSITION=sparse(dp, True), NORMAL=sparse(dn)) for dp, dn in targets]
    big = idx.max() >= 65535
    ind = push(idx.astype(np.uint32 if big else np.uint16), 5125 if big else 5123, 'SCALAR', 34963)
    while len(bin_) % 4:
        bin_ += b'\0'
    img_off = len(bin_)
    bin_ += png
    views.append(dict(buffer=0, byteOffset=img_off, byteLength=len(png)))
    img_view = len(views) - 1
    names, parent, pos = bones
    nb = len(names)
    ibm = np.zeros((nb, 16), dtype=np.float32)
    for i in range(nb):
        m = np.eye(4, dtype=np.float32)
        m[:3, 3] = -pos[i]
        ibm[i] = m.T.reshape(-1)
    ibm_acc = push(ibm, 5126, 'MAT4')
    nodes = []
    for i in range(nb):
        loc = pos[i] - (pos[parent[i]] if parent[i] >= 0 else 0)
        nd = dict(name=names[i], translation=[float(x) for x in loc])
        ch = [j for j in range(nb) if parent[j] == i]
        if ch:
            nd['children'] = ch
        nodes.append(nd)
    mesh_node = len(nodes)
    nodes.append(dict(name='body', mesh=0, skin=0))
    roots = [i for i in range(nb) if parent[i] < 0]
    prim = dict(attributes=attributes, indices=ind, material=0)
    mesh = dict(name='body', primitives=[prim])
    if tg:
        prim['targets'] = tg
        mesh['weights'] = [0.0] * len(tg)
        mesh['extras'] = dict(targetNames=tnames)
    gl = dict(asset=dict(version='2.0', generator='oddworld fauna'), scene=0,
              scenes=[dict(nodes=roots + [mesh_node], extras=extras or {})], nodes=nodes, meshes=[mesh],
              skins=[dict(joints=list(range(nb)), inverseBindMatrices=ibm_acc, skeleton=roots[0])],
              materials=[dict(name='body', alphaMode='MASK', alphaCutoff=0.5, doubleSided=True,
                              pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0.0, roughnessFactor=1.0))],
              textures=[dict(source=0, sampler=0)], samplers=[dict(magFilter=9728, minFilter=9728)],
              images=[dict(bufferView=img_view, mimeType='image/png')],
              accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(bin_))])
    js = json.dumps(gl, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    while len(bin_) % 4:
        bin_ += b'\0'
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
    with open(path, 'wb') as f:
        f.write(out)
    return len(out)


# ------------------------------------------------------------------------------------------------ proof render
def proof(glb, out, views=('3q', 'side', 'top', 'close'), size=360, morphs=None, focus=None, pose=None):
    """render the exported .glb itself in Blender (Cycles): each view a tile of a contact sheet. morphs: name -> weight;
    pose: bone name -> (rx, ry, rz) radians (game space, applied in the armature's rest frame)."""
    import bpy
    from mathutils import Vector, Euler
    from PIL import Image
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    obs = [o for o in bpy.context.scene.objects]
    mesh = next(o for o in obs if o.type == 'MESH')
    for m in mesh.data.materials:
        for nd in m.node_tree.nodes:
            if nd.type == 'TEX_IMAGE':
                nd.interpolation = 'Closest'
        bs = m.node_tree.nodes.get('Principled BSDF')
        if bs:
            bs.inputs['Roughness'].default_value = 0.8
    if morphs and mesh.data.shape_keys:
        for k, w in morphs.items():
            kb = mesh.data.shape_keys.key_blocks.get(k)
            if kb:
                kb.value = w
    arm = next((o for o in obs if o.type == 'ARMATURE'), None)
    if pose and arm:
        for bn, r in pose.items():
            pb = arm.pose.bones.get(bn)
            if pb:
                pb.rotation_mode = 'XYZ'
                # game (x, y up, z fwd) -> blender (x, -z, y); the importer's bone frames are y-along-bone, so pose in
                # world terms through the matrix
                from mathutils import Matrix
                R = Euler((r[0], -r[2], r[1]), 'XYZ').to_matrix().to_4x4()
                M = pb.bone.matrix_local
                pb.matrix_basis = M.inverted() @ R @ M
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, min(0, lo.z) - 0.001))
    fl = bpy.context.active_object
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.3, 0.29, 0.26, 1)
    fl.data.materials.append(fm)
    world = bpy.data.worlds.new('w')
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.5, 0.56, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.2
    so = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(42), math.radians(10), math.radians(-35))
    cam = bpy.data.cameras.new('cam')
    cam.lens = 50
    cam.clip_start = 0.001
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 12
    sc.cycles.use_denoising = False
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = sc.render.resolution_y = size
    VIEWS = {'3q': (35, 16, 1.0), 'side': (90, 4, 1.0), 'front': (0, 8, 1.0), 'back': (180, 25, 1.0), 'top': (180, 80, 1.0),
             'under': (60, -35, 1.0), 'close': (40, 10, 0.4), 'face': (75, 3, 0.25), 'rts': (30, 50, 3.5), 'up': (120, -12, 1.0)}
    c = (lo + hi) / 2
    r = max((hi - lo).length / 2, 0.05)
    tiles = []
    for v in views:
        az, el, k = VIEWS[v]
        tgt = Vector((focus[0], -focus[2], focus[1])) if (focus is not None and v in ('close', 'face')) else c
        a, e = math.radians(az), math.radians(el)
        co.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * r * 3.0 * k
        co.rotation_euler = (tgt - co.location).normalized().to_track_quat('-Z', 'Y').to_euler()
        p = out + '.tile.png'
        sc.render.filepath = p
        bpy.ops.render.render(write_still=True)
        tiles.append(Image.open(p).convert('RGB'))
        os.remove(p)
    sheet = Image.new('RGB', (size * len(tiles), size))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i * size, 0))
    sheet.save(out)
    return out
