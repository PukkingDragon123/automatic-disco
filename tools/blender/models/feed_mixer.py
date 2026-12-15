"""The Feed Mixer (factory building 'feed_mixer', 2 x 2 cells): a paddle drum that mixes cut grass, leaf and tubers
wet and presses them into fodder bales. A U-trough drum of riveted sheet on a welded stand, its top grated so the
paddle shaft shows ('part0', paddles spinning about x), driven by a gearmotor through a chain under a guard; a feed
hopper on the back heaped with cut grass ('in0'); a water line with a valve and spray bar over the drum. At the front
the bale press: a box with a ram ('part1', pressing along z) shoving bales onto the out table ('out'), bales stacked
on a pallet beside it. The press lever on the left is the beast's work station ('work'); 'lamp' is the status lens.
"""
import math

from lib import Model, PI, TAU
from _factory import (pad, status_lamp, weld, weld_ring, gauge, hand_wheel, lever, pipe, flange, plank, gusset,
                      stencil, deco, plate, work_station, AX, AZ)

MODELS = ['feed_mixer']
m = Model('feed_mixer', density=32, notes='feed mixer; part0 = paddle shaft (spin x), part1 = bale ram (press z)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_teal', 'paint_red': 'enamel_orange', 'paint_yellow': 'enamel_yellow', 'paint_blue': 'enamel_blue'})
pad(b, 2, 2)
Y0 = 0.18
DX, DY, DZ = 0.05, 1.12, -0.25    # drum axis centre
DR, DL = 0.42, 1.3
# ---- the stand: four square-tube legs, cross bracing, a skid frame
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = DX + sx * 0.55, DZ + sz * 0.34
        b.square_tube((x, Y0, z), (x, DY - 0.2, z), 0.06, zone='paint_dark', up=(1, 0, 0))
        b.box((0.14, 0.015, 0.14), at=(x, Y0 + 0.008, z), zone='steel_dark')
        b.bolt((x + 0.04, Y0 + 0.015, z + 0.04), (0, 1, 0), 0.016)
        weld_ring(b, (x, Y0 + 0.017, z), 0.04)
    b.angle((DX + sx * 0.55, Y0 + 0.1, DZ - 0.34), (DX + sx * 0.55, DY - 0.3, DZ + 0.34), w=0.03, t=0.004, zone='paint_dark')
    b.square_tube((DX + sx * 0.55, Y0 + 0.3, DZ - 0.34), (DX + sx * 0.55, Y0 + 0.3, DZ + 0.34), 0.05, zone='paint_dark')
# ---- the drum: a U-trough of sheet (a half-lathe lying along x), end plates with bearings, a grated top
trough = []
for k in range(9):
    a = PI + PI * k / 8
    trough.append((math.cos(a) * DR, math.sin(a) * DR))
outer = trough + [(DR, 0.12), (DR + 0.03, 0.12), (DR + 0.03, 0.15), (-DR - 0.03, 0.15), (-DR - 0.03, 0.12), (-DR, 0.12)]
b.sweep([(z, y) for (z, y) in [(p[0], p[1]) for p in outer]], [(DX - DL / 2, DY, DZ), (DX + DL / 2, DY, DZ)], zone='sheet_olive', up=(0, 1, 0))
for x in (DX - DL / 2 - 0.01, DX + DL / 2 + 0.01):
    b.box((0.02, DR + 0.2, 2 * DR + 0.08), at=(x, DY - DR / 2 + 0.06, DZ), zone='paint_olive', bevel=0.006)
    b.box((0.12, 0.16, 0.16), at=(x + (0.06 if x > DX else -0.06), DY, DZ), zone='steel_dark', bevel=0.012)
    b.bolts([(x + (0.12 if x > DX else -0.12), DY + sy * 0.05, DZ + sz * 0.05) for sy in (-1, 1) for sz in (-1, 1)], (1 if x > DX else -1, 0, 0), 0.012)
for k in range(5):
    b.box((DL - 0.06, 0.015, 0.03), at=(DX, DY + 0.16, DZ - 0.32 + k * 0.16), zone='steel_dark')
for k in range(6):
    b.box((0.03, 0.02, 2 * DR), at=(DX - 0.55 + k * 0.22, DY + 0.165, DZ), zone='steel_dark')
m.rivet_line((DX - DL / 2, DY - 0.3, DZ + DR - 0.1), (DX + DL / 2, DY - 0.3, DZ + DR - 0.1), 0.1)
stencil(m, b, 'MIX', (DX, DY - 0.2, DZ + DR + 0.004), (0, -0.4, 1), size=(0.44, 0.2), fg=0xe8e2cc)
deco(m, b, 'hazard', (DX, DY + 0.14, DZ + DR + 0.034), (0, 0, 1), size=(1.2, 0.06))
# the mash inside the trough (seen through the grate)
b.box((DL - 0.1, 0.02, 2 * DR - 0.18), at=(DX, DY - 0.1, DZ), zone='fodder')
# ---- the paddle shaft (part0): a square shaft and staggered paddles on arms
pd = m.part('part0', pivot=(DX, DY, DZ))
pd.box((DL + 0.2, 0.06, 0.06), at=(DX, DY, DZ), rot=(PI / 4, 0, 0), zone='steel', bevel=0.006)
for k in range(6):
    a = k * 2.1
    x = DX - 0.52 + k * 0.21
    pd.box((0.03, 0.3, 0.03), at=(x, DY + math.sin(a) * 0.15, DZ + math.cos(a) * 0.15), rot=(-a + PI / 2, 0, 0), zone='steel_dark')
    pd.box((0.14, 0.12, 0.02), at=(x, DY + math.sin(a) * 0.32, DZ + math.cos(a) * 0.32), rot=(-a + PI / 2, 0.3, 0), zone='paint_yellow', bevel=0.004)
# ---- the drive: gearmotor on a bracket at the right end, the chain under a guard
MX, MY, MZ = DX + DL / 2 + 0.2, DY - 0.5, DZ + 0.18
b.box((0.3, 0.04, 0.3), at=(MX, MY - 0.16, MZ), zone='steel_dark', bevel=0.006)
gusset(b, (MX - 0.15, MY - 0.18, MZ), 0.16, rot=(0, 0, -PI / 2), zone='paint_dark')
b.cyl(0.11, 0.28, at=(MX, MY, MZ), rot=AZ, zone='paint_blue', sides=10)
b.box((0.16, 0.18, 0.16), at=(MX, MY, MZ - 0.2), zone='paint_blue', bevel=0.012)
guard = b.box((0.06, 0.8, 0.3), at=(DX + DL / 2 + 0.11, DY - 0.25, DZ + 0.06), rot=(0.25, 0, 0), zone='paint_yellow', bevel=0.012)
deco(m, b, 'warn', (DX + DL / 2 + 0.142, DY - 0.2, DZ + 0.06), (1, 0, 0), size=(0.14, 0.14))
b.hose([(MX, MY + 0.12, MZ + 0.1), (MX + 0.05, MY + 0.3, MZ + 0.4), (0.85, Y0 + 0.05, 0.9)], 0.016, zone='cable_black')
# ---- the feed hopper on the back, heaped with cut grass (in0)
HZ = DZ - 0.3
b.lathe([(0.22 * 1.414, DY + 0.16), (0.36 * 1.414, DY + 0.5), (0.38 * 1.414, DY + 0.5), (0.38 * 1.414, DY + 0.54), (0.34 * 1.414, DY + 0.54),
         (0.2 * 1.414, DY + 0.2)], at=(DX - 0.2, 0, HZ), sides=4, phase=PI / 4, zone='sheet_galv', zones=['sheet_galv', 'steel_dark', 'steel_dark', 'rust', 'rust'])
b.lathe([(0.34 * 1.414, DY + 0.44), (0.3, DY + 0.56), (0.1, DY + 0.64), (0, DY + 0.66)], at=(DX - 0.2, 0, HZ), sides=4, phase=PI / 4, zone='grass_cut')
for k in range(6):
    a = k * 1.1
    b.box((0.16, 0.03, 0.04), at=(DX - 0.2 + math.cos(a) * 0.18, DY + 0.6, HZ + math.sin(a) * 0.18), rot=(0.3, a, 0.2), zone='grass_cut', bevel=0.008)
b.box((0.8, 0.02, 0.06), at=(DX - 0.2, DY + 0.54, HZ - 0.38), zone='hazard')
m.anchor('in0', (DX - 0.2, DY + 0.6, HZ))
# ---- the water line: from a flange at the back left up to the spray bar over the drum, a valve wheel
pipe(b, [(-0.9, Y0 + 0.4, -0.9), (-0.75, Y0 + 0.4, -0.9), (-0.75, DY + 0.35, -0.9), (-0.75, DY + 0.35, DZ + 0.2), (DX + 0.4, DY + 0.35, DZ + 0.2)], r=0.025, zone='paint_teal')
hand_wheel(b, (-0.75, DY - 0.1, -0.86), normal=(0, 0, 1), r=0.07, zone='paint_red', stem=0.04)
for k in range(4):
    b.cyl(0.012, 0.04, at=(-0.4 + k * 0.25, DY + 0.31, DZ + 0.2), zone='brass', sides=5)
m.anchor('in1', (-0.92, Y0 + 0.4, -0.9))
# ---- the chute from the drum's front to the bale press, the press box, its ram (part1) and the out table
b.sweep([(-0.16, 0.12), (-0.16, 0.0), (0.16, 0.0), (0.16, 0.12), (0.14, 0.12), (0.14, 0.02), (-0.14, 0.02), (-0.14, 0.12)],
        [(DX - 0.3, DY - 0.35, DZ + 0.3), (DX - 0.3, 0.82, 0.32)], zone='sheet_galv')
PX, PY, PZ = DX - 0.3, 0.55, 0.45
pb = b.box((0.5, 0.42, 0.5), at=(PX, PY, PZ), zone='paint_olive', bevel=0.015)
b.inset(b.side(pb, (1, 0, 0)), 0.04, -0.01)
b.inset(b.side(pb, (-1, 0, 0)), 0.04, -0.01)
b.box((0.5, 0.36, 0.06), at=(PX, PY + 0.02, PZ - 0.28), zone='steel_dark', bevel=0.008)   # ram cylinder end
b.cyl(0.08, 0.3, at=(PX, PY + 0.02, PZ - 0.42), rot=AZ, zone='paint_red', sides=10)
for s in (-1, 1):
    b.box((0.04, 0.04, 0.5), at=(PX + s * 0.27, PY - 0.2, PZ), zone='steel', bevel=0.004)
ram = m.part('part1', pivot=(PX, PY, PZ))
ram.box((0.42, 0.34, 0.05), at=(PX, PY, PZ + 0.1), zone='steel_dark', bevel=0.006)
ram.cyl(0.03, 0.4, at=(PX, PY + 0.02, PZ - 0.12), rot=AZ, zone='chrome', sides=8)
# a bale coming out onto the table, the table, bales on a pallet
b.box((0.56, 0.04, 0.5), at=(PX, 0.32, 0.86), zone='wood', bevel=0.006)
for s in (-1, 1):
    b.box((0.04, 0.14, 0.04), at=(PX + s * 0.24, 0.25, 0.98), zone='paint_dark')
b.box((0.4, 0.3, 0.3), at=(PX, 0.49, 0.8), zone='fodder', bevel=0.02)
for s in (-1, 1):
    b.box((0.41, 0.012, 0.02), at=(PX, 0.49 + s * 0.06, 0.8 + 0.152), zone='straw')
m.anchor('out', (PX, 0.55, 0.95))
for k in range(4):
    plank(b, (0.48 + (k % 2) * 0.0, Y0 + 0.04, 0.52 + k * 0.13), (0.92, Y0 + 0.04, 0.52 + k * 0.13), w=0.1, t=0.025, nails=False)
for i, (x, y, z) in enumerate(((0.6, 0.38, 0.7), (0.82, 0.38, 0.7), (0.71, 0.66, 0.72))):
    b.box((0.2, 0.28, 0.4), at=(x, y, z), rot=(0, 0.04 * (i - 1), 0), zone='fodder', bevel=0.02)
    b.box((0.21, 0.012, 0.02), at=(x, y + 0.06, z + 0.2), zone='straw')
# ---- the press lever on the left (the work station), a gauge, the status lamp
lever(b, (PX - 0.3, PY - 0.1, PZ - 0.1), length=0.75, tilt=0.4, axis='x', zone='paint_red')
gauge(m, b, (PX - 0.26, PY + 0.12, PZ + 0.1), normal=(-1, 0, 0), r=0.045, needle=1.0)
work_station(m, b, (-0.75, 0.45), (-1, 0), w=0.4, d=0.3, y=Y0)
plate(m, b, 'FODDER', (DX, DY - 0.36, DZ - DR - 0.034), (0, 0, -1), size=(0.8, 0.22))
status_lamp(m, b, (DX + 0.6, DY + 0.35, DZ - 0.3), post=0.1)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
D.pad_dress(m, b, 2, 2, number='X1', ext=[(-0.82, -0.82), (0.82, -0.82), (-0.82, 0.82), (0.82, 0.82)])
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=7, seed=7, size=(0.18, 0.36))  # V9 4.2: scrap patches stitch-welded over its old damage
m.export()
