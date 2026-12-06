"""Render built v9 models to PNG contact sheets (Cycles, CPU) to judge them without the game:

    tools/blender/.venv/bin/python tools/blender/preview.py smelter assembler [--size 360] [--views 3q,front,top,close]

Writes tools/blender/out/<name>_preview.png (one tile per view: three-quarter, front, back three-quarter, and a
close look at the upper half) with a neutral grey floor, a warm key and a cool fill. Textures render with nearest
filtering, as in the game. Close views show the texels; judge the silhouette from the wide ones.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
OUTD = os.path.join(HERE, 'out')
VIEWS = {'3q': (35, 22, 1.0), 'front': (0, 12, 1.0), 'back': (200, 25, 1.0), 'close': (25, 15, 0.55), 'top': (30, 60, 1.0), 'play': (45, 52, 2.4)}


def render(name, size=360, views=('3q', 'front', 'back', 'close')):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'public', 'models', 'v9', name + '.glb'))
    obs = [o for o in sc.objects if o.type == 'MESH']
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in obs:
        for v in o.bound_box:
            w = o.matrix_world @ Vector(v)
            lo, hi = Vector(map(min, lo, w)), Vector(map(max, hi, w))
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE':
                        n.interpolation = 'Closest'
    # the glTF importer turns our Y-up file Z-up, so the model stands on z = 0 here
    c = (lo + hi) / 2
    r = max((hi - lo).length / 2, 0.3)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(c.x, c.y, lo.z - 0.002))
    fl = sc.objects[-1] if False else bpy.context.active_object
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.32, 0.31, 0.29, 1)
    fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    fl.data.materials.append(fm)
    world = bpy.data.worlds.new('w')
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.48, 0.55, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.2
    sun.color = (1, 0.93, 0.84)
    so = bpy.data.objects.new('sun', sun)
    sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
    cam = bpy.data.cameras.new('cam')
    cam.lens = 50
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = False
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'
    from PIL import Image
    tiles = []
    for v in views:
        az, el, k = VIEWS[v]
        d = r * 3.1 * k
        tgt = c if v != 'close' else Vector((c.x, c.y, lo.z + (hi.z - lo.z) * 0.62))
        a, e = math.radians(az), math.radians(el)
        # game +z (front) is Blender -y after import
        co.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
        dirv = (tgt - co.location).normalized()
        co.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
        path = os.path.join(OUTD, '_tile.png')
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        tiles.append(Image.open(path).convert('RGB'))
    sheet = Image.new('RGB', (size * len(tiles), size))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i * size, 0))
    out = os.path.join(OUTD, name + '_preview.png')
    sheet.save(out)
    print('wrote', out)


if __name__ == '__main__':
    args = sys.argv[1:]
    size, views = 360, ('3q', 'front', 'back', 'close')
    if '--size' in args:
        i = args.index('--size'); size = int(args[i + 1]); del args[i:i + 2]
    if '--views' in args:
        i = args.index('--views'); views = tuple(args[i + 1].split(',')); del args[i:i + 2]
    os.makedirs(OUTD, exist_ok=True)
    for n in args:
        render(n, size, views)
