"""The Constructor (factory building 'constructor', 2 x 2 cells): a straight-side power press. Two side uprights of
welded plate (lightening holes, stiffener ribs, tie rods with big nuts) carry the crown; the flywheel on the crown's
right (V-belted from the motor on the crown) turns the crank that drives the ram down onto the die set on the
bolster. Stock comes in at the back over a roller feed table from the intake hopper ('in0'); parts drop onto the
chute at the front ('out'). The two-hand control pedestal on the right front is the beast's work station ('work').
Nodes: 'part0' = ram and upper die (press along -y), 'part1' = flywheel (spin about +x), 'lamp' (status lens).
"""
import math

from lib import Model, PI, TAU
from _factory import (pad, chute, intake, status_lamp, weld, weld_ring, gauge, lever, gusset, stencil, deco, plate,
                      work_station, flange, AX, AZ)

MODELS = ['constructor_press']
m = Model('constructor_press', density=32, max_atlas=512, notes='constructor press; part0 = ram (press -y), part1 = flywheel (spin x)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_blue', 'paint_yellow': 'enamel_yellow'})
pad(b, 2, 2)
Y0 = 0.18
UX = 0.5          # upright centre x
BED = 0.78        # bolster top
CR0, CR1 = 1.62, 2.02   # crown bottom / top

# ---- base: a cast bed box between the uprights, a bolster plate with T-slots, the lower die
bed = b.box((1.1, BED - Y0 - 0.06, 0.86), at=(0, Y0 + (BED - Y0 - 0.06) / 2, 0), zone='sheet_slate', bevel=0.02)
for n in ((0, 0, 1), (0, 0, -1)):
    for f in b.side(bed, n):
        b.inset(b.grid_split([f], 2, 1), 0.04, -0.01)
b.box((0.96, 0.06, 0.74), at=(0, BED - 0.03, 0), zone='steel', bevel=0.008)
for k in (-1, 0, 1):
    b.box((0.9, 0.008, 0.035), at=(0, BED + 0.001, k * 0.2), zone='steel_dark')
b.box((0.5, 0.08, 0.4), at=(0, BED + 0.04, 0), zone='steel_dark', bevel=0.006)        # lower die shoe
b.box((0.3, 0.05, 0.24), at=(0, BED + 0.105, 0), zone='chrome', bevel=0.004)          # die
for sx in (-1, 1):
    for sz in (-1, 1):
        b.cyl(0.02, 0.36, at=(sx * 0.2, BED + 0.26, sz * 0.15), zone='chrome', sides=6)   # guide posts
        b.bolt((sx * 0.22, BED + 0.08, sz * 0.17), (0, 1, 0), 0.016)

# ---- the uprights: thick side plates in a stepped outline, lightening holes, ribs, gussets to the pad
OUT = [(-0.42, 0), (0.42, 0), (0.42, 0.5), (0.34, 0.62), (0.34, CR1 - Y0 - 0.02), (-0.34, CR1 - Y0 - 0.02), (-0.34, 0.62), (-0.42, 0.5)]
for s in (-1, 1):
    x = s * UX
    up = b.prism(OUT, 0.09, at=(x, Y0, 0), rot=(0, PI / 2, 0), zone='paint_olive', bevel=0.012)
    # lightening windows: dark recessed panels on both faces of the plate's upper half
    b.box((0.012, 0.44, 0.3), at=(x + s * 0.046, 1.22, 0), zone='paint_dark', bevel=0.004)
    b.box((0.012, 0.44, 0.3), at=(x - s * 0.046, 1.22, 0), zone='paint_dark', bevel=0.004)
    # vertical ribs on the outer face and gussets to the foot plate
    for z in (-0.24, 0.24):
        b.box((0.05, 1.2, 0.03), at=(x + s * 0.07, Y0 + 0.62 + 0.6, z), zone='paint_olive', bevel=0.004)
        gusset(b, (x + s * 0.045, Y0 + 0.02, z), 0.22, rot=(0, -PI / 2 if s > 0 else PI / 2, 0), zone='paint_olive', t=0.02)
    b.box((0.3, 0.03, 0.9), at=(x + s * 0.08, Y0 + 0.015, 0), zone='steel_dark', bevel=0.006)
    b.bolts([(x + s * 0.19, Y0 + 0.03, z) for z in (-0.36, -0.12, 0.12, 0.36)], (0, 1, 0), 0.02)
    weld(b, [(x + s * 0.045, Y0 + 0.032, -0.42), (x + s * 0.045, Y0 + 0.032, 0.42)])
    # the ram's gibs: bronze wear strips down the inner face
    for z in (-0.2, 0.2):
        b.box((0.03, 0.7, 0.05), at=(x - s * 0.06, 1.25, z), zone='brass', bevel=0.004)
        b.bolts([(x - s * 0.076, 1.0 + k * 0.25, z) for k in range(3)], (-s, 0, 0), 0.01)
    stencil(m, b, 'K-2', (x + s * 0.096, 0.6, 0.0), (s, 0, 0), size=(0.36, 0.2), scale=1)

# ---- tie rods at the four corners with big hex nuts, top and bottom
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * 0.62, sz * 0.36
        b.cyl(0.03, CR1 - Y0 + 0.1, at=(x, (CR1 + Y0) / 2 + 0.05, z), zone='steel', sides=8)
        for y in (CR1 + 0.06, Y0 + 0.36):
            b.cyl(0.055, 0.07, at=(x, y, z), zone='steel_dark', sides=6, phase=0)

# ---- the crown: a box girder across the uprights, its covers bolted, the crank boss, motor and belt
cr = b.box((1.36, CR1 - CR0, 0.86), at=(0, (CR0 + CR1) / 2, 0), zone='sheet_slate', bevel=0.02)
b.inset(b.side(cr, (0, 0, 1)), 0.05, -0.012)
b.inset(b.side(cr, (0, 0, -1)), 0.05, -0.012)
m.rivet_line((-0.62, CR1 - 0.03, 0.432), (0.62, CR1 - 0.03, 0.432), 0.09)
m.rivet_line((-0.62, CR0 + 0.03, 0.432), (0.62, CR0 + 0.03, 0.432), 0.09)
plate(m, b, '40T', (-0.36, (CR0 + CR1) / 2, 0.42), (0, 0, 1), size=(0.46, 0.24))
deco(m, b, 'hazard', (0.25, CR0 + 0.05, 0.431), size=(0.7, 0.06))
b.cyl(0.13, 0.12, at=(0.74, (CR0 + CR1) / 2, 0), rot=AX, zone='paint_dark', sides=12)   # crank boss
# the motor on the crown, its V-belt down to the flywheel, a belt guard
MX, MY, MZ = 0.3, CR1 + 0.16, -0.18
b.box((0.4, 0.04, 0.3), at=(MX, CR1 + 0.02, MZ), zone='steel_dark', bevel=0.006)
b.cyl(0.13, 0.36, at=(MX - 0.02, MY + 0.02, MZ), rot=AX, zone='paint_olive', sides=12)
for k in range(6):
    b.box((0.33, 0.015, 0.012), at=(MX - 0.02, MY + 0.02 + math.sin(k) * 0.12, MZ + math.cos(k) * 0.12), rot=(k, 0, 0), zone='paint_olive')
b.cyl(0.06, 0.06, at=(MX + 0.2, MY + 0.02, MZ), rot=AX, zone='steel_dark', sides=10)
b.box((0.14, 0.12, 0.1), at=(MX - 0.06, MY + 0.17, MZ), zone='paint_dark', bevel=0.01)   # terminal box
b.hose([(MX - 0.06, MY + 0.22, MZ - 0.04), (MX - 0.2, MY + 0.3, -0.4), (-0.5, CR1 + 0.1, -0.42)], 0.018, zone='cable_black')
FX, FY, FZ = 0.86, (CR0 + CR1) / 2, 0.0
b.cyl(0.07, 0.04, at=(0.8, MY + 0.02, MZ), rot=AX, zone='steel', sides=10)
# guard: a steel box over the belt drive on the crown end
g = b.box((0.05, 0.62, 0.5), at=(0.96, FY + 0.12, -0.08), zone='perf', bevel=0.006)
deco(m, b, 'warn', (0.988, FY + 0.3, -0.2), (1, 0, 0), size=(0.14, 0.14))
fly = m.part('part1', pivot=(FX, FY, FZ))
fw = fly.cyl(0.36, 0.1, at=(FX, FY, FZ), rot=AX, zone='iron', sides=18)
fly.inset(fly.side(fw, (1, 0, 0)), 0.06, -0.03, zone='paint_dark')
fly.inset(fly.side(fw, (-1, 0, 0)), 0.06, -0.03, zone='paint_dark')
fly.cyl(0.08, 0.14, at=(FX, FY, FZ), rot=AX, zone='steel', sides=8)
for k in range(4):
    a = TAU * k / 4
    fly.box((0.03, 0.04, 0.24), at=(FX + 0.06, FY + math.sin(a) * 0.17, FZ + math.cos(a) * 0.17), rot=(-a, 0, 0), zone='paint_red')
fly.bolt((FX + 0.07, FY, FZ), (1, 0, 0), 0.03)

# ---- the ram (part0): slide block between the gibs, a connecting-rod housing to the crown, the upper die
ram = m.part('part0', pivot=(0, CR0, 0))
rb = ram.box((0.8, 0.5, 0.56), at=(0, 1.28, 0), zone='paint_yellow', bevel=0.02)
ram.inset(ram.side(rb, (0, 0, 1)), 0.05, -0.012, zone='paint_yellow')
ram.box((0.18, 0.12, 0.18), at=(0, 1.58, 0), zone='steel_dark', bevel=0.01)
ram.box((0.5, 0.08, 0.4), at=(0, 1.0, 0), zone='steel_dark', bevel=0.006)        # upper die shoe
ram.box((0.3, 0.06, 0.24), at=(0, 0.94, 0), zone='chrome', bevel=0.004)          # punch
ram.bolts([(sx * 0.2, 1.04, 0.2) for sx in (-1, 1)], (0, 0, 1), 0.016)
deco(m, ram, 'hazard', (0, 1.12, 0.281), size=(0.76, 0.08))
deco(m, ram, 'warn', (0.28, 1.38, 0.293), size=(0.14, 0.14))
stencil(m, ram, 'K2', (-0.16, 1.38, 0.293), (0, 0, 1), size=(0.3, 0.2), fg=0x1e232c)

# ---- the feed from the back: intake hopper, a roller table into the die, the stock on it
intake(m, b, 0, 1.05, 2.0)
for k in range(4):
    z = -0.62 + k * 0.1
    b.cyl(0.025, 0.36, at=(0, BED + 0.13, z), rot=AX, zone='steel', sides=8)
for s in (-1, 1):
    b.box((0.02, 0.06, 0.46), at=(s * 0.19, BED + 0.13, -0.5), zone='paint_dark')
    b.box((0.03, BED + 0.08 - Y0, 0.03), at=(s * 0.19, (BED + 0.1 + Y0) / 2, -0.7), zone='paint_dark')
b.tube([(0, 0.9, -0.66), (0, BED + 0.24, -0.58)], 0.05, zone='steel_dark', sides=6)
b.box((0.16, 0.02, 0.22), at=(0, BED + 0.165, -0.52), zone='iron', bevel=0.004)    # a blank on the rollers

# ---- the front: the parts chute, the oil reservoir and its lines, a gauge
chute(m, b, 0, 0.5, 2.0)
b.cyl(0.08, 0.22, at=(-0.62, CR0 - 0.2, 0.3), zone='glass_dark', sides=8)
b.cyl(0.085, 0.03, at=(-0.62, CR0 - 0.07, 0.3), zone='brass', sides=8)
b.hose([(-0.62, CR0 - 0.32, 0.3), (-0.5, CR0 - 0.45, 0.26), (-0.42, 1.2, 0.22)], 0.008, zone='copper')
b.hose([(-0.62, CR0 - 0.32, 0.3), (-0.64, CR0 - 0.5, 0.0), (-0.42, 1.1, -0.2)], 0.008, zone='copper')
gauge(m, b, (-0.3, CR0 - 0.08, 0.44), normal=(0, 0, 1), r=0.05, needle=1.1)

# ---- the two-hand control station on the right front: pedestal, palm buttons, a foot treadle
PX, PZ = 0.72, 0.72
b.box((0.14, 0.86, 0.14), at=(PX, Y0 + 0.43, PZ), zone='paint_yellow', bevel=0.01)
desk = b.box((0.44, 0.12, 0.22), at=(PX, Y0 + 0.92, PZ), zone='paint_yellow', bevel=0.014)
for sx in (-1, 1):
    b.cyl(0.05, 0.03, at=(PX + sx * 0.13, Y0 + 0.995, PZ), zone='steel_dark', sides=8)
    b.knob((PX + sx * 0.13, Y0 + 1.01, PZ), 0.04, 0.03, normal=(0, 1, 0), zone='plastic_red' if sx > 0 else 'plastic_green')
b.knob((PX, Y0 + 0.98, PZ + 0.11), 0.03, 0.02, normal=(0, 0, 1), zone='plastic_yellow')
b.hose([(PX, Y0 + 0.86, PZ - 0.07), (PX, Y0 + 0.7, PZ - 0.25), (0.62, 0.7, 0.3)], 0.014, zone='cable_yellow')
b.box((0.3, 0.03, 0.18), at=(PX - 0.05, Y0 + 0.06, PZ - 0.2), rot=(0.25, 0, 0), zone='tread', bevel=0.004)
work_station(m, b, (PX, 0.3), (1, 0), w=0.38, d=0.34, y=Y0)

status_lamp(m, b, (-0.55, CR1 + 0.16, 0.3), post=0.06)
m.anchor('smoke', (0, CR1 + 0.1, 0))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.pad_dress(m, b, 2, 2, number='C1', ext=[(-0.82, -0.82), (0.82, -0.82), (-0.82, 0.82)])
D.lamps(m, b, D.hit(m, (-0.3, (CR0 + CR1) / 2, 3), D.FRONT), ('green', 'amber', 'red'))
D.jbox(m, b, D.hit(m, (-3, 1.15, 0.0), D.LEFT), zone='enamel_orange', drop=True)
D.plate(m, b, D.hit(m, (0.3, (CR0 + CR1) / 2, 3), D.FRONT), (0.34, 0.2), 'enamel_yellow', text='8T')
D.stencil(m, D.hit(m, (-3, 0.9, -0.3), D.LEFT), 'PRESS', (0.5, 0.18), fg=0xe5dbc3)
m.export()
