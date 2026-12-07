"""Shared pieces of the factory machines (MODELS v9): the poured pad every machine stands on, the output chute on
the front, the intake hopper on the back and the status lamp. Positions match the old procedural models
(src/factory/models.ts pad / chute / intake / lamp) so belts, cables and smoke still meet them.

Game space: +Y up, +Z the machine's front (its output side), metres, origin at the base centre.
The status lamp is its own node 'lamp' (lens only, painted white-hot): the game tints it per instance with the
machine's status colour. Anchors: 'out' (the chute lip), 'in0'.. (intake mouths), 'smoke' where given.
"""
import math

from lib import PI, TAU, V


def pad(b, w, d, h=0.18):
    """a poured plinth: chamfered top edge, a steel bearing plate with anchor bolts at each corner, a drain grate and
    a hazard-painted kerb strip along the output face"""
    b.box((w - 0.04, h + 0.12, d - 0.04), at=(0, h / 2 - 0.06, 0), zone='concrete', bevel=0.035, open=())
    # kerb strip along the front (output) edge
    b.box((w - 0.24, 0.012, 0.12), at=(0, h + 0.006, d / 2 - 0.12), zone='hazard')
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.15), sz * (d / 2 - 0.15)
            b.box((0.14, 0.014, 0.14), at=(x, h + 0.007, z), zone='steel_dark', bevel=0.004)
            for ox in (-0.04, 0.04):
                b.bolt((x + ox, h + 0.014, z + ox * sx * sz), (0, 1, 0), 0.02)
    if w >= 2:
        gx, gz = -w / 2 + 0.34, -d / 2 + 0.28
        b.box((0.3, 0.01, 0.2), at=(gx, h + 0.002, gz), zone='steel_dark')
        b.box((0.26, 0.012, 0.16), at=(gx, h + 0.004, gz), zone='grate')


def chute(m, b, x, y, d):
    """the output chute on the front face: a folded steel trough on two side brackets, a rubber curtain at the lip"""
    z = d / 2 - 0.12
    with b.at((x, y, z), (0.35, 0, 0)):
        # trough: floor and folded side walls (a U section), lip rolled down
        b.sweep([(-0.21, 0.1), (-0.21, 0.0), (0.21, 0.0), (0.21, 0.1), (0.19, 0.1), (0.19, 0.02), (-0.19, 0.02), (-0.19, 0.1)],
                [(0, 0, -0.2), (0, 0, 0.18)], zone='steel', caps=True)
        b.box((0.44, 0.03, 0.03), at=(0, 0.0, 0.19), zone='steel_dark', bevel=0.006)
        for s in (-1, 1):
            b.bolts([(s * 0.215, 0.06, -0.1), (s * 0.215, 0.06, 0.08)], (s, 0, 0), 0.014)
        # rubber curtain strips hanging off the lip
        for k in range(4):
            b.box((0.095, 0.11, 0.008), at=(-0.15 + k * 0.1, -0.05, 0.205), zone='rubber')
    # brackets back to the machine
    for s in (-1, 1):
        b.square_tube((x + s * 0.2, y - 0.04, z - 0.14), (x + s * 0.2, y - 0.24, z - 0.24), 0.03, zone='paint_dark')
    m.anchor('out', (x, y + 0.05, z + 0.22))


def intake(m, b, x, y, d, name='in0', facing=-1):
    """an intake hopper on the back face (facing -1) or front: a square funnel with a bolted flange collar, a grille
    of flat bars over its mouth and a hazard band on the rim"""
    z = facing * (d / 2 - 0.22)
    s2 = math.sqrt(2)
    # funnel (a four-sided lathe: square sections), its neck and the flange collar
    b.lathe([(0, y - 0.2), (0.15 * s2, y - 0.2), (0.15 * s2, y - 0.12), (0.26 * s2, y + 0.13), (0.28 * s2, y + 0.13), (0.28 * s2, y + 0.17),
             (0.245 * s2, y + 0.17), (0.13 * s2, y - 0.07), (0, y - 0.07)], at=(x, 0, z), zone='paint_dark', sides=4, phase=PI / 4,
            zones=['steel_dark', 'steel_dark', 'paint_dark', 'steel_dark', 'steel_dark', 'steel_dark', 'rust', 'rust'])
    b.box((0.58, 0.012, 0.05), at=(x, y + 0.176, z - facing * 0.26), zone='hazard')
    for k in range(-2, 3):
        b.box((0.016, 0.02, 0.5), at=(x + k * 0.09, y + 0.17, z), zone='steel')
    b.box((0.5, 0.02, 0.016), at=(x, y + 0.172, z), zone='steel')
    for a in (-1, 1):
        for c in (-1, 1):
            b.bolt((x + a * 0.235, y + 0.17, z + c * 0.235), (0, 1, 0), 0.014)
    m.anchor(name, (x, y + 0.18, z))


def status_lamp(m, b, at, post=0.1):
    """the status beacon: a base flange on a short stem, a wire cage, the lens as its own node 'lamp' (tinted by the
    game: steady green working, blinking amber / red when something is wrong)"""
    x, y, z = at
    b.cyl(0.05, 0.016, at=(x, y - 0.075 - post, z), zone='steel_dark', sides=8)
    b.cyl(0.018, post, at=(x, y - 0.075 - post / 2, z), zone='steel_dark', sides=6)
    b.cyl(0.055, 0.03, at=(x, y - 0.06, z), zone='paint_dark', sides=8)
    for k in range(4):
        a = PI / 4 + k * PI / 2
        cx, cz = x + math.cos(a) * 0.056, z + math.sin(a) * 0.056
        b.box((0.008, 0.12, 0.008), at=(cx, y + 0.0, cz), zone='steel_dark')
    b.cyl(0.062, 0.012, at=(x, y + 0.066, z), zone='steel_dark', sides=8, caps=(True, True))
    lamp = m.part('lamp', pivot=(x, y, z))
    lamp.lathe([(0, y - 0.045), (0.045, y - 0.045), (0.045, y + 0.03), (0.03, y + 0.055), (0, y + 0.062)], at=(x, 0, z), zone='glow_white', sides=8)
    return lamp


# ================================================================================================ v9 machine kit
# Hardware every v9 machine shares (round 3): weld beads, gauges, hand wheels, levers, flanged pipe runs, banded
# tanks, planks with nail heads, ladders and guard rails, the beast's work station ('work' anchor) and the burner
# engine (the wreck's one-cylinder engine, rebuilt: the Burner Drill and the standalone 'burner' model use it).
import tex  # noqa: E402

# custom zones (registered once into tex.ZONES so every script can name them)
_R = tex.ramp
for _k, _z in {
    # a weld bead: dark, lumpy, heat-tinted
    'weld': tex.Z(ramp=_R('steel'), base=2.0, pat='clumps', wear=0.0, grime=0.2, noise=0.6, edge=0.6, crease=0.4),
    # soot and ash on a hearth, a chimney mouth
    'soot': tex.Z(ramp=_R('basalt'), base=1.4, wear=0.0, grime=0.0, noise=0.7, edge=0.3, crease=0.5),
    'ash': tex.Z(ramp=_R('stone'), base=2.6, pat='clumps', wear=0.0, grime=0.2, noise=0.8, edge=0.2, crease=0.2),
    # dry-laid field stone (the campfire forge hearth): big clumpy tones
    'stone': tex.Z(ramp=_R('stone'), base=3.2, pat='clumps', wear=0.0, grime=0.5, noise=0.9, edge=0.9, crease=1.2),
    # a clay daub over stone or a beehive kiln's render
    'daub': tex.Z(ramp=_R('clay'), base=3.4, pat='clumps', wear=0.0, grime=0.6, noise=0.7, edge=0.5, crease=0.8),
    # kiln brick: the clay ramp in running bond (redder than firebrick)
    'brick': tex.Z(ramp=_R('clay'), base=3.0, pat='bricks', wear=0.0, grime=0.6, noise=0.3, edge=0.6),
    # cut grass, straw, compost
    'straw': tex.Z(ramp=_R('straw'), base=3.4, pat='fabric', wear=0.0, grime=0.3, noise=0.8, edge=0.3, crease=0.6),
    'grass_cut': tex.Z(ramp=_R('moss'), base=3.2, pat='clumps', wear=0.0, grime=0.2, noise=0.9, edge=0.2, crease=0.4),
    'compost': tex.Z(ramp=_R('soil'), base=2.0, pat='clumps', wear=0.0, grime=0.0, noise=1.0, edge=0.2, crease=0.3),
    'fodder': tex.Z(ramp=_R('sage'), base=3.0, pat='fabric', wear=0.0, grime=0.3, noise=0.8, edge=0.5, crease=0.5),
    # wool and yarn, a woven cloth roll
    'wool': tex.Z(ramp=_R('bone'), base=4.0, pat='clumps', wear=0.0, grime=0.3, noise=0.7, edge=0.3, crease=0.6),
    'yarn': tex.Z(ramp=_R('paper'), base=4.0, pat='fabric', wear=0.0, grime=0.2, noise=0.3, edge=0.4, crease=0.4),
    'cloth': tex.Z(ramp=_R('ochre'), base=3.4, pat='weave', wear=0.0, grime=0.2, noise=0.3, edge=0.5, crease=0.5),
    # raw ore, coal, a log's bark and its end grain
    'ore': tex.Z(ramp=_R('rust'), base=2.6, pat='clumps', wear=0.0, grime=0.0, noise=1.0, edge=0.8, crease=1.0),
    'coal': tex.Z(ramp=_R('basalt'), base=1.6, pat='clumps', wear=0.0, grime=0.0, noise=1.0, edge=1.2, crease=0.8),
    'bark': tex.Z(ramp=_R('soil'), base=2.6, pat='tabby', wear=0.0, grime=0.2, noise=0.8, edge=0.6, crease=0.8),
    'endgrain': tex.Z(ramp=_R('sand'), base=3.6, pat='wood', wear=0.0, grime=0.1, noise=0.3, edge=0.6),
    # painted sheet with panel seams and rivets painted in
    'sheet_olive': tex.Z(ramp=_R('olive'), base=3.2, wear=0.5, bare=_R('steel'), seams=(0.6, 0.5), rivets=0.1),
    'sheet_rust': tex.Z(ramp=_R('rust'), base=3.6, wear=0.5, bare=_R('steel'), seams=(0.6, 0.5), rivets=0.1),
    'sheet_slate': tex.Z(ramp=_R('slate'), base=3.0, wear=0.45, bare=_R('steel'), seams=(0.6, 0.5), rivets=0.1),
    'sheet_cream': tex.Z(ramp=_R('paper'), base=3.0, wear=0.45, bare=_R('steel'), seams=(0.6, 0.5), rivets=0.1),
    'sheet_teal': tex.Z(ramp=_R('teal'), base=3.2, wear=0.45, bare=_R('steel'), seams=(0.6, 0.5), rivets=0.1),
    'sheet_galv': tex.Z(ramp=_R('quartz'), base=2.6, pat='brushed', wear=0.1, noise=0.5, seams=(0.5, 0.5), rivets=0.08),
    # the tread a beast's feet have worn at a work station
    'tread_worn': tex.Z(ramp=_R('steel'), base=3.6, pat='tread', wear=0.3, grime=0.9, noise=0.5),
}.items():
    tex.ZONES.setdefault(_k, _z)

def deco(m, b, kind, at, normal=(0, 0, 1), up=(0, 1, 0), **kw):
    """a decal placed in the part's current frame (inside `with b.at(...)`): at / normal / up go through b.M"""
    M = b.M
    R = M.to_3x3()
    n = (R @ V(normal)).normalized()
    u = (R @ V(up)).normalized()
    m.decal(kind, at=tuple(M @ V(at)), normal=tuple(n), up=tuple(u), **kw)


def dots(m, b, a, c, step=0.06):
    """a painted rivet line in the part's current frame"""
    M = b.M
    m.rivet_line(tuple(M @ V(a)), tuple(M @ V(c)), step)


AX = (0, 0, -PI / 2)    # local +Y onto +X (a cylinder lying along x)
AZ = (PI / 2, 0, 0)     # local +Y onto +Z (a cylinder lying along z)


def weld(b, pts, r=0.008):
    """a weld bead along a polyline (a four-sided lumpy tube)"""
    b.tube(pts, r, zone='weld', sides=4, caps=False)


def weld_ring(b, c, rad, axis='y', r=0.008, n=12):
    """a fillet weld round a pipe or post where it meets a plate"""
    pts = []
    for k in range(n + 1):
        a = TAU * k / n
        u, v = math.cos(a) * rad, math.sin(a) * rad
        pts.append((c[0] + u, c[1], c[2] + v) if axis == 'y' else (c[0], c[1] + u, c[2] + v) if axis == 'x' else (c[0] + u, c[1] + v, c[2]))
    b.tube(pts, r, zone='weld', sides=4, caps=False)


def gauge(m, b, at, normal=(0, 0, 1), r=0.05, needle=0.6, zone='brass'):
    """a round dial gauge: a bezel ring on a stem, the face painted (white face, red needle)"""
    n = V(normal).normalized()
    p = V(at)
    rot = _rot_to_n(n)
    b.cyl(r * 1.15, 0.025, at=tuple(p + n * 0.0125), rot=rot, zone=zone, sides=10)
    b.cyl(r, 0.006, at=tuple(p + n * 0.028), rot=rot, zone='paper', sides=10)
    deco(m, b, 'gauge', tuple(p + n * 0.031), tuple(n), up=(0, 1, 0) if abs(n.y) < 0.9 else (0, 0, -1), size=(r * 2, r * 2), needle=needle)


def _rot_to_n(n):
    from lib import look_rot
    return look_rot(n).to_euler('XYZ')[:]


def hand_wheel(b, at, normal=(0, 0, 1), r=0.12, zone='paint_red', spokes=4, stem=0.08):
    """a valve hand wheel: rim (a closed tube), spokes, hub, and the stem back to the valve body"""
    n = V(normal).normalized()
    p = V(at)
    from lib import look_rot
    R = look_rot(n)
    u = R @ V((1, 0, 0))
    w = R @ V((0, 0, 1))
    c = p + n * stem
    rim = [tuple(c + (u * math.cos(TAU * k / 12) + w * math.sin(TAU * k / 12)) * r) for k in range(12)]
    b.tube(rim, r * 0.12, zone=zone, sides=5, closed=True, caps=False)
    for k in range(spokes):
        a = TAU * k / spokes + 0.3
        e = c + (u * math.cos(a) + w * math.sin(a)) * r
        b.tube([tuple(c), tuple(e)], r * 0.07, zone=zone, sides=4)
    b.cyl(r * 0.22, r * 0.25, at=tuple(c), rot=_rot_to_n(n), zone='steel_dark', sides=6)
    b.cyl(r * 0.1, stem, at=tuple(p + n * stem / 2), rot=_rot_to_n(n), zone='steel', sides=6)


def lever(b, at, length=0.5, tilt=0.35, axis='x', zone='steel', grip='rubber'):
    """a long hand lever on a pivot boss: the bar, a rubber grip at the end (sized for a beast's hand)"""
    x, y, z = at
    b.cyl(0.04, 0.06, at=(x, y, z), rot=AX if axis == 'x' else AZ, zone='steel_dark', sides=8)
    dz, dy = math.sin(tilt) * length, math.cos(tilt) * length
    end = (x, y + dy, z + dz) if axis == 'x' else (x + dz, y + dy, z)
    b.tube([(x, y, z), end], 0.016, zone=zone, sides=6)
    b.cyl(0.026, 0.14, at=end, rot=(tilt, 0, 0) if axis == 'x' else (0, 0, -tilt), zone=grip, sides=6)
    return end


def flange(b, at, axis, r, zone='steel_dark', bolts=6):
    """a bolted pipe flange (a thick disc with bolt heads round it)"""
    rot = AX if axis == 'x' else AZ if axis == 'z' else (0, 0, 0)
    b.cyl(r * 1.6, 0.03, at=at, rot=rot, zone=zone, sides=10)
    nrm = (1, 0, 0) if axis == 'x' else (0, 0, 1) if axis == 'z' else (0, 1, 0)
    for k in range(bolts):
        a = TAU * k / bolts
        if axis == 'x':
            p = (at[0] + 0.016, at[1] + math.cos(a) * r * 1.3, at[2] + math.sin(a) * r * 1.3)
        elif axis == 'z':
            p = (at[0] + math.cos(a) * r * 1.3, at[1] + math.sin(a) * r * 1.3, at[2] + 0.016)
        else:
            p = (at[0] + math.cos(a) * r * 1.3, at[1] + 0.016, at[2] + math.sin(a) * r * 1.3)
        b.bolt(p, nrm, r * 0.35)


def pipe(b, pts, r=0.04, zone='steel', bend=None, flanges=True):
    """a pipe run with bends and a bolted flange at each end"""
    b.tube(pts, r, zone=zone, sides=8, bend=bend if bend is not None else r * 2.2)
    if flanges:
        for i, j in ((0, 1), (-1, -2)):
            a, c = V(pts[i]), V(pts[j])
            d = (c - a)
            ax = 'x' if abs(d.x) >= max(abs(d.y), abs(d.z)) else 'z' if abs(d.z) >= abs(d.y) else 'y'
            q = a + d.normalized() * 0.02
            flange(b, tuple(q), ax, r, bolts=4 if r < 0.05 else 6)


def tank(b, at, r, h, zone='sheet_galv', bands=2, dome=True, legs=0, leg_h=0.0, sides=14):
    """an upright riveted tank: shell, domed head, girth bands (with weld seams), optional legs"""
    x, y, z = at
    y0 = y + leg_h
    prof = [(0, y0), (r * 0.98, y0), (r, y0 + 0.03), (r, y0 + h)]
    if dome:
        prof += [(r * 0.86, y0 + h + r * 0.22), (r * 0.5, y0 + h + r * 0.36), (0.0, y0 + h + r * 0.4)]
    else:
        prof += [(0, y0 + h)]
    b.lathe(prof, at=(x, 0, z), zone=zone, sides=sides)
    for k in range(bands):
        yy = y0 + h * (k + 1) / (bands + 1)
        b.cyl(r + 0.012, 0.04, at=(x, yy, z), zone='steel_dark', sides=sides)
    if legs:
        for k in range(legs):
            a = TAU * k / legs + PI / legs
            lx, lz = x + math.cos(a) * r * 0.8, z + math.sin(a) * r * 0.8
            b.square_tube((lx, y, lz), (lx, y0 + 0.12, lz), 0.06, zone='paint_dark')
            b.box((0.12, 0.012, 0.12), at=(lx, y + 0.006, lz), zone='steel_dark')
            b.bolt((lx, y + 0.012, lz + 0.035), (0, 1, 0), 0.014)


def plank(b, a, c, w=0.14, t=0.025, zone='wood', up=(0, 1, 0), nails=True, nail_every=None):
    """a sawn plank from a to c (its width across `up`'s perpendicular), nail heads at both ends"""
    a, c = V(a), V(c)
    d = (c - a)
    L = d.length
    upv = V(up).normalized()
    side = d.normalized().cross(upv).normalized()
    if side.length < 0.5:
        side = V((1, 0, 0))
    prof = [(-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)]
    b.sweep(prof, [tuple(a), tuple(c)], zone=zone, up=tuple(upv))
    if nails:
        out = upv * (t / 2 + 0.001)
        for e in ([0.05, L - 0.05] if not nail_every else [k * nail_every for k in range(1, int(L / nail_every))]):
            q = a + d.normalized() * e
            for s in (-1, 1):
                b.bolt(tuple(q + side * s * w * 0.28 + out), tuple(upv), 0.012, zone='iron')


def log(b, a, c, r=0.12, sides=8):
    """a round log: bark, end grain on the caps"""
    a, c = V(a), V(c)
    d = c - a
    b.cyl(r, d.length, at=tuple((a + c) / 2), rot=_rot_to_n(d), zone='bark', sides=sides, zcap='endgrain', r2=r * 0.94)


def ladder(b, x, z, y0, y1, w=0.4, facing=(0, 0, 1), zone='paint_dark'):
    """a fixed rung ladder (two stiles, rungs every 0.28 m) standing off a face"""
    f = V(facing).normalized()
    side = V((0, 1, 0)).cross(f).normalized()
    p = V((x, 0, z))
    for s in (-1, 1):
        q = p + side * s * w / 2
        b.square_tube((q.x, y0, q.z), (q.x, y1, q.z), 0.04, zone=zone)
    n = int((y1 - y0) / 0.28)
    for k in range(1, n + 1):
        y = y0 + k * 0.28
        a1, a2 = p - side * w / 2, p + side * w / 2
        b.tube([(a1.x, y, a1.z), (a2.x, y, a2.z)], 0.014, zone='steel', sides=5)


def rail(b, pts, h=0.95, zone='paint_yellow', posts=True, mid=True):
    """a guard rail: posts at each point, a top rail and a knee rail"""
    P = [V(p) for p in pts]
    b.tube([tuple(p + V((0, h, 0))) for p in P], 0.022, zone=zone, sides=6, bend=0.06)
    if mid:
        b.tube([tuple(p + V((0, h * 0.5, 0))) for p in P], 0.016, zone=zone, sides=5, bend=0.05)
    if posts:
        for p in P:
            b.tube([tuple(p), tuple(p + V((0, h, 0)))], 0.02, zone=zone, sides=6)


def gusset(b, at, size=0.14, rot=(0, 0, 0), zone='paint_dark', t=0.012):
    """a triangular gusset plate (welded corner stiffener)"""
    b.prism([(0, 0), (size, 0), (0, size)], t, at=at, rot=rot, zone=zone)


def stencil(m, b, text, at, normal=(0, 0, 1), size=(0.4, 0.1), fg=None, scale=1, worn=0.25, up=(0, 1, 0)):
    """sprayed stencil lettering (worn)"""
    deco(m, b, 'stencil', at, normal, up=up, size=size, text=text, fg=fg if fg is not None else tex.RAMPS['paper'][4],
         scale=scale, worn=worn)


def plate(m, b, text, at, normal=(0, 0, 1), size=(0.3, 0.12), zone='brass', fg=None):
    """a riveted maker's / instruction plate with stamped text"""
    n = V(normal).normalized()
    p = V(at)
    b.box((size[0], size[1], 0.008), at=tuple(p + n * 0.004), rot=_rot_to_n(n) if abs(n.y) > 0.9 else (0, math.atan2(n.x, n.z), 0), zone=zone, bevel=0.002)
    deco(m, b, 'text', tuple(p + n * 0.009), tuple(n), size=(size[0] * 0.9, size[1] * 0.8), text=text,
         fg=fg if fg is not None else tex.RAMPS['ink'][0], worn=0.1)


def work_station(m, b, at, toward, w=0.7, d=0.42, y=0.18, zone='tread_worn', edge='hazard'):
    """the beast's work station: a worn tread plate on the pad where it stands (hazard-edged) and the 'work' anchor
    on the ground just outside the footprint, where a working beast stands facing the machine. `at` is the plate's
    centre (x, z) inside the pad; `toward` the unit vector from the plate out of the footprint."""
    x, z = at
    tx, tz = toward
    rot = (0, math.atan2(tx, tz), 0)
    b.box((w, 0.016, d), at=(x, y + 0.008, z), rot=rot, zone=zone, bevel=0.004)
    if edge:
        b.box((w, 0.018, 0.04), at=(x + tx * (d / 2 - 0.02), y + 0.009, z + tz * (d / 2 - 0.02)), rot=rot, zone=edge)
    m.anchor('work', (x + tx * (d / 2 + 0.38), 0.0, z + tz * (d / 2 + 0.38)), rot=rot)
    m.notes += '; work = beast work spot (ground, faces the machine)' 


def burner_engine(m, b, at=(0, 0, 0), yaw=0.0, fly=None, hull=False):
    """the burner engine (the wreck's auxiliary engine, intact): mounting rails, crankcase and sump, finned barrel,
    head and rocker cover, spark plug and coil, fuel pump and line, air cleaner, exhaust elbow and the crank pulley.
    The flywheel goes on `fly` (a part, spun about the crank's x axis by the game) or on the body. Local frame: the
    crank along x, the flywheel on +x; about 0.95 x 0.8 x 0.6 m."""
    from lib import Part  # noqa: F401
    with b.at(at, (0, yaw, 0)):
        for z in (-0.19, 0.19):
            b.angle((-0.36, 0.0, z), (0.36, 0.0, z), w=0.06, t=0.008, zone='paint_dark', up=(0, 1, 0))
            b.bolts([(-0.3, 0.064, z), (0.3, 0.064, z)], (0, 1, 0), 0.016)
        b.box((0.44, 0.26, 0.34), at=(0, 0.2, 0), zone='iron', bevel=0.02)
        b.box((0.36, 0.07, 0.28), at=(0, 0.06, 0), zone='steel_dark', bevel=0.012)
        b.bolts([(-0.15 + k * 0.1, 0.087, 0.142) for k in range(4)], (0, 0, 1), 0.012)
        b.cyl(0.026, 0.03, at=(0.13, 0.03, 0.08), zone='steel', sides=6)
        fins = [(0.1, 0.33)]
        for k in range(6):
            y = 0.35 + k * 0.042
            fins += [(0.1, y), (0.15, y), (0.15, y + 0.014), (0.1, y + 0.014)]
        fins += [(0.1, 0.61), (0, 0.61)]
        b.lathe(fins, at=(0.02, 0, 0), zone='iron', sides=10)
        b.box((0.3, 0.07, 0.3), at=(0.02, 0.645, 0), zone='iron', bevel=0.012)
        b.box((0.24, 0.07, 0.2), at=(0.02, 0.715, -0.02), zone='paint_red', bevel=0.016)
        b.bolts([(0.02 + sx * 0.09, 0.752, -0.02 + sz * 0.07) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.012)
        b.cyl(0.016, 0.06, at=(0.13, 0.66, 0.12), rot=(0.5, 0, -0.4), zone='ceramic', sides=6)
        b.cyl(0.04, 0.09, at=(-0.13, 0.4, 0.15), rot=AZ, zone='plastic_black', sides=8)
        b.hose([(0.15, 0.69, 0.14), (0.12, 0.76, 0.2), (-0.05, 0.62, 0.22), (-0.13, 0.45, 0.2)], 0.008, zone='cable_red')
        b.cyl(0.08, 0.05, at=(-0.245, 0.24, 0), rot=AX, zone='steel_dark', sides=10)
        b.box((0.08, 0.1, 0.07), at=(-0.15, 0.24, 0.2), zone='paint_dark', bevel=0.01)
        b.cyl(0.035, 0.05, at=(-0.15, 0.31, 0.2), zone='brass', sides=8)
        b.box((0.1, 0.08, 0.08), at=(0.02, 0.5, -0.2), zone='alu', bevel=0.01)
        b.hose([(-0.15, 0.34, 0.2), (-0.17, 0.46, 0.08), (-0.06, 0.52, -0.16), (-0.03, 0.5, -0.2)], 0.009, zone='rubber')
        b.cyl(0.085, 0.07, at=(0.02, 0.5, -0.31), rot=AZ, zone='paint_olive', sides=10)
        b.cyl(0.09, 0.012, at=(0.02, 0.5, -0.35), rot=AZ, zone='steel_dark', sides=10)
        b.cyl(0.05, 0.016, at=(0.02, 0.6, 0.165), rot=AZ, zone='steel_dark', sides=8)
        deco(m, b, 'band', (0, 0.24, 0.171), size=(0.38, 0.035), fg=0xbf6346)
        dots(m, b, (-0.19, 0.31, 0.171), (0.19, 0.31, 0.171), 0.07)
    # the flywheel (on its own part if given): rim, web inset, hub, a balance weight
    f = fly if fly is not None else b
    with f.at(at, (0, yaw, 0)):
        fw = f.cyl(0.25, 0.055, at=(0.26, 0.27, 0), rot=AX, zone='iron', sides=14)
        f.inset(f.side(fw, (1, 0, 0)), 0.05, -0.02, zone='iron')
        f.cyl(0.06, 0.05, at=(0.3, 0.27, 0), rot=AX, zone='steel', sides=8)
        f.bolt((0.326, 0.27, 0), (1, 0, 0), 0.024)
        f.box((0.02, 0.08, 0.1), at=(0.29, 0.27 + 0.16, 0), zone='paint_red', bevel=0.004)
