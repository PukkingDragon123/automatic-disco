"""The smelter (factory building 'smelter', 2 x 2 cells), rebuilt by hand from salvage (V9 4.2): firebrick laid up
inside a cage of angle iron and banding straps on a welded channel sill, hull plates cut and stitch-welded over the
cracks; a cast door with a barred, glowing porthole, hinges and a latch; the tap block beside it running a trickle of
melt down a clay-lined spout into the chute. A chequer-plate deck carries the stepped brick crown, the charging
hopper on the back feeds it down a square neck. The stack is three salvaged sections of different girths collared
and welded one on another (a hull tank, a galvanised duct, a heat-browned flue) on a bolted foot, guyed to the deck,
under a rain cap, sooted. The blower on the right is a salvaged motor driving a volute fan on a welded stand; its
duct climbs through a hand-wheel blast gate into the furnace, a draught gauge on it; the motor's cable runs from a
switch box, zip-tied. A pyrometer (glass over the dial) on the front, a ladder up the back, a coal scuttle, a poker,
fresh ingots by the chute. Anchors: 'smoke' (the stack mouth), 'in0' (hopper), 'out' (chute); node 'lamp' (status
lens). 120 texels/m.
"""
import math

from lib import Model, PI, TAU
from _factory import pad, chute, intake, status_lamp, ladder
import _detail as D
import _diy as DY
import _mach as K

MODELS = ['smelter']
m = Model('smelter', density=120, max_atlas=1024, notes='factory smelter: furnace, stack, blower; lamp node tinted by status')
K.calm(m)
D.recolor(m, {'paint_dark': 'cast_hot', 'paint_olive': 'chip_teal', 'concrete': 'm_concrete'})
b = m.body
pad(b, 2, 2)
Y0 = 0.18
W, DD, FZ = 1.34, 1.16, -0.06        # brickwork width, depth, centre z
YB0, YB1 = 0.27, 1.2                 # brickwork bottom, top
FF = FZ + DD / 2                     # its front face
XR = W / 2                           # its right face
DK = YB1 + 0.08                      # deck top

# ---- the sill (a welded channel ring), the brickwork, the cage: corner angles welded at the foot, banding straps
K.slab(b, (W + 0.12, YB0 - Y0, DD + 0.12), at=(0, (Y0 + YB0) / 2, FZ), zone='cast_hot', bevel=0.01, field=0.016, depth=-0.008)
b.box((W, YB1 - YB0, DD), at=(0, (YB0 + YB1) / 2, FZ), zone='mbrick', bevel=0.02)
for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
    x, z = sx * (XR + 0.007), FZ + sz * (DD / 2 + 0.007)
    yc, hh = (YB0 + YB1) / 2 + 0.03, YB1 - YB0 + 0.1
    b.box((0.08, hh, 0.014), at=(x - sx * 0.033, yc, z), zone='cast_hot', bevel=0.003)
    b.box((0.014, hh, 0.08), at=(x, yc, z - sz * 0.033), zone='cast_hot', bevel=0.003)
    K.seam(b, [(x - sx * 0.075, YB0 + 0.008, z + sz * 0.01), (x + sx * 0.01, YB0 + 0.008, z + sz * 0.01), (x + sx * 0.01, YB0 + 0.008, z - sz * 0.075)], seed=i)
for i, y in enumerate((0.45, 0.82, 1.12)):
    o = 0.024
    b.frame([(-XR - o, y, FZ - DD / 2 - o), (XR + o, y, FZ - DD / 2 - o), (XR + o, y, FF + o), (-XR - o, y, FF + o)], s=0.032, zone='raw_steel',
            bevel=0.0, up=(0, 1, 0))
    for sx in (-1, 1):
        x = sx * (XR + 0.05)
        b.box((0.034, 0.064, 0.05), at=(x, y, FF + 0.04), zone='steel_dark', bevel=0.004)
        DY.bolts(b, [(x, y, FF + 0.066)], (0, 0, 1), seed=i * 2 + sx, size=0.024)
# hull plates cut and welded over the cracks (left face low, back, right face high, one by the door)
K.scrap(b, (-XR - 0.03, 0.62, FZ + 0.16), (0, -PI / 2, 0), 0.5, 0.36, 'hull_olive', seed=3, sides=3)
K.scrap(b, (-0.2, 0.7, FZ - DD / 2 - 0.03), (0, PI, 0), 0.46, 0.4, 'hull_grey', seed=4, sides=4)
K.scrap(b, (XR + 0.03, 0.98, FZ - 0.28), (0, PI / 2, 0), 0.36, 0.22, 'chip_cream', seed=5, sides=2)
K.scrap(b, (0.46, 0.6, FF + 0.03), (0, 0, 0.08), 0.18, 0.16, 'hull_grey', seed=6, sides=3)

# ---- the deck (chequer plate on a painted, bevelled frame), the stepped brick crown, the hopper's square neck
K.slab(b, (W + 0.16, 0.08, DD + 0.16), at=(0, YB1 + 0.04, FZ), zone='chip_yellow', bevel=0.012, field=0.018, depth=-0.006)
b.box((W + 0.1, 0.012, DD + 0.1), at=(0, DK + 0.006, FZ), zone='deck_plate', bevel=0.004)
m.rivet_line((-XR - 0.05, YB1 + 0.04, FF + 0.081), (XR + 0.05, YB1 + 0.04, FF + 0.081), 0.09)
m.decal('stencil', at=(-0.32, YB1 + 0.04, FF + 0.08), size=(0.34, 0.07), text='HOT', fg=0x1e232c, worn=0.35)
s2 = math.sqrt(2)
CX, CZ = 0.1, -0.04
b.lathe([(0.46 * s2, DK + 0.012), (0.46 * s2, DK + 0.16), (0.38 * s2, DK + 0.16), (0.38 * s2, DK + 0.27), (0.28 * s2, DK + 0.27),
         (0.28 * s2, DK + 0.33), (0, DK + 0.33)], at=(CX, 0, CZ), zone='mbrick_clay', sides=4, phase=PI / 4)
b.box((0.6, 0.03, 0.6), at=(CX, DK + 0.345, CZ), zone='cast_hot', bevel=0.006)
b.square_tube((0.0, 1.72, -0.78), (0.04, DK + 0.2, -0.36), s=0.22, zone='cast_hot', bevel=0.012)
K.ring(b, (0.04, DK + 0.22, -0.38), 0.13, axis=(0, 0.6, 0.8), seed=7)
K.soot(m, (CX, DK + 0.36, CZ), r=0.42, k=0.6, rise=0.4)

# ---- the stack: a bolted foot, three salvaged sections collared and welded, a mouth ring, rain cap, guys
SX, SZ = -0.5, -0.45
b.cyl(0.29, 0.04, at=(SX, DK + 0.02, SZ), zone='cast_hot', sides=10, bevel=0.006)
K.stack_bolts(b, (SX, 0, SZ), 0.255, DK + 0.04, n=6, size=0.022, seed=2)
secs = [(DK + 0.04, 1.98, 0.22, 'hull_grey'), (1.98, 2.62, 0.18, 'galv_old'), (2.62, 3.02, 0.15, 'pipe_hot')]
for k, (y0, y1, r, z) in enumerate(secs):
    b.cyl(r, y1 - y0, at=(SX, (y0 + y1) / 2, SZ), zone=z, sides=10, caps=(False, False))
    if k < 2:
        b.cyl(r + 0.022, 0.07, at=(SX, y1, SZ), zone='cast_hot', sides=10, bevel=0.005)
        K.ring(b, (SX, y1 + 0.036, SZ), secs[k + 1][2] + 0.004, seed=11 + k, n=10, step=0.1)
        K.stack_bolts(b, (SX, 0, SZ), r + 0.02, y1 - 0.035, n=4, size=0.018, seed=k)
b.cyl(0.165, 0.04, at=(SX, 3.02, SZ), zone='cast_hot', sides=10)
K.seam(b, [(SX + 0.221, DK + 0.1, SZ + 0.0), (SX + 0.221, 1.9, SZ + 0.0)], seed=9, step=0.08)   # the tank's long seam
m.rivet_line((SX - 0.16, 1.4, SZ + 0.15), (SX + 0.16, 1.4, SZ + 0.15), 0.05)
for k in range(3):
    a = PI / 6 + k * TAU / 3
    b.box((0.012, 0.2, 0.03), at=(SX + math.cos(a) * 0.158, 3.13, SZ + math.sin(a) * 0.158), rot=(0, -a, 0), zone='steel_dark')
b.lathe([(0.3, 3.19), (0.31, 3.21), (0.05, 3.3), (0, 3.31)], at=(SX, 0, SZ), zone='cast_hot', sides=10)
K.guy(b, (SX + 0.14, 2.5, SZ + 0.1), (0.62, DK + 0.01, -0.64))
K.guy(b, (SX - 0.1, 2.5, SZ + 0.14), (-0.72, DK + 0.01, 0.5))
m.anchor('smoke', (SX, 3.3, SZ))
K.soot(m, (SX, 2.95, SZ), r=0.36, k=1.3, rise=1.0)

# ---- the door: a cast frame with a recessed field, the barred porthole glowing, hinge knuckles, a latch lever
DX, DYc = -0.22, 0.7
K.slab(b, (0.62, 0.52, 0.07), at=(DX, DYc, FF + 0.035), zone='cast_hot', bevel=0.014, field=0.055, depth=-0.018, sides=('pz',))
b.cyl(0.12, 0.03, at=(DX + 0.04, DYc + 0.03, FF + 0.06), rot=(PI / 2, 0, 0), zone='cast_hot', sides=12, bevel=0.006)
b.cyl(0.092, 0.012, at=(DX + 0.04, DYc + 0.03, FF + 0.074), rot=(PI / 2, 0, 0), zone='glow_orange', sides=12)
for k in (-1, 0, 1):
    b.box((0.016, 0.2, 0.016), at=(DX + 0.04 + k * 0.055, DYc + 0.03, FF + 0.088), zone='steel_dark')
b.box((0.2, 0.016, 0.016), at=(DX + 0.04, DYc + 0.03, FF + 0.09), zone='steel_dark')
for y in (DYc - 0.17, DYc + 0.17):
    b.cyl(0.026, 0.11, at=(DX - 0.34, y, FF + 0.06), zone='raw_steel', sides=8)
    b.box((0.14, 0.05, 0.016), at=(DX - 0.25, y, FF + 0.078), zone='cast_hot', bevel=0.003)
    DY.bolts(b, [(DX - 0.22, y, FF + 0.086)], (0, 0, 1), seed=int(y * 10), size=0.018)
    K.grease(m, (DX - 0.34, y - 0.04, FF + 0.06), r=0.08, k=0.8, drip=3)
b.cyl(0.03, 0.03, at=(DX + 0.33, DYc - 0.06, FF + 0.07), rot=(PI / 2, 0, 0), zone='steel', sides=8)
b.tube([(DX + 0.33, DYc - 0.06, FF + 0.09), (DX + 0.37, DYc + 0.16, FF + 0.11)], 0.012, zone='raw_steel', sides=6)
b.cyl(0.024, 0.05, at=(DX + 0.372, DYc + 0.185, FF + 0.112), zone='tape_black', sides=6)
K.soot(m, (DX + 0.04, DYc + 0.3, FF + 0.05), r=0.32, k=0.9, rise=1.2)
K.scrap(b, (DX - 0.08, DYc - 0.17, FF + 0.07), (0, 0, -0.05), 0.24, 0.12, 'raw_steel', seed=8, sides=2)

# ---- the tap block, the clay-lined spout running melt into the chute, its bracket
TX = 0.26
K.slab(b, (0.22, 0.2, 0.06), at=(TX, 0.62, FF + 0.03), zone='cast_hot', bevel=0.01, field=0.03, depth=-0.01, sides=('pz',))
b.cyl(0.03, 0.02, at=(TX, 0.6, FF + 0.06), rot=(PI / 2, 0, 0), zone='glow_orange', sides=8)
U = [(-0.07, 0.05), (-0.07, -0.025), (0.07, -0.025), (0.07, 0.05), (0.05, 0.05), (0.05, 0.0), (-0.05, 0.0), (-0.05, 0.05)]
path = [(TX, 0.58, FF + 0.05), (TX, 0.54, 0.72)]
b.sweep(U, path, zone='cast_hot')
b.sweep([(-0.05, 0.0), (0.05, 0.0), (0.05, 0.012), (-0.05, 0.012)], path, zone='daub')
b.sweep([(-0.03, 0.012), (0.03, 0.012), (0.03, 0.02), (-0.03, 0.02)], path, zone='glow_orange')
b.tube([(TX, 0.552, 0.725), (TX - 0.005, 0.5, 0.74), (TX - 0.01, 0.46, 0.75)], 0.011, zone='glow_orange', sides=5)
b.square_tube((TX, 0.5, 0.7), (TX, Y0, 0.62), s=0.03, zone='cast_hot')
K.soot(m, (TX, 0.6, FF + 0.06), r=0.2, k=0.8, rise=1.4)

# ---- feed and output
intake(m, b, 0, 1.85, 2)
for sx in (-1, 1):
    b.square_tube((sx * 0.3, 1.7, -0.78), (sx * 0.3, DK, -0.68), s=0.03, zone='cast_hot')
chute(m, b, 0.25, 0.4, 2)

# ---- the blower on the right: welded stand, salvaged motor, volute fan, the duct up through a blast gate
BX, BY, BZ = 0.84, 0.53, 0.2
K.slab(b, (0.26, 0.04, 0.6), at=(BX, 0.31, 0.03), zone='chip_teal', bevel=0.006, field=0.01, depth=-0.004, sides=())
for x in (BX - 0.11, BX + 0.11):
    for z in (-0.24, 0.3):
        b.square_tube((x, Y0, z), (x, 0.29, z), s=0.035, zone='cast_hot')
        K.seam(b, [(x - 0.02, 0.292, z + 0.02), (x + 0.02, 0.292, z + 0.02)], seed=int(x * 50 + z * 10))
b.lathe([(0, -0.07), (0.16, -0.07), (0.18, -0.05), (0.18, 0.05), (0.16, 0.07), (0, 0.07)], at=(BX, BY, BZ), rot=(PI / 2, 0, 0),
        zone='chip_teal', sides=14)
b.cyl(0.1, 0.02, at=(BX, BY, BZ + 0.075), rot=(PI / 2, 0, 0), zone='grate', sides=10)
b.cyl(0.11, 0.012, at=(BX, BY, BZ + 0.08), rot=(PI / 2, 0, 0), zone='steel_dark', sides=10)
for k in range(6):
    a = k * TAU / 6
    b.bolt((BX + math.cos(a) * 0.165, BY + math.sin(a) * 0.165, BZ + 0.07), (0, 0, 1), 0.016)
b.box((0.11, 0.12, 0.13), at=(0.8, BY + 0.2, BZ), zone='chip_teal', bevel=0.008)
for y in (BY - 0.175, BY - 0.12):
    b.box((0.05, 0.05, 0.03), at=(BX, y, BZ), zone='cast_hot')
DY.motor(b, (BX, BY, -0.08), (0, 0, 1), r=0.1, L=0.22, zone='motor_grey', seed=4, fins=3)
for z in (-0.16, 0.0):
    b.box((0.2, 0.1, 0.03), at=(BX, 0.37, z), zone='cast_hot', bevel=0.004)
DY.clamp(b, (BX, BY, 0.085), (0, 0, 1), 0.03, w=0.02)
K.grease(m, (BX, BY, 0.08), r=0.12, k=1.0)
K.grease(m, (BX, 0.33, -0.05), r=0.16, k=0.6, drip=1)
K.run(b, [(0.8, BY + 0.27, BZ), (0.8, 1.1, BZ), (XR + 0.02, 1.1, BZ)], r=0.045, zone='galv_old', bend=0.07, clamps=(0.22,))
K.valve(b, (0.8, 0.84, BZ), 'y', r=0.045, out=(0, 0, 1), wheel_r=0.08, zone='cast_hot', wzone='chip_red')
K.gauge(m, b, (0.845, 1.0, BZ), normal=(1, 0, 0), r=0.04, needle=1.2, stem=0.03)
DY.tape(b, (0.8, 0.98, BZ), 'y', r=0.048, w=0.05, seed=3)
# its switch box on the cage, the motor cable zip-tied down to it, a feed up to the lamp
g = K.ibox(m, b, (XR + 0.012, 0.8, -0.34), (0, PI / 2, 0), size=(0.18, 0.24, 0.085), zone='chip_blue', seed=2, lamp='green', label='FAN')
K.cable(b, [g, (0.72, 0.44, -0.34), (0.8, 0.43, -0.26), (BX, 0.47, -0.21)], r=0.011)
K.cable(b, [(XR + 0.05, 0.93, -0.34), (XR + 0.05, 1.16, -0.1), (XR + 0.05, 1.16, 0.3), (0.62, DK + 0.02, 0.47)], r=0.009, zone='cable_red', glands=False)

# ---- the pyrometer on the front, the status lamp on the deck, a ladder up the back
K.gauge(m, b, (0.5, 0.98, FF), normal=(0, 0, 1), r=0.065, needle=2.3, stem=0.04)
b.tube([(0.5, 0.92, FF + 0.02), (0.5, 0.86, FF + 0.03), (0.62, 0.86, FF + 0.03), (0.62, 0.8, FF)], 0.008, zone='copper', sides=5, bend=0.02)
status_lamp(m, b, (0.62, 1.66, 0.5), post=0.285)
ladder(b, 0.64, -0.76, Y0, DK + 0.55, w=0.34, facing=(0, 0, -1), zone='cast_hot')

# ---- by the door: a coal scuttle, a poker leaning on the brick; ingots by the chute; the bay stencils
b.lathe([(0, Y0), (0.11, Y0), (0.13, Y0 + 0.2), (0.12, Y0 + 0.2), (0.1, Y0 + 0.02), (0, Y0 + 0.02)], at=(-0.78, 0, 0.74), zone='galv_old', sides=9)
b.lathe([(0.12, Y0 + 0.17), (0.07, Y0 + 0.23), (0, Y0 + 0.25)], at=(-0.78, 0, 0.74), zone='coal', sides=9)
b.tube([(-0.9, Y0 + 0.18, 0.74), (-0.86, Y0 + 0.34, 0.74), (-0.7, Y0 + 0.34, 0.74), (-0.66, Y0 + 0.18, 0.74)], 0.007, zone='raw_steel', sides=4, bend=0.04)
b.tube([(-0.62, Y0 + 0.01, 0.8), (-0.6, 1.0, FF + 0.03), (-0.56, 1.06, FF + 0.03)], 0.012, zone='raw_steel', sides=5, bend=0.03)
b.cyl(0.018, 0.12, at=(-0.62, Y0 + 0.08, 0.795), rot=(0.08, 0, 0), zone='tape_black', sides=6)
ING = [(-0.1, 0), (0.1, 0), (0.08, 0.05), (-0.08, 0.05)]
for (x, y, z, ry) in ((0.62, Y0, 0.76, 0.1), (0.62, Y0, 0.84, 0.05), (0.62, Y0 + 0.05, 0.8, 1.5)):
    b.prism(ING, 0.06, at=(x, y, z), rot=(0, ry, 0), zone='steel', bevel=0.004)
D.pad_dress(m, b, 2, 2, number='S1')
m.export()
