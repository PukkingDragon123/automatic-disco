"""The Field Bench (factory building 'field_bench', 2 x 2 cells): Unit 07's first hand station, rebuilt from salvage
(V9 4.2). A thick oak top with a bolted steel wear plate on a welded frame of salvaged square tube (gusseted feet,
stretcher, weld beads at the joints); under the right half a cabinet of hand-cut plate with recessed fields and two
bolted drawers, under the left a shelf of offcuts, ingots and the battery that feeds the lantern up the back post
(its glass is the status 'lamp'). A leg vice at the left end, an anvil spiked into a stump at the front right, a
treadle grindstone on its own frame at the right end (the stone 'part0' spinning about x, the treadle 'part1'
rocking) with a drip can over it. Along the back a tool board of mismatched salvage boards with the tools hung on
pegs; a gas bottle with its valve, a regulator gauge under glass and a hose to the brazing torch on its hook, the
board above it sooted. Stock crate at the back ('in0'), finished work in a tray at the front ('out'), the beast's
leather mat at the front ('work'). 120 texels/m.
"""
import math

from lib import Model, PI, TAU
from _factory import log, stencil, work_station
import _detail as D
import _diy as DY
import _mach as K

MODELS = ['field_bench']
m = Model('field_bench', density=120, max_atlas=1024, notes='field bench; part0 = grindstone (spin x), part1 = treadle (rock x)')
K.calm(m)
b = m.body
TOP = 0.86
FL = 0.106                   # floor boards' top
BW, BD = 1.6, 0.74

# ---- ground boards on two bearers
for z in (-0.6, 0.55):
    b.box((1.9, 0.08, 0.1), at=(0, 0.04, z), zone='oak_dark')
for i in range(9):
    x = -0.88 + i * 0.22
    b.box((0.2, 0.026, 1.76), at=(x, 0.093, -0.02), rot=(0, (i % 3 - 1) * 0.006, 0), zone='oak' if i % 3 else 'oak_dark')

# ---- the frame: four legs of salvaged square tube, rails, a stretcher, foot plates, gussets, weld beads
for sx in (-1, 1):
    x = sx * 0.66
    for sz in (-1, 1):
        z = sz * 0.27
        b.square_tube((x, FL, z), (x, TOP - 0.07, z), s=0.05, zone='chip_green', up=(1, 0, 0))
        b.box((0.11, 0.01, 0.11), at=(x, FL + 0.005, z), zone='raw_steel')
        b.model.rivets([(x + 0.035, FL + 0.011, z + 0.035 * sz), (x - 0.035, FL + 0.011, z - 0.035 * sz)])
    for y in (0.3, TOP - 0.1):
        b.square_tube((x, y, -0.3), (x, y, 0.3), s=0.04, zone='chip_green')
    for sz in (-1, 1):
        K.seam(b, [(x - 0.03, TOP - 0.12, sz * 0.24), (x + 0.03, TOP - 0.12, sz * 0.24)], seed=int(3 + sx + sz), r=0.006, step=0.03)
    b.angle((x, 0.33, -0.24), (x, TOP - 0.13, 0.24), w=0.03, t=0.004, zone='raw_steel', up=(1, 0, 0))
b.square_tube((-0.66, 0.3, 0.0), (0.66, 0.3, 0.0), s=0.04, zone='chip_green')

# ---- the top: three thick oak planks, a steel wear plate bolted down, the apron of hull plate
for i, z in enumerate((-0.245, 0.0, 0.245)):
    b.box((BW, 0.07, 0.24), at=(0, TOP - 0.035, z), rot=(0, (i - 1) * 0.003, 0), zone='oak' if i != 1 else 'oak_dark', bevel=0.01)
m.rivets([(x, TOP + 0.001, z) for x in (-0.66, 0.66) for z in (-0.3, -0.19, -0.05, 0.05, 0.19, 0.3)])
K.slab(b, (0.42, 0.014, 0.3), at=(0.1, TOP + 0.007, 0.05), zone='deck_plate', bevel=0.004, sides=())
DY.bolts(b, [(0.1 + sx * 0.18, TOP + 0.014, 0.05 + sz * 0.12) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), seed=2, size=0.016)
K.grease(m, (0.1, TOP + 0.01, 0.05), r=0.12, k=0.6, drip=0.5)
K.slab(b, (BW - 0.1, 0.14, 0.03), at=(0, TOP - 0.14, BD / 2 - 0.015), zone='hull_grey', bevel=0.006, field=0.025, depth=-0.004, sides=('pz',))
stencil(m, b, 'U07', (0.42, TOP - 0.14, BD / 2 + 0.002), (0, 0, 1), size=(0.36, 0.12), fg=0xe8e2cc)
m.decal('hazard', at=(-0.42, TOP - 0.14, BD / 2 + 0.002), normal=(0, 0, 1), size=(0.42, 0.08), fg=0xdaa614, bg=0x1e232c, stripe=3, worn=0.45)

# ---- the cabinet under the right half: cut-plate carcass with fields, two bolted drawers, a scrap patch
CBX = 0.33
K.slab(b, (0.56, 0.44, 0.5), at=(CBX, FL + 0.24, 0.0), zone='chip_teal', bevel=0.012, field=0.04, depth=-0.006, sides=('nx', 'nz'))
for k, y in enumerate((FL + 0.34, FL + 0.14)):
    K.slab(b, (0.48, 0.16, 0.025), at=(CBX, y, 0.262), zone='chip_teal', bevel=0.008, field=0.022, depth=-0.004, sides=('pz',))
    b.handle((CBX - 0.08, y + 0.03, 0.275), (CBX + 0.08, y + 0.03, 0.275), r=0.007, out=0.025, zone='raw_steel')
    DY.bolts(b, [(CBX + s * 0.21, y + 0.055, 0.275) for s in (-1, 1)], (0, 0, 1), seed=k + 4, size=0.014)
K.scrap(b, (CBX - 0.281, FL + 0.28, 0.08), (0, -PI / 2, 0), 0.2, 0.16, 'hull_olive', seed=5, sides=3)
m.decal('text', at=(CBX, FL + 0.415, 0.276), normal=(0, 0, 1), size=(0.22, 0.04), text='FILES', fg=0xe8e2cc, worn=0.3)

# ---- the left shelf: offcut boards, ingots, the battery that feeds the lantern
for i in range(3):
    b.box((0.58, 0.022, 0.15), at=(-0.36, 0.33, -0.17 + i * 0.165), rot=(0, 0.01 * (i - 1), 0), zone='oak' if i != 1 else 'oak_dark')
for i in range(3):
    b.box((0.2, 0.05, 0.08), at=(-0.5 + i * 0.03, 0.366 + (0.05 if i == 2 else 0), 0.12 - (0.04 if i == 2 else i * 0.09)), rot=(0, 0.1 * i, 0),
          zone='iron', bevel=0.01)
DY.pack(b, (-0.2, 0.386, -0.12), size=(0.14, 0.09, 0.12), seed=3)
K.cable(b, [(-0.2, 0.44, -0.18), (-0.6, 0.45, -0.25), (-0.63, 0.78, -0.3), (-0.73, 0.9, -0.47), (-0.73, 1.38, -0.46), (-0.76, 1.42, -0.4)],
        r=0.008, zone='cable_red', glands=False)

# ---- the leg vice at the left end: the oak chop, its iron screw and tommy bar, the guide, a plate in the jaws
VX = -0.82
b.box((0.08, TOP + 0.06, 0.16), at=(VX - 0.04, (TOP + 0.06) / 2 + 0.02, 0.26), zone='oak_dark', bevel=0.01)
b.cyl(0.022, 0.3, at=(VX - 0.02, TOP - 0.12, 0.26), rot=(0, 0, PI / 2), zone='cast_hot', sides=8)
b.cyl(0.04, 0.05, at=(VX - 0.1, TOP - 0.12, 0.26), rot=(0, 0, PI / 2), zone='cast_hot', sides=8)
b.cyl(0.011, 0.3, at=(VX - 0.11, TOP - 0.12, 0.26), zone='raw_steel', sides=6)
b.box((0.24, 0.03, 0.06), at=(VX + 0.04, 0.22, 0.26), zone='oak_dark')
b.box((0.16, 0.12, 0.012), at=(VX + 0.02, TOP + 0.04, 0.26), rot=(0, PI / 2, 0), zone='raw_steel', bevel=0.003)
K.grease(m, (VX - 0.06, TOP - 0.14, 0.26), r=0.06, k=0.8, drip=2.0)

# ---- the anvil on its stump at the front right, a hammer on its face
AXX, AZZ, AY = 0.55, 0.62, 0.56
log(b, (AXX, FL, AZZ), (AXX, AY, AZZ), r=0.17, sides=9)
for k in range(3):
    a = k * TAU / 3 + 0.4
    b.box((0.03, 0.04, 0.012), at=(AXX + math.cos(a) * 0.12, AY + 0.04, AZZ + math.sin(a) * 0.12), rot=(0, -a, 0), zone='cast_hot')
b.box((0.2, 0.05, 0.14), at=(AXX, AY + 0.025, AZZ), zone='cast_hot', bevel=0.01)
b.box((0.12, 0.08, 0.09), at=(AXX, AY + 0.09, AZZ), zone='cast_hot', bevel=0.01)
b.box((0.3, 0.06, 0.11), at=(AXX, AY + 0.16, AZZ), zone='cast_hot', bevel=0.008)
b.cyl(0.05, 0.12, at=(AXX + 0.21, AY + 0.165, AZZ), rot=(0, 0, -PI / 2), zone='cast_hot', sides=6, r2=0.008)
b.box((0.2, 0.006, 0.09), at=(AXX - 0.02, AY + 0.192, AZZ), zone='raw_steel')
b.cyl(0.012, 0.3, at=(AXX - 0.05, AY + 0.21, AZZ + 0.08), rot=(PI / 2, 0.5, 0), zone='oak', sides=6)
b.box((0.04, 0.04, 0.1), at=(AXX - 0.12, AY + 0.21, AZZ - 0.03), rot=(0, 0.5, 0), zone='steel_dark', bevel=0.006)
K.soot(m, (AXX, AY + 0.2, AZZ), r=0.14, k=0.5, rise=0.5)

# ---- the treadle grindstone at the right end: posts and bearing blocks, the trough, the drip can, stone (part0)
GX, GZ, GY = 0.86, -0.28, 0.62
for s in (-1, 1):
    x = GX + s * 0.09
    b.square_tube((x, FL, GZ - 0.12), (x, GY - 0.03, GZ), s=0.04, zone='chip_red')
    b.square_tube((x, FL, GZ + 0.12), (x, GY - 0.03, GZ), s=0.04, zone='chip_red')
    K.slab(b, (0.05, 0.06, 0.08), at=(x, GY, GZ), zone='cast_hot', bevel=0.006, sides=())
b.square_tube((GX - 0.09, 0.3, GZ), (GX + 0.09, 0.3, GZ), s=0.035, zone='chip_red')
K.slab(b, (0.13, 0.1, 0.36), at=(GX, 0.41, GZ), zone='galv_old', bevel=0.008, sides=())
b.box((0.11, 0.01, 0.32), at=(GX, 0.457, GZ), zone='water')
b.tube([(GX + 0.09, GY + 0.03, GZ - 0.04), (GX + 0.09, 1.04, GZ - 0.04), (GX + 0.02, 1.06, GZ - 0.04)], 0.007, 'raw_steel', sides=4)
DY.can(b, (GX, 1.0, GZ - 0.04), axis='y', r=0.045, h=0.1, seed=4)
b.cyl(0.008, 0.06, at=(GX, 0.93, GZ - 0.04), zone='brass', sides=5)
K.grease(m, (GX + 0.1, GY, GZ), r=0.06, k=0.9, drip=2.0)
stone = m.part('part0', pivot=(GX, GY, GZ))
stone.lathe([(0.04, -0.035), (0.19, -0.035), (0.2, -0.025), (0.2, 0.025), (0.19, 0.035), (0.04, 0.035)], at=(GX, GY, GZ), rot=(0, 0, -PI / 2),
            zone='stone', sides=16)
stone.cyl(0.05, 0.08, at=(GX, GY, GZ), rot=(0, 0, PI / 2), zone='cast_hot', sides=8)
stone.cyl(0.012, 0.26, at=(GX, GY, GZ), rot=(0, 0, PI / 2), zone='raw_steel', sides=6)
stone.box((0.012, 0.12, 0.024), at=(GX + 0.13, GY - 0.05, GZ), zone='raw_steel')
tr = m.part('part1', pivot=(GX, 0.14, GZ - 0.28))
tr.box((0.12, 0.03, 0.5), at=(GX, 0.14, GZ), zone='oak', bevel=0.006)
tr.tube([(GX + 0.06, 0.15, GZ + 0.2), (GX + 0.13, GY - 0.1, GZ)], 0.008, 'raw_steel', sides=4)
b.box((0.16, 0.04, 0.06), at=(GX, 0.13, GZ - 0.28), zone='cast_hot')

# ---- the tool board along the back: two posts, mismatched salvage boards, tools on pegs, a top shelf
for x in (-0.76, 0.76):
    b.square_tube((x, FL, -0.5), (x, 1.72, -0.5), s=0.07, zone='oak_dark', bevel=0.006, up=(1, 0, 0))
for i, zn in enumerate(('hull_grey', 'oak', 'chip_orange', 'galv_old')):
    b.box((1.56, 0.16, 0.024), at=(0, 1.05 + i * 0.17, -0.52), rot=(0, 0, (i % 2 - 0.5) * 0.008), zone=zn, bevel=0.004)
m.rivets([(x, 1.05 + i * 0.17, -0.507) for x in (-0.76, 0.76) for i in range(4)])
K.scrap(b, (0.5, 1.12, -0.508), (0, 0, 0.05), 0.2, 0.15, 'raw_steel', seed=7, sides=2)
K.slab(b, (1.7, 0.04, 0.16), at=(0, 1.72, -0.47), zone='oak_dark', bevel=0.006, sides=())
Zb = -0.49
b.prism([(0, 0), (0.5, 0.02), (0.5, 0.12), (0, 0.16)], 0.006, at=(-0.62, 1.3, Zb + 0.02), zone='raw_steel')
b.box((0.1, 0.12, 0.03), at=(-0.66, 1.38, Zb + 0.03), zone='oak', bevel=0.008)
for a in (-0.18, 0.18):
    b.tube([(0.02, 1.62, Zb + 0.025), (0.02 + math.sin(a) * 0.4, 1.62 - math.cos(a) * 0.4, Zb + 0.025)], 0.009, 'cast_hot', sides=4)
b.cyl(0.013, 0.32, at=(0.32, 1.4, Zb + 0.03), zone='oak', sides=6)
b.box((0.12, 0.05, 0.05), at=(0.32, 1.57, Zb + 0.03), zone='steel_dark', bevel=0.008)
for i in range(3):
    b.box((0.02, 0.26, 0.006), at=(-0.16 + i * 0.05, 1.2, Zb + 0.02), zone='steel_dark')
b.tube([(0.58 + math.cos(TAU * k / 10) * 0.09, 1.36 + math.sin(TAU * k / 10) * 0.09, Zb + 0.04) for k in range(10)], 0.016, 'copper', sides=4,
       closed=True, caps=False)
for x, y in ((0.02, 1.66), (0.32, 1.66), (0.58, 1.46), (-0.62, 1.66)):
    b.cyl(0.01, 0.06, at=(x, y, Zb + 0.03), rot=(PI / 2, 0, 0), zone='oak_dark', sides=5)
DY.can(b, (-0.45, 1.81, -0.47), axis='y', r=0.05, h=0.12, seed=2)
b.cyl(0.04, 0.08, at=(0.2, 1.78, -0.47), zone='enamel_yellow', sides=8)

# ---- the gas bottle, its valve wheel and regulator gauge, the hose up to the brazing torch on its hook; soot
BX_, BZ_ = -0.3, -0.78
b.lathe([(0, FL), (0.1, FL), (0.11, FL + 0.03), (0.11, FL + 0.46), (0.07, FL + 0.54), (0.03, FL + 0.56), (0, FL + 0.56)], at=(BX_, 0, BZ_),
        zone='chip_red', sides=10)
b.cyl(0.115, 0.03, at=(BX_, FL + 0.12, BZ_), zone='cast_hot', sides=10)
K.wheel(b, (BX_, FL + 0.6, BZ_), (0, 1, 0), r=0.04, zone='cast_hot', stem=0.03)
b.box((0.06, 0.05, 0.05), at=(BX_, FL + 0.6, BZ_ + 0.05), zone='brass')
K.gauge(m, b, (BX_, FL + 0.6, BZ_ + 0.075), normal=(0, 0, 1), r=0.03, needle=1.1, stem=0.01)
b.hose([(BX_ + 0.03, FL + 0.6, BZ_ + 0.04), (-0.12, 0.9, -0.62), (-0.24, 1.0, -0.48), (-0.3, 1.13, -0.47)], 0.009, zone='rubber')
b.cyl(0.012, 0.16, at=(-0.3, 1.2, -0.475), zone='brass', sides=6)
b.cyl(0.006, 0.05, at=(-0.3, 1.3, -0.47), rot=(0.4, 0, 0), zone='raw_steel', sides=4)
K.soot(m, (-0.3, 1.3, -0.5), r=0.11, k=0.75, rise=1.6, face=(0, 0, 1))
m.decal('text', at=(BX_, FL + 0.3, BZ_ + 0.111), normal=(0, 0, 1), size=(0.16, 0.05), text='GAS', fg=0xe8e2cc, worn=0.4)

# ---- the lantern on its bracket off the left post (its glass is the status lamp)
LX, LY, LZ = -0.76, 1.5, -0.38
b.tube([(LX, LY + 0.25, -0.46), (LX, LY + 0.25, LZ), (LX, LY + 0.17, LZ)], 0.01, 'cast_hot', sides=5, bend=0.02)
b.cyl(0.06, 0.03, at=(LX, LY + 0.14, LZ), zone='cast_hot', sides=8, r2=0.03)
b.cyl(0.055, 0.02, at=(LX, LY - 0.09, LZ), zone='cast_hot', sides=8)
for k in range(4):
    a = TAU * k / 4 + PI / 4
    b.box((0.008, 0.2, 0.008), at=(LX + math.cos(a) * 0.05, LY + 0.02, LZ + math.sin(a) * 0.05), zone='cast_hot')
lamp = m.part('lamp', pivot=(LX, LY + 0.02, LZ))
lamp.cyl(0.042, 0.18, at=(LX, LY + 0.02, LZ), zone='glow_white', sides=8)
K.soot(m, (LX, LY + 0.17, -0.5), r=0.08, k=0.6, rise=1.0, face=(0, 0, 1))

# ---- stock and work on the bench: ingots, a plate, a wire coil, a neural tab half made, a toolbox, an oil can
for i in range(3):
    b.box((0.18, 0.05, 0.07), at=(-0.45 + i * 0.02, TOP + 0.025 + i * 0.05, -0.18), rot=(0, 0.1 * i, 0), zone='iron', bevel=0.01)
b.box((0.24, 0.012, 0.18), at=(-0.1, TOP + 0.006, -0.2), rot=(0, 0.2, 0), zone='raw_steel', bevel=0.003)
b.box((0.08, 0.01, 0.06), at=(0.12, TOP + 0.019, 0.06), zone='chip_green', bevel=0.002)
b.led((0.12, TOP + 0.024, 0.06), 0.01, 'teal', normal=(0, 1, 0))
b.tube([(-0.28 + math.cos(TAU * k / 8) * 0.06, TOP + 0.02, 0.15 + math.sin(TAU * k / 8) * 0.06) for k in range(8)], 0.012, 'copper', sides=4,
       closed=True, caps=False)
with b.at((0.52, TOP, -0.17), (0, 0.12, 0)):
    K.slab(b, (0.38, 0.13, 0.19), (0, 0.065, 0), zone='chip_red', bevel=0.01, field=0.02, depth=-0.004, sides=('pz', 'nz'))
    b.box((0.39, 0.035, 0.2), at=(0, 0.14, 0), zone='chip_red', bevel=0.008)
    b.tube([(-0.1, 0.16, 0), (-0.1, 0.2, 0), (0.1, 0.2, 0), (0.1, 0.16, 0)], 0.01, 'steel_dark', bend=0.02, sides=5)
    for x in (-0.15, 0.15):
        b.box((0.03, 0.04, 0.012), at=(x, 0.12, 0.1), zone='raw_steel')
b.cyl(0.05, 0.09, at=(0.26, TOP + 0.045, -0.27), zone='enamel_yellow', sides=8)
b.cyl(0.03, 0.03, at=(0.26, TOP + 0.105, -0.27), zone='enamel_yellow', sides=8, r2=0.012)
b.tube([(0.26, TOP + 0.11, -0.27), (0.34, TOP + 0.19, -0.23)], 0.006, 'brass', sides=4)
K.grease(m, (0.26, TOP + 0.005, -0.27), r=0.1, k=0.7, drip=0.3)

# ---- the stock crate at the back right (in0), the finished-work tray at the front (out), the water drum
CX, CZ = 0.42, -0.78
for i in range(3):
    for s in (-1, 1):
        b.box((0.52, 0.08, 0.02), at=(CX, 0.15 + i * 0.1, CZ + s * 0.19), zone='oak' if (i + s) % 2 else 'oak_dark')
for s in (-1, 1):
    b.box((0.02, 0.3, 0.4), at=(CX + s * 0.26, 0.25, CZ), zone='oak_dark', bevel=0.004)
b.box((0.48, 0.12, 0.34), at=(CX, 0.2, CZ), zone='ore', bevel=0.03)
m.anchor('in0', (CX, 0.4, CZ))
TX, TZ = 0.0, 0.72
b.box((0.5, 0.025, 0.3), at=(TX, 0.13, TZ), zone='oak')
for s in (-1, 1):
    b.box((0.5, 0.08, 0.02), at=(TX, 0.17, TZ + s * 0.14), zone='oak_dark', bevel=0.004)
    b.box((0.02, 0.08, 0.28), at=(TX + s * 0.24, 0.17, TZ), zone='oak_dark', bevel=0.004)
b.box((0.16, 0.012, 0.12), at=(TX - 0.08, 0.15, TZ), rot=(0, 0.3, 0), zone='raw_steel', bevel=0.003)
b.cyl(0.02, 0.2, at=(TX + 0.1, 0.16, TZ), rot=(0, 0, PI / 2), zone='cast_hot', sides=6)
m.anchor('out', (TX, 0.2, TZ + 0.1))
work_station(m, b, (-0.4, 0.62), (0, 1), w=0.56, d=0.34, y=FL, zone='leather', edge=None)
D.drum(b, (-0.6, FL, -0.8), r=0.17, h=0.52, zone='enamel_blue')
D.stencil(m, ((-0.6, 0.4, -0.629), (0, 0, 1)), 'H2O', (0.3, 0.16), fg=0xe5dbc3)
m.export()
