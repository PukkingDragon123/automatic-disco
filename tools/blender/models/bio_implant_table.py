"""The Implant Table (bio machine 'implant_table', 3 x 2 cells): a restraint cradle for a cow-sized beast lying on its
side along x (head to +x) while the pod's arm fits an implant. A steel skid frame holds a quilted surgical pad between
two padded bolsters, a drain gutter along the front. Two portal frames of square tube carry a spine I-beam overhead.
Three hinged restraint hoops (padded steel bows with leather sleeves) arch over the pad and latch on the far side with
lever catches, so whatever lies there is clamped down; a padded neck yoke stands at the head end; four leg shackles
(leather cuffs on chains) lie at the pad's corners, chained to D-rings. From the beam: an articulated surgical lamp
(enamel dome, bright lens) and a trolley carrying the implant welder on a balancer, its cable looping down. At the
head end corners: the instrument stand (tray of tools, the implant waiting in a dish) and the welding set (a gas
bottle with gauges, the transformer box with the status lens 'lamp', a cable reel). Blood on the pad and the floor.
Anchors: 'beast' where the beast lies (yaw: head to +x), 'arm' the welder's tip, 'work' where the operator stands.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, gauge, plate, weld, weld_ring, gusset, stencil, hand_wheel, lever, AX, AZ
from _bio import stain, strap, buckle, chain, post, rot_to, vial

MODELS = ['bio_implant_table']
m = Model('bio_implant_table', density=32, max_atlas=512, notes='implant table; beast = where the beast lies (head +x), arm = welder tip')
b = m.body
import _detail as D
D.recolor(m, {'paint_slate': 'enamel_teal', 'paint_red': 'enamel_magenta', 'paint_yellow': 'enamel_yellow', 'pad': 'pad_teal'})
X0, X1 = -1.44, 1.06          # the cradle along x (head end at X1)
CW = 0.62                      # half width of the skid (z)
SY = 0.1                       # skid top
# ---- the skid: C channels round the cradle, cross members, hazard-painted ends, levelling feet
for s in (-1, 1):
    b.channel((X0, SY / 2, s * CW), (X1, SY / 2, s * CW), w=0.06, h=SY, t=0.008, zone='paint_slate', up=(0, 1, 0))
for x in (X0 + 0.03, -0.5, 0.4, X1 - 0.03):
    b.box((0.06, SY, 2 * CW), at=(x, SY / 2, 0), zone='paint_slate', bevel=0.004)
for x in (X0, X1):
    deco(m, b, 'hazard', (x + (0.032 if x > 0 else -0.032), SY / 2, 0), (1 if x > 0 else -1, 0, 0), size=(1.1, 0.08))
for x in (X0 + 0.1, X1 - 0.1):
    for s in (-1, 1):
        b.foot((x, 0.0, s * (CW + 0.04)), r=0.03, h=0.012)
# the pad: a quilted mattress, two long bolsters, the drain gutter along the front
b.box((X1 - X0 - 0.1, 0.07, 2 * CW - 0.14), at=((X0 + X1) / 2, SY + 0.035, 0), zone='pad', bevel=0.02)
for s in (-1, 1):
    b.cyl(0.075, X1 - X0 - 0.16, at=((X0 + X1) / 2, SY + 0.07, s * (CW - 0.1)), rot=AX, zone='pad', sides=8)
b.channel((X0 + 0.04, SY + 0.01, CW + 0.05), (X1 - 0.04, SY + 0.01, CW + 0.05), w=0.08, h=0.04, t=0.004, zone='steel', up=(0, 1, 0))
stain(b, -0.2, 0.15, 0.32, zone='blood', seed=3, y0=SY + 0.07)
stain(b, 0.4, -0.1, 0.18, zone='blood', seed=4, y0=SY + 0.07)
stain(b, -0.6, CW + 0.28, 0.26, zone='blood', seed=5)
stain(b, 0.2, CW + 0.32, 0.14, zone='blood', seed=6)
m.anchor('beast', ((X0 + X1) / 2 + 0.05, SY + 0.07, 0))
# ---- the portal frames and the spine beam
PY = 2.45                      # the beam clears a lying Fourhand's back (~2 m)
FW = 0.95                      # the portal posts stand out at the footprint's edge
LY = PY - 2.1
for x in (-1.06, 0.86):
    for s in (-1, 1):
        b.square_tube((x, 0.0, s * FW), (x, PY, s * FW), 0.08, zone='paint_slate', bevel=0.006)
        b.box((0.2, 0.016, 0.2), at=(x, 0.008, s * FW), zone='steel_dark', bevel=0.003)
        b.bolts([(x + dx, 0.016, s * FW + dz) for dx in (-0.07, 0.07) for dz in (-0.07, 0.07)], (0, 1, 0), 0.016)
        gusset(b, (x, PY - 0.04, s * (FW - 0.04)), 0.16, rot=(0, -PI / 2 if s > 0 else PI / 2, PI), zone='paint_slate')
    b.square_tube((x, PY, -(FW + 0.04)), (x, PY, FW + 0.04), 0.08, zone='paint_slate', bevel=0.006)
b.ibeam((-1.2, PY + 0.11, 0), (1.0, PY + 0.11, 0), w=0.1, h=0.14, t=0.01, zone='paint_slate')
stencil(m, b, 'IMPLANT', (-0.1, PY + 0.11, 0.051), (0, 0, 1), size=(0.7, 0.1), fg=0xe8e2cc)
deco(m, b, 'hazard', (-0.92, PY + 0.11, 0.052), (0, 0, 1), size=(0.36, 0.1))
deco(m, b, 'hazard', (0.72, PY + 0.11, 0.052), (0, 0, 1), size=(0.36, 0.1))
# ---- the restraint hoops: padded steel bows hinged on the back side, latched on the front
HR, HH = 0.88, 2.12            # big bows: they arch over a lying beast's back and flanks (a Fourhand is ~1.8 m wide)
for k, x in enumerate((-0.82, -0.12, 0.56)):
    bow = [(x, SY + 0.08, -HR)] + [(x, SY + 0.08 + math.sin(t) * (HH - SY - 0.08), -math.cos(t) * HR) for t in [PI * j / 10 for j in range(1, 10)]] + [(x, SY + 0.08, HR)]
    b.tube(bow, 0.034, zone='steel', sides=6)
    # outriggers: the bows foot out past the skid on channel arms
    for s in (-1, 1):
        b.channel((x, SY / 2, s * (CW - 0.03)), (x, SY / 2, s * (HR + 0.07)), w=0.07, h=SY, t=0.008, zone='paint_slate', up=(0, 1, 0))
    sleeve = bow[2:-2]
    b.sweep([(-0.045, -0.05), (0.045, -0.05), (0.05, 0.0), (0.045, 0.05), (-0.045, 0.05), (-0.05, 0.0)], sleeve, zone='leather', up=(1, 0, 0))
    for p in (sleeve[1], sleeve[len(sleeve) // 2], sleeve[-2]):
        b.box((0.11, 0.012, 0.03), at=(x, p[1] + 0.05, p[2]), rot=(math.atan2(p[2], p[1] - SY), 0, 0), zone='steel_dark')
    # the hinge (back), the latch and its lever (front)
    b.cyl(0.045, 0.1, at=(x, SY + 0.08, -HR), rot=AX, zone='steel_dark', sides=8)
    b.box((0.12, 0.1, 0.05), at=(x, SY + 0.03, -HR), zone='steel_dark', bevel=0.006)
    b.bolt((x + 0.065, SY + 0.08, -HR), (1, 0, 0), 0.02)
    b.box((0.12, 0.12, 0.06), at=(x, SY + 0.06, HR + 0.01), zone='paint_red', bevel=0.008)
    lever(b, (x + 0.07, SY + 0.1, HR + 0.05), length=0.26, tilt=0.5, axis='x', zone='steel', grip='rubber')
    # a leather tie-down under each hoop, buckled
    strap(b, [(x + 0.1, SY + 0.12, -HR + 0.05), (x + 0.1, 1.45, -0.6), (x + 0.1, 1.78, 0.0), (x + 0.1, 1.45, 0.6), (x + 0.1, SY + 0.12, HR - 0.05)], w=0.07, t=0.008, zone='leather', across=(1, 0, 0))
    buckle(b, (x + 0.1, 1.5, 0.58), normal=(0, 0.6, 0.8), up=(0, -0.8, 0.6), w=0.09, h=0.06)
# ---- the neck yoke at the head end: two padded uprights, a pivot, a top bar, a chin rest
YX = X1 - 0.06
for s in (-1, 1):
    b.square_tube((YX, SY, s * 0.2), (YX, 1.22, s * 0.2), 0.06, zone='paint_slate')
    b.cyl(0.05, 0.5, at=(YX, 0.62, s * 0.17), zone='leather', sides=6)
    b.cyl(0.04, 0.1, at=(YX, SY + 0.03, s * 0.2), rot=AX, zone='steel_dark', sides=8)
b.square_tube((YX, 1.22, -0.3), (YX, 1.22, 0.3), 0.06, zone='paint_slate')
b.box((0.14, 0.06, 0.26), at=(YX - 0.05, 0.3, 0), zone='leather', bevel=0.02)
hand_wheel(b, (YX + 0.04, 1.22, 0.0), normal=(1, 0, 0), r=0.07, zone='paint_red', stem=0.05)
# ---- the leg shackles: D-rings at the corners, chains, leather cuffs lying on the pad
for (dx, dz) in ((X0 + 0.25, -CW + 0.12), (X0 + 0.25, CW - 0.12), (0.62, -CW + 0.12), (0.62, CW - 0.12)):
    s = 1 if dz > 0 else -1
    rx, rz = dx, s * (CW + 0.02)
    b.box((0.08, 0.02, 0.05), at=(rx, SY + 0.01, rz), zone='steel_dark')
    ring = [(rx + math.cos(TAU * i / 8) * 0.03, SY + 0.04 + math.sin(TAU * i / 8) * 0.03, rz) for i in range(8)]
    b.tube(ring, 0.007, zone='steel', sides=4, closed=True, caps=False)
    cx, cz = dx + (0.18 if dx < 0 else -0.18), s * (CW - 0.28)
    chain(b, (rx, SY + 0.05, rz - s * 0.02), (cx, SY + 0.1, cz), link=0.05, r=0.006)
    b.cyl(0.06, 0.08, at=(cx, SY + 0.11, cz), rot=AX, zone='leather', sides=8)
    b.cyl(0.064, 0.02, at=(cx, SY + 0.11, cz), rot=AX, zone='steel', sides=8)
# ---- the surgical lamp: a drop rod from the beam, a knuckle, a jointed arm, the enamel dome and its lens
LX0 = 0.35
b.cyl(0.03, 0.26, at=(LX0, PY - 0.06, 0), zone='steel_dark', sides=8)
b.cyl(0.045, 0.06, at=(LX0, PY - 0.2, 0), zone='steel_dark', sides=8)
b.tube([(LX0, PY - 0.2, 0), (LX0 + 0.1, PY - 0.25, 0.35), (LX0 + 0.05, 1.7 + LY, 0.42)], 0.022, zone='paint_slate', sides=6)
b.cyl(0.035, 0.05, at=(LX0 + 0.1, PY - 0.25, 0.35), rot=AX, zone='steel_dark', sides=8)
b.lathe([(r, y + LY) for r, y in [(0, 1.69), (0.05, 1.68), (0.19, 1.6), (0.235, 1.545), (0.24, 1.55), (0.2, 1.62), (0.06, 1.72), (0.0, 1.72)]], at=(LX0 + 0.05, 0, 0.42), zone='enamel', sides=14,
        zones=['chrome', 'chrome', 'chrome', 'steel_dark', 'enamel', 'enamel', 'enamel'])
b.cyl(0.17, 0.01, at=(LX0 + 0.05, 1.6 + LY, 0.42), zone='glow_white', sides=14)
b.handle((LX0 - 0.15, 1.56 + LY, 0.42), (LX0 - 0.25, 1.52 + LY, 0.42), r=0.01, out=0.03, normal=(0, -1, 0))
# ---- the welder trolley on the beam (wheels on the lower flange), balancer, cable loop, the gun
WX = -0.45
for s in (-1, 1):
    b.cyl(0.03, 0.02, at=(WX + s * 0.06, PY + 0.06, 0.07), rot=AZ, zone='steel_dark', sides=8)
    b.cyl(0.03, 0.02, at=(WX + s * 0.06, PY + 0.06, -0.07), rot=AZ, zone='steel_dark', sides=8)
b.box((0.2, 0.04, 0.2), at=(WX, PY + 0.01, 0), zone='paint_yellow', bevel=0.006)
b.cyl(0.06, 0.14, at=(WX, PY - 0.1, 0), zone='paint_yellow', sides=10)
b.cyl(0.004, 0.5, at=(WX, PY - 0.42, 0), zone='steel', sides=3)
GY = PY - 0.72
b.box((0.06, 0.08, 0.24), at=(WX, GY, 0.05), zone='paint_dark', bevel=0.012)
b.box((0.05, 0.14, 0.05), at=(WX, GY - 0.1, -0.03), rot=(-0.3, 0, 0), zone='rubber', bevel=0.01)
b.cyl(0.02, 0.18, at=(WX, GY - 0.04, 0.25), rot=(PI / 2 + 0.6, 0, 0), zone='copper', sides=8)
b.cyl(0.008, 0.06, at=(WX, GY - 0.12, 0.34), rot=(PI / 2 + 0.6, 0, 0), zone='chrome', sides=5)
m.anchor('arm', (WX, GY - 0.15, 0.36))
b.hose([(WX, GY - 0.1, 0.02), (WX - 0.15, GY - 0.35, 0.2), (WX + 0.4, GY - 0.25, CW + 0.3), (1.1, 0.9, CW + 0.25), (1.26, 0.75, 0.75)], 0.014, zone='cable_black')
# ---- the instrument stand at the head end, back corner
IX, IZ = 1.28, -0.72
b.cyl(0.18, 0.03, at=(IX, 0.04, IZ), zone='iron', sides=5)
b.cyl(0.02, 0.9, at=(IX, 0.5, IZ), zone='steel', sides=6)
b.box((0.36, 0.025, 0.28), at=(IX, 0.95, IZ), zone='steel', bevel=0.004)
for s in (-1, 1):
    b.box((0.36, 0.03, 0.008), at=(IX, 0.975, IZ + s * 0.14), zone='steel')
for k in range(4):
    b.box((0.012, 0.008, 0.16), at=(IX - 0.13 + k * 0.035, 0.97, IZ - 0.04), rot=(0, 0.08 * k, 0), zone='chrome')
b.lathe([(0, 0.965), (0.06, 0.965), (0.075, 0.99), (0.07, 0.99), (0.055, 0.97), (0, 0.97)], at=(IX + 0.08, 0, IZ + 0.04), zone='steel', sides=10)
b.box((0.06, 0.03, 0.05), at=(IX + 0.08, 0.985, IZ + 0.04), zone='steel_dark', bevel=0.006)
b.cyl(0.012, 0.012, at=(IX + 0.08, 1.006, IZ + 0.04), zone='glow_teal', sides=6)
vial(b, (IX - 0.12, 0.965, IZ + 0.08), r=0.016, h=0.08, fluid='vial_amber', fill=0.6, cap='rubber', sides=6)
# ---- the welding set at the head end, front corner: transformer box on wheels, gas bottle, gauges, reel
WSX, WSZ = 1.24, 0.74
b.box((0.36, 0.42, 0.3), at=(WSX, 0.31, WSZ), zone='paint_yellow', bevel=0.015)
b.grille(0.22, 0.16, (WSX, 0.32, WSZ + 0.152), zone='steel_dark')
b.knob((WSX - 0.1, 0.47, WSZ + 0.15), r=0.025, normal=(0, 0, 1))
gauge(m, b, (WSX + 0.08, 0.46, WSZ + 0.15), normal=(0, 0, 1), r=0.035, needle=1.4, zone='steel')
for s in (-1, 1):
    b.cyl(0.06, 0.04, at=(WSX + s * 0.17, 0.06, WSZ - 0.08), rot=AX, zone='rubber', sides=8)
b.box((0.1, 0.03, 0.06), at=(WSX, 0.08, WSZ + 0.14), zone='steel_dark')
lamp = m.part('lamp', pivot=(WSX + 0.1, 0.38, WSZ + 0.155))
lamp.cyl(0.02, 0.02, at=(WSX + 0.1, 0.38, WSZ + 0.155), rot=AZ, zone='glow_white', sides=8)
b.cyl(0.11, 0.9, at=(WSX - 0.02, 0.97, WSZ - 0.08), zone='enamel_green', sides=10)
b.lathe([(0.11, 1.42), (0.07, 1.5), (0.03, 1.52), (0.0, 1.52)], at=(WSX - 0.02, 0, WSZ - 0.08), zone='enamel_green', sides=10)
b.cyl(0.025, 0.06, at=(WSX - 0.02, 1.55, WSZ - 0.08), zone='brass', sides=6)
gauge(m, b, (WSX + 0.03, 1.58, WSZ - 0.08), normal=(0, 0.3, 1), r=0.03, needle=0.8, zone='brass')
gauge(m, b, (WSX - 0.07, 1.58, WSZ - 0.08), normal=(0, 0.3, 1), r=0.03, needle=1.8, zone='brass')
b.tube([(WSX - 0.14, 0.55, WSZ - 0.08), (WSX - 0.14, 0.62, WSZ - 0.2), (WSX + 0.1, 0.62, WSZ - 0.2), (WSX + 0.1, 0.55, WSZ - 0.08)], 0.008, zone='steel', sides=4)
b.cyl(0.13, 0.1, at=(WSX, 0.62, WSZ + 0.1), rot=AX, zone='paint_red', sides=10)
b.cyl(0.1, 0.104, at=(WSX, 0.62, WSZ + 0.1), rot=AX, zone='cable_black', sides=10)
deco(m, b, 'warn', (WSX - 0.181, 0.36, WSZ), (-1, 0, 0), size=(0.14, 0.14))
m.anchor('work', (0.1, 0.0, CW + 0.62))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.lamps(m, b, D.hit(m, (X1 - 0.3, SY + 0.18, 3), D.FRONT), ('teal', 'magenta', 'amber', 'red'), step=0.05, r=0.015)
D.plate(m, b, D.hit(m, (-0.4, SY + 0.2, 3), D.FRONT), (0.6, 0.21), 'enamel_magenta', text='IMPLANT', fg=0xe5dbc3)
m.export()
