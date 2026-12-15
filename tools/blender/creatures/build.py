"""Build EXTANT's creature roster end to end (npm run creatures:build):

    anatomy (extant/anatomy.py, species.py) -> the hide's solids polygonized (extant/geo.py) -> split into parts with
    skirts -> each part decimated to its share of the budget -> one atlas (Blender smart UV + pack) -> Cycles bakes
    from the high hide and the parts' own shaders (extant/shade.py): albedo, normal, roughness, AO, recolour masks ->
    LOD1 at ~30 % -> skin weights on the shared skeleton -> public/models/creatures/<id>.glb + <id>_{c,n,m,z}.webp,
    manifest.json and src/extant/creatures/roster.gen.ts.

    tools/blender/.venv/bin/python tools/blender/creatures/build.py [ids...] [--res 2048] [--fast] [--proof]
"""
import os
import sys
import json
import time
import math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(REPO, 'public', 'models', 'creatures')
GEN = os.path.join(REPO, 'src', 'extant', 'creatures', 'roster.gen.ts')

import numpy as np  # noqa: E402
from extant import geo, anatomy, species, shade, glb, pixel, validate  # noqa: E402
from extant.anatomy import PARTS, BONES, PARENT  # noqa: E402

T0 = time.time()
BODY_PARTS = ['torso', 'neck', 'head', 'tail', 'fore', 'hind']
# genome part genes (src/extant/sim/genome.ts PARTS): a feature tagged with one grows and shrinks with it at runtime
GENES = ['crest', 'sickle', 'feathers', 'horns', 'plates', 'club', 'frill', 'membranes', 'sail', 'tusks', 'jaws']
DENSITY = dict(head=1.4, eye=2.6, crest=1.25, quill=0.75, tooth=1.0, mouth=0.8, claw=1.0, horn=1.15, plate=1.0,
               membrane=1.0, sac=1.2, feather=1.0, fur=0.9, hide=1.0)


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


# ------------------------------------------------------------------------------------------------ blender helpers
def bpy_mesh(name, V, F, point=None, face=None, smooth=True):
    import bpy
    V = np.asarray(V, dtype=np.float32)
    F = np.asarray(F, dtype=np.int32)
    k = F.shape[1]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.ravel())
    me.loops.add(len(F) * k)
    me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, len(F) * k, k, dtype=np.int32))
    me.update(calc_edges=True)
    for nm, arr in (point or {}).items():
        arr = np.asarray(arr, dtype=np.float32)
        if arr.ndim == 1:
            a = me.attributes.new(nm, 'FLOAT', 'POINT')
            a.data.foreach_set('value', arr)
        elif arr.shape[1] == 4:
            a = me.attributes.new(nm, 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', arr.ravel())
        else:
            a = me.attributes.new(nm, 'FLOAT_VECTOR', 'POINT')
            a.data.foreach_set('vector', arr[:, :3].ravel())
    for nm, arr in (face or {}).items():
        a = me.attributes.new(nm, 'INT', 'FACE')
        a.data.foreach_set('value', np.asarray(arr, dtype=np.int32))
    if smooth:
        me.shade_smooth()
    me.validate()
    return me


def bpy_obj(name, me, mats=()):
    import bpy
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    return ob


def read_mesh(me):
    """vertices, triangles (as polygons), and per face int attributes"""
    nv = len(me.vertices)
    V = np.zeros(nv * 3, np.float32)
    me.vertices.foreach_get('co', V)
    nl = len(me.loops)
    L = np.zeros(nl, np.int32)
    me.loops.foreach_get('vertex_index', L)
    npl = len(me.polygons)
    tot = np.zeros(npl, np.int32)
    me.polygons.foreach_get('loop_total', tot)
    return V.reshape(-1, 3).astype(np.float64), L, tot


def decimate(me, ratio):
    import bpy
    ob = bpy_obj('dec_tmp', me)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = max(0.002, min(1.0, ratio))
    mod.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me2 = bpy.data.meshes.new_from_object(ev)
    bpy.data.objects.remove(ob)
    return me2


def stitch(C, lows):
    """each part is decimated on its own, so a parent's open edge wanders off its child's surface (a crack or a step
    where it recedes, a lip where it lifts): snap the edge onto the neighbouring parts, a hair proud of them. A child's
    skirt, rim and all, stays sunk under its parent."""
    from mathutils.bvhtree import BVHTree
    cuts = anatomy.cut_planes(C)
    thr, lift = C.length * 0.01, C.length * 0.0003
    n_s = 0
    for i, (part, Vd, Fd, sa) in enumerate(lows):
        others = [(V2, F2[s2 == 0]) for j, (_, V2, F2, s2) in enumerate(lows) if j != i]
        offs = np.cumsum([0] + [len(o[0]) for o in others])
        Vo = np.concatenate([o[0] for o in others])
        Fo = np.concatenate([o[1] + k for o, k in zip(others, offs)])
        bvh = BVHTree.FromPolygons(Vo.tolist(), Fo.tolist())
        F0 = Fd[sa == 0]
        e = np.sort(np.concatenate([F0[:, [0, 1]], F0[:, [1, 2]], F0[:, [2, 0]]]), axis=1)
        u, cnt = np.unique(e, axis=0, return_counts=True)
        edge = np.unique(u[cnt == 1].ravel())
        for k in edge:
            p = Vd[k]
            if part != 'torso':
                key = part if part in ('neck', 'head', 'tail') else f"{part}_{'L' if p[0] >= 0 else 'R'}"
                o, nn, m = cuts[key]
                if (p - o) @ nn < 0.02 * m:     # the child's skirt (its rim included) stays sunk
                    continue
            loc, nrm_, _, dist = bvh.find_nearest(p.tolist())
            if loc is not None and dist < thr:
                Vd[k] = np.array(loc) + np.array(nrm_) * lift
                n_s += 1
    log(f'stitched {n_s} edge verts')


def tri_only(me):
    """triangulate a mesh in place (bmesh)"""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()


# ------------------------------------------------------------------------------------------------ one species
def paint_attrs(C, P, N, parts, solid):
    n = len(P)
    zA = np.zeros((n, 4))
    zB = np.zeros((n, 4))
    bc = np.zeros((n, 3))
    for part in np.unique(parts):
        sel = parts == part
        z = anatomy.zones(C, P[sel], N[sel], part, solid)
        zA[sel] = np.stack([z['belly'], z['display'], z['dirt'], z['scale']], axis=1)
        zB[sel] = np.stack([z['mouth'], z['glow'], z['fold'], z['mark']], axis=1)
        bc[sel] = anatomy.body_coords(C, P[sel], part, solid)
    return dict(zA=zA, zB=zB, bc=bc)


def socket_radii(C, V):
    cuts = anatomy.cut_planes(C)
    out = {}
    for name in ('neck', 'head', 'tail', 'fore_L', 'hind_L'):
        o, nn, m = cuts[name]
        s = (V - o) @ nn
        sel = np.abs(s) < C.h * 1.6
        if name.endswith('_L'):
            names = anatomy.limb_names(name[:-2], 'L')
            sel &= (V[:, 0] > 0) & (anatomy.chain_dist(C, V, names) < C.brad[names[0]] * 2.5)
        if sel.sum() < 6:
            out[name.split('_')[0]] = float(m)
            continue
        Q = V[sel]
        c = Q.mean(axis=0)
        out[name.split('_')[0]] = float(np.linalg.norm(Q - c, axis=1).mean())
    return out


def build(sid, res=2048, fast=False, proof=False):
    import bpy
    sp = species.SPECIES[sid]
    C = anatomy.Creature(sp)
    log(sid, 'anatomy', f'len {C.length:.2f} m, voxel {C.h * 1000:.1f} mm')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    # ---- the high hide
    hi = {}
    for solid in (0, 1):
        if C.prims[solid]:
            V, Q, N, F = geo.polygonize(C.prims[solid], C.h)
            hi[solid] = (V, Q, N)
            log(f'solid {solid}: {len(Q)} quads')
    V0, Q0, N0 = hi[0]
    vpart, vskirt, vsd = anatomy.classify(C, V0)
    fpart, fskirt, fsd = anatomy.classify(C, V0[Q0].mean(axis=1))
    sockets = socket_radii(C, V0)
    # ---- images and materials
    size = C.length
    imgs = {}
    for key, r, cs in (('col', res, 'sRGB'), ('rough', res, 'Non-Color'), ('nrm', res, 'Non-Color'),
                       ('mA', res // 2, 'Non-Color'), ('mB', res // 2, 'Non-Color'), ('ao', res // 2, 'Non-Color')):
        im = bpy.data.images.new(f'{sid}_{key}', r, r, alpha=False)
        im.colorspace_settings.name = cs
        imgs[key] = im
    paint = sp['paint']
    mats = {}

    def mat(kind):
        if kind not in mats:
            mats[kind] = shade.material_for(kind, paint, size, imgs['col'])
        return mats[kind]
    lowbody = shade.new_mat('lowbody')
    g = shade.NT(lowbody)
    g.finish((0.5, 0.5, 0.5, 1), 0.5, None, (0, 0, 0, 1), (0, 0, 0, 1), imgs['col'])
    # high objects
    highs = []
    for solid, (V, Q, N) in hi.items():
        parts = vpart if solid == 0 else np.array(['head'] * len(V), dtype=object)
        pa = paint_attrs(C, V, N, parts, solid)
        me = bpy_mesh(f'high{solid}', V, Q, point=pa)
        highs.append(bpy_obj(f'high{solid}', me, [mat('hide')]))
    log('high meshes + paint fields')
    # ---- low parts: each part's faces of the hide (+ a skirt sunk under its parent), decimated
    feat_tris = sum(len(f.mesh.F) for f in C.feats)
    body_budget = max(2500, sp['tris'] - feat_tris)
    area = {}
    sub = {}
    for part in BODY_PARTS:
        fsel = (fpart == part) | ((fskirt == part) & (fpart != part)) if part != 'torso' else (fpart == 'torso')
        Qp = Q0[fsel]
        if part == 'head' and 1 in hi:
            V1, Q1, N1 = hi[1]
        if len(Qp) == 0:
            continue
        used, inv = np.unique(Qp.ravel(), return_inverse=True)
        Vp = V0[used].copy()
        Np = N0[used]
        Fp = inv.reshape(-1, 4)
        if part != 'torso':
            o, nn, m = anatomy.cut_planes(C)[part if part in ('neck', 'head', 'tail') else part + '_L']
            sk = vpart[used] != part
            depth = np.clip(vsd[used] / max(m, 1e-6), 0, 1)
            # diving at once under the parent: a skirt left near the surface swings out of it when the limb moves
            delta = 0.14 * m * depth ** 0.7
            Vp[sk] -= Np[sk] * delta[sk, None]
        src = np.zeros(len(Fp), np.int32)
        if part == 'head' and 1 in hi:
            Fp = np.concatenate([Fp, Q1 + len(Vp)])
            Vp = np.concatenate([Vp, V1])
            src = np.r_[src, np.ones(len(Q1), np.int32)]
        sub[part] = (Vp, Fp, src)
        T = geo.tris_of(Fp)
        area[part] = 0.5 * np.linalg.norm(np.cross(Vp[T[:, 1]] - Vp[T[:, 0]], Vp[T[:, 2]] - Vp[T[:, 0]]), axis=1).sum()
    PW = dict(head=2.8, neck=1.0, torso=1.0, tail=0.65, fore=1.1, hind=0.9)
    wsum = sum(area[p] * PW[p] for p in area)
    lows = []
    for part, (Vp, Fp, src) in sub.items():
        tgt = body_budget * area[part] * PW[part] / wsum
        me = bpy_mesh(f'part_{part}', Vp, Fp, face={'src': src})
        me2 = decimate(me, tgt / (2 * len(Fp)))
        tri_only(me2)
        Vd, L, tot = read_mesh(me2)
        Fd = L.reshape(-1, 3)
        sa = np.zeros(len(Fd), np.int32)
        if 'src' in me2.attributes:
            me2.attributes['src'].data.foreach_get('value', sa)
        lows.append((part, Vd, Fd, sa))
        log(f'part {part}: {len(Fp) * 2} -> {len(Fd)} tris')
    stitch(C, lows)
    # ---- the combined low mesh: body parts + parametric features
    Vs, Fs, fpart_i, fsrc, fmat, pts = [], [], [], [], [], dict(root=[], disp=[], u=[], v=[], a=[], seed=[], e=[], side=[], zA=[], zB=[], bc=[], grp=[], anc=[], gene=[])
    kinds = ['lowbody']
    off = 0

    def push(V, F, part, src, kind, attrs, grp):
        nonlocal off
        Vs.append(V)
        Fs.append(F + off)
        off += len(V)
        fpart_i.append(np.full(len(F), PARTS.index(part), np.int32))
        fsrc.append(np.full(len(F), src, np.int32) if np.isscalar(src) else src)
        if kind not in kinds:
            kinds.append(kind)
        fmat.append(np.full(len(F), kinds.index(kind), np.int32))
        n = len(V)
        for key in pts:
            if key == 'grp':
                pts[key].append(np.full(n, grp, np.float64))
                continue
            dflt = np.zeros((n, 3)) if key in ('root', 'disp', 'e', 'bc', 'anc') else np.zeros((n, 4)) if key in ('zA', 'zB') else np.zeros(n)
            a = attrs.get(key)
            pts[key].append(dflt if a is None else np.asarray(a, dtype=np.float64).reshape(dflt.shape))
    groups = []
    for part, Vd, Fd, sa in lows:
        groups.append(('head' if part == 'head' else 'hide'))
        push(Vd, Fd, part, sa, 'lowbody', {}, len(groups) - 1)
    for i, f in enumerate(C.feats):
        A = dict(f.mesh.attrs)
        if f.display is not None:
            A['disp'] = f.display
        if f.gene:
            A['gene'] = np.full(len(f.mesh.V), GENES.index(f.gene) + 1.0)
            A['anc'] = A['root'] if 'root' in A else np.tile(np.asarray(f.anchor, np.float64), (len(f.mesh.V), 1))
        if f.mat == 'hide':
            Nf = geo.vnormals(f.mesh.V, f.mesh.F)
            pa = paint_attrs(C, f.mesh.V, Nf, np.array([f.part] * len(f.mesh.V), dtype=object), 0)
            A.update(pa)
        groups.append(f.mat)
        push(f.mesh.V, f.mesh.F, f.part, 2 + i, f.mat, A, len(groups) - 1)
    V = np.concatenate(Vs)
    F = np.concatenate(Fs)
    P_attr = {k: np.concatenate(v) for k, v in pts.items()}
    face_attr = dict(part=np.concatenate(fpart_i), src=np.concatenate(fsrc))
    fm = np.concatenate(fmat)
    log(f'LOD0: {len(F)} tris ({feat_tris} in parts)')
    # ---- the atlas: unwrap with texel density per group (geometry scaled about each group's middle while unwrapping)
    grp = P_attr['grp'].astype(int)
    Vu = V.copy()
    for gi, kind in enumerate(groups):
        sel = grp == gi
        if not sel.any():
            continue
        d = DENSITY.get(kind, 1.0)
        c = V[sel].mean(axis=0)
        Vu[sel] = c + (V[sel] - c) * d
    pa = {k: v for k, v in P_attr.items() if k not in ('grp',)}
    me = bpy_mesh('low', Vu, F, point=pa, face=face_attr)
    low = bpy_obj('low', me, [lowbody if k == 'lowbody' else mat(k) for k in kinds])
    me.polygons.foreach_set('material_index', fm)
    bpy.context.view_layer.objects.active = low
    for o in bpy.context.scene.objects:
        o.select_set(o == low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.0045)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.update()
    log('unwrapped')
    # the parts' own shaders bake on a copy without the hide's faces
    import bmesh
    fme = me.copy()
    bm = bmesh.new()
    bm.from_mesh(fme)
    srcl = bm.faces.layers.int.get('src')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[srcl] < 2], context='FACES')
    bm.to_mesh(fme)
    bm.free()
    feat = bpy_obj('feat', fme)
    # ---- bakes
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = False
    sc.render.bake.margin_type = 'EXTEND'
    world = bpy.data.worlds.new('w')
    sc.world = world
    world.light_settings.distance = C.length * 0.06
    cage = C.length * 0.012
    spp = 1 if fast else 4
    for key, btype, which, samples in (('col', 'DIFFUSE', 'bsdf', spp), ('rough', 'ROUGHNESS', 'bsdf', spp), ('nrm', 'NORMAL', 'bsdf', spp),
                                       ('mA', 'EMIT', 'mA', 1), ('mB', 'EMIT', 'mB', 1), ('ao', 'AO', 'bsdf', 8 if fast else 24)):
        im = imgs[key]
        for m in list(mats.values()) + [lowbody]:
            shade.set_pass(m, which, im)
        sc.cycles.samples = samples
        margin = max(2, int(6 * im.size[0] / 2048))
        kw = dict(type=btype, margin=margin, use_clear=True)
        if btype == 'DIFFUSE':
            kw['pass_filter'] = {'COLOR'}
        if btype == 'NORMAL':
            kw['normal_space'] = 'TANGENT'
        t = time.time()
        if btype == 'AO':
            for h in highs:
                h.hide_render = True
            feat.hide_render = True
            for o in sc.objects:
                o.select_set(o == low)
            bpy.context.view_layer.objects.active = low
            bpy.ops.object.bake(**kw)
            for h in highs:
                h.hide_render = False
            feat.hide_render = False
        else:
            for o in sc.objects:
                o.select_set(o in highs or o == low)
            bpy.context.view_layer.objects.active = low
            bpy.ops.object.bake(use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=cage * 2.5, **kw)
            for o in sc.objects:
                o.select_set(o == feat)
            bpy.context.view_layer.objects.active = feat
            kw['use_clear'] = False
            bpy.ops.object.bake(**kw)
        log(f'bake {key}: {time.time() - t:.1f}s')
    # ---- textures
    os.makedirs(OUT, exist_ok=True)
    tex = save_textures(sid, imgs, res, area=sum(p.area for p in me.polygons))
    # ---- LOD1 and the export
    lod1 = decimate(me.copy(), 0.3)
    tri_only(lod1)
    meshes = []
    stats = {}
    for lod, mm in ((0, me), (1, lod1)):
        for part, data in export_parts(C, mm).items():
            data['name'] = part if lod == 0 else f'{part}_lod1'
            data['extras'] = dict(part=part, lod=lod)
            meshes.append(data)
            stats.setdefault(part, [0, 0])[lod] = int(len(data['idx']) // 3)
    pos = np.array([C.pos[b] for b in BONES])
    par = [-1 if PARENT[b] is None else BONES.index(PARENT[b]) for b in BONES]
    nbytes = glb.write(os.path.join(OUT, f'{sid}.glb'), BONES, par, pos, meshes, extras=dict(species=sid))
    tri0 = sum(v[0] for v in stats.values())
    tri1 = sum(v[1] for v in stats.values())
    log(f'{sid}.glb {nbytes / 1e6:.2f} MB, LOD0 {tri0} tris, LOD1 {tri1} tris')
    rec = record(C, sp, sockets, stats, tex, V0)
    if proof:
        proof_render(C, low, imgs)
    return rec


def save_textures(sid, imgs, res, area=4.0):
    from PIL import Image

    def px(im):
        w, h = im.size
        a = np.zeros(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        return np.flipud(a.reshape(h, w, 4))

    def up(a, r):
        if a.shape[0] == r:
            return a
        return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((r, r), Image.BILINEAR)).astype(np.float32) / 255
    col = px(imgs['col'])[..., :3]
    ao = up(px(imgs['ao'])[..., :3], res)[..., 0]
    rough = px(imgs['rough'])[..., 0]
    nrm = px(imgs['nrm'])[..., :3]
    mA = px(imgs['mA'])[..., :3]
    mB = px(imgs['mB'])[..., :3]
    glow = up(mB, res)[..., 1]
    files = {}
    # the hide's colour and recolour masks as a hand-painted pixel skin (extant/pixel.py); normal, AO and roughness
    # stay smooth for the engine's light
    pres = pixel.res_for(area)
    z8 = (np.clip(np.concatenate([mA, mB[..., :1]], axis=-1), 0, 1) * 255 + 0.5).astype(np.uint8)
    for key, arr, mode in (('c', pixel.skin(col, ao, pres), 'RGB'), ('z', pixel.mask(z8, pres), 'RGBA')):
        files[key] = f'{sid}_{key}.webp'
        pixel.save(os.path.join(OUT, files[key]), arr, mode)
    log(f'pixel skin {pres}px for {area:.1f} m2')
    for key, arr, q, mode in (('n', nrm, 94, 'RGB'), ('m', np.stack([ao, rough, glow], axis=-1), 90, 'RGB')):
        name = f'{sid}_{key}.webp'
        Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(os.path.join(OUT, name), 'WEBP', quality=q, method=5)
        files[key] = name
    log('textures', ', '.join(f'{k} {os.path.getsize(os.path.join(OUT, v)) / 1e6:.2f} MB' for k, v in files.items()))
    return files


def export_parts(C, me):
    """per part: deduplicated corner vertices (position, normal, tangent, uv) with skin weights"""
    me.calc_tangents()
    V, L, tot = read_mesh(me)
    nl = len(L)
    uv = np.zeros(nl * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    cn = np.zeros(nl * 3, np.float32)
    me.corner_normals.foreach_get('vector', cn)
    cn = cn.reshape(-1, 3)
    tg = np.zeros(nl * 3, np.float32)
    me.loops.foreach_get('tangent', tg)
    tg = tg.reshape(-1, 3)
    bs = np.zeros(nl, np.float32)
    me.loops.foreach_get('bitangent_sign', bs)
    nf = len(tot)
    part = np.zeros(nf, np.int32)
    me.attributes['part'].data.foreach_get('value', part)
    src = np.zeros(nf, np.int32)
    me.attributes['src'].data.foreach_get('value', src)
    root = np.zeros(len(V) * 3, np.float32)
    me.attributes['root'].data.foreach_get('vector', root)
    root = root.reshape(-1, 3)
    disp = np.zeros(len(V) * 3, np.float32)
    me.attributes['disp'].data.foreach_get('vector', disp)
    disp = disp.reshape(-1, 3)
    anc = np.zeros(len(V) * 3, np.float32)
    me.attributes['anc'].data.foreach_get('vector', anc)
    anc = anc.reshape(-1, 3)
    gene = np.zeros(len(V), np.float32)
    me.attributes['gene'].data.foreach_get('value', gene)
    corner_face = np.repeat(np.arange(nf), 3)
    out = {}
    for pi, pname in enumerate(PARTS):
        fsel = np.where(part == pi)[0]
        if not len(fsel):
            continue
        corners = (fsel[:, None] * 3 + np.arange(3)[None, :]).ravel()
        vi = L[corners]
        key = np.stack([vi.astype(np.float64), np.round(uv[corners, 0] * 8192), np.round(uv[corners, 1] * 8192),
                        np.round(cn[corners, 0] * 512), np.round(cn[corners, 1] * 512), np.round(cn[corners, 2] * 512), bs[corners]], axis=1)
        uk, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        c0 = corners[first]
        v0 = L[c0]
        P = V[v0]
        J = np.zeros((len(c0), 4), np.uint16)
        W = np.zeros((len(c0), 4), np.float32)
        fs = src[corner_face[c0]]
        for s in np.unique(fs):
            sel = fs == s
            if s == 0 or s == 1:
                j, w = anatomy.weights(C, P[sel], pname, int(s))
            else:
                f = C.feats[s - 2]
                if callable(f.bind):
                    j, w = f.bind(C, P[sel])
                elif f.bind == 'chain':
                    j, w = anatomy.weights(C, root[v0[sel]].astype(np.float64), f.part, 0)
                else:
                    j, w = anatomy.weights(C, P[sel], f.part, 0, fixed=f.bind)
            J[sel] = j
            W[sel] = w
        T4 = np.concatenate([tg[c0], bs[c0, None]], axis=1)
        dm = disp[v0]
        out[pname] = dict(P=P, N=cn[c0], T=T4, UV=np.stack([uv[c0, 0], 1.0 - uv[c0, 1]], axis=1), J=J, W=W,
                          idx=inv.reshape(-1).astype(np.uint32), morph=dm if np.abs(dm).max() > 1e-6 else None,
                          custom={'_ANCHOR': anc[v0], '_GENE': np.round(gene[v0])})
    return out


def record(C, sp, sockets, stats, tex, V0):
    P = C.P
    lo = V0.min(axis=0)
    hi = V0.max(axis=0)
    return dict(
        id=sp['id'], name=sp['name'], family=sp['family'], role=sp['role'], size=sp['size'], mass=sp['mass'],
        life=sp['life'], blurb=sp.get('blurb', ''), length=round(C.length, 3), height=round(float(hi[1]), 3),
        hip=round(float(C.marks['H']), 3), width=round(float(hi[0] - lo[0]), 3),
        glb=f'{sp["id"]}.glb', tex=tex, tris=[sum(v[0] for v in stats.values()), sum(v[1] for v in stats.values())],
        parts={k: v for k, v in stats.items()}, sockets={k: round(v, 4) for k, v in sockets.items()},
        bones=dict(pos=[[round(float(x), 4) for x in C.pos[b]] for b in BONES], tip=[[round(float(x), 4) for x in C.tip[b]] for b in BONES],
                   rad=[round(float(C.brad[b]), 4) for b in BONES]),
        eye=[round(float(x), 4) for x in C.marks['eyeAxis']],
        paint=dict(back=sp['paint']['back'], belly=sp['paint']['belly'], pattern=sp['paint']['pattern'], display=sp['paint']['display'],
                   kind=sp['paint'].get('pattern_kind', 'spots'), scale=sp['paint'].get('pattern_scale', 0.08),
                   glow=sp['paint'].get('glow', [1.0, 0.45, 0.12])),
        gait=sp.get('gait', {}),
    )


def proof_render(C, low, imgs):
    """a quick Cycles look at the baked LOD0 (two views) for QA"""
    import bpy
    import mathutils
    sc = bpy.context.scene
    for o in list(sc.objects):
        if o != low:
            o.hide_render = True
    m = bpy.data.materials.new('proof')
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexImage')
    tc.image = imgs['col']
    nt.links.new(tc.outputs['Color'], bs.inputs['Base Color'])
    tr = nt.nodes.new('ShaderNodeTexImage')
    tr.image = imgs['rough']
    nt.links.new(tr.outputs['Color'], bs.inputs['Roughness'])
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = imgs['nrm']
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bs.inputs['Normal'])
    low.data.materials.clear()
    low.data.materials.append(m)
    # game space is y up: turn the object so Blender's z is up
    low.rotation_euler = (math.pi / 2, 0, 0)
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.42, 0.47, 0.52, 1)
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.7
    L = bpy.data.lights.new('sun', 'SUN')
    L.energy = 3.2
    lo = bpy.data.objects.new('sun', L)
    sc.collection.objects.link(lo)
    lo.rotation_euler = (0.75, 0.15, -0.7)
    sc.cycles.samples = 16
    sc.render.resolution_x = 640
    sc.render.resolution_y = 400
    from PIL import Image
    shots = []
    H = C.marks['H']
    for yaw, dist, tgt in ((0.75, 0.72, None), (-2.3, 0.72, None), (1.1, 0.24, 'head')):
        cam = bpy.data.cameras.new('c')
        cam.lens = 50
        co = bpy.data.objects.new('c', cam)
        sc.collection.objects.link(co)
        sc.camera = co
        D = C.length * 1.7 * dist
        if tgt is None:
            t = np.array([0, H * 0.85, (C.tip['head'][2] + C.tip['tail8'][2]) / 2])
        else:
            t = C.hp(0, 0.1, 0.45)
        p = t + np.array([math.sin(yaw) * D, D * 0.22, math.cos(yaw) * D])
        g2b = lambda q: mathutils.Vector((q[0], -q[2], q[1]))  # noqa: E731
        co.location = g2b(p)
        co.rotation_euler = (g2b(t) - g2b(p)).to_track_quat('-Z', 'Y').to_euler()
        path = f'/tmp/extant_proof_{C.id}_{len(shots)}.png'
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        shots.append(Image.open(path))
    W = sum(s.width for s in shots)
    S = Image.new('RGB', (W, shots[0].height))
    x = 0
    for s in shots:
        S.paste(s, (x, 0))
        x += s.width
    out = os.environ.get('PROOF_DIR', '/tmp') + f'/proof_{C.id}.png'
    S.save(out)
    log('proof', out)


# ------------------------------------------------------------------------------------------------ outputs
def write_manifest(recs):
    path = os.path.join(OUT, 'manifest.json')
    old = {}
    if os.path.exists(path):
        try:
            old = {r['id']: r for r in json.load(open(path))['species']}
        except Exception:
            old = {}
    old.update({r['id']: r for r in recs})
    order = [s for s in species.ORDER if s in old]
    man = dict(bones=BONES, parent=[-1 if PARENT[b] is None else BONES.index(PARENT[b]) for b in BONES], parts=PARTS,
               regions=[anatomy.REGION[b] for b in BONES], species=[old[s] for s in order])
    with open(path, 'w') as f:
        json.dump(man, f, separators=(',', ':'))
    os.makedirs(os.path.dirname(GEN), exist_ok=True)
    with open(GEN, 'w') as f:
        f.write('// GENERATED by tools/blender/creatures/build.py (npm run creatures:build): do not edit.\n')
        f.write('// EXTANT\'s creature roster: the shared skeleton, the parts, and one record per species (models in\n')
        f.write('// public/models/creatures/<id>.glb, textures <id>_{c,n,m,z}.webp).\n')
        f.write('/* eslint-disable */\n')
        f.write('export type Family = \'theropod\' | \'quadruped\' | \'sprawler\';\n')
        f.write('export interface SpeciesRec {\n  id: string; name: string; family: Family; role: string; size: number; mass: number; life: number; blurb: string;\n'
                '  length: number; height: number; hip: number; width: number; glb: string; tex: Record<\'c\' | \'n\' | \'m\' | \'z\', string>;\n'
                '  tris: [number, number]; parts: Record<string, [number, number]>; sockets: Record<string, number>;\n'
                '  bones: { pos: number[][]; tip: number[][]; rad: number[] }; eye: number[];\n'
                '  paint: { back: number[]; belly: number[]; pattern: number[]; display: number[]; kind: string; scale: number; glow: number[] };\n'
                '  gait: Record<string, number>;\n}\n')
        f.write(f'export const BONES = {json.dumps(BONES)} as const;\n')
        f.write(f'export type BoneName = typeof BONES[number];\n')
        f.write(f'export const PARENT: number[] = {json.dumps(man["parent"])};\n')
        f.write(f'export const REGIONS: string[] = {json.dumps(man["regions"])};\n')
        f.write(f'export const PARTS = {json.dumps(PARTS)} as const;\n')
        f.write('export type PartName = typeof PARTS[number];\n')
        f.write('export const ROSTER: Record<string, SpeciesRec> = {\n')
        for r in man['species']:
            f.write(f'  {r["id"]}: {json.dumps(r, separators=(",", ":"))} as SpeciesRec,\n')
        f.write('};\n')
    log('manifest + roster.gen.ts')


def main():
    args = sys.argv[1:]
    res = 2048
    if '--res' in args:
        res = int(args[args.index('--res') + 1])
    fast = '--fast' in args
    proof = '--proof' in args
    ids = [a for a in args if not a.startswith('--') and not a.isdigit()] or [s for s in species.ORDER if s in species.SPECIES]
    bad = validate.main(ids)
    if bad:
        sys.exit(f'anatomy validator failed: {", ".join(bad)} (CREATURE-BIBLE.md; fix the species or its card)')
    recs = []
    for sid in ids:
        recs.append(build(sid, res=res, fast=fast, proof=proof))
    write_manifest(recs)


if __name__ == '__main__':
    main()
