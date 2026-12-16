"""THE DOCK ICONS, REMADE (sample: BUILD). Each icon is a properly modelled low-poly prop (revolved shells, ribs, real
fittings), lit like a product shot (a warm key from the top left, a cool sky fill, a rim from behind) and rendered at
4x. The 4x render is then reduced to pixel art PART BY PART: every 4 x 4 block takes the part that covers most of it and
only that part's samples (so parts never smear into each other), each part's colour snaps to its own hand-made ramps
from the master palette (src/art/palette.ts via tools/blender/tex.py: hue-shifted, no noise), lone pixels fold into
their neighbours, a dark line runs where a nearer part overlaps a farther one, and a black ring closes the silhouette.

    tools/blender/.venv/bin/python tools/blender/ui_v1/icon_pro.py [ids...] [--out DIR]

Writes <id>.png (64 x 64) into tools/icons/blender (or --out), which tools12.py gen() packs into src/ui/icons8/bl.gen.ts.
"""
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(HERE, '..'))
import tex  # noqa: E402

SIZE, SS = 64, 4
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


def principled(name, col, rough=0.5, metal=0.0, emit=None, chips=None, ao=0.6):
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
        b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = 1.4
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


def tube(name, pts, r, mat, n=8):
    """a tube along points (a curve with a round bevel)"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 4)
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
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
    ring = np.zeros((H, W), bool)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy and dx:
                continue
            ring |= np.roll(np.roll(A, dy, 0), dx, 1)
    img[ring & ~A] = (8, 9, 11, 255)
    img[A, :3] = (outc[A] * 255 + 0.5).astype(np.uint8); img[A, 3] = 255
    Image.fromarray(img, 'RGBA').save(out_png, optimize=True)


MATS_RAMPS = {}
EXPO = {"yellow": 0.82, "label": 1.3}            # per material exposure before snapping (the paint keeps its mid steps; the crest takes the light)


def shoot(name, out_dir):
    fn, rot, margin = JOBS[name]
    reset(); light()
    parts = fn()
    for k, (_m, rs) in mats().items():
        MATS_RAMPS[k] = rs
    objs = [o for o, _ in parts]
    frame(objs, rot, margin)
    os.makedirs(TMP, exist_ok=True)
    cp, ip = os.path.join(TMP, name + '_c4.png'), os.path.join(TMP, name + '_i4.png')
    bpy.context.scene.render.filepath = cp
    bpy.ops.render.render(write_still=True)
    id_render(ip, objs)
    os.makedirs(out_dir, exist_ok=True)
    reduce(cp, ip, parts, os.path.join(out_dir, name + '.png'))
    print('icon', name, flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    out = OUT
    if '--out' in args:
        out = os.path.abspath(args[args.index('--out') + 1]); del args[args.index('--out'):args.index('--out') + 2]
    for n in [a for a in args if not a.startswith('-')] or list(JOBS):
        shoot(n, out)
