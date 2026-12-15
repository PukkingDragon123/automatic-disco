"""The Kiln (factory building 'kiln', 2 x 2 cells): a wood-fired beehive kiln. A round brick plinth carries the
dome (running-bond brick, clay render patched over the crown, three iron hoops with tension bolts), the firebox
arch at the front with a cast door (glowing at its draught slots), soot stained above it; the loading wicket on the
left bricked up with a clay seal; spy holes with clay plugs; the chimney at the back (square brick stack with iron
corner angles and bands, a damper lever) ('smoke'). A hand-cranked blower (scroll housing, crank wheel) feeds the
firebox from the right: its wheel is 'part0' (spin about x) and its crank is the beast's work station ('work').
A stack of split wood waits at the back ('in0'); fired bricks cool on a pallet at the front left ('out'). The
status 'lamp' is a lantern on the chimney.
"""
import math

from lib import Model, PI, TAU
from _factory import log, plank, stencil, deco, work_station, gauge, AX, AZ

MODELS = ['kiln']
m = Model('kiln', density=32, max_atlas=512, notes='beehive kiln; part0 = blower crank wheel (spin x)')
b = m.body
import _detail as D
D.recolor(m, {'iron': 'iron_rusty'})
KX, KZ = -0.05, 0.05
R = 0.74
# ---- the ground: a beaten clay floor, the plinth: a squat brick drum with a stone footing course
b.cyl(0.98, 0.04, at=(0, 0.02, 0), zone='ash', sides=16)
b.cyl(R + 0.08, 0.14, at=(KX, 0.11, KZ), zone='stone', sides=16)
b.cyl(R + 0.02, 0.42, at=(KX, 0.39, KZ), zone='brick', sides=18)
b.cyl(R + 0.05, 0.05, at=(KX, 0.62, KZ), zone='firebrick_soot', sides=18)
# ---- the dome: a lathe of brick with a rendered crown and a vent ring at the top
prof = [(R, 0.64), (R * 0.99, 0.82), (R * 0.95, 1.0), (R * 0.86, 1.2), (R * 0.72, 1.4), (R * 0.52, 1.58), (R * 0.28, 1.7), (0.16, 1.74), (0.16, 1.8), (0.0, 1.8)]
b.lathe(prof, at=(KX, 0, KZ), zone='brick', sides=18, zones=['brick', 'brick', 'daub', 'daub', 'daub', 'daub', 'daub', 'firebrick_soot', 'soot'])
for y, rr in ((0.86, R * 0.99 + 0.015), (1.12, R * 0.9 + 0.015), (1.38, R * 0.73 + 0.015)):
    b.cyl(rr, 0.04, at=(KX, y, KZ), zone='iron', sides=18, r2=rr - 0.01)
    # a tension bolt where each hoop's ends meet (on the right)
    b.box((0.06, 0.06, 0.1), at=(KX + rr + 0.02, y, KZ - 0.04), zone='iron', bevel=0.01)
    b.cyl(0.012, 0.16, at=(KX + rr + 0.04, y, KZ - 0.04), rot=AZ, zone='steel', sides=6)
# spy holes with clay plugs round the dome
for k in range(4):
    a = TAU * k / 4 + 0.4
    x, z = KX + math.cos(a) * R * 0.97, KZ + math.sin(a) * R * 0.97
    b.cyl(0.05, 0.08, at=(x, 0.95, z), rot=(0, -a, -PI / 2), zone='terracotta', sides=8)
# ---- the firebox arch at the front: a brick arch surround, the cast door with draught slots, soot above
FZ = KZ + R - 0.02
arch = [(math.cos(PI * k / 8) * 0.3, 0.32 + math.sin(PI * k / 8) * 0.22) for k in range(9)]
b.prism([(0.38, 0.0), (0.38, 0.32)] + [(math.cos(PI * k / 8) * 0.38, 0.32 + math.sin(PI * k / 8) * 0.3) for k in range(9)] + [(-0.38, 0.0)],
        0.24, at=(KX, 0.18, FZ + 0.08), zone='firebrick', bevel=0.02)
b.box((0.46, 0.4, 0.04), at=(KX, 0.42, FZ + 0.205), zone='iron', bevel=0.012)
for k in range(3):
    b.box((0.3, 0.025, 0.01), at=(KX, 0.32 + k * 0.06, FZ + 0.228), zone='glow_orange')
b.handle((KX - 0.1, 0.55, FZ + 0.225), (KX + 0.1, 0.55, FZ + 0.225), out=0.05)
for s in (-1, 1):
    b.box((0.04, 0.08, 0.04), at=(KX + s * 0.24, 0.42 + s * 0.0, FZ + 0.215), zone='steel_dark')
b.box((0.1, 0.03, 0.1), at=(KX + 0.2, 0.35, FZ + 0.23), rot=(0, 0, 0.4), zone='steel_dark')   # latch
deco(m, b, 'band', (KX, 0.82, FZ + 0.16), (0, 0.3, 1), size=(0.6, 0.3), fg=0x1e1b18)          # soot
stencil(m, b, 'K1', (KX, 0.98, KZ + R * 0.95), (0, 0.15, 1), size=(0.3, 0.2), fg=0xe8e2cc)
# ---- the loading wicket on the left, bricked up and sealed with clay
WX = KX - R + 0.02
b.prism([(-0.26, 0), (0.26, 0), (0.26, 0.5)] + [(math.cos(PI * k / 6) * 0.26, 0.5 + math.sin(PI * k / 6) * 0.18) for k in range(1, 6)] + [(-0.26, 0.5)],
        0.1, at=(WX - 0.02, 0.62, KZ - 0.1), rot=(0, -PI / 2, 0), zone='firebrick', bevel=0.012)
b.prism([(-0.2, 0.02), (0.2, 0.02), (0.2, 0.46), (0.0, 0.6), (-0.2, 0.46)], 0.03, at=(WX - 0.08, 0.62, KZ - 0.1), rot=(0, -PI / 2, 0), zone='daub')
# ---- the chimney at the back: a square brick stack, iron corner angles and bands, a damper lever, the lantern
CX, CZ = KX + 0.12, KZ - R - 0.08
b.box((0.48, 2.1, 0.44), at=(CX, 0.04 + 1.05, CZ), zone='brick', bevel=0.012)
b.box((0.54, 0.08, 0.5), at=(CX, 2.18, CZ), zone='firebrick_soot', bevel=0.012)
b.box((0.4, 0.04, 0.36), at=(CX, 2.23, CZ), zone='soot')
for y in (0.7, 1.3, 1.9):
    b.box((0.5, 0.04, 0.46), at=(CX, y, CZ), zone='iron', bevel=0.004)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.angle((CX + sx * 0.245, 0.2, CZ + sz * 0.225), (CX + sx * 0.245, 2.1, CZ + sz * 0.225), w=0.04, t=0.006, zone='iron', up=(sx, 0, sz))
b.box((0.36, 0.3, 0.16), at=(CX, 0.62, CZ + 0.26), zone='brick', bevel=0.01)      # flue throat into the dome
b.cyl(0.03, 0.12, at=(CX + 0.27, 1.6, CZ), rot=AX, zone='steel_dark', sides=6)     # damper spindle and lever
b.tube([(CX + 0.32, 1.6, CZ), (CX + 0.34, 1.62, CZ + 0.36)], 0.014, zone='iron', sides=5)
b.tube([(CX + 0.34, 1.62, CZ + 0.36), (CX + 0.34, 1.62, CZ + 0.36), (CX + 0.34, 1.2, CZ + 0.4)], 0.006, zone='iron', sides=4)
m.anchor('smoke', (CX, 2.28, CZ))
LX, LY, LZ = CX - 0.3, 1.55, CZ + 0.1
b.tube([(CX - 0.24, LY + 0.24, LZ - 0.06), (LX, LY + 0.24, LZ - 0.06), (LX, LY + 0.15, LZ)], 0.01, zone='iron', sides=5, bend=0.02)
b.cyl(0.055, 0.03, at=(LX, LY + 0.12, LZ), zone='iron', sides=8, r2=0.03)
b.cyl(0.05, 0.02, at=(LX, LY - 0.09, LZ), zone='iron', sides=8)
lamp = m.part('lamp', pivot=(LX, LY + 0.01, LZ))
lamp.cyl(0.04, 0.17, at=(LX, LY + 0.01, LZ), zone='glow_white', sides=8)
# ---- the hand-cranked blower on the right: scroll housing on a stand, its duct into the firebox side, the crank
BX, BY, BZ = 0.72, 0.6, 0.52
for s in (-1, 1):
    b.tube([(BX + 0.02, 0.04, BZ + s * 0.16), (BX, BY - 0.1, BZ + s * 0.08)], 0.02, zone='iron', sides=5)
scroll = [(math.cos(TAU * k / 12) * (0.16 + 0.05 * k / 12), math.sin(TAU * k / 12) * (0.16 + 0.05 * k / 12)) for k in range(12)] + [(0.21, -0.07), (0.21, 0.0)]
b.prism(scroll, 0.12, at=(BX, BY, BZ), rot=(0, PI / 2, 0), zone='iron', bevel=0.008)
b.tube([(BX, BY - 0.07, BZ + 0.2), (BX - 0.2, BY - 0.2, BZ + 0.24), (KX + 0.36, 0.42, FZ + 0.1)], 0.045, zone='iron', sides=6)
b.cyl(0.05, 0.08, at=(BX + 0.08, BY, BZ), rot=AX, zone='steel_dark', sides=8)
crank = m.part('part0', pivot=(BX + 0.12, BY, BZ))
cw = crank.cyl(0.18, 0.03, at=(BX + 0.13, BY, BZ), rot=AX, zone='iron', sides=14)
crank.inset(crank.side(cw, (1, 0, 0)), 0.03, -0.01)
for k in range(5):
    a = TAU * k / 5
    crank.box((0.02, 0.02, 0.32), at=(BX + 0.13, BY + math.sin(a) * 0.08, BZ + math.cos(a) * 0.08), rot=(-a, 0, 0), zone='iron')
crank.tube([(BX + 0.15, BY + 0.14, BZ), (BX + 0.24, BY + 0.14, BZ)], 0.014, zone='steel', sides=5)
crank.cyl(0.022, 0.12, at=(BX + 0.3, BY + 0.14, BZ), rot=AX, zone='wood', sides=6)
work_station(m, b, (0.8, 0.52), (1, 0), w=0.4, d=0.32, y=0.04, zone='wood_dark', edge=None)
# ---- the split wood stacked at the back right, the fired bricks on a pallet at the front left, a barrow of clay
for row in range(3):
    for k in range(4 - row):
        z = -0.92 + 0.0
        x = 0.42 + k * 0.15 + row * 0.075
        log(b, (x, 0.12 + row * 0.13, -0.62), (x, 0.12 + row * 0.13, -0.95), r=0.065, sides=6)
for s in (-1, 1):
    b.box((0.05, 0.4, 0.05), at=(0.42 - 0.1 if s < 0 else 0.42 + 0.56, 0.24, -0.78), zone='wood_dark', bevel=0.006)
m.anchor('in0', (0.65, 0.5, -0.78))
PX, PZ = -0.58, 0.72
for k in range(3):
    plank(b, (PX - 0.3, 0.07, PZ - 0.2 + k * 0.2), (PX + 0.3, 0.07, PZ - 0.2 + k * 0.2), w=0.1, t=0.03, nails=False)
for row in range(3):
    for k in range(3):
        for j in range(2):
            b.box((0.18, 0.06, 0.09), at=(PX - 0.19 + k * 0.19, 0.12 + row * 0.065, PZ - 0.05 + j * 0.1 + (row % 2) * 0.0),
                  rot=(0, (row % 2) * 0.03, 0), zone='terracotta', bevel=0.008)
m.anchor('out', (PX, 0.35, PZ))
gauge(m, b, (KX + 0.32, 0.5, FZ + 0.1), normal=(0.3, 0, 1), r=0.045, needle=1.4)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
if D.free(m, -0.72, -0.78, 0.18):
    D.drum(b, (-0.72, 0, -0.78), r=0.18, h=0.52, zone='enamel_blue')
    D.stencil(m, ((-0.72, 0.3, -0.6), (0, 0, 1)), 'CLAY', (0.36, 0.2), fg=0xe5dbc3)
D.plate(m, b, D.hit(m, (-0.45, 0.9, 3), D.FRONT), (0.3, 0.16), 'enamel_yellow', text='HOT', bolts=2)
m.export()
