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


def colourise(img, name, zones):
    cols = bestiary_colors(name)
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


def render(name, out, views, size):
    import bpy
    import look
    import importlib
    sp = importlib.import_module('species.' + name)
    rec, img, (P, N, UV, tris, J, Wt, names, K) = make.build(name)
    rgb = colourise(img, name, getattr(sp, 'ZONE_COLORS', {}))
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
    bsdf.inputs['Roughness'].default_value = 0.85
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = bpy.data.images.load(tpath)
    tn.interpolation = 'Closest'
    nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
    ob.data.materials.append(m)
    lo, hi = P.min(axis=0), P.max(axis=0)
    sc, co = look.scene_setup(lo, hi)
    hd = K.pos[K.names.index('head')]
    ey = K.pos[K.names.index('eye1')]
    ft = K.pos[K.names.index('foot01')]
    look.render_views(sc, co, lo, hi, views, size, out, focus=dict(close=hd, face=hd, eye=ey, eyef=ey, foot=ft))
    os.remove(tpath)


if __name__ == '__main__':
    a = sys.argv[1:]
    name = a[0]
    out = a[1] if len(a) > 1 and not a[1].startswith('--') else os.path.join(HERE, '..', 'out', 'cr_%s_proof.png' % name)
    views = a[a.index('--views') + 1].split(',') if '--views' in a else ['3q', 'side', 'face']
    size = int(a[a.index('--size') + 1]) if '--size' in a else 420
    render(name, out, views, size)
