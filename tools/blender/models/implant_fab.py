"""The Implant Fab (factory building 'implant_fab', 4 x 4 cells): a clean room for the cortex lattices, mind crowns and
cy_* parts. An aluminium-framed enclosure of glass panels over a sealed white floor, a glazed roof (skylights between
the filter units) so the RTS camera sees in; three fan filter units on the roof spin their fans ('part1', about y).
Inside: the micro-lathe on a granite block ('part0', its chuck spinning about x), the potting oven (a glowing window),
a glove box against the right wall whose glove ports are worked from outside (the beast's work station, 'work'), a
manipulator arm over the assembly table ('part2', yawing), parts trays with finished implants, a microscope. An
airlock vestibule with an air shower at the front; the pass-through hatch at the back ('in0') and the output hatch
by the airlock ('out'). Outside: the chiller with its fan, gas bottles in a rack, ducts and cable trays.
'lamp' is the status lens over the airlock.
"""
import math

from lib import Model, PI, TAU
import tex
from _factory import (pad, status_lamp, weld, gauge, hand_wheel, pipe, flange, rail, gusset, stencil, deco, plate,
                      work_station, AX, AZ)

MODELS = ['implant_fab']
m = Model('implant_fab', density=32, max_atlas=512, notes='implant fab; part0 = lathe chuck (spin x), part1/3/4 = roof fans (spin y), part2 = manipulator (yaw)')
b = m.body
import _detail as DT
DT.recolor(m, {'sheet_cream': 'sheet_teal_hero', 'paint_dark': 'enamel_magenta'})
pad(b, 4, 4)
Y0 = 0.18
W, D, H = 3.3, 2.9, 2.5        # enclosure (x, z, wall height); front at z = D/2 - 0.2
CZ = -0.2                      # enclosure centre z
ZF, ZB = CZ + D / 2, CZ - D / 2
FR = 'alu'
# ---- the sealed floor and the base kerb
b.box((W, 0.06, D), at=(0, Y0 + 0.03, CZ), zone='vinyl', bevel=0.006)
b.box((W + 0.08, 0.12, 0.06), at=(0, Y0 + 0.06, ZB), zone='paint_dark', bevel=0.006)
# ---- the frame: corner and mid posts of square alu tube, top rails, the glass panels between them
posts_x = [-W / 2, -W / 6, W / 6, W / 2]
posts_z = [ZB, ZB + D / 3, ZB + 2 * D / 3, ZF]
for x in posts_x:
    for z in (ZB, ZF):
        b.square_tube((x, Y0 + 0.06, z), (x, Y0 + H, z), 0.07, zone=FR, up=(1, 0, 0))
for z in posts_z[1:-1]:
    for x in (-W / 2, W / 2):
        b.square_tube((x, Y0 + 0.06, z), (x, Y0 + H, z), 0.07, zone=FR, up=(1, 0, 0))
b.frame([(-W / 2, Y0 + H, ZB), (W / 2, Y0 + H, ZB), (W / 2, Y0 + H, ZF), (-W / 2, Y0 + H, ZF)], s=0.08, zone=FR, up=(0, 1, 0))
b.frame([(-W / 2, Y0 + 0.4, ZB), (W / 2, Y0 + 0.4, ZB), (W / 2, Y0 + 0.4, ZF), (-W / 2, Y0 + 0.4, ZF)], s=0.05, zone=FR, up=(0, 1, 0))
# glass: the walls (left, back, front left; the right wall carries the glove box and the airlock is at the front right)
GH = H - 0.42
def glass(x0, z0, x1, z1):
    b.box((max(0.01, abs(x1 - x0)), GH - 0.04, max(0.01, abs(z1 - z0))), at=((x0 + x1) / 2, Y0 + 0.42 + GH / 2, (z0 + z1) / 2), zone='glass')
for i in range(3):
    glass(posts_x[i] + 0.04, ZB, posts_x[i + 1] - 0.04, ZB)
    glass(-W / 2, posts_z[i] + 0.04, -W / 2, posts_z[i + 1] - 0.04)
    glass(W / 2, posts_z[i] + 0.04, W / 2, posts_z[i + 1] - 0.04)
glass(posts_x[0] + 0.04, ZF, posts_x[1] - 0.04, ZF)
glass(posts_x[1] + 0.04, ZF, posts_x[2] - 0.04, ZF)
# kick panels under the glass
for (x0, z0, x1, z1) in ((-W / 2, ZB, W / 2, ZB), (-W / 2, ZB, -W / 2, ZF), (W / 2, ZB, W / 2, ZF), (-W / 2, ZF, W / 6, ZF)):
    b.box((max(0.03, abs(x1 - x0)), 0.32, max(0.03, abs(z1 - z0))), at=((x0 + x1) / 2, Y0 + 0.22, (z0 + z1) / 2), zone='sheet_cream')
stencil(m, b, 'CLEAN', (-W / 2 - 0.016, Y0 + 0.22, CZ), (-1, 0, 0), size=(0.9, 0.24), fg=0x1e232c, up=(0, 1, 0))
deco(m, b, 'band', (0, Y0 + 0.08, ZF + 0.016), size=(W, 0.06), fg=0x3a7a8c)
# ---- the roof: alu purlins, skylights, three fan filter units (their fans part1)
for z in (ZB + 0.5, CZ, ZF - 0.5):
    b.box((W, 0.06, 0.06), at=(0, Y0 + H + 0.06, z), zone=FR, bevel=0.006)
for k in range(2):
    zc = (ZB + 0.5 + CZ) / 2 if k == 0 else (CZ + ZF - 0.5) / 2
    b.box((W - 0.1, 0.02, 0.9), at=(0, Y0 + H + 0.05, zc), zone='glass')
for i, x in enumerate((-1.05, 0.0, 1.05)):
    z = ZB + 0.28
    b.box((0.72, 0.22, 0.56), at=(x, Y0 + H + 0.14, z), zone='paint_white', bevel=0.015)
    b.cyl(0.24, 0.06, at=(x, Y0 + H + 0.28, z), zone='steel_dark', sides=14)
    b.grille(0.5, 0.18, at=(x, Y0 + H + 0.14, z + 0.285))
    deco(m, b, 'stencil', (x - 0.22, Y0 + H + 0.251, z + 0.2), (0, 1, 0), up=(0, 0, -1), size=(0.26, 0.2), text='F%d' % (i + 1), fg=0x1e232c)
# the fans: each unit's impeller is its own node (part1, part3, part4), spun about +y through its hub
FZ = ZB + 0.28
for name, FX in (('part1', 0.0), ('part3', -1.05), ('part4', 1.05)):
    fn = m.part(name, pivot=(FX, Y0 + H + 0.3, FZ))
    for k in range(5):
        a = TAU * k / 5
        fn.box((0.2, 0.012, 0.07), at=(FX + math.cos(a) * 0.11, Y0 + H + 0.32, FZ + math.sin(a) * 0.11), rot=(0.4, -a, 0), zone='steel')
    fn.cyl(0.05, 0.04, at=(FX, Y0 + H + 0.33, FZ), zone='paint_red', sides=8)
# ---- inside: the micro-lathe on its granite block (chuck = part0), the potting oven, the assembly table and arm
LX, LZ = -0.85, ZB + 0.55
b.box((1.0, 0.75, 0.5), at=(LX, Y0 + 0.06 + 0.375, LZ), zone='paint_white', bevel=0.02)
b.box((0.9, 0.12, 0.44), at=(LX, Y0 + 0.87, LZ), zone=dict(tex.ZONES['concrete'], ramp=tex.ramp('basalt'), base=2.6, dens=1.0), bevel=0.012)
b.box((0.22, 0.24, 0.3), at=(LX - 0.3, Y0 + 1.05, LZ), zone='paint_white', bevel=0.015)       # headstock
b.box((0.14, 0.14, 0.18), at=(LX + 0.28, Y0 + 1.0, LZ), zone='paint_white', bevel=0.012)      # tailstock
b.box((0.6, 0.03, 0.06), at=(LX, Y0 + 0.945, LZ + 0.12), zone='chrome')
b.box((0.12, 0.08, 0.12), at=(LX + 0.06, Y0 + 0.99, LZ + 0.08), zone='steel_dark', bevel=0.006)  # tool post
ch = m.part('part0', pivot=(LX - 0.16, Y0 + 1.05, LZ))
ch.cyl(0.07, 0.06, at=(LX - 0.16, Y0 + 1.05, LZ), rot=AX, zone='steel', sides=10)
for k in range(3):
    a = TAU * k / 3
    ch.box((0.03, 0.03, 0.03), at=(LX - 0.12, Y0 + 1.05 + math.sin(a) * 0.05, LZ + math.cos(a) * 0.05), zone='steel_dark')
ch.cyl(0.012, 0.22, at=(LX + 0.0, Y0 + 1.05, LZ), rot=AX, zone='brass', sides=6)
b.box((0.3, 0.2, 0.02), at=(LX - 0.1, Y0 + 1.35, LZ - 0.2), zone='display')
b.box((0.34, 0.24, 0.03), at=(LX - 0.1, Y0 + 1.35, LZ - 0.215), zone='paint_white', bevel=0.006)
b.tube([(LX - 0.1, Y0 + 1.22, LZ - 0.22), (LX - 0.1, Y0 + 1.0, LZ - 0.22)], 0.015, zone='alu', sides=5)
# the potting oven: a cabinet with a lit window and a temperature readout
OX, OZ = 0.35, ZB + 0.4
ov = b.box((0.7, 1.2, 0.55), at=(OX, Y0 + 0.06 + 0.6, OZ), zone='paint_white', bevel=0.02)
b.box((0.4, 0.3, 0.02), at=(OX - 0.05, Y0 + 0.82, OZ + 0.28), zone='steel_dark', bevel=0.006)
b.box((0.34, 0.24, 0.01), at=(OX - 0.05, Y0 + 0.82, OZ + 0.292), zone='glow_amber')
b.handle((OX + 0.22, Y0 + 0.7, OZ + 0.28), (OX + 0.22, Y0 + 0.95, OZ + 0.28), out=0.04)
b.box((0.12, 0.05, 0.01), at=(OX + 0.2, Y0 + 1.12, OZ + 0.28), zone='display')
for k in range(3):
    b.led((OX - 0.2 + k * 0.06, Y0 + 1.12, OZ + 0.28), 0.02, ('green', 'amber', 'red')[k])
stencil(m, b, 'OVEN', (OX - 0.05, Y0 + 1.1, OZ + 0.277), (0, 0, 1), size=(0.52, 0.18), fg=0x1e232c)
# the assembly table in the middle: stainless top, trays of parts, a microscope; the manipulator arm (part2) over it
TX, TZ = -0.35, CZ + 0.45
b.box((1.2, 0.05, 0.6), at=(TX, Y0 + 0.88, TZ), zone='chrome', bevel=0.006)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.square_tube((TX + sx * 0.55, Y0 + 0.06, TZ + sz * 0.25), (TX + sx * 0.55, Y0 + 0.86, TZ + sz * 0.25), 0.04, zone='alu', up=(1, 0, 0))
for k in range(3):
    tr = b.box((0.24, 0.03, 0.18), at=(TX - 0.4 + k * 0.28, Y0 + 0.92, TZ + 0.12), zone='plastic_blue', bevel=0.004)
    for j in range(3):
        b.box((0.05, 0.02, 0.04), at=(TX - 0.47 + k * 0.28 + j * 0.07, Y0 + 0.945, TZ + 0.12), zone=('copper', 'paint_green', 'brass')[k], bevel=0.004)
b.box((0.16, 0.03, 0.16), at=(TX + 0.4, Y0 + 0.92, TZ - 0.1), zone='paint_white', bevel=0.004)  # microscope
b.cyl(0.02, 0.3, at=(TX + 0.4, Y0 + 1.06, TZ - 0.15), zone='paint_white', sides=6)
b.cyl(0.035, 0.18, at=(TX + 0.4, Y0 + 1.16, TZ - 0.08), rot=(0.6, 0, 0), zone='paint_dark', sides=8)
# a cortex lattice on the table (a little glowing chip)
b.box((0.1, 0.012, 0.1), at=(TX + 0.05, Y0 + 0.912, TZ - 0.1), zone='paint_green', bevel=0.002)
b.box((0.05, 0.01, 0.05), at=(TX + 0.05, Y0 + 0.922, TZ - 0.1), zone='glow_teal')
AXX, AZZ = TX - 0.5, TZ - 0.4
b.cyl(0.1, 0.9, at=(AXX, Y0 + 0.51, AZZ), zone='paint_white', sides=10)
arm = m.part('part2', pivot=(AXX, Y0 + 0.96, AZZ))
arm.cyl(0.09, 0.08, at=(AXX, Y0 + 1.0, AZZ), zone='paint_teal', sides=10)
arm.box((0.08, 0.06, 0.48), at=(AXX, Y0 + 1.06, AZZ + 0.22), zone='paint_white', bevel=0.01)
arm.cyl(0.04, 0.1, at=(AXX, Y0 + 1.06, AZZ + 0.46), zone='paint_teal', sides=8)
arm.box((0.06, 0.05, 0.3), at=(AXX, Y0 + 1.06, AZZ + 0.6), rot=(0.0, 0, 0), zone='paint_white', bevel=0.008)
arm.cyl(0.012, 0.16, at=(AXX, Y0 + 0.97, AZZ + 0.74), zone='chrome', sides=6)
arm.box((0.03, 0.04, 0.02), at=(AXX, Y0 + 0.88, AZZ + 0.74), zone='steel_dark')
# ---- the glove box against the right wall, glove ports through the glass (the work station is outside them)
GX, GZ = W / 2 - 0.35, CZ - 0.15
gb = b.box((0.6, 0.55, 0.9), at=(GX, Y0 + 1.1, GZ), zone='glass_dark')
b.frame([(GX - 0.3, Y0 + 0.83, GZ - 0.45), (GX + 0.3, Y0 + 0.83, GZ - 0.45), (GX + 0.3, Y0 + 0.83, GZ + 0.45), (GX - 0.3, Y0 + 0.83, GZ + 0.45)], s=0.03, zone='steel', up=(0, 1, 0))
b.box((0.6, 0.78, 0.9), at=(GX, Y0 + 0.45, GZ), zone='paint_white', bevel=0.015)
for k in (-1, 1):
    b.cyl(0.075, 0.06, at=(W / 2 + 0.01, Y0 + 1.1, GZ + k * 0.2), rot=AX, zone='steel_dark', sides=10)
    b.cyl(0.06, 0.32, at=(W / 2 - 0.15, Y0 + 1.1, GZ + k * 0.2), rot=AX, zone='rubber', sides=8, r2=0.04)
b.box((0.04, 0.12, 0.6), at=(W / 2 + 0.03, Y0 + 0.86, GZ), zone='steel', bevel=0.006)   # arm rest outside
deco(m, b, 'warn', (W / 2 + 0.042, Y0 + 1.42, GZ), (1, 0, 0), size=(0.14, 0.14))
work_station(m, b, (W / 2 + 0.2, GZ), (1, 0), w=0.5, d=0.24, y=Y0)
# ---- the airlock at the front right: a vestibule box, the air shower nozzles, the sliding door, the out hatch
AX0, AX1 = W / 6, W / 2
AZ0, AZ1 = ZF, ZF + 0.42
for x in (AX0, AX1):
    b.square_tube((x, Y0 + 0.06, AZ1), (x, Y0 + 2.2, AZ1), 0.06, zone=FR, up=(1, 0, 0))
b.box((AX1 - AX0, 0.2, 0.46), at=((AX0 + AX1) / 2, Y0 + 2.3, (AZ0 + AZ1) / 2), zone='paint_white', bevel=0.012)
for x in (AX0, AX1):
    b.box((0.02, 2.1, 0.4), at=(x, Y0 + 1.11, (AZ0 + AZ1) / 2), zone='sheet_cream')
for k in range(4):
    b.cyl(0.025, 0.03, at=(AX0 + 0.03, Y0 + 0.6 + k * 0.4, (AZ0 + AZ1) / 2), rot=(0, 0, -PI / 2), zone='steel_dark', sides=6)
b.box((0.6, 1.9, 0.04), at=((AX0 + AX1) / 2 - 0.22, Y0 + 1.0, AZ1), zone='glass_dark')
b.box((0.62, 0.06, 0.06), at=((AX0 + AX1) / 2 - 0.22, Y0 + 1.98, AZ1 + 0.03), zone='alu')
b.handle(((AX0 + AX1) / 2 + 0.04, Y0 + 0.9, AZ1 + 0.02), ((AX0 + AX1) / 2 + 0.04, Y0 + 1.2, AZ1 + 0.02), out=0.04)
b.box((0.5, 0.06, 0.03), at=((AX0 + AX1) / 2, Y0 + 2.2, AZ1 + 0.24), zone='hazard')
stencil(m, b, 'AIRLOCK', ((AX0 + AX1) / 2, Y0 + 2.33, AZ1 + 0.002), (0, 0, 1), size=(1.0, 0.16), fg=0x1e232c)
status_lamp(m, b, (AX1 - 0.15, Y0 + 2.55, (AZ0 + AZ1) / 2), post=0.06)
# the output hatch beside the airlock (a pass-through box with a door) and its tray
HX = W / 6 - 0.55
b.box((0.5, 0.42, 0.3), at=(HX, Y0 + 0.75, ZF + 0.12), zone='paint_white', bevel=0.015)
b.box((0.38, 0.3, 0.02), at=(HX, Y0 + 0.76, ZF + 0.275), zone='steel', bevel=0.004)
b.handle((HX - 0.1, Y0 + 0.88, ZF + 0.285), (HX + 0.1, Y0 + 0.88, ZF + 0.285), out=0.035)
b.box((0.5, 0.04, 0.3), at=(HX, Y0 + 0.52, ZF + 0.42), zone='steel_dark', bevel=0.006)
m.anchor('out', (HX, Y0 + 0.6, ZF + 0.45))
# the pass-through at the back (in0)
b.box((0.5, 0.5, 0.36), at=(-0.2, Y0 + 0.8, ZB - 0.1), zone='paint_white', bevel=0.015)
b.box((0.4, 0.36, 0.02), at=(-0.2, Y0 + 0.8, ZB - 0.29), zone='steel', bevel=0.004)
b.handle((-0.3, Y0 + 0.92, ZB - 0.3), (-0.1, Y0 + 0.92, ZB - 0.3), normal=(0, 0, -1), out=0.035)
b.box((0.5, 0.05, 0.02), at=(-0.2, Y0 + 1.08, ZB - 0.29), zone='hazard')
m.anchor('in0', (-0.2, Y0 + 0.8, ZB - 0.32))
# ---- outside: the chiller at the back left (a box with a fan grille), gas bottles in a rack, ducts
KX, KZ = -1.45, ZB - 0.2
b.box((0.6, 0.7, 0.36), at=(-1.2, Y0 + 0.35, -1.75), zone='sheet_slate', bevel=0.015)
b.grille(0.4, 0.5, at=(-1.2, Y0 + 0.4, -1.75 - 0.185), rot=(0, PI, 0))
b.cyl(0.18, 0.04, at=(-1.2, Y0 + 0.72, -1.75), zone='steel_dark', sides=12)
pipe(b, [(-1.2, Y0 + 0.6, -1.56), (-1.2, Y0 + 0.6, -1.45), (-1.2, Y0 + 1.2, ZB - 0.02)], r=0.03, zone='copper', flanges=False)
for k in range(3):
    x = 1.0 + k * 0.22
    b.cyl(0.09, 1.2, at=(x, Y0 + 0.62, -1.78), zone=('paint_blue', 'paint_blue', 'paint_green')[k], sides=10)
    b.cyl(0.04, 0.1, at=(x, Y0 + 1.27, -1.78), zone='brass', sides=6)
b.box((0.8, 0.04, 0.04), at=(1.22, Y0 + 0.9, -1.66), zone='paint_dark')
b.box((0.8, 0.04, 0.04), at=(1.22, Y0 + 0.3, -1.66), zone='paint_dark')
b.hose([(1.22, Y0 + 1.3, -1.78), (1.2, Y0 + 1.5, -1.6), (1.0, Y0 + 1.6, ZB - 0.02)], 0.012, zone='copper')
b.box((0.3, 0.3, 1.5), at=(0.7, Y0 + H + 0.2, ZF - 0.9), zone='sheet_galv', bevel=0.01)       # supply duct over the roof
b.box((0.3, 0.3, 0.3), at=(0.7, Y0 + H + 0.2, ZF - 0.15), zone='sheet_galv', bevel=0.01)
plate(m, b, 'IMPLANT FAB', (-0.6, Y0 + 0.24, ZF + 0.016), (0, 0, 1), size=(1.56, 0.22))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
DT.pad_dress(m, b, 4, 4, number='IF1', ext=[(-1.82, -1.82), (1.82, -1.82), (-1.82, 1.82), (1.82, 1.82)])
m.export()
