"""The Feed Mixer (factory building 'feed_mixer', 2 x 2 cells), rebuilt by hand from salvage (V9 4.2): a deep open
U-trough of olive hull plate, girth-banded and riveted, its ends closed by teal plates carrying the bearings, on a
welded iron stand; paddles on a square shaft ('part0', spinning about x) churn green mash under a grate of flat bar.
A salvaged motor and gearbox under the right end drive the shaft by a chain behind a yellow guard; a switch box on
the front leg, cables zip-tied along the stand up to the status lamp on the end plate. A galvanised hopper on the
grate heaped with cut grass ('in0'); a water line from the back corner ('in1') up through a globe valve and a gauge
to a spray bar over the trough. A spout drops the mash into the bale press in front: an open chamber of cut plate
whose ram ('part1', pressing along z) is driven by a hydraulic cylinder under the trough and a hand pump on its
left wall: the pump lever is the beast's work station ('work'). Bales come out onto an oak table ('out') and are
stacked on a pallet. 120 texels/m.
"""
import math

from lib import Model, PI, TAU
from _factory import pad, status_lamp, work_station, stencil
import _detail as D
import _diy as DIY
import _mach as K

MODELS = ['feed_mixer']
m = Model('feed_mixer', density=120, max_atlas=1024, notes='feed mixer; part0 = paddle shaft (spin x), part1 = bale ram (press z)')
K.calm(m)
D.recolor(m, {'concrete': 'm_concrete'})
b = m.body
pad(b, 2, 2)
Y0 = 0.18
DX, DY, DZ = 0.05, 1.12, -0.25    # shaft centre
DR, DL, WH = 0.42, 1.3, 0.36      # trough radius, length, wall height above the shaft
RIM = DY + WH
X0, X1 = DX - DL / 2, DX + DL / 2

# ---- the stand: four iron legs up under the trough, rails, diagonal braces, foot plates bolted down
for sx in (-1, 1):
    x = DX + sx * 0.55
    for sz in (-1, 1):
        z = DZ + sz * 0.34
        b.square_tube((x, Y0, z), (x, 0.88, z), 0.06, zone='cast_hot', up=(1, 0, 0))
        b.box((0.13, 0.014, 0.13), at=(x, Y0 + 0.007, z), zone='raw_steel')
        DIY.bolts(b, [(x + 0.04, Y0 + 0.014, z + 0.04 * sz), (x - 0.04, Y0 + 0.014, z - 0.04 * sz)], (0, 1, 0), seed=int(5 + sx + sz), size=0.018)
    b.square_tube((x, Y0 + 0.3, DZ - 0.34), (x, Y0 + 0.3, DZ + 0.34), 0.05, zone='cast_hot')
    b.angle((x, Y0 + 0.32, DZ - 0.32), (x, 0.84, DZ + 0.32), w=0.035, t=0.005, zone='raw_steel', up=(1, 0, 0))
b.square_tube((DX - 0.55, Y0 + 0.3, DZ - 0.34), (DX + 0.55, Y0 + 0.3, DZ - 0.34), 0.05, zone='cast_hot')

# ---- the trough: a deep U of plate (a band of sheet swept along x), the rolled lip, girth bands, rivets
ARC = [(math.cos(PI + PI * k / 12), math.sin(PI + PI * k / 12)) for k in range(13)]
RI = DR - 0.016
prof = [(c * DR, s * DR) for c, s in ARC] + [(DR, WH), (DR + 0.03, WH), (DR + 0.03, WH + 0.03), (RI, WH + 0.03)]
prof += [(c * RI, s * RI) for c, s in reversed(ARC)] + [(-RI, WH + 0.03), (-DR - 0.03, WH + 0.03), (-DR - 0.03, WH), (-DR, WH)]
b.sweep(prof, [(X0, DY, DZ), (X1, DY, DZ)], zone='hull_olive', caps=False, up=(0, 1, 0))
for i, x in enumerate((DX - 0.33, DX, DX + 0.33)):
    R = DR + 0.007
    pts = [(x, RIM - 0.01, DZ - R)] + [(x, DY + s * R, DZ + c * R) for c, s in ARC[::2]] + [(x, RIM - 0.01, DZ + R)]
    b.tube(pts, 0.011, 'cast_hot', sides=4)
    m.rivets([(x + 0.03, DY + s * (DR + 0.002), DZ + c * (DR + 0.002)) for c, s in ARC[1:-1]])
K.scrap(b, (DX - 0.16, DY - 0.2, DZ + DR * math.cos(0.5) + 0.002), (0.5, 0, 0), 0.26, 0.2, 'hull_grey', seed=4, sides=3)
K.scrap(b, (DX + 0.5, DY + 0.18, DZ + DR + 0.002), (0, 0, 0.04), 0.18, 0.2, 'galv_old', seed=9, sides=2)
stencil(m, b, 'MIX', (DX + 0.16, DY + 0.15, DZ + DR + 0.003), (0, 0, 1), size=(0.5, 0.2), fg=0xe8e2cc)
m.decal('hazard', at=(DX, RIM + 0.016, DZ + DR + 0.031), normal=(0, 0, 1), size=(DL - 0.1, 0.028), fg=0xdaa614, bg=0x1e232c, stripe=3, worn=0.4)
# the mash in it (lumps of it on the surface), the grate of flat bar over the top
b.box((DL - 0.04, 0.03, 0.74), at=(DX, DY - 0.1, DZ), zone='m_fodder')
for k in range(7):
    a = k * 2.3
    b.box((0.12, 0.05, 0.09), at=(DX - 0.5 + k * 0.17, DY - 0.08, DZ + math.sin(a) * 0.25), rot=(0.2 * k, a, 0.3), zone='m_fodder', bevel=0.015)
for k in range(6):
    b.box((0.03, 0.016, 2 * DR + 0.06), at=(X0 + 0.1 + k * 0.22, RIM + 0.038, DZ), zone='raw_steel')
for z in (DZ - 0.2, DZ + 0.2):
    b.box((DL - 0.02, 0.016, 0.03), at=(DX, RIM + 0.054, z), zone='raw_steel')
# end plates with recessed fields, bearing blocks, grease run down from them
for s in (-1, 1):
    x = DX + s * (DL / 2 + 0.015)
    K.slab(b, (0.03, 0.84, 2 * DR + 0.1), at=(x, DY - 0.03, DZ), zone='chip_teal', bevel=0.008, field=0.05, depth=-0.006, sides=('px' if s > 0 else 'nx',))
    K.slab(b, (0.08, 0.15, 0.15), at=(x + s * 0.055, DY, DZ), zone='cast_hot', bevel=0.01, sides=())
    DIY.bolts(b, [(x + s * 0.095, DY + dy, DZ + dz) for dy, dz in ((0.05, 0.05), (-0.05, -0.05), (0.05, -0.05))], (s, 0, 0), seed=7 + s, size=0.016)
    K.grease(m, (x + s * 0.02, DY - 0.08, DZ), r=0.08, k=0.9, drip=2.0)
    m.rivets([(x + s * 0.016, DY - 0.03 + dy, DZ + dz) for dy in (-0.38, 0.38) for dz in (-0.42, -0.14, 0.14, 0.42)])

# ---- the paddle shaft (part0): a square shaft, six arms, angled paddles, the drive sprocket
pd = m.part('part0', pivot=(DX, DY, DZ))
pd.box((DL + 0.32, 0.06, 0.06), at=(DX + 0.02, DY, DZ), rot=(PI / 4, 0, 0), zone='raw_steel', bevel=0.006)
for k in range(6):
    a = k * 2.1
    x = DX - 0.52 + k * 0.21
    pd.box((0.03, 0.24, 0.03), at=(x, DY + math.sin(a) * 0.13, DZ + math.cos(a) * 0.13), rot=(-a + PI / 2, 0, 0), zone='cast_hot')
    pd.box((0.15, 0.1, 0.02), at=(x, DY + math.sin(a) * 0.29, DZ + math.cos(a) * 0.29), rot=(-a + PI / 2, 0.35, 0), zone='chip_yellow', bevel=0.005)
pd.cyl(0.09, 0.02, at=(X1 + 0.15, DY, DZ), rot=(0, 0, PI / 2), zone='cast_hot', sides=10)

# ---- the drive: motor and gearbox under the right end, a sprocket, the chain guard, switch box, cables, the lamp
GX, GY, GZ = 0.72, 0.5, DZ
K.slab(b, (0.14, 0.18, 0.18), at=(GX, GY, GZ), zone='chip_green', bevel=0.012, field=0.025, depth=-0.005, sides=('pz', 'nz'))
K.motor(b, (GX, GY, GZ - 0.22), (0, 0, 1), r=0.075, L=0.18, zone='chip_blue', feet=Y0)
b.cyl(0.02, 0.1, at=(GX + 0.11, GY, GZ), rot=(0, 0, PI / 2), zone='raw_steel', sides=6)
b.cyl(0.055, 0.02, at=(X1 + 0.15, GY, GZ), rot=(0, 0, PI / 2), zone='cast_hot', sides=8)
K.grease(m, (GX, GY - 0.05, GZ + 0.09), r=0.07, k=0.8)
K.slab(b, (0.04, 0.86, 0.28), at=(X1 + 0.19, 0.82, GZ), zone='chip_yellow', bevel=0.01, field=0.035, depth=-0.005, sides=('px',))
for y in (0.6, 1.0):
    b.box((0.07, 0.03, 0.03), at=(X1 + 0.15, y, GZ + 0.12), zone='raw_steel')
m.decal('warn', at=(X1 + 0.212, 0.95, GZ), normal=(1, 0, 0), size=(0.13, 0.13))
g = K.ibox(m, b, (DX + 0.55, 0.62, DZ + 0.37), (0, 0, 0), size=(0.18, 0.24, 0.08), zone='chip_blue', seed=2, lamp='green', label='MIX')
K.cable(b, [g, (0.66, 0.2, 0.06), (0.86, 0.2, -0.3), (0.84, 0.48, -0.47), (GX, GY + 0.1, GZ - 0.22)], r=0.011)
K.cable(b, [(GX, GY + 0.1, GZ - 0.25), (0.77, 0.66, -0.6), (0.75, 1.2, -0.64), (0.74, 1.47, -0.6), (0.715, 1.5, -0.6)], r=0.008, zone='cable_red', glands=False)
status_lamp(m, b, (X1 + 0.015, 1.675, -0.6), post=0.1)

# ---- the hopper on the grate, heaped with cut grass (in0)
HX, HZ = DX - 0.2, DZ - 0.3
S2 = math.sqrt(2)
b.lathe([(0.15 * S2, RIM + 0.06), (0.3 * S2, 1.69), (0.32 * S2, 1.69), (0.32 * S2, 1.72), (0.28 * S2, 1.72), (0.13 * S2, RIM + 0.08)],
        at=(HX, 0, HZ), sides=4, phase=PI / 4, zone='galv_old', zones=['galv_old', 'raw_steel', 'raw_steel', 'raw_steel', 'galv_old'])
for c in ((1, 1), (-1, 1)):
    K.seam(b, [(HX + c[0] * 0.16, RIM + 0.07, HZ + c[1] * 0.16), (HX + c[0] * 0.31, 1.68, HZ + c[1] * 0.31)], seed=3 + c[0], r=0.006)
b.lathe([(0.3 * S2, 1.62), (0.24, 1.73), (0.1, 1.77), (0, 1.78)], at=(HX, 0, HZ), sides=6, phase=0.3, zone='m_grass')
for k in range(5):
    a = k * 1.3
    b.box((0.16, 0.03, 0.04), at=(HX + math.cos(a) * 0.17, 1.735, HZ + math.sin(a) * 0.17), rot=(0.3, a, 0.2), zone='m_grass', bevel=0.008)
m.decal('hazard', at=(HX, 1.705, HZ + 0.322), normal=(0, 0, 1), size=(0.56, 0.03), fg=0xdaa614, bg=0x1e232c, stripe=3, worn=0.4)
m.anchor('in0', (HX, 1.72, HZ))

# ---- the water line: in at the back corner (in1), up through a globe valve and a gauge, over to a spray bar
K.run(b, [(-0.92, 0.58, -0.9), (-0.75, 0.58, -0.9), (-0.75, 1.56, -0.9), (-0.75, 1.56, DZ + 0.16), (0.45, 1.56, DZ + 0.16)], r=0.024, zone='pipe',
      bend=0.07, flanges=(True, False), clamps=(0.12,))
K.valve(b, (-0.75, 0.98, -0.9), 'y', r=0.024, out=(1, 0, 0), wheel_r=0.07, wzone='chip_red')
b.cyl(0.012, 0.05, at=(-0.75, 1.32, -0.875), rot=(PI / 2, 0, 0), zone='raw_steel', sides=5)
K.gauge(m, b, (-0.75, 1.32, -0.85), normal=(0, 0, 1), r=0.042, needle=1.3, stem=0.02)
for k in range(4):
    b.cyl(0.012, 0.04, at=(-0.35 + k * 0.24, 1.53, DZ + 0.16), zone='brass', sides=5)
b.square_tube((0.45, RIM + 0.06, DZ + 0.16), (0.45, 1.54, DZ + 0.16), s=0.02, zone='raw_steel', up=(1, 0, 0))
m.anchor('in1', (-0.92, 0.58, -0.9))

# ---- the bale press: the spout off the trough, an open chamber of cut plate on a plinth, the ram (part1)
PX, PZ = -0.25, 0.45
b.sweep([(-0.13, 0.1), (-0.13, 0.0), (0.13, 0.0), (0.13, 0.1), (0.115, 0.1), (0.115, 0.014), (-0.115, 0.014), (-0.115, 0.1)],
        [(PX, 0.86, 0.04), (PX, 0.74, 0.34)], zone='galv_old', up=(0, 1, 0))
b.box((0.3, 0.012, 0.1), at=(PX, 0.84, 0.12), rot=(0.4, 0, 0), zone='raw_steel', bevel=0.003)
K.slab(b, (0.46, 0.16, 0.52), at=(PX, 0.26, 0.47), zone='cast_hot', bevel=0.012, field=0.03, depth=-0.006, sides=('px', 'nx'))
K.slab(b, (0.5, 0.03, 0.56), at=(PX, 0.355, 0.47), zone='raw_steel', bevel=0.006, sides=())
for s in (-1, 1):
    K.slab(b, (0.03, 0.36, 0.56), at=(PX + s * 0.265, 0.55, 0.47), zone='chip_orange', bevel=0.008, field=0.04, depth=-0.005,
           sides=('px' if s > 0 else 'nx',))
    K.seam(b, [(PX + s * 0.25, 0.375, 0.2), (PX + s * 0.25, 0.375, 0.74)], seed=11 + s, r=0.006, step=0.06)
K.slab(b, (0.5, 0.36, 0.03), at=(PX, 0.55, 0.205), zone='chip_orange', bevel=0.008, sides=())
K.scrap(b, (PX - 0.282, 0.6, 0.6), (0, -PI / 2, 0), 0.16, 0.14, 'hull_grey', seed=12, sides=3)
b.cyl(0.07, 0.4, at=(PX, 0.52, -0.02), rot=(PI / 2, 0, 0), zone='chip_red', sides=10)
for z in (-0.22, 0.17):
    b.cyl(0.085, 0.03, at=(PX, 0.52, z), rot=(PI / 2, 0, 0), zone='cast_hot', sides=8)
b.square_tube((PX, Y0, -0.2), (PX, 0.44, -0.2), s=0.05, zone='cast_hot', up=(1, 0, 0))
ram = m.part('part1', pivot=(PX, 0.55, PZ))
ram.box((0.44, 0.3, 0.04), at=(PX, 0.54, 0.25), zone='raw_steel', bevel=0.006)
ram.cyl(0.024, 0.4, at=(PX, 0.52, 0.06), rot=(PI / 2, 0, 0), zone='chrome', sides=8)
# the hand pump on the left wall (the work station): its block, the gauge, the long lever, the hose to the cylinder
K.slab(b, (0.07, 0.16, 0.14), at=(PX - 0.315, 0.52, 0.42), zone='cast_hot', bevel=0.01, sides=())
K.gauge(m, b, (PX - 0.35, 0.56, 0.36), normal=(-1, 0, 0), r=0.04, needle=0.9, stem=0.015)
b.cyl(0.02, 0.08, at=(PX - 0.35, 0.59, 0.46), rot=(0, 0, PI / 2), zone='raw_steel', sides=6)
b.tube([(PX - 0.37, 0.59, 0.46), (PX - 0.46, 1.08, 0.52)], 0.016, 'raw_steel', sides=6)
DIY.wrap(b, (PX - 0.44, 0.96, 0.51), (PX - 0.465, 1.1, 0.525), r=0.02, zone='tape_black', seed=5)
b.hose([(PX - 0.3, 0.44, 0.38), (PX - 0.36, 0.25, 0.2), (PX - 0.12, 0.3, -0.05), (PX - 0.05, 0.5, -0.2)], 0.012, zone='rubber')
K.grease(m, (PX - 0.32, 0.47, 0.42), r=0.07, k=0.8)
work_station(m, b, (-0.75, 0.45), (-1, 0), w=0.4, d=0.3, y=Y0)
# a bale in the mouth, the oak out table, bales on a pallet with their twine
b.box((0.42, 0.28, 0.32), at=(PX, 0.515, 0.7), zone='m_fodder', bevel=0.02)
for dz in (-0.07, 0.07):
    b.box((0.43, 0.29, 0.016), at=(PX, 0.515, 0.7 + dz), zone='twine')
for i, x in enumerate((PX - 0.17, PX, PX + 0.17)):
    b.box((0.16, 0.03, 0.34), at=(x, 0.345, 0.92), rot=(0, 0.01 * (i - 1), 0), zone='oak' if i != 1 else 'oak_dark')
for s in (-1, 1):
    b.square_tube((PX + s * 0.2, Y0, 1.02), (PX + s * 0.2, 0.33, 1.02), s=0.04, zone='cast_hot', up=(1, 0, 0))
m.anchor('out', (PX, 0.55, 0.95))
for k in range(3):
    b.box((0.46, 0.025, 0.09), at=(0.7, Y0 + 0.07, 0.5 + k * 0.17), zone='oak_dark')
for x in (0.5, 0.9):
    b.box((0.07, 0.06, 0.46), at=(x, Y0 + 0.03, 0.67), zone='oak')
for i, (x, y, z, yaw) in enumerate(((0.59, 0.41, 0.68, 0.03), (0.81, 0.41, 0.68, -0.05), (0.7, 0.69, 0.7, 0.08))):
    b.box((0.21, 0.28, 0.4), at=(x, y, z), rot=(0, yaw, 0), zone='m_fodder', bevel=0.02)
    b.box((0.22, 0.29, 0.016), at=(x, y, z + 0.08), rot=(0, yaw, 0), zone='twine')
D.pad_dress(m, b, 2, 2, number='X1', ext=[(-0.82, 0.82), (0.82, -0.82), (-0.82, -0.6)])
m.export()
