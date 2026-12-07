"""The CONCRETE shell kit (V9.md 4: "concrete with form-tie holes"; module frames and node naming in _shell.py). A
cast wall z -0.10 (outside) .. 0.12, poured in three one-metre lifts inside plywood forms: the form panels' joints,
the tie holes left in a grid (a pale cone and a rusty weep under each), lift lines with a 2 mm step, bug holes and
stains from the slab edge are painted from the wall's own coordinates.
  ft       (body) the strip footing and the cast kicker the forms stood on
  fr       the rebar cage: verticals in two mats, horizontal bars every 0.3 m, wired at the crossings
  cl_a/cl_b  the three lifts
  fr_* / cl_*  round a door, window or port: trimmer bars round the hole, a precast lintel, a sloped sill with a drip
  slab     a 1 m square of the 0.22 m roof slab with its tarred membrane (flat roof: the game lays it per strip)
  parapet  the upstand round the roof and its precast coping; scupper the galvanised spout through it
"""
from _shell import ShellModel, slab, runs_around, HOLES, WALL_H

MODELS = ['shell_concrete']

ZO, ZI = -0.10, 0.12
LIFTS = ((0.05, 1.0), (1.0, 2.0), (2.0, WALL_H))


def cage(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    inhole = (lambda a, y: hole and hole[0] - 0.03 < a < hole[1] + 0.03 and hole[2] - 0.03 < y < hole[3] + 0.03)
    p = mod.member()
    for zc in (-0.045, 0.065):
        for a in (0.1, 0.3, 0.5, 0.7, 0.9):
            spans = [(0.05, WALL_H - 0.04)]
            if hole and hole[0] - 0.03 < a < hole[1] + 0.03:
                spans = [(0.05, hole[2] - 0.04), (hole[3] + 0.04, WALL_H - 0.04)]
            for y0, y1 in spans:
                if y1 - y0 > 0.05:
                    p.cyl(0.007, y1 - y0, at=(a, (y0 + y1) / 2, zc), zone='sh_rebar', sides=5)
    for half in (0, 1):
        p = mod.member()
        for k in range(10):
            y = 0.2 + k * 0.3
            if (y < 1.55) != (half == 0) or y > WALL_H - 0.05:
                continue
            runs = [(0.0, 1.0)]
            if hole and hole[2] - 0.03 < y < hole[3] + 0.03:
                runs = [(0.0, hole[0] - 0.04), (hole[1] + 0.04, 1.0)]
            for zc in (-0.03, 0.05):
                for x0, x1 in runs:
                    if x1 - x0 > 0.05:
                        p.cyl(0.007, x1 - x0, at=((x0 + x1) / 2, y, zc), rot=(0, 0, 1.5708), zone='sh_rebar', sides=5)
    if hole:
        p = mod.member()
        a0, a1, y0, y1 = hole
        # trimmer bars: diagonals at the hole's corners and a pair over the head
        for zc in (-0.03, 0.05):
            p.cyl(0.008, a1 - a0 + 0.5, at=((a0 + a1) / 2, y1 + 0.08, zc), rot=(0, 0, 1.5708), zone='sh_rebar', sides=5)
            for (cx, cy, ang) in ((a0 - 0.08, y1 + 0.08, 0.785), (a1 + 0.08, y1 + 0.08, -0.785)):
                p.cyl(0.007, 0.4, at=(cx, cy, zc), rot=(0, 0, ang), zone='sh_rebar', sides=5)
    m.rivets([mod.at((a, 0.2 + k * 0.3, -0.045 - 0.008)) for a in (0.1, 0.5, 0.9) for k in range(0, 10, 2) if not inhole(a, 0.2 + k * 0.3)], hi=0xa3aaab, lo=0x3c4148)
    return mod


def lifts(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    for i, (y0, y1) in enumerate(LIFTS):
        p = mod.member()
        d = 0.002 * i
        for a, b, ya, yb in runs_around(hole, 0.0, 1.0, y0, y1):
            slab(p, a, b, ya, yb, ZO + d, ZI, 'sh_conc')
    if hole:
        a0, a1, y0, y1 = hole
        p = mod.member()
        slab(p, a0 - 0.1, a1 + 0.1, y1, y1 + 0.2, ZO - 0.015, ZI, 'sh_conc_trim')
        if op == 'window':
            p.box((a1 - a0 + 0.12, 0.06, ZI - ZO + 0.06), at=((a0 + a1) / 2, y0 - 0.03, (ZO - 0.06 + ZI) / 2), rot=(-0.12, 0, 0), zone='sh_conc_trim')
            slab(p, a0 - 0.06, a1 + 0.06, y0 - 0.075, y0 - 0.06, ZO - 0.07, ZO - 0.05, 'sh_conc_trim')  # drip
        if op == 'door':
            slab(p, a0, a1, 0.0, HOLES['door'][2], ZO - 0.2, ZI, 'sh_conc_trim')
    return mod


def build():
    m = ShellModel('shell_concrete', body_module='ft')
    mod = m.module('ft')
    p = mod.member()
    slab(p, 0.0, 1.0, -0.45, 0.0, -0.18, 0.2, 'sh_footing')
    p = mod.member()
    slab(p, 0.0, 1.0, 0.0, 0.05, ZO, ZI, 'sh_conc')
    cage(m, 'fr')
    lifts(m, 'cl_a')
    lifts(m, 'cl_b')
    for op in ('door', 'window', 'port'):
        cage(m, 'fr_' + op, op)
        lifts(m, 'cl_' + op, op)
    # ---- the flat roof (y from the wall top)
    mod = m.module('slab', row=2, y=1.5)
    p = mod.member()
    slab(p, 0.0, 1.0, 0.0, 0.214, 0.0, 1.0, 'sh_slab')
    p = mod.member()
    slab(p, 0.0, 1.0, 0.214, 0.222, 0.0, 1.0, 'sh_bitumen')
    mod = m.module('parapet', row=2, y=1.5)
    p = mod.member()
    slab(p, 0.0, 1.0, 0.222, 0.38, 0.0, 0.2, 'sh_conc')
    p = mod.member()
    slab(p, 0.0, 1.0, 0.38, 0.44, -0.03, 0.23, 'sh_conc_trim')
    slab(p, 0.0, 1.0, 0.37, 0.38, -0.03, -0.015, 'sh_conc_trim')
    mod = m.module('scupper', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.08, 0.08, 0.222, 0.232, -0.3, 0.22, 'sh_galv')
    slab(p, -0.08, -0.07, 0.232, 0.29, -0.3, 0.0, 'sh_galv')
    slab(p, 0.07, 0.08, 0.232, 0.29, -0.3, 0.0, 'sh_galv')
    m.export()


build()
