"""The Field Bench (factory building 'field_bench', 2 x 2 cells): Unit 07's first hand station. A heavy plank bench on
splayed trestle legs with a stretcher and a bottom shelf of offcuts; a leg vice (wooden jaw, iron screw and tommy
bar) at the left end, a small anvil spiked into a log stump, a treadle grindstone on its own frame (the wheel is
'part0', spun about +x; the treadle 'part1' rocks), a tool board along the back (hammer, tongs, saw, files, a
coil of wire), stock on the bench (ingots, a plate in the vice, wire), a lantern on a bracket whose glass is the
status 'lamp'. Input crate at the back ('in0'), finished work in a tray at the front right ('out'); the beast's
work station is the worn plank at the front ('work').
"""
import math

from lib import Model, PI, TAU
from _factory import plank, log, stencil, deco, work_station, weld, AX, AZ

MODELS = ['field_bench']
m = Model('field_bench', density=32, max_atlas=512, notes='field bench; part0 = grindstone (spin x), part1 = treadle (rock x)')
b = m.body
TOP = 0.86
# ---- ground boards under the bench (a rough plank floor on two bearers)
for z in (-0.6, 0.55):
    b.box((1.9, 0.08, 0.1), at=(0, 0.04, z), zone='wood_dark', bevel=0.012)
for i in range(9):
    x = -0.88 + i * 0.22
    plank(b, (x, 0.093, -0.9), (x, 0.093, 0.86), w=0.2, t=0.026, zone='wood' if i % 3 else 'wood_dark')

# ---- the trestles: splayed legs, a cross rail and a long stretcher, pegged
BW, BD = 1.6, 0.74
for sx in (-1, 1):
    x = sx * 0.66
    for sz in (-1, 1):
        b.box((0.09, TOP - 0.15, 0.09), at=(x + sx * 0.03, (TOP + 0.1) / 2, sz * 0.27), rot=(sz * -0.06, 0, sx * 0.06), zone='wood_dark', bevel=0.01)
    b.box((0.07, 0.1, 0.62), at=(x, 0.32, 0), zone='wood_dark', bevel=0.01)
    b.box((0.07, 0.1, 0.62), at=(x, TOP - 0.13, 0), zone='wood_dark', bevel=0.01)
    for z in (-0.25, 0.25):
        b.cyl(0.014, 0.09, at=(x, TOP - 0.13, z), rot=AX, zone='wood', sides=6)
b.box((1.32, 0.1, 0.06), at=(0, 0.32, 0), zone='wood_dark', bevel=0.01)
# a bottom shelf of offcuts and a sack
for i in range(4):
    plank(b, (-0.6, 0.38, -0.22 + i * 0.15), (0.6, 0.38, -0.22 + i * 0.15), w=0.13, t=0.022, zone='wood', nails=False)
b.box((0.36, 0.22, 0.26), at=(0.3, 0.5, -0.05), zone='fabric_ochre', bevel=0.05)
for i in range(3):
    b.box((0.2, 0.05, 0.1), at=(-0.35 + i * 0.03, 0.42 + i * 0.05, 0.05), rot=(0, i * 0.4, 0), zone='iron', bevel=0.012)

# ---- the top: three thick planks, nailed, edges worn, a front apron
for i, z in enumerate((-0.25, 0, 0.25)):
    b.box((BW, 0.07, 0.24), at=(0, TOP - 0.035, z), zone='wood', bevel=0.012)
    for x in (-0.66, 0.66):
        b.bolt((x, TOP, z - 0.05), (0, 1, 0), 0.012, zone='iron')
        b.bolt((x, TOP, z + 0.05), (0, 1, 0), 0.012, zone='iron')
b.box((BW - 0.1, 0.14, 0.04), at=(0, TOP - 0.14, BD / 2 - 0.02), zone='wood_dark', bevel=0.008)
stencil(m, b, 'U07', (0.4, TOP - 0.14, BD / 2 + 0.001), (0, 0, 1), size=(0.36, 0.12), fg=0xe8e2cc)
# a burn mark, a steel wear plate where the work is hammered
b.box((0.4, 0.012, 0.3), at=(0.1, TOP + 0.006, 0.05), zone='steel_dark', bevel=0.003)
b.bolts([(0.1 + sx * 0.17, TOP + 0.012, 0.05 + sz * 0.12) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.012)

# ---- the leg vice at the left end: the chop (wooden jaw), its screw, the tommy bar, the parallel guide
VX = -0.82
b.box((0.08, TOP + 0.08, 0.16), at=(VX - 0.04, (TOP + 0.08) / 2, 0.26), zone='wood', bevel=0.012)
b.cyl(0.022, 0.3, at=(VX - 0.02, TOP - 0.12, 0.26), rot=AX, zone='iron', sides=8)
b.cyl(0.04, 0.05, at=(VX - 0.1, TOP - 0.12, 0.26), rot=AX, zone='iron', sides=8)
b.cyl(0.012, 0.3, at=(VX - 0.11, TOP - 0.12, 0.26), zone='steel', sides=6)
b.box((0.24, 0.03, 0.06), at=(VX + 0.04, 0.2, 0.26), zone='wood_dark')
b.box((0.16, 0.12, 0.012), at=(VX + 0.02, TOP + 0.04, 0.26), rot=(0, PI / 2, 0), zone='iron', bevel=0.003)  # plate in the jaws

# ---- the anvil on its stump (front right, off the bench)
AXX, AZZ = 0.55, 0.62
log(b, (AXX, 0.1, AZZ), (AXX, 0.56, AZZ), r=0.17, sides=9)
for k in range(3):
    a = k * TAU / 3 + 0.4
    b.box((0.03, 0.04, 0.012), at=(AXX + math.cos(a) * 0.12, 0.6, AZZ + math.sin(a) * 0.12), rot=(0, -a, 0), zone='iron')
AY = 0.56
b.box((0.2, 0.05, 0.14), at=(AXX, AY + 0.025, AZZ), zone='iron', bevel=0.01)
b.box((0.12, 0.08, 0.09), at=(AXX, AY + 0.09, AZZ), zone='iron', bevel=0.01)
face = b.box((0.3, 0.06, 0.11), at=(AXX, AY + 0.16, AZZ), zone='iron', bevel=0.008)
b.cyl(0.05, 0.12, at=(AXX + 0.2, AY + 0.165, AZZ), rot=(0, 0, -PI / 2), zone='iron', sides=6, r2=0.008)   # horn
b.box((0.2, 0.006, 0.09), at=(AXX - 0.02, AY + 0.192, AZZ), zone='steel')
# a hammer laid on the anvil face
b.cyl(0.012, 0.3, at=(AXX - 0.05, AY + 0.21, AZZ + 0.08), rot=(PI / 2, 0.5, 0), zone='wood', sides=6)
b.box((0.04, 0.04, 0.1), at=(AXX - 0.12, AY + 0.21, AZZ - 0.03), rot=(0, 0.5, 0), zone='steel_dark', bevel=0.006)

# ---- the treadle grindstone (right end, beside the bench): frame, trough, stone (part0), treadle (part1)
GX, GZ, GY = 0.86, -0.28, 0.62
for s in (-1, 1):
    b.box((0.05, GY - 0.05, 0.05), at=(GX, (GY + 0.05) / 2, GZ + s * 0.22), rot=(s * 0.12, 0, 0), zone='wood_dark', bevel=0.006)
b.box((0.16, 0.1, 0.34), at=(GX, GY - 0.13, GZ), zone='wood', bevel=0.012)        # water trough
b.box((0.12, 0.02, 0.28), at=(GX, GY - 0.075, GZ), zone='water')
b.cyl(0.012, 0.5, at=(GX, GY, GZ), rot=AZ, zone='steel', sides=6)
stone = m.part('part0', pivot=(GX, GY, GZ))
st = stone.cyl(0.2, 0.06, at=(GX, GY, GZ), rot=AX, zone='stone', sides=16)
stone.cyl(0.05, 0.08, at=(GX, GY, GZ), rot=AX, zone='iron', sides=8)
stone.tube([(GX, GY, GZ + 0.24), (GX, GY - 0.12, GZ + 0.24)], 0.012, zone='steel', sides=5)      # crank arm (on the axle end)
tr = m.part('part1', pivot=(GX, 0.14, GZ - 0.28))
tr.box((0.12, 0.03, 0.5), at=(GX, 0.14, GZ), zone='wood', bevel=0.006)
tr.tube([(GX + 0.03, 0.15, GZ + 0.2), (GX + 0.03, GY - 0.12, GZ + 0.24)], 0.008, zone='steel', sides=4)

# ---- the tool board along the back: two posts, a plank board, the tools hung on pegs, a lantern bracket
for x in (-0.76, 0.76):
    b.box((0.08, 1.7, 0.08), at=(x, 0.85, -0.5), zone='wood_dark', bevel=0.01)
for i in range(4):   # scrap boards: two cut from the pod's orange hull, one blue crate side, one bare
    plank(b, (-0.8, 1.05 + i * 0.17, -0.52), (0.8, 1.05 + i * 0.17, -0.52), w=0.16, t=0.024, zone=('enamel_orange', 'wood', 'enamel_blue', 'sheet_orange_hero')[i], up=(0, 0, 1))
b.box((1.7, 0.06, 0.1), at=(0, 1.72, -0.5), zone='wood_dark', bevel=0.01)
Zb = -0.49
# saw
b.prism([(0, 0), (0.5, 0.02), (0.5, 0.12), (0, 0.16)], 0.006, at=(-0.62, 1.32, Zb + 0.02), zone='steel')
b.box((0.1, 0.12, 0.03), at=(-0.66, 1.4, Zb + 0.03), zone='wood', bevel=0.01)
# tongs (two crossed bars) and a hammer
for a in (-0.18, 0.18):
    b.tube([(0.02, 1.62, Zb + 0.025), (0.02 + math.sin(a) * 0.4, 1.62 - math.cos(a) * 0.4, Zb + 0.025)], 0.009, zone='iron', sides=4)
b.cyl(0.013, 0.32, at=(0.32, 1.4, Zb + 0.03), zone='wood', sides=6)
b.box((0.12, 0.05, 0.05), at=(0.32, 1.57, Zb + 0.03), zone='steel_dark', bevel=0.008)
# files and a chisel, a coil of copper wire on a peg
for i in range(3):
    b.box((0.02, 0.26, 0.006), at=(-0.22 + i * 0.05, 1.2, Zb + 0.02), zone='steel_dark')
ring = [(0.55 + math.cos(TAU * k / 10) * 0.09, 1.3 + math.sin(TAU * k / 10) * 0.09, Zb + 0.04) for k in range(10)]
b.tube(ring, 0.018, zone='copper', sides=5, closed=True, caps=False)
for x in (0.02, 0.32, 0.55, -0.62):
    b.cyl(0.01, 0.06, at=(x, 1.66 if x != 0.55 else 1.4, Zb + 0.03), rot=AZ, zone='wood_dark', sides=5)
# the lantern on a bracket (its glass is the status lamp)
LX, LY, LZ = -0.76, 1.5, -0.38
b.tube([(LX, LY + 0.25, -0.46), (LX, LY + 0.25, LZ), (LX, LY + 0.17, LZ)], 0.01, zone='iron', sides=5, bend=0.02)
b.cyl(0.06, 0.03, at=(LX, LY + 0.14, LZ), zone='iron', sides=8, r2=0.03)
b.cyl(0.055, 0.02, at=(LX, LY - 0.09, LZ), zone='iron', sides=8)
for k in range(4):
    a = TAU * k / 4 + PI / 4
    b.box((0.008, 0.2, 0.008), at=(LX + math.cos(a) * 0.05, LY + 0.02, LZ + math.sin(a) * 0.05), zone='iron')
lamp = m.part('lamp', pivot=(LX, LY + 0.02, LZ))
lamp.cyl(0.042, 0.18, at=(LX, LY + 0.02, LZ), zone='glow_white', sides=8)

# ---- stock and work on the bench: ingots, a plate, a wire coil, a neural tab half made
for i in range(3):
    b.box((0.18, 0.05, 0.07), at=(-0.45 + i * 0.02, TOP + 0.025 + i * 0.05, -0.18), rot=(0, 0.1 * i, 0), zone='iron', bevel=0.012)
b.box((0.24, 0.012, 0.18), at=(-0.1, TOP + 0.006, -0.2), rot=(0, 0.2, 0), zone='steel', bevel=0.003)
b.box((0.08, 0.01, 0.06), at=(0.12, TOP + 0.017, 0.06), zone='paint_green', bevel=0.002)
b.led((0.12, TOP + 0.022, 0.06), 0.01, 'teal', normal=(0, 1, 0))
ring = [(-0.28 + math.cos(TAU * k / 8) * 0.06, TOP + 0.02, 0.15 + math.sin(TAU * k / 8) * 0.06) for k in range(8)]
b.tube(ring, 0.012, zone='copper', sides=4, closed=True, caps=False)

# ---- the in crate at the back right, the finished-work tray at the front right
CX, CZ = 0.42, -0.78
for i in range(3):
    plank(b, (CX - 0.25, 0.13 + i * 0.1, CZ + 0.19), (CX + 0.25, 0.13 + i * 0.1, CZ + 0.19), w=0.08, t=0.02, up=(0, 0, 1), nails=False)
    plank(b, (CX - 0.25, 0.13 + i * 0.1, CZ - 0.19), (CX + 0.25, 0.13 + i * 0.1, CZ - 0.19), w=0.08, t=0.02, up=(0, 0, 1), nails=False)
for s in (-1, 1):
    b.box((0.02, 0.3, 0.4), at=(CX + s * 0.26, 0.23, CZ), zone='wood_dark', bevel=0.004)
b.box((0.48, 0.12, 0.34), at=(CX, 0.17, CZ), zone='ore', bevel=0.03)
m.anchor('in0', (CX, 0.4, CZ))
TX, TZ = 0.0, 0.72
b.box((0.5, 0.025, 0.3), at=(TX, 0.13, TZ), zone='wood', bevel=0.006)
for s in (-1, 1):
    b.box((0.5, 0.08, 0.02), at=(TX, 0.17, TZ + s * 0.14), zone='wood_dark', bevel=0.004)
    b.box((0.02, 0.08, 0.28), at=(TX + s * 0.24, 0.17, TZ), zone='wood_dark', bevel=0.004)
b.box((0.16, 0.012, 0.12), at=(TX - 0.08, 0.15, TZ), rot=(0, 0.3, 0), zone='steel', bevel=0.003)
b.cyl(0.02, 0.2, at=(TX + 0.1, 0.16, TZ), rot=AX, zone='iron', sides=6)
m.anchor('out', (TX, 0.2, TZ + 0.1))
work_station(m, b, (-0.4, 0.62), (0, 1), w=0.56, d=0.34, y=0.106, zone='leather', edge=None)
# ---- hero pass (V9 4.1): salvage colour, hardware, wear
import _detail as D
# iron corner straps bolted over the trestle joints (front left, both back legs)
for (x, z, d) in ((-0.66, 2, D.FRONT), (-0.66, -2, D.BACK), (0.66, -2, D.BACK)):
    D.plate(m, b, D.hit(m, (x, 0.55, z), d), (0.075, 0.26), 'iron', t=0.007, bevel=0.002)
D.stripes(m, b, D.hit(m, (-0.42, TOP - 0.14, 2), D.FRONT), (0.46, 0.1), t=0.008)
# a red toolbox and an oil can on the bench, a blue water drum and an orange jerrycan behind it
with b.at((0.52, TOP, -0.17), (0, 0.12, 0)):
    b.box((0.38, 0.13, 0.19), at=(0, 0.065, 0), zone='plastic_red', bevel=0.012)
    b.box((0.39, 0.035, 0.2), at=(0, 0.14, 0), zone='plastic_red', bevel=0.01)
    b.tube([(-0.1, 0.16, 0), (-0.1, 0.2, 0), (0.1, 0.2, 0), (0.1, 0.16, 0)], 0.01, zone='steel_dark', bend=0.02)
    for x in (-0.15, 0.15):
        b.box((0.03, 0.04, 0.012), at=(x, 0.12, 0.1), zone='steel')
    b.box((0.14, 0.05, 0.004), at=(0, 0.07, 0.097), zone='paper')
b.cyl(0.05, 0.09, at=(0.28, TOP + 0.045, -0.26), zone='enamel_yellow', sides=8)
b.cyl(0.03, 0.03, at=(0.28, TOP + 0.105, -0.26), zone='enamel_yellow', sides=8, r2=0.012)
b.tube([(0.28, TOP + 0.11, -0.26), (0.36, TOP + 0.19, -0.22)], 0.006, zone='brass', sides=4)
D.drum(b, (-0.58, 0.106, -0.8), r=0.19, h=0.56, zone='enamel_blue')
D.stencil(m, ((-0.58, 0.42, -0.61), (0, 0, 1)), 'H2O', (0.36, 0.2), fg=0xe5dbc3)
D.can(b, (-0.16, 0.106, -0.8), 'enamel_orange', yaw=0.25)
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=4, seed=9, size=(0.1, 0.2), top=1, weld=False, zones=('tin', 'chip_red', 'raw_steel', 'chip_teal'))  # V9 4.2: scrap patches stitch-welded over its old damage
m.export()
