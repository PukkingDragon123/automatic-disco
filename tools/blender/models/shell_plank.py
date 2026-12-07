"""The PLANK shed's wall, roof and gable kit (V9.md 2.7 "planks with studs and nails"; module frames and node naming in
_shell.py, the game side in src/rooms/render/glbKit.ts). One wall metre goes up as:
  ft       (body) the treated mudsill on the piers
  pier     a precast pier block under a post (corners and every second metre) with the galvanised strap over the sill
  st0      the stud at the metre's start (where no corner post stands)
  vex/cave the 100 mm corner post at a convex / concave corner
  fr       the frame: the middle stud, staggered noggins, the doubled top plate (frb: with a let-in brace)
  fr_door / fr_window / fr_port   jack and king studs, the header, cripples, a sill trimmer under a window
  cl_a/cl_b  seventeen lapped weatherboards, each nailed at the studs, butt joints staggered on the studs
  cl_door / cl_window / cl_port   the boards round the hole, the jamb linings, casings, head drip cap, window stool
  cvex/ccave the corner boards over a convex corner, the batten in a concave one
  gable    the gable infill (boards and a gable stud), clipped to the roof line by the game
  rf_frame two rafters per metre; rf_deck board-and-batten down the slope; rf_eave the fascia and a half-round
           gutter on its hangers; rf_ridge the ridge cap board; rf_barge the barge board on a gable end
"""
import math

from _shell import ShellModel, slab, lap_board, lap_point, trough, HOLES, WALL_H, PITCH

MODELS = ['shell_plank']

D = 0.1          # frame depth (z 0..D inside the wall line)
SILL = (0.05, 0.15)
PLATE = 2.9
BOARD0, EXPOSE, BOARD_H = 0.12, 0.17, 0.2
ROWS = 17


def stud(p, x0, x1, y0, y1, zone='sh_stud'):
    slab(p, x0, x1, y0, y1, 0.0, D, zone)


def flat(p, x0, x1, y0, y1):
    slab(p, x0, x1, y0, y1, 0.0, D, 'sh_plate')


def plates(mod):
    p = mod.member()
    slab(p, 0.0, 1.0, PLATE, PLATE + 0.05, 0, D, 'sh_plate')
    p = mod.member()
    slab(p, 0.0, 1.0, PLATE + 0.05, WALL_H, 0, D, 'sh_plate')


def frame(m, name, op=None, brace=False):
    mod = m.module(name, row=1 if op else 0)
    Hh = HOLES.get(op)
    p = mod.member()
    if not Hh:
        stud(p, 0.475, 0.525, SILL[1], PLATE)
    else:
        a0, a1, y0, y1 = Hh
        stud(p, a0 - 0.05, a0, SILL[1], PLATE)     # king + jack
        stud(p, a1, a1 + 0.05, SILL[1], PLATE)
        hd = 0.1 if op == 'port' else 0.15
        p = mod.member()
        flat(p, a0 - 0.05 + 0.001, a1 + 0.05 - 0.001, y1, y1 + hd)  # header
        if y1 + hd < PLATE - 0.1:
            stud(p, 0.475, 0.525, y1 + hd, PLATE)
        if op == 'window':
            p = mod.member()
            flat(p, a0 + 0.001, a1 - 0.001, y0 - 0.05, y0)
            for x in (0.3, 0.7):
                stud(p, x - 0.025, x + 0.025, SILL[1], y0 - 0.05)
    # noggins at mid height, staggered (not across a hole)
    p = mod.member()
    if not Hh:
        spans = [(0.05, 0.475, 0.0), (0.525, 1.0, 0.06)]
    elif op == 'port':
        spans = [(0.15, 0.475, 0.0), (0.525, 0.85, 0.06)]
    else:
        spans = []
    for x0, x1, dy in spans:
        flat(p, x0 + 0.001, x1 - 0.001, 1.45 + dy, 1.55 + dy)
    if brace and not Hh:
        p = mod.member()
        xa, ya, xb, yb = 0.07, SILL[1] + 0.08, 0.95, PLATE - 0.05
        L, ang = math.hypot(xb - xa, yb - ya), math.atan2(yb - ya, xb - xa)
        p.box((L, 0.09, 0.022), at=((xa + xb) / 2, (ya + yb) / 2, D + 0.011), rot=(0, 0, ang), zone='sh_plate')
    plates(mod)


def boards(m, name, op=None, seed=0):
    """the weatherboards, one member per board; butt joints land on the studs (x 0.5 or the metre's ends)"""
    mod = m.module(name, row=1 if op else 0)
    Hh = HOLES.get(op)
    nails = []
    for k in range(ROWS):
        yb = BOARD0 + k * EXPOSE
        yt = yb + BOARD_H
        runs = [(0.0, 1.0)]
        if Hh and yt > Hh[2] - 0.02 and yb < Hh[3] + 0.02:
            runs = [r for r in ((0.0, Hh[0]), (Hh[1], 1.0)) if r[1] - r[0] >= 0.12]
        if not runs:
            continue
        p = mod.member()
        j = (k * 7 + seed * 3) % 5    # 0/1: a joint on the middle stud, 2: a joint at the metre's end, else none
        for x0, x1 in runs:
            if not Hh and j <= 1:
                lap_board(p, x0, 0.4985, yb, 'sh_board', ends=(False, True))
                lap_board(p, 0.5015, x1, yb, 'sh_board', ends=(True, False))
                nails += [lap_point(0.47, yb, 0.03), lap_point(0.53, yb, 0.03)]
            elif not Hh and j == 2:
                lap_board(p, 0.0015, 0.9985, yb, 'sh_board', ends=(True, True))
                nails += [lap_point(0.03, yb, 0.03), lap_point(0.97, yb, 0.03), lap_point(0.5, yb, 0.03)]
            else:
                lap_board(p, x0, x1, yb, 'sh_board', ends=(x0 > 0.01, x1 < 0.99))
                for na in (0.025, 0.5) if not Hh else ((x0 + 0.03,) if x0 > 0.01 else (0.025,)) + ((x1 - 0.03,) if x1 < 0.99 else ()):
                    if x0 + 0.01 < na < x1 - 0.01:
                        nails.append(lap_point(na, yb, 0.03))
    m.rivets([mod.at(q) for q in nails])
    if Hh:
        casings(m, mod, op)
    return mod


def trim_v(p, x0, x1, y0, y1, z0, z1):
    slab(p, x0, x1, y0, y1, z0, z1, 'sh_trim_v')


def trim_h(p, x0, x1, y0, y1, z0, z1):
    slab(p, x0, x1, y0, y1, z0, z1, 'sh_trim_h')


def casings(m, mod, op):
    a0, a1, y0, y1 = HOLES[op]
    p = mod.member()
    # jamb linings through the wall (the hole's sides, head and, for a window, its sill)
    trim_v(p, a0, a0 + 0.02, max(y0, SILL[1]), y1, -0.036, D)
    trim_v(p, a1 - 0.02, a1, max(y0, SILL[1]), y1, -0.036, D)
    trim_h(p, a0 + 0.02, a1 - 0.02, y1 - 0.02, y1, -0.036, D)
    p = mod.member()
    if op == 'door':
        trim_v(p, 0.0, a0, BOARD0 - 0.02, y1, -0.06, -0.036)
        trim_v(p, a1, 1.0, BOARD0 - 0.02, y1, -0.06, -0.036)
        trim_h(p, -0.01, 1.01, y1, y1 + 0.14, -0.06, -0.036)
        trim_h(p, -0.02, 1.02, y1 + 0.14, y1 + 0.165, -0.085, -0.036)
        # the threshold: a hardwood sill across the opening
        slab(p, a0, a1, SILL[1] - 0.01, SILL[1] + 0.02, -0.07, D, 'sh_ledge')
    else:
        trim_v(p, a0 - 0.08, a0, y0 - (0.05 if op == 'window' else 0.0), y1, -0.06, -0.036)
        trim_v(p, a1, a1 + 0.08, y0 - (0.05 if op == 'window' else 0.0), y1, -0.06, -0.036)
        trim_h(p, a0 - 0.1, a1 + 0.1, y1, y1 + 0.1, -0.06, -0.036)
        trim_h(p, a0 - 0.12, a1 + 0.12, y1 + 0.1, y1 + 0.125, -0.085, -0.036)
        if op == 'window':
            trim_h(p, a0 + 0.02, a1 - 0.02, y0, y0 + 0.02, -0.036, D)
            trim_h(p, a0 - 0.06, a1 + 0.06, y0 - 0.16, y0 - 0.05, -0.06, -0.036)        # apron
            p.box((a1 - a0 + 0.16, 0.035, 0.12), at=((a0 + a1) / 2, y0 - 0.03, -0.05), rot=(-0.12, 0, 0), zone='sh_trim_h')  # stool, sloped to shed water
        else:
            trim_h(p, a0 - 0.08, a1 + 0.08, y0 - 0.05, y0, -0.06, -0.036)


def build():
    m = ShellModel('shell_plank', body_module='ft')
    # ---- row 0: the footing, piers, posts, plain frames and boards, corners
    mod = m.module('ft')
    p = mod.member()
    slab(p, 0.0, 1.0, SILL[0], SILL[1], 0.0, D, 'sh_sill')
    m.rivets([mod.at((0.5, SILL[1] + 0.0005, 0.05))])
    mod = m.module('pier')
    p = mod.member()
    p.prism([(-0.08, -0.45), (0.18, -0.45), (0.15, SILL[0]), (-0.05, SILL[0])], 0.24, at=(0, 0, 0.05), zone='sh_footing')
    p = mod.member()
    slab(p, 0.03, 0.07, SILL[0] - 0.03, SILL[1] + 0.003, -0.004, 0.0, 'sh_galv')
    slab(p, 0.03, 0.07, SILL[1], SILL[1] + 0.003, 0.0, D, 'sh_galv')
    slab(p, 0.03, 0.07, SILL[0] - 0.03, SILL[1] + 0.003, D, D + 0.004, 'sh_galv')
    m.rivets([mod.at((0.05, SILL[0] + 0.05, -0.0045)), mod.at((0.05, SILL[1] + 0.0035, 0.05))])
    mod = m.module('st0')
    stud(mod.member(), 0.0, 0.05, SILL[1], PLATE)
    for nm in ('vex', 'cave'):
        mod = m.module(nm)
        p = mod.member()
        p.box((0.1, PLATE - SILL[1], 0.1), at=(0.05, (PLATE + SILL[1]) / 2, 0.05), zone='sh_stud', bevel=0.006)
    frame(m, 'fr')
    frame(m, 'frb', brace=True)
    boards(m, 'cl_a', seed=0)
    boards(m, 'cl_b', seed=1)
    mod = m.module('cvex')
    p = mod.member()
    trim_v(p, -0.06, 0.1, BOARD0 - 0.02, WALL_H, -0.06, -0.036)
    p = mod.member()
    trim_v(p, -0.06, -0.036, BOARD0 - 0.02, WALL_H, -0.036, 0.1)
    mod = m.module('ccave')
    trim_v(mod.member(), 0.0, 0.036, BOARD0, WALL_H, -0.072, -0.036)
    # ---- row 1: openings
    for op in ('door', 'window', 'port'):
        frame(m, 'fr_' + op, op)
        boards(m, 'cl_' + op, op, seed=2)
    # ---- row 2: the gable panel and the roof tiles (lifted clear of the ground's AO)
    mod = m.module('gable', row=2, y=1.5)
    p = mod.member()
    stud(p, 0.475, 0.525, 0.0, WALL_H)
    nails = []
    for k in range(0, 18, 2):
        p = mod.member()
        for kk in (k, k + 1):
            yb = kk * EXPOSE
            lap_board(p, 0.0, 1.0, yb, 'sh_board')
            nails.append(lap_point(0.5, yb, 0.03))
    m.rivets([mod.at(q) for q in nails])
    mod = m.module('rf_frame', row=2, y=1.5)
    p = mod.member()
    for x in (-0.25, 0.25):
        slab(p, x - 0.025, x + 0.025, 0.0, 0.14, 0.0, 1.0, 'sh_rafter', open=('nz', 'pz'))
    mod = m.module('rf_deck', row=2, y=1.5)
    nails = []
    for i, xc in enumerate((-0.375, -0.125, 0.125, 0.375)):
        p = mod.member()
        slab(p, xc - 0.122, xc + 0.122, 0.14, 0.162, 0.0, 1.0, 'sh_roofboard', open=('nz', 'pz'))
        for z in (0.25, 0.75):
            for xn in (xc - 0.09, xc + 0.09):
                if abs(abs(xn) - 0.25) < 0.1:
                    nails.append((xn, 0.1625, z))
    p = mod.member()
    for xc in (-0.25, 0.0, 0.25):
        slab(p, xc - 0.025, xc + 0.025, 0.162, 0.18, 0.0, 1.0, 'sh_batten', open=('nz', 'pz'))
        nails.append((xc, 0.1805, 0.5))
    slab(p, 0.475, 0.5, 0.162, 0.18, 0.0, 1.0, 'sh_batten', open=('nz', 'pz', 'px'))
    slab(p, -0.5, -0.475, 0.162, 0.18, 0.0, 1.0, 'sh_batten', open=('nz', 'pz', 'nx'))
    m.rivets([mod.at(q) for q in nails])
    mod = m.module('rf_eave', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, -0.06, 0.2, 0.0, 0.025, 'sh_trim_h', open=('nx', 'px'))
    p = mod.member()
    # the gutter hangs plumb off the fascia (built in a frame turned back to the world's vertical)
    with p.at((0, 0.02, 0.025), (-PITCH, 0, 0)):
        with p.at((0, -0.03, 0.075)):
            trough(p, -0.5, 0.5, 0.065, 'sh_galv')
        for x in (-0.25, 0.25):
            slab(p, x - 0.012, x + 0.012, -0.1, 0.0, -0.004, 0.0, 'iron')
            slab(p, x - 0.012, x + 0.012, -0.1, -0.096, 0.0, 0.14, 'iron')
    mod = m.module('rf_ridge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, 0.18, 0.2, -0.12, 0.17, 'sh_trim_h', open=('nx', 'px'))
    m.rivets([mod.at((x, 0.2005, 0.12)) for x in (-0.25, 0.0, 0.25)])
    mod = m.module('rf_barge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.03, 0.0, -0.08, 0.22, 0.0, 1.0, 'sh_batten', open=('nz', 'pz'))
    m.export()


build()
