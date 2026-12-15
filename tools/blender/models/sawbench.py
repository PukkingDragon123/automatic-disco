"""The Sawbench (factory building 'sawbench', 2 x 2 cells): a circular saw bench on a cast frame. Two ribbed cast
side frames tied by cross bars carry the steel table with its blade slot and a throat plate; the blade ('part0',
spun about x with its arbor pulley) rises through the table behind a riving knife and under a hinged guard hood. A
log carriage rides rails along the right of the blade ('part1', sliding along z) with its dogs biting a log; the motor
under the table belts up to the arbor ('part2', its pulley, spinning about x). Logs wait on a sloped deck at the back
('in0'); sawn planks stack on a roller stand at the front ('out'); sawdust falls down a chute into a bin. The
carriage's hand wheel on the right is the beast's work station ('work'); 'lamp' is the status lens on its post.
"""
import math

from lib import Model, PI, TAU
from _factory import (pad, status_lamp, plank, log, weld, gusset, stencil, deco, plate, work_station, hand_wheel, gauge,
                      AX, AZ)

MODELS = ['sawbench']
m = Model('sawbench', density=32, max_atlas=512, notes='sawbench; part0 = blade (spin x), part1 = carriage (slide z), part2 = motor pulley (spin x)')
b = m.body
import _detail as D
D.recolor(m, {'paint_green': 'enamel_orange', 'paint_yellow': 'enamel_yellow'})
pad(b, 2, 2)
Y0 = 0.18
TY = 0.86              # table top
BLX, BLY, BLZ = -0.1, 0.66, 0.05   # blade centre
BR = 0.3
# ---- the cast side frames: an outline with a cut-away belly, ribs, feet bolted to the pad
FRAME = [(-0.78, 0), (-0.56, 0), (-0.42, 0.22), (0.42, 0.22), (0.56, 0), (0.78, 0), (0.7, TY - Y0 - 0.05), (-0.7, TY - Y0 - 0.05)]
for s in (-1, 1):
    x = BLX + s * 0.34
    b.prism(FRAME, 0.06, at=(x, Y0, 0), rot=(0, PI / 2, 0), zone='paint_green', bevel=0.012)
    for z in (-0.5, 0.0, 0.5):
        b.box((0.03, 0.4, 0.04), at=(x + s * 0.04, Y0 + 0.4, z), zone='paint_green', bevel=0.004)
    for z in (-0.67, 0.67):
        b.box((0.16, 0.02, 0.2), at=(x, Y0 + 0.01, z), zone='steel_dark', bevel=0.003)
        b.bolts([(x + s * 0.05, Y0 + 0.02, z - 0.06), (x + s * 0.05, Y0 + 0.02, z + 0.06)], (0, 1, 0), 0.016)
    stencil(m, b, 'SAW', (x + s * 0.032, Y0 + 0.45, -0.28), (s, 0, 0), size=(0.4, 0.2))
for z in (-0.55, 0.55):
    b.cyl(0.025, 0.74, at=(BLX, Y0 + 0.3, z), rot=AX, zone='steel', sides=8)
    for s in (-1, 1):
        b.cyl(0.045, 0.04, at=(BLX + s * 0.39, Y0 + 0.3, z), rot=AX, zone='steel_dark', sides=6, phase=0)
# ---- the table: a steel plate with a slot, the throat plate, a rip fence on its bar
tb = b.box((0.84, 0.05, 1.6), at=(BLX, TY - 0.025, 0), zone='steel', bevel=0.008)
b.box((0.06, 0.006, 0.6), at=(BLX, TY + 0.002, BLZ), zone='soot')
b.box((0.16, 0.008, 0.5), at=(BLX, TY + 0.004, BLZ), zone='steel_dark', bevel=0.002)
b.bolts([(BLX + sx * 0.06, TY + 0.008, BLZ + sz * 0.22) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.01)
b.box((0.04, 0.05, 1.7), at=(BLX - 0.44, TY - 0.06, 0), zone='paint_dark', bevel=0.006)
b.box((0.06, 0.1, 1.2), at=(BLX - 0.24, TY + 0.05, 0), zone='paint_yellow', bevel=0.008)       # rip fence
b.box((0.1, 0.06, 0.08), at=(BLX - 0.38, TY + 0.03, 0.6), zone='paint_dark', bevel=0.008)
b.knob((BLX - 0.38, TY + 0.06, 0.6), 0.025, 0.04, normal=(0, 1, 0), zone='plastic_black')
deco(m, b, 'hazard', (BLX, TY + 0.001, BLZ + 0.38), (0, 1, 0), up=(0, 0, -1), size=(0.6, 0.08))
# ---- the blade (part0): a thin disc with set teeth, arbor collar and nut, the arbor pulley on the left end
bl = m.part('part0', pivot=(BLX, BLY, BLZ))
bl.cyl(BR, 0.006, at=(BLX, BLY, BLZ), rot=AX, zone='chrome', sides=24)
for k in range(24):
    a = TAU * k / 24
    bl.prism([(0, 0), (0.035, 0.0), (0.0, 0.03)], 0.008, at=(BLX, BLY + math.sin(a) * BR, BLZ + math.cos(a) * BR), rot=(-a - PI / 2, PI / 2, 0), zone='steel')
bl.cyl(0.07, 0.03, at=(BLX, BLY, BLZ), rot=AX, zone='steel_dark', sides=10)
bl.cyl(0.03, 0.04, at=(BLX + 0.02, BLY, BLZ), rot=AX, zone='steel', sides=6, phase=0)
bl.cyl(0.025, 0.36, at=(BLX - 0.18, BLY, BLZ), rot=AX, zone='chrome', sides=8)
pz = bl.cyl(0.11, 0.06, at=(BLX - 0.33, BLY, BLZ), rot=AX, zone='steel_dark', sides=12)
bl.box((0.065, 0.02, 0.2), at=(BLX - 0.33, BLY, BLZ), zone='paint_red')
for s in (-1, 1):
    b.box((0.08, 0.14, 0.1), at=(BLX + s * 0.18 - 0.08, BLY - 0.02, BLZ), zone='paint_green', bevel=0.01)   # arbor bearings
# ---- the riving knife and the guard hood on its arm
b.prism([(0, 0), (0.24, 0.0), (0.2, 0.18), (0.04, 0.24)], 0.008, at=(BLX, TY, BLZ - 0.34), rot=(0, -PI / 2, 0), zone='steel')
hood = [(-0.32, 0.0), (0.32, 0.0), (0.28, 0.1), (0.14, 0.18), (-0.14, 0.18), (-0.28, 0.1)]
b.prism(hood, 0.1, at=(BLX, TY + 0.1, BLZ), rot=(0, PI / 2, 0), zone='paint_yellow', bevel=0.01)
deco(m, b, 'warn', (BLX + 0.052, TY + 0.2, BLZ), (1, 0, 0), size=(0.12, 0.12))
b.tube([(BLX, TY + 0.28, BLZ - 0.05), (BLX, TY + 0.5, BLZ - 0.3), (BLX, TY + 0.5, -0.7), (BLX, TY - 0.1, -0.78)], 0.02, zone='paint_dark', sides=6, bend=0.05)
# ---- the motor under the table, its belt to the arbor pulley, the motor pulley (part2)
MX, MY, MZ = BLX - 0.33, Y0 + 0.24, -0.35
b.cyl(0.14, 0.34, at=(MX + 0.15, MY, MZ), rot=AX, zone='paint_green', sides=12)
for k in range(6):
    a = TAU * k / 6
    b.box((0.3, 0.012, 0.03), at=(MX + 0.15, MY + math.sin(a) * 0.145, MZ + math.cos(a) * 0.145), rot=(-a, 0, 0), zone='paint_green')
b.box((0.4, 0.04, 0.3), at=(MX + 0.15, Y0 + 0.08, MZ), zone='steel_dark', bevel=0.006)
b.box((0.12, 0.1, 0.1), at=(MX + 0.15, MY + 0.18, MZ), zone='paint_dark', bevel=0.01)
b.hose([(MX + 0.15, MY + 0.22, MZ - 0.04), (MX + 0.2, MY + 0.4, -0.7), (-0.75, Y0 + 0.05, -0.85)], 0.016, zone='cable_black')
mp = m.part('part2', pivot=(MX, MY, MZ))
mp.cyl(0.06, 0.05, at=(MX, MY, MZ), rot=AX, zone='steel_dark', sides=10)
mp.box((0.052, 0.012, 0.1), at=(MX, MY, MZ), zone='paint_red')
b.tube([(MX - 0.01, MY + 0.06, MZ), (BLX - 0.34, BLY + 0.11, BLZ)], 0.012, zone='belt', sides=4)
b.tube([(MX - 0.01, MY - 0.06, MZ), (BLX - 0.34, BLY - 0.11, BLZ)], 0.012, zone='belt', sides=4)
# ---- the carriage (part1): a sliding table on rails along the right, log dogs biting a log
CX = BLX + 0.58
for s in (-1, 1):
    b.box((0.04, 0.04, 1.8), at=(CX + s * 0.14, TY - 0.08, 0), zone='steel', bevel=0.004)
    for z in (-0.8, 0.8):
        b.box((0.04, TY - 0.1 - Y0, 0.04), at=(CX + s * 0.14, (TY - 0.1 + Y0) / 2, z), zone='paint_dark', bevel=0.004)
car = m.part('part1', pivot=(CX, TY, 0))
car.box((0.36, 0.06, 0.7), at=(CX, TY - 0.03, 0.05), zone='paint_yellow', bevel=0.008)
for z in (-0.22, 0.32):
    car.box((0.12, 0.22, 0.06), at=(CX - 0.12, TY + 0.11, z), zone='steel_dark', bevel=0.006)
    car.prism([(0, 0), (0.08, 0.02), (0.0, 0.05)], 0.04, at=(CX - 0.19, TY + 0.18, z), rot=(0, PI, 0), zone='steel')
for z in (-0.3, 0.4):
    car.cyl(0.03, 0.4, at=(CX, TY - 0.08, z), rot=AX, zone='steel_dark', sides=8)
log(car, (CX - 0.02, TY + 0.14, -0.55), (CX - 0.02, TY + 0.14, 0.62), r=0.13, sides=9)
# the feed hand wheel on the carriage's front (the work station faces it from the right)
hand_wheel(b, (CX + 0.2, TY - 0.15, 0.7), normal=(1, 0, 0), r=0.15, zone='paint_red', stem=0.08)
b.box((0.1, 0.16, 0.12), at=(CX + 0.18, TY - 0.15, 0.7), zone='paint_dark', bevel=0.01)
work_station(m, b, (0.7, 0.62), (1, 0), w=0.42, d=0.3, y=Y0)
# ---- the log deck at the back (in0): two sloped skids with stops, three logs waiting
for s in (-1, 1):
    b.square_tube((s * 0.5 + 0.1, Y0 + 0.05, -0.95), (s * 0.5 + 0.1, TY - 0.15, -0.78), 0.06, zone='paint_dark')
    b.square_tube((s * 0.5 + 0.1, Y0 + 0.05, -0.78), (s * 0.5 + 0.1, TY - 0.15, -0.78), 0.05, zone='paint_dark', up=(1, 0, 0))
for k in range(2):
    log(b, (-0.55, TY - 0.08 - k * 0.12 + 0.02, -0.82 - k * 0.12), (0.75, TY - 0.08 - k * 0.12 + 0.02, -0.82 - k * 0.12), r=0.1, sides=8)
m.anchor('in0', (0.1, TY, -0.85))
# ---- the plank stand at the front (out): rollers on a stand, sawn planks stacked
for z in (0.78, 0.92):
    b.cyl(0.03, 0.62, at=(BLX, TY - 0.06, z), rot=AX, zone='steel', sides=8)
for s in (-1, 1):
    b.box((0.04, TY - 0.08 - Y0, 0.24), at=(BLX + s * 0.32, (TY - 0.08 + Y0) / 2, 0.85), zone='paint_dark', bevel=0.006)
for k in range(4):
    plank(b, (BLX - 0.18 + (k % 2) * 0.02, TY - 0.01 + k * 0.03, 0.65), (BLX - 0.18 + (k % 2) * 0.02, TY - 0.01 + k * 0.03, 0.98), w=0.2, t=0.026, nails=False)
m.anchor('out', (BLX, TY + 0.1, 0.92))
# ---- the sawdust chute under the blade into a bin, a heap spilling
b.sweep([(-0.14, 0.1), (-0.14, 0.0), (0.14, 0.0), (0.14, 0.1), (0.12, 0.1), (0.12, 0.02), (-0.12, 0.02), (-0.12, 0.1)],
        [(BLX + 0.08, BLY - 0.2, BLZ), (BLX + 0.08, Y0 + 0.22, BLZ + 0.42)], zone='sheet_galv')
b.lathe([(0, Y0), (0.17, Y0), (0.2, Y0 + 0.22), (0.18, Y0 + 0.22), (0.15, Y0 + 0.02), (0, Y0 + 0.02)], at=(BLX + 0.08, 0, BLZ + 0.5), zone='paint_dark', sides=10)
b.lathe([(0.18, Y0 + 0.18), (0.1, Y0 + 0.24), (0, Y0 + 0.26)], at=(BLX + 0.08, 0, BLZ + 0.5), zone='endgrain', sides=10)
b.lathe([(0.3, Y0 + 0.0), (0.12, Y0 + 0.04), (0, Y0 + 0.05)], at=(BLX - 0.12, 0, BLZ + 0.62), zone='endgrain', sides=8)
plate(m, b, 'RIP', (BLX - 0.45, TY - 0.17, 0.0), (-1, 0, 0), size=(0.42, 0.2))
gauge(m, b, (BLX - 0.46, TY - 0.2, -0.45), normal=(-1, 0, 0), r=0.045, needle=0.5)
status_lamp(m, b, (-0.82, 1.45, -0.82), post=0.9)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.pad_dress(m, b, 2, 2, number='W1', ext=[(-0.82, 0.82), (-0.82, -0.82), (0.82, -0.82)])
D.jbox(m, b, D.hit(m, (-3, 0.55, -0.35), D.LEFT), zone='enamel_blue', drop=True)
D.plate(m, b, D.hit(m, (-0.1, TY - 0.08, 3), D.FRONT), (0.3, 0.07), 'hazard_hero', bolts=0, t=0.006)
m.export()
