"""Hero detail kit (V9 4.1 detail-and-colour pass): construction, function cues and colour put onto a model's surfaces
by casting a ray against what is built so far, so a script says "a gauge on the front at (x, y)" and the part lands
on the face it meets, square to it. Chunky only: plates 12-16 mm with a bevel, hex bolt heads, lamps in 6-sided
bezels, band clamps on conduit. Paint zones: enamel_<yellow|orange|blue|teal|magenta> (tex.py, worn and weeping
rust), hazard_hero, steel_rusty.

    import _detail as D
    h = D.hit(m, (0.3, 1.1, 2), (0, 0, -1))           # the first surface met, (point, outward normal)
    D.plate(m, b, h, (0.42, 0.3), 'enamel_yellow', text='HOT')
    D.lamps(m, b, D.hit(m, (-0.4, 1.4, 2), (0, 0, -1)), ('green', 'amber', 'red'))
"""
import math

from mathutils import Euler, Matrix, Vector as V
from mathutils.bvhtree import BVHTree

from lib import PI, TAU, _rot_to
from _factory import deco, gauge as _gauge, plate as _plate, weld

FRONT, BACK, LEFT, RIGHT, DOWN = (0, 0, -1), (0, 0, 1), (1, 0, 0), (-1, 0, 0), (0, -1, 0)   # ray directions


def _ray(m, o, d, parts):
    best = None
    for name, p in m.parts.items():
        if parts and name not in parts:
            continue
        r = BVHTree.FromBMesh(p.bm).ray_cast(o, d)
        if r[0] is not None and (best is None or r[3] < best[2]):
            best = (r[0], r[1], r[3])
    return best


def hit(m, o, d, parts=None, search=0.16):
    """the first surface a ray from o along d meets on the model's parts: (point, outward normal); when it misses
    (an open frame), nearby parallel rays within `search` metres are tried; raises if none hits"""
    o, d = V(o), V(d).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    best = _ray(m, o, d, parts)
    k = 1
    while best is None and k * 0.04 <= search:
        for a in range(8):
            q = o + (u * math.cos(a * PI / 4) + w * math.sin(a * PI / 4)) * k * 0.04
            best = _ray(m, q, d, parts)
            if best is not None:
                break
        k += 1
    if best is None:
        raise ValueError('%s: no surface along %s from %s' % (m.name, tuple(d), tuple(o)))
    n = best[1].normalized()
    return (best[0], -n if n.dot(d) > 0 else n)


def frame(n, up=(0, 1, 0)):
    """the rotation (Euler XYZ) whose local +Z is n and +Y is `up` made square to it"""
    n = V(n).normalized()
    u = V(up)
    if abs(n.dot(u.normalized())) > 0.95:
        u = V((0, 0, -1)) if abs(n.z) < 0.95 else V((0, 1, 0))
    x = u.cross(n).normalized()
    y = n.cross(x)
    return Matrix((x, y, n)).transposed().to_euler('XYZ')[:]


def _M(h, up=(0, 1, 0), lift=0.0):
    pt, n = h
    return Matrix.Translation(pt + n * lift) @ Euler(frame(n, up), 'XYZ').to_matrix().to_4x4()


def on(b, h, up=(0, 1, 0), lift=0.0):
    """`with D.on(b, h):` builds in the surface frame at hit h (local +Z out of the surface, +Y up it)"""
    pt, n = h
    return b.at(tuple(pt + n * lift), frame(n, up))


def to_model(h, local, up=(0, 1, 0)):
    """a point given in the surface frame at h, in model space"""
    return tuple(_M(h, up) @ V(local))


def _fit(m, text, w, hh):
    dens = m.density
    return max(1, min(int(w * dens / max(1, len(text) * 4 - 1)), int(hh * dens / 6)))


def plate(m, b, h, size, zone, t=0.014, bolts=4, text=None, fg=0x1e232c, up=(0, 1, 0), bolt='steel_dark', bevel=0.004, stencil=True):
    """a bolted painted panel (an accent plate, a hazard plate, a cover) on the surface at h, with sprayed text"""
    w, hh = size
    if text:   # the 3x5 font at the model's texel density: grow the plate until the text fits
        w = max(w, (len(text) * 4 + 1) / m.density / 0.9)
        hh = max(hh, 6.5 / m.density / 0.8)
    with on(b, h, up):
        b.box((w, hh, t), at=(0, 0, t / 2), zone=zone, bevel=bevel)
        i = min(0.035, min(w, hh) * 0.2)
        pts = [(sx * (w / 2 - i), sy * (hh / 2 - i)) for sx in (-1, 1) for sy in (-1, 1)] if bolts else []
        if bolts and bolts > 4:
            k = max(1, int(w / 0.22))
            pts += [(-w / 2 + i + (w - 2 * i) * j / (k + 1), sy * (hh / 2 - i)) for j in range(1, k + 1) for sy in (-1, 1)]
        for x, y in pts:
            b.bolt((x, y, t), (0, 0, 1), 0.02, zone=bolt)
        if text:
            deco(m, b, 'stencil' if stencil else 'text', (0, 0, t + 0.001), (0, 0, 1), size=(w * 0.9, hh * 0.8), text=text, fg=fg,
                 scale=_fit(m, text, w * 0.9, hh * 0.8), worn=0.3)


def stripes(m, b, h, size, t=0.012, up=(0, 1, 0), bolts=True):
    """a bolted hazard-striped kick plate (yellow and ink)"""
    plate(m, b, h, size, 'hazard_hero', t=t, bolts=4 if bolts else 0, up=up)


def paint_stripes(m, h, size, up=(0, 1, 0), stripe=3):
    """hazard stripes sprayed straight onto the surface at h (no plate)"""
    pt, n = h
    m.decal('hazard', at=tuple(pt), normal=tuple(n), up=tuple(V(up)), size=size, fg=0xdaa614, bg=0x1e232c, stripe=stripe, worn=0.25)


def stencil(m, h, text, size, fg=0xe8e2cc, up=(0, 1, 0), worn=0.3):
    """sprayed stencil letters straight onto the surface at h (the rectangle grows to fit the 3x5 font)"""
    pt, n = h
    size = (max(size[0], (len(text) * 4 + 1) / m.density), max(size[1], 6.5 / m.density))
    m.decal('stencil', at=tuple(pt), normal=tuple(n), up=tuple(V(up)), size=size, text=text, fg=fg, scale=_fit(m, text, *size), worn=worn)


def warn(m, h, s=0.1, up=(0, 1, 0)):
    """a warning triangle sticker"""
    pt, n = h
    m.decal('warn', at=tuple(pt + n * 0.001), normal=tuple(n), up=tuple(V(up)), size=(s, s * 0.9))


def lamps(m, b, h, colors=('green', 'amber', 'red'), step=0.055, r=0.018, up=(0, 1, 0), strip='plastic_black'):
    """a row of indicator lamps in a bolted strip: a hex bezel and a domed glowing lens each"""
    n = len(colors)
    L = step * n + 0.04
    with on(b, h, up):
        b.box((L, r * 2 + 0.04, 0.014), at=(0, 0, 0.007), zone=strip, bevel=0.003)
        for s in (-1, 1):
            b.bolt((s * (L / 2 - 0.014), 0, 0.014), (0, 0, 1), 0.012)
        for i, c in enumerate(colors):
            x = (i - (n - 1) / 2) * step
            b.cyl(r * 1.3, 0.012, at=(x, 0, 0.02), rot=(PI / 2, 0, 0), zone='steel_dark', sides=6)
            b.cyl(r, 0.014, at=(x, 0, 0.033), rot=(PI / 2, 0, 0), zone='glow_' + c, sides=6, r2=r * 0.55)


def lamp(b, h, color='amber', r=0.03, cage=True, up=(0, 1, 0)):
    """a caged work lamp / beacon dome on a flange"""
    with on(b, h, up):
        b.cyl(r * 1.5, 0.016, at=(0, 0, 0.008), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
        b.cyl(r, r * 1.4, at=(0, 0, 0.016 + r * 0.7), rot=(PI / 2, 0, 0), zone='glow_' + color, sides=8, r2=r * 0.6)
        if cage:
            for k in range(3):
                a = TAU * k / 3
                b.tube([(math.cos(a) * r * 1.25, math.sin(a) * r * 1.25, 0.016), (math.cos(a) * r * 1.1, math.sin(a) * r * 1.1, 0.02 + r * 1.4), (0, 0, 0.03 + r * 1.5)], 0.004, zone='steel_dark', sides=4)


def gauge(m, b, h, r=0.05, needle=0.6, zone='brass'):
    """a round dial gauge (bezel, white face, red needle) square to the surface at h"""
    _gauge(m, b, tuple(h[0]), tuple(h[1]), r, needle, zone)


def nameplate(m, b, h, text, size=(0.22, 0.09), zone='brass'):
    """a riveted maker's plate with stamped text"""
    _plate(m, b, text, tuple(h[0]), tuple(h[1]), size, zone)


def vent(b, h, w, hh, up=(0, 1, 0), zone='steel_dark', frame_zone='paint_dark'):
    """a louvred vent grille set on the surface"""
    with on(b, h, up):
        b.grille(w, hh, at=(0, 0, 0.006), zone=zone, frame=frame_zone)


def jbox(m, b, h, size=(0.18, 0.24, 0.08), zone='enamel_blue', up=(0, 1, 0), drop=None, cable='cable_black', label=True):
    """an electrical junction box: a lidded box with four cover screws, a hinge line, a warning sticker and a cable
    gland underneath; `drop` (a model-space point) runs the cable there in band clips"""
    w, hh, d = size
    with on(b, h, up):
        b.box((w, hh, d * 0.7), at=(0, 0, d * 0.35), zone=zone, bevel=0.006)
        b.box((w + 0.01, hh + 0.01, d * 0.3), at=(0, 0, d * 0.85), zone=zone, bevel=0.008)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.bolt((sx * (w / 2 - 0.022), sy * (hh / 2 - 0.022), d), (0, 0, 1), 0.014, zone='steel')
        b.cyl(0.006, hh * 0.8, at=(-w / 2 - 0.006, 0, d * 0.7), zone='steel_dark', sides=5)
        b.cyl(0.018, 0.03, at=(0, -hh / 2 - 0.012, d * 0.45), zone='plastic_black', sides=6)
        if label:
            deco(m, b, 'warn', (0, 0.02, d + 0.002), (0, 0, 1), size=(min(w, hh) * 0.5, min(w, hh) * 0.45))
    if drop is not None:
        g = V(to_model(h, (0, -hh / 2 - 0.03, d * 0.45), up))
        if drop is True:   # straight down to whatever is under the gland, a hand off the face
            e = g + h[1] * 0.02
            e.y = top(m, e.x, e.z, g.y - 0.05) + 0.012
        else:
            e = V(drop)
        mid = V((g.x, e.y + (g.y - e.y) * 0.35, g.z))
        conduit(b, [tuple(g), tuple(mid), tuple(e)], r=0.011, zone=cable)


def conduit(b, pts, r=0.014, zone='cable_black', every=0.32, clip='steel_dark', bend=0.05):
    """a cable or conduit along a polyline with band clamps every `every` metres"""
    b.tube(pts, r, zone, sides=6, bend=bend)
    for a, c in zip(pts, pts[1:]):
        a, c = V(a), V(c)
        L = (c - a).length
        if L < 1e-4:
            continue
        k = max(1, int(L / every))
        for i in range(k):
            p = a.lerp(c, (i + 0.5) / k)
            b.cyl(r * 1.55, 0.022, at=tuple(p), rot=_rot_to(c - a), zone=clip, sides=6)


def pipe(b, pts, r=0.03, zone='steel', every=0.4, bend=0.08, clip='steel_dark', flanges=True):
    """a pipe run with clamp collars along it and flange collars at the ends"""
    b.tube(pts, r, zone, sides=8, bend=bend)
    pts = [V(p) for p in pts]
    for a, c in zip(pts, pts[1:]):
        L = (c - a).length
        k = max(1, int(L / every))
        for i in range(k):
            b.cyl(r * 1.35, 0.03, at=tuple(a.lerp(c, (i + 0.5) / k)), rot=_rot_to(c - a), zone=clip, sides=8)
    if flanges:
        for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])):
            d = (q - p).normalized()
            b.cyl(r * 1.7, 0.024, at=tuple(p + d * 0.012), rot=_rot_to(d), zone=clip, sides=8)


def hinge(b, a, c, r=0.018, n=3, zone='steel_dark', leaf=None):
    """a butt hinge from a to c: knuckles with gaps, pin caps; `leaf` (a direction) adds a strap leaf each side"""
    a, c = V(a), V(c)
    d = c - a
    L = d.length
    rot = _rot_to(d)
    seg = L / (2 * n - 1)
    for i in range(0, 2 * n - 1, 2):
        b.cyl(r, seg * 0.95, at=tuple(a + d * ((i + 0.5) * seg / L)), rot=rot, zone=zone, sides=6)
    b.cyl(r * 0.55, L + 0.02, at=tuple((a + c) / 2), rot=rot, zone='steel', sides=5)
    if leaf is not None:
        lv = V(leaf).normalized()
        for i in range(0, 2 * n - 1, 2):
            p = a + d * ((i + 0.5) * seg / L) + lv * 0.05
            b.box((0.008, 0.008, 0.008), at=tuple(p), zone=zone)


def bolt_row(b, a, c, n, normal, size=0.02, zone='steel_dark'):
    """n bolt heads evenly from a to c, standing on a surface facing `normal`"""
    a, c = V(a), V(c)
    for i in range(n):
        b.bolt(tuple(a.lerp(c, (i + 0.5) / n)), normal, size, zone=zone)


def bolt_ring(b, c, n, r, normal, size=0.018, zone='steel_dark'):
    """n bolt heads round a circle of radius r at c, on a face whose normal is `normal`"""
    N = V(normal).normalized()
    u = N.orthogonal().normalized()
    v = N.cross(u)
    for k in range(n):
        a = TAU * k / n
        b.bolt(tuple(V(c) + (u * math.cos(a) + v * math.sin(a)) * r), tuple(N), size, zone=zone)


def drum(b, at, r=0.22, h=0.62, zone='enamel_blue', yaw=0.0, lid=True):
    """a steel drum with rolling hoops, a lid ring and a bung"""
    x, y, z = at
    b.cyl(r, h, at=(x, y + h / 2, z), zone=zone, sides=12, bevel=0.01)
    for f in (0.3, 0.7):
        b.cyl(r + 0.012, 0.03, at=(x, y + h * f, z), zone=zone, sides=12)
    if lid:
        b.cyl(r + 0.008, 0.02, at=(x, y + h + 0.005, z), zone='steel_dark', sides=12, caps=(False, True))
        b.cyl(0.03, 0.02, at=(x + math.cos(yaw) * r * 0.55, y + h + 0.02, z + math.sin(yaw) * r * 0.55), zone='steel', sides=6)


def extinguisher(b, at, yaw=0.0, h=0.42):
    """a red fire extinguisher on its wall hook height: cylinder, valve head, handle, black hose and nozzle"""
    x, y, z = at
    r = 0.065
    b.cyl(r, h, at=(x, y + h / 2, z), zone='plastic_red', sides=8, bevel=0.012)
    b.cyl(r * 0.45, 0.05, at=(x, y + h + 0.025, z), zone='brass', sides=6)
    c, s = math.cos(yaw), math.sin(yaw)
    b.box((0.12, 0.016, 0.024), at=(x + c * 0.03, y + h + 0.06, z - s * 0.03), rot=(0, yaw, -0.25), zone='steel_dark')
    b.hose([(x - s * r * 0.3 + c * 0.03, y + h + 0.03, z - c * r * 0.3), (x + c * (r + 0.03), y + h - 0.05, z - s * (r + 0.03)),
            (x + c * (r + 0.02), y + h * 0.45, z - s * (r + 0.02))], 0.01, zone='rubber')


def can(b, at, zone='enamel_orange', yaw=0.0):
    """a jerrycan: pressed body with its X ribs, the triple handle and a spout cap"""
    x, y, z = at
    with b.at((x, y, z), (0, yaw, 0)):
        b.box((0.17, 0.34, 0.26), at=(0, 0.17, 0), zone=zone, bevel=0.02)
        for s in (-1, 1):
            b.box((0.012, 0.22, 0.03), at=(s * 0.088, 0.17, 0), rot=(0.55, 0, 0), zone=zone)
            b.box((0.012, 0.22, 0.03), at=(s * 0.088, 0.17, 0), rot=(-0.55, 0, 0), zone=zone)
        b.tube([(0, 0.34, -0.09), (0, 0.39, -0.07), (0, 0.39, 0.03), (0, 0.34, 0.05)], 0.012, zone=zone, bend=0.02)
        b.cyl(0.026, 0.04, at=(0, 0.36, 0.09), rot=(0.6, 0, 0), zone='steel_dark', sides=6)


def tag(m, b, h, text, color='enamel_yellow', size=(0.12, 0.08), up=(0, 1, 0)):
    """a small painted tag plate on two rivets (inspection tag, stores label)"""
    w, hh = size
    with on(b, h, up):
        b.box((w, hh, 0.006), at=(0, 0, 0.003), zone=color, bevel=0.002)
        deco(m, b, 'text', (0, 0, 0.007), (0, 0, 1), size=(w * 0.9, hh * 0.7), text=text, fg=0x1e232c, scale=_fit(m, text, w * 0.9, hh * 0.7), worn=0.1)


def recolor(m, mapping):
    """repaint zones model-wide (call right after Model()): every face asking for a key gets the value's zone, e.g.
    {'paint_olive': 'enamel_blue'}; decals filtered by the old name still find it"""
    z0 = m.zid

    def zid(z):
        if isinstance(z, str) and z in mapping:
            i = z0(mapping[z])
            m.znames[z] = i
            return i
        return z0(z)
    m.zid = zid


def top(m, x, z, y=6.0):
    """the height of the first surface met looking down at (x, z) (0: the floor, when nothing is there)"""
    try:
        return hit(m, (x, y, z), DOWN)[0].y
    except ValueError:
        return 0.0


def free(m, x, z, r, below=0.16):
    """True when the floor round (x, z) within r is clear (nothing built above `below`); warns otherwise"""
    for dx, dz in ((0, 0), (r, 0), (-r, 0), (0, r), (0, -r)):
        y = top(m, x + dx, z + dz)
        if y > below:
            print('  ! %s: (%.2f, %.2f) r %.2f is not clear (%.2f m at %+.2f, %+.2f)' % (m.name, x, z, r, y, dx, dz))
            return False
    return True


def pad_dress(m, b, w, d, h=0.18, number=None, ext=None, back=True):
    """dress a factory pad (_factory.pad): hazard stripes sprayed round its front (and back) faces, a stencilled bay
    number on its left face, and a fire extinguisher at `ext` = (x, z) on the pad when that spot is clear"""
    fz = (d - 0.04) / 2
    for s in ((1, -1) if back else (1,)):
        m.decal('hazard', at=(0, h - 0.07, s * fz), normal=(0, 0, s), size=(w - 0.5, 0.09), fg=0xdaa614, bg=0x1e232c, stripe=3, worn=0.3)
    if number:
        stencil(m, ((-(w - 0.04) / 2, 0.07, 0.25), (-1, 0, 0)), number, (0.12 + 0.135 * len(number), 0.17), fg=0xe5dbc3)
    if ext:
        e = spot(m, ext if isinstance(ext[0], (tuple, list)) else [ext], 0.08, below=h + 0.04)
        if e:
            extinguisher(b, (e[0], h, e[1]), yaw=math.atan2(e[0], e[1]))


def spot(m, cands, r, below=0.16):
    """the first clear floor spot (x, z) among candidates, or None"""
    for x, z in cands:
        if all(top(m, x + dx, z + dz) <= below for dx, dz in ((0, 0), (r, 0), (-r, 0), (0, r), (0, -r))):
            return (x, z)
    print('  ! %s: no clear spot among %s' % (m.name, cands))
    return None
