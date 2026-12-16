"""RENDERED ICONS · Blender-built models for the icon subjects the game has no 3D model of (the HUD controls and the
items it drew only as pictures), and the .glb models the export cannot reach (implants, the burner, the pod, a worker).
BUILT: key -> (build(bpy), camera pitch). Each build adds its objects to the scene at real-ish size (metres, Blender
Z up, its front toward -Y), already turned to its 3/4 icon yaw; blcap.render_glb fits and lights it like the exports.

Materials are plain Principled ones with a job each: painted steel wears to bare steel on its convex edges (an inside
AO edge mask broken by noise), brass and steel are metals with rubbed highlights, glass transmits, paper and cloth
carry a fine weave; blcap.finish_material adds the shared contact grime, grain and bevelled edges on top."""
import math
import os

import px

REPO = px.REPO
YAW = 0.62
BUILT = {}


def _lin(c):
    c = [v / 255.0 for v in c]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def mat(bpy, name, col, rough=0.55, metal=0.0, wear=None, glass=False, emit=0.0, weave=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    P = N['Principled BSDF']
    P.inputs['Base Color'].default_value = (*_lin(col), 1)
    P.inputs['Roughness'].default_value = rough
    P.inputs['Metallic'].default_value = metal
    if glass:
        P.inputs['Transmission Weight'].default_value = 1.0
        P.inputs['IOR'].default_value = 1.47
    if emit:
        P.inputs['Emission Color'].default_value = (*_lin(col), 1)
        P.inputs['Emission Strength'].default_value = emit
    if wear:                                   # paint rubbed to bare metal on the convex edges, in patches
        ao = N.new('ShaderNodeAmbientOcclusion')
        ao.inside, ao.only_local, ao.samples = True, True, 8
        ao.inputs['Distance'].default_value = 0.012
        noi = N.new('ShaderNodeTexNoise')
        noi.inputs['Scale'].default_value = 60.0
        noi.inputs['Detail'].default_value = 10.0
        mul = N.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        L.new(ao.outputs['AO'], mul.inputs[0])
        L.new(noi.outputs['Fac'], mul.inputs[1])
        ramp = N.new('ShaderNodeMapRange')
        ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = 0.42, 0.36
        L.new(mul.outputs[0], ramp.inputs['Value'])
        mx = N.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        L.new(ramp.outputs['Result'], mx.inputs[0])
        mx.inputs[6].default_value = (*_lin(col), 1)
        mx.inputs[7].default_value = (*_lin(wear), 1)
        L.new(mx.outputs[2], P.inputs['Base Color'])
        mm = N.new('ShaderNodeMapRange')
        mm.inputs['To Min'].default_value, mm.inputs['To Max'].default_value = metal, 0.85
        L.new(ramp.outputs['Result'], mm.inputs['Value'])
        L.new(mm.outputs['Result'], P.inputs['Metallic'])
    if weave:                                  # a fine woven / fibrous grain in the colour
        wv = N.new('ShaderNodeTexWave')
        wv.inputs['Scale'].default_value = 90.0
        wv.inputs['Distortion'].default_value = 3.0
        mr = N.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 0.82, 1.04
        L.new(wv.outputs['Fac'], mr.inputs['Value'])
        mx = N.new('ShaderNodeMix')
        mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
        mx.inputs[0].default_value = 1.0
        mx.inputs[6].default_value = (*_lin(col), 1)
        L.new(mr.outputs['Result'], mx.inputs[7])
        L.new(mx.outputs[2], P.inputs['Base Color'])
    return m


def _fin(bpy, o, m, bevel=0.0, segs=2, smooth=True, angle=0.6):
    if m is not None:
        o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('bv', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, segs, 'ANGLE'
    if smooth:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=angle)
        except Exception:
            bpy.ops.object.shade_smooth()
        o.select_set(False)
    return o


def cyl(bpy, r, h, at, m, rot=(0, 0, 0), n=32, bevel=0.0, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=at, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2, depth=h, location=at, rotation=rot)
    return _fin(bpy, bpy.context.active_object, m, bevel)


def box(bpy, s, at, m, rot=(0, 0, 0), bevel=0.0, segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
    o = bpy.context.active_object
    o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _fin(bpy, o, m, bevel, segs)


def ball(bpy, r, at, m, scale=(1, 1, 1), segs=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=segs // 2, radius=r, location=at)
    o = bpy.context.active_object
    o.scale = scale
    return _fin(bpy, o, m)


def ring(bpy, R, r, at, m, rot=(0, 0, 0), n=40):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=n, minor_segments=12, location=at, rotation=rot)
    return _fin(bpy, bpy.context.active_object, m)


def prism(bpy, pts, depth, at, m, rot=(0, 0, 0), bevel=0.01):
    """a flat outline (x, z pairs) extruded `depth` along y"""
    import bmesh
    me = bpy.data.meshes.new('pr')
    bm = bmesh.new()
    vs = [bm.verts.new((x, -depth / 2, z)) for x, z in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.y += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = bpy.data.objects.new('pr', me)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = at, rot
    return _fin(bpy, o, m, bevel, 3, angle=0.5)


def bolt(bpy, at, m, r=0.035, rot=(0, 0, 0), n=6):
    return cyl(bpy, r, r * 0.7, at, m, rot=rot, n=n, bevel=r * 0.15)


def _turn(bpy, objs, yaw=YAW):
    from mathutils import Matrix
    for o in objs:
        if o.parent is None:
            o.matrix_world = Matrix.Rotation(yaw, 4, 'Z') @ o.matrix_world


def built(key, pitch=0.5, yaw=YAW):
    def deco(f):
        def run(bpy):
            before = set(bpy.context.scene.objects)
            f(bpy)
            _turn(bpy, [o for o in bpy.context.scene.objects if o not in before], yaw)
        BUILT[key] = (run, pitch)
        return f
    return deco


def _cluster(bpy, new, loose=False):
    """an asset pack laid out in a row (cable runs, duct pieces, stray screws): keep the biggest piece and what
    touches it"""
    from mathutils import Vector
    for o in [o for o in new if loose and o.type == 'MESH' and len(o.data.vertices) < 200000]:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.separate(type='LOOSE')
        bpy.ops.object.mode_set(mode='OBJECT')
    new = [o for o in bpy.context.scene.objects if o.type == 'MESH'] if loose else new
    bpy.context.view_layer.update()
    box = {}
    for o in new:
        if o.type == 'MESH' and len(o.data.vertices):
            vs = o.data.vertices
            ws = [o.matrix_world @ vs[i].co for i in range(0, len(vs), max(1, len(vs) // 400))]
            lo = Vector((min(w.x for w in ws), min(w.y for w in ws), min(w.z for w in ws)))
            hi = Vector((max(w.x for w in ws), max(w.y for w in ws), max(w.z for w in ws)))
            box[o] = ((lo + hi) / 2, (hi - lo).length)
    if len(box) < 2:
        return
    big = max(box, key=lambda o: box[o][1])
    c, d = box[big]
    for o, (cc, dd) in box.items():
        if o is not big and (cc - c).length > 0.4 * d + 0.3 * dd:
            bpy.data.objects.remove(o, do_unlink=True)


def from_glb(key, path, pitch=0.5, yaw=YAW, keep=None, cluster=False):
    def run(bpy):
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, path))
        new = [o for o in bpy.context.scene.objects if o not in before]
        if cluster:
            _cluster(bpy, new, cluster == 'loose')
            new = [o for o in bpy.context.scene.objects if o not in before]
        if keep:                                # only a named node's subtree (a tool off its mount)
            for o in new:
                chain, p = [o.name], o.parent
                while p:
                    chain.append(p.name)
                    p = p.parent
                if not any(k in n for n in chain for k in keep):
                    bpy.data.objects.remove(o, do_unlink=True)
            new = [o for o in bpy.context.scene.objects if o not in before]
        _turn(bpy, new, yaw)
    BUILT[key] = (run, pitch)


# ------------------------------------------------------------------ models the game already has as .glb files
from_glb('item:neural_tab', 'public/models/v9/implant_tab.glb')
from_glb('item:cortex_chip', 'public/models/v9/implant_chip.glb')
from_glb('item:cortex_lattice', 'public/models/v9/implant_lattice.glb')
from_glb('item:mind_crown', 'public/models/v9/implant_crown.glb')
from_glb('item:burner_engine', 'public/models/v9/burner.glb', yaw=-0.67)
from_glb('item:fodder', 'public/models/v9/prop_fodder_sack.glb')
from_glb('hud:pod', 'public/models/colony/pod.glb', pitch=0.42, yaw=-0.6)
from_glb('hud:worker', 'public/models/v9/unit07_hauler.glb', pitch=0.35, yaw=0.5)

# ------------------------------------------------------------------ palettes (muted, real-world)
STEEL, DARK, BRASS, RUST = (150, 152, 150), (64, 68, 70), (176, 140, 72), (112, 72, 46)
OLIVE, CORAL, CREAM, PAPER = (98, 104, 70), (168, 70, 52), (222, 214, 190), (214, 204, 178)


@built('hud:pause', pitch=0.3, yaw=0.32)
def _pause(bpy):
    p = mat(bpy, 'bar', DARK, 0.5, 0.2, wear=STEEL)
    s = mat(bpy, 'bolt', STEEL, 0.35, 1.0)
    for x in (-0.16, 0.16):
        box(bpy, (0.17, 0.1, 0.72), (x, 0, 0), p, bevel=0.018, segs=3)
        for z in (-0.27, 0.27):
            bolt(bpy, (x, -0.052, z), s, r=0.03, rot=(math.pi / 2, 0, 0.3 + z))


def _speed(n):
    def f(bpy):
        b = mat(bpy, 'brass', BRASS, 0.38, 1.0)
        w = 0.34
        x0 = -(n - 1) * w * 0.32
        for i in range(n):
            prism(bpy, [(-0.17, -0.3), (0.2, 0.0), (-0.17, 0.3)], 0.09, (x0 + i * w * 0.64, 0, 0), b, bevel=0.016)
    return f


for _n in (1, 2, 3):
    built('hud:x%d' % _n, pitch=0.3, yaw=0.32)(_speed(_n))


@built('hud:close', pitch=0.3, yaw=0.3)
def _close(bpy):
    p = mat(bpy, 'red', CORAL, 0.5, 0.1, wear=STEEL)
    s = mat(bpy, 'bolt', STEEL, 0.35, 1.0)
    for a in (0.785, -0.785):
        box(bpy, (0.82, 0.09, 0.16), (0, 0, 0), p, rot=(0, a, 0), bevel=0.016, segs=3)
    bolt(bpy, (0, -0.055, 0), s, r=0.045, rot=(math.pi / 2, 0, 0))


@built('hud:battery', pitch=0.45)
def _battery(bpy):
    body = mat(bpy, 'case', (58, 62, 60), 0.6, 0.0)
    band = mat(bpy, 'band', (196, 160, 60), 0.5, 0.0, wear=(70, 66, 58))
    lead = mat(bpy, 'lead', (120, 122, 118), 0.4, 1.0)
    red, blk = mat(bpy, 'red', CORAL, 0.45), mat(bpy, 'blk', (30, 30, 30), 0.5)
    box(bpy, (0.62, 0.36, 0.42), (0, 0, 0.21), body, bevel=0.02, segs=3)
    box(bpy, (0.64, 0.38, 0.06), (0, 0, 0.45), body, bevel=0.012)
    box(bpy, (0.625, 0.365, 0.1), (0, 0, 0.2), band, bevel=0.01)
    for x, c in ((-0.19, red), (0.19, blk)):
        cyl(bpy, 0.045, 0.07, (x, 0.02, 0.51), lead, n=20, bevel=0.006)
        cyl(bpy, 0.06, 0.02, (x, 0.02, 0.485), c, n=20, bevel=0.005)
    for x in (-0.06, 0.06):                     # vent caps
        cyl(bpy, 0.03, 0.02, (x, -0.05, 0.49), blk, n=12)


@built('hud:o2', pitch=0.42)
def _o2(bpy):
    body = mat(bpy, 'blue', (66, 92, 112), 0.5, 0.15, wear=STEEL)
    white = mat(bpy, 'white', (210, 206, 194), 0.5, 0.0, wear=STEEL)
    br = mat(bpy, 'brass', BRASS, 0.35, 1.0)
    cyl(bpy, 0.16, 0.62, (0, 0, 0.31), body, n=40, bevel=0.03)
    ball(bpy, 0.16, (0, 0, 0.62), white, scale=(1, 1, 0.72))
    cyl(bpy, 0.05, 0.08, (0, 0, 0.75), br, n=20, bevel=0.006)
    cyl(bpy, 0.028, 0.12, (0.07, 0, 0.77), br, rot=(0, math.pi / 2, 0), n=14)
    ring(bpy, 0.055, 0.012, (0, 0, 0.83), mat(bpy, 'wheel', (40, 44, 44), 0.5, 0.6))
    ring(bpy, 0.165, 0.012, (0, 0, 0.08), mat(bpy, 'foot', DARK, 0.6, 0.4))


@built('hud:globe', pitch=0.4)
def _globe(bpy):
    sea = mat(bpy, 'globe', (70, 96, 110), 0.45)
    # land masses: a noise threshold paints muted olive and sand over the sea
    nt = sea.node_tree
    N, L = nt.nodes, nt.links
    P = N['Principled BSDF']
    noi = N.new('ShaderNodeTexNoise')
    noi.inputs['Scale'].default_value = 2.6
    noi.inputs['Detail'].default_value = 6.0
    cr = N.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].position, cr.color_ramp.elements[1].position = 0.52, 0.56
    cr.color_ramp.elements[0].color = (*_lin((62, 88, 104)), 1)
    cr.color_ramp.elements[1].color = (*_lin((122, 124, 84)), 1)
    L.new(noi.outputs['Fac'], cr.inputs['Fac'])
    L.new(cr.outputs['Color'], P.inputs['Base Color'])
    br = mat(bpy, 'brass', BRASS, 0.35, 1.0)
    wood = mat(bpy, 'wood', (92, 62, 40), 0.6, weave=True)
    ball(bpy, 0.3, (0, 0, 0.42), sea, segs=48)
    ring(bpy, 0.335, 0.014, (0, 0, 0.42), br, rot=(math.pi / 2, 0.4, 0), n=56)
    cyl(bpy, 0.016, 0.12, (0, 0, 0.06), br, n=12)
    cyl(bpy, 0.17, 0.05, (0, 0, 0.025), wood, n=40, bevel=0.012)


@built('item:steam', pitch=0.45)
def _steam(bpy):
    st = mat(bpy, 'steel', (126, 128, 124), 0.35, 1.0)
    pnt = mat(bpy, 'paint', (150, 64, 48), 0.5, 0.1, wear=(126, 128, 124))
    gl = mat(bpy, 'glass', (230, 236, 236), 0.05, glass=True)
    face = mat(bpy, 'dial', CREAM, 0.6)
    cyl(bpy, 0.17, 0.5, (0, 0, 0.27), pnt, n=40, bevel=0.03)
    ball(bpy, 0.17, (0, 0, 0.52), pnt, scale=(1, 1, 0.5))
    ball(bpy, 0.17, (0, 0, 0.02), st, scale=(1, 1, 0.3))
    cyl(bpy, 0.04, 0.16, (0, 0, 0.64), st, n=16)
    cyl(bpy, 0.09, 0.04, (0, -0.02, 0.73), st, rot=(math.pi / 2, 0, 0), n=32, bevel=0.006)
    cyl(bpy, 0.075, 0.012, (0, -0.045, 0.73), face, rot=(math.pi / 2, 0, 0), n=32)
    cyl(bpy, 0.08, 0.01, (0, -0.052, 0.73), gl, rot=(math.pi / 2, 0, 0), n=32)
    box(bpy, (0.006, 0.004, 0.06), (0.015, -0.054, 0.745), mat(bpy, 'needle', (40, 30, 26), 0.5), rot=(0, -0.6, 0))
    for z in (0.12, 0.42):
        ring(bpy, 0.172, 0.012, (0, 0, z), st)


@built('item:grass', pitch=0.45, yaw=0.2)
def _grass(bpy):
    """a sheaf of cut grass: blades fanning up from a tied waist, leaning a little to the right"""
    import bmesh
    import random
    rnd = random.Random(7)
    cols = [(132, 146, 70), (150, 152, 82), (112, 128, 60), (170, 160, 98), (126, 120, 66)]
    ms = [mat(bpy, 'blade%d' % i, c, 0.6) for i, c in enumerate(cols)]
    for i in range(70):
        me = bpy.data.meshes.new('b')
        bm = bmesh.new()
        a = rnd.uniform(0, math.tau)
        r0 = rnd.uniform(0.0, 0.07)
        spread = rnd.uniform(0.08, 0.26)
        L = rnd.uniform(0.62, 0.95)
        w = rnd.uniform(0.012, 0.022)
        droop = rnd.uniform(0.0, 0.12)
        prev = None
        for s in range(7):
            t = s / 6
            waist = 1 - math.exp(-((t - 0.3) ** 2) / 0.02) * 0.65        # pinched at the tie
            r = r0 * waist + max(0.0, t - 0.3) * spread
            z = t * L - droop * max(0.0, t - 0.7) ** 2 * 6
            cx, cy = math.cos(a) * r, math.sin(a) * r
            ww = w * (1 - t * 0.9)
            v0 = bm.verts.new((cx - math.sin(a) * ww, cy + math.cos(a) * ww, z))
            v1 = bm.verts.new((cx + math.sin(a) * ww, cy - math.cos(a) * ww, z))
            if prev:
                bm.faces.new((prev[0], prev[1], v1, v0))
            prev = (v0, v1)
        bm.to_mesh(me)
        o = bpy.data.objects.new('blade', me)
        bpy.context.scene.collection.objects.link(o)
        o.data.materials.append(ms[i % len(ms)])
        sol = o.modifiers.new('s', 'SOLIDIFY')
        sol.thickness = 0.005
        o.rotation_euler = (0, 0.42, 0)
    twine = mat(bpy, 'twine', (156, 120, 78), 0.8, weave=True)
    for dz in (0.0, 0.026):
        o = ring(bpy, 0.042, 0.011, (0, 0, 0.27 * 0.95 + dz), twine)
        o.rotation_euler = (0, 0.42, 0)
        o.location = (math.sin(0.42) * (0.26 + dz), 0, math.cos(0.42) * (0.26 + dz))


@built('item:wool', pitch=0.45)
def _wool(bpy):
    import random
    rnd = random.Random(3)
    w = mat(bpy, 'wool', (216, 206, 182), 0.9, weave=True)
    w2 = mat(bpy, 'wool2', (200, 190, 166), 0.9, weave=True)
    ball(bpy, 0.27, (0, 0, 0.3), w2, segs=32)
    for i in range(22):
        ring(bpy, 0.275, 0.018, (0, 0, 0.3), w if i % 3 else w2,
             rot=(rnd.uniform(0, math.pi), rnd.uniform(0, math.pi), rnd.uniform(0, math.pi)), n=48)
    # the loose end trailing to the ground
    bpy.ops.curve.primitive_bezier_curve_add(location=(0, 0, 0))
    c = bpy.context.active_object
    pts = c.data.splines[0].bezier_points
    pts[0].co, pts[0].handle_left, pts[0].handle_right = (0.2, -0.1, 0.18), (0.2, -0.1, 0.25), (0.25, -0.15, 0.05)
    pts[1].co, pts[1].handle_left, pts[1].handle_right = (0.5, -0.05, 0.01), (0.4, -0.15, 0.0), (0.6, 0.0, 0.0)
    c.data.bevel_depth = 0.016
    c.data.materials.append(w)


@built('item:oil', pitch=0.45)
def _oil(bpy):
    pnt = mat(bpy, 'drum', (60, 74, 64), 0.5, 0.1, wear=(118, 120, 116))
    band = mat(bpy, 'band', (184, 150, 70), 0.5, 0.1, wear=(118, 120, 116))
    st = mat(bpy, 'steel', (120, 122, 118), 0.4, 1.0)
    oil = mat(bpy, 'oil', (30, 24, 16), 0.08)
    cyl(bpy, 0.22, 0.6, (0, 0, 0.3), pnt, n=48, bevel=0.012)
    cyl(bpy, 0.222, 0.12, (0, 0, 0.3), band, n=48)
    for z in (0.15, 0.45):
        ring(bpy, 0.222, 0.012, (0, 0, z), pnt, n=48)
    ring(bpy, 0.21, 0.014, (0, 0, 0.6), st, n=48)
    cyl(bpy, 0.035, 0.03, (0.1, -0.06, 0.61), st, n=6, bevel=0.004)
    cyl(bpy, 0.025, 0.02, (-0.1, 0.05, 0.605), st, n=6, bevel=0.003)
    ball(bpy, 0.07, (0.0, 0.0, 0.597), oil, scale=(1.2, 0.9, 0.06))     # a spill on the lid
    ball(bpy, 0.035, (0.2, -0.08, 0.55), oil, scale=(0.4, 0.4, 1.6))     # a run down the side


@built('item:fertilizer', pitch=0.5)
def _fert(bpy):
    sack = mat(bpy, 'sack', (186, 168, 128), 0.85, weave=True)
    band = mat(bpy, 'band', (92, 112, 72), 0.8, weave=True)
    o = box(bpy, (0.42, 0.24, 0.6), (0, 0, 0.3), sack, bevel=0.09, segs=5)
    sub = o.modifiers.new('sd', 'SUBSURF')
    sub.levels = sub.render_levels = 2
    box(bpy, (0.4, 0.1, 0.1), (0, 0, 0.64), sack, bevel=0.02)            # the folded, sewn top
    box(bpy, (0.43, 0.25, 0.12), (0, 0, 0.32), band, bevel=0.05, segs=4).modifiers.new('sd', 'SUBSURF')
    ring(bpy, 0.012, 0.004, (0.0, -0.05, 0.64), mat(bpy, 'thread', (90, 70, 50), 0.8))


@built('item:cloth', pitch=0.55)
def _cloth(bpy):
    cols = [(132, 104, 74), (96, 108, 116), (150, 136, 100)]
    for i, c in enumerate(cols):
        o = box(bpy, (0.6, 0.42, 0.08), (0.012 * i, -0.01 * i, 0.04 + i * 0.085), mat(bpy, 'cl%d' % i, c, 0.95, weave=True),
                rot=(0, 0, 0.05 * (i - 1)), bevel=0.035, segs=4)
        sd = o.modifiers.new('sd', 'SUBSURF')
        sd.levels = sd.render_levels = 1


@built('item:paper', pitch=0.55)
def _paper(bpy):
    p = mat(bpy, 'paper', PAPER, 0.8)
    p2 = mat(bpy, 'paper2', (198, 188, 160), 0.8)
    for i in range(7):
        box(bpy, (0.5, 0.36, 0.012), (0.005 * ((i * 7) % 3 - 1), 0.004 * ((i * 5) % 3 - 1), 0.006 + i * 0.013),
            p if i % 2 else p2, rot=(0, 0, 0.03 * ((i * 3) % 5 - 2)), bevel=0.002)
    tw = mat(bpy, 'twine', (150, 112, 72), 0.8, weave=True)
    box(bpy, (0.02, 0.37, 0.1), (0.08, 0, 0.05), tw, bevel=0.004)
    box(bpy, (0.51, 0.02, 0.1), (0, 0.04, 0.05), tw, bevel=0.004)
    lines = mat(bpy, 'ink', (70, 66, 60), 0.7)
    for k in range(4):
        box(bpy, (0.26 - 0.04 * (k % 2), 0.01, 0.002), (-0.06, -0.1 + k * 0.045, 0.098), lines)


@built('item:ink', pitch=0.45)
def _ink(bpy):
    gl = mat(bpy, 'glass', (200, 214, 210), 0.04, glass=True)
    ink = mat(bpy, 'ink', (24, 28, 44), 0.1)
    cap = mat(bpy, 'cap', (40, 40, 40), 0.45, 0.2, wear=(120, 120, 116))
    lab = mat(bpy, 'label', CREAM, 0.7, weave=True)
    box(bpy, (0.34, 0.34, 0.26), (0, 0, 0.13), gl, bevel=0.05, segs=4)
    box(bpy, (0.3, 0.3, 0.17), (0, 0, 0.1), ink, bevel=0.04, segs=3)
    cyl(bpy, 0.08, 0.06, (0, 0, 0.29), gl, n=24)
    cyl(bpy, 0.09, 0.08, (0, 0, 0.35), cap, n=24, bevel=0.01)
    box(bpy, (0.24, 0.01, 0.12), (0, -0.172, 0.13), lab, bevel=0.003)


@built('item:tissue_sample', pitch=0.6)
def _tissue(bpy):
    gl = mat(bpy, 'glass', (214, 226, 224), 0.03, glass=True)
    t = mat(bpy, 'tissue', (178, 98, 92), 0.35)
    gel = mat(bpy, 'gel', (196, 176, 120), 0.25)
    cyl(bpy, 0.3, 0.07, (0, 0, 0.035), gl, n=56, bevel=0.006)
    cyl(bpy, 0.28, 0.02, (0, 0, 0.015), gel, n=56)
    o = ball(bpy, 0.12, (0.03, 0.02, 0.04), t, scale=(1.2, 0.85, 0.35), segs=24)
    d = o.modifiers.new('d', 'DISPLACE')
    tx = bpy.data.textures.new('n', 'CLOUDS')
    tx.noise_scale = 0.06
    d.texture, d.strength = tx, 0.03
    cyl(bpy, 0.305, 0.03, (0, 0, 0.085), gl, n=56, bevel=0.005)        # the lid, set on top


@built('item:reagent', pitch=0.42)
def _reagent(bpy):
    amber = mat(bpy, 'amber', (120, 70, 30), 0.04, glass=True)
    liq = mat(bpy, 'liq', (110, 60, 26), 0.1)
    lab = mat(bpy, 'label', CREAM, 0.7, weave=True)
    stop = mat(bpy, 'stopper', (196, 200, 196), 0.15, glass=True)
    cyl(bpy, 0.15, 0.36, (0, 0, 0.18), amber, n=40, bevel=0.03)
    cyl(bpy, 0.135, 0.26, (0, 0, 0.14), liq, n=40)
    cyl(bpy, 0.15, 0.1, (0, 0, 0.41), amber, n=40, r2=0.05)
    cyl(bpy, 0.05, 0.07, (0, 0, 0.49), amber, n=24)
    cyl(bpy, 0.06, 0.06, (0, 0, 0.55), stop, n=24, r2=0.04)
    cyl(bpy, 0.152, 0.14, (0, 0, 0.2), lab, n=40)
    box(bpy, (0.1, 0.01, 0.012), (0, -0.155, 0.22), mat(bpy, 'ink', (60, 56, 50), 0.7))


@built('item:gene_vial', pitch=0.42)
def _vial(bpy):
    gl = mat(bpy, 'glass', (214, 226, 224), 0.03, glass=True)
    liq = mat(bpy, 'liq', (110, 150, 92), 0.1)
    cap = mat(bpy, 'cap', (130, 132, 128), 0.35, 1.0)
    rub = mat(bpy, 'rubber', (40, 42, 40), 0.7)
    for i, x in enumerate((-0.11, 0.11)):
        cyl(bpy, 0.06, 0.5, (x, 0, 0.29), gl, n=32, bevel=0.02)
        cyl(bpy, 0.05, 0.3 - 0.08 * i, (x, 0, 0.2 - 0.04 * i), liq, n=32)
        cyl(bpy, 0.066, 0.08, (x, 0, 0.57), cap, n=32, bevel=0.006)
    box(bpy, (0.42, 0.2, 0.1), (0, 0, 0.05), rub, bevel=0.02, segs=3)


# ------------------------------------------------------------------ the Poly Haven deco pieces from their own files
# (the export's copy samples the game's runtime deco atlas, which fills in only as each texture arrives)
def _ph():
    import json
    d, sj = os.path.join(REPO, 'public', 'models', 'deco', 'ph'), os.path.join(px.HERE, 'r3d', 'subjects.json')
    pick = json.load(open(sj)) if os.path.exists(sj) else {}       # only the pickable kinds have icons
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if f.endswith('.glb') and 'deco:' + f[:-4].lower() in pick:
            from_glb('deco:' + f[:-4].lower(), os.path.join('public', 'models', 'deco', 'ph', f),
                     cluster='loose' if f.startswith(('modular_', 'metal_trash')) else 'obj')


_ph()
