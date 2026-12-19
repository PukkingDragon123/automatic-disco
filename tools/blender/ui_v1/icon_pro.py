"""THE DOCK ICONS, REMADE: BUILD (a hard hat), BEASTS (the stiltwool), LAB (a gene tank), PATH (a gimbal gyrocompass) and
TROOPS (a guard's helmet). Each icon is a properly modelled low-poly prop (revolved shells, ribs, real
fittings), lit like a product shot (a warm key from the top left, a cool sky fill, a rim from behind) and rendered at
4x. The 4x render is then reduced to pixel art PART BY PART: every 4 x 4 block takes the part that covers most of it and
only that part's samples (so parts never smear into each other), each part's colour snaps to its own hand-made ramps
from the master palette (src/art/palette.ts via tools/blender/tex.py: hue-shifted, no noise), lone pixels fold into
their neighbours, a dark line runs where a nearer part overlaps a farther one, and a black ring closes the silhouette.

    tools/blender/.venv/bin/python tools/blender/ui_v1/icon_pro.py [ids...] [--out DIR]
    ICON_SIZE=32 tools/blender/.venv/bin/python tools/blender/ui_v1/icon_pro.py dock_beasts dock_troops   (the small HUD set)

Writes <id>.png (64 x 64) into tools/icons/blender (or --out), which tools12.py gen() packs into src/ui/icons8/bl.gen.ts.
"""
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(HERE, '..'))
import tex  # noqa: E402

SIZE = int(os.environ.get('ICON_SIZE', '64'))     # 32 for the small HUD set (<id>@32.png)
SS = 256 // SIZE
OUT = os.path.join(REPO, 'tools', 'icons', 'blender')
TMP = os.path.join(HERE, '_tmp')
JOBS = {}


def job(rot, margin=1.08):
    def deco(fn):
        JOBS[fn.__name__] = (fn, rot, margin)
        return fn
    return deco


# ------------------------------------------------------------------ scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 4
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.resolution_percentage = 100
    sc.render.resolution_x = sc.render.resolution_y = SIZE * SS
    sc.cycles.filter_width = 1.0
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.42, 0.47, 0.55, 1.0)       # a cool sky: the fill and what the metal reflects
    bg.inputs[1].default_value = 0.30


def light():
    k = bpy.data.lights.new('key', 'SUN'); k.energy = 5.2; k.angle = math.radians(4); k.color = (1.0, 0.93, 0.80)
    ko = bpy.data.objects.new('key', k); bpy.context.scene.collection.objects.link(ko)
    src = Vector((-0.70, 0.62, 0.36)).normalized()                     # the key's source: top left, a little in front
    ko.rotation_euler = (-src).to_track_quat('-Z', 'Y').to_euler()
    r = bpy.data.lights.new('rim', 'AREA'); r.energy = 150; r.size = 3; r.color = (0.80, 0.88, 1.0)
    ro = bpy.data.objects.new('rim', r); bpy.context.scene.collection.objects.link(ro)
    ro.location = (3.2, 1.6, -4.0)
    ro.rotation_euler = (Vector((0, 0, 0)) - ro.location).to_track_quat('-Z', 'Y').to_euler()


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def mesh(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me))
    o.data.materials.append(mat)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def bevel(o, w, seg=2, ang=35):
    m = o.modifiers.new('bv', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang)
    m.harden_normals = False
    return o


# ------------------------------------------------------------------ materials: (shader, ramps the part may use)
MATS = {}


def principled(name, col, rough=0.5, metal=0.0, emit=None, chips=None, ao=0.6, ek=1.4):
    """a plain physically based material; `chips` (scale, amount): paint knocked off to bare steel; `ao`: grime in the
    crevices. Simple on purpose: the pixel finish gives the texture, the render gives the form."""
    mt = bpy.data.materials.new(name); mt.use_nodes = True
    N, L = mt.node_tree.nodes, mt.node_tree.links
    b = N['Principled BSDF']
    c = tuple(int(col[i:i + 2], 16) / 255 for i in (1, 3, 5))
    lc = tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    base = N.new('ShaderNodeRGB'); base.outputs[0].default_value = (*lc, 1)
    out = base.outputs[0]
    if ao:
        a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = 0.12; a.samples = 8
        mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        L.new(a.outputs['AO'], mix.inputs['Factor']); mix.inputs['Factor'].default_value = 1.0
        inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
        L.new(a.outputs['AO'], inv.inputs[1])
        k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = ao
        L.new(inv.outputs[0], k.inputs[0])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'
        L.new(k.outputs[0], mx.inputs['Factor']); L.new(out, mx.inputs[6]); mx.inputs[7].default_value = (0.02, 0.018, 0.016, 1)
        out = mx.outputs[2]
    if chips:
        sc, amt = chips
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = sc; nz.inputs['Detail'].default_value = 6; nz.inputs['Roughness'].default_value = 0.7
        tc = N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'], nz.inputs['Vector'])
        rmp = N.new('ShaderNodeMapRange'); rmp.inputs['From Min'].default_value = 1 - amt; rmp.inputs['From Max'].default_value = 1 - amt + 0.02
        L.new(nz.outputs['Fac'], rmp.inputs['Value'])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'
        L.new(rmp.outputs[0], mx.inputs['Factor']); L.new(out, mx.inputs[6]); mx.inputs[7].default_value = (0.38, 0.39, 0.38, 1)
        out = mx.outputs[2]
        L.new(rmp.outputs[0], b.inputs['Metallic'])
    L.new(out, b.inputs['Base Color'])
    if emit:
        e = tuple(int(emit[i:i + 2], 16) / 255 for i in (1, 3, 5))
        b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = ek
    return mt


def mats():
    return {
        'yellow': (principled('yellow', '#d0a034', 0.5), ['ochre']),
        'gun': (principled('gun', '#3a4044', 0.45, 0.35), ['steel', 'basalt']),
        'chrome': (principled('chrome', '#c9ccc8', 0.18, 1.0, ao=0.3), ['steel', 'quartz']),
        'lens': (principled('lens', '#f3d58a', 0.15, emit='#f0c46a', ao=0), ['glowAmber', 'gold']),
        'rubber': (principled('rubber', '#1b1b1c', 0.8), ['basalt', 'ink']),
        'label': (principled('label', '#ddd3b8', 0.6), ['paper', 'bone']),
        'stencil': (principled('stencil', '#25221e', 0.6, ao=0), ['basalt', 'ink']),
        # LAB
        'fluid': (principled('fluid', '#4f9a84', 0.25, emit='#2f7a66', ek=0.5, ao=0.3), ['glowTeal']),
        'specimen': (principled('specimen', '#24524a', 0.5, ao=0.3), ['teal']),
        'glint': (principled('glint', '#e3e6df', 0.1, emit='#c6cbc8', ek=0.8, ao=0), ['quartz']),
        'pipe': (principled('pipe', '#82776c', 0.35, 0.8, ao=0.4), ['iron']),
        # PATH
        'brass': (principled('brass', '#b8903f', 0.32, 1.0, ao=0.4), ['brass']),
        'dial': (principled('dial', '#ddd2b0', 0.6, ao=0.5), ['paper']),
        'red': (principled('red', '#a2372a', 0.45, ao=0.2), ['stampRed']),
        'steel': (principled('steel', '#9a9d9c', 0.3, 0.9, ao=0.3), ['steel']),
        # BEASTS
        'wool': (principled('wool', '#d8caa0', 0.95, ao=0.9), ['bone']),
        'skin': (principled('skin', '#7c5c3e', 0.7, ao=0.5), ['fur']),
        'stilt': (principled('stilt', '#232120', 0.6, ao=0.3), ['basalt']),
        'rope': (principled('rope', '#a04a24', 0.85, ao=0.3), ['rust']),
        'eye': (principled('eye', '#141210', 0.2, ao=0), ['ink']),
        # TROOPS
        'olive': (principled('olive', '#62663a', 0.55, chips=(7.0, 0.035)), ['olive']),
        'strap': (principled('strap', '#4c3e2c', 0.85, ao=0.4), ['soil']),
        'cateye': (principled('cateye', '#d8ac5b', 0.4, ao=0), ['ochre']),
        # PATH's instrument face: black glass, luminous markings
        'paint': (principled('paint', '#434a4f', 0.6), ['steel']),
        'face': (principled('face', '#151b1f', 0.3, ao=0.3), ['ink', 'basalt']),
        'lume': (principled('lume', '#95ccb0', 0.4, emit='#62a88f', ek=0.9, ao=0), ['glowTeal']),
    }


# ------------------------------------------------------------------ shapes
def lathe(name, prof, mat, seg=32, sz=1.0, sx=1.0, cap=True):
    """revolve a profile [(r, y)...] (top first) around y; squash x/z"""
    bm = bmesh.new()
    rings = []
    for r, y in prof:
        ring = []
        for i in range(seg):
            a = math.tau * i / seg
            ring.append(bm.verts.new((r * math.sin(a) * sx, y, r * math.cos(a) * sz)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        for i in range(seg):
            k = (i + 1) % seg
            bm.faces.new((rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]))
    if cap and prof[0][0] > 1e-4:
        bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh(name, bm, mat)


def tube(name, pts, r, mat, n=8, cyclic=False):
    """a tube along points (a curve with a round bevel)"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 4)
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1)
    cu.use_fill_caps = True
    o = link(bpy.data.objects.new(name, cu)); o.data.materials.append(mat)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o.select_set(False)
    return o


def cyl(name, r, a, b, mat, n=16, r1=None):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r1 is None else r1, depth=(b - a).length)
    o = mesh(name, bm, mat)
    o.location = (a + b) / 2
    o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    return o


def blobs(name, balls, mat, seg=10):
    """many spheres (x, y, z, r[, sy]) as one part"""
    bm = bmesh.new()
    for b in balls:
        x, y, z, r = b[:4]
        sy = b[4] if len(b) > 4 else 1.0
        sz = b[5] if len(b) > 5 else 1.0
        m = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((r, r * sy, r * sz, 1.0))
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg // 2 + 1), radius=1.0, matrix=m)
    return mesh(name, bm, mat)


def patch(name, rf, y0, y1, a0, a1, mat, off=0.008, sz=1.0, ny=5, na=7):
    """a patch on a surface of revolution (radius rf(y)), from angle a0 to a1 (from +z toward +x), lifted by off"""
    bm = bmesh.new()
    rows = []
    for y in np.linspace(y0, y1, ny):
        rows.append([bm.verts.new(((rf(y) + off) * math.sin(a), y, (rf(y) + off) * math.cos(a) * sz)) for a in np.linspace(a0, a1, na)])
    for j in range(ny - 1):
        for i in range(na - 1):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh(name, bm, mat)


def plate(name, pts, z0, z1, mat):
    """a flat polygon (x, y) in the face plane, from z0 to z1"""
    bm = bmesh.new()
    a = [bm.verts.new((x, y, z0)) for x, y in pts]
    b = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh(name, bm, mat, smooth=False)


def interp(prof):
    """a profile [(r, y)...] as a function y -> r"""
    ys = [y for _r, y in prof][::-1]; rs = [r for r, _y in prof][::-1]
    return lambda y: float(np.interp(y, ys, rs))


def facing(rot):
    """the model-space direction that faces the camera once the pivot turns by `rot`"""
    return Euler(rot).to_matrix().transposed() @ Vector((0, 0, 1))


def box(name, size, loc, mat, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    o = mesh(name, bm, mat, smooth=False)
    o.scale = size; o.location = loc; o.rotation_euler = rot
    return o


# ------------------------------------------------------------------ BUILD: a worn safety hard hat with a cap lamp
HAT_Z = 1.12          # front to back longer than side to side


def hat_r(y):
    """the shell's radius at height y (a hard hat's dome: steep sides, a broad crown)"""
    t = max(0.0, min(1.0, y / 0.80))
    return 0.76 * math.cos(t ** 1.25 * math.pi / 2) ** 0.55


@job(rot=(math.radians(24), math.radians(-38), 0.0))
def dock_build():
    m = mats()
    Y, G, CH, LN, RB = m['yellow'][0], m['gun'][0], m['chrome'][0], m['lens'][0], m['rubber'][0]
    parts = []
    prof = [(hat_r(y), y) for y in np.linspace(0.80, 0.0, 22)]
    prof[0] = (0.0, 0.80)
    shell = lathe('shell', prof, Y, seg=40, sz=HAT_Z); parts.append((shell, 'yellow'))
    # the brim: wide all round, drawn out to a short peak at the front, its edge rolled
    seg = 48
    bm = bmesh.new()
    inner, outer, lo, li = [], [], [], []
    for i in range(seg):
        a = math.tau * i / seg
        fr = max(0.0, math.cos(a)) ** 3
        ro = 0.86 + 0.24 * fr
        rr = 0.70
        x, z = math.sin(a), math.cos(a)
        dip = -0.05 * fr
        inner.append(bm.verts.new((rr * x, 0.03, rr * z * HAT_Z)))
        outer.append(bm.verts.new((ro * x, 0.03 + dip, ro * z * HAT_Z * (1 if z < 0 else 1.0))))
        lo.append(bm.verts.new((ro * x, -0.025 + dip, ro * z * HAT_Z)))
        li.append(bm.verts.new((rr * x, -0.025, rr * z * HAT_Z)))
    for i in range(seg):
        k = (i + 1) % seg
        bm.faces.new((inner[i], inner[k], outer[k], outer[i]))
        bm.faces.new((outer[i], outer[k], lo[k], lo[i]))
        bm.faces.new((lo[i], lo[k], li[k], li[i]))
        bm.faces.new((li[i], li[k], inner[k], inner[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    brim = mesh('brim', bm, Y); bevel(brim, 0.018, 2, 50); parts.append((brim, 'yellow'))
    # three ribs over the crown, front to back: the centre crest proud, the two side ribs lower
    for x0, h, r in ((0.0, 0.06, 0.07), (-0.27, 0.04, 0.045), (0.27, 0.04, 0.045)):
        pts = []
        for t in np.linspace(-1, 1, 25):
            z = t * 0.80 * HAT_Z
            # the shell's height at (x0, z): solve hat_r(y)^2 = x0^2 + (z/HAT_Z)^2 by bisection
            rho = math.hypot(x0, z / HAT_Z)
            if rho > 0.75:
                continue
            lo_, hi_ = 0.0, 0.80
            for _ in range(30):
                mid = (lo_ + hi_) / 2
                if hat_r(mid) > rho:
                    lo_ = mid
                else:
                    hi_ = mid
            y = lo_
            n = Vector((x0, y * 0.9, z / HAT_Z ** 2)).normalized()
            p = Vector((x0, y, z)) + n * (h * 0.4)
            if y > 0.06:
                pts.append(tuple(p))
        rib = tube('rib', pts, r, Y, n=8)
        rib.scale = (1.0, 1.0 + h, 1.0)
        parts.append((rib, 'yellow'))
    # the cap lamp on its clip at the front of the shell, its cable round the side to the back
    fy, fz = 0.36, hat_r(0.36) * HAT_Z
    box('clip', (0.20, 0.16, 0.05), (0, fy, fz + 0.01), G, (math.radians(-25), 0, 0)); parts.append((bpy.data.objects['clip'], 'gun'))
    d = Vector((0, -0.22, 1)).normalized()
    a = Vector((0, fy + 0.02, fz + 0.03))
    lamp = cyl('lamp', 0.135, a, a + d * 0.17, G, n=18, r1=0.15); bevel(lamp, 0.012, 2, 40); parts.append((lamp, 'gun'))
    rim = cyl('bezel', 0.16, a + d * 0.16, a + d * 0.21, CH, n=18); bevel(rim, 0.01, 1, 40); parts.append((rim, 'chrome'))
    lens = cyl('lens', 0.115, a + d * 0.20, a + d * 0.215, LN, n=18); parts.append((lens, 'lens'))
    cable = tube('cable', [(0.12, fy + 0.0, fz - 0.06), (0.4, 0.26, 0.55 * HAT_Z), (0.62, 0.14, 0.18), (0.66, 0.10, -0.2)], 0.022, RB, n=6)
    parts.append((cable, 'rubber'))
    # an accessory slot on each side (where ear defenders clip on)
    for sx in (-1, 1):
        s = box('slot', (0.05, 0.07, 0.16), (sx * 0.73, 0.09, 0.0), G); parts.append((s, 'gun'))
    # an inspection label on the side that faces the viewer: a patch lifted off the shell, its corner peeling
    bm = bmesh.new()
    rows = []
    for y in np.linspace(0.16, 0.34, 5):
        row = []
        for a in np.linspace(0.12, 0.46, 6):                       # angle round from the side toward the front
            rr = hat_r(y) + 0.008
            v = Vector((rr * math.cos(a), y, rr * math.sin(a) * HAT_Z))
            row.append(bm.verts.new(v))
        rows.append(row)
    for j in range(len(rows) - 1):
        for i in range(len(rows[0]) - 1):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    lab = mesh('label', bm, m['label'][0]); parts.append((lab, 'label'))
    return parts


# ------------------------------------------------------------------ LAB: a gene tank, an embryo curled in lit fluid
LAB_ROT = (math.radians(12), math.radians(-30), 0.0)


@job(rot=LAB_ROT, margin=1.08)
def dock_lab():
    m = {k: v[0] for k, v in mats().items()}
    parts = []
    d = facing(LAB_ROT); d.y = 0; d.normalize()
    a0 = math.atan2(d.x, d.z)                                      # the angle that faces the viewer
    base = lathe('base', [(0.34, -0.50), (0.40, -0.53), (0.42, -0.61), (0.47, -0.65), (0.47, -0.77), (0.0, -0.77)], m['gun'], seg=36)
    parts.append((base, 'gun'))
    fluid = lathe('fluid', [(0.0, 0.42), (0.30, 0.42), (0.30, -0.51), (0.0, -0.51)], m['fluid'], seg=36)
    parts.append((fluid, 'fluid'))
    cap = lathe('cap', [(0.0, 0.66), (0.20, 0.66), (0.29, 0.63), (0.40, 0.57), (0.43, 0.51), (0.43, 0.45), (0.34, 0.41)], m['gun'], seg=36)
    parts.append((cap, 'gun'))
    for y0, y1 in ((0.36, 0.44), (-0.53, -0.45)):                  # the glass's steel collars
        c = lathe('collar', [(0.30, y1), (0.335, y1), (0.335, y0), (0.30, y0)], m['chrome'], seg=36, cap=False)
        parts.append((c, 'chrome'))
    bolts = []
    for k in range(10):
        a = a0 + math.tau * (k + 0.5) / 10
        bolts.append((0.40 * math.sin(a), 0.585, 0.40 * math.cos(a), 0.028, 0.7))
        bolts.append((0.445 * math.sin(a), -0.65, 0.445 * math.cos(a), 0.028, 0.7))
    parts.append((blobs('bolts', bolts, m['steel'], seg=8), 'steel'))
    for a in (a0 - 0.95, a0 + 0.95, a0 + math.pi):                 # three tie rods round the glass
        x, z = 0.37 * math.sin(a), 0.37 * math.cos(a)
        parts.append((cyl('rod', 0.022, (x, -0.55, z), (x, 0.46, z), m['steel'], n=8), 'steel'))
    # the embryo: curled, seen through the fluid (a relief just under the glass, facing the viewer)
    # a C: the big head at the top, the body curling down and round under it to a tail tip, a limb bud
    curl = [(0.035, 0.12, 0, 0.105, 1.0, 0.6)]
    for k, t in enumerate(np.linspace(math.radians(-20), math.radians(-250), 9)):
        r = 0.085 - 0.006 * k
        curl.append((-0.01 + 0.115 * math.cos(t), 0.0 + 0.115 * math.sin(t) + 0.02, 0, r, 1.0, 0.6))
    curl.append((0.085, -0.03, 0, 0.032, 1.5, 0.6))
    spec = blobs('spec', curl, m['specimen'])
    spec.rotation_euler = Vector((0, 0, 1)).rotation_difference(d).to_euler()
    spec.location = d * 0.285 + Vector((0, 0.02, 0))
    parts.append((spec, 'specimen'))
    # a cord from the embryo up to the cap
    top = d * 0.27 + Vector((0.02, 0.24, 0))
    parts.append((tube('cord', [tuple(d * 0.25 + Vector((0.03, 0.18, 0))), tuple(top + Vector((0.0, 0.1, 0))), (0.0, 0.42, 0.0)], 0.014, m['specimen'], n=4), 'specimen'))
    bub = []
    for i, (lx, y, r) in enumerate(((0.16, 0.30, 0.024), (0.12, 0.20, 0.018), (0.19, 0.05, 0.02), (-0.17, -0.30, 0.02), (0.18, -0.38, 0.016))):
        side = Vector((d.z, 0, -d.x))
        p = d * math.sqrt(max(0.0, 0.30 ** 2 - lx ** 2)) + side * lx
        bub.append((p.x, y, p.z, r))
    parts.append((blobs('bubbles', bub, m['glint'], seg=8), 'glint'))
    # glass glints: a long one on the lit side, a short one on the shadow side
    gl = patch('glint', lambda y: 0.30, -0.40, 0.34, a0 - 0.62, a0 - 0.50, m['glint'], off=0.006, na=3)
    parts.append((gl, 'glint'))
    parts.append((patch('glint2', lambda y: 0.30, 0.05, 0.30, a0 + 0.70, a0 + 0.76, m['glint'], off=0.006, na=2), 'glint'))
    # the feed: a valve on the cap and a pipe down the far side to the plinth
    rv = Vector((d.z, 0, -d.x))                                    # the viewer's right, round the tank
    parts.append((cyl('valve', 0.07, (0, 0.64, 0), (0, 0.74, 0), m['gun'], n=10), 'gun'))
    parts.append((cyl('wheel', 0.10, (0, 0.74, 0), (0, 0.77, 0), m['red'], n=10), 'red'))
    pp = lambda r, y: tuple(rv * r + Vector((0, y, 0)) - d * 0.05)
    parts.append((tube('pipe', [pp(0.06, 0.70), pp(0.30, 0.70), pp(0.50, 0.62), pp(0.53, 0.45), pp(0.53, -0.55), pp(0.47, -0.62)], 0.035, m['pipe'], n=8), 'pipe'))
    return parts


# ------------------------------------------------------------------ PATH: a gimbal-mounted gyrocompass
PATH_ROT = (math.radians(-20), math.radians(-30), 0.0)


def _face(o, y=0.0):
    o.rotation_euler = (math.pi / 2, 0, 0)                          # the lathe's y onto the face's normal (z)
    o.location = (0, y, 0)
    return o


@job(rot=PATH_ROT, margin=1.07)
def dock_path():
    """the colony's route finder as plant: a steel drum hung in a yoke on two pivot hubs, a bolted gunmetal bezel
    and glass over a black instrument face with luminous markings and a red north needle, the yoke in worn safety
    yellow, an amber lamp on top, its cable down to a bolted plinth"""
    m = {k: v[0] for k, v in mats().items()}
    parts = []
    # the drum (its face toward +z), the bezel, the card
    parts.append((_face(lathe('drum', [(0.40, 0.08), (0.44, 0.06), (0.46, 0.0), (0.46, -0.20), (0.43, -0.26), (0.30, -0.30), (0.0, -0.30)], m['steel'], seg=40)), 'steel'))
    for h in (-0.06, -0.14):                                         # two cooling ribs round the drum
        parts.append((_face(lathe('drib', [(0.46, h + 0.022), (0.485, h + 0.012), (0.485, h - 0.012), (0.46, h - 0.022)], m['steel'], seg=40, cap=False)), 'steel'))
    parts.append((_face(lathe('bezel', [(0.34, 0.10), (0.36, 0.15), (0.44, 0.165), (0.485, 0.12), (0.485, 0.06), (0.45, 0.05)], m['paint'], seg=40, cap=False)), 'paint'))
    parts.append((_face(lathe('card', [(0.0, 0.105), (0.345, 0.105), (0.345, 0.09)], m['face'], seg=40)), 'face'))
    bolts = [(0.415 * math.sin(a), 0.415 * math.cos(a), 0.165, 0.026, 1.0, 0.6) for a in np.linspace(math.pi / 8, math.tau + math.pi / 8, 8, endpoint=False)]
    parts.append((blobs('bbolts', bolts, m['steel'], seg=8), 'steel'))
    K = 0.345 / 0.47
    for k in range(16):
        a = k * math.pi / 8
        if k == 0:
            parts.append((plate('north', [(0.0, 0.445 * K), (0.05 * K, 0.33 * K), (-0.05 * K, 0.33 * K)], 0.105, 0.112, m['red']), 'red'))
            continue
        big = k % 4 == 0
        L = (0.09 if big else (0.06 if k % 2 == 0 else 0.035)) * K
        w = (0.024 if big else 0.015) * K
        c, s_ = math.cos(a), math.sin(a)
        r0, r1 = 0.43 * K - L, 0.43 * K
        pts = [(s_ * r0 - c * w, c * r0 + s_ * w), (s_ * r1 - c * w, c * r1 + s_ * w), (s_ * r1 + c * w, c * r1 - s_ * w), (s_ * r0 + c * w, c * r0 - s_ * w)]
        parts.append((plate('tick', pts, 0.105, 0.109, m['lume']), 'lume'))
    ang = -0.6                                                      # the needle swung off north
    rot2 = lambda pts: [(x * math.cos(ang) - y * math.sin(ang), x * math.sin(ang) + y * math.cos(ang)) for x, y in pts]
    parts.append((plate('needle_n', rot2([(0.0, 0.26), (0.045, 0.0), (-0.045, 0.0)]), 0.115, 0.13, m['red']), 'red'))
    parts.append((plate('needle_s', rot2([(0.0, -0.26), (-0.045, 0.0), (0.045, 0.0)]), 0.115, 0.13, m['steel']), 'steel'))
    parts.append((cyl('hub', 0.04, (0, 0, 0.11), (0, 0, 0.15), m['steel'], n=10), 'steel'))
    arc = [(0.30 * math.cos(t), 0.30 * math.sin(t)) for t in np.linspace(math.radians(108), math.radians(160), 6)]
    arc += [(0.25 * math.cos(t), 0.25 * math.sin(t)) for t in np.linspace(math.radians(160), math.radians(108), 6)]
    parts.append((plate('glint', arc, 0.16, 0.165, m['glint']), 'glint'))
    # the yoke: two arms up from a crossbar, a pivot hub through each into the drum's sides
    for sx in (1, -1):
        arm = box('arm', (0.08, 0.62, 0.22), (sx * 0.56, -0.20, -0.11), m['yellow']); bevel(arm, 0.02, 2, 40)
        parts.append((arm, 'yellow'))
        parts.append((cyl('pivot', 0.12, (sx * 0.50, 0, -0.11), (sx * 0.64, 0, -0.11), m['paint'], n=14), 'paint'))
        parts.append((cyl('pin', 0.05, (sx * 0.64, 0, -0.11), (sx * 0.67, 0, -0.11), m['steel'], n=8), 'steel'))
    bar = box('cross', (1.20, 0.09, 0.22), (0, -0.50, -0.11), m['yellow']); bevel(bar, 0.02, 2, 40)
    parts.append((bar, 'yellow'))
    # the plinth, bolted down at its corners
    pl = box('plinth', (1.30, 0.12, 0.56), (0, -0.61, -0.11), m['paint']); bevel(pl, 0.03, 2, 40)
    parts.append((pl, 'paint'))
    parts.append((blobs('pbolts', [(sx * 0.565, -0.545, -0.11 + sz * 0.20, 0.035, 0.6) for sx in (1, -1) for sz in (1, -1)], m['steel'], seg=8), 'steel'))
    # the lamp on top of the drum, the cable gland at the back and the cable down to the plinth
    parts.append((cyl('lampb', 0.07, (0, 0.43, -0.12), (0, 0.52, -0.12), m['paint'], n=10), 'paint'))
    parts.append((blobs('lamp', [(0, 0.54, -0.12, 0.06, 0.9)], m['lens'], seg=10), 'lens'))
    parts.append((cyl('gland', 0.06, (0.22, -0.18, -0.26), (0.30, -0.24, -0.36), m['steel'], n=8), 'steel'))
    parts.append((tube('cable', [(0.30, -0.24, -0.36), (0.40, -0.36, -0.42), (0.46, -0.52, -0.36), (0.40, -0.56, -0.28)], 0.03, m['rubber'], n=6), 'rubber'))
    return parts


# ------------------------------------------------------------------ BEASTS: the stiltwool, the colony's first beast
BEAST_ROT = (math.radians(9), math.radians(197), 0.0)     # facing left, into the key light


@job(rot=BEAST_ROT, margin=1.07)
def dock_beasts():
    """a woolly hay-bale of a body high on bare black stilts, a small head on a drooping neck (src/life/bestiary.ts),
    a rust halter and its lead rope: penned, the colony's own"""
    m = {k: v[0] for k, v in mats().items()}
    parts = []
    rng = np.random.default_rng(7)
    curls = [(0.0, 0.26, 0.0, 0.44, 0.52, 0.56)]                   # the bale's core (x, y, z, r, sy, sz)
    n = 170
    for i in range(n):                                              # curls over a squared-off ellipsoid
        t = math.acos(1 - 2 * (i + 0.5) / n); p = math.pi * (1 + 5 ** 0.5) * i
        v = np.array([math.sin(t) * math.cos(p), math.cos(t), math.sin(t) * math.sin(p)])
        v = np.sign(v) * np.abs(v) ** 0.72
        x, y, z = v * np.array([0.50, 0.25, 0.27])
        hang = 1.0 + (0.5 if y < -0.08 else 0.0)
        r = 0.07 + 0.025 * rng.random()
        curls.append((x, 0.26 + y - (0.03 if hang > 1 else 0.0), z, r, hang))
    for x, y, z, r in ((-0.54, 0.30, 0.0, 0.07), (-0.56, 0.22, 0.0, 0.05), (0.50, 0.40, 0.0, 0.08), (0.58, 0.36, 0.0, 0.065)):
        curls.append((x, y, z, r))                                  # a tuft of a tail; the fleece over the withers
    parts.append((blobs('fleece', curls, m['wool'], seg=8), 'wool'))
    # the neck droops forward and down to the head, which grazes low
    # the neck: woolly like the bale, rising a little off its front, so the dark face stands out at its end
    neck = []
    for t in np.linspace(0, 1, 9):
        neck.append((0.38 + 0.44 * t, 0.40 + 0.10 * math.sin(math.pi * t * 0.9) - 0.02 * t, 0.0, 0.115 - 0.03 * t))
        neck.append((0.38 + 0.44 * t, 0.46 + 0.10 * math.sin(math.pi * t * 0.9) - 0.02 * t, 0.05 * math.sin(7 * t), 0.06))
    parts.append((blobs('neck', neck, m['wool'], seg=8), 'wool'))
    head = blobs('head', [(0.93, 0.36, 0.0, 0.15, 0.9, 0.85), (1.04, 0.26, 0.0, 0.10, 0.88, 0.78), (1.10, 0.19, 0.0, 0.076, 1.0, 0.72)], m['skin'], seg=12)
    parts.append((head, 'skin'))
    for sz in (1, -1):                                              # the ears stand up and back
        parts.append((tube('ear', [(0.88, 0.46, sz * 0.08), (0.83, 0.56, sz * 0.13), (0.78, 0.62, sz * 0.15)], 0.032, m['skin'], n=6), 'skin'))
    parts.append((blobs('eye', [(0.99, 0.39, 0.112, 0.034, 0.7), (0.99, 0.39, -0.112, 0.034, 0.7)], m['eye'], seg=8), 'eye'))
    # the halter's noseband round the snout, and the lead rope trailing to the ground on the near side
    u = Vector((0.7, 0.6, 0)).normalized(); w = Vector((0, 0, 1))
    c = Vector((1.07, 0.23, 0))
    nb = [tuple(c + (u * math.cos(t) * 0.09 + w * math.sin(t) * 0.08)) for t in np.linspace(0, math.tau, 14, endpoint=False)]
    parts.append((tube('noseband', nb, 0.018, m['rope'], n=4, cyclic=True), 'rope'))
    parts.append((tube('lead', [(1.11, 0.15, -0.08), (1.13, -0.20, -0.14), (1.06, -0.56, -0.18), (0.93, -0.80, -0.2), (0.79, -0.86, -0.18)], 0.018, m['rope'], n=4), 'rope'))
    # four bare black stilts: the fore legs straight, the hind ones bent back at the hock; small hooves
    for z in (0.15, -0.15):
        for pts in ([(0.30, 0.10, z), (0.33, -0.40, z), (0.31, -0.84, z)], [(-0.30, 0.10, z), (-0.40, -0.33, z), (-0.31, -0.84, z)]):
            parts.append((tube('leg', pts, 0.033, m['stilt'], n=6), 'stilt'))
            x = pts[-1][0]
            parts.append((blobs('hoof', [(x + 0.01, -0.86, z, 0.048, 0.6)], m['stilt'], seg=8), 'stilt'))
    return parts


# ------------------------------------------------------------------ TROOPS: a guard's steel helmet
TROOP_ROT = (math.radians(20), math.radians(-40), 0.0)
HEL = [(0.0, 0.62), (0.18, 0.61), (0.33, 0.57), (0.45, 0.48), (0.53, 0.36), (0.57, 0.22), (0.59, 0.10), (0.60, 0.02), (0.63, -0.04), (0.665, -0.075)]
HEL_Z = 1.1


@job(rot=TROOP_ROT, margin=1.07)
def dock_troops():
    """olive drab steel: a rolled rim, a rubber band with two cat-eye patches, a stencilled rank bar, the chin straps
    hanging loose, a clip-on radio with its whip aerial"""
    m = {k: v[0] for k, v in mats().items()}
    parts = []
    d = facing(TROOP_ROT); d.y = 0; d.normalize()
    a0 = math.atan2(d.x, d.z / HEL_Z)
    rf = interp(HEL)
    parts.append((lathe('shell', HEL, m['olive'], seg=40, sz=HEL_Z), 'olive'))
    rim = [(0.665 * math.sin(t), -0.078, 0.665 * math.cos(t) * HEL_Z) for t in np.linspace(0, math.tau, 40, endpoint=False)]
    parts.append((tube('rim', rim, 0.02, m['olive'], n=6, cyclic=True), 'olive'))
    band = lathe('band', [(rf(0.25) + 0.014, 0.25), (rf(0.13) + 0.014, 0.13)], m['rubber'], seg=40, sz=HEL_Z, cap=False)
    parts.append((band, 'rubber'))
    for da in (-0.32, 0.32):
        parts.append((patch('cateye', lambda y: rf(y) + 0.014, 0.16, 0.22, a0 + da - 0.07, a0 + da + 0.07, m['cateye'], off=0.006, sz=HEL_Z, ny=3, na=3), 'cateye'))
    parts.append((patch('rank', rf, 0.34, 0.47, a0 - 0.05, a0 + 0.05, m['cateye'], off=0.006, sz=HEL_Z, ny=4, na=3), 'cateye'))
    for sx in (1, -1):
        pts = [(sx * 0.585, 0.04, 0.10), (sx * 0.52, -0.20, 0.24), (sx * 0.30, -0.36, 0.36), (0.0, -0.40, 0.42)]
        parts.append((tube('strap', pts, 0.02, m['strap'], n=4), 'strap'))
    parts.append((box('buckle', (0.06, 0.05, 0.02), (0.36, -0.33, 0.34), m['steel'], (0.3, 0.7, 0.5)), 'steel'))
    # the radio on the band at the side that faces the viewer, a knob and the whip aerial
    rv = Vector((d.z, 0, -d.x))
    c = rv * 0.66 + Vector((0, 0.17, 0)) - d * 0.10
    rad = box('radio', (0.10, 0.22, 0.17), tuple(c), m['gun'], (0, math.atan2(rv.x, rv.z), 0))
    parts.append((rad, 'gun'))
    parts.append((cyl('knob', 0.03, tuple(c + Vector((0, 0.11, 0.03))), tuple(c + Vector((0, 0.16, 0.03))), m['steel'], n=8), 'steel'))
    a = c + Vector((0, 0.11, -0.04)) - d * 0.02
    parts.append((cyl('whip', 0.011, tuple(a), tuple(a + Vector((0.10, 0.62, -0.12))), m['steel'], n=6), 'steel'))
    return parts


# ------------------------------------------------------------------ render and reduce
def frame(objs, rot, margin):
    piv = link(bpy.data.objects.new('piv', None))
    for o in objs:
        o.parent = piv
    piv.rotation_euler = rot
    bpy.context.view_layer.update()
    xs, ys = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        ev = o.evaluated_get(dg)
        for v in ev.data.vertices:
            w = ev.matrix_world @ v.co
            xs.append(w.x); ys.append(w.y)
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    span = max(max(xs) - min(xs), max(ys) - min(ys)) * margin
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = span; cam.clip_end = 100
    co = link(bpy.data.objects.new('cam', cam)); co.location = (cx, cy, 30); bpy.context.scene.camera = co


ZR = 2.0             # depth pass: world z from -ZR (far) to +ZR (near) onto 0..1


def id_render(path, objs):
    """red: each part's index + 1 (flat); green: the surface's depth (world z toward the camera), 16 bit"""
    sc = bpy.context.scene
    for i, o in enumerate(objs):
        g = (i + 1) / 255.0                                       # the Raw view writes it as it is
        mt = bpy.data.materials.new('id%d' % i); mt.use_nodes = True
        N, L = mt.node_tree.nodes, mt.node_tree.links
        for n in list(N):
            N.remove(n)
        em, out = N.new('ShaderNodeEmission'), N.new('ShaderNodeOutputMaterial')
        geo, sp, cmb = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeCombineXYZ')
        mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -ZR; mr.inputs['From Max'].default_value = ZR
        L.new(geo.outputs['Position'], sp.inputs[0]); L.new(sp.outputs['Z'], mr.inputs['Value'])
        cmb.inputs['X'].default_value = g; L.new(mr.outputs[0], cmb.inputs['Y'])
        L.new(cmb.outputs[0], em.inputs[0])
        L.new(em.outputs[0], out.inputs[0])
        o.data.materials.clear(); o.data.materials.append(mt)
    sc.cycles.samples = 1; sc.cycles.use_denoising = False; sc.cycles.filter_width = 0.01; sc.cycles.max_bounces = 0
    sc.render.dither_intensity = 0.0
    sc.render.image_settings.color_depth = '16'
    sc.view_settings.view_transform = 'Raw'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def oklab(c):
    m1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
    m2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
    return np.cbrt(np.maximum(c @ m1.T, 0)) @ m2.T


def ramp_cols(names):
    cs = [v for r in names for v in tex.RAMPS[r]]
    return np.array([[(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255] for v in cs], np.float32)


def reduce(cpath, ipath, parts, out_png):
    from PIL import Image
    C = np.asarray(Image.open(cpath).convert('RGBA'), np.float32) / 255
    im = bpy.data.images.load(ipath); im.colorspace_settings.name = 'Non-Color'
    I = np.array(im.pixels[:], np.float64).reshape(im.size[1], im.size[0], 4)[::-1]   # Blender's rows run bottom up
    ids = np.where(I[..., 3] > 0.5, np.rint(I[..., 0] * 255).astype(np.int32) - 1, -1)
    Z = I[..., 1].reshape(SIZE, SS, SIZE, SS).transpose(0, 2, 1, 3).reshape(SIZE, SIZE, SS * SS)
    H, W = SIZE, SIZE
    blk = ids.reshape(H, SS, W, SS).transpose(0, 2, 1, 3).reshape(H, W, SS * SS)
    cb = C.reshape(H, SS, W, SS, 4).transpose(0, 2, 1, 3, 4).reshape(H, W, SS * SS, 4)
    part = np.full((H, W), -1, np.int32)
    col = np.zeros((H, W, 3), np.float32)
    zz = np.zeros((H, W), np.float32)
    n = len(parts)
    for y in range(H):
        for x in range(W):
            b = blk[y, x]
            cnt = np.bincount(b[b >= 0], minlength=n) if (b >= 0).any() else None
            if cnt is None or cnt.sum() < SS * SS * 0.45:
                continue
            # the nearest part wins a tie-ish block (it is the one drawn over the others)
            best = int(cnt.argmax())
            sel = b == best
            col[y, x] = lin(cb[y, x, sel, :3]).mean(0)
            part[y, x] = best
            zz[y, x] = Z[y, x, sel].mean() * 2 * ZR
    # snap each part to its own ramps (OKLab nearest), its light lifted a touch (pixel art reads brighter than renders)
    outc = np.zeros((H, W, 3), np.float32)
    for i, (_o, mk) in enumerate(parts):
        sel = part == i
        if not sel.any():
            continue
        pal = ramp_cols(MATS_RAMPS[mk])
        pl = oklab(lin(pal))
        c = oklab(np.clip(col[sel] * EXPO.get(mk, 1.0), 0, 1))
        d = ((c[:, None, :] - pl[None, :, :]) ** 2 * np.array([1.0, 2.2, 2.2])).sum(-1)
        outc[sel] = pal[d.argmin(1)]
    # lone pixels fold into the colour most of their part's neighbours have
    for _ in range(1):
        o2 = outc.copy()
        for y in range(1, H - 1):
            for x in range(1, W - 1):
                if part[y, x] < 0:
                    continue
                nb = [(y + dy, x + dx) for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)) if part[y + dy, x + dx] == part[y, x]]
                if len(nb) < 3:
                    continue
                same = sum(1 for p in nb if (outc[p] == outc[y, x]).all())
                if same == 0:
                    vals = [tuple(outc[p]) for p in nb]
                    o2[y, x] = max(set(vals), key=vals.count)
        outc = o2
    # the ink: where a nearer part stands over a farther one, the farther one's edge pixel darkens: to its ramp's
    # darkest steps against another material, a softer step against its own (a rib on its shell)
    line = np.zeros((H, W), bool)
    soft = np.zeros((H, W), bool)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        for y in range(H):
            for x in range(W):
                p = part[y, x]
                yy, xx = y + dy, x + dx
                if p < 0 or not (0 <= yy < H and 0 <= xx < W):
                    continue
                q = part[yy, xx]
                if q >= 0 and q != p and parts[q][1] != parts[p][1] and zz[yy, xx] > zz[y, x] + 0.05:
                    line[y, x] = True
                elif q >= 0 and q != p and zz[yy, xx] > zz[y, x] + 0.16:
                    soft[y, x] = True
    for i, (_o, mk) in enumerate(parts):
        r = ramp_cols(MATS_RAMPS[mk][:1])
        sel = line & (part == i)
        outc[sel] = r[1]
        sel = soft & ~line & (part == i)
        if sel.any():
            # a step darker than it was, at least two steps from the bottom
            for y, x in zip(*np.nonzero(sel)):
                k = int(((r - outc[y, x]) ** 2).sum(1).argmin())
                outc[y, x] = r[max(2, k - 2)] if k > 2 else r[2]
    A = part >= 0
    img = np.zeros((H, W, 4), np.uint8)
    P = np.pad(A, 1)                                                # (no wrap round the sprite's edges)
    ring = P[1:-1, 1:-1] | P[:-2, 1:-1] | P[2:, 1:-1] | P[1:-1, :-2] | P[1:-1, 2:]
    img[ring & ~A] = (8, 9, 11, 255)
    img[A, :3] = (outc[A] * 255 + 0.5).astype(np.uint8); img[A, 3] = 255
    Image.fromarray(img, 'RGBA').save(out_png, optimize=True)


MATS_RAMPS = {}
EXPO = {"yellow": 0.82, "label": 1.3, "wool": 0.95, "specimen": 0.8, "skin": 1.25}            # per material exposure before snapping (the paint keeps its mid steps; the crest takes the light)


def shoot(name, out_dir):
    fn, rot, margin = JOBS[name]
    reset(); light()
    parts = fn()
    for k, (_m, rs) in mats().items():
        MATS_RAMPS[k] = rs
    objs = [o for o, _ in parts]
    frame(objs, rot, margin + (0.07 if SIZE < 64 else 0.0))       # the outline needs its pixel at the small size too
    os.makedirs(TMP, exist_ok=True)
    cp, ip = os.path.join(TMP, name + '_c4.png'), os.path.join(TMP, name + '_i4.png')
    bpy.context.scene.render.filepath = cp
    bpy.ops.render.render(write_still=True)
    id_render(ip, objs)
    os.makedirs(out_dir, exist_ok=True)
    reduce(cp, ip, parts, os.path.join(out_dir, name + ('' if SIZE == 64 else '@%d' % SIZE) + '.png'))
    print('icon', name, flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    out = OUT
    if '--out' in args:
        out = os.path.abspath(args[args.index('--out') + 1]); del args[args.index('--out'):args.index('--out') + 2]
    for n in [a for a in args if not a.startswith('-')] or list(JOBS):
        shoot(n, out)
