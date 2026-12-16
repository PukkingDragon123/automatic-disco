"""PIXEL ICONS · model recapture without the browser: shoot a Blender-built .glb (public/models/v9) into the underpaint
format src/ui/icons8/pxcap.ts makes (a 64 x 64 cell: the top half the unlit albedo, nearest-filtered, magenta where
empty; the bottom half R = Lambert shade of the flat facets from the camera-space key light, G = view depth (0
near), B = 128 where the surface glows). Same pose and fit as pxcap's machines: the model turned by `yaw` about y,
an orthographic camera pitched down by `pitch`, the silhouette fitted into 58 of the 64 pixels. A small numpy
rasteriser (pixel centres, z-buffer, alpha test 0.4 as pxcap's albedo pass) reads the .glb's quantised meshes, its
node tree and its embedded atlas, so a machine's sprite follows its model the moment the model is rebuilt:
  tools/blender/.venv/bin/python tools/icons/make.py --recapture machine:smelter,machine:trough
writes under/under_z_bl.png + names_z_bl.json (loaded after the browser sheets, so these cells win; later
recaptures merge into it) and then builds those keys' icons. The model for 'machine:<kind>' is the kind's entry in
GLB_MACHINES (src/factory/glbMachines.ts) or the props9 map (src/models/props9.ts)."""
import io
import json
import os
import re
import struct

import numpy as np
from PIL import Image

import px

CELL = 64
UNDER = os.path.join(px.HERE, 'under')
TAG = '_z_bl'
MODELS = os.path.join(px.REPO, 'public', 'models', 'v9')
LIGHT = np.array([-0.55, 0.7, 1.45]) / np.linalg.norm([-0.55, 0.7, 1.45])   # the sun on pxcap's camera, toward its target
_CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
_NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def model_for(kind):
    """the .glb model name for a machine / prop kind"""
    for f in (os.path.join(px.REPO, 'src', 'factory', 'glbMachines.ts'), os.path.join(px.REPO, 'src', 'models', 'props9.ts')):
        if os.path.exists(f):
            mm = re.search(r"^\s*%s:\s*'([\w-]+)'" % re.escape(kind), open(f).read(), re.M)
            if mm:
                return mm.group(1)
    return kind


def _glb(path):
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    J = json.loads(d[20:20 + n])
    o = 20 + n
    BIN = d[o + 8:o + 8 + struct.unpack('<I', d[o:o + 4])[0]]
    return J, BIN


def _acc(J, BIN, i):
    a = J['accessors'][i]
    bv = J['bufferViews'][a['bufferView']]
    dt, nc = np.dtype(_CT[a['componentType']]), _NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', dt.itemsize * nc)
    raw = np.frombuffer(BIN, np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * nc, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * nc), (stride, 1))
    v = np.ascontiguousarray(rows).view(dt).reshape(a['count'], nc).astype(np.float64)
    if a.get('normalized'):
        v = np.maximum(v / np.iinfo(dt).max, -1.0) if dt.kind == 'i' else v / np.iinfo(dt).max
    return v


def _mat(n):
    M = np.eye(4)
    if 'matrix' in n:
        return np.array(n['matrix'], float).reshape(4, 4).T
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M[:3, :3] = R * np.array(n.get('scale', [1, 1, 1]))
    M[:3, 3] = n.get('translation', [0, 0, 0])
    return M


def _triangles(path):
    """world-space triangles (T, 3, 3), their UVs (T, 3, 2), glow and glass flags (T,), and the atlas (H, W, 4)"""
    J, BIN = _glb(path)
    im = J['images'][0]
    bv = J['bufferViews'][im['bufferView']]
    atlas = np.asarray(Image.open(io.BytesIO(BIN[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGBA'))
    mats = J.get('materials', [])
    P, U, G, A = [], [], [], []

    def walk(i, parent):
        n = J['nodes'][i]
        M = parent @ _mat(n)
        if 'mesh' in n:
            for pr in J['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4:
                    continue
                pos = _acc(J, BIN, pr['attributes']['POSITION'])
                pos = (M @ np.c_[pos, np.ones(len(pos))].T).T[:, :3]
                uv = _acc(J, BIN, pr['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in pr['attributes'] else np.zeros((len(pos), 2))
                idx = _acc(J, BIN, pr['indices']).astype(np.int64).ravel() if 'indices' in pr else np.arange(len(pos))
                idx = idx[:len(idx) // 3 * 3].reshape(-1, 3)
                mt = mats[pr['material']] if 'material' in pr else {}
                e = mt.get('emissiveFactor', [0, 0, 0])
                P.append(pos[idx])
                U.append(uv[idx])
                G.append(np.full(len(idx), sum(e) > 0.6))
                A.append(np.full(len(idx), mt.get('alphaMode', 'OPAQUE') != 'OPAQUE'))
        for c in n.get('children', []):
            walk(c, M)
    for r in J['scenes'][J.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    return np.concatenate(P), np.concatenate(U), np.concatenate(G), np.concatenate(A), atlas


def _srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def shoot(path, yaw=-0.67, pitch=0.5, ss=4):
    """(albedo cell, shade/depth/flags cell), each (64, 64, 3) uint8. Shot `ss` x finer and boxed down (a 120
    texels/m atlas point-sampled at 64 px is a field of specks; the average is what a mipmap would show)"""
    P, U, G, AB, atlas = _triangles(path)
    cy_, sy_ = np.cos(yaw), np.sin(yaw)
    Ry = np.array([[cy_, 0, sy_], [0, 1, 0], [-sy_, 0, cy_]])
    P = P @ Ry.T
    ax = np.array([[1.0, 0, 0], [0, np.cos(pitch), -np.sin(pitch)], [0, np.sin(pitch), np.cos(pitch)]])   # camera x, y, z
    C = P @ ax.T                                    # camera space (z toward the camera)
    X, Y, Dp = C[..., 0], C[..., 1], -C[..., 2]     # depth grows away from the camera
    x0, x1, y0, y1, z0, z1 = X.min(), X.max(), Y.min(), Y.max(), Dp.min(), Dp.max()
    h = max(x1 - x0, y1 - y0) / 2 / (58 / 64)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    S = CELL * ss
    SX = (X - (cx - h)) / (2 * h) * S
    SY = ((cy + h) - Y) / (2 * h) * S
    # flat facet normals in camera space, turned toward the camera (pxcap's DoubleSide + flat shading)
    nrm = np.cross(C[:, 1] - C[:, 0], C[:, 2] - C[:, 0])
    ln = np.linalg.norm(nrm, axis=1)
    nrm = nrm / np.maximum(ln, 1e-12)[:, None]
    nrm *= np.where(nrm[:, 2] < 0, -1.0, 1.0)[:, None]
    shade = _srgb(np.maximum(nrm @ LIGHT, 0) / np.pi) * 255
    Ht, Wt = atlas.shape[:2]
    zb = np.full((S, S), np.inf)
    alb = np.zeros((S, S, 3), np.float64)
    sh = np.zeros((S, S))
    gl = np.zeros((S, S), bool)
    for t in range(len(P)):
        xs, ys = SX[t], SY[t]
        area = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0])
        if abs(area) < 1e-12:
            continue
        i0, i1 = max(0, int(np.floor(xs.min() - 0.5))), min(S - 1, int(np.ceil(xs.max() - 0.5)))
        j0, j1 = max(0, int(np.floor(ys.min() - 0.5))), min(S - 1, int(np.ceil(ys.max() - 0.5)))
        if i0 > i1 or j0 > j1:
            continue
        jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
        qx, qy = ii + 0.5, jj + 0.5
        w0 = ((xs[1] - qx) * (ys[2] - qy) - (xs[2] - qx) * (ys[1] - qy)) / area
        w1 = ((xs[2] - qx) * (ys[0] - qy) - (xs[0] - qx) * (ys[2] - qy)) / area
        w2 = 1.0 - w0 - w1
        ins = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
        if not ins.any():
            continue
        z = w0 * Dp[t, 0] + w1 * Dp[t, 1] + w2 * Dp[t, 2]
        uv = w0[..., None] * U[t, 0] + w1[..., None] * U[t, 1] + w2[..., None] * U[t, 2]
        tx = np.clip((uv[..., 0] * Wt).astype(np.int64), 0, Wt - 1)
        ty = np.clip((uv[..., 1] * Ht).astype(np.int64), 0, Ht - 1)
        tex = atlas[ty, tx]
        win = ins & ((tex[..., 3] >= 102) | (not AB[t])) & (z < zb[j0:j1 + 1, i0:i1 + 1])
        if not win.any():
            continue
        zb[j0:j1 + 1, i0:i1 + 1][win] = z[win]
        alb[j0:j1 + 1, i0:i1 + 1][win] = tex[..., :3][win]
        sh[j0:j1 + 1, i0:i1 + 1][win] = shade[t]
        gl[j0:j1 + 1, i0:i1 + 1][win] = G[t]
    hit = np.isfinite(zb)
    dep = np.where(hit, np.clip((zb - z0) / max(1e-9, z1 - z0), 0, 1), 0)

    def box(a):
        return a.reshape(CELL, ss, CELL, ss, *a.shape[2:]).sum((1, 3))
    n = box(hit.astype(np.float64))
    cov = n * 2 >= ss * ss
    k = np.maximum(n, 1)
    A = np.where(cov[..., None], np.round(box(alb * hit[..., None]) / k[..., None]), np.array([255, 0, 255]))
    B = np.zeros((CELL, CELL, 3))
    B[..., 0] = np.where(cov, np.round(box(sh * hit) / k), 0)
    B[..., 1] = np.where(cov, np.round(box(dep * hit) / k * 255), 0)
    B[..., 2] = np.where(cov & (box((gl & hit).astype(np.float64)) * 2 >= n), 128, 0)
    return A.astype(np.uint8), B.astype(np.uint8)


def recapture(keys):
    """shoot each 'machine:<kind>' (or 'prop:<kind>') key's model into the _z_bl sheet, merging with what it holds"""
    nj, up = os.path.join(UNDER, 'names%s.json' % TAG), os.path.join(UNDER, 'under%s.png' % TAG)
    cells = {}
    if os.path.exists(nj) and os.path.exists(up):
        meta = json.load(open(nj))
        im = np.asarray(Image.open(up).convert('RGB'))
        H = meta['rows'] * CELL
        for i, s in enumerate(meta['subs']):
            x, y = (i % meta['cols']) * CELL, (i // meta['cols']) * CELL
            cells[s['key']] = (im[y:y + CELL, x:x + CELL], im[H + y:H + y + CELL, x:x + CELL])
    for k in keys:
        name = model_for(k.split(':', 1)[1])
        path = os.path.join(MODELS, name + '.glb')
        if not os.path.exists(path):
            print('  ! %s: no model %s' % (k, path))
            continue
        cells[k] = shoot(path)
        print('  recaptured %s from %s.glb' % (k, name))
    ks = sorted(cells)
    cols = max(1, min(16, len(ks)))
    rows = (len(ks) + cols - 1) // cols
    sheet = np.zeros((2 * rows * CELL, cols * CELL, 3), np.uint8)
    for i, k in enumerate(ks):
        x, y = (i % cols) * CELL, (i // cols) * CELL
        sheet[y:y + CELL, x:x + CELL] = cells[k][0]
        sheet[rows * CELL + y:rows * CELL + y + CELL, x:x + CELL] = cells[k][1]
    Image.fromarray(sheet, 'RGB').save(up)
    json.dump({'cols': cols, 'cell': CELL, 'rows': rows, 'subs': [{'key': k, 'kind': 'model'} for k in ks]}, open(nj, 'w'), indent=1)
    return [k for k in keys if k in cells]


# ====================================================================================================================
# RENDERED ICONS (polish 3): every icon is its 3D model rendered in Cycles. tools/icons/export.mjs writes each subject's
# model as tools/icons/r3d/src/<key>.glb (posed: its icon yaw baked in), models.py builds the subjects the game has no
# model for, and render() shoots them all the same way: the model scaled to a unit box, an orthographic camera pitched
# down by the subject's pitch, a warm 3/4 key sun from the upper left, a cool sky fill and a weak back light, every
# material given contact AO grime, a fine painted grain and bevelled highlight edges, AgX colour. The 256 px frame is
# finished on the CPU (finish()): a black ink outline grown from the silhouette, box-shrunk to the atlas sizes.
R3D = os.path.join(px.HERE, 'r3d')
RES = 256


def _bpy():
    import bpy
    return bpy


def scene_setup(bpy, res=RES):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'
    cy.samples = 48
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    cy.use_denoising = True
    try:
        cy.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 6, 3, 3, 6
    cy.caustics_reflective = cy.caustics_refractive = False
    sc.render.film_transparent = True
    cy.film_transparent_glass = True
    cy.film_transparent_roughness = 0.2
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.threads_mode = 'AUTO'
    try:
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = 0.35
    w = bpy.data.worlds.new('icons')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.55, 0.62, 0.72, 1)     # the cool sky fill
    bg.inputs['Strength'].default_value = 0.55
    sc.world = w
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    sc.collection.objects.link(cam)
    sc.camera = cam
    for name, rot, e, ang, col in (('key', (0.85, 0.0, -0.75), 4.2, 0.12, (1.0, 0.93, 0.82)),       # upper left front, warm
                                   ('back', (0.85, 0.0, 2.5), 1.1, 0.2, (0.85, 0.9, 1.0))):         # behind, upper right
        L = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN'))
        L.data.energy, L.data.angle, L.data.color = e, ang, col
        L.rotation_euler = rot
        sc.collection.objects.link(L)
    return sc, cam


def _principled(nt):
    for n in nt.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return n
    return None


def finish_material(bpy, mat, smooth_tex=True):
    """contact AO grime, a fine painted grain (colour and roughness) and bevelled edges on a glTF Principled material"""
    if not mat or not mat.use_nodes or mat.get('_r3d'):
        return
    mat['_r3d'] = 1
    nt = mat.node_tree
    P = _principled(nt)
    if P is None:
        return
    N, Lk = nt.nodes, nt.links
    for n in N:
        if n.type == 'TEX_IMAGE' and smooth_tex:
            n.interpolation = 'Cubic'
    try:
        clear = P.inputs['Transmission Weight'].default_value > 0.5 or (P.inputs['Alpha'].default_value < 0.95 and not P.inputs['Alpha'].is_linked)
    except KeyError:
        clear = False
    if clear:                                   # glass: no contact grime (it would tint the glass black), no bevel;
        out = next((n for n in N if n.type == 'OUTPUT_MATERIAL'), None)   # shadow rays pass (no caustics)
        if out and out.inputs['Surface'].is_linked:
            sh = out.inputs['Surface'].links[0].from_socket
            lp, tr, mx = N.new('ShaderNodeLightPath'), N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeMixShader')
            Lk.new(lp.outputs['Is Shadow Ray'], mx.inputs[0])
            Lk.new(sh, mx.inputs[1])
            Lk.new(tr.outputs[0], mx.inputs[2])
            Lk.new(mx.outputs[0], out.inputs['Surface'])
        return
    bc = P.inputs['Base Color']
    src = bc.links[0].from_socket if bc.is_linked else None
    base = N.new('ShaderNodeRGB')
    base.outputs[0].default_value = tuple(bc.default_value)
    ao = N.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = 0.14
    grime = N.new('ShaderNodeMapRange')
    grime.inputs['From Min'].default_value, grime.inputs['From Max'].default_value = 0.0, 1.0
    grime.inputs['To Min'].default_value, grime.inputs['To Max'].default_value = 0.5, 1.0
    Lk.new(ao.outputs['AO'], grime.inputs['Value'])
    noi = N.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 34.0
    noi.inputs['Detail'].default_value = 8.0
    noi.inputs['Roughness'].default_value = 0.62
    grain = N.new('ShaderNodeMapRange')
    grain.inputs['From Min'].default_value, grain.inputs['From Max'].default_value = 0.3, 0.7
    grain.inputs['To Min'].default_value, grain.inputs['To Max'].default_value = 0.86, 1.06
    Lk.new(noi.outputs['Fac'], grain.inputs['Value'])
    m1 = N.new('ShaderNodeMix')
    m1.data_type, m1.blend_type = 'RGBA', 'MULTIPLY'
    m1.inputs[0].default_value = 1.0
    Lk.new(src if src else base.outputs[0], m1.inputs[6])
    Lk.new(grime.outputs['Result'], m1.inputs[7])
    m2 = N.new('ShaderNodeMix')
    m2.data_type, m2.blend_type = 'RGBA', 'MULTIPLY'
    m2.inputs[0].default_value = 1.0
    Lk.new(m1.outputs[2], m2.inputs[6])
    Lk.new(grain.outputs['Result'], m2.inputs[7])
    Lk.new(m2.outputs[2], bc)
    r = P.inputs['Roughness']
    if not r.is_linked:
        rr = N.new('ShaderNodeMapRange')
        v = r.default_value
        rr.inputs['From Min'].default_value, rr.inputs['From Max'].default_value = 0.2, 0.8
        rr.inputs['To Min'].default_value, rr.inputs['To Max'].default_value = max(0.05, v - 0.12), min(1.0, v + 0.1)
        Lk.new(noi.outputs['Fac'], rr.inputs['Value'])
        Lk.new(rr.outputs['Result'], r)
    if not P.inputs['Normal'].is_linked:
        bv = N.new('ShaderNodeBevel')
        bv.samples = 6
        bv.inputs['Radius'].default_value = 0.007
        Lk.new(bv.outputs['Normal'], P.inputs['Normal'])
    # glow keeps its job but never blooms an icon white
    try:
        es = P.inputs['Emission Strength']
        if es.default_value > 0:
            es.default_value = min(es.default_value, 1.6)
    except KeyError:
        pass


def _mesh_objs(bpy, objs):
    return [o for o in objs if o.type == 'MESH']


def place(bpy, cam, objs, pitch, fill=0.86):
    """scale the model into a unit box at the origin and fit the orthographic camera, pitched down by `pitch`"""
    from mathutils import Vector, Matrix
    import math
    meshes = _mesh_objs(bpy, objs)
    bpy.context.view_layer.update()
    pts = []
    for o in meshes:
        M = o.matrix_world
        vs = o.data.vertices
        st = max(1, len(vs) // 6000)
        for i in range(0, len(vs), st):
            pts.append(M @ vs[i].co)
    if not pts:
        return False
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c, s = (lo + hi) / 2, max((hi - lo)[:]) or 1.0
    root = bpy.data.objects.new('root', None)
    bpy.context.scene.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
    root.matrix_world = Matrix.Scale(1.0 / s, 4) @ Matrix.Translation(-c)
    bpy.context.view_layer.update()
    pts = [(Matrix.Scale(1.0 / s, 4) @ Matrix.Translation(-c)) @ p for p in pts]
    # camera: in front (-Y), raised by pitch, looking at the origin
    d = 6.0
    cam.location = (0, -math.cos(pitch) * d, math.sin(pitch) * d)
    cam.rotation_euler = (math.pi / 2 - pitch, 0, 0)
    bpy.context.view_layer.update()
    inv = cam.matrix_world.inverted()
    cs = [inv @ p for p in pts]
    x0, x1 = min(p.x for p in cs), max(p.x for p in cs)
    y0, y1 = min(p.y for p in cs), max(p.y for p in cs)
    cam.data.ortho_scale = max(x1 - x0, y1 - y0) / fill
    cam.data.shift_x = (x0 + x1) / 2 / cam.data.ortho_scale
    cam.data.shift_y = (y0 + y1) / 2 / cam.data.ortho_scale
    cam.data.clip_start, cam.data.clip_end = 0.01, 20
    return True


def clear(bpy):
    for o in list(bpy.context.scene.objects):
        if o.type not in ('CAMERA', 'LIGHT'):
            bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for b in list(coll):
            if b.users == 0:
                coll.remove(b)


def render_glb(bpy, sc, cam, path, pitch, out_png, smooth_tex=True, build=None):
    """render one subject (a .glb file, or a `build(bpy)` callback returning its objects) to a 256 px RGBA png"""
    clear(bpy)
    before = set(bpy.context.scene.objects)
    if build:
        build(bpy)
    else:
        bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.context.scene.objects if o not in before]
    for o in _mesh_objs(bpy, objs):
        for sl in o.material_slots:
            finish_material(bpy, sl.material, smooth_tex)
    if not place(bpy, cam, objs, pitch):
        return False
    sc.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    return True


def finish(png, size, ink=None):
    """the 256 px render as a `size` px icon: a black ink outline about 1.6 final px wide grown from the silhouette,
    then a box shrink (premultiplied) and a light unsharp mask"""
    from PIL import ImageFilter
    im = np.asarray(Image.open(png).convert('RGBA')).astype(np.float64) / 255.0
    k = im.shape[0] / size
    r = max(1.0, (ink or 1.6) * k / 2 + 0.5)
    a = im[..., 3]
    # grow the silhouette by r px (a disc), soft-edged
    A = Image.fromarray((a * 255).astype(np.uint8))
    grown = A.filter(ImageFilter.MaxFilter(int(2 * round(r) + 1)))
    grown = np.asarray(grown.filter(ImageFilter.GaussianBlur(max(0.6, k * 0.35)))).astype(np.float64) / 255.0
    grown = np.maximum(grown, a)
    rgb = im[..., :3] * a[..., None]                       # premultiplied, over black ink
    out_a = a + grown * (1 - a)
    pre = np.dstack([rgb, out_a])
    P = Image.fromarray((np.clip(pre, 0, 1) * 255).astype(np.uint8), 'RGBA')
    P = P.resize((size, size), Image.BOX)
    P = P.filter(ImageFilter.UnsharpMask(radius=0.8, percent=45, threshold=1))
    q = np.asarray(P).astype(np.float64)
    al = q[..., 3:4] / 255.0
    rgbs = np.where(al > 0.004, q[..., :3] / np.maximum(al, 1e-3), 0)
    return np.dstack([np.clip(rgbs, 0, 255), q[..., 3]]).astype(np.uint8)


def render_all(keys=None, force=False, smooth_tex=True):
    """render every exported subject (and every built one, models.py) that has no raw frame yet (or all, force)"""
    import time
    import models
    bpy = _bpy()
    meta = json.load(open(os.path.join(R3D, 'subjects.json'))) if os.path.exists(os.path.join(R3D, 'subjects.json')) else {}
    raw = os.path.join(R3D, 'raw')
    os.makedirs(raw, exist_ok=True)
    todo = {}
    for k, m in meta.items():
        todo[k] = (os.path.join(R3D, 'src', k.replace(':', '_') + '.glb'), (m.get('pose') or {}).get('pitch', 0.5), None)
    for k, (fn, pitch) in models.BUILT.items():
        todo[k] = (None, pitch, fn)                   # a Blender-built model wins over an export of the same key
    if keys:
        todo = {k: v for k, v in todo.items() if any(k.startswith(o) for o in keys)}
    sc, cam = scene_setup(bpy)
    done = []
    for k, (path, pitch, fn) in sorted(todo.items()):
        out = os.path.join(raw, k.replace(':', '_') + '.png')
        if os.path.exists(out) and not force:
            continue
        t = time.time()
        try:
            ok = render_glb(bpy, sc, cam, path, pitch, out, smooth_tex, build=fn)
        except Exception as e:                      # one bad model never stops the batch
            print('  ! %s: %s' % (k, e))
            ok = False
        if ok:
            done.append(k)
            print('  rendered %s (%.1fs)' % (k, time.time() - t), flush=True)
    return done
