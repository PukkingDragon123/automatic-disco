"""Shared pieces of the bio machines and the animal furniture (art-bio, MODELS v9): heaps of straw, fodder and dung,
stalks, twine-bound bales, burlap sacks, leather straps and buckles, chains, ropes, glass vials and jars (thin-walled,
so what is inside keeps its texels: the exporter culls faces shut inside a one-sided shell), stains on the floor.
Builds on _factory.py (its zones: straw, fodder, wool, weld, ...; plank, gauge, stencil, plate, work_station).

Game space: +Y up, +Z the front, metres, origin at the base centre. Beasts are big (a Dungbull is cow-sized, a
Longstride stands over two metres): pen furniture is sized for them, handles and latches sit at 1.1 m.
"""
import math
import random

from lib import PI, TAU, V, look_rot
import tex
import _factory  # noqa: F401  (registers the shared custom zones)

_R = tex.ramp
for _k, _z in {
    # dung: dark, clumpy, wet sheen on the fresh ones; a flat stain where it lay
    'dung': tex.Z(ramp=_R('soil'), base=1.5, pat='clumps', wear=0.0, grime=0.0, noise=0.9, edge=0.7, crease=0.9),
    'dung_stain': tex.Z(ramp=_R('soil'), base=1.7, pat='clumps', wear=0.0, grime=0.0, noise=0.8, edge=0.0, crease=0.0),
    'mud': tex.Z(ramp=_R('soil'), base=2.4, pat='clumps', wear=0.0, grime=0.0, noise=0.8, edge=0.3, crease=0.6),
    'blood': tex.Z(ramp=_R('blood'), base=1.8, pat='clumps', wear=0.0, grime=0.0, noise=0.6, edge=0.0, crease=0.0),
    # sacking, canvas, rope and twine, a wool horse blanket
    'burlap': tex.Z(ramp=_R('sand'), base=2.8, pat='weave', wear=0.0, grime=0.5, noise=0.5, edge=0.4, crease=0.7),
    'canvas': tex.Z(ramp=_R('olive'), base=3.6, pat='weave', wear=0.0, grime=0.4, noise=0.3, edge=0.5, crease=0.6),
    'rope': tex.Z(ramp=_R('straw'), base=2.8, pat='fabric', wear=0.0, grime=0.4, noise=0.5, edge=0.4, crease=0.4),
    'blanket': tex.Z(ramp=_R('coral'), base=2.4, pat='weave', wear=0.0, grime=0.3, noise=0.3, edge=0.5, crease=0.6),
    # deep bedding straw: darker and streakier than the factory kit's 'straw' (which reads neon under the game's grade)
    'bedding': tex.Z(ramp=_R([0x453624, 0x745820, 0x99702a, 0xa9945f, 0xc7b589, 0xe0cfa6]), base=2.3,   # cured straw: soil, ochre, sand, bone
                      pat='wood', wear=0.0, grime=0.5, noise=0.8, edge=0.3, crease=0.6),
    'hay': tex.Z(ramp=_R('moss', lo=2), base=3.4, pat='wood', wear=0.0, grime=0.2, noise=0.6, edge=0.3, crease=0.5),
    # vitreous enamel (lamp shades, basins, the chiller): chips show the iron
    'enamel': tex.Z(ramp=_R('snow'), base=3.9, wear=0.35, bare=_R('iron'), grime=0.45),
    'enamel_green': tex.Z(ramp=_R('malachite'), base=2.4, wear=0.35, bare=_R('iron'), grime=0.3),
    'enamel_red': tex.Z(ramp=_R('coral'), base=2.6, wear=0.35, bare=_R('iron'), grime=0.3),
    # frost on a chilled lid, a tissue sample, a pickled specimen
    'frost': tex.Z(ramp=_R('snow'), base=4.4, pat='clumps', wear=0.0, grime=0.0, noise=0.7, edge=0.3, crease=0.2),
    'tissue': tex.Z(ramp=_R('flesh'), base=2.6, pat='clumps', wear=0.0, grime=0.0, noise=0.6, edge=0.4),
    # vial fluids (alpha blended, coloured enough to read from the RTS camera)
    'vial_teal': tex.Z(ramp=_R('teal'), base=4.4, cls='glass', alpha=210, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'vial_red': tex.Z(ramp=_R('coral'), base=3.4, cls='glass', alpha=210, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'vial_amber': tex.Z(ramp=_R('ochre'), base=4.6, cls='glass', alpha=210, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'vial_green': tex.Z(ramp=_R('malachite'), base=4.0, cls='glass', alpha=210, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    'vial_violet': tex.Z(ramp=_R('amethyst'), base=3.6, cls='glass', alpha=210, wear=0.0, grime=0.0, noise=0.2, edge=0.0, crease=0.0, ao=0.3),
    # a quilted surgical pad, blackened with use
    'pad': tex.Z(ramp=_R('slate'), base=2.2, pat='quilt', wear=0.1, grime=0.6, noise=0.3, edge=0.6),
    # a well-trodden plank floor or kerb (hooves)
    'wood_worn': tex.Z(ramp=_R('fur'), base=3.2, pat='wood', wear=0.5, bare=_R('bone'), grime=0.8, noise=0.4),
    # slate chalkboard, paper sheets
    'slate_board': tex.Z(ramp=_R('basalt'), base=1.4, wear=0.0, grime=0.2, noise=0.25, edge=0.3),
    # galvanised tin (buckets, basins, hoods)
    'tin': tex.Z(ramp=_R('quartz'), base=2.8, pat='brushed', wear=0.15, grime=0.6, noise=0.5, edge=1.2),
}.items():
    tex.ZONES.setdefault(_k, _z)


def rot_to(n):
    """Euler (XYZ) turning local +Y onto n"""
    return look_rot(n).to_euler('XYZ')[:]


# ------------------------------------------------------------------------------------------------ organic heaps
def _tri(b, faces):
    """split a lumpy loft's (non-planar) quads and caps into triangles: a bent quad bakes its ambient occlusion
    from one plane and one of its halves goes black"""
    import bmesh
    faces = [f for f in faces if f.is_valid]
    if faces:
        bmesh.ops.triangulate(b.bm, faces=faces, quad_method='BEAUTY', ngon_method='EAR_CLIP')


def mound(b, c, rx, rz, h, zone, seed=1, n=10, rings=4, lump=0.14, y0=0.0, top=0.12, sag=None):
    """a lumpy heap on the floor at c = (x, z): a lofted dome of jittered rings (straw, fodder, dung, soil).
    `top` is the radius fraction left at the crown (a flattened heap), `sag` an optional hollow depth at the centre
    (a bed slept in): the crown ring is pushed down by it."""
    rnd = random.Random(seed)
    secs = []
    for k in range(rings + 1):
        t = k / rings
        f = max(top, math.cos(t * PI / 2) ** 0.7)
        y = y0 + h * math.sin(t * PI / 2) ** 0.8
        if sag and k == rings:
            y -= sag
        ring = []
        for i in range(n):
            a = TAU * i / n
            j = 1 + rnd.uniform(-lump, lump)
            dy = rnd.uniform(-0.25, 0.25) * h / rings if 0 < k < rings else 0.0
            ring.append((c[0] + math.cos(a) * rx * f * j, y + dy, c[1] - math.sin(a) * rz * f * j))
        secs.append(ring)
    _tri(b, b.loft(secs, zone, caps=(False, True)))


def bundle(b, a, c, ry, rz, zone, seed=1, n=8, segs=4, lump=0.18, up=(0, 1, 0)):
    """a lumpy sausage of stuff from a to c (hay in a rack, a fleece roll, a sack's slumped body): jittered elliptic
    sections (ry along `up`, rz across) tapering at both ends"""
    a, c = V(a), V(c)
    d = c - a
    t = d.normalized()
    u = V(up)
    u = (u - t * u.dot(t)).normalized()
    w = t.cross(u)
    rnd = random.Random(seed)
    secs = []
    for k in range(segs + 1):
        f = k / segs
        tp = 0.35 + 0.65 * math.sin(f * PI) ** 0.6
        p = a + d * f
        ring = []
        for i in range(n):
            g = TAU * i / n
            j = 1 + rnd.uniform(-lump, lump)
            ring.append(tuple(p + u * math.cos(g) * ry * tp * j + w * math.sin(g) * rz * tp * j))
        secs.append(ring)
    _tri(b, b.loft(secs, zone, caps=(True, True)))


def heap_y(q, h, y0=0.0):
    """the mound's height at radius fraction q (0 centre .. 1 rim), for scattering things on it"""
    q = min(1.0, max(0.0, q))
    return y0 + h * math.sin(math.acos(q ** (1 / 0.7))) ** 0.8


def stalks(b, c, rx, rz, h, count, seed=2, zone='straw', y0=0.0, length=(0.18, 0.34), spill=1.15):
    """loose straw stalks lying over a heap at c and spilling past its rim"""
    rnd = random.Random(seed)
    for _ in range(count):
        a = rnd.uniform(0, TAU)
        t = rnd.uniform(0.15, spill)
        x, z = c[0] + math.cos(a) * rx * t, c[1] - math.sin(a) * rz * t
        y = heap_y(t, h, y0) + 0.006 if t < 1 else y0 + 0.006
        L = rnd.uniform(*length)
        b.box((L, 0.006, 0.014), at=(x, y, z), rot=(rnd.uniform(-0.2, 0.2), rnd.uniform(0, PI), rnd.uniform(-0.25, 0.25)), zone=zone)


def dung(b, x, z, r=0.16, seed=5, y0=0.0, stain=True):
    """a dung pat: a stacked, slumped coil on a darker wet stain"""
    rnd = random.Random(seed)
    if stain:
        pts = []
        for i in range(9):
            a = TAU * i / 9
            q = r * 1.9 * rnd.uniform(0.7, 1.15)
            pts.append((math.cos(a) * q, math.sin(a) * q))
        b.prism(pts, 0.004, at=(x, y0 + 0.002, z), rot=(-PI / 2, 0, 0), zone='dung_stain')
    for k in range(3):
        rr = r * (1 - k * 0.28)
        mound(b, (x + rnd.uniform(-0.02, 0.02), z + rnd.uniform(-0.02, 0.02)), rr, rr * rnd.uniform(0.8, 1.0), r * 0.32, 'dung', seed=seed + k, n=8, rings=2, y0=y0 + k * r * 0.24, lump=0.2)


def stain(b, x, z, r, zone='dung_stain', seed=9, y0=0.0, n=9):
    """a flat irregular stain on the floor (wet dung, blood, spilled feed)"""
    rnd = random.Random(seed)
    pts = []
    for i in range(n):
        a = TAU * i / n
        q = r * rnd.uniform(0.6, 1.2)
        pts.append((math.cos(a) * q, math.sin(a) * q))
    b.prism(pts, 0.004, at=(x, y0 + 0.002, z), rot=(-PI / 2, 0, 0), zone=zone)


def bale(b, at, size=(0.9, 0.42, 0.46), yaw=0.0, zone='straw', twine='rope'):
    """a twine-bound bale (two loops of twine round it)"""
    w, h, d = size
    with b.at(at, (0, yaw, 0)):
        b.box((w, h, d), at=(0, h / 2, 0), zone=zone, bevel=0.03)
        e = 0.006
        for x in (-w * 0.28, w * 0.28):
            b.tube([(x, -e + 0.002, -d / 2 - e), (x, -e + 0.002, d / 2 + e), (x, h + e, d / 2 + e), (x, h + e, -d / 2 - e)], 0.007, zone=twine, sides=4, closed=True, caps=False)


def sack(b, at, h=0.7, r=0.22, zone='burlap', tie='rope', yaw=0.0, lean=0.0, squash=0.78, full=1.0, label=None, m=None, fg=0x3a2a1a):
    """a tied burlap sack standing on the floor (flattened front to back by `squash`, leaning by `lean`)"""
    p = [(0, 0.0), (r * 0.82, 0.0), (r * 0.98, 0.06), (r * 1.04 * full, h * 0.32), (r * 0.98 * full, h * 0.62), (r * 0.72, h * 0.8),
         (r * 0.2, h * 0.88), (r * 0.17, h * 0.93), (r * 0.32, h * 1.0), (r * 0.2, h * 1.04), (0, h * 1.0)]
    with b.at(at, (lean, yaw, 0), scale=(1, 1, squash)):
        b.lathe(p, zone=zone, sides=9, phase=0.2)
        b.tube([(math.cos(TAU * k / 6) * r * 0.2, h * 0.9, -math.sin(TAU * k / 6) * r * 0.2) for k in range(6)], 0.012, zone=tie, sides=4, closed=True, caps=False)
        if label and m is not None:
            from _factory import deco
            deco(m, b, 'stencil', (0, h * 0.42, r * 1.03), (0, 0, 1), size=(r * 1.4, h * 0.3), text=label, fg=fg, worn=0.35)


# ------------------------------------------------------------------------------------------------ straps, chains, rope
def strap(b, pts, w=0.07, t=0.008, zone='leather', across=(1, 0, 0)):
    """a flat strap (leather, webbing) along a path; its width lies along `across` (kept perpendicular to the path)"""
    prof = [(-t / 2, -w / 2), (t / 2, -w / 2), (t / 2, w / 2), (-t / 2, w / 2)]
    b.sweep(prof, pts, zone=zone, up=across)


def buckle(b, at, normal=(0, 0, 1), up=(0, 1, 0), w=0.08, h=0.06, zone='steel'):
    """a rectangular buckle frame with its tongue, lying on a strap"""
    R = look_rot(normal)
    n = V(normal).normalized()
    u = V(up).normalized()
    s = u.cross(n).normalized()
    u = n.cross(s).normalized()
    p = V(at) + n * 0.006
    c = [p + s * (w / 2) * i + u * (h / 2) * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b.tube([tuple(q) for q in c], 0.005, zone=zone, sides=4, closed=True, caps=False)
    b.tube([tuple(p - u * h / 2), tuple(p + u * h * 0.1)], 0.003, zone=zone, sides=3)
    del R


def chain(b, a, c, link=0.05, r=0.006, zone='iron', sag=0.0):
    """a chain of oval links from a to c (alternating planes), hanging by `sag` in the middle"""
    a, c = V(a), V(c)
    L = (c - a).length
    n = max(2, int(L / (link * 0.72)))
    pts = [a.lerp(c, k / n) - V((0, sag * 4 * (k / n) * (1 - k / n), 0)) for k in range(n + 1)]
    for k in range(n):
        p, q = pts[k], pts[k + 1]
        d = (q - p)
        if d.length < 1e-6:
            continue
        d.normalize()
        o = V((0, 1, 0)) if abs(d.y) < 0.9 else V((1, 0, 0))
        e1 = d.cross(o).normalized()
        e2 = d.cross(e1).normalized()
        e = e1 if k % 2 == 0 else e2
        mid = (p + q) / 2
        hl, hw = link * 0.5, link * 0.28
        ring = [tuple(mid + d * math.cos(TAU * i / 6) * hl + e * math.sin(TAU * i / 6) * hw) for i in range(6)]
        b.tube(ring, r, zone=zone, sides=4, closed=True, caps=False)


def rope_coil(b, at, r=0.16, turns=4, thick=0.016, zone='rope', axis_up=True):
    """a coil of rope lying flat (or hung on a hook when axis_up=False: the coil stands in the xy plane)"""
    x, y, z = at
    for k in range(turns):
        rr = r * (1 - k * 0.06)
        if axis_up:
            ring = [(x + math.cos(TAU * i / 10) * rr, y + thick * (0.5 + k * 0.9), z - math.sin(TAU * i / 10) * rr) for i in range(10)]
        else:
            ring = [(x + math.cos(TAU * i / 10) * rr * 0.8, y - rr + math.sin(TAU * i / 10) * rr, z + k * thick * 0.9) for i in range(10)]
        b.tube(ring, thick / 2, zone=zone, sides=4, closed=True, caps=False)


# ------------------------------------------------------------------------------------------------ glass
def vial(b, at, r=0.018, h=0.11, fluid='vial_teal', fill=0.65, cap='rubber', sides=7):
    """a stoppered glass vial: a thin-walled tube (so the fluid in it keeps its texels), the fluid column, a stopper"""
    x, y, z = at
    t = max(0.0025, r * 0.12)
    b.lathe([(0, y), (r * 0.8, y), (r, y + r * 0.3), (r, y + h), (r - t, y + h), (r - t, y + r * 0.3 + t), (0, y + t)], at=(x, 0, z), zone='glass', sides=sides)
    if fill > 0:
        b.cyl(max(r * 0.4, r - t - 0.0036), h * fill, at=(x, y + t + h * fill / 2, z), zone=fluid, sides=sides)   # > 3 mm in: the culler drops faces within 3 mm of an opposite face
    if cap:
        b.cyl(r * 1.08, h * 0.16, at=(x, y + h + h * 0.05, z), zone=cap, sides=sides, r2=r * 0.95)


def jar(b, at, r=0.06, h=0.16, fluid='vial_amber', fill=0.8, lid='brass', sides=9, inside=None):
    """a wide-mouthed specimen jar with a screw lid; `inside` a callable(b, y0, y1, r) that puts a specimen in it"""
    x, y, z = at
    t = 0.004
    b.lathe([(0, y), (r * 0.9, y), (r, y + 0.012), (r, y + h * 0.86), (r * 0.82, y + h * 0.92), (r * 0.82 - t, y + h * 0.92),
             (r - t, y + h * 0.86), (r - t, y + 0.012 + t), (0, y + t)], at=(x, 0, z), zone='glass', sides=sides)
    if fill > 0:
        b.cyl(r - t - 0.0045, h * 0.86 * fill, at=(x, y + t + h * 0.86 * fill / 2, z), zone=fluid, sides=sides)
    if inside:
        inside(b, y + t, y + h * 0.8 * fill, r)
    if lid:
        b.cyl(r * 0.86, h * 0.1, at=(x, y + h * 0.97, z), zone=lid, sides=sides)


def bottle(b, at, r=0.045, h=0.2, zone='glass_dark', fluid=None, stopper='cork', sides=8):
    """a reagent bottle: shoulder, neck and a ground stopper; dark glass shows no fluid (fluid=None)"""
    x, y, z = at
    prof = [(0, y), (r * 0.92, y), (r, y + 0.01), (r, y + h * 0.62), (r * 0.5, y + h * 0.8), (r * 0.32, y + h * 0.84), (r * 0.32, y + h * 0.96), (r * 0.38, y + h), (0, y + h)]
    if fluid:
        t = 0.003
        prof = prof[:-1] + [(r * 0.32 - t, y + h * 0.84), (r - t, y + h * 0.6), (r - t, y + 0.01 + t), (0, y + t)]
        b.lathe(prof, at=(x, 0, z), zone=zone, sides=sides)
        b.cyl(r - t - 0.0045, h * 0.45, at=(x, y + t + h * 0.225, z), zone=fluid, sides=sides)
    else:
        b.lathe(prof, at=(x, 0, z), zone=zone, sides=sides)
    if stopper:
        b.cyl(r * 0.3, h * 0.08, at=(x, y + h + h * 0.03, z), zone='wood' if stopper == 'cork' else stopper, sides=6, r2=r * 0.36)


# ------------------------------------------------------------------------------------------------ joinery
def post(b, x, z, h, s=0.1, zone='wood_dark', y0=0.0, cap=True, foot='iron'):
    """a square timber post on an iron foot shoe (two bolts), a chamfered top"""
    b.box((s, h, s), at=(x, y0 + h / 2, z), zone=zone, bevel=0.008)
    if foot:
        b.box((s + 0.02, 0.1, s + 0.02), at=(x, y0 + 0.05, z), zone=foot, bevel=0.003)
        b.bolt((x, y0 + 0.06, z + s / 2 + 0.01), (0, 0, 1), 0.014, zone='steel_dark')
        b.bolt((x + s / 2 + 0.01, y0 + 0.06, z), (1, 0, 0), 0.014, zone='steel_dark')
    if cap:
        b.cyl(s * 0.72, 0.04, at=(x, y0 + h + 0.02, z), zone=zone, sides=4, r2=s * 0.3, phase=PI / 4)


def crate_box(b, at, size=(0.8, 0.55, 0.6), yaw=0.0, zone='wood', open_top=False, battens=True, label=None, m=None, fg=0x2a2418):
    """a nailed plank crate: board sides, end battens, iron corner straps, rope handles; open_top leaves the lid off"""
    w, h, d = size
    with b.at(at, (0, yaw, 0)):
        t = 0.022
        # sides of three boards each (front/back along x, ends along z)
        nb = 3
        for k in range(nb):
            y = h * (k + 0.5) / nb
            for s in (-1, 1):
                b.box((w, h / nb - 0.006, t), at=(0, y, s * (d / 2 - t / 2)), zone=zone if k % 2 else 'wood_dark', bevel=0.004)
                b.box((t, h / nb - 0.006, d - 2 * t), at=(s * (w / 2 - t / 2), y, 0), zone='wood_dark' if k % 2 else zone, bevel=0.004)
        b.box((w - 2 * t, t, d - 2 * t), at=(0, t / 2 + 0.01, 0), zone=zone)
        if battens:
            for s in (-1, 1):
                for sx in (-1, 1):
                    b.box((0.05, h, 0.012), at=(sx * (w / 2 - 0.05), h / 2, s * (d / 2 + 0.006)), zone='wood_dark', bevel=0.003)
        if not open_top:
            for k in range(3):
                b.box((w + 0.01, t, d / 3 - 0.006), at=(0, h + t / 2, -d / 3 + k * d / 3), zone=zone if k % 2 else 'wood_dark', bevel=0.004)
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.box((0.08, 0.03, 0.006), at=(sx * (w / 2 - 0.04), h - 0.03, sz * (d / 2 + 0.014)), zone='iron')
                b.box((0.006, 0.03, 0.08), at=(sx * (w / 2 + 0.014), h - 0.03, sz * (d / 2 - 0.04)), zone='iron')
        for s in (-1, 1):
            b.tube([(s * (w / 2 + 0.004), h * 0.7, -0.08), (s * (w / 2 + 0.04), h * 0.62, -0.06), (s * (w / 2 + 0.04), h * 0.62, 0.06), (s * (w / 2 + 0.004), h * 0.7, 0.08)], 0.008, zone='rope', sides=4)
        if label and m is not None:
            from _factory import deco
            deco(m, b, 'stencil', (0, h * 0.5, d / 2 + 0.013), (0, 0, 1), size=(w * 0.6, h * 0.34), text=label, fg=fg, worn=0.35)


def lantern(b, at, part=None, scale=1.0):
    """a hurricane lantern hanging from its bail at `at` (the bail's top): fount, wire guard, glass globe and the
    flame (a warm glow); `part` takes the flame and globe (a node the game may tint), else the body"""
    x, y, z = at
    s = scale
    yb = y - 0.32 * s
    # the bail and the top cap
    b.tube([(x - 0.07 * s, y - 0.14 * s, z), (x - 0.05 * s, y - 0.02 * s, z), (x, y, z), (x + 0.05 * s, y - 0.02 * s, z), (x + 0.07 * s, y - 0.14 * s, z)], 0.004 * s, zone='iron', sides=4)
    b.lathe([(0.0, y - 0.1 * s), (0.03 * s, y - 0.1 * s), (0.07 * s, y - 0.14 * s), (0.075 * s, y - 0.155 * s), (0.0, y - 0.155 * s)][::-1], at=(x, 0, z), zone='tin', sides=8)
    # the fount (fuel tank) and its burner collar
    b.lathe([(0, yb), (0.08 * s, yb), (0.085 * s, yb + 0.02 * s), (0.08 * s, yb + 0.06 * s), (0.04 * s, yb + 0.075 * s), (0.0, yb + 0.075 * s)], at=(x, 0, z), zone='tin', sides=10)
    b.cyl(0.012 * s, 0.03 * s, at=(x + 0.05 * s, yb + 0.075 * s, z), zone='brass', sides=6)
    # guard wires
    for k in range(4):
        a = TAU * k / 4 + PI / 4
        cx, cz = math.cos(a), math.sin(a)
        b.tube([(x + cx * 0.05 * s, yb + 0.07 * s, z + cz * 0.05 * s), (x + cx * 0.075 * s, yb + 0.15 * s, z + cz * 0.075 * s), (x + cx * 0.06 * s, y - 0.15 * s, z + cz * 0.06 * s)], 0.003 * s, zone='iron', sides=3)
    p = part if part is not None else b
    # the globe: a thin-walled lathe (so the flame inside keeps its texels) and the flame
    p.lathe([(0.035 * s, yb + 0.075 * s), (0.065 * s, yb + 0.12 * s), (0.068 * s, yb + 0.16 * s), (0.05 * s, y - 0.155 * s),
             (0.046 * s, y - 0.155 * s), (0.064 * s, yb + 0.16 * s), (0.061 * s, yb + 0.12 * s), (0.032 * s, yb + 0.078 * s)], at=(x, 0, z), zone='glass', sides=10)
    p.lathe([(0, yb + 0.08 * s), (0.012 * s, yb + 0.09 * s), (0.016 * s, yb + 0.115 * s), (0.008 * s, yb + 0.14 * s), (0, yb + 0.155 * s)], at=(x, 0, z), zone='glow_warm', sides=6)
