"""Poster subjects, rendered in Blender (bpy): the real game models, flat toon data and Freestyle outlines.

    tools/blender/.venv/bin/python tools/posters/render.py [shot ...] [--probe]

For each SHOT it renders two 1024 px PNGs into tools/posters/out/render/:
  <shot>_data.png   R = the surface's albedo lightness (the model's own texture), G = the light (half-Lambert N.L from
                    a key light fixed to the camera), B = the part class (40 skin / 120 metal / 200 accent), A = cover
  <shot>_lines.png  the Freestyle outlines (silhouette, border, crease, contour) in black on transparent
compose.py turns those into 3-4 flat inks. Nothing is painted: the toon bands come from the light term, the shapes
from the models. --probe renders four small lit views of each subject instead (to choose cameras).

Subjects: the cyber eagle (Quaternius' CC0 Eagle with the game's cy_* implant models bolted on), the Fourhand (the
knuckler creature with two gripper arms), the Dungbull (the mossback) and Unit 07 (the crashed pod).
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out', 'render')
CY = os.path.join(REPO, 'src', 'ui', 'assets', 'cyber')
CRE = os.path.join(REPO, 'public', 'models', 'v9', 'creatures')
SKIN, METAL, ACCENT = 40, 120, 200


# ------------------------------------------------------------------ scene building
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def imported(fn):
    before = set(bpy.data.objects)
    fn()
    return [o for o in bpy.data.objects if o not in before]


# the creature models' texture is a zone / tone paint map (src/life/anatomy/real/types.ts: R = zone | glow << 5,
# G = 128 + 16 * tone); the game colours it per design. A poster wants lightness: each zone's own value, the tone on it.
ZONE_L = [0.5, 0.46, 0.74, 0.28, 0.3, 0.56, 0.8, 0.4, 0.03, 0.92, 0.18, 0.94, 0.24, 0.1, 0.16, 0.22, 0.66, 0.8, 0.1]


def paint_to_lightness(img):
    import numpy as np
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    zone = (np.round(a[..., 0] * 255).astype(int) & 31)
    tone = (np.round(a[..., 1] * 255) - 128) / 16.0
    lut = np.array(ZONE_L + [0.5] * (32 - len(ZONE_L)), dtype=np.float32)
    lv = np.clip(lut[zone] + tone * 0.05, 0, 1)
    out = bpy.data.images.new(img.name + '_L', w, h, alpha=True)
    out.colorspace_settings.name = 'Non-Color'
    px = np.stack([lv, lv, lv, np.ones_like(lv)], -1)
    out.pixels[:] = px.ravel()
    return out


def load(path, cls=SKIN, lum=None):
    """import a model; tag its meshes with a part class (and a fixed lightness per material name, for untextured ones)"""
    if path.endswith('.obj'):
        objs = imported(lambda: bpy.ops.wm.obj_import(filepath=path))
    else:
        objs = imported(lambda: bpy.ops.import_scene.gltf(filepath=path))
    for o in [o for o in objs if o.type == 'MESH' and o.name.startswith('Icosphere')]:
        objs.remove(o)
        bpy.data.objects.remove(o)
    if '/creatures/' in path:
        for o in objs:
            if o.type == 'MESH':
                for m in o.data.materials:
                    for n in (m.node_tree.nodes if m and m.use_nodes else []):
                        if n.type == 'TEX_IMAGE' and n.image and not n.image.name.endswith('_L'):
                            n.image = paint_to_lightness(n.image)
    for o in objs:
        o['cls'] = cls
        if lum:
            o['lum'] = lum
    root = bpy.data.objects.new('root_' + os.path.basename(path), None)
    bpy.context.scene.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
    return root, objs


def bounds(objs):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    bpy.context.view_layer.update()
    for o in objs:
        if o.type != 'MESH':
            continue
        for v in o.bound_box:
            w = o.matrix_world @ Vector(v)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


# ------------------------------------------------------------------ the subjects
def eagle(action='Flying', frame=8):
    """the CC0 eagle from its .blend (rigged, with its Flying and Idle actions), posed at an action frame"""
    lum = {'Head': 0.95, 'Wings': 0.2, 'Beak': 0.5, 'Claws': 0.5}
    with bpy.data.libraries.load(os.path.join(HERE, 'src', 'quaternius', 'Eagle.blend')) as (src, dst):
        dst.objects = list(src.objects)
        dst.actions = list(src.actions)
    objs = [o for o in dst.objects if o]
    for o in objs:
        bpy.context.scene.collection.objects.link(o)
        o['cls'] = SKIN
        if o.type == 'MESH':
            o['lum'] = lum
            for m in o.data.materials:
                if m and m.name.split('.')[0] in ('Beak', 'Claws'):
                    m['cls'] = ACCENT
        if o.type == 'ARMATURE':
            o.animation_data_create()
            o.animation_data.action = bpy.data.actions[action]
            try:
                o.animation_data.action_slot = o.animation_data.action.slots[0]
            except (AttributeError, IndexError):
                pass
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    return objs


def bone_frame(arm, name):
    """a posed bone's world frame: (head, tail, x axis, z axis (its up), length)"""
    pb = arm.pose.bones[name]
    m = arm.matrix_world @ pb.matrix
    h, tl = arm.matrix_world @ pb.head, arm.matrix_world @ pb.tail
    return h, tl, m.to_3x3().col[0].normalized(), m.to_3x3().col[2].normalized(), (tl - h).length


def mount(name, at, facing, up, scale, cls=METAL):
    """bolt a cy_* implant model on: its front (glTF +z, Blender -y) along `facing`, its top along `up`"""
    r, ob = load(os.path.join(CY, name + '.glb'), cls)
    f, u = facing.normalized(), up.normalized()
    x = f.cross(u).normalized()
    u = x.cross(f).normalized()
    m = Matrix((x, -f, u)).transposed()
    r.matrix_world = Matrix.Translation(at) @ m.to_4x4() @ Matrix.Scale(scale, 4)
    return ob


def posed_verts(o, material):
    """world positions of the posed (armature-evaluated) vertices of one material of a mesh"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    idx = [i for i, m in enumerate(me.materials) if m and m.name.split('.')[0] == material][0]
    vs = {v for p in me.polygons if p.material_index == idx for v in p.vertices}
    out = [o.matrix_world @ me.vertices[v].co for v in vs]
    ev.to_mesh_clear()
    return out


def mean(vs):
    return sum(vs, Vector()) / len(vs)


def on_top(o, p, up):
    """where a ray dropped along -up through p first meets the posed mesh: the surface on top of p"""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    tree = BVHTree.FromObject(o.evaluated_get(dg), dg)
    inv = o.matrix_world.inverted()
    hit = tree.ray_cast(inv @ (p + up * 100), (inv.to_3x3() @ -up).normalized())
    return o.matrix_world @ hit[0] if hit[0] is not None else p


def eagle_cyber(action='Flying', frame=1):
    """the cyber eagle: a visor across its eyes, a sensor mast on its crown, a power cell between its shoulders. The
    parts are fitted to the posed head: its forward is head centre to beak, its width sets the visor's."""
    objs = eagle(action, frame)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = next(o for o in objs if o.type == 'MESH')
    # the white material is the head and the tail, the yellow the beak and the feet: keep what is ahead of the neck
    h3, t3, _, bz, _ = bone_frame(arm, 'Bone.003')
    neck = arm.matrix_world @ arm.pose.bones['Bone.002'].head
    d = (t3 - h3).normalized()
    head = [v for v in posed_verts(body, 'Head') if (v - neck).dot(d) > 0]
    beak = [v for v in posed_verts(body, 'Beak') if (v - h3).dot(d) > 0]
    bc = mean(beak)
    c = mean(head)
    fwd = (bc - c).normalized()
    up = (bz - fwd * bz.dot(fwd)).normalized()
    up = up if up.z > 0 else -up  # the bone's own z may point down
    side = fwd.cross(up).normalized()
    width = max(v.dot(side) for v in head) - min(v.dot(side) for v in head)
    front = max(v.dot(fwd) for v in head) - c.dot(fwd)
    top = max(v.dot(up) for v in head) - c.dot(up)
    FOCUS['head'] = (c + fwd * front * 0.4, width)
    parts = []
    # the visor model wraps a head at its origin: its band is 16 wide, centred 0.8 forward and 8.6 up
    k = width * 1.08 / 16
    eye = c + fwd * front * 0.5 + up * top * 0.5
    parts += mount('cy_visor', eye - (fwd * 0.8 + up * 8.6) * k, fwd, up, k)
    # the sensor mast stands on the crown behind the visor (the model's base is 2.5 above its origin)
    ks = width * 0.42 / 9
    crown = on_top(body, c - fwd * front * 0.2, up)
    parts += mount('cy_sensor', crown - up * 2.2 * ks, fwd, up, ks)
    # the power cell sits on the back between the wings
    b1, b1t, _, bz1, ln1 = bone_frame(arm, 'Bone.001')
    bz1 = bz1 if bz1.z > 0 else -bz1
    back = on_top(body, (b1 + b1t) / 2, bz1)
    parts += mount('cy_power', back - bz1 * width * 0.05, fwd, bz1, width * 0.9 / 12)
    return objs + parts


def fourhand():
    """the Fourhand: the knuckler (it faces -y) with a gripper arm bolted under each shoulder"""
    root, objs = load(os.path.join(CRE, 'knuckler.glb'), SKIN)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    parts = []
    for side, bone in ((-1, 'leg0-1'), (1, 'leg01')):
        sh = arm.matrix_world @ arm.data.bones[bone].head_local
        at = sh + Vector((side * 0.1, 0.26, -0.22))
        parts += mount('cy_gripper', at, Vector((side * 0.3, -1, -0.5)), Vector((0, 0, 1)), 0.042)
    return objs + parts


def dungbull():
    root, objs = load(os.path.join(CRE, 'mossback.glb'), SKIN)
    return objs


def unit07():
    root, objs = load(os.path.join(REPO, 'public', 'models', 'colony', 'pod.glb'), METAL)
    return objs


SUBJECTS = {'eagle': eagle_cyber, 'eagle_up': lambda: eagle_cyber('Flying', 8), 'fourhand': fourhand, 'dungbull': dungbull,
            'unit07': unit07}

# shot -> (subject, azimuth deg, elevation deg, lens mm, roll deg, focus, radius k)
#   azimuth 0 looks from -y (the creatures and the pod face -y; the eagle faces +y, so it is seen from the front at 180);
#   a negative elevation looks up at the subject (the monumental low angle of the period's posters);
#   focus None frames the whole subject, 'head' the eagle's head at radius k head-lengths
SHOTS = {
    'eagle_hero': ('eagle_up', 180, -32, 50, -9, None, 0),
    'eagle_watch': ('eagle_up', 208, -8, 60, 6, 'head', 1.7),
    'fourhand_hero': ('fourhand', 28, -14, 40, -7, None, 0),
    'fourhand_splice': ('fourhand', 322, -4, 55, 7, None, 0),
    'dungbull_hero': ('dungbull', 36, -9, 45, -6, None, 0),
    'dungbull_calm': ('dungbull', 296, 5, 60, 4, None, 0),
    'unit07_hero': ('unit07', 18, -9, 40, -6, None, 0),
}
FOCUS = {}


# ------------------------------------------------------------------ materials
def data_material(o, mat, light):
    """emission of (lightness, light, class): lightness from the material's base colour texture or a fixed value"""
    m = bpy.data.materials.new('poster_' + (mat.name if mat else 'none'))
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs[0], out.inputs[0])
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(comb.outputs[0], em.inputs['Color'])
    # lightness
    tex = None
    if mat and mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                tex = n.image
                break
    lumv = None
    if 'lum' in o.keys():
        base = (mat.name if mat else '').split('.')[0]
        lumv = dict(o['lum']).get(base)
    if tex and lumv is None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = tex
        t.interpolation = 'Closest'
        uv = nt.nodes.new('ShaderNodeUVMap')
        nt.links.new(uv.outputs[0], t.inputs[0])
        bw = nt.nodes.new('ShaderNodeRGBToBW')
        nt.links.new(t.outputs[0], bw.inputs[0])
        nt.links.new(bw.outputs[0], comb.inputs[0])
    else:
        if lumv is None and mat and mat.use_nodes and mat.node_tree.nodes.get('Principled BSDF'):
            c = mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
            lumv = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
        comb.inputs[0].default_value = 0.6 if lumv is None else lumv
    # light: half-Lambert from the camera-fixed key
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = light
    nt.links.new(geo.outputs['Normal'], dot.inputs[0])
    half = nt.nodes.new('ShaderNodeMath')
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = 0.5
    half.inputs[2].default_value = 0.5
    nt.links.new(dot.outputs['Value'], half.inputs[0])
    nt.links.new(half.outputs[0], comb.inputs[1])
    cls = (mat.get('cls') if mat else None) or o.get('cls', SKIN)
    comb.inputs[2].default_value = cls / 255.0
    return m


def holdout_material():
    m = bpy.data.materials.new('poster_holdout')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    h = nt.nodes.new('ShaderNodeHoldout')
    nt.links.new(h.outputs[0], out.inputs[0])
    return m


def set_materials(fn):
    for o in meshes():
        if not o.material_slots:
            o.data.materials.append(fn(o, None))
            continue
        # slot by slot: clearing the list would drop the faces' material indices to 0
        for s in o.material_slots:
            s.material = fn(o, s.material)


# ------------------------------------------------------------------ camera and render
def camera(objs, az, el, lens, roll, focus=None, k=0):
    """a camera at an azimuth / elevation round the subject, rolled for the diagonal; it frames the whole subject (its
    bounding sphere) or a focus point at a radius"""
    lo, hi = bounds(objs)
    if focus:
        tgt, ln = FOCUS[focus]
        r = ln * k
    else:
        tgt = (lo + hi) / 2
        r = (hi - lo).length / 2
    a, e = math.radians(az), math.radians(el)
    cam = bpy.data.cameras.new('cam')
    cam.lens = lens
    half = math.atan(18.0 / lens)
    d = r / math.sin(half) * 1.02
    cam.clip_start = d * 0.02
    cam.clip_end = d * 20
    co = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(co)
    bpy.context.scene.camera = co
    co.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
    q = (tgt - co.location).normalized().to_track_quat('-Z', 'Y')
    co.rotation_euler = (q.to_matrix().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, 'Z')).to_euler()
    bpy.context.view_layer.update()
    # the key light: from the upper left, a little in front, in the camera's frame
    key = (co.matrix_world.to_3x3() @ Vector((-0.55, 0.65, 0.52))).normalized()
    return co, key


def setup_render(size, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 0
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    try:
        sc.view_settings.view_transform = 'Raw'
    except TypeError:
        pass
    sc.view_settings.look = 'None'
    sc.render.filter_size = 1.0


def freestyle(on, px):
    sc = bpy.context.scene
    sc.render.use_freestyle = on
    if not on:
        return
    sc.render.line_thickness_mode = 'ABSOLUTE'
    vl = sc.view_layers[0]
    vl.use_freestyle = True
    fs = vl.freestyle_settings
    fs.crease_angle = math.radians(128)
    ls = fs.linesets[0] if fs.linesets else fs.linesets.new('lines')
    ls.select_by_visibility = True
    ls.visibility = 'VISIBLE'
    ls.select_by_edge_types = True
    ls.select_silhouette = ls.select_border = ls.select_crease = True
    ls.select_contour = ls.select_external_contour = True
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new('ink')
    st = ls.linestyle
    st.color = (0, 0, 0)
    st.thickness = px
    st.thickness_position = 'CENTER'
    st.caps = 'ROUND'


def render_shot(name, size=1024):
    subject, az, el, lens, roll, focus, k = SHOTS[name]
    reset()
    objs = SUBJECTS[subject]()
    co, key = camera([o for o in objs if o.type == 'MESH'], az, el, lens, roll, focus, k)
    os.makedirs(OUT, exist_ok=True)
    setup_render(size, 16)
    originals = {o.name: list(o.data.materials) for o in meshes()}
    set_materials(lambda o, m: data_material(o, m, key))
    freestyle(False, 0)
    sc = bpy.context.scene
    sc.render.filepath = os.path.join(OUT, name + '_data.png')
    bpy.ops.render.render(write_still=True)
    hold = holdout_material()
    set_materials(lambda o, m: hold)
    freestyle(True, max(2.0, size / 300))
    sc.cycles.samples = 4
    sc.render.filepath = os.path.join(OUT, name + '_lines.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', name)


def probe(subject, size=320):
    """four small views of a subject with a plain sun, to choose the shots"""
    from PIL import Image
    tiles = []
    for az in (0, 90, 180, 270):
        reset()
        objs = SUBJECTS[subject]()
        co, key = camera([o for o in objs if o.type == 'MESH'], az, 10, 50, 0)
        setup_render(size, 8)
        set_materials(lambda o, m: data_material(o, m, key))
        bpy.context.scene.render.filepath = os.path.join(OUT, '_probe.png')
        bpy.ops.render.render(write_still=True)
        im = Image.open(os.path.join(OUT, '_probe.png')).convert('RGBA')
        r, g, b, a = im.split()
        shade = Image.merge('RGB', (Image.eval(g, lambda v: v), Image.eval(r, lambda v: v), b))
        bg = Image.new('RGB', im.size, (60, 60, 70))
        bg.paste(shade, mask=a)
        tiles.append(bg)
    sheet = Image.new('RGB', (size * 4, size))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i * size, 0))
    sheet.save(os.path.join(OUT, 'probe_' + subject + '.png'))
    print('probe', subject)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    os.makedirs(OUT, exist_ok=True)
    if '--probe' in sys.argv:
        for s in args or SUBJECTS:
            probe(s)
    else:
        for s in args or SHOTS:
            render_shot(s)
