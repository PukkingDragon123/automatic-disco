"""MERIDIAN's composed art from the game's own models (V9 4.1: low poly, pixel textures, black ink outlines):

    tools/blender/.venv/bin/python tools/blender/space_art.py [win] [lose] [icon]

  win   public/space/art/win.png   640 x 360: the fleet outbound past the rock, a station's lamps beyond
  lose  public/space/art/lose.png  640 x 360: the lander on the cold crust, one red lamp still burning
  icon  public/space/icon-{32,64,128,256}.png, electron/space/icon.png (256) and icon.ico: the rock and a cutter

Each frame renders in Cycles at half size with nearest-filtered textures and Freestyle ink (1 px, black), then is
scaled up 2x without smoothing, so the texels and the outline read as pixels at the size the game shows them.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
MODELS = os.path.join(REPO, 'public', 'models', 'v9', 'space')


def reset(w, h, transparent=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 48
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.film_transparent = transparent
    sc.view_settings.view_transform = 'Standard'
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 1.0
    vl = sc.view_layers[0]
    ls = vl.freestyle_settings.linesets[0] if vl.freestyle_settings.linesets else vl.freestyle_settings.linesets.new('ink')
    ls.select_by_visibility = True
    ls.select_silhouette = ls.select_border = True
    ls.select_crease = False
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new('ink')
    ls.linestyle.color = (0, 0, 0)
    ls.linestyle.thickness = 1.0
    world = bpy.data.worlds.new('space')
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes['Background']
    bg.inputs[0].default_value = (0.004, 0.005, 0.01, 1)
    bg.inputs[1].default_value = 1.0
    return sc


def model(name, loc, size, rot=(0, 0, 0)):
    """import a game model, scaled so its longest side is `size`, centred on `loc`"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
        if o.type == 'MESH':
            for m in o.data.materials:
                if m and m.use_nodes:
                    for n in m.node_tree.nodes:
                        if n.type == 'TEX_IMAGE':
                            n.interpolation = 'Closest'
    bpy.context.view_layer.update()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in new:
        if o.type != 'MESH':
            continue
        for v in o.bound_box:
            p = o.matrix_world @ Vector(v)
            lo, hi = Vector(map(min, lo, p)), Vector(map(max, hi, p))
    c = (lo + hi) / 2
    k = size / max((hi - lo).x, (hi - lo).y, (hi - lo).z, 1e-3)
    for o in new:
        if o.parent is root:
            o.location = (o.location - c)
    root.scale = (k, k, k)
    root.rotation_euler = Euler([math.radians(a) for a in rot])
    root.location = loc
    return root


def light(kind, loc, energy, color, rot=None, size=0.0):
    d = bpy.data.lights.new(kind, kind)
    d.energy = energy
    d.color = color
    if kind != 'SUN':
        d.shadow_soft_size = size
    o = bpy.data.objects.new(kind, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    if rot:
        o.rotation_euler = Euler([math.radians(a) for a in rot])
    return o


def camera(loc, target, lens=40):
    cam = bpy.data.cameras.new('cam')
    cam.lens = lens
    co = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(co)
    co.location = loc
    co.rotation_euler = (Vector(target) - Vector(loc)).normalized().to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = co
    return co


def stars(n, r, seed, tint=(1, 1, 1)):
    """a shell of small emissive points (the ink skips them: they are lines' worth of pixels already)"""
    rnd = random.Random(seed)
    m = bpy.data.materials.new('star')
    m.use_nodes = True
    nt = m.node_tree
    for nd in list(nt.nodes):
        nt.nodes.remove(nd)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs[0].default_value = (*tint, 1)
    em.inputs[1].default_value = 6.0
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], out.inputs[0])
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    proto = bpy.context.active_object
    proto.data.materials.append(m)
    for i in range(n):
        th, ph = rnd.uniform(0, math.tau), math.acos(rnd.uniform(-1, 1))
        o = proto.copy()
        bpy.context.scene.collection.objects.link(o)
        o.location = (r * math.sin(ph) * math.cos(th), r * math.sin(ph) * math.sin(th), r * math.cos(ph))
        o.scale = (1, 1, 1) if rnd.random() < 0.85 else (2, 2, 2)
        o.visible_shadow = False
    proto.hide_render = True


def save(sc, path, scale=2):
    from PIL import Image
    tmp = path + '.tmp.png'
    sc.render.filepath = tmp
    bpy.ops.render.render(write_still=True)
    im = Image.open(tmp).convert('RGBA')
    if scale != 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    os.remove(tmp)
    print('wrote', os.path.relpath(path, REPO), im.size)
    return im


def frame(cam_loc, target, lens, aspect):
    """a point on screen (u, v in -1..1, left to right, bottom to top) at `dist` from the camera, and the camera's
    forward heading in degrees (for turning a ship's nose along it: our models' noses point to Blender -y)"""
    f = (Vector(target) - Vector(cam_loc)).normalized()
    r = f.cross(Vector((0, 0, 1))).normalized()
    up = r.cross(f)
    tx = 18 / lens
    ty = tx / aspect

    def at(u, v, dist):
        return tuple(Vector(cam_loc) + (f + r * (u * tx) + up * (v * ty)) * dist)
    return at, math.degrees(math.atan2(f.y, f.x)) + 90


def win():
    sc = reset(320, 180)
    stars(260, 900, 7)
    cam, tgt, lens = (0, 0, 0), (40, 100, 6), 34
    at, head = frame(cam, tgt, lens, 320 / 180)
    model('asteroid', at(-0.72, -0.95, 120), 120, (8, 0, 30))
    model('station', at(0.62, 0.42, 190), 34, (0, 0, -20))
    # the fleet outbound, engines to the camera, noses on the station
    model('ship_frigate', at(-0.08, -0.22, 34), 13, (6, 0, head - 14))
    model('ship_cutter', at(0.3, 0.06, 46), 8, (8, 0, head - 22))
    model('ship_hauler', at(-0.42, 0.12, 52), 10, (4, 0, head - 10))
    light('SUN', (0, 0, 0), 3.6, (1, 0.9, 0.78), rot=(60, 0, 200))
    light('SUN', (0, 0, 0), 1.1, (0.45, 0.7, 1), rot=(70, 0, -40))
    light('POINT', at(0.62, 0.42, 180), 12000, (0.4, 1, 0.9), size=4)
    camera(cam, tgt, lens=lens)
    save(sc, os.path.join(REPO, 'public', 'space', 'art', 'win.png'))


def lose():
    sc = reset(320, 180)
    stars(160, 900, 13, tint=(0.7, 0.8, 1))
    model('asteroid', (0, 30, -58), 150, (4, 0, 70))
    model('pod', (-6, 0, 6), 16, (0, 0, 30))
    model('debris', (14, -10, 2), 7, (0, 0, 80))
    model('solar', (-22, 8, 4), 9, (0, 12, 10))
    model('lamp_post', (6, -4, 3), 6, (0, 0, 0))
    light('SUN', (0, 0, 0), 0.7, (0.55, 0.68, 1), rot=(62, 0, -110))
    light('POINT', (7, -6, 9), 2600, (1, 0.12, 0.06), size=0.4)
    camera((-26, -52, 22), (0, 4, 2), lens=38)
    save(sc, os.path.join(REPO, 'public', 'space', 'art', 'lose.png'))


def icon():
    from PIL import Image, ImageDraw
    outs = {}
    for px in (32, 64):
        sc = reset(px, px, transparent=True)
        sc.cycles.samples = 64
        model('asteroid', (-6, 30, -8), 30, (10, 0, 30))
        model('ship_cutter', (0, -6, 2), 30, (18, -10, 235))
        light('SUN', (0, 0, 0), 3.8, (1, 0.9, 0.76), rot=(50, 0, 130))
        light('SUN', (0, 0, 0), 1.2, (0.4, 0.75, 1), rot=(70, 0, -70))
        camera((0, -46, 8), (0, 0, 0), lens=50)
        outs[px] = save(sc, os.path.join(HERE, 'out', f'icon_raw_{px}.png'), scale=1)

    def badge(im):
        n = im.width
        bg = Image.new('RGBA', (n, n), (0, 0, 0, 0))
        d = ImageDraw.Draw(bg)
        d.ellipse((0, 0, n - 1, n - 1), fill=(0, 0, 0, 255))
        d.ellipse((1, 1, n - 2, n - 2), fill=(14, 20, 30, 255))
        d.ellipse((max(2, n // 16), max(2, n // 16), n - 1 - max(2, n // 16), n - 1 - max(2, n // 16)), outline=(98, 232, 216, 255))
        bg.alpha_composite(im)
        return bg
    sizes = {32: badge(outs[32]), 64: badge(outs[64])}
    sizes[128] = sizes[64].resize((128, 128), Image.NEAREST)
    sizes[256] = sizes[64].resize((256, 256), Image.NEAREST)
    d = os.path.join(REPO, 'public', 'space')
    for n, im in sizes.items():
        im.save(os.path.join(d, f'icon-{n}.png'))
    sizes[256].save(os.path.join(REPO, 'electron', 'space', 'icon.png'))
    sizes[256].save(os.path.join(REPO, 'electron', 'space', 'icon.ico'), sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print('wrote icons', sorted(sizes))


if __name__ == '__main__':
    todo = [a for a in sys.argv[1:] if not a.startswith('-')] or ['win', 'lose', 'icon']
    for t in todo:
        {'win': win, 'lose': lose, 'icon': icon}[t]()
