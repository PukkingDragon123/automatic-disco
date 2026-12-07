"""Preview a fitted species without exporting it: tools/blender/.venv/bin/python tools/blender/creatures/look.py
<species> [out.png] [--views 3q,side,front,close,top] [--size 360] [--sdf]

Builds the anatomy, fits the template, makes a Blender mesh (flat clay, the eyeballs as dark glossy spheres) and
renders a contact sheet with Cycles. --sdf also renders the raw anatomy (marching cubes of the SDF) for comparison.
"""
from __future__ import annotations

import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402

VIEWS = {'3q': (35, 14, 1.0), 'side': (90, 6, 1.0), 'front': (0, 10, 1.0), 'back': (180, 20, 1.0), 'close': (55, 8, 0.38),
         'top': (90, 75, 1.0), 'rts': (40, 50, 2.6), 'under': (70, -25, 1.0), 'face': (20, 5, 0.28), 'eye': (70, 4, 0.07), 'eyef': (25, 4, 0.1), 'foot': (60, 10, 0.12)}


def g2b(P):
    """game (x, y up, z fwd) -> blender (x, -z, y)"""
    P = np.asarray(P)
    return np.stack([P[..., 0], -P[..., 2], P[..., 1]], axis=-1)


def mesh_obj(name, P, faces, mat, smooth=True):
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in g2b(P)], [], [tuple(f) for f in faces])
    me.validate()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


def material(name, rgb, rough=0.7, spec=0.3):
    import bpy
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def scene_setup(lo, hi):
    import bpy
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.001))
    fl = bpy.context.active_object
    fl.data.materials.append(material('floor', (0.30, 0.29, 0.27), 0.95))
    world = bpy.data.worlds.new('w')
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.5, 0.56, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.4
    sun.angle = math.radians(3)
    so = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(45), math.radians(12), math.radians(-40))
    cam = bpy.data.cameras.new('cam')
    cam.lens = 50
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 16
    sc.cycles.use_denoising = False
    sc.view_settings.view_transform = 'Standard'
    return sc, co


def render_views(sc, co, lo, hi, views, size, out, focus=None):
    import bpy
    from mathutils import Vector
    from PIL import Image
    lo, hi = Vector(g2b(lo)), Vector(g2b(hi))
    lo, hi = Vector(map(min, lo, hi)), Vector(map(max, lo, hi))
    c = (lo + hi) / 2
    r = max((hi - lo).length / 2, 0.2)
    sc.render.resolution_x = sc.render.resolution_y = size
    tiles = []
    for v in views:
        az, el, k = VIEWS[v]
        d = r * 3.2 * k
        tgt = c
        if isinstance(focus, dict) and v in focus:
            tgt = Vector(g2b(focus[v]))
        elif v in ('close', 'face') and focus is not None and not isinstance(focus, dict):
            tgt = Vector(g2b(focus))
        a, e = math.radians(az), math.radians(el)
        co.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
        co.rotation_euler = (tgt - co.location).normalized().to_track_quat('-Z', 'Y').to_euler()
        path = out + '.tile.png'
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        tiles.append(Image.open(path).convert('RGB'))
        os.remove(path)
    sheet = Image.new('RGB', (size * len(tiles), size))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i * size, 0))
    sheet.save(out)
    print('wrote', out)


def sdf_mesh(B, lo, hi, res=0.012):
    """marching cubes of the anatomy (for comparing the fit with what it was fitted to)"""
    from skimage import measure  # noqa
    xs = np.arange(lo[0], hi[0], res)
    ys = np.arange(lo[1], hi[1], res)
    zs = np.arange(lo[2], hi[2], res)
    G = np.stack(np.meshgrid(xs, ys, zs, indexing='ij'), -1).reshape(-1, 3)
    d = B.S.eval(G).reshape(len(xs), len(ys), len(zs))
    v, f, _, _ = measure.marching_cubes(d, 0.0, spacing=(res, res, res))
    return v + lo, f


def main():
    args = sys.argv[1:]
    name = args[0]
    out = args[1] if len(args) > 1 and not args[1].startswith('--') else os.path.join(HERE, '..', 'out', 'cr_%s_look.png' % name)
    views = ['3q', 'side', 'front', 'close']
    size = 360
    if '--views' in args:
        views = args[args.index('--views') + 1].split(',')
    if '--size' in args:
        size = int(args[args.index('--size') + 1])
    import species
    import fit as F
    t0 = time.time()
    B = species.get(name)()
    fitter = F.Fit(B)
    P = fitter.run()
    print('fit %.1fs' % (time.time() - t0), 'nan', int(np.isnan(P).sum()))
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    clay = material('clay', (0.62, 0.55, 0.47), 0.8)
    mesh_obj('body', P, fitter.T.faces, clay)
    e = B.marks['eye']
    eyem = material('eye', (0.03, 0.02, 0.015), 0.08)
    for s in (1, -1):
        c = e['c'].copy()
        c[0] *= s
        bpy.ops.mesh.primitive_uv_sphere_add(radius=e['r'], location=tuple(g2b(c)), segments=16, ring_count=10)
        bpy.context.active_object.data.materials.append(eyem)
        bpy.ops.object.shade_smooth()
    lo, hi = P.min(axis=0), P.max(axis=0)
    sc, co = scene_setup(lo, hi)
    render_views(sc, co, lo, hi, views, size, out, focus=B.marks['head']['A'](0.45))
    np.save(out + '.npy', P)


if __name__ == '__main__':
    main()
