"""The Cage Trap (beast furniture 'cage_trap', 2 x 2 cells, outdoors), rebuilt from salvage (V9 4.2): a live box trap
for a medium beast. A welded frame of square tube in chipped orange (gusseted corners, foot plates, weld beads),
iron bars through the rails on the sides and back with flat-bar stiffeners bolted across, hand-cut kick plates
stitch-welded along the bottom, a barred roof with four lifting eyes for the pod's drone. The guillotine door runs
in two tall yellow channels at the front, greased, and is set open (raised); a trip arm on a pivot post over the
roof holds it, its cord running back down to the bait hook over the treadle plate inside, where a tin pan of
fodder is the bait. A water tank on the roof (sight glass, globe valve) feeds a cup inside; a limit switch at the
foot of the left channel is wired to a radio beacon box with its whip aerial on the front, so the colony hears when
the door drops. Node 'door' is the drop door (raised); anchors: 'bait' (the pan), 'in' (just inside the door).
120 texels/m.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import stencil, gusset
from _bio import mound, stalks, stain
import _diy as DY
import _mach as K

MODELS = ['pen_cage_trap']
m = Model('pen_cage_trap', density=120, max_atlas=1024, notes='cage trap; door = the drop door (raised), bait = bait pan, in = inside the door')
K.calm(m)
b = m.body
W, D, H = 1.84, 1.84, 1.42
x0, z0 = W / 2, D / 2
FR = 'chip_orange'

# ---- the frame: sills on the ground, corner posts, the top frame, foot plates, gussets, weld beads
for s in (-1, 1):
    b.square_tube((s * x0, 0.05, -z0 - 0.04), (s * x0, 0.05, z0 + 0.04), s=0.1, zone=FR, bevel=0.008)
    b.square_tube((-x0 + 0.05, 0.05, s * z0), (x0 - 0.05, 0.05, s * z0), s=0.1, zone=FR, bevel=0.008)
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * x0, sz * z0
        b.square_tube((x, 0.1, z), (x, H, z), s=0.08, zone=FR, bevel=0.006, up=(1, 0, 0))
        gusset(b, (x - sx * 0.04, H - 0.04, z), size=0.14, rot=(0, PI if sx < 0 else 0, PI), zone=FR, t=0.01)
        K.seam(b, [(x - 0.045, 0.105, z + sz * 0.045), (x + 0.045, 0.105, z + sz * 0.045)], seed=int(5 + 3 * sx + sz), r=0.007, step=0.04)
for s in (-1, 1):
    b.square_tube((s * x0, H + 0.02, -z0 - 0.04), (s * x0, H + 0.02, z0 + 0.04), s=0.08, zone=FR, bevel=0.006)
    b.square_tube((-x0 + 0.04, H + 0.02, s * z0), (x0 - 0.04, H + 0.02, s * z0), s=0.08, zone=FR, bevel=0.006)
for s in (-1, 1):
    b.box((0.13, 0.05, D * 0.7), at=(s * x0, 0.03, 0.1), zone='m_mud', bevel=0.01)

# ---- the bars on the sides and back, flat-bar stiffeners bolted across, the kick plates welded on low
YB, YT = 0.1, H - 0.02
for k in range(1, 11):
    t = -z0 + k * D / 11
    for s in (-1, 1):
        b.tube([(s * x0, YB, t), (s * x0, YT, t)], 0.011, 'cast_hot', sides=4)
    b.tube([(-x0 + k * W / 11, YB, -z0), (-x0 + k * W / 11, YT, -z0)], 0.011, 'cast_hot', sides=4)
for y in (0.72, 1.06):
    for s in (-1, 1):
        b.box((0.012, 0.05, D - 0.1), at=(s * (x0 + 0.017), y, 0), zone='raw_steel')
        DY.bolts(b, [(s * (x0 + 0.024), y, -z0 + 0.25), (s * (x0 + 0.024), y, z0 - 0.4)], (s, 0, 0), seed=int(y * 10 + s), size=0.016)
    b.box((W - 0.1, 0.05, 0.012), at=(0, y, -z0 - 0.017), zone='raw_steel')
for s, zn, seed in ((-1, 'hull_grey', 3), (1, 'galv_old', 4)):
    K.scrap(b, (s * (x0 + 0.012), 0.27, -0.05), (0, s * PI / 2, 0), 1.5, 0.28, zn, seed=seed, sides=2, step=0.07)
K.scrap(b, (0.0, 0.27, -z0 - 0.012), (0, PI, 0), 1.5, 0.28, 'hull_olive', seed=5, sides=2, step=0.07)
stencil(m, b, 'TRAP', (-x0 - 0.026, 0.27, -0.3), (-1, 0, 0), size=(0.46, 0.17), fg=0xe8e2cc)
# the front either side of the door: three bars, a stiffener
for s in (-1, 1):
    for k in range(3):
        t = s * (0.52 + (k + 0.5) * (x0 - 0.57) / 3)
        b.tube([(t, YB, z0), (t, YT, z0)], 0.011, 'cast_hot', sides=4)
    b.box((x0 - 0.52, 0.05, 0.012), at=(s * (0.52 + x0) / 2, 0.8, z0 + 0.017), zone='raw_steel')
# the roof: bars across, two straps, the lifting eyes at the corners
for k in range(1, 9):
    t = -x0 + k * W / 9
    b.tube([(t, H + 0.075, -z0), (t, H + 0.075, z0)], 0.011, 'cast_hot', sides=4)
for z in (-0.45, 0.45):
    b.box((W, 0.012, 0.06), at=(0, H + 0.092, z), zone='raw_steel')
for sx in (-1, 1):
    for sz in (-1, 1):
        cx, cz = sx * (x0 - 0.02), sz * (z0 - 0.02)
        b.box((0.08, 0.02, 0.08), at=(cx, H + 0.07, cz), zone='raw_steel')
        b.tube([(cx + math.cos(TAU * i / 8) * 0.045, H + 0.13 + math.sin(TAU * i / 8) * 0.045, cz) for i in range(8)], 0.01, 'raw_steel', sides=4,
               closed=True, caps=False)

# ---- the door channels (tall, greased), their top beam, the door itself (raised), its cord eye
CH = 2.26
for s in (-1, 1):
    b.channel((s * 0.52, 0.0, z0 + 0.06), (s * 0.52, CH, z0 + 0.06), w=0.05, h=0.07, t=0.006, zone='chip_yellow', up=(0, 0, 1))
    K.seam(b, [(s * 0.52 - 0.03, H + 0.06, z0 + 0.02), (s * 0.52 + 0.03, H + 0.06, z0 + 0.02)], seed=8 + s, r=0.007, step=0.03)
    b.box((0.05, 0.1, 0.1), at=(s * 0.52, 0.05, z0 + 0.06), zone='raw_steel')
    for y in (0.5, 1.2, 1.9):
        K.grease(m, (s * 0.52, y, z0 + 0.06), r=0.07, k=0.7, drip=3.0)
K.slab(b, (1.12, 0.07, 0.08), at=(0, CH + 0.025, z0 + 0.06), zone='chip_yellow', bevel=0.008, sides=())
DY.bolts(b, [(s * 0.52, CH + 0.06, z0 + 0.06) for s in (-1, 1)], (0, 1, 0), seed=9, size=0.018)
dr = m.part('door', pivot=(0, 1.3, z0 + 0.06))
DY0, DY1 = 1.24, 2.2
for y in (DY0, DY1):
    dr.box((0.98, 0.05, 0.03), at=(0, y, z0 + 0.06), zone='cast_hot', bevel=0.004)
for s in (-1, 1):
    dr.box((0.05, DY1 - DY0, 0.03), at=(s * 0.47, (DY0 + DY1) / 2, z0 + 0.06), zone='cast_hot', bevel=0.004)
for k in range(1, 7):
    t = -0.47 + k * 0.94 / 7
    dr.tube([(t, DY0, z0 + 0.06), (t, DY1, z0 + 0.06)], 0.01, 'cast_hot', sides=4)
dr.box((0.92, 0.18, 0.02), at=(0, DY0 + 0.12, z0 + 0.06), zone='oak_dark', bevel=0.004)
m.decal('hazard', at=(0, DY0 + 0.12, z0 + 0.071), normal=(0, 0, 1), size=(0.9, 0.16), fg=0xdaa614, bg=0x1e232c, stripe=3, worn=0.35)
dr.tube([(-0.04, DY1 + 0.025, z0 + 0.06), (-0.04, DY1 + 0.06, z0 + 0.06), (0.04, DY1 + 0.06, z0 + 0.06), (0.04, DY1 + 0.025, z0 + 0.06)], 0.007,
        'raw_steel', sides=4)

# ---- the trip arm on its pivot post over the roof, the cords to the door and to the bait hook
PX, PZ = 0.0, 0.1
K.slab(b, (0.08, 0.34, 0.08), at=(PX, H + 0.26, PZ), zone='oak_dark', bevel=0.008, sides=())
b.box((0.14, 0.02, 0.14), at=(PX, H + 0.1, PZ), zone='raw_steel')
b.cyl(0.02, 0.12, at=(PX, H + 0.38, PZ), rot=(0, 0, PI / 2), zone='raw_steel', sides=6)
b.box((0.05, 0.05, 1.2), at=(PX, H + 0.42, PZ + 0.18), rot=(0.08, 0, 0), zone='oak', bevel=0.006)
K.grease(m, (PX, H + 0.38, PZ), r=0.05, k=0.8)
b.cable((PX, H + 0.47, z0 + 0.1), (0, DY1 + 0.06, z0 + 0.06), r=0.005, sag=0.02, zone='rope', sides=3, seg=4)
b.cable((PX, H + 0.37, PZ - 0.42), (0.0, 0.62, -0.42), r=0.005, sag=0.0, zone='rope', sides=3, seg=2)

# ---- the bait: a hook on the cord, the treadle plate, a tin pan of fodder; trodden earth inside
K.slab(b, (0.6, 0.016, 0.5), at=(0, 0.02, -0.42), zone='deck_plate', bevel=0.004, sides=())
b.tube([(0.0, 0.62, -0.42), (0.0, 0.55, -0.42), (0.03, 0.52, -0.42)], 0.005, 'raw_steel', sides=4)
b.lathe([(0, 0.03), (0.22, 0.03), (0.25, 0.1), (0.24, 0.1), (0.21, 0.04), (0, 0.04)], at=(0.0, 0, -0.42), zone='tin', sides=12)
mound(b, (0.0, -0.42), 0.2, 0.2, 0.08, 'm_fodder', seed=5, n=9, rings=2, y0=0.04, top=0.3)
stalks(b, (0.0, -0.42), 0.2, 0.2, 0.08, 8, seed=6, zone='m_hay', y0=0.04, spill=1.3)
stain(b, 0.2, 0.1, 0.6, zone='m_mud', seed=8)
m.anchor('bait', (0.0, 0.1, -0.42))
m.anchor('in', (0.0, 0.0, 0.3))

# ---- the water tank on the roof (sight glass, valve) and its pipe down to a cup inside
TX, TY, TZ = -0.5, H + 0.22, -0.62
b.lathe([(0, -0.22), (0.1, -0.22), (0.12, -0.2), (0.12, 0.2), (0.1, 0.22), (0, 0.22)], at=(TX, TY, TZ), rot=(0, 0, -PI / 2), zone='chip_blue', sides=10)
for dx in (-0.12, 0.12):
    b.tube([(TX + dx, H + 0.09, TZ - 0.13)] + [(TX + dx, TY + math.sin(a) * 0.126, TZ + math.cos(a) * 0.126) for a in (PI, PI * 0.75, PI * 0.5, PI * 0.25, 0)]
           + [(TX + dx, H + 0.09, TZ + 0.13)], 0.008, 'raw_steel', sides=3)
b.cyl(0.035, 0.04, at=(TX + 0.08, TY + 0.13, TZ), zone='cast_hot', sides=6)
K.sight(b, (TX - 0.06, TY - 0.08, TZ + 0.12), (TX - 0.06, TY + 0.08, TZ + 0.12), (0, 0, 1), r=0.01, fluid='water', level=0.5)
K.run(b, [(TX - 0.22, TY - 0.06, TZ), (TX - 0.36, TY - 0.06, TZ), (TX - 0.36, 0.78, TZ)], r=0.016, zone='pipe', bend=0.04, flanges=(False, False))
K.valve(b, (TX - 0.29, TY - 0.06, TZ), 'x', r=0.016, out=(0, 1, 0), wheel_r=0.045, wzone='chip_red', flanges=False)
b.lathe([(0, 0.7), (0.06, 0.7), (0.075, 0.78), (0.07, 0.78), (0.055, 0.71), (0, 0.71)], at=(TX - 0.36, 0, TZ + 0.06), zone='tin', sides=8)
m.decal('text', at=(TX + 0.1, TY + 0.02, TZ + 0.122), normal=(0, 0, 1), size=(0.14, 0.05), text='H2O', fg=0xe8e2cc, worn=0.3)

# ---- the radio beacon box on the front left (amber lamp, whip aerial), wired to the limit switch at the door
g = K.ibox(m, b, (-0.75, 1.05, z0 + 0.03), (0, 0, 0), size=(0.16, 0.2, 0.07), zone='chip_blue', seed=4, lamp='amber', label='TRAP')
b.tube([(-0.7, 1.15, z0 + 0.07), (-0.7, 1.95, z0 + 0.07)], 0.004, 'raw_steel', sides=3)
b.cyl(0.012, 0.03, at=(-0.7, 1.96, z0 + 0.07), zone='plastic_black', sides=6)
b.box((0.06, 0.08, 0.05), at=(-0.6, 0.22, z0 + 0.06), zone='chip_red', bevel=0.006)
b.tube([(-0.6, 0.26, z0 + 0.06), (-0.53, 0.31, z0 + 0.06)], 0.005, 'raw_steel', sides=3)
K.cable(b, [(-0.6, 0.18, z0 + 0.07), (-0.7, 0.2, z0 + 0.08), (-0.76, 0.5, z0 + 0.07), (-0.76, 0.8, z0 + 0.065), g], r=0.008, glands=False)
m.export()
