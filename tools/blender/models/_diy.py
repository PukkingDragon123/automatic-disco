"""SCRAP-BUILT KIT (V9.md 4.1: "Tools are DIY and weird"): the pieces every hand-made tool is lashed together from.
Unit 07 had no workshop when it crashed: its arms' tool heads and the beasts' tool arms are bodged from salvage, so
they show how they are held together and what they used to be:
  tape(p, at, axis, r, w)          a wrap of grey duct tape round a round part (slightly skewed, a loose tail)
  lash(p, at, axis, r, turns)      copper wire wound round a joint, its twisted end sticking out
  bolts(p, pts, normal)            mismatched fasteners: hex bolts, a brass one, a rusted one, a wing nut
  can(p, at, axis, r, h)           a salvaged food tin as a housing: rolled rims, ribs, a faded label band, a dent
  pipe(p, pts, r)                  bent rusty pipe (handles, barrels, booms) with a coupler at each bend
  bone(p, a, b, r)                 a beast bone used as a lever or haft (knuckled ends)
  claw(p, a, b, r)                 a curved chitin hook or tooth (tapered, bent)
  plate(p, size, at, rot)          a cut-off scrap of sheet with a hole pattern from its old life
V9 4.2 adds the welder's and fitter's marks:
  bead(p, pts, r)                  a hand-laid weld bead: rippled lumps along a seam
  clamp(p, at, axis, r)            a worm-drive hose clamp: the band and its screw housing
  zip(p, at, axis, r)              a zip tie: band, square head, the cut tail sticking out
  cut(p, w, h, t, at, rot)         a hand-cut plate: grinder-cut uneven edges, a chamfer, old holes
  motor(p, at, axis, r, L)         a salvaged electric motor: finned can, end bells, tie rods, terminal box, shaft
  pack(p, at, size)                a battery pack of cells in shrink wrap, taped round, red and black leads
  wrap(p, a, b, r)                 a grip wound in tape (overlapping skewed turns)
  segs(p, a, b, r)                 a chitin grip: overlapping tapered segments like a beast's leg
Low poly (5-10 sides), painted at 40+ texels/m: chipped paint over rust, grease in the creases.
"""
import math
import random

from lib import PI, TAU
import tex

_R = tex.ramp
for _k, _z in {
    'tape': tex.Z(ramp=_R('steel'), base=4.3, pat='fabric', wear=0.0, grime=0.9, noise=0.55, edge=0.6, crease=1.0),
    'tape_black': tex.Z(ramp=_R('basalt'), base=2.6, pat='fabric', wear=0.0, grime=0.5, noise=0.5, edge=0.6, crease=1.0),
    'tape_red': tex.Z(ramp=_R('stampRed'), base=2.8, pat='fabric', wear=0.0, grime=0.6, noise=0.5, edge=0.5, crease=1.0),
    'lash': tex.Z(ramp=_R('copper'), base=3.6, pat='brushed', wear=0.0, grime=0.5, noise=0.6, edge=1.4),
    'twine': tex.Z(ramp=_R('straw'), base=3.0, pat='fabric', wear=0.0, grime=0.7, noise=0.7, edge=0.5),
    'tin': tex.Z(ramp=_R('quartz'), base=3.2, pat='brushed', wear=0.0, grime=1.0, noise=0.6, edge=1.5),
    'tin_label': tex.Z(ramp=_R('coral'), base=3.4, wear=0.7, bare=_R('quartz'), grime=0.9, noise=0.6, edge=1.0),
    'pipe': tex.Z(ramp=_R('iron'), base=2.8, pat='brushed', wear=0.0, grime=0.8, noise=0.8, edge=1.2),
    'pipe_rust': tex.Z(ramp=_R('rust'), base=2.6, noise=0.9, wear=0.0, grime=0.7),
    'chitin': tex.Z(ramp=_R('plum'), base=2.6, pat='glass', wear=0.0, grime=0.4, noise=0.5, edge=1.6),
    'scrap_green': tex.Z(ramp=_R('olive'), base=3.0, wear=0.65, bare=_R('rust'), grime=0.9, noise=0.6, edge=1.3),
    'scrap_teal': tex.Z(ramp=_R('teal'), base=3.2, wear=0.6, bare=_R('rust'), grime=0.9, noise=0.6, edge=1.3),
    'scrap_yellow': tex.Z(ramp=_R('ochre'), base=3.8, wear=0.6, bare=_R('steel'), grime=0.9, noise=0.6, edge=1.3),
    # V9 4.2 hand-painted scrap: chipped paint over rust, grease low down and in the creases, rust weeping from seams
    'chip_red': tex.Z(ramp=_R('coral'), base=3.0, wear=0.8, bare=_R('rust'), grime=1.0, noise=0.6, edge=1.2, streaks=0.5),
    'chip_orange': tex.Z(ramp=_R('rust'), base=4.3, wear=0.75, bare=_R('iron'), grime=1.0, noise=0.6, edge=1.2, streaks=0.4),
    'chip_yellow': tex.Z(ramp=_R('ochre'), base=4.2, wear=0.8, bare=_R('rust'), grime=1.0, noise=0.6, edge=1.3, streaks=0.5),
    'chip_teal': tex.Z(ramp=_R('teal'), base=3.4, wear=0.75, bare=_R('rust'), grime=1.0, noise=0.6, edge=1.2, streaks=0.5),
    'chip_green': tex.Z(ramp=_R('olive'), base=3.2, wear=0.8, bare=_R('rust'), grime=1.0, noise=0.6, edge=1.2, streaks=0.5),
    'chip_blue': tex.Z(ramp=_R('sapphire'), base=3.2, wear=0.75, bare=_R('rust'), grime=1.0, noise=0.6, edge=1.2, streaks=0.4),
    'chip_cream': tex.Z(ramp=_R('paper'), base=3.4, wear=0.8, bare=_R('rust'), grime=1.2, noise=0.6, edge=1.0, streaks=0.6),
    'motor_grey': tex.Z(ramp=_R('slate'), base=3.0, wear=0.6, bare=_R('steel'), grime=1.2, noise=0.5, edge=1.4, crease=1.4),
    'raw_steel': tex.Z(ramp=_R('steel'), base=3.4, pat='brushed', wear=0.0, grime=1.0, noise=0.7, edge=1.5, crease=1.3, streaks=0.4),
    'greasy': tex.Z(ramp=_R('steel'), base=2.0, pat='brushed', wear=0.0, grime=1.6, noise=0.8, edge=1.6, crease=1.6),
    'weld_bead': tex.Z(ramp=_R('steel'), base=2.6, pat='clumps', wear=0.0, grime=0.3, noise=0.9, edge=1.6, crease=0.8),
    'clamp': tex.Z(ramp=_R('quartz'), base=3.6, pat='brushed', wear=0.0, grime=0.6, noise=0.4, edge=1.8),
    'ziptie': tex.Z(ramp=_R('basalt'), base=2.4, wear=0.0, grime=0.2, noise=0.3, edge=1.2),
    'ziptie_white': tex.Z(ramp=_R('paper'), base=3.6, wear=0.0, grime=0.9, noise=0.3, edge=1.0),
    'cell_wrap': tex.Z(ramp=_R('sapphire'), base=3.0, wear=0.35, bare=_R('quartz'), grime=0.8, noise=0.4, edge=1.2),
    'cell_wrap2': tex.Z(ramp=_R('malachite'), base=2.8, wear=0.35, bare=_R('quartz'), grime=0.8, noise=0.4, edge=1.2),
}.items():
    tex.ZONES.setdefault(_k, _z)

ROT = {'x': (0, 0, PI / 2), 'y': (0, 0, 0), 'z': (PI / 2, 0, 0)}


def _ax(axis):
    return {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]


def _add(a, b, k=1.0):
    return (a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k)


def tape(p, at, axis='x', r=0.05, w=0.05, zone='tape', seed=1, tail=True):
    """a wrap of tape: two skewed turns and a loose tail"""
    rng = random.Random(seed)
    rx, ry, rz = ROT[axis]
    for i in range(2):
        sk = rng.uniform(-0.12, 0.12)
        off = _add(at, _ax(axis), (i - 0.5) * w * 0.45)
        p.cyl(r + 0.005 + i * 0.002, w * 0.6, off, (rx + sk, ry, rz + sk * 0.5), zone, sides=7)
    if tail:
        # the tail hangs off the underside
        d = {'x': (0, -1, 0), 'y': (1, 0, 0), 'z': (0, -1, 0)}[axis]
        t0 = _add(at, d, r + 0.004)
        p.box((w * 0.5, 0.004, w * 0.9) if axis != 'y' else (0.004, w * 0.5, w * 0.9), _add(t0, d, w * 0.35), (rng.uniform(-0.3, 0.3), 0, rng.uniform(-0.2, 0.2)), zone)


def lash(p, at, axis='x', r=0.04, turns=4, pitch=0.012, wire=0.004, zone='lash'):
    """copper wire wound round a joint, its twisted end poking out"""
    a = _ax(axis)
    u = (0, 1, 0) if axis != 'y' else (1, 0, 0)
    v = (a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0])
    pts = []
    n = turns * 6
    for i in range(n + 1):
        t = i / 6 * TAU
        c, s = math.cos(t) * (r + wire), math.sin(t) * (r + wire)
        pts.append(_add(_add(_add(at, a, (i / n - 0.5) * pitch * turns), u, c), v, s))
    end = pts[-1]
    pts.append(_add(end, u, 0.03))
    pts.append(_add(_add(end, u, 0.045), a, 0.012))
    p.tube(pts, wire, zone, sides=3)


def bolts(p, pts, normal=(0, 0, 1), seed=1, size=0.02):
    """mismatched fasteners: every one a different find"""
    rng = random.Random(seed)
    kinds = ['steel_dark', 'brass', 'rust', 'steel', 'steel_dark']
    for i, q in enumerate(pts):
        z = kinds[(i + seed) % len(kinds)]
        s = size * rng.uniform(0.7, 1.35)
        p.bolt(q, normal, s, z, washer=rng.random() < 0.4)
        if rng.random() < 0.18:
            # a wing nut
            n = normal
            p.box((s * 3.2, s * 0.5, s * 0.9) if abs(n[2]) > 0.5 else (s * 0.9, s * 3.2, s * 0.5), _add(q, n, s * 0.9), (0, 0, rng.uniform(0, PI)), 'steel')


def can(p, at, axis='x', r=0.08, h=0.18, label=True, dent=True, zone='tin', seed=1):
    """a food tin as a housing: rolled rims, ribs, a faded label band"""
    rot = ROT[axis]
    a = _ax(axis)
    p.cyl(r, h, at, rot, zone, sides=8)
    for sg in (-1, 1):
        p.cyl(r + 0.006, 0.012, _add(at, a, sg * (h / 2 - 0.004)), rot, zone, sides=8)
    for k in (-0.25, 0.25):
        p.cyl(r + 0.003, 0.008, _add(at, a, k * h), rot, zone, sides=8)
    if label:
        p.cyl(r + 0.0035, h * 0.36, _add(at, a, h * 0.12), rot, 'tin_label', sides=8)
    if dent:
        # a crumple: a flat facet pushed in on one side
        d = {'x': (0, 0, 1), 'y': (0, 0, 1), 'z': (1, 0, 0)}[axis]
        p.box((0.05, 0.05, 0.012) if axis != 'z' else (0.012, 0.05, 0.05), _add(_add(at, d, r - 0.004), a, -h * 0.2), (0.3, 0.2, 0), 'pipe')


def pipe(p, pts, r=0.022, zone='pipe', collar=True, sides=7):
    """bent pipe with a coupler at each bend"""
    p.tube(pts, r, zone, sides=sides, bend=r * 1.5)
    if collar:
        for q in pts[1:-1]:
            p.cyl(r * 1.35, r * 2.2, q, (0, 0, 0), 'pipe_rust', sides=6)


def bone(p, a, b, r=0.02, zone='bone'):
    """a bone shaft with knuckled ends"""
    p.tube([a, b], r, zone, sides=6)
    d = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    L = math.sqrt(sum(c * c for c in d)) or 1
    u = (d[0] / L, d[1] / L, d[2] / L)
    side = (0, 0, 1) if abs(u[2]) < 0.8 else (1, 0, 0)
    for q, sg in ((a, -1), (b, 1)):
        # one knuckle across each end (the two condyles read as one lump at this size)
        c = _add(q, u, sg * r * 0.4)
        p.cyl(r * 1.25, r * 2.6, c, (PI / 2, 0, 0) if side == (0, 0, 1) else (0, 0, PI / 2), zone, sides=5)


def claw(p, a, b, r=0.025, bend=(0, 0.04, 0), zone='chitin'):
    """a curved tapered chitin hook from a (root) to b (tip)"""
    m = ((a[0] + b[0]) / 2 + bend[0], (a[1] + b[1]) / 2 + bend[1], (a[2] + b[2]) / 2 + bend[2])
    p.tube([a, m, b], r, zone, sides=5, r_end=r * 0.12)


def plate(p, size, at, rot=(0, 0, 0), zone='scrap_green', holes=3, seed=1):
    """a cut-off scrap of sheet, its old bolt holes left in"""
    p.box(size, at, rot, zone)
    rng = random.Random(seed)
    for i in range(holes):
        q = (at[0] + rng.uniform(-0.35, 0.35) * size[0], at[1] + size[1] / 2 + 0.001, at[2] + rng.uniform(-0.35, 0.35) * size[2])
        p.cyl(0.007, 0.002, q, rot, 'steel_dark', sides=6)


def _dir(a, b):
    d = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    L = math.sqrt(sum(c * c for c in d)) or 1.0
    return (d[0] / L, d[1] / L, d[2] / L), L


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _perp(a, ang):
    """a unit vector square to axis vector a, turned ang about it"""
    u = (0, 1, 0) if abs(a[1]) < 0.9 else (1, 0, 0)
    u = _cross(a, u)
    L = math.sqrt(sum(c * c for c in u))
    u = (u[0] / L, u[1] / L, u[2] / L)
    v = _cross(a, u)
    return tuple(math.cos(ang) * u[i] + math.sin(ang) * v[i] for i in range(3))


def bead(p, pts, r=0.006, seed=1, zone='weld_bead', step=None):
    """a hand-laid weld bead along a polyline: the ripples of each dab of the rod (a 4-sided tube, its section
    swelling and pinching every few millimetres, wandering a little off the seam)"""
    rng = random.Random(seed)
    out, sc = [], []
    for i in range(len(pts) - 1):
        d, L = _dir(pts[i], pts[i + 1])
        n = max(2, int(L / (step or r * 1.7)))
        for k in range(n):
            t = k / n
            q = tuple(pts[i][j] + d[j] * L * t for j in range(3))
            j_ = _perp(d, rng.uniform(0, TAU))
            q = _add(q, j_, rng.uniform(-0.25, 0.25) * r)
            out.append(q)
            sc.append(1.0 if (len(out) % 2) else 0.62 + rng.uniform(-0.08, 0.1))
    out.append(pts[-1])
    sc.append(0.5)
    prof = [(math.cos(PI / 4 + TAU * i / 4) * r, math.sin(PI / 4 + TAU * i / 4) * r * 0.75) for i in range(4)]
    p.sweep(prof, out, zone, True, False, True, scale=sc)


def clamp(p, at, axis='x', r=0.05, w=0.012, ang=0.6, zone='clamp'):
    """a worm-drive hose clamp round a round part: the band and its screw housing standing off one side"""
    a = _ax(axis) if isinstance(axis, str) else axis
    from lib import _rot_to
    p.cyl(r + 0.0035, w, at, _rot_to(a), zone, sides=9)
    d = _perp(a, ang)
    t = _cross(a, d)
    c = _add(at, d, r + 0.008)
    p.cyl(0.007, w * 2.2, c, _rot_to(t), zone, sides=5)
    p.cyl(0.0055, 0.012, _add(c, t, w * 1.4), _rot_to(t), 'steel_dark', sides=6)


def ztie(p, at, axis='x', r=0.03, ang=2.2, zone='ziptie'):
    """a zip tie: the band, its square head and the cut-off tail"""
    a = _ax(axis) if isinstance(axis, str) else axis
    from lib import _rot_to
    p.cyl(r + 0.0025, 0.0055, at, _rot_to(a), zone, sides=7)
    d = _perp(a, ang)
    t = _cross(a, d)
    c = _add(at, d, r + 0.006)
    p.cyl(0.0065, 0.009, c, _rot_to(d), zone, sides=4)
    p.cyl(0.0022, 0.03, _add(c, t, 0.017), _rot_to(t), zone, sides=3)


def cut(p, w, h, t, at=(0, 0, 0), rot=(0, 0, 0), zone='chip_green', seed=1, holes=2, corner=0.25, rough=0.05, bevel=None):
    """a hand-cut plate (w x h, t thick, faces local +-z): grinder-cut edges that wander, one or two corners lopped
    off, the edges chamfered, a few holes left from its old life"""
    rng = random.Random(seed)
    hw, hh = w / 2, h / 2
    cs = [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]
    pts = []
    for i in range(4):
        x0, y0 = cs[i]
        x1, y1 = cs[(i + 1) % 4]
        k = min(w, h) * corner * rng.uniform(0.2, 1.0) if rng.random() < 0.55 else 0.0
        dx, dy = (x1 - x0), (y1 - y0)
        L = math.hypot(dx, dy)
        ux, uy = dx / L, dy / L
        nx, ny = uy, -ux       # outward (the outline runs counter-clockwise)
        if k > 0:
            pts.append((x0 + ux * k, y0 + uy * k))
        else:
            pts.append((x0, y0))
        for f in (0.33, 0.68):
            j = rng.uniform(-1, 0.4) * rough * min(w, h)
            pts.append((x0 + dx * f + nx * j, y0 + dy * f + ny * j))
        if k > 0:
            pts.append((x1 - ux * k * rng.uniform(0.6, 1.2), y1 - uy * k * rng.uniform(0.6, 1.2)))
    p.prism(pts, t, at, rot, zone, bevel=min(0.003, t * 0.3) if bevel is None else bevel)
    with p.at(at, rot):
        for i in range(holes):
            q = (rng.uniform(-0.3, 0.3) * w, rng.uniform(-0.3, 0.3) * h, t / 2 + 0.0006)
            p.cyl(rng.choice((0.006, 0.008, 0.011)), 0.0012, q, (PI / 2, 0, 0), 'plastic_black', sides=6)


def motor(p, at, axis='x', r=0.07, L=0.16, zone='motor_grey', seed=1, fins=5, box=True):
    """a salvaged electric motor on its side: a finned can, two end bells held by tie rods, a terminal box with its
    cable gland, the shaft stub out the front (+axis)"""
    from lib import _rot_to
    a = _ax(axis) if isinstance(axis, str) else axis
    rot = _rot_to(a)
    h = L / 2
    prof = [(0.0, -h - 0.02), (r * 0.6, -h - 0.02), (r * 0.92, -h), (r, -h + 0.008)]
    for i in range(fins):
        y = -h + 0.02 + (L - 0.04) * (i + 0.5) / fins
        prof += [(r, y - 0.009), (r + 0.012, y - 0.005), (r + 0.012, y + 0.005), (r, y + 0.009)]
    prof += [(r, h - 0.008), (r * 0.92, h), (r * 0.62, h + 0.022), (0.0, h + 0.022)]
    with p.at(at, rot):
        p.lathe(prof, zone=zone, sides=10)
        p.cyl(r * 0.16, 0.06, (0, h + 0.05, 0), zone='raw_steel', sides=6)
        p.box((r * 0.08, 0.03, r * 0.08), (r * 0.16, h + 0.06, 0), zone='steel_dark')
        for k in range(4):
            q = (math.cos(k * TAU / 4 + 0.4) * r * 0.8, 0, math.sin(k * TAU / 4 + 0.4) * r * 0.8)
            p.cyl(0.004, L + 0.05, q, zone='raw_steel', sides=4)
        if box:
            p.box((r * 0.75, r * 0.6, r * 0.9), (r * 0.98, -h * 0.25, 0), (0, 0, 0), zone, bevel=0.004)
            p.cyl(0.009, 0.02, (r * 1.42, -h * 0.25, 0), (0, 0, PI / 2), 'brass', sides=6)
    return rot


def pack(p, at, size=(0.12, 0.07, 0.09), rot=(0, 0, 0), cells=4, zone='cell_wrap', seed=1, leads=True):
    """a battery pack: cells side by side in shrink wrap (their round ends showing), two bands of tape, a pair of
    leads off one end (local frame: cells along local x, side by side along z)"""
    rng = random.Random(seed)
    w, h, d = size
    with p.at(at, rot):
        cr = min(h, d / cells) / 2
        for i in range(cells):
            z = -d / 2 + cr + i * (d - 2 * cr) / max(1, cells - 1)
            p.cyl(cr, w, (0, 0, z), (0, 0, PI / 2), zone, sides=7)
            p.cyl(cr * 0.45, 0.006, (w / 2 + 0.003, 0, z), (0, 0, PI / 2), 'raw_steel', sides=6)
        for x in (-w * 0.28, w * 0.24):
            p.box((w * 0.16, h + 0.008, d + 0.008), (x + rng.uniform(-0.01, 0.01), 0, 0), (rng.uniform(-0.08, 0.08), 0, 0), 'tape', bevel=0.002)
    return p


def wrap(p, a, b, r=0.022, zone='tape_black', seed=1, turns=4):
    """a grip wound in tape: overlapping turns, each a little skewed, a loose end"""
    from lib import _rot_to
    rng = random.Random(seed)
    d, L = _dir(a, b)
    rot = _rot_to(d)
    for i in range(turns):
        q = _add(a, d, L * (i + 0.5) / turns)
        sk = rng.uniform(-0.18, 0.18)
        p.cyl(r + 0.004 + (i % 2) * 0.0015, L / turns * 1.12, q, (rot[0] + sk, rot[1], rot[2] + sk * 0.6), zone, sides=7)


def segs(p, a, b, r=0.024, n=3, zone='chitin'):
    """a chitin grip: overlapping tapered segments (each wider at its front lip), like a beast's leg"""
    from lib import _rot_to
    d, L = _dir(a, b)
    rot = _rot_to(d)
    for i in range(n):
        q = _add(a, d, L * (i + 0.5) / n)
        p.cyl(r * 0.82, L / n * 1.08, q, rot, zone, sides=6, r2=r * 1.12)


def patch(p, at, rot, w, h, zone='chip_cream', seed=1, t=0.008, r=0.005, step=None, bevel=None):
    """a scrap patch laid on a face (local +z out of the face at `at`): a hand-cut plate stitch-welded along two or
    three of its sides"""
    import random as _r
    rng = _r.Random(seed)
    with p.at(at, rot):
        cut(p, w, h, t, (0, 0, t / 2), (0, 0, 0), zone, seed=seed, holes=0, corner=0.3, rough=0.04, bevel=bevel)
        hw, hh = w / 2 * 0.9, h / 2 * 0.9
        cs = [(-hw, -hh, t), (hw, -hh, t), (hw, hh, t), (-hw, hh, t)]
        k = rng.randrange(4)
        n = rng.choice((3, 4)) if step is None else rng.choice((2, 3))
        bead(p, [cs[(k + i) % 4] for i in range(n)], r=r, seed=seed, step=step)


def scrap_pass(m, n=6, seed=1, zones=('chip_teal', 'raw_steel', 'chip_orange', 'chip_cream'), size=(0.14, 0.28),
               ylo=0.2, yhi=0.85, top=1, weld=True, part='body', shell=0.45):
    """V9 4.2 on a machine: the colony built it from scrap, so scrap patches cover its old damage. Casts rays at the
    model's sides from outside; where one meets a flat outer face big enough (five rays agree on the depth and the
    normal) it lays a hand-cut patch, stitch-welded (weld) or nailed with odd bolts, square to the face. `top` patches
    go on flat tops. Only the named part is hit and built on."""
    import _detail as DD
    from mathutils import Vector as V
    rng = random.Random(seed)
    b = m.parts[part]
    lo, hi = [1e9] * 3, [-1e9] * 3
    for v in b.bm.verts:
        for i in range(3):
            lo[i] = min(lo[i], v.co[i])
            hi[i] = max(hi[i], v.co[i])
    ext = [hi[i] - lo[i] for i in range(3)]
    placed, tries = [], 0
    want = n + top
    while len(placed) < want and tries < want * 14:
        tries += 1
        w = rng.uniform(*size)
        h = rng.uniform(size[0], size[1]) * 0.8
        if len(placed) < n:
            ax = rng.choice((0, 2))
            sg = rng.choice((-1, 1))
            o = [0.0, 0.0, 0.0]
            o[1] = lo[1] + ext[1] * rng.uniform(ylo, yhi)
            o[2 - ax] = lo[2 - ax] + ext[2 - ax] * rng.uniform(0.15, 0.85)
            o[ax] = (hi[ax] + 0.5) if sg > 0 else (lo[ax] - 0.5)
            d = [0.0, 0.0, 0.0]
            d[ax] = -sg
            up = (0, 1, 0)
        else:
            o = [lo[0] + ext[0] * rng.uniform(0.2, 0.8), hi[1] + 0.5, lo[2] + ext[2] * rng.uniform(0.2, 0.8)]
            d = [0.0, -1.0, 0.0]
            up = (0, 0, -1)
        o, d = V(o), V(d)
        r = DD._ray(m, o, d, [part])
        if r is None:
            continue
        pt, nrm, dist = r
        if nrm.dot(-d) < 0.9:
            continue
        if len(placed) < n and dist > 0.5 + ext[ax] * shell:
            continue
        if any((pt - q).length < max(w, h) for q in placed):
            continue
        # the four corners must land on the same face
        fx = V(up).cross(nrm).normalized()
        fy = nrm.cross(fx)
        ok = True
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = o + fx * (sx * w * 0.5) + fy * (sy * h * 0.5)
            rr = DD._ray(m, q, d, [part])
            if rr is None or abs(rr[2] - dist) > 0.012 or rr[1].dot(nrm) < 0.98:
                ok = False
                break
        if not ok:
            continue
        placed.append(pt)
        z = zones[len(placed) % len(zones)]
        k = len(placed) + seed * 7
        with DD.on(b, (pt, nrm), up):
            rot = (0, 0, rng.uniform(-0.12, 0.12))
            if weld:
                patch(b, (0, 0, 0), rot, w, h, z, seed=k, t=0.012, r=0.01, step=0.032, bevel=0.0)
                if rng.random() < 0.5:
                    bolts(b, [(-w * 0.32, h * 0.3, 0.012), (w * 0.3, -h * 0.28, 0.012)], (0, 0, 1), seed=k, size=0.022)
            else:
                cut(b, w, h, 0.008, (0, 0, 0.004), rot, z, seed=k, holes=1, corner=0.3, rough=0.04, bevel=0.0)
                bolts(b, [(sx * w * 0.38, sy * h * 0.36, 0.009) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, 1), seed=k, size=0.014)
    return len(placed)
