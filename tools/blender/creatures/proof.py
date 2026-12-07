"""Proof renders of built creatures: colourise the zone/tone map with the species' bestiary colours (as the runtime
does) and render the skinned mesh in its rest pose with Cycles.

    tools/blender/.venv/bin/python tools/blender/creatures/proof.py stiltwool [out.png] [--views 3q,side,face] [--size 420]
"""
from __future__ import annotations

import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..'))

import numpy as np  # noqa: E402

import make  # noqa: E402
NIGHT = False
POSE = None
OPTS = set()
import paint as PAINT  # noqa: E402
from tex import RAMPS  # noqa: E402


def bestiary_colors(name):
    src = open(os.path.join(make.REPO, 'src', 'life', 'bestiary.ts'), encoding='utf8').read()
    i = src.find("id: '%s'" % name)
    if i < 0:
        return {}
    j = src.find('colors:', i)
    blk = src[j:src.find('}', j)]
    out = {}
    for m in re.finditer(r"(\w+): \['(\w+)', (\d+)\]", blk):
        out[m.group(1)] = (m.group(2), int(m.group(3)))
    return out


def colourise(img, name, zones, sp=None):
    cols = bestiary_colors(name) or dict(getattr(sp, 'PROOF', {}))
    Z = PAINT.ZONES
    table = {}
    for zn, zid in Z.items():
        if zn in ('base', 'belly', 'pattern', 'accent'):
            rp = cols.get(zn)
        elif zn == 'iris':
            rp = cols.get('eye')
        else:
            rp = zones.get(zn)
        if rp:
            table[zid] = ([((c >> 16) & 255, (c >> 8) & 255, c & 255) for c in RAMPS[rp[0]]], rp[1])
    rgb = PAINT.preview(img, table)
    return rgb


def _qm(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def pose_lbs(P, J, Wt, K, local, scale=None):
    """skin the mesh with local bone rotations {bone name: (x, y, z, w)} (identity rest rotations, joints at rest)"""
    n = len(K.names)
    Rw = [np.eye(3)] * n
    pw = [None] * n
    for b in range(n):
        Rl = _qm(local[K.names[b]]) if K.names[b] in local else np.eye(3)
        Rl = Rl * (scale or {}).get(K.names[b], 1.0)
        pa = K.parent[b]
        if pa < 0:
            Rw[b], pw[b] = Rl, K.pos[b]
        else:
            Rw[b] = Rw[pa] @ Rl
            pw[b] = pw[pa] + Rw[pa] @ (K.pos[b] - K.pos[pa])
    out = np.zeros_like(P)
    for c in range(4):
        b = J[:, c].astype(int)
        w = Wt[:, c][:, None]
        R = np.stack([Rw[i] for i in b])
        q = P - np.stack([K.pos[i] for i in b])
        out += w * (np.stack([pw[i] for i in b]) + np.einsum('nij,nj->ni', R, q))
    return out


def render(name, out, views, size):
    import bpy
    import look
    import importlib
    sp = importlib.import_module('species.' + name)
    rec, img, (P, N, UV, tris, J, Wt, names, K) = make.build(name)
    if POSE == 'fold' and rec.get('wingFold'):
        P = pose_lbs(P, J, Wt, K, rec['wingFold'], rec.get('wingFoldScale'))
    rgb = colourise(img, name, getattr(sp, 'ZONE_COLORS', {}), sp)
    # optional parts: draw only the options named (--opts id,id; default none of them)
    opts, vopt = make.LAST_OPT
    if vopt is not None and len(opts):
        keep = {i + 1 for i, o in enumerate(opts) if o['id'] in OPTS}
        ok = np.array([True] + [i in keep for i in range(1, 256)])
        tv = np.array(tris).reshape(-1, 3)
        n0 = len(vopt)
        vo = np.zeros(len(P), dtype=np.int64)
        vo[:n0] = vopt
        tris = [tuple(t) for t in tv[ok[vo[tv]].all(axis=1)]]
    from PIL import Image
    tpath = out + '.tex.png'
    Image.fromarray(rgb).save(tpath)
    Image.fromarray(rgb).resize((rgb.shape[1] * 2, rgb.shape[0] * 2), Image.NEAREST).save(out.replace('.png', '_tex.png'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in look.g2b(P)], [], [tuple(t) for t in tris])
    me.validate()
    uvl = me.uv_layers.new(name='uv')
    for poly in me.polygons:
        poly.use_smooth = True
        for li, vi in zip(poly.loop_indices, poly.vertices):
            uvl.data[li].uv = (UV[vi][0], 1 - UV[vi][1])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('skin')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = bpy.data.images.load(tpath)
    tn.interpolation = 'Closest'
    nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
    # the runtime's material codes: the cornea glassy, wet noses moist, the hide matte; glow marks emit (night)
    z = img[..., 0] & 31
    gl = (img[..., 0] >> 5).astype(np.float32)
    Z = PAINT.ZONES
    rough = np.full(z.shape, 0.85, dtype=np.float32)
    rough[np.isin(z, [Z['iris'], Z['pupil'], Z['sclera']])] = 0.04
    rough[z == Z['nose']] = 0.3
    from PIL import Image as _I
    rgba = np.zeros(z.shape + (4,), dtype=np.uint8)
    rgba[..., 0] = (rough * 255).astype(np.uint8)
    rgba[..., 1] = np.clip(gl / 4.0 * 255, 0, 255).astype(np.uint8)
    rgba[..., 3] = 255
    rpath = out + '.rough.png'
    _I.fromarray(rgba).save(rpath)
    rn = nt.nodes.new('ShaderNodeTexImage')
    rn.image = bpy.data.images.load(rpath)
    rn.image.colorspace_settings.name = 'Non-Color'
    rn.interpolation = 'Closest'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(rn.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Red'], bsdf.inputs['Roughness'])
    if NIGHT:
        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = 3.0
        nt.links.new(sep.outputs['Green'], mul.inputs[0])
        nt.links.new(tn.outputs['Color'], bsdf.inputs['Emission Color'])
        nt.links.new(mul.outputs['Value'], bsdf.inputs['Emission Strength'])
    ob.data.materials.append(m)
    lo, hi = P.min(axis=0), P.max(axis=0)
    sc, co = look.scene_setup(lo, hi)
    if NIGHT:
        sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.06
        for o in bpy.data.objects:
            if o.type == 'LIGHT':
                o.data.energy *= 0.08
    hd = K.pos[K.names.index('head')]
    ey = K.pos[K.names.index('eye1')]
    ft = K.pos[K.names.index('foot01' if 'foot01' in K.names else 'foot11')]
    look.render_views(sc, co, lo, hi, views, size, out, focus=dict(close=hd, face=hd, eye=ey, eyef=ey, foot=ft))
    os.remove(tpath)
    os.remove(rpath)


if __name__ == '__main__':
    a = sys.argv[1:]
    name = a[0]
    out = a[1] if len(a) > 1 and not a[1].startswith('--') else os.path.join(HERE, '..', 'out', 'cr_%s_proof.png' % name)
    views = a[a.index('--views') + 1].split(',') if '--views' in a else ['3q', 'side', 'face']
    size = int(a[a.index('--size') + 1]) if '--size' in a else 420
    NIGHT = '--night' in a
    POSE = a[a.index('--pose') + 1] if '--pose' in a else None
    OPTS = set(a[a.index('--opts') + 1].split(',')) if '--opts' in a else set()
    render(name, out, views, size)
