"""The SHEET IRON shell kit (V9.md 4: "corrugated sheet on rails"; module frames and node naming in _shell.py).
Square hollow posts in red-oxide primer on bolted base plates, C-section girts across their outer faces, galvanised
corrugated sheets (eight ribs a metre) bolted through the crests at each girt, the upper sheet lapped over the lower;
rust gathers at the laps and the foot and weeps down from every bolt row.
  ft       (body) the concrete kerb the sheets stand on; pier a pad footing under a post
  st0      a post (with its base plate and anchor nuts) at a metre's start; vex / cave the same at a corner
  fr       the three girts and the eave channel; fr_* the girts stopped at a hole, its jamb posts and head
  cl_a/cl_b  the lower and upper sheets; cl_* round a hole, with folded flashings; cvex / ccave corner flashings
  gable    a sheet for the gable (clipped to the roof line)
  rf_frame a channel rafter and a purlin across; rf_deck the roof sheet; rf_eave a fascia channel and a box gutter;
           rf_ridge the rolled ridge capping; rf_barge the barge flashing
"""
from _shell import ShellModel, slab, corr_sheet, runs_around, HOLES, WALL_H

MODELS = ['shell_sheet']

GIRTS = (0.45, 1.55, 2.6)
ZS = -0.04       # the sheets' inside face (the girts' outer flange tips)
CREST = ZS - 0.018 - 0.004


def girt(p, x0, x1, y):
    """a C girt along x: web against the posts (z 0), flanges out to the sheets, lips"""
    slab(p, x0, x1, y - 0.05, y + 0.05, -0.004, 0.0, 'sh_primer')
    for s in (-1, 1):
        yy = y + s * 0.048
        slab(p, x0, x1, yy - 0.002, yy + 0.002, ZS, -0.004, 'sh_primer')
        slab(p, x0, x1, (yy - s * 0.014) if s > 0 else yy, yy if s > 0 else (yy - s * 0.014), ZS, ZS + 0.004, 'sh_primer')


def post(p, x0=0.0, z0=0.0):
    p.box((0.08, WALL_H - 0.155, 0.08), at=(x0 + 0.04, (WALL_H + 0.155) / 2, z0 + 0.04), zone='sh_primer', bevel=0.006)
    slab(p, x0 - 0.03, x0 + 0.11, 0.14, 0.155, z0 - 0.03, z0 + 0.11, 'sh_primer')
    for dx in (-0.015, 0.095):
        for dz in (-0.015, 0.095):
            p.cyl(0.011, 0.02, at=(x0 + dx, 0.165, z0 + dz), zone='steel_dark', sides=6)
            p.cyl(0.005, 0.03, at=(x0 + dx, 0.17, z0 + dz), zone='steel_dark', sides=5)


def frame(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    if hole:
        a0, a1, y0, y1 = hole
        p = mod.member()
        p.box((0.06, WALL_H - 0.155, 0.06), at=(a0 - 0.03, (WALL_H + 0.155) / 2, 0.04), zone='sh_primer', bevel=0.005)
        p.box((0.06, WALL_H - 0.155, 0.06), at=(a1 + 0.03, (WALL_H + 0.155) / 2, 0.04), zone='sh_primer', bevel=0.005)
        girt(p, a0 - 0.06, a1 + 0.06, y1 + 0.05)
    for gy in GIRTS:
        p = mod.member()
        if hole and hole[2] - 0.05 < gy < hole[3] + 0.1:
            girt(p, 0.0, hole[0] - 0.06, gy)
            girt(p, hole[1] + 0.06, 1.0, gy)
        else:
            girt(p, 0.0, 1.0, gy)
    p = mod.member()
    slab(p, 0.0, 1.0, WALL_H - 0.12, WALL_H, 0.0, 0.08, 'sh_primer')
    return mod


def sheets(m, name, op=None):
    mod = m.module(name, row=1 if op else 0)
    hole = HOLES.get(op)
    bolts = []
    for i, (y0, y1, zi) in enumerate(((0.12, 1.62, ZS), (1.52, WALL_H + 0.02, ZS - 0.0045))):
        p = mod.member()
        for a, b, ya, yb in runs_around(hole, 0.0, 1.0, y0, y1):
            corr_sheet(p, a, b, ya, yb, zi, 'sh_corr')
        for gy in GIRTS:
            if y0 < gy < y1 and not (hole and hole[2] - 0.05 < gy < hole[3] + 0.1 and True):
                bolts += [(0.0625 + 0.25 * k, gy, CREST - 0.0006 - (0.0045 if i else 0)) for k in range(4)]
            elif y0 < gy < y1 and hole:
                bolts += [(x, gy, CREST - 0.0006) for x in (0.0625,) if x < hole[0]] + [(0.9375, gy, CREST - 0.0006)]
    m.rivets([mod.at(q) for q in bolts], hi=0xa3aaab, lo=0x2a2f32)
    if hole:
        a0, a1, y0, y1 = hole
        p = mod.member()
        # folded flashings round the hole: jamb angles and a head flashing that kicks water off
        for x in (a0, a1):
            s = -1 if x == a0 else 1
            slab(p, min(x, x + s * 0.05), max(x, x + s * 0.05), y0 - (0.05 if op == 'window' else 0), y1 + 0.05, CREST - 0.006, CREST, 'sh_galv')
            slab(p, min(x, x - s * 0.004), max(x, x - s * 0.004), y0 - (0.05 if op == 'window' else 0), y1 + 0.05, CREST, 0.0, 'sh_galv')
        slab(p, a0 - 0.08, a1 + 0.08, y1 + 0.04, y1 + 0.06, CREST - 0.05, CREST, 'sh_galv')
        slab(p, a0 - 0.08, a1 + 0.08, y1, y1 + 0.06, CREST - 0.052, CREST - 0.048, 'sh_galv')
        if op == 'window':
            p.box((a1 - a0 + 0.12, 0.008, 0.1), at=((a0 + a1) / 2, y0 - 0.03, CREST - 0.03), rot=(-0.25, 0, 0), zone='sh_galv')
    return mod


def build():
    m = ShellModel('shell_sheet', body_module='ft')
    mod = m.module('ft')
    p = mod.member()
    slab(p, 0.0, 1.0, -0.1, 0.14, -0.08, 0.08, 'sh_footing')
    mod = m.module('pier')
    p = mod.member()
    p.prism([(-0.12, -0.45), (0.2, -0.45), (0.17, 0.1), (-0.09, 0.1)], 0.3, at=(0, 0, 0.04), zone='sh_footing')
    for nm in ('st0', 'vex', 'cave'):
        mod = m.module(nm)
        post(mod.member())
    frame(m, 'fr')
    sheets(m, 'cl_a')
    sheets(m, 'cl_b')
    mod = m.module('cvex')
    p = mod.member()
    slab(p, -0.075, 0.08, 0.12, WALL_H, -0.075, -0.068, 'sh_galv')
    slab(p, -0.075, -0.068, 0.12, WALL_H, -0.068, 0.08, 'sh_galv')
    m.rivets([mod.at((0.05, y, -0.0755)) for y in (0.45, 1.0, 1.55, 2.1, 2.6)] + [mod.at((-0.0755, y, 0.05)) for y in (0.45, 1.0, 1.55, 2.1, 2.6)], hi=0xa3aaab, lo=0x2a2f32)
    mod = m.module('ccave')
    p = mod.member()
    slab(p, 0.0, 0.07, 0.12, WALL_H, CREST - 0.006, CREST, 'sh_galv')
    for op in ('door', 'window', 'port'):
        frame(m, 'fr_' + op, op)
        sheets(m, 'cl_' + op, op)
    # ---- row 2: the gable sheet and the roof tiles
    mod = m.module('gable', row=2, y=1.5)
    p = mod.member()
    corr_sheet(p, 0.0, 1.0, 0.0, WALL_H, ZS, 'sh_corr')
    mod = m.module('rf_frame', row=2, y=1.5)
    p = mod.member()
    # a channel rafter on the strip's centre line, then a purlin across it
    slab(p, -0.04, 0.04, 0.0, 0.006, 0.0, 1.0, 'sh_primer', open=('nz', 'pz'))
    slab(p, -0.04, 0.04, 0.114, 0.12, 0.0, 1.0, 'sh_primer', open=('nz', 'pz'))
    slab(p, -0.04, -0.034, 0.006, 0.114, 0.0, 1.0, 'sh_primer', open=('nz', 'pz'))
    p = mod.member()
    slab(p, -0.5, 0.5, 0.12, 0.124, 0.45, 0.55, 'sh_primer', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.124, 0.18, 0.546, 0.55, 'sh_primer', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.176, 0.18, 0.5, 0.546, 'sh_primer', open=('nx', 'px'))
    mod = m.module('rf_deck', row=2, y=1.5)
    p = mod.member()
    corr_sheet(p, -0.5, 0.5, 0.0, 1.0, 0.18, 'sh_rcorr', amp=0.0125, axis='z', edges=False)
    m.rivets([mod.at((-0.4375 + 0.25 * k, 0.18 + 0.0125 + 0.004 + 0.0006, 0.5)) for k in range(4)], hi=0xa3aaab, lo=0x2a2f32)
    mod = m.module('rf_eave', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, -0.04, 0.2, 0.0, 0.004, 'sh_primer', open=('nx', 'px'))
    slab(p, -0.5, 0.5, -0.04, -0.036, 0.0, 0.05, 'sh_primer', open=('nx', 'px'))
    p = mod.member()
    # a box gutter on brackets (built in the slope frame: it hangs a little out of square)
    slab(p, -0.5, 0.5, -0.14, -0.136, 0.01, 0.16, 'sh_galv', open=('nx', 'px'))
    slab(p, -0.5, 0.5, -0.136, 0.0, 0.156, 0.16, 'sh_galv', open=('nx', 'px'))
    slab(p, -0.5, 0.5, -0.136, -0.02, 0.01, 0.014, 'sh_galv', open=('nx', 'px'))
    mod = m.module('rf_ridge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.5, 0.5, 0.205, 0.209, -0.06, 0.16, 'sh_galv', open=('nx', 'px'))
    slab(p, -0.5, 0.5, 0.18, 0.209, 0.156, 0.16, 'sh_galv', open=('nx', 'px'))
    m.rivets([mod.at((x, 0.2095, 0.1)) for x in (-0.375, -0.125, 0.125, 0.375)], hi=0xa3aaab, lo=0x2a2f32)
    mod = m.module('rf_barge', row=2, y=1.5)
    p = mod.member()
    slab(p, -0.006, 0.0, 0.05, 0.24, 0.0, 1.0, 'sh_galv', open=('nz', 'pz'))
    slab(p, -0.006, 0.12, 0.236, 0.24, 0.0, 1.0, 'sh_galv', open=('nz', 'pz'))
    m.export()


build()
