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
