"""The STEEL shell kit (V9.md 4: "steel panel"; module frames and node naming in _shell.py). A light steel frame of
wide-flange columns every two metres, cold-rolled girts across them, and welded plate panels: each metre is two
plates (0.12..1.56, 1.56..3.0) with a pressed field, welded along the metre line and the course seam, bolted through
to the girts. Heat tint either side of the welds, rust weeping from the bolt rows and the foot are painted in place.
  ft       (body) the concrete kerb the columns and plates stand on; pier a pad footing under a column
  st0      a wide-flange column (base plate, anchor nuts, cap) at a metre's start; vex / cave the same at a corner
  fr       the three girts and the eave beam; fr_* the girts stopped at a hole, trimmer posts and a header
  cl_a/cl_b  the two plates (cl_b's lower plate carries a doubler patch), the weld beads, the kick angle
  cl_*     the same round a door, window or port, with a welded angle frame round the hole
  cvex / ccave  the corner angles
  gable    a gable plate (clipped to the roof line)
  rf_frame a wide-flange rafter and a Z purlin; rf_deck the trapezoidal roof deck; rf_eave an angle fascia and a box
           gutter; rf_ridge the pressed ridge capping; rf_barge the verge angle
"""
from _shell import ShellModel, slab, runs_around, HOLES, WALL_H

MODELS = ['shell_steel']

GIRTS = (0.6, 1.56, 2.5)
ZG = -0.04               # the girts' outer face; the plates sit on it
ZP = ZG - 0.006          # the plates' outer face
ZF = ZP - 0.008          # the pressed field's face
SEAM = 1.56
WELD = dict(hi=0x8e9190, lo=0x2a2f32)


def column(p, cx, cz, h0=0.155, h1=WALL_H - 0.01, w=0.12, d=0.12):
    """a wide-flange column, flanges parallel to the wall (x), web across it (z)"""
    for zz in (cz - d / 2, cz + d / 2 - 0.01):
        slab(p, cx - w / 2, cx + w / 2, h0, h1, zz, zz + 0.01, 'sh_beam')
    slab(p, cx - 0.004, cx + 0.004, h0, h1, cz - d / 2 + 0.01, cz + d / 2 - 0.01, 'sh_beam')
    # base plate and its four anchor nuts, a cap plate
    slab(p, cx - w / 2 - 0.03, cx + w / 2 + 0.03, h0 - 0.016, h0, cz - d / 2 - 0.03, cz + d / 2 + 0.03, 'sh_beam')
    for dx in (-w / 2 - 0.012, w / 2 + 0.012):
        for dz in (-d / 2 - 0.012, d / 2 + 0.012):
            p.cyl(0.012, 0.018, at=(cx + dx, h0 + 0.009, cz + dz), zone='steel_dark', sides=6)
            p.cyl(0.006, 0.03, at=(cx + dx, h0 + 0.015, cz + dz), zone='steel_dark', sides=5)
    slab(p, cx - w / 2 - 0.01, cx + w / 2 + 0.01, h1, h1 + 0.01, cz - d / 2 - 0.01, cz + d / 2 + 0.01, 'sh_beam')


def girt(p, x0, x1, y):
    """a cold-rolled Z girt: web upright against the columns, the outer flange carrying the plates"""
    slab(p, x0, x1, y - 0.06, y + 0.06, -0.004, 0.0, 'sh_primer')
    slab(p, x0, x1, y + 0.056, y + 0.06, 0.0, 0.05, 'sh_primer')
    slab(p, x0, x1, y - 0.06, y - 0.056, ZG, -0.004, 'sh_primer')
    slab(p, x0, x1, y - 0.056, y - 0.04, ZG, ZG + 0.004, 'sh_primer')


def frame(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    if hole:
        a0, a1, y0, y1 = hole
        p = mod.member()
        # trimmer posts either side of the hole (square hollow) and a header channel over it
        for x in (a0 - 0.035, a1 + 0.035):
            p.box((0.07, WALL_H - 0.18, 0.07), at=(x, (WALL_H + 0.17) / 2, 0.035), zone='sh_beam', bevel=0.005)
        slab(p, a0 - 0.07, a1 + 0.07, y1, y1 + 0.1, 0.0, 0.07, 'sh_beam')
        if op == 'window':
            slab(p, a0, a1, y0 - 0.08, y0, 0.0, 0.07, 'sh_beam')
    for gy in GIRTS:
        p = mod.member()
        if hole and hole[2] - 0.07 < gy < hole[3] + 0.17:
            girt(p, 0.0, hole[0] - 0.07, gy)
            girt(p, hole[1] + 0.07, 1.0, gy)
        else:
            girt(p, 0.0, 1.0, gy)
    p = mod.member()
    # the eave beam: a channel along the wall head
    slab(p, 0.0, 1.0, WALL_H - 0.14, WALL_H - 0.13, 0.0, 0.1, 'sh_beam')
    slab(p, 0.0, 1.0, WALL_H - 0.01, WALL_H, 0.0, 0.1, 'sh_beam')
    slab(p, 0.0, 1.0, WALL_H - 0.13, WALL_H - 0.01, 0.0, 0.008, 'sh_beam')
    return mod


def plate(p, x0, x1, y0, y1, hole, field=True):
    """a plate between x0..x1, y0..y1 (cut round a hole) with a pressed field inset 0.08 where it is whole"""
    for a, b, ya, yb in runs_around(hole, x0, x1, y0, y1):
        slab(p, a, b, ya, yb, ZP, ZG, 'sh_steelplate')
    if field and not (hole and hole[2] < y1 and hole[3] > y0):
        p.box((x1 - x0 - 0.16, y1 - y0 - 0.16, 0.008), at=((x0 + x1) / 2, (y0 + y1) / 2, ZF + 0.004), zone='sh_steelplate', bevel=0.006, open=('pz',))


def bead(p, a, b):
    """a weld bead from a to b on the plates' face (a rippled half-round: a 5-sided cylinder half sunk)"""
    import math
    d = [b[i] - a[i] for i in range(3)]
    L = math.sqrt(sum(x * x for x in d))
    c = tuple((a[i] + b[i]) / 2 for i in range(3))
    rot = (0, 0, 0) if abs(d[1]) > 0.5 * L else (0, 0, math.pi / 2)
    p.cyl(0.006, L, at=c, rot=rot, zone='sh_weld', sides=5)


def plates(m, name, op=None, patch=False):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    bolts = []
    for i, (y0, y1) in enumerate(((0.12, SEAM), (SEAM, WALL_H))):
        p = mod.member()
        plate(p, 0.0, 1.0, y0, y1, hole)
        if patch and i == 0:
            # a doubler patch welded over a dent low on the plate
            p.box((0.26, 0.2, 0.006), at=(0.66, 0.42, ZF - 0.001), rot=(0, 0, 0.05), zone='sh_steelplate', bevel=0.003, open=('pz',))
        for gy in GIRTS:
            if y0 < gy < y1:
                for k in range(4):
                    x = 0.125 + 0.25 * k
                    if hole and hole[0] - 0.03 < x < hole[1] + 0.03 and hole[2] - 0.03 < gy < hole[3] + 0.03:
                        continue
                    bolts.append((x, gy - 0.045, ZP - 0.0006))
    p = mod.member()
    # welds: the metre seam (x = 0) and the course seam, the kick angle along the foot
    bead(p, (0.0, 0.12, ZP), (0.0, WALL_H, ZP))
    for a, b, ya, yb in runs_around(hole, 0.0, 1.0, SEAM - 0.001, SEAM + 0.001):
        bead(p, (a, SEAM, ZP), (b, SEAM, ZP))
    for a, b, ya, yb in runs_around(hole, 0.0, 1.0, 0.12, 0.2):
        slab(p, a, b, 0.12, 0.2, ZP - 0.006, ZP, 'sh_steelplate')
        slab(p, a, b, 0.12, 0.126, ZP - 0.06, ZP - 0.006, 'sh_steelplate')
    if hole:
        a0, a1, y0, y1 = hole
        # a welded angle frame round the hole: its leg returns into the reveal
        ys = y0 if op == 'window' else 0.12
        for x, s in ((a0, -1), (a1, 1)):
            slab(p, min(x, x + s * 0.06), max(x, x + s * 0.06), ys, y1 + 0.06, ZP - 0.008, ZP, 'sh_beam')
            slab(p, min(x, x - s * 0.006), max(x, x - s * 0.006), ys, y1, ZP - 0.008, 0.06, 'sh_beam')
        slab(p, a0 - 0.06, a1 + 0.06, y1, y1 + 0.06, ZP - 0.008, ZP, 'sh_beam')
        slab(p, a0, a1, y1 - 0.006, y1, ZP - 0.008, 0.06, 'sh_beam')
        if op == 'window':
            slab(p, a0 - 0.06, a1 + 0.06, y0 - 0.06, y0, ZP - 0.008, ZP, 'sh_beam')
            p.box((a1 - a0 + 0.1, 0.006, 0.09), at=((a0 + a1) / 2, y0 - 0.004, ZP - 0.03), rot=(-0.22, 0, 0), zone='sh_beam')
        if op == 'door':
            slab(p, a0, a1, 0.12, 0.15, ZP - 0.06, 0.1, 'sh_steelplate')
    m.rivets([mod.at(q) for q in bolts], **WELD)
    return mod


def deck(p, x0, x1, z0, z1, y):
    """a trapezoidal roof deck: four ribs a metre (40 mm high), run down the slope (z); +y outward"""
    prof = [(0.0, 0.0), (0.07, 0.0), (0.095, 0.04), (0.155, 0.04), (0.18, 0.0), (0.25, 0.0)]
    xs, hs = [], []
    k = 0
    while True:
        for dx, h in prof[(0 if k == 0 else 1):]:
            x = x0 + k * 0.25 + dx
            if x > x1 + 1e-6:
                break
            xs.append(x)
            hs.append(h)
        k += 1
        if x0 + k * 0.25 > x1 - 1e-6:
            break
    n = len(xs)
    V, F = [], []
    th = 0.004
    for t in (z0, z1):
        for out in (True, False):
            for x, h in zip(xs, hs):
                V.append((x, y + h + (th if out else 0), t))
    idx = lambda t, out, i: (t * 2 + (0 if out else 1)) * n + i  # noqa: E731
    for i in range(n - 1):
        F.append((idx(0, True, i), idx(1, True, i), idx(1, True, i + 1), idx(0, True, i + 1)))
        F.append((idx(0, False, i), idx(0, False, i + 1), idx(1, False, i + 1), idx(1, False, i)))
    p.mesh(V, F, 'sh_rdeck')


def build():
    m = ShellModel('shell_steel', body_module='ft')
    mod = m.module('ft')
    p = mod.member()
    slab(p, 0.0, 1.0, -0.1, 0.14, -0.1, 0.12, 'sh_footing')
    mod = m.module('pier')
    p = mod.member()
    p.prism([(-0.16, -0.45), (0.24, -0.45), (0.2, 0.1), (-0.12, 0.1)], 0.36, at=(0, 0, 0.06), zone='sh_footing')
    for nm, cx, cz in (('st0', 0.0, 0.06), ('vex', 0.06, 0.06), ('cave', -0.06, 0.06)):
        mod = m.module(nm)
        column(mod.member(), cx, cz)
    frame(m, 'fr')
    plates(m, 'cl_a')
    plates(m, 'cl_b', patch=True)
    mod = m.module('cvex')
    p = mod.member()
    slab(p, -0.054, 0.1, 0.12, WALL_H, -0.054, -0.047, 'sh_beam')
    slab(p, -0.054, -0.047, 0.12, WALL_H, -0.047, 0.1, 'sh_beam')
    m.rivets([mod.at((0.07, y, -0.0546)) for y in (0.3, 0.9, 1.5, 2.1, 2.7)] + [mod.at((-0.0546, y, 0.07)) for y in (0.3, 0.9, 1.5, 2.1, 2.7)], **WELD)
    mod = m.module('ccave')
    p = mod.member()
    slab(p, 0.046, 0.1, 0.12, WALL_H, -0.053, -0.046, 'sh_beam')
    slab(p, 0.046, 0.053, 0.12, WALL_H, -0.1, -0.053, 'sh_beam')
    for op in ('door', 'window', 'port'):
        frame(m, 'fr_' + op, op)
        plates(m, 'cl_' + op, op)
    # ---- row 2: the gable plate and the roof tiles
    mod = m.module('gable', row=2, y=1.5)
    p = mod.member()
    slab(p, 0.0, 1.0, 0.0, WALL_H, ZP, ZG, 'sh_steelplate', open=('nx', 'px'))
    bead(p, (0.0, 0.0, ZP), (0.0, WALL_H, ZP))
    mod = m.module('rf_frame', row=2, y=1.5)
    p = mod.member()
    # a wide-flange rafter on the strip's centre line, a Z purlin across it at mid-tile
    slab(p, -0.045, 0.045, 0.0, 0.01, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    slab(p, -0.045, 0.045, 0.13, 0.14, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    slab(p, -0.004, 0.004, 0.01, 0.13, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    p = mod.member()
    slab(p, -0.5, 0.5, 0.14, 0.144, 0.44, 0.5, 'sh_primer', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.144, 0.2, 0.496, 0.5, 'sh_primer', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.196, 0.2, 0.5, 0.56, 'sh_primer', open=('nx', 'px'))
    mod = m.module('rf_deck', row=2, y=1.5)
    p = mod.member()
    deck(p, -0.5, 0.5, 0.0, 1.0, 0.2)
    m.rivets([mod.at((-0.5 + 0.035 + 0.25 * k, 0.2 + 0.004 + 0.0006, 0.5)) for k in range(4)], **WELD)
    mod = m.module('rf_eave', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, -0.06, 0.25, 0.0, 0.006, 'sh_beam', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.244, 0.25, -0.06, 0.006, 'sh_beam', open=('nx', 'px'))
    p = mod.member()
    slab(p, -0.5, 0.5, -0.15, -0.146, 0.006, 0.17, 'sh_galv', open=('nx', 'px'))
    slab(p, -0.5, 0.5, -0.146, 0.02, 0.166, 0.17, 'sh_galv', open=('nx', 'px'))
    slab(p, -0.5, 0.5, -0.146, -0.02, 0.006, 0.01, 'sh_galv', open=('nx', 'px'))
    mod = m.module('rf_ridge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, 0.244, 0.248, -0.06, 0.18, 'sh_galv', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.2, 0.248, 0.176, 0.18, 'sh_galv', open=('nx', 'px'))
    m.rivets([mod.at((x, 0.2485, 0.12)) for x in (-0.465, -0.215, 0.035, 0.285)], **WELD)
    mod = m.module('rf_barge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.006, 0.0, 0.04, 0.27, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    slab(p, -0.006, 0.1, 0.264, 0.27, 0.0, 1.0, 'sh_beam', open=('nz', 'pz'))
    m.export()


build()
