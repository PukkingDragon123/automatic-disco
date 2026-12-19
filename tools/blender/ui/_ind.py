"""Industrial UI kit for Blender: scene, camera, light, materials and mesh helpers shared by tools/blender/ui/*.py.

Materials: worn painted steel (paint over a rust-red primer, chipped to bare metal at edges, hairline scratches,
grime in crevices), brushed metal, glass lenses. Their noise is 4D noise sampled on a torus, so it repeats exactly
every P units in x and y: a 9-slice plate whose edge and centre spans are P long tiles with no seam. Renders are
Cycles on the CPU with a transparent film and the Standard view transform (colours as painted)."""
import math
import os

import bpy  # noqa: I001 (bpy first: it makes bmesh importable)
import bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(REPO, 'public', 'ui', 'ind')
FONT = {k: os.path.join(OUT, 'fonts', f) for k, f in
        {'stencil': 'big-shoulders-stencil-800.woff2', 'saira': 'saira-stencil-one.woff2', 'ops': 'black-ops-one.woff2'}.items()}
TAU = math.tau
# POLISH 3 pixel style (the binding art direction: low poly, crisp pixel-art textures, black outlines, integer-scale
# display). PIX['texel'] texels a unit snaps every procedural texture to a grid (readable clusters, no smooth photo
# gradients); PIX['low'] cuts circle and bevel segments and shades flat; render() then finishes the sprite as pixel art
# (hard alpha, a per-sprite hue-kept palette, a 1 px black outline). Off (texel 0) keeps the old smooth renders.
PIX = {'texel': 0, 'low': False, 'colors': 48, 'grain': 0.0, 'tile': 1}   # grain: wear strength, tile: repeat k P (V1 kit; 0 / 1 = off)

PAL = {'olive': '#59613a', 'grey': '#6a7175', 'yellow': '#e0a814', 'dark': '#33373a', 'orange': '#d4601d',
       'red': '#a5291f', 'green': '#3d7e3e', 'blue': '#285c99', 'cream': '#e2d9bd', 'alu': '#b4b8b8', 'black': '#1b1d1e'}


def srgb(h, k=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(min(1.0, k * (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4)) for x in c) + (1.0,)


def reset(samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.resolution_percentage = 100
    # the world: a soft grey dome, brighter overhead and towards the top of the frame (what the metal reflects)
    w = bpy.data.worlds.new('w')
    sc.world = w
    if w.node_tree is None:
        w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    bg = N.get('Background') or N.new('ShaderNodeBackground')
    tc, sp = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeSeparateXYZ')
    L.new(tc.outputs['Generated'], sp.inputs[0])
    mx = N.new('ShaderNodeMath')
    mx.operation = 'MULTIPLY_ADD'
    L.new(sp.outputs[1], mx.inputs[0]); mx.inputs[1].default_value = 0.5; mx.inputs[2].default_value = 0.5
    ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; ad.use_clamp = True
    L.new(mx.outputs[0], ad.inputs[0]); L.new(sp.outputs[2], ad.inputs[1])
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.035, 0.038, 0.042, 1)
    ramp.color_ramp.elements[1].color = (0.62, 0.64, 0.66, 1)
    L.new(ad.outputs[0], ramp.inputs[0]); L.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 0.55
    out = N.get('World Output') or N.new('ShaderNodeOutputWorld')
    L.new(bg.outputs[0], out.inputs[0])
    return sc


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def camera(wu, hu, ppu, persp=None):
    """an orthographic camera looking down -Z (screen up = +Y), framing wu x hu units at ppu pixels a unit"""
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = max(wu, hu)
    cam.clip_end = 200
    o = link(bpy.data.objects.new('cam', cam))
    o.location = (0, 0, 40)
    sc.camera = o
    sc.render.resolution_x = round(wu * ppu)
    sc.render.resolution_y = round(hu * ppu)
    return o


def sun(energy=3.4, d=(0.5, -0.62, -1.0), angle=5.0, name='sun'):
    """the key light from the top left of the screen, as on every panel of the kit"""
    L = bpy.data.lights.new(name, 'SUN')
    L.energy = energy
    L.angle = math.radians(angle)
    o = link(bpy.data.objects.new(name, L))
    o.rotation_euler = Vector(d).normalized().to_track_quat('-Z', 'Y').to_euler()
    return o


def area(loc, target, energy, size, name='area'):
    L = bpy.data.lights.new(name, 'AREA')
    L.energy = energy
    L.size = size
    o = link(bpy.data.objects.new(name, L))
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).normalized().to_track_quat('-Z', 'Y').to_euler()
    return o


def render(path):
    sc = bpy.context.scene
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sc.render.filepath = path
    if PIX['texel']:
        sc.cycles.filter_width = 0.75
    bpy.ops.render.render(write_still=True)
    if PIX['texel']:
        pixfin(path)
    print('wrote', os.path.relpath(path, REPO), sc.render.resolution_x, 'x', sc.render.resolution_y, flush=True)


# ------------------------------------------------------------------ shapes (2D outlines, counter-clockwise)

def pixfin(path, colors=None, outline=True):
    """finish a render as pixel art: hard alpha, one palette for the sprite (median cut, no dither: flat clusters),
    a 1 px black outline round the silhouette"""
    from PIL import Image, ImageFilter
    im = Image.open(path).convert('RGBA')
    a = im.split()[3].point(lambda v: 255 if v >= 110 else 0)
    rgb = Image.new('RGB', im.size, (0, 0, 0)); rgb.paste(im.convert('RGB'), mask=a)
    q = rgb.quantize(colors=colors or PIX['colors'], method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    if outline:
        ring = a.filter(ImageFilter.MaxFilter(3))
        out.paste((6, 7, 8, 255), mask=ring)
    out.paste(q, mask=a)
    out.save(path)


def rect(w, h, ch=0.0, cx=0.0, cy=0.0):
    a, b = w / 2, h / 2
    if ch <= 0:
        p = [(-a, -b), (a, -b), (a, b), (-a, b)]
    else:
        p = [(-a + ch, -b), (a - ch, -b), (a, -b + ch), (a, b - ch), (a - ch, b), (-a + ch, b), (-a, b - ch), (-a, -b + ch)]
    return [(x + cx, y + cy) for x, y in p]


def circle(r, n=64, cx=0.0, cy=0.0, rot=0.0):
    if PIX['low']:
        n = max(8, min(n, int(8 + r * 40)) // 4 * 4)
    return [(cx + r * math.cos(rot + TAU * i / n), cy + r * math.sin(rot + TAU * i / n)) for i in range(n)]


def rot2(pts, a, cx=0.0, cy=0.0):
    c, s = math.cos(a), math.sin(a)
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in pts]


def _mesh(name, bm, mat):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me))
    if mat is not None:
        o.data.materials.append(mat)
    return o


def _prism(bm, pts, z0, z1):
    b = [bm.verts.new((x, y, z0)) for x, y in pts]
    t = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(t)
    bm.faces.new(list(reversed(b)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((b[i], b[j], t[j], t[i]))


def prism(name, pts, z0, z1, mat):
    bm = bmesh.new()
    _prism(bm, pts, z0, z1)
    return _mesh(name, bm, mat)


def prisms(name, shapes, z0, z1, mat):
    bm = bmesh.new()
    for pts in shapes:
        _prism(bm, pts, z0, z1)
    return _mesh(name, bm, mat)


def ring(name, outer, inner, z0, z1, mat):
    """a plate with a hole: outer and inner outlines with the same number of points (the inner one is resampled along
    its length when the low-poly style cut its points)"""
    if len(inner) != len(outer):
        L = [math.dist(inner[i], inner[(i + 1) % len(inner)]) for i in range(len(inner))]
        tot, n, out, i, acc = sum(L), len(outer), [], 0, 0.0
        for k in range(n):
            t = tot * k / n
            while acc + L[i] < t:
                acc += L[i]; i += 1
            f = (t - acc) / (L[i] or 1)
            a, b = inner[i], inner[(i + 1) % len(inner)]
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
        inner = out
    bm = bmesh.new()
    ob = [bm.verts.new((x, y, z0)) for x, y in outer]
    ot = [bm.verts.new((x, y, z1)) for x, y in outer]
    ib = [bm.verts.new((x, y, z0)) for x, y in inner]
    it = [bm.verts.new((x, y, z1)) for x, y in inner]
    n = len(outer)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ot[i], ot[j], it[j], it[i]))
        bm.faces.new((ob[j], ob[i], ib[i], ib[j]))
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))
        bm.faces.new((ib[j], ib[i], it[i], it[j]))
    return _mesh(name, bm, mat)


def arc(name, r0, r1, a0, a1, z0, z1, mat, n=24):
    """a band of a ring from angle a0 to a1 (radians, counter-clockwise)"""
    bm = bmesh.new()
    pts = [(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    for i in range(n):
        q = [(r0 * math.cos(pts[i]), r0 * math.sin(pts[i])), (r0 * math.cos(pts[i + 1]), r0 * math.sin(pts[i + 1])),
             (r1 * math.cos(pts[i + 1]), r1 * math.sin(pts[i + 1])), (r1 * math.cos(pts[i]), r1 * math.sin(pts[i]))]
        _prism(bm, q, z0, z1)
    return _mesh(name, bm, mat)


def bevel(o, w, seg=2, angle=40):
    m = o.modifiers.new('bev', 'BEVEL')
    m.width = w
    m.segments = 1 if PIX['low'] else seg
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    return o


def smooth(o):
    if PIX['low']:
        return o
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def sphere(name, r, loc, mat, sz=1.0, seg=48):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new(name, me))
    o.location = loc
    o.scale = (1, 1, sz)
    o.data.materials.append(mat)
    return smooth(o)


def cylinder_x(name, r, length, loc, mat, n=48):
    """a cylinder along X"""
    o = prism(name, circle(r, n), -length / 2, length / 2, mat)
    o.rotation_euler = (0, math.pi / 2, 0)
    o.location = loc
    return smooth(o)


def text(name, body, font, size, z0, depth, mat, loc=(0.0, 0.0), spacing=1.0, offset=0.0, bev=0.0, align='CENTER'):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.font = bpy.data.fonts.load(FONT.get(font, font), check_existing=True)
    cu.size = size
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.extrude = depth / 2
    cu.offset = offset
    cu.bevel_depth = bev
    cu.bevel_resolution = 2
    cu.space_character = spacing
    o = link(bpy.data.objects.new(name, cu))
    o.location = (loc[0], loc[1], z0 + depth / 2)
    o.data.materials.append(mat)
    return o


def hexbolt(loc, r, mat, washer=None, rot=0.2):
    x, y, z = loc
    w = prism('washer', circle(r * 1.38, 40, x, y), z, z + r * 0.18, washer or mat)
    bevel(w, r * 0.06, 1)
    h = prism('hex', circle(r, 6, x, y, rot), z + r * 0.18, z + r * 0.78, mat)
    bevel(h, r * 0.16, 2, 30)
    return h


def rivet(loc, r, mat):
    return sphere('rivet', r, loc, mat, sz=0.45, seg=24)


def screw(loc, r, mat, slot_mat, rot=0.6):
    x, y, z = loc
    s = sphere('screw', r, (x, y, z), mat, sz=0.35, seg=24)
    sl = prism('slot', rot2(rect(r * 1.7, r * 0.26), rot, x, y), z + r * 0.18, z + r * 0.4, slot_mat)
    return s, sl


# ------------------------------------------------------------------ materials

def _sock(socks, name, typ):
    return next(s for s in socks if s.name == name and s.type == typ)


class NB:
    """a small shader-node builder: a value may be a number, a colour tuple or a node output socket"""

    def __init__(self, name):
        m = bpy.data.materials.new(name)
        if m.node_tree is None:
            m.use_nodes = True
        self.m, self.nt = m, m.node_tree
        self.N, self.L = self.nt.nodes, self.nt.links
        self.bsdf = self.N.get('Principled BSDF')
        self._co = None

    def new(self, t, **kw):
        n = self.N.new(t)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if v is None:
            return
        if isinstance(v, (int, float, tuple)):
            sock.default_value = v
        else:
            self.L.new(v, sock)

    def math(self, op, a, b=None, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(n.inputs[0], a)
        if b is not None:
            self.put(n.inputs[1], b)
        return n.outputs[0]

    def co(self):
        if not self._co:
            tc, sp = self.new('ShaderNodeTexCoord'), self.new('ShaderNodeSeparateXYZ')
            src = tc.outputs['Object']
            if PIX['texel']:
                # the texel grid: every pattern is constant across one texel (x -> (floor(x * T) + 0.5) / T)
                T = float(PIX['texel'])
                m = self.new('ShaderNodeVectorMath', operation='MULTIPLY'); self.L.new(src, m.inputs[0]); m.inputs[1].default_value = (T, T, T)
                f = self.new('ShaderNodeVectorMath', operation='FLOOR'); self.L.new(m.outputs[0], f.inputs[0])
                a = self.new('ShaderNodeVectorMath', operation='ADD'); self.L.new(f.outputs[0], a.inputs[0]); a.inputs[1].default_value = (0.5, 0.5, 0.5)
                d = self.new('ShaderNodeVectorMath', operation='DIVIDE'); self.L.new(a.outputs[0], d.inputs[0]); d.inputs[1].default_value = (T, T, T)
                src = d.outputs[0]
            self.L.new(src, sp.inputs[0])
            self._co = sp
        return self._co.outputs[0], self._co.outputs[1], self._co.outputs[2]

    def torus(self, P, rx=1.0, ry=1.0, seed=0.0):
        x, y, _ = self.co()
        k = TAU / P
        a = self.math('ADD', self.math('MULTIPLY', x, k), seed * 1.7)
        b = self.math('ADD', self.math('MULTIPLY', y, k), seed * 2.9)
        c = self.new('ShaderNodeCombineXYZ')
        self.put(c.inputs[0], self.math('MULTIPLY', self.math('COSINE', a), rx))
        self.put(c.inputs[1], self.math('MULTIPLY', self.math('SINE', a), rx))
        self.put(c.inputs[2], self.math('MULTIPLY', self.math('COSINE', b), ry))
        w = self.math('ADD', self.math('MULTIPLY', self.math('SINE', b), ry), seed * 0.37)
        return c.outputs[0], w

    def noise(self, P, scale, detail=6.0, rough=0.6, rx=1.0, ry=1.0, seed=0.0):
        # PIX tile k: the pattern repeats every k P (same feature size, scale k times): the V1 kit's plates tile a
        # 112 px middle, and a 56 px repeat read as a stamped wallpaper on a big panel
        k = PIX.get('tile', 1)
        v, w = self.torus(P * k, rx, ry, seed)
        n = self.new('ShaderNodeTexNoise', noise_dimensions='4D')
        self.put(n.inputs['Vector'], v)
        self.put(n.inputs['W'], w)
        n.inputs['Scale'].default_value = scale * k
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        return n.outputs['Fac']

    def step(self, v, a, b):
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.put(n.inputs['Value'], v)
        n.inputs['From Min'].default_value = a
        n.inputs['From Max'].default_value = b
        return n.outputs['Result']

    def mixc(self, f, a, b):
        n = self.new('ShaderNodeMix', data_type='RGBA')
        self.put(_sock(n.inputs, 'Factor', 'VALUE'), f)
        self.put(_sock(n.inputs, 'A', 'RGBA'), a)
        self.put(_sock(n.inputs, 'B', 'RGBA'), b)
        return _sock(n.outputs, 'Result', 'RGBA')

    def ao(self, dist, inside=False):
        n = self.new('ShaderNodeAmbientOcclusion', inside=inside, samples=8)
        n.inputs['Distance'].default_value = dist
        return n.outputs['AO']

    def bump(self, h, strength, dist=0.02):
        b = self.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = dist
        self.put(b.inputs['Height'], h)
        return b.outputs['Normal']

    def out(self, base=None, metal=None, rough=None, normal=None, emit=None, emit_k=None, coat=None):
        bs = self.bsdf
        self.put(bs.inputs['Base Color'], base)
        self.put(bs.inputs['Metallic'], metal)
        self.put(bs.inputs['Roughness'], rough)
        self.put(bs.inputs['Normal'], normal)
        if emit is not None:
            self.put(bs.inputs['Emission Color'], emit)
            self.put(bs.inputs['Emission Strength'], emit_k)
        if coat is not None:
            bs.inputs['Coat Weight'].default_value = coat
        return self.m


def paint(name, col, P=10.0, wear=1.0, seed=0.0, chip=0.64, scale=1.0, scratches=1.0, grime=1.0, rough=0.62,
          base_fn=None, edge=0.12):
    """worn painted steel: paint (or base_fn's colour socket) over a dark primer, chipped to bare steel along edges
    and in patches, hairline scratches through the paint, grime in crevices and in smudges"""
    s = NB(name)
    n = s.noise(P, 2.3 * scale, 12, 0.7, seed=seed)
    edgem = s.math('SUBTRACT', 1.0, s.ao(edge, inside=True))
    v = s.math('ADD', s.math('ADD', n, s.math('MULTIPLY', edgem, 0.9 * wear)), (wear - 1) * 0.09)
    primer = s.step(v, chip - 0.04, chip - 0.022)
    bare = s.step(v, chip, chip + 0.012)
    sc1 = s.noise(P, 1.6 * scale, 2, 0.5, rx=0.15, ry=8, seed=seed + 3)
    l1 = s.math('LESS_THAN', s.math('ABSOLUTE', s.math('SUBTRACT', sc1, 0.5)), 0.0038)
    m1 = s.step(s.noise(P, 1.4, 2, 0.5, seed=seed + 5), 0.56, 0.66)
    sc2 = s.noise(P, 1.6 * scale, 2, 0.5, rx=8, ry=0.15, seed=seed + 7)
    l2 = s.math('LESS_THAN', s.math('ABSOLUTE', s.math('SUBTRACT', sc2, 0.5)), 0.0032)
    m2 = s.step(s.noise(P, 1.4, 2, 0.5, seed=seed + 9), 0.6, 0.7)
    scr = s.math('MULTIPLY', s.math('MAXIMUM', s.math('MULTIPLY', l1, m1), s.math('MULTIPLY', l2, m2)), scratches * wear)
    g = s.step(s.noise(P, 1.1 * scale, 5, 0.55, seed=seed + 11), 0.4, 0.8)
    crev = s.math('SUBTRACT', 1.0, s.ao(0.3))
    dirt = s.math('MINIMUM', s.math('ADD', s.math('MULTIPLY', g, 0.68 * grime * wear), s.math('MULTIPLY', crev, 1.3 * grime)), 0.92)
    tone = s.noise(P, 0.8 * scale, 3, 0.5, seed=seed + 13)
    if base_fn is None:
        base = s.mixc(tone, srgb(col, 0.78), srgb(col, 1.1))
    else:
        base = base_fn(s, tone)
    base = s.mixc(primer, base, srgb('#3b2a21'))
    steel = s.mixc(s.noise(P, 3.0 * scale, 4, 0.5, seed=seed + 17), srgb('#6f7274'), srgb('#9a9d9e'))
    base = s.mixc(bare, base, steel)
    base = s.mixc(s.math('MULTIPLY', s.math('MULTIPLY', scr, s.math('SUBTRACT', 1.0, bare)), 0.6), base, srgb('#a9adae'))
    base = s.mixc(s.math('MULTIPLY', dirt, 0.72), base, srgb('#1d1a15'))
    metal = s.math('MAXIMUM', bare, s.math('MULTIPLY', scr, 0.9))
    r = s.math('ADD', s.math('ADD', rough, s.math('MULTIPLY', metal, -0.3)), s.math('MULTIPLY', dirt, 0.25))
    h = s.math('ADD', s.math('SUBTRACT', s.math('SUBTRACT', 1.0, bare), s.math('MULTIPLY', scr, 0.7)), s.math('MULTIPLY', n, 0.25))
    return s.out(base, metal, r, s.bump(h, 0.32, 0.02))


def hazard_fn(period=1.0, k=0.5):
    """diagonal yellow and black stripes, one pair every `period` units along x"""
    def fn(s, tone):
        x, y, _ = s.co()
        f = s.math('FRACT', s.math('DIVIDE', s.math('ADD', x, y), period))
        band = s.math('LESS_THAN', f, k)
        yel = s.mixc(tone, srgb(PAL['yellow'], 0.8), srgb(PAL['yellow'], 1.05))
        return s.mixc(band, srgb('#151514'), yel)
    return fn



def metal(name, col='#8d9092', rough=0.34, P=10.0, seed=0.0, brushed=0.0, grime=0.6):
    """bare or brushed metal with grime in its crevices"""
    s = NB(name)
    n = s.noise(P, 3.0, 8, 0.6, seed=seed)
    br = s.noise(P, 2.0, 3, 0.6, rx=0.15, ry=9, seed=seed + 2) if brushed else None
    base = s.mixc(n, srgb(col, 0.82), srgb(col, 1.08))
    if br is not None:
        base = s.mixc(s.math('MULTIPLY', br, brushed), base, srgb(col, 1.25))
    crev = s.math('SUBTRACT', 1.0, s.ao(0.2))
    dirt = s.math('MINIMUM', s.math('MULTIPLY', crev, 1.4 * grime), 0.9)
    base = s.mixc(s.math('MULTIPLY', dirt, 0.8), base, srgb('#1d1a15'))
    r = s.math('ADD', rough, s.math('ADD', s.math('MULTIPLY', n, 0.12), s.math('MULTIPLY', dirt, 0.3)))
    h = s.math('MULTIPLY', br if br is not None else n, 1.0)
    return s.out(base, 1.0, r, s.bump(h, 0.12 if br is not None else 0.06, 0.01))


def flat(name, col, rough=0.5, metal_=0.0, coat=None, k=1.0):
    s = NB(name)
    return s.out(srgb(col, k), metal_, rough, coat=coat)


def lens(name, col, on):
    """a lamp's glass lens: prismatic dome, lit from inside when on"""
    s = NB(name)
    vo = s.new('ShaderNodeTexVoronoi')
    tc = s.new('ShaderNodeTexCoord')
    s.L.new(tc.outputs['Object'], vo.inputs['Vector'])
    vo.inputs['Scale'].default_value = 9.0
    nrm = s.bump(vo.outputs['Distance'], 0.22, 0.02)
    lay = s.new('ShaderNodeLayerWeight')
    lay.inputs['Blend'].default_value = 0.35
    if on:
        # Facing is 0 where the lens faces the camera: a bright core in the lamp's colour, darker towards the rim
        core = s.mixc(s.math('POWER', lay.outputs['Facing'], 0.7), srgb(col, 0.95), srgb(col, 0.3))
        s.out(srgb(col, 0.35), 0.0, 0.12, nrm, emit=core, emit_k=0.85, coat=1.0)
    else:
        base = s.mixc(lay.outputs['Facing'], srgb(col, 0.13), srgb(col, 0.035))
        s.out(base, 0.0, 0.1, nrm, coat=1.0)
    return s.m


def glass(name):
    s = NB(name)
    bs = s.bsdf
    bs.inputs['Transmission Weight'].default_value = 1.0
    bs.inputs['Roughness'].default_value = 0.02
    bs.inputs['IOR'].default_value = 1.5
    bs.inputs['Base Color'].default_value = (1, 1, 1, 1)
    return s.m


def worn(name, col, P=10.0, seed=0.0, wear=1.0, hand=None, chip=0.62, rough=0.55, edge=0.14, grime=1.0, polish=0.0, shade=1.0):
    """painted steel worn the way a machine is used (polish 2): the paint chips to bare steel on the geometry's own
    convex edges (real bevels, bead crests, bolt flanks) and where `hand(s)` (a 0..1 socket: the zone fingers, wrists
    and wrenches touch) says so, almost never in the open field; there the paint keeps an orange-peel grain and a slow
    mottle. Grime sits in the crevices (ambient occlusion) and is wiped off in the hand zone, where bare steel is
    rubbed bright (`polish`). The noise repeats every P units (9-slice safe)."""
    s = NB(name)
    # PIX grain (0..1, the pixel kits): more of the same story, never an all-over speckle: paint chips further in from
    # the edges (never tiled, so every chip is unique) and a slightly deeper mottle; the open field stays calm, since a
    # 9-slice middle repeats and any mark there reads as a stamped wallpaper
    g = PIX.get('grain', 0.0)
    n = s.noise(P, 2.6, 12, 0.72, seed=seed)
    edgem = s.math('SUBTRACT', 1.0, s.ao(edge, inside=True))
    hz = hand(s) if hand else 0.0
    v = s.math('ADD', s.math('MULTIPLY', n, 0.62), s.math('MULTIPLY', edgem, (1.05 + 0.25 * g) * wear))
    v = s.math('ADD', v, s.math('MULTIPLY', hz, 0.42 * wear) if hand else 0.0)
    primer = s.step(v, chip - 0.035, chip - 0.02)
    bare = s.step(v, chip, chip + 0.012)
    # a few dings in the open field (sparse, a sharper noise past a high threshold)
    ding = s.step(s.noise(P, 7.0, 4, 0.5, seed=seed + 21), 0.77, 0.79)
    bare = s.math('MAXIMUM', bare, s.math('MULTIPLY', ding, 0.9))
    sc1 = s.noise(P, 1.5, 2, 0.5, rx=0.15, ry=8, seed=seed + 3)
    l1 = s.math('LESS_THAN', s.math('ABSOLUTE', s.math('SUBTRACT', sc1, 0.5)), 0.0036)
    m1 = s.step(s.noise(P, 1.3, 2, 0.5, seed=seed + 5), 0.58, 0.68)
    if hand:
        m1 = s.math('MAXIMUM', m1, s.math('MULTIPLY', hz, 0.9))
    scr = s.math('MULTIPLY', s.math('MULTIPLY', l1, m1), wear)
    crev = s.math('SUBTRACT', 1.0, s.ao(0.32))
    smudge = s.step(s.noise(P, 0.9, 4, 0.55, seed=seed + 11), 0.45, 0.85)
    dirt = s.math('ADD', s.math('MULTIPLY', crev, 1.45 * grime), s.math('MULTIPLY', smudge, 0.32 * grime))
    if hand:
        dirt = s.math('MULTIPLY', dirt, s.math('SUBTRACT', 1.0, s.math('MULTIPLY', hz, 0.6)))
    dirt = s.math('MINIMUM', dirt, 0.9)
    tone = s.noise(P, 0.7, 3, 0.5, seed=seed + 13)
    base = s.mixc(tone, srgb(col, (0.8 - 0.035 * g) * shade), srgb(col, (1.08 + 0.025 * g) * shade))
    base = s.mixc(primer, base, srgb('#43291d'))
    steel = s.mixc(s.noise(P, 3.0, 4, 0.5, seed=seed + 17), srgb('#62666a'), srgb('#9a9d9e'))
    if hand and polish:
        steel = s.mixc(s.math('MULTIPLY', hz, polish), steel, srgb('#c4c7c8'))
    base = s.mixc(bare, base, steel)
    base = s.mixc(s.math('MULTIPLY', s.math('MULTIPLY', scr, s.math('SUBTRACT', 1.0, bare)), 0.55), base, srgb('#a9adae'))
    base = s.mixc(s.math('MULTIPLY', dirt, 0.74), base, srgb('#1b1813'))
    metal = s.math('MAXIMUM', bare, s.math('MULTIPLY', scr, 0.9))
    r = s.math('ADD', s.math('ADD', rough, s.math('MULTIPLY', metal, -0.28)), s.math('MULTIPLY', dirt, 0.28))
    if hand and polish:
        r = s.math('SUBTRACT', r, s.math('MULTIPLY', s.math('MULTIPLY', hz, bare), 0.2 * polish))
    peel = s.noise(P, 38.0, 2, 0.5, seed=seed + 29)
    h = s.math('ADD', s.math('SUBTRACT', s.math('SUBTRACT', 1.0, bare), s.math('MULTIPLY', scr, 0.7)), s.math('MULTIPLY', peel, 0.08))
    h = s.math('ADD', h, s.math('MULTIPLY', primer, 0.3))
    return s.out(base, metal, r, s.bump(h, 0.36, 0.02))


def rubber(name, col='#141414', seed=0.0):
    """a rubber gasket: matte, a faint grain, dust caught in it"""
    s = NB(name)
    n = s.noise(10.0, 16.0, 3, 0.6, seed=seed)
    dust = s.step(s.noise(10.0, 1.2, 3, 0.6, seed=seed + 4), 0.5, 0.8)
    base = s.mixc(s.math('MULTIPLY', dust, 0.35), srgb(col), srgb('#4a463e'))
    return s.out(base, 0.0, s.math('ADD', 0.78, s.math('MULTIPLY', n, 0.12)), s.bump(n, 0.15, 0.01))


def bead(name, pts, r, mat, sz=0.5, seed=0.0):
    """a weld bead: overlapping squashed blobs, each stretched along the run (pts: x, y, z, angle of the run), so they
    melt into one rippled bead; each a few percent bigger or smaller (keyed to the blob's place, so a bead along a
    9-slice span repeats with it)"""
    from mathutils import Matrix
    bm = bmesh.new()
    for i, (x, y, z, a) in enumerate(pts):
        k = 1.0 + 0.08 * math.sin(i * 2.399 + seed) * math.cos(i * 0.73 + seed * 2.1)
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((r * 1.55 * k, r * k, r * k * sz, 1.0))
        bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=6, radius=1.0, matrix=m)
    o = _mesh(name, bm, mat)
    return smooth(o)


def fastener(kind, loc, r, mat, dark, rot=0.0, bare=None):
    """a fixing of the kind a fitter had to hand: 'hex' bolt on a washer, 'slot' pan-head screw, 'cross' screw,
    'socket' cap screw, or 'stub' (a sheared bolt ground flush, the hole's thread showing)"""
    x, y, z = loc
    if kind == 'hex':
        return hexbolt(loc, r, mat, washer=bare, rot=rot)
    if kind == 'slot':
        s = sphere('pan', r * 1.05, (x, y, z), mat, sz=0.42, seg=24)
        prism('slot', rot2(rect(r * 1.85, r * 0.24), rot, x, y), z + r * 0.16, z + r * 0.46, dark)
        return s
    if kind == 'cross':
        s = sphere('pan', r, (x, y, z), mat, sz=0.4, seg=24)
        prisms('cross', [rot2(rect(r * 1.05, r * 0.2), rot, x, y), rot2(rect(r * 0.2, r * 1.05), rot, x, y)], z + r * 0.18, z + r * 0.42, dark)
        return s
    if kind == 'socket':
        h = prism('cap', circle(r * 0.95, 40, x, y), z, z + r * 0.55, mat)
        bevel(h, r * 0.14, 2, 30)
        smooth(h)
        prism('hexsock', circle(r * 0.42, 6, x, y, rot), z + r * 0.3, z + r * 0.58, dark)
        return h
    # stub
    h = prism('stub', circle(r * 0.7, 32, x, y), z - 0.02, z + r * 0.12, bare or mat)
    bevel(h, r * 0.05, 1, 30)
    return h
