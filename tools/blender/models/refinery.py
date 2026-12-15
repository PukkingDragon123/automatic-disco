"""The refinery (factory building 'refinery', 3 x 3 cells), rebuilt by hand from salvage (V9 4.2): coal or beast oil
and water into Bakelite and rubber; ash or salt into reagent. A fired still (a jacketed pot over a firebrick firebox
with a glowing door; its flue climbs past the pot to a rain cap) is stirred by a salvaged gearmotor on a welded
stool on its lid (the coupling is 'part1', spinning about y); a hand-cranked screw feeder climbs into the lid from
the solids hopper on the back ('in0'). Vapour rises through a column of three salvaged tank sections flanged
together (a bolted manway, a sight glass, girth bands, a ring platform of grating with its rail and the status lamp,
a ladder) and arches over to a shell-and-tube condenser on a braced stand, down to the receiver drum. The feed pump
is another salvaged motor coupled to a volute ('part0' is the coupling, spinning about z), drawing from the feed
tank at the back; cooling water comes in through a hand-wheel valve at the back edge ('in1'). The beast works the
valve manifold at the front left (two hand wheels, two gauges under glass): 'work'. Product drops through a box into
the chute ('out'); 'smoke' rises from the flue; the cables from a switch box run zip-tied to both motors.
120 texels/m.
"""
import math

from lib import Model, PI, TAU
from _factory import pad, chute, intake, status_lamp, ladder, tank, work_station
import _detail as D
import _diy as DY
import _mach as K

MODELS = ['refinery']
m = Model('refinery', density=120, max_atlas=1024, notes='refinery; part0 = feed pump coupling (spin z), part1 = stirrer coupling (spin y)')
K.calm(m)
D.recolor(m, {'paint_dark': 'cast_hot', 'concrete': 'm_concrete', 'paint_olive': 'chip_orange'})
b = m.body
pad(b, 3, 3)
Y0 = 0.18

# ---- the column: a skirt, three salvaged sections flanged together, a dished head, the vapour nozzle
CX, CZ, CR = -0.85, -0.7, 0.3
b.cyl(CR + 0.03, 0.34, at=(CX, Y0 + 0.17, CZ), zone='cast_hot', sides=12, caps=(False, True))
SEC = [(Y0 + 0.34, 1.45, 'hull_grey'), (1.45, 2.5, 'galv_old'), (2.5, 3.15, 'hull_olive')]
for k, (y0, y1, z) in enumerate(SEC):
    b.cyl(CR, y1 - y0, at=(CX, (y0 + y1) / 2, CZ), zone=z, sides=12, caps=(False, False))
    if k:
        b.cyl(CR + 0.045, 0.05, at=(CX, y0, CZ), zone='cast_hot', sides=12)
        m.rivets([(CX + math.cos(TAU * j / 8 + k) * (CR + 0.028), y0 + 0.026, CZ + math.sin(TAU * j / 8 + k) * (CR + 0.028)) for j in range(8)])
for y in (1.85, 2.2):
    b.cyl(CR + 0.012, 0.035, at=(CX, y, CZ), zone='raw_steel', sides=12, caps=(False, False))
b.lathe([(CR, 3.15), (CR * 0.92, 3.25), (CR * 0.6, 3.33), (0.08, 3.36), (0.0, 3.36)], at=(CX, 0, CZ), zone='hull_olive', sides=12)
b.cyl(0.06, 0.08, at=(CX, 3.4, CZ), zone='raw_steel', sides=8)
K.seam(b, [(CX - 0.05, Y0 + 0.4, CZ + CR + 0.002), (CX - 0.05, 1.4, CZ + CR + 0.002)], seed=3, step=0.09)
K.manway(m, b, (CX - CR * 0.71, 0.9, CZ + CR * 0.71), (-0.71, 0, 0.71), r=0.13, seed=2)
K.sight(b, (CX + 0.12, 0.62, CZ + CR - 0.02), (CX + 0.12, 1.3, CZ + CR - 0.02), (0, 0, 1), level=0.45)
m.decal('stencil', at=(CX, 2.05, CZ + CR), normal=(0, 0, 1), size=(0.36, 0.12), text='R1', fg=0x1e232c, worn=0.4)
K.scrap(b, (CX + CR * 0.5, 2.75, CZ + CR * 0.87), (0, 0.52, 0), 0.18, 0.22, 'chip_cream', seed=5, sides=3)
# the ring platform (grating on a toe plate, a rail, brackets), the lamp on the rail, the ladder up to it
PY = 2.35
PR = 0.6
b.lathe([(CR + 0.005, PY - 0.03), (PR, PY - 0.03), (PR, PY), (CR + 0.005, PY)], at=(CX, 0, CZ), zone='cast_hot', sides=12,
        zones=['cast_hot', 'cast_hot', 'grate'])
b.cyl(PR + 0.004, 0.08, at=(CX, PY + 0.04, CZ), zone='chip_yellow', sides=12, caps=(False, False))
RR = PR - 0.03
for y, r in ((PY + 0.95, 0.017),):
    b.tube([(CX + math.cos(TAU * k / 10) * RR, y, CZ + math.sin(TAU * k / 10) * RR) for k in range(10)], r, 'chip_yellow', sides=4, closed=True, caps=False)
for k in range(6):
    a = TAU * k / 6 + PI / 12
    if k == 0:
        continue
    b.tube([(CX + math.cos(a) * RR, PY, CZ + math.sin(a) * RR), (CX + math.cos(a) * RR, PY + 0.95, CZ + math.sin(a) * RR)], 0.016, 'chip_yellow', sides=5)
for k in range(4):
    a = TAU * k / 4 + PI / 4
    b.square_tube((CX + math.cos(a) * CR, PY - 0.45, CZ + math.sin(a) * CR), (CX + math.cos(a) * (PR - 0.05), PY - 0.04, CZ + math.sin(a) * (PR - 0.05)),
                  s=0.035, zone='cast_hot')
status_lamp(m, b, (-0.45, 3.3, -0.3), post=0.87)
ladder(b, CX + CR + 0.07, CZ, Y0, PY + 0.95, w=0.36, facing=(1, 0, 0), zone='cast_hot')

# ---- the still: firebrick firebox (glowing door), the jacketed pot, the bolted lid, the stirrer gearmotor (part1)
SX, SZ = 0.05, 0.05
b.box((0.7, 0.42, 0.6), at=(0.05, Y0 + 0.21, 0.2), zone='mbrick', bevel=0.015)
K.slab(b, (0.76, 0.04, 0.66), at=(0.05, Y0 + 0.44, 0.2), zone='cast_hot', bevel=0.008, sides=())
K.slab(b, (0.3, 0.22, 0.05), at=(0.05, Y0 + 0.2, 0.525), zone='cast_hot', bevel=0.01, field=0.035, depth=-0.012, sides=('pz',))
b.box((0.2, 0.08, 0.01), at=(0.05, Y0 + 0.2, 0.54), zone='glow_orange')
for k in range(3):
    b.box((0.012, 0.1, 0.014), at=(0.0 + k * 0.05, Y0 + 0.2, 0.548), zone='steel_dark')
b.cyl(0.02, 0.06, at=(0.24, Y0 + 0.2, 0.555), rot=(PI / 2, 0, 0), zone='raw_steel', sides=6)
K.soot(m, (0.05, Y0 + 0.3, 0.55), r=0.28, k=1.0, rise=1.0)
K.soot(m, (0.05, 0.62, 0.05), r=0.42, k=0.7, rise=0.5)
b.lathe([(0, 0.64), (0.2, 0.66), (0.31, 0.74), (0.35, 0.84), (0.37, 0.88), (0.37, 1.22), (0.35, 1.26), (0.35, 1.3), (0.38, 1.31), (0.38, 1.36),
         (0.3, 1.42), (0.1, 1.46), (0, 1.46)], at=(SX, 0, SZ), zone='chip_orange', sides=10,
        zones=['pipe_hot', 'pipe_hot', 'pipe_hot', 'chip_orange', 'chip_orange', 'chip_orange', 'cast_hot', 'cast_hot', 'cast_hot', 'cast_hot', 'cast_hot', 'cast_hot'])
K.stack_bolts(b, (SX, 0, SZ), 0.355, 1.365, n=6, size=0.024, seed=4)
m.rivet_line((SX - 0.3, 1.05, SZ + 0.33), (SX + 0.3, 1.05, SZ + 0.33), 0.07)
for k in range(4):
    a = TAU * k / 4 + PI / 4
    b.square_tube((SX + math.cos(a) * 0.27, 1.4, SZ + math.sin(a) * 0.27), (SX + math.cos(a) * 0.12, 1.64, SZ + math.sin(a) * 0.12), s=0.03, zone='cast_hot')
K.slab(b, (0.24, 0.18, 0.24), at=(SX, 1.74, SZ), zone='chip_teal', bevel=0.012, field=0.03, depth=-0.006)
b.cyl(0.02, 0.18, at=(SX, 1.53, SZ), zone='raw_steel', sides=6)
K.motor(b, (SX + 0.27, 1.74, SZ), (-1, 0, 0), r=0.075, L=0.18)
cp = m.part('part1', pivot=(SX, 1.6, SZ))
cp.cyl(0.07, 0.05, at=(SX, 1.6, SZ), zone='chip_yellow', sides=10)
for k in range(4):
    cp.bolt((SX + math.cos(TAU * k / 4) * 0.045, 1.625, SZ + math.sin(TAU * k / 4) * 0.045), (0, 1, 0), 0.016)
K.grease(m, (SX, 1.62, SZ), r=0.14, k=0.9)
# the vapour line to the column, the flue past the pot to its rain cap
K.run(b, [(-0.2, 1.43, 0.05), (-0.2, 1.62, 0.05), (-0.64, 1.62, -0.46)], r=0.04, zone='pipe_hot', bend=0.06)
K.run(b, [(0.28, 0.56, -0.08), (0.3, 0.56, -0.3), (0.3, 1.5, -0.3), (0.35, 1.62, -0.25), (0.35, 2.18, -0.25)], r=0.045, zone='pipe_hot',
      bend=0.06, flanges=(False, False))
for k in range(3):
    a = k * TAU / 3
    b.box((0.01, 0.1, 0.02), at=(0.35 + math.cos(a) * 0.05, 2.22, -0.25 + math.sin(a) * 0.05), rot=(0, -a, 0), zone='steel_dark')
b.lathe([(0.12, 2.25), (0.125, 2.265), (0.02, 2.3), (0, 2.305)], at=(0.35, 0, -0.25), zone='cast_hot', sides=8)
m.anchor('smoke', (0.35, 2.3, -0.25))
K.soot(m, (0.35, 2.2, -0.25), r=0.2, k=1.2, rise=0.8)
# the screw feeder from the hopper into the lid, cranked by hand
intake(m, b, -0.2, 0.85, 3.0, name='in0')
K.run(b, [(-0.2, 0.6, -1.1), (-0.06, 1.44, -0.2)], r=0.06, zone='chip_orange', clamps=(0.5,))
b.tube([(-0.2, 0.6, -1.1), (-0.2, 0.52, -1.18), (-0.06, 0.52, -1.18), (-0.06, 0.44, -1.18)], 0.011, zone='raw_steel', sides=4)
b.cyl(0.018, 0.1, at=(-0.06, 0.4, -1.18), zone='bone', sides=6)
K.grease(m, (-0.2, 0.6, -1.12), r=0.1)

# ---- the condenser on its braced stand, its water in (the valve at the back edge, 'in1') and out (a drain)
KX, KY, KZ0, KZ1 = 0.95, 1.95, -0.75, 0.35
b.cyl(0.2, KZ1 - KZ0, at=(KX, KY, (KZ0 + KZ1) / 2), rot=(PI / 2, 0, 0), zone='chip_teal', sides=12, caps=(False, False))
for z, rx in ((KZ1, PI / 2), (KZ0, -PI / 2)):
    b.lathe([(0.2, 0), (0.17, 0.07), (0.08, 0.11), (0, 0.12)], at=(KX, KY, z), rot=(rx, 0, 0), zone='chip_teal', sides=12)
    b.cyl(0.225, 0.04, at=(KX, KY, z), rot=(PI / 2, 0, 0), zone='cast_hot', sides=12, caps=(False, False))
    m.rivets([(KX + math.cos(TAU * k / 8) * 0.21, KY + math.sin(TAU * k / 8) * 0.21, z + math.copysign(0.021, z - KZ0 - 0.01)) for k in range(8)])
for z in (-0.6, 0.2):
    b.box((0.44, 0.08, 0.1), at=(KX, KY - 0.2, z), zone='cast_hot', bevel=0.008)
    for x in (KX - 0.17, KX + 0.17):
        b.square_tube((x, Y0, z), (x, KY - 0.24, z), s=0.05, zone='chip_orange')
        b.box((0.1, 0.012, 0.1), at=(x, Y0 + 0.006, z), zone='steel_dark')
for x in (KX - 0.17, KX + 0.17):
    b.square_tube((x, 0.5, -0.6), (x, 1.5, 0.2), s=0.03, zone='chip_orange')
b.square_tube((KX + 0.17, 0.5, 0.2), (KX + 0.17, 1.5, -0.6), s=0.03, zone='chip_orange')
K.run(b, [(CX, 3.44, CZ), (CX, 3.52, CZ), (KX, 3.52, CZ), (KX, 2.17, CZ)], r=0.045, zone='pipe_hot', bend=0.12)
K.run(b, [(0.55, 0.6, -1.47), (0.55, 1.6, -1.47), (0.55, 1.6, -0.62), (KX, 1.6, -0.62), (KX, 1.76, -0.62)], r=0.03, zone='pipe', bend=0.06)
b.cyl(0.035, 0.06, at=(0.55, 0.95, -1.47), zone='brass', sides=6)
b.tube([(0.55, 0.95, -1.44), (0.55, 0.95, -1.38), (0.62, 0.99, -1.38)], 0.008, 'chip_blue', sides=4)
b.cyl(0.042, 0.05, at=(0.55, 0.63, -1.47), zone='brass', sides=8)
m.anchor('in1', (0.55, 0.6, -1.5))
b.cyl(0.03, 0.14, at=(KX, 2.2, 0.22), zone='pipe', sides=6)
b.cyl(0.04, 0.03, at=(KX, 2.28, 0.22), zone='brass', sides=6)
K.gauge(m, b, (KX + 0.2, KY + 0.05, -0.1), normal=(1, 0, 0), r=0.045, needle=1.6, stem=0.03)

# ---- the receiver drum under the condenser (a sight glass), its line out to the product box over the chute
tank(b, (KX, Y0, 0.55), r=0.24, h=0.85, zone='galv_old', bands=2, dome=True, sides=10)
K.run(b, [(KX, 1.76, 0.28), (KX, 1.45, 0.28), (KX, 1.45, 0.55), (KX, 1.12, 0.55)], r=0.024, zone='copper', bend=0.05, flanges=(False, True))
K.sight(b, (KX - 0.1, 0.36, 0.55 + 0.22), (KX - 0.1, 0.92, 0.55 + 0.22), (0, 0, 1), level=0.5)
K.run(b, [(0.76, 0.3, 0.74), (0.76, 0.45, 1.08), (0.46, 0.45, 1.08)], r=0.026, zone='pipe', bend=0.06)
chute(m, b, 0.2, 0.45, 3.0)
K.slab(b, (0.5, 0.3, 0.3), at=(0.2, 0.45, 1.08), zone='chip_orange', bevel=0.014, field=0.035, depth=-0.008)
K.scrap(b, (0.12, 0.47, 1.23), (0, 0, 0.1), 0.2, 0.14, 'hull_grey', seed=11, sides=3)

# ---- the feed tank at the back (sight glass), the feed pump: base, salvaged motor, coupling (part0), volute
tank(b, (1.0, Y0, -1.05), r=0.3, h=1.0, zone='hull_grey', bands=2, dome=True, sides=10)
K.sight(b, (1.0, 0.35, -0.77), (1.0, 1.0, -0.77), (0, 0, 1), level=0.7)
m.decal('stencil', at=(1.21, 0.8, -0.84), normal=(0.71, 0, 0.71), size=(0.3, 0.1), text='FEED', fg=0xe8e2cc, worn=0.3)
PX, PYc, PZ = 0.43, 0.38, -0.35
K.slab(b, (0.3, 0.06, 0.72), at=(PX, Y0 + 0.03, -0.48), zone='chip_orange', bevel=0.008, field=0.02, depth=-0.005)
K.motor(b, (PX, PYc, -0.6), (0, 0, 1), r=0.1, L=0.24, feet=Y0 + 0.06)
pc = m.part('part0', pivot=(PX, PYc, PZ))
pc.cyl(0.065, 0.05, at=(PX, PYc, PZ), rot=(PI / 2, 0, 0), zone='chip_yellow', sides=10)
for k in range(4):
    pc.bolt((PX + math.cos(TAU * k / 4) * 0.045, PYc + math.sin(TAU * k / 4) * 0.045, PZ + 0.025), (0, 0, 1), 0.016)
b.lathe([(0, -0.05), (0.1, -0.05), (0.12, -0.03), (0.12, 0.03), (0.1, 0.05), (0, 0.05)], at=(PX, PYc, -0.22), rot=(PI / 2, 0, 0), zone='chip_red', sides=12)
b.box((0.08, 0.14, 0.1), at=(PX, 0.25, -0.22), zone='cast_hot', bevel=0.006)
K.grease(m, (PX, PYc - 0.02, PZ), r=0.14, k=0.9)
K.grease(m, (PX, Y0 + 0.07, -0.4), r=0.2, k=0.6, drip=1)
K.run(b, [(PX + 0.12, PYc, -0.22), (0.7, PYc, -0.22), (0.7, PYc, -0.8), (0.77, PYc, -0.86)], r=0.026, zone='pipe', bend=0.05)
K.run(b, [(PX, 0.5, -0.22), (PX, 1.0, -0.22), (0.37, 1.0, -0.16)], r=0.024, zone='pipe', bend=0.05, flanges=(False, True))

# ---- the switch box on the condenser stand, cables zip-tied down to the pump motor and up to the stirrer motor
g = K.ibox(m, b, (KX - 0.17, 1.12, 0.225), (0, 0, 0), size=(0.2, 0.26, 0.09), zone='chip_blue', seed=3, lamp='green', label='RUN')
K.cable(b, [g, (0.7, 0.22, 0.1), (0.62, 0.22, -0.7), (0.52, 0.34, -0.76)], r=0.011)
K.cable(b, [(KX - 0.17, 1.26, 0.27), (0.62, 1.7, 0.18), (SX + 0.44, 1.76, SZ)], r=0.009, zone='cable_red')

# ---- the valve manifold at the front left: posts, the header, two valves, two gauges on risers, the work plate
MX, MZ = -1.05, 0.45
for x in (-1.32, -0.78):
    b.square_tube((x, Y0, MZ - 0.06), (x, 1.12, MZ - 0.06), s=0.045, zone='chip_orange')
    b.box((0.1, 0.012, 0.1), at=(x, Y0 + 0.006, MZ - 0.06), zone='steel_dark')
K.run(b, [(-1.42, Y0, MZ), (-1.42, 0.95, MZ), (-0.6, 0.95, MZ), (-0.6, 0.3, MZ), (-0.6, 0.3, -0.42)], r=0.035, zone='pipe', bend=0.07)
for i, x in enumerate((-1.2, -0.9)):
    K.valve(b, (x, 0.95, MZ), 'x', r=0.035, out=(0, 0, 1), wheel_r=0.085, zone='cast_hot', wzone=('chip_red', 'chip_yellow')[i])
    b.cyl(0.014, 0.16, at=(x + 0.12, 1.06, MZ), zone='raw_steel', sides=6)
    K.gauge(m, b, (x + 0.12, 1.16, MZ), normal=(0, 0, 1), r=0.05, needle=(1.1, 2.4)[i], stem=0.02)
work_station(m, b, (MX + 0.05, 0.7), (0, 1), w=0.4, d=0.4, y=Y0)
D.pad_dress(m, b, 3, 3, number='R1')
m.export()
