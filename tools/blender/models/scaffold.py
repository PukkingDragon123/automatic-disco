"""The building SITE kit (V9.md 4): tube-and-fitting scaffold bays that stand outside a room's walls while it is framed,
clad and roofed (src/rooms/render/glbKit.ts scaffold(), piece -2), and the pallet a stockpile sits on.
scaffold_bay  modules in the wall-segment frame (x along the wall, y up from the floor level, z inward: the scaffold
              is outside, z -0.6 inner standards .. -1.4 outer):
  bay2  (body) a 2 m bay: the standards at its start on sole boards, two boarded lifts (1.45 and 2.45 m), ledgers
        and transoms with their couplers, guard and mid rails and toe boards on the outer face, a face brace
  bay1  the same 1 m long, to finish an odd run
  bay_end  the pair of standards that closes a run
scaffold_pallet  a four-way block pallet (1.2 x 0.8 m, deck at 0.15 m) and a survey stake with flagging tape
"""
import math

import numpy as np

from _shell import ShellModel, slab, _z, R, fx_grain, GRID_Z

MODELS = ['scaffold_bay', 'scaffold_pallet']

ZI, ZO = -0.6, -1.4
LIFTS = (1.45, 2.45)
TOP = 3.5
TR = 0.024

_z('sc_tube', ramp=R('quartz'), base=3.0, noise=0.3, wear=0.0, grime=0.5, edge=0.6, crease=0.6, light=1.3, fx=None)
_z('sc_pallet', ramp=R('sand'), base=3.4, noise=0.3, wear=0.0, grime=0.4, edge=0.7, crease=0.8, fx=fx_grain(0, lines=16, weather=0.25), ramp2=R('stone', lo=2))
_z('sc_block', ramp=R('sand'), base=3.0, noise=0.4, wear=0.0, grime=0.4, edge=0.7, crease=0.8, fx=fx_grain(2, lines=12))
_z('sc_stake', ramp=R('sand'), base=3.4, noise=0.3, wear=0.0, grime=0.5, edge=0.7, crease=0.8, fx=fx_grain(1, lines=14))


def tube(p, a, b, r=TR):
    """a scaffold tube from a to b (straight, axis-aligned or not)"""
    d = [b[i] - a[i] for i in range(3)]
    L = math.sqrt(sum(x * x for x in d))
    c = tuple((a[i] + b[i]) / 2 for i in range(3))
    # the cylinder runs along +y: turn it onto d
    if abs(d[0]) < 1e-6 and abs(d[2]) < 1e-6:
        rot = (0, 0, 0)
    else:
        rx = math.atan2(math.hypot(d[0], d[2]), d[1])
        ry = math.atan2(d[0], d[2])
        rot = (rx, ry, 0)
    with p.at(c, (0, rot[1], 0)):
        p.cyl(r, L, rot=(rot[0], 0, 0), zone='sc_tube', sides=6)


def coupler(p, at):
    p.box((0.07, 0.06, 0.07), at=at, zone='steel_dark', bevel=0.008)


def standards(p, x):
    for z in (ZI, ZO):
        tube(p, (x, 0.06, z), (x, TOP, z))
        slab(p, x - 0.075, x + 0.075, 0.045, 0.055, z - 0.075, z + 0.075, 'steel_dark')
        p.cyl(0.03, 0.03, at=(x, 0.07, z), zone='steel_dark', sides=6)
    slab(p, x - 0.11, x + 0.11, 0.0, 0.045, ZO - 0.15, ZI + 0.15, 'sh_board', open=())


def bay(m, name, L, row):
    mod = m.module(name, row=row)
    p = mod.member()
    standards(p, 0.0)
    # the kicker lift: ledgers low on both lines
    for z in (ZI, ZO):
        tube(p, (0.0, 0.2, z), (L, 0.2, z))
        coupler(p, (0.0, 0.2, z))
    for ly in LIFTS:
        p = mod.member()
        for z in (ZI, ZO):
            tube(p, (0.0, ly - 0.05, z), (L, ly - 0.05, z))
            coupler(p, (0.0, ly - 0.05, z))
        for x in ([0.0, 1.0] if L > 1.5 else [0.0]):
            tube(p, (x + 0.05, ly, ZI + 0.15), (x + 0.05, ly, ZO - 0.15))
            coupler(p, (x + 0.05, ly, ZI))
            coupler(p, (x + 0.05, ly, ZO))
        # four boards across the bay, butted on the transoms, the steel bands near each end
        for k in range(4):
            z0 = ZO + 0.03 + k * 0.19
            p.box((L - 0.004, 0.038, 0.185), at=(L / 2, ly + 0.0425, z0 + 0.0925), zone='sh_scafboard', bevel=0.004)
    p = mod.member()
    for ly in LIFTS:
        for h in (0.5, 0.95):
            tube(p, (0.0, ly + h, ZO), (L, ly + h, ZO))
            coupler(p, (0.0, ly + h, ZO))
        slab(p, 0.0, L, ly + 0.025, ly + 0.175, ZO - 0.06, ZO - 0.03, 'sh_scafboard')
    # the face brace across the outer face (one per bay, alternate bays leaning the other way is the game's mirror)
    tube(p, (0.06, 0.25, ZO - 0.05), (L - 0.06, LIFTS[1] + 0.9, ZO - 0.05))
    coupler(p, (0.06, 0.25, ZO - 0.05))
    coupler(p, (L - 0.06, LIFTS[1] + 0.9, ZO - 0.05))
    return mod


class BayModel(ShellModel):
    """the bays are longer than the kit's 3 m layout grid allows in x: one module a row, painted from x = 0"""

    def origins(self, P):
        O = np.zeros_like(P)
        O[:, 2] = np.floor((P[:, 2] + 2.0) / GRID_Z) * GRID_Z
        return O


def scaffold_bay():
    m = BayModel('scaffold_bay', body_module='bay2', max_atlas=512)
    bay(m, 'bay2', 2.0, row=0)
    bay(m, 'bay1', 1.0, row=1)
    mod = m.module('bay_end', row=2)
    p = mod.member()
    standards(p, 0.0)
    m.export()


def scaffold_pallet():
    m = ShellModel('scaffold_pallet', body_module='pallet', max_atlas=256)
    b = m.body
    # blocks (three rows of three), bottom boards along x, stringer boards, top deck boards
    for x in (-0.55, 0.0, 0.55):
        for z in (-0.35, 0.0, 0.35):
            slab(b, x - 0.05, x + 0.05, 0.022, 0.1, z - 0.05, z + 0.05, 'sc_block')
    for z in (-0.35, 0.0, 0.35):
        slab(b, -0.6, 0.6, 0.0, 0.022, z - 0.05, z + 0.05, 'sc_pallet')
        slab(b, -0.6, 0.6, 0.1, 0.122, z - 0.05, z + 0.05, 'sc_pallet')
    for k in range(5):
        x = -0.55 + k * 0.275
        b.box((0.12, 0.022, 0.8), at=(x, 0.133, 0.0), zone='sc_block', bevel=0.003)
    m.rivets([(-0.55 + k * 0.275 + dx, 0.1445, z) for k in range(5) for dx in (-0.035, 0.035) for z in (-0.35, 0.0, 0.35)], hi=0x7f878b, lo=0x2a2f32)
    # the survey stake at a corner with a length of flagging tape
    st = m.part('stake')
    st.box((0.04, 1.1, 0.04), at=(0.68, 0.45, 0.46), rot=(0.04, 0, -0.03), zone='sc_stake', bevel=0.004)
    st.box((0.044, 0.16, 0.044), at=(0.69, 0.92, 0.46), rot=(0.04, 0, -0.03), zone='paint_orange')
    st.box((0.012, 0.05, 0.22), at=(0.7, 0.97, 0.58), rot=(0.25, 0.4, 0.1), zone='paint_orange')
    st.box((0.012, 0.05, 0.18), at=(0.7, 0.93, 0.6), rot=(-0.3, 0.2, 0.2), zone='paint_orange')
    m.export()


scaffold_bay()
scaffold_pallet()
