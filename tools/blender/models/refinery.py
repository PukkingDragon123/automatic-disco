"""The Refinery (factory building 'refinery', 3 x 3 cells): coal or beast oil and water into Bakelite and rubber; ash
or salt into reagent. A fired still (a jacketed pot on legs over its firebox, a stirrer gearmotor on the lid whose
coupling is 'part1', spinning about y) sends vapour up a tall trayed column (girth bands, a caged ladder, a ring
platform) and over to a shell-and-tube condenser on saddles, down to the receiver. Feed and product tanks stand at
the back with sight glasses; the feed pump's coupling is 'part0' (spin about z). Pipes run on a rack with flanges,
valves and hand wheels; the valve manifold at the front left, with its gauges, is the beast's work station
('work'). Intakes at the back ('in0' solids, 'in1' water); products leave by the chute ('out'); 'smoke' rises from
the firebox stack; 'lamp' is the status lens.
"""
import math

from lib import Model, PI, TAU
from _factory import (pad, chute, intake, status_lamp, weld, weld_ring, gauge, hand_wheel, pipe, flange, tank, ladder,
                      rail, gusset, stencil, deco, plate, work_station, AX, AZ)

MODELS = ['refinery']
m = Model('refinery', density=32, max_atlas=512, notes='refinery; part0 = feed pump coupling (spin z), part1 = stirrer coupling (spin y)')
b = m.body
import _detail as D
D.recolor(m, {'paint_red': 'enamel_orange', 'paint_yellow': 'enamel_yellow', 'paint_blue': 'enamel_blue'})
pad(b, 3, 3)
Y0 = 0.18
# ---- the column at the back left: skirt, shell with tray bands, head, the caged ladder and a ring platform
CX, CZ, CR = -0.85, -0.7, 0.3
b.cyl(CR + 0.04, 0.4, at=(CX, Y0 + 0.2, CZ), zone='paint_dark', sides=14)
b.box((0.16, 0.18, 0.06), at=(CX, Y0 + 0.12, CZ + CR + 0.02), zone='soot', bevel=0.01)   # skirt access hole
b.lathe([(CR, Y0 + 0.38), (CR, 3.1), (CR * 0.8, 3.24), (CR * 0.4, 3.3), (0.08, 3.32), (0.08, 3.42), (0, 3.42)], at=(CX, 0, CZ),
        zone='sheet_cream', sides=14, zones=['sheet_cream', 'paint_cream', 'paint_cream', 'steel_dark', 'steel_dark', 'steel_dark'])
for y in (0.95, 1.45, 1.95, 2.45, 2.9):
    b.cyl(CR + 0.014, 0.035, at=(CX, y, CZ), zone='steel_dark', sides=14)
for y in (1.2, 2.2):
    b.cyl(0.05, 0.12, at=(CX + CR + 0.04, y, CZ), rot=AX, zone='steel_dark', sides=8)       # manway nozzles
    flange(b, (CX + CR + 0.1, y, CZ), 'x', 0.05)
stencil(m, b, 'C-1', (CX + 0.02, 1.7, CZ + CR + 0.004), (0, 0, 1), size=(0.36, 0.2), fg=0x1e232c)
# the ring platform at 2.4 with its rail and the caged ladder up the column's front-right
PY = 2.35
ring_in = [(CX + math.cos(TAU * k / 12) * (CR + 0.06), PY, CZ + math.sin(TAU * k / 12) * (CR + 0.06)) for k in range(12)]
for k in range(12):
    a0, a1 = TAU * k / 12, TAU * (k + 1) / 12
    pts = [(math.cos(a0) * (CR + 0.06), math.sin(a0) * (CR + 0.06)), (math.cos(a0) * (CR + 0.5), math.sin(a0) * (CR + 0.5)),
           (math.cos(a1) * (CR + 0.5), math.sin(a1) * (CR + 0.5)), (math.cos(a1) * (CR + 0.06), math.sin(a1) * (CR + 0.06))]
    if 3 <= k <= 8:
        continue  # the platform wraps the front and right of the column only
    b.prism(pts, 0.03, at=(CX, PY, CZ), rot=(-PI / 2, 0, 0), zone='grate')
    if k % 2 == 0:
        b.square_tube((CX + math.cos(a0) * (CR + 0.48), PY - 0.02, CZ + math.sin(a0) * (CR + 0.48)), (CX + math.cos(a0) * (CR + 0.04), PY - 0.38, CZ + math.sin(a0) * (CR + 0.04)), 0.04, zone='paint_yellow')
rail(b, [(CX + math.cos(TAU * k / 12) * (CR + 0.48), PY, CZ + math.sin(TAU * k / 12) * (CR + 0.48)) for k in (9, 10, 11, 0, 1, 2, 3)], h=0.9)
LX, LZ = CX + 0.1, CZ + CR + 0.5
ladder(b, LX, LZ, Y0, PY + 0.9, w=0.4, facing=(0, 0, 1), zone='paint_yellow')
for k in range(5):
    y = 1.0 + k * 0.33
    hoop = [(LX + math.cos(PI * j / 6) * 0.3, y, LZ + 0.02 + math.sin(PI * j / 6) * 0.32) for j in range(7)]
    b.tube(hoop, 0.012, zone='paint_yellow', sides=4)
for s in (-1, 0, 1):
    b.tube([(LX + s * 0.3 if s else LX, 1.0, LZ + (0.02 if s else 0.34)), (LX + s * 0.3 if s else LX, 2.32, LZ + (0.02 if s else 0.34))], 0.01, zone='paint_yellow', sides=4)
# ---- the still: a jacketed pot on four legs over a brick firebox, its stirrer gearmotor on the lid
SX, SZ = 0.05, 0.05
b.box((0.8, 0.42, 0.8), at=(SX, Y0 + 0.21, SZ), zone='firebrick', bevel=0.02)
b.box((0.3, 0.2, 0.04), at=(SX, Y0 + 0.2, SZ + 0.41), zone='iron', bevel=0.008)
b.box((0.22, 0.03, 0.01), at=(SX, Y0 + 0.16, SZ + 0.432), zone='glow_orange')
b.handle((SX - 0.08, Y0 + 0.25, SZ + 0.43), (SX + 0.08, Y0 + 0.25, SZ + 0.43), out=0.04)
b.tube([(SX + 0.3, Y0 + 0.42, SZ - 0.3), (SX + 0.3, 2.2, SZ - 0.3)], 0.06, zone='iron', sides=8)
b.cyl(0.09, 0.1, at=(SX + 0.3, 2.24, SZ - 0.3), zone='soot', sides=8)
m.anchor('smoke', (SX + 0.3, 2.3, SZ - 0.3))
SY0 = Y0 + 0.42
b.lathe([(0, SY0 + 0.04), (0.3, SY0 + 0.06), (0.42, SY0 + 0.2), (0.44, SY0 + 0.78), (0.4, SY0 + 0.86), (0.2, SY0 + 0.92), (0, SY0 + 0.93)],
        at=(SX, 0, SZ), zone='sheet_galv', sides=16, zones=['steel_dark', 'steel_dark', 'sheet_galv', 'steel', 'steel', 'steel'])
b.cyl(0.455, 0.05, at=(SX, SY0 + 0.78, SZ), zone='steel_dark', sides=16)
for k in range(12):
    a = TAU * k / 12
    b.bolt((SX + math.cos(a) * 0.43, SY0 + 0.805, SZ + math.sin(a) * 0.43), (0, 1, 0), 0.016)
b.cyl(0.46, 0.04, at=(SX, SY0 + 0.4, SZ), zone='steel_dark', sides=16)                    # jacket band
gauge(m, b, (SX + 0.2, SY0 + 0.92, SZ + 0.25), normal=(0, 1, 0.4), r=0.045, needle=0.8)
deco(m, b, 'hazard', (SX, SY0 + 0.25, SZ + 0.425), size=(0.5, 0.06))
# gearmotor on a bridge across the lid, the coupling (part1)
b.box((0.6, 0.05, 0.14), at=(SX, SY0 + 0.98, SZ), zone='paint_dark', bevel=0.006)
b.cyl(0.11, 0.3, at=(SX, SY0 + 1.3, SZ), zone='paint_blue', sides=10)
b.box((0.18, 0.12, 0.2), at=(SX, SY0 + 1.1, SZ), zone='paint_blue', bevel=0.012)
b.cyl(0.115, 0.03, at=(SX, SY0 + 1.46, SZ), zone='steel_dark', sides=10)
cp = m.part('part1', pivot=(SX, SY0 + 1.0, SZ))
cp.cyl(0.07, 0.06, at=(SX, SY0 + 1.02, SZ), zone='steel', sides=8)
cp.box((0.16, 0.03, 0.03), at=(SX, SY0 + 1.02, SZ), zone='paint_red')
# ---- the vapour line from the column head over to the condenser on the right, then down to the receiver
KX, KY, KZ = 0.95, 1.95, -0.2
pipe(b, [(CX, 3.42, CZ), (CX, 3.55, CZ), (KX - 0.55, 3.55, CZ), (KX - 0.55, KY, CZ), (KX - 0.55, KY, KZ - 0.5)], r=0.055, zone='steel')
pipe(b, [(SX, SY0 + 0.93, SZ), (SX, SY0 + 1.0, SZ - 0.5), (CX + 0.2, SY0 + 1.0, CZ + 0.2)], r=0.045, zone='steel', flanges=False)
b.cyl(0.16, 1.1, at=(KX - 0.55 + 0.0, KY, KZ + 0.05), rot=AZ, zone='sheet_galv', sides=12)
for z in (KZ - 0.5, KZ + 0.6):
    b.cyl(0.18, 0.05, at=(KX - 0.55, KY, z), rot=AZ, zone='steel_dark', sides=12)
for z in (KZ - 0.3, KZ + 0.4):
    b.prism([(-0.2, 0), (0.2, 0), (0.14, 0.18), (-0.14, 0.18)], 0.06, at=(KX - 0.55, KY - 0.33, z), zone='paint_dark')
    b.square_tube((KX - 0.55, Y0, z), (KX - 0.55, KY - 0.33, z), 0.08, zone='paint_dark', up=(1, 0, 0))
    b.box((0.14, 0.015, 0.14), at=(KX - 0.55, Y0 + 0.008, z), zone='steel_dark')
pipe(b, [(KX - 0.55, KY - 0.1, KZ + 0.62), (KX - 0.55, 1.2, KZ + 0.62), (KX - 0.1, 1.2, KZ + 0.62)], r=0.035, zone='copper')
# cooling water in and out of the condenser jacket
pipe(b, [(KX - 0.4, KY + 0.12, KZ - 0.3), (KX - 0.1, KY + 0.12, KZ - 0.3), (KX - 0.1, Y0 + 0.4, KZ - 0.3)], r=0.03, zone='paint_teal')
# ---- the receiver at the front right: a horizontal drum on saddles, a sight glass, a drain valve
RX, RY, RZ = 0.95, 0.75, 0.55
b.cyl(0.26, 0.7, at=(RX, RY, RZ), rot=AZ, zone='sheet_galv', sides=12)
for z in (RZ - 0.36, RZ + 0.36):
    b.lathe([(0.26, 0), (0.22, 0.08), (0.0, 0.11)], at=(RX, RY, z), rot=(PI / 2 if z > RZ else -PI / 2, 0, 0), zone='sheet_galv', sides=12)
for z in (RZ - 0.22, RZ + 0.22):
    b.prism([(-0.24, 0), (0.24, 0), (0.2, 0.36), (-0.2, 0.36)], 0.06, at=(RX, Y0, z), zone='paint_dark')
b.box((0.04, 0.3, 0.06), at=(RX + 0.27, RY, RZ), zone='steel_dark')
b.box((0.02, 0.22, 0.04), at=(RX + 0.285, RY, RZ), zone='fluid_amber')
hand_wheel(b, (RX, RY - 0.3, RZ + 0.4), normal=(0, 0, 1), r=0.07, zone='paint_red', stem=0.05)
stencil(m, b, 'RX', (RX + 0.24, RY + 0.12, RZ), (1, 0.3, 0), size=(0.3, 0.2), fg=0x1e232c)
# ---- the feed and product tanks at the back right, their pump (part0 coupling)
tank(b, (0.15, Y0, -1.0), 0.32, 1.3, zone='sheet_teal', bands=2, legs=0)
tank(b, (0.95, Y0, -1.0), 0.3, 1.05, zone='sheet_olive', bands=2, legs=0)
for x, zn in ((0.15, 'fluid_teal'), (0.95, 'fluid_amber')):
    b.box((0.05, 0.8, 0.05), at=(x, Y0 + 0.62, -1.0 + 0.33), zone='steel_dark')
    b.box((0.03, 0.66, 0.02), at=(x, Y0 + 0.62, -1.0 + 0.36), zone=zn)
stencil(m, b, 'H2O', (0.15, Y0 + 1.1, -1.0 + 0.325), (0, 0, 1), size=(0.42, 0.18), fg=0xe8e2cc)
stencil(m, b, 'OIL', (0.95, Y0 + 0.9, -1.0 + 0.305), (0, 0, 1), size=(0.42, 0.18), fg=0xe8e2cc)
PX, PZ = 0.55, -0.45
b.box((0.5, 0.06, 0.3), at=(PX, Y0 + 0.03, PZ), zone='paint_dark', bevel=0.006)
b.cyl(0.13, 0.12, at=(PX - 0.12, Y0 + 0.2, PZ), rot=AZ, zone='paint_red', sides=10)      # volute
b.cyl(0.1, 0.24, at=(PX + 0.12, Y0 + 0.2, PZ), rot=AX, zone='paint_blue', sides=10)       # motor (axle along x?)
pc = m.part('part0', pivot=(PX - 0.12, Y0 + 0.2, PZ + 0.1))
pc.cyl(0.06, 0.06, at=(PX - 0.12, Y0 + 0.2, PZ + 0.1), rot=AZ, zone='steel', sides=8)
pc.box((0.03, 0.1, 0.03), at=(PX - 0.12, Y0 + 0.2, PZ + 0.13), zone='paint_red')
pipe(b, [(0.15, Y0 + 0.25, -0.68), (0.15, Y0 + 0.2, -0.45), (PX - 0.25, Y0 + 0.2, PZ)], r=0.035, zone='steel', flanges=False)
pipe(b, [(PX - 0.12, Y0 + 0.33, PZ), (PX - 0.12, SY0 + 0.6, PZ), (SX + 0.3, SY0 + 0.6, SZ - 0.25)], r=0.035, zone='steel')
pipe(b, [(0.95, Y0 + 0.2, -0.7), (0.95, Y0 + 0.2, 0.05), (RX, Y0 + 0.3, RZ - 0.2)], r=0.03, zone='steel', flanges=False)
# ---- the valve manifold at the front left: a header with three valves and gauges on a panel (the work station)
MX, MZ = -1.05, 0.7
b.box((0.06, 1.3, 0.06), at=(MX - 0.25, Y0 + 0.65, MZ - 0.3), zone='paint_dark', bevel=0.006)
b.box((0.06, 1.3, 0.06), at=(MX - 0.25, Y0 + 0.65, MZ + 0.3), zone='paint_dark', bevel=0.006)
b.box((0.04, 0.5, 0.74), at=(MX - 0.25, Y0 + 1.15, MZ), zone='paint_olive', bevel=0.01)
for k, nd in enumerate((0.5, 1.1, 1.8)):
    gauge(m, b, (MX - 0.228, Y0 + 1.26, MZ - 0.24 + k * 0.24), normal=(1, 0, 0), r=0.05, needle=nd)
plate(m, b, 'FEED', (MX - 0.228, Y0 + 1.04, MZ), (1, 0, 0), size=(0.62, 0.18))
b.cyl(0.05, 0.8, at=(MX - 0.12, Y0 + 0.7, MZ), rot=AZ, zone='paint_red', sides=8)
for k in range(3):
    z = MZ - 0.25 + k * 0.25
    b.box((0.1, 0.14, 0.1), at=(MX - 0.12, Y0 + 0.8, z), zone='steel_dark', bevel=0.01)
    hand_wheel(b, (MX - 0.12, Y0 + 0.87, z), normal=(0, 1, 0), r=0.08, zone='paint_red' if k != 1 else 'paint_yellow', stem=0.05)
pipe(b, [(MX - 0.12, Y0 + 0.7, MZ - 0.4), (MX - 0.12, Y0 + 0.7, CZ + 0.6), (CX - 0.05, Y0 + 0.7, CZ + 0.32)], r=0.04, zone='paint_red', flanges=False)
work_station(m, b, (MX + 0.05, MZ), (0, 1), w=0.4, d=0.4, y=Y0)
# ---- the intakes at the back and the output chute
intake(m, b, -0.2, 0.85, 3.0, name='in0')
flange(b, (0.55, 0.6, -1.48), 'z', 0.06)
pipe(b, [(0.55, 0.6, -1.46), (0.55, 0.6, -1.3), (0.15, 0.4, -1.3)], r=0.04, zone='paint_teal', flanges=False)
m.anchor('in1', (0.55, 0.6, -1.5))
chute(m, b, 0.2, 0.45, 3.0)
b.box((0.5, 0.3, 0.3), at=(0.2, 0.45, 1.08), zone='paint_olive', bevel=0.015)       # product drop box over the chute
status_lamp(m, b, (CX + 0.4, PY + 0.95, CZ + 0.4), post=0.06)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
D.pad_dress(m, b, 3, 3, number='R1', ext=[(-1.32, -1.32), (1.32, -1.32), (-1.32, 1.32), (1.32, 1.32)])
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=6, seed=4, top=0, size=(0.18, 0.34))  # V9 4.2: scrap patches stitch-welded over its old damage
m.export()
