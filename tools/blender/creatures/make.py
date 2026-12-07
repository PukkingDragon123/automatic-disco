"""Build one creature species end to end: anatomy -> fitted hide -> coat -> skeleton and weights -> appendages ->
UV atlas (Blender) -> painted zone/tone map -> .glb (public/models/v9/creatures/<name>.glb) and its manifest record.

    tools/blender/.venv/bin/python tools/blender/creatures/make.py stiltwool [--look]

A species module (species/<name>.py) provides build() -> anat.Beast and, optionally:
    coat(B, F, P, N) -> per template vertex displacement along the normal (fleece, shag), metres
    parts(B, F, K) -> [parts.Part]  (eyes are added for every species)
    paint(T, C) -> (zone, tone) arrays over the texels (paint.py); C is the painting context
    ZONE_COLORS: zone name -> (ramp, step) for the zones the design does not colour (skin, keratin, nose, ...)
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(REPO, 'public', 'models', 'v9', 'creatures')

import numpy as np  # noqa: E402

import topo  # noqa: E402
from topo import M, RINGS, REGION_IDS  # noqa: E402
import fit as FIT  # noqa: E402
import rigging  # noqa: E402
import parts as PARTS  # noqa: E402
import paint as PAINT  # noqa: E402
import coat as COAT  # noqa: E402
from sdf import nrm  # noqa: E402

TEX = 512
TAGS = ['body', 'eye', 'pupil', 'ear', 'nail', 'pad', 'foot', 'horn', 'teeth', 'shell', 'plate', 'hair', 'claw', 'misc']


class Mesh:
    """the assembled mesh: body (template) vertices first, then the parts'"""

    def __init__(self):
        self.V = []
        self.F = []          # polygons (vertex indices)
        self.ftag = []       # per face: tag name
        self.freg = []       # per face: splice region
        self.fprim = []      # per face: True on the +X side (unwrapped), False mirrored
        self.fpart = []      # per face: part index (-1 body)
        self.W = []          # per vertex: dict bone name -> w
        self.tv = []         # per vertex: template vertex or -1
        self.vtag = []       # per vertex: float sub-tag for the painter
        self.vpart = []

    def add(self, V, F, W, tag, reg, prim, tv=None, vtag=None, part=-1):
        off = len(self.V)
        self.V += list(V)
        self.W += list(W)
        self.tv += list(tv) if tv is not None else [-1] * len(V)
        self.vtag += list(vtag) if vtag is not None else [0.0] * len(V)
        self.vpart += [part] * len(V)
        for i, f in enumerate(F):
            self.F.append(tuple(x + off for x in f))
            self.ftag.append(tag if isinstance(tag, str) else tag[i])
            self.freg.append(reg if isinstance(reg, str) else reg[i])
            self.fprim.append(prim if isinstance(prim, bool) else prim[i])
            self.fpart.append(part)
        return off


def vertex_normals(V, F):
    V = np.asarray(V)
    N = np.zeros_like(V)
    for f in F:
        p = V[list(f)]
        n = np.zeros(3)
        for i in range(len(f)):
            a, b = p[i], p[(i + 1) % len(f)]
            n += np.cross(a, b)
        for i in f:
            N[i] += n
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def body_coords(F, T, P):
    """per template vertex: s_norm (0 tail tip .. 1 nose along the tube; limbs: their socket's station), theta (0
    dorsal .. 1 ventral; limbs: 0 outside .. 1 inside), region id, limb fraction (0 socket .. 1 foot, -1 body)"""
    n = T.n
    s = np.zeros(n)
    th = np.zeros(n)
    reg = np.zeros(n)
    lf = np.full(n, -1.0)
    Smax = F.S[-1]
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            s[v] = F.S[r] / Smax
            th[v] = min(k, M - k) / (M / 2)
            reg[v] = REGION_IDS[topo.ring_region(r)]
            if kind == 'lip':
                th[v] = min(1.0, th[v] + 0.02)
        elif kind in ('palate', 'floor'):
            s[v] = F.S[role[1]] / Smax
            th[v] = 0.5
            reg[v] = REGION_IDS['mouth']
        elif kind in ('nosecap', 'frontlip'):
            s[v] = 1.0
            th[v] = 0.2 if role[1] == 'u' else 0.8
            reg[v] = REGION_IDS['head'] if role[1] == 'u' else REGION_IDS['jaw']
        elif kind == 'tailtip':
            s[v] = 0.0
            th[v] = 0.5
            reg[v] = REGION_IDS['tail']
        elif kind == 'lid':
            s[v] = F.S[(RINGS['EY0'] + RINGS['EY1']) // 2] / Smax
            th[v] = 0.25
            reg[v] = REGION_IDS['eye']
        elif kind in ('limb', 'limbcap'):
            lb = role[1]
            reg[v] = REGION_IDS[dict(f='fore', m='mid', h='hind')[lb[0]]]
            r0, r1, k0, k1 = T.holes[lb]
            s[v] = F.S[(r0 + r1) // 2] / Smax
            if kind == 'limb':
                j = role[2]
                key = lb[0]
                fr = F.info.get('limb_path', {}).get(key, (None, None, [j / topo.NL for j in range(1, topo.NL + 1)]))[2]
                lf[v] = fr[j - 1]
            else:
                lf[v] = 1.0
    # limbs: theta from the limb's outward side
    for lbn in topo.LIMBS:
        if lbn[0] + 'l' not in T.loops:
            continue
    # the lower jaw region
    for v, role in enumerate(T.roles):
        if role[0] == 'ring' and role[1] > RINGS['CM'] and KL_lower(role[2]):
            reg[v] = REGION_IDS['jaw']
        if role[0] == 'lip':
            reg[v] = REGION_IDS['jaw']
    # limb theta: angle round the limb measured from the outside (+X for left limbs)
    for v, role in enumerate(T.roles):
        if role[0] == 'limb':
            i = role[3]
            th[v] = abs(((i / topo.L) * 2) % 2 - 1)
    return s, th, reg, lf


def KL_lower(k):
    return topo.KL < k < M - topo.KL


# ------------------------------------------------------------------------------------------------ UV (Blender)
def unwrap(mesh, dens_head=1.6, F_info_paths=None):
    F_info_paths = F_info_paths or {}
    """unwrap the +X half (and unmirrored parts) with Blender, pack with an eye block; returns per-face-corner uvs"""
    import bpy
    import bmesh
    bpy.ops.wm.read_factory_settings(use_empty=True)
    V = np.asarray(mesh.V)
    prim = [i for i in range(len(mesh.F)) if mesh.fprim[i] and mesh.ftag[i] not in ('eye', 'pupil')]
    used = sorted({v for i in prim for v in mesh.F[i]})
    loc = {v: j for j, v in enumerate(used)}
    me = bpy.data.meshes.new('half')
    faces = [tuple(loc[v] for v in mesh.F[i]) for i in prim]
    # an eye block: a square island sized for the eye texture (dense: the iris must read)
    area = 0.0
    for i in prim:
        p = V[list(mesh.F[i])]
        for j in range(1, len(p) - 1):
            area += 0.5 * np.linalg.norm(np.cross(p[j] - p[0], p[j + 1] - p[0]))
    side = math.sqrt(area) * 0.12
    verts = [tuple(V[v]) for v in used]
    e0 = len(verts)
    verts += [(50, 0, 0), (50 + side, 0, 0), (50 + side, side, 0), (50, side, 0)]
    faces.append((e0, e0 + 1, e0 + 2, e0 + 3))
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new('half', me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    # seams: socket loops, eye loops, the lip line, one line down each limb, part borders are separate islands anyway
    T = topo.template()
    seam_pairs = set()

    def mark(a, b):
        if a in loc and b in loc:
            seam_pairs.add((min(loc[a], loc[b]), max(loc[a], loc[b])))
    for lbn in ('fl', 'ml', 'hl', 'eyel'):
        lp = T.loops[lbn]
        for i in range(len(lp)):
            mark(lp[i], lp[(i + 1) % len(lp)])
    for r in range(RINGS['CM'], topo.R - 1):
        mark(T.index[('ring', r, topo.KL)], T.index[('ring', r + 1, topo.KL)])
        a = T.index[('lip', r, topo.KL)] if ('lip', r, topo.KL) in T.index else T.index[('ring', r, topo.KL)]
        b = T.index[('lip', r + 1, topo.KL)]
        mark(a, b)
    # the pelt splits at the tail root and the neck base, so its pieces pack tightly
    for r in (RINGS['TR'], RINGS['NB']):
        for k in range(M // 2):
            if ('ring', r, k) in T.index and ('ring', r, k + 1) in T.index:
                mark(T.index[('ring', r, k)], T.index[('ring', r, k + 1)])
    for lbn in ('fl', 'ml', 'hl'):
        # and each limb at its knee (or hock), where the coat usually changes
        key = lbn[0]
        if key in F_info_paths:
            path, cum, fr = F_info_paths[key]
            kf = cum[2] / cum[-1]
            j = 1 + int(np.argmin([abs(f - kf) for f in fr]))
            for i in range(topo.L):
                mark(T.index[('limb', lbn, j, i)], T.index[('limb', lbn, j, (i + 1) % topo.L)])
    for lbn in ('fl', 'ml', 'hl'):
        lp = T.loops[lbn]
        # the seam runs down the limb's inner side: the loop vertex nearest the body's midline
        i_s = int(np.argmin([abs(mesh.V[v][0]) for v in lp]))
        prev = lp[i_s]
        for j in range(1, topo.NL + 1):
            cur = T.index[('limb', lbn, j, i_s)]
            mark(prev, cur)
            prev = cur
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.edges.ensure_lookup_table()
    for e in bm.edges:
        a, b = e.verts[0].index, e.verts[1].index
        if (min(a, b), max(a, b)) in seam_pairs:
            e.seam = True
    bm.to_mesh(me)
    bm.free()
    me.uv_layers.new(name='uv')
    # the hide unwraps along its seams; the parts (closed little shapes) are projected in angle-limited islands
    nb_ = sum(1 for i in prim if mesh.ftag[i] == 'body')
    def select(pred):
        for v in me.vertices:
            v.select = False
        for e in me.edges:
            e.select = False
        for fi, poly in enumerate(me.polygons):
            poly.select = bool(pred(fi))
    select(lambda fi: fi == len(prim) or mesh.ftag[prim[fi]] == 'body')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')
    select(lambda fi: fi < len(prim) and mesh.ftag[prim[fi]] != 'body')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    # texel density: the head (and its parts) denser than the body
    uvd = me.uv_layers['uv'].data
    face_list = list(me.polygons)
    hi_d = {}
    for fi, i in enumerate(prim):
        k = 1.0
        if mesh.freg[i] in ('head', 'jaw', 'eye', 'mouth') or mesh.ftag[i] in ('ear',):
            k = dens_head
        if mesh.ftag[i] in ('nail', 'claw', 'pad', 'foot', 'horn', 'teeth'):
            k = 1.3
        hi_d[fi] = k
    hi_d[len(prim)] = 1.0
    # scale every island about its own centre by its faces' factor (islands are face-connected through non-seams)
    isl = _islands(me)
    for faces_ in isl:
        k = max(hi_d.get(f, 1.0) for f in faces_)
        if k == 1.0:
            continue
        loops = [li for f in faces_ for li in face_list[f].loop_indices]
        c = np.mean([tuple(uvd[li].uv) for li in loops], axis=0)
        for li in loops:
            u = uvd[li].uv
            uvd[li].uv = ((u[0] - c[0]) * k + c[0], (u[1] - c[1]) * k + c[1])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', scale=True, margin_method='ADD', margin=2.5 / TEX, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    uvd = me.uv_layers['uv'].data
    corner = {}
    for fi, i in enumerate(prim):
        poly = me.polygons[fi]
        corner[i] = [tuple(uvd[li].uv) for li in poly.loop_indices]
    eb = me.polygons[len(prim)]
    eu = np.array([tuple(uvd[li].uv) for li in eb.loop_indices])
    eye_block = (eu[:, 0].min(), eu[:, 1].min(), eu[:, 0].max(), eu[:, 1].max())
    return corner, eye_block


def _islands(me):
    """face islands: faces joined across non-seam edges"""
    from collections import defaultdict
    e2f = defaultdict(list)
    seam = {tuple(sorted(e.vertices)) for e in me.edges if e.use_seam}
    for p in me.polygons:
        vs = list(p.vertices)
        for i in range(len(vs)):
            k = tuple(sorted((vs[i], vs[(i + 1) % len(vs)])))
            e2f[k].append(p.index)
    seen = [False] * len(me.polygons)
    out = []
    for s in range(len(me.polygons)):
        if seen[s]:
            continue
        stack, cur = [s], []
        seen[s] = True
        while stack:
            f = stack.pop()
            cur.append(f)
            vs = list(me.polygons[f].vertices)
            for i in range(len(vs)):
                k = tuple(sorted((vs[i], vs[(i + 1) % len(vs)])))
                if k in seam:
                    continue
                for g in e2f[k]:
                    if not seen[g]:
                        seen[g] = True
                        stack.append(g)
        out.append(cur)
    return out


def mirror_faces(mesh, corner, Tmir):
    """corner uvs for the mirrored faces: the twin face's uvs, corner by corner"""
    # map each primary face by its sorted vertex tuple
    key = {}
    for i, uv in corner.items():
        key[tuple(sorted(mesh.F[i]))] = (i, uv)
    out = dict(corner)
    for i, f in enumerate(mesh.F):
        if i in out or mesh.ftag[i] in ('eye', 'pupil'):
            continue
        tw = [Tmir(v) for v in f]
        k = tuple(sorted(tw))
        if k not in key:
            continue
        j, uv = key[k]
        pos = {v: c for v, c in zip(mesh.F[j], uv)}
        out[i] = [pos[t] for t in tw]
    return out


# ------------------------------------------------------------------------------------------------ GLB
def write_glb(path, P, N, UV, J, Wt, idx, extra, png, bones):
    """a glTF 2.0 binary: one skinned mesh, the skeleton as nodes, the zone/tone map as the base colour texture;
    `extra` dict name -> (array, componentType, type) for custom attributes (names start with _)"""
    bin_ = bytearray()
    views, accs = [], []

    def push(arr, ctype, typ, target=None, minmax=False):
        nonlocal bin_
        while len(bin_) % 4:
            bin_ += b'\0'
        b = arr.tobytes()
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

    attrs = dict(POSITION=push(P.astype(np.float32), 5126, 'VEC3', 34962, True), NORMAL=push(N.astype(np.float32), 5126, 'VEC3', 34962),
                 TEXCOORD_0=push(UV.astype(np.float32), 5126, 'VEC2', 34962), JOINTS_0=push(J.astype(np.uint16), 5123, 'VEC4', 34962),
                 WEIGHTS_0=push(Wt.astype(np.float32), 5126, 'VEC4', 34962))
    for nm, (arr, ct, typ) in extra.items():
        attrs[nm] = push(arr, ct, typ, 34962)
    ind = push(idx.astype(np.uint16 if idx.max() < 65535 else np.uint32), 5123 if idx.max() < 65535 else 5125, 'SCALAR', 34963)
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
        ibm[i] = m.T.reshape(-1)  # column major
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
    gl = dict(asset=dict(version='2.0', generator='oddworld creatures'), scene=0, scenes=[dict(nodes=roots + [mesh_node])], nodes=nodes,
              meshes=[dict(name='body', primitives=[dict(attributes=attrs, indices=ind, material=0)])],
              skins=[dict(joints=list(range(nb)), inverseBindMatrices=ibm_acc, skeleton=roots[0])],
              materials=[dict(name='body', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0.0, roughnessFactor=1.0))],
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


def png_bytes(img):
    import io
    from PIL import Image
    b = io.BytesIO()
    Image.fromarray(img, 'RGBA').save(b, 'PNG', optimize=True)
    return b.getvalue()


# ------------------------------------------------------------------------------------------------ the build
def build(name, look=False):
    import importlib
    t0 = time.time()
    sp = importlib.import_module('species.' + name)
    # the atlas's size: a titan's hide wants more texels than a deer's
    global TEX
    TEX = getattr(sp, 'TEX', 512)
    B = sp.build()
    F = FIT.Fit(B)
    P = F.run().copy()
    T = F.T
    K = rigging.build_skeleton(B, F)
    # extra bones a species rigs its parts to (a bat's finger spars)
    if hasattr(sp, 'bones'):
        sp.bones(B, F, K)
    Wb = rigging.body_weights(B, F, K)
    # the coat: fleece and shag displace the hide outward
    Nb = vertex_normals(P, T.faces)
    disp = np.zeros(T.n)
    if hasattr(sp, 'coat'):
        disp = sp.coat(B, F, P, Nb)
        P = P + Nb * disp[:, None]
        Nb = vertex_normals(P, T.faces)
    mesh = Mesh()
    names = K.names
    Wn = [{names[b]: x for b, x in w.items()} for w in Wb]
    s_, th_, reg_, lf_ = body_coords(F, T, F.P)
    rnames = {v: k for k, v in REGION_IDS.items()}
    freg = []
    for f in T.faces:
        rs = [int(reg_[v]) for v in f]
        freg.append(rnames[max(set(rs), key=rs.count)])
    mesh.add(P, T.faces, Wn, 'body', freg, [all(T.primary[v] or T.mir[v] == v for v in f) for f in T.faces], tv=range(T.n))
    # what a species' parts may grow from: the coated hide, its normals and its skin weights
    F.info['Pc'], F.info['Nc'], F.info['W'] = P, Nb, Wn
    plist = PARTS.eye_parts(B) + (sp.parts(B, F, K) if hasattr(sp, 'parts') else [])
    for pi, p in enumerate(plist):
        W = p.weights or [{p.bone: 1.0}] * len(p.V)
        prim = not p.info.get('mirror', False)
        mesh.add(p.V, p.F, W, p.tag, p.region, prim, vtag=p.vtag if p.vtag is not None else None, part=pi)
    print('  fit+rig+parts %.1fs  verts %d faces %d' % (time.time() - t0, len(mesh.V), len(mesh.F)))
    # UVs
    corner, eye_block = unwrap(mesh, F_info_paths=F.info.get('limb_path', {}))
    nbody = T.n

    def tmir(v):
        if v < nbody:
            return int(T.mir[v])
        # part vertices: the twin part (built as a mirrored copy, same vertex order)
        pi = mesh.vpart[v]
        p = plist[pi]
        twin = _twin_part(plist, pi)
        off_a = _part_offset(mesh, pi)
        off_b = _part_offset(mesh, twin)
        return off_b + (v - off_a)
    corner = mirror_faces(mesh, corner, tmir)
    # eyes: a planar projection along the gaze into the eye block
    x0, y0, x1, y1 = eye_block
    for i, f in enumerate(mesh.F):
        if mesh.ftag[i] not in ('eye', 'pupil'):
            continue
        p = plist[mesh.fpart[i]]
        c, g, r = p.info['c'], p.info['g'], p.info['r']
        up = B.marks['head']['up']
        a = nrm(B.marks['head']['f'] - g * float(B.marks['head']['f'] @ g))
        if p.info.get('mirror'):
            a = a  # the mirrored eye projects the same way round (its iris is symmetric)
        b = nrm(np.cross(g, a))
        if b @ up < 0:
            b = -b
        uvs = []
        for v in f:
            q = np.asarray(mesh.V[v]) - c
            front = q @ g
            u_, v_ = (q @ a) / r, (q @ b) / r
            if p.tag == 'pupil':
                u_, v_ = 0.92 + 0.05 * u_, -0.92 + 0.05 * v_
            elif front < 0:
                # the back of the ball: pushed to the block's rim (sclera)
                ln = max(math.hypot(u_, v_), 1e-6)
                u_, v_ = u_ / ln * 0.98, v_ / ln * 0.98
            uvs.append((x0 + (x1 - x0) * (0.5 + 0.5 * u_ * 0.98), y0 + (y1 - y0) * (0.5 + 0.5 * v_ * 0.98)))
        corner[i] = uvs
    missing = [i for i in range(len(mesh.F)) if i not in corner]
    if missing:
        print('  WARNING faces without uv:', len(missing))
        for i in missing:
            corner[i] = [(0.0, 0.0)] * len(mesh.F[i])
    # triangulate (fan) and split vertices on uv seams
    V = np.asarray(mesh.V)
    Nall = np.zeros_like(V)
    Nall[:nbody] = Nb
    for pi, p in enumerate(plist):
        o = _part_offset(mesh, pi)
        Nall[o:o + len(p.V)] = vertex_normals(p.V, p.F) if p.smooth else vertex_normals(p.V, p.F)
    key2i = {}
    outP, outN, outUV, outW, outTV, outReg, outTag = [], [], [], [], [], [], []
    tris, tri_face = [], []
    for i, f in enumerate(mesh.F):
        ids = []
        for v, uv in zip(f, corner[i]):
            kk = (v, round(uv[0], 6), round(uv[1], 6))
            j = key2i.get(kk)
            if j is None:
                j = len(outP)
                key2i[kk] = j
                outP.append(V[v])
                outN.append(Nall[v])
                outUV.append((uv[0], 1 - uv[1]))
                outW.append(mesh.W[v])
                outTV.append(mesh.tv[v])
                outReg.append(mesh.freg[i])
                outTag.append(mesh.ftag[i])
            ids.append(j)
        for k in range(1, len(ids) - 1):
            tris.append((ids[0], ids[k], ids[k + 1]))
            tri_face.append(i)
    outP, outN, outUV = np.array(outP), np.array(outN), np.array(outUV)
    bidx = {n: i for i, n in enumerate(names)}
    J, Wt = rigging.pack4([{bidx[b]: x for b, x in w.items()} for w in outW])
    # ------------------------------------------------------------------ paint
    t1 = time.time()
    tri_uv = np.array([[(outUV[c][0], 1 - outUV[c][1]) for c in tri] for tri in tris])
    tv = np.array(outTV)
    s_all = np.where(tv >= 0, s_[np.maximum(tv, 0)], 0.5)
    th_all = np.where(tv >= 0, th_[np.maximum(tv, 0)], 0.0)
    reg_all = np.array([REGION_IDS.get(r, 0) for r in outReg], dtype=np.float64)
    lf_all = np.where(tv >= 0, lf_[np.maximum(tv, 0)], -1.0)
    vt_all = np.zeros(len(outP))
    for kk, j in key2i.items():
        vt_all[j] = mesh.vtag[kk[0]]
    tag_ids = np.array([TAGS.index(t) if t in TAGS else len(TAGS) - 1 for t in outTag], dtype=np.float64)
    restP = np.zeros_like(outP)
    for kk, j in key2i.items():
        v = kk[0]
        restP[j] = F.P[v] if v < nbody else V[v]
    tris_a = np.array(tris)
    attrs = dict(P=outP[tris_a], R=restP[tris_a], N=outN[tris_a], s=s_all[tris_a][..., None], th=th_all[tris_a][..., None],
                 reg=np.array([reg_all[t[0]] for t in tris])[:, None], lf=lf_all[tris_a][..., None], vt=vt_all[tris_a][..., None],
                 tag=np.array([tag_ids[t[0]] for t in tris])[:, None], disp=np.where(tv >= 0, disp[np.maximum(tv, 0)], 0)[tris_a][..., None])
    dims = dict(P=3, R=3, N=3, s=1, th=1, reg=1, lf=1, vt=1, tag=1, disp=1)
    Tx = PAINT.rasterise(TEX, tri_uv, attrs, list(attrs), dims)
    Tx.N = Tx.N / np.maximum(np.linalg.norm(Tx.N, axis=1, keepdims=True), 1e-9)
    length = float(np.ptp(F.P[:, 2]))
    # the mean texel's size on the hide (metres): the atlas covers one side of the mirrored body
    tri_area = 0.5 * np.linalg.norm(np.cross(outP[np.array(tris)[:, 1]] - outP[np.array(tris)[:, 0]], outP[np.array(tris)[:, 2]] - outP[np.array(tris)[:, 0]]), axis=1).sum()
    C = dict(B=B, F=F, K=K, L=length, eye_block=eye_block, TAGS=TAGS, plist=plist, texel=float(math.sqrt(tri_area * 0.5 / max(Tx.n, 1))))
    print('  texel %.4f m' % C['texel'])
    res = sp.paint(Tx, C)
    zone, tone = res[0], res[1]
    glow = res[2] if len(res) > 2 else None
    # what pigment and form do to every real coat: countershading, darker extremities, the dark of folds
    shade = getattr(sp, 'SHADE', {})
    if shade is not None:
        tone = COAT.anat_shade(Tx, C, zone, tone, **shade)
    # per-texel noise clustered into strokes and bands; the glow grown to read at the strategy camera at night
    tone = COAT.organise(Tx, C, zone, tone)
    if glow is not None:
        glow = COAT.glow_finish(Tx, C, zone, tone, glow)
    pat = PAINT.pattern_bits(Tx, Tx.s, Tx.th, Tx.reg, Tx.R, length)
    coat = (zone == PAINT.ZONES['base'])
    pat = np.where(coat, pat, 0)
    # clean pattern edges: no lone texels, no pinholes
    for b in range(8):
        pm = ((pat >> b) & 1).astype(bool)
        if pm.any():
            pm = COAT.despeckle(Tx, pm)
            pat = np.where(pm & coat, pat | (1 << b), pat & ~(1 << b))
    img = PAINT.encode(Tx, zone, tone, pat, glow)
    print('  uv+paint %.1fs  glb verts %d tris %d' % (time.time() - t1, len(outP), len(tris)))
    png = png_bytes(img)
    os.makedirs(OUT, exist_ok=True)
    # the display morph: per template vertex (species flare(), by default the coat standing on end) and per part
    fl_body = sp.flare(B, F, P, Nb, disp) if hasattr(sp, 'flare') else Nb * disp[:, None] * 0.6
    fl_v = np.zeros((len(mesh.V), 3))
    fl_v[:nbody] = fl_body
    for pi, p in enumerate(plist):
        if getattr(p, 'flare', None) is not None:
            o = _part_offset(mesh, pi)
            fl_v[o:o + len(p.V)] = p.flare
    outFL = np.zeros((len(outP), 3), dtype=np.float32)
    for kk, j in key2i.items():
        outFL[j] = fl_v[kk[0]]
    # optional parts: per vertex the option's number (1..) in the manifest's opts, 0 always drawn
    opts, vopt = option_table(plist, mesh, K)
    outOpt = np.zeros(len(outP), dtype=np.uint8)
    for kk, j in key2i.items():
        outOpt[j] = vopt[kk[0]]
    extra = {'_FLARE': (outFL, 5126, 'VEC3'),
             '_TV': (np.array([t if t >= 0 else 65535 for t in outTV], dtype=np.uint16), 5123, 'SCALAR'),
             '_REG': (np.array([REGION_IDS.get(r, 0) for r in outReg], dtype=np.uint8), 5121, 'SCALAR'),
             '_DISP': (np.where(tv >= 0, disp[np.maximum(tv, 0)], 0).astype(np.float32), 5126, 'SCALAR')}
    if opts:
        extra['_OPT'] = (outOpt, 5121, 'SCALAR')
    global LAST_OPT
    LAST_OPT = (opts, outOpt)
    # the spare rump (region 'spare', never drawn by itself): the hindquarters and tail again with the hind legs folded
    # flush into their sockets, rigid on the hips (the tail keeps its bones); a splice composer grafts copies of it
    # beside the beast's own rump (extra rumps)
    sp_tris, sp_map = _spare_rump(F, T, P, Nb, tris, tri_face, key2i, mesh, nbody)
    if sp_tris:
        n0 = len(outP)
        src = np.array(list(sp_map.keys()), dtype=np.int64)
        newP = np.array([sp_map[j] for j in src])
        outP = np.concatenate([outP, newP])
        outN = np.concatenate([outN, outN[src]])
        outUV = np.concatenate([outUV, outUV[src]])
        tail_b = {bidx[b] for b in names if b.startswith('tail')}
        hips = bidx['hips']
        J2, W2 = J[src].copy(), Wt[src].copy()
        for i in range(len(src)):
            keep = [(int(J2[i, c]), float(W2[i, c])) for c in range(4) if W2[i, c] > 0 and int(J2[i, c]) in tail_b]
            tw = sum(w for _, w in keep)
            row = keep + [(hips, max(0.0, 1.0 - tw))]
            row = (row + [(0, 0.0)] * 4)[:4]
            J2[i] = [b for b, _ in row]
            W2[i] = [w for _, w in row]
        J, Wt = np.concatenate([J, J2]), np.concatenate([Wt, W2])
        remap = {j: n0 + i for i, j in enumerate(src)}
        tris = tris + [tuple(remap[c] for c in t) for t in sp_tris]
        for key, (arr, ct, typ) in list(extra.items()):
            if key == '_FLARE':
                add = np.zeros((len(src), 3), dtype=np.float32)
            elif key == '_REG':
                add = np.full(len(src), REGION_IDS['spare'], dtype=np.uint8)
            else:
                add = arr[src]
            extra[key] = (np.concatenate([arr, add]), ct, typ)
    size = write_glb(os.path.join(OUT, name + '.glb'), outP, outN, outUV, J, Wt, np.array(tris).reshape(-1), extra, png, (names, K.parent, K.pos))
    rec = manifest_record(name, B, F, K, P, sp, size, len(tris))
    rec['sockets'] = sockets(B, F, K, P)
    if opts:
        rec['opts'] = opts
    # extra manifest fields a species declares (a bat's folded-wing pose, a titan's grove seats)
    if hasattr(sp, 'manifest'):
        rec.update(sp.manifest(B, F, K, P))
    if look:
        np.save(os.path.join(HERE, '..', 'out', 'cr_%s_img.npy' % name), img)
    print('  %s: %.1f KB in %.1fs' % (name, size / 1024, time.time() - t0))
    return rec, img, (outP, outN, outUV, tris, J, Wt, names, K)


def _spare_rump(F, T, P, Nb, tris, tri_face, key2i, mesh, nbody):
    """the exported triangles of the template faces behind the waist (tail and rump rings, the hind limbs and their
    caps), with the hind limbs folded onto their socket patches as a low dome. Returns (tris, {out vertex: new pos})."""
    from topo import NL, L as LL
    keep_v = set()
    hind = [k for k in ('hl', 'hr') if k in T.loops]
    for v, role in enumerate(T.roles):
        if role[0] in ('ring', 'lip') and role[1] < RINGS['WA']:
            keep_v.add(v)
        elif role[0] == 'tailtip':
            keep_v.add(v)
        elif role[0] in ('limb', 'limbcap') and role[1] in hind:
            keep_v.add(v)
    if not hind:
        return [], {}
    pos = {}
    for key in hind:
        loop = T.loops[key]
        LP = P[loop]
        c = LP.mean(axis=0)
        R = float(np.mean(np.linalg.norm(LP - c, axis=1)))
        n = Nb[loop].mean(axis=0)
        n = n / max(np.linalg.norm(n), 1e-9)
        for j in range(1, NL + 1):
            t = j / (NL + 1)
            for i2 in range(LL):
                v = T.index.get(('limb', key, j, i2))
                if v is not None:
                    pos[v] = LP[i2] * (1 - t) + c * t + n * R * 0.45 * math.sin(t * math.pi / 2)
        cap = T.index.get(('limbcap', key))
        if cap is not None:
            pos[cap] = c + n * R * 0.45
    faces = {i for i, f in enumerate(T.faces) if all(v in keep_v for v in f)}
    out_t, out_map = [], {}
    inv = {}
    for kk, j in key2i.items():
        inv[j] = kk[0]
    for t, fi in zip(tris, tri_face):
        if fi >= len(T.faces) or fi not in faces:
            continue
        out_t.append(t)
        for c in t:
            if c not in out_map:
                v = inv[c]
                out_map[c] = pos.get(v, P[v])
    return out_t, out_map


LAST_OPT = ([], None)


def option_table(plist, mesh, K):
    """the optional parts' table for the manifest (one entry per option id: a part and its mirror twin share it) and
    per mesh vertex its option number (1.., 0 = always drawn). A part's opt: dict(id, genes, none, v, of, scale, at)"""
    opts, key_of, part_opt = [], {}, []
    for p in plist:
        o = getattr(p, 'opt', None)
        if not o:
            part_opt.append(0)
            continue
        key = o['id']
        if key not in key_of:
            at = np.asarray(o.get('at', p.V.mean(axis=0)), dtype=np.float64)
            if o.get('twin'):
                at = at * np.array([-1, 1, 1])
            ent = dict(id=key, genes=list(o.get('genes', ())), at=[round(float(x), 4) for x in at])
            if o.get('none'):
                ent['none'] = list(o['none'])
            if int(o.get('of', 1)) > 1:
                ent['v'], ent['of'] = int(o.get('v', 0)), int(o['of'])
            if o.get('scale'):
                ent['scale'] = [round(float(x), 3) for x in o['scale']]
            opts.append(ent)
            key_of[key] = len(opts)
        part_opt.append(key_of[key])
    assert len(opts) < 255
    vopt = np.array([part_opt[pi] if pi >= 0 else 0 for pi in mesh.vpart], dtype=np.uint8)
    return opts, vopt


def _part_offset(mesh, pi):
    return mesh.vpart.index(pi)


def _twin_part(plist, pi):
    p = plist[pi]
    base = p.name[:-1]
    want = base + ('r' if p.name.endswith('l') else 'l')
    for j, q in enumerate(plist):
        if q.name == want:
            return j
    return pi


def manifest_record(name, B, F, K, P, sp, size, tris):
    e = B.marks['eye']
    lo, hi = P.min(axis=0), P.max(axis=0)
    rec = dict(
        file='models/v9/creatures/%s.glb' % name, bytes=size, tris=tris,
        bones=[dict(name=n, parent=int(p), pos=[round(float(x), 4) for x in pos]) for n, p, pos in zip(K.names, K.parent, K.pos)],
        legs=K.meta['legs'],
        length=round(float(hi[2] - lo[2]), 3), height=round(float(hi[1]), 3), width=round(float(hi[0] - lo[0]), 3),
        rideH=round(float(K.pos[0][1]), 3),
        eye=dict(r=round(float(e['r']), 4), pupil=e.get('pupil', 'round')),
        lid=dict(amp=round(math.radians(e.get('upper', 34) + e.get('lower', 26) * 0.8), 3)),
        zones={k: list(v) for k, v in getattr(sp, 'ZONE_COLORS', {}).items()},
    )
    return rec


def sockets(B, F, K, P):
    """named attachment points at rest (creature space) and the bones they ride on"""
    T = F.T
    e = B.marks['eye']
    R = lambda v: [round(float(x), 4) for x in v]  # noqa: E731
    out = {}
    for nm, s in (('eyeL', 1), ('eyeR', -1)):
        c = e['c'] * np.array([s, 1, 1])
        g = e['gaze'] * np.array([s, 1, 1])
        out[nm] = dict(bone='eye%d' % s, pos=R(c + g * e['r']))
    up = P[T.index[('frontlip', 'u', 1)]]
    lo = P[T.index[('frontlip', 'l', 1)]]
    out['mouth'] = dict(bone='head', pos=R((up + lo) / 2))
    out['tailTip'] = dict(bone='tail3', pos=R(P[T.index[('tailtip',)]]))
    rf = (RINGS['FS0'] + RINGS['FS1']) // 2
    out['back'] = dict(bone='chest', pos=R(P[T.index[('ring', rf, 0)]]))
    out['chest'] = dict(bone='chest', pos=R(P[T.index[('ring', rf, M // 2)]]))
    rh = (RINGS['HS0'] + RINGS['HS1']) // 2
    out['hips'] = dict(bone='hips', pos=R(P[T.index[('ring', rh, 0)]]))
    out['head'] = dict(bone='head', pos=R(P[T.index[('ring', (RINGS['PO'] + RINGS['EY0']) // 2, 0)]]))
    # the mid socket (a real limb's root, or the patch a missing one lies collapsed in): where a splice grows arms
    out['mid'] = dict(bone='chest', pos=R(P[T.loops['ml']].mean(axis=0)))
    return out


def write_manifest(recs):
    """src/life/anatomy/real/creatures.gen.ts: every built species' skeleton and sizes (the runtime builds the rig
    before the .glb has arrived)"""
    path = os.path.join(REPO, 'src', 'life', 'anatomy', 'real', 'creatures.gen.ts')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    old = {}
    if os.path.exists(path):
        src = open(path, encoding='utf8').read()
        a = src.find('= ') + 2
        b = src.rfind(';')
        try:
            old = json.loads(src[a:b])
        except Exception:
            old = {}
    old.update(recs)
    body = json.dumps(old, separators=(',', ':'))
    with open(path, 'w', encoding='utf8') as f:
        f.write('// GENERATED by tools/blender/creatures/make.py: do not edit. The realistic creature models (one .glb per species in\n')
        f.write('// public/models/v9/creatures): skeleton, legs, sizes and the zone colours each species paints with.\n')
        f.write('import type { CreatureRec } from \'./types\';\n')
        f.write('export const CREATURES: Record<string, CreatureRec> = ' + body + ';\n')


def write_template():
    """src/life/anatomy/real/template.gen.ts: the far level of detail's map on the shared template: every main-tube
    and limb vertex clusters onto its even (ring, step) neighbour, so the body's quads coarsen 2x2 (a quarter of the
    faces) on the very same vertices; vertices whose neighbour falls in a hole, and everything else, keep their own"""
    T = topo.template()
    out = list(range(T.n))
    for v, role in enumerate(T.roles):
        if role[0] == 'ring':
            r, k = role[1], role[2]
            q = T.index.get(('ring', r - r % 2, k - k % 2))
            if q is not None:
                out[v] = q
        elif role[0] == 'limb':
            lb, j, i = role[1], role[2], role[3]
            pj, pi = j - j % 2, i - i % 2
            q = T.loops[lb][pi] if pj == 0 else T.index.get(('limb', lb, pj, pi))
            if q is not None:
                out[v] = q
    path = os.path.join(REPO, 'src', 'life', 'anatomy', 'real', 'template.gen.ts')
    with open(path, 'w', encoding='utf8') as f:
        f.write('// GENERATED by tools/blender/creatures/make.py: do not edit. The shared template\'s far level of detail: per\n')
        f.write('// template vertex (attribute _TV), the vertex it clusters onto (itself when kept), coarsening the body 2x2.\n')
        f.write('export const COARSE = new Uint16Array([' + ','.join(str(x) for x in out) + ']);\n')


if __name__ == '__main__':
    args = sys.argv[1:]
    if '--template' in args:
        write_template()
        sys.exit(0)
    look = '--look' in args
    names = [a for a in args if not a.startswith('--')]
    recs = {}
    for n in names:
        rec, img, _ = build(n, look)
        recs[n] = rec
    write_manifest(recs)
