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
Everything low poly (6-8 sides) and painted at 32 texels/m or coarser so the pixels read.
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
