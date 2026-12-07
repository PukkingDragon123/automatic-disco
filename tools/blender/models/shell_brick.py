"""The BRICK shell kit (V9.md 4: "brick with mortar"; module frames and node naming in _shell.py). The wall is a
one-brick wall, z -0.12 (outside face) .. 0.10, laid in running bond: courses are 3/32 m (three texels), bricks a
quarter metre, so a wall metre is four bricks and 32 courses to the 3 m plate, and the bond carries on across modules.
  ft       (body) the concrete strip footing; the bitumen damp-proof course on it
  fr       the first lift: a plinth four courses high standing 15 mm proud, its splayed capping course, one course more
  vex      the corner racked up first: sandstone quoins, long and short in turn, proud of both faces
  cl_a/cl_b  the four lifts above (courses 7..31) and the concrete ring beam the roof sits on
  fr_* / cl_*  the same round a door, window or port: a precast lintel bearing 120 mm each side, a brick-on-edge
           sill under a window that sheds water past the face, a concrete step at a door
  gable    courses for the gable end (clipped to the roof line by the game)
  rf_frame rafters; rf_deck the sarking boards and five lapped slate courses a metre; rf_eave a timber fascia and a
           cast iron gutter; rf_ridge a half-round clay ridge tile; rf_barge the verge board
"""
import math

from _shell import ShellModel, slab, runs_around, trough, HOLES, WALL_H, PITCH

MODELS = ['shell_brick']

ZO, ZI = -0.12, 0.10
C = 3.0 / 32.0          # one course
LIFTS = [(7, 14), (14, 21), (21, 28), (28, 31)]


def courses(p, x0, x1, y0, y1, hole, zo=ZO, zi=ZI, zone='sh_brick'):
    for a, b, ya, yb in runs_around(hole, x0, x1, y0, y1):
        p.box((b - a, yb - ya, zi - zo), at=((a + b) / 2, (ya + yb) / 2, (zo + zi) / 2), zone=zone, zones={'py': 'sh_brick_top'})


def first_lift(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    if hole and op != 'window':
        hole = (hole[0], hole[1], C, hole[3])
    p = mod.member()
    courses(p, 0.0, 1.0, C, 5 * C, hole, zo=ZO - 0.015)
    p = mod.member()
    # the splayed plinth capping course: its face slopes back from the plinth to the wall face
    for a, b, ya, yb in runs_around(hole, 0.0, 1.0, 5 * C, 6 * C):
        p.prism([(ZO - 0.015, ya), (ZI, ya), (ZI, yb), (ZO, yb)], b - a, at=((a + b) / 2, 0, 0), rot=(0, -math.pi / 2, 0), zone='sh_brick')
    courses(p, 0.0, 1.0, 6 * C, 7 * C, hole)
    if op == 'door':
        p = mod.member()
        # the step: a cast concrete threshold across the opening
        slab(p, hole[0], hole[1], C, HOLES['door'][2], ZO - 0.12, ZI, 'sh_conc_trim')
    return mod


def upper_lifts(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    for c0, c1 in LIFTS:
        p = mod.member()
        courses(p, 0.0, 1.0, c0 * C, c1 * C, hole)
    p = mod.member()
    slab(p, 0.0, 1.0, 31 * C, WALL_H, ZO - 0.01, ZI, 'sh_conc_trim')
    if hole:
        a0, a1, y0, y1 = hole
        p = mod.member()
        # the precast lintel (two courses deep) and, under a window, a brick-on-edge sill
        slab(p, a0 - 0.12, a1 + 0.12, y1, y1 + 2 * C, ZO - 0.012, ZI, 'sh_conc_trim')
        if op == 'window':
            p.box((a1 - a0 + 0.1, C, ZI - ZO + 0.05), at=((a0 + a1) / 2, y0 - C / 2, (ZO - 0.05 + ZI) / 2), rot=(-0.1, 0, 0), zone='sh_brick')
    return mod


def build():
    m = ShellModel('shell_brick', body_module='ft')
    mod = m.module('ft')
    p = mod.member()
    slab(p, 0.0, 1.0, -0.45, 0.08, -0.18, 0.16, 'sh_footing')
    p = mod.member()
    slab(p, 0.0, 1.0, 0.08, C, ZO - 0.018, ZI + 0.004, 'sh_dpc')
    first_lift(m, 'fr')
    # the racked corner with its quoins (the corner square is this wall's: it starts 0.12 before the vertex)
    mod = m.module('vex')
    for g in range(4):
        p = mod.member()
        for k in range(g * 3, min(10, g * 3 + 3)):
            y0, y1 = C + k * 3 * C + 0.004, C + (k + 1) * 3 * C - 0.004
            la, lb = (0.24, 0.12) if k % 2 == 0 else (0.12, 0.24)
            slab(p, ZO - 0.013, la, y0, y1, ZO - 0.013, ZO + 0.004, 'sh_quoin')
            slab(p, ZO - 0.013, ZO + 0.004, y0, y1, ZO + 0.004, lb, 'sh_quoin')
    upper_lifts(m, 'cl_a')
    upper_lifts(m, 'cl_b')
    for op in ('door', 'window', 'port'):
        first_lift(m, 'fr_' + op, op)
        upper_lifts(m, 'cl_' + op, op)
    # ---- row 2: gable courses and the slate roof
    mod = m.module('gable', row=2, y=1.5)
    for y0, y1 in ((0.0, 1.5), (1.5, 3.0)):
        p = mod.member()
        slab(p, 0.0, 1.0, y0, y1, ZO, ZI, 'sh_brick', open=('nx', 'px'))
    mod = m.module('rf_frame', row=2, y=1.5)
    p = mod.member()
    for x in (-0.25, 0.25):
        slab(p, x - 0.025, x + 0.025, 0.0, 0.14, 0.0, 1.0, 'sh_rafter', open=('nz', 'pz'))
    mod = m.module('rf_deck', row=2, y=1.5)
    p = mod.member()
    for xc in (-0.375, -0.125, 0.125, 0.375):
        slab(p, xc - 0.123, xc + 0.123, 0.14, 0.16, 0.0, 1.0, 'sh_roofboard', open=('nz', 'pz'))
    th, lap = 0.012, 0.3
    tilt = math.atan2(th, lap)
    nails = []
    for j in range(5):
        p = mod.member()
        z1 = 0.2 * (j + 1)
        zc = z1 - lap / 2
        p.box((1.0, th, lap), at=(0.0, 0.16 + th * 1.5, zc), rot=(-tilt, 0, 0), zone='sh_slate', open=('nx', 'px'))
        nails += [(x + (0.125 if j % 2 else 0.0), 0.16 + th * 2.6, z1 - 0.215) for x in (-0.44, -0.31, -0.19, -0.06, 0.06, 0.19, 0.31)]
    m.rivets([mod.at(q) for q in nails if -0.5 < q[0] < 0.5], hi=0x7f878b, lo=0x2d404c)
    mod = m.module('rf_eave', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, -0.06, 0.2, 0.0, 0.025, 'sh_trim_h', open=('nx', 'px'))
    p = mod.member()
    with p.at((0, 0.02, 0.025), (-PITCH, 0, 0)):
        with p.at((0, -0.03, 0.08)):
            trough(p, -0.5, 0.5, 0.07, 'iron')
        for x in (-0.25, 0.25):
            slab(p, x - 0.012, x + 0.012, -0.1, 0.0, -0.004, 0.0, 'iron')
            slab(p, x - 0.012, x + 0.012, -0.1, -0.094, 0.0, 0.15, 'iron')
    mod = m.module('rf_ridge', row=2, y=1.5)
    p = mod.member()
    # one side's half of a half-round clay ridge tile, built turned back to the world's vertical
    with p.at((0, 0.2, 0.0), (-PITCH, 0, 0)):
        n, r = 5, 0.11
        V, F = [], []
        for x in (-0.5, 0.5):
            for rr in (r, r - 0.012):
                for i in range(n + 1):
                    a = math.pi / 2 - (math.pi / 2 - 0.25) * i / n
                    V.append((x, math.sin(a) * rr - 0.06, math.cos(a) * rr))
        k = n + 1
        for i in range(n):
            F.append((0 * k + i, 0 * k + i + 1, 2 * k + i + 1, 2 * k + i))
            F.append((1 * k + i + 1, 1 * k + i, 3 * k + i, 3 * k + i + 1))
        F.append((0 * k + n, 1 * k + n, 3 * k + n, 2 * k + n))
        p.mesh(V, F, 'terracotta')
    mod = m.module('rf_barge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.03, 0.0, -0.08, 0.24, 0.0, 1.0, 'sh_batten', open=('nz', 'pz'))
    m.export()


build()
