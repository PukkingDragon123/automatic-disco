"""The Campfire Forge (factory building 'campfire_forge', 2 x 2 cells): a dry-stone hearth, waist high, its top a
fire pit of glowing coals with a clay crucible sitting in them; a clay tuyere enters the fire from the side, blown by
a goatskin bellows (two boards and a leather bag) on a timber frame worked by a pole lever (the bellows' top board is
'part0', rocking about its hinge). Behind the fire a stone and daub flue rises to a hood of hide on poles ('smoke');
a tripod of poles over the fire holds a chain and hook; an anvil on a stump, a quench bucket, tongs, a stack of
logs and a basket of ore ('in0') stand round it; rough ingots cool on a flat stone at the front ('out'). The status
'lamp' is a clay lamp on the flue ledge. The bellows pole is the beast's work station ('work').
"""
import math
import random

from lib import Model, PI, TAU
from _factory import log, stencil, deco, work_station, plank, AX, AZ

MODELS = ['campfire_forge']
m = Model('campfire_forge', density=32, max_atlas=512, notes='campfire forge; part0 = bellows top board (rock x about the hinge)')
b = m.body
import _detail as D0
D0.recolor(m, {'iron': 'iron_rusty'})
rnd = random.Random(7)


def stone_ring(cx, cz, rx, rz, y0, courses, h=0.14, n=14, inner=False):
    """dry-laid courses of rough stones round an ellipse (each a bevelled block turned to the ring)"""
    for c in range(courses):
        y = y0 + c * h + h / 2
        off = (c % 2) * 0.5
        for i in range(n):
            a = TAU * (i + off) / n
            x, z = cx + math.cos(a) * rx, cz + math.sin(a) * rz
            L = 2 * math.pi * (rx + rz) / 2 / n * rnd.uniform(0.9, 1.08)
            b.box((L, h * rnd.uniform(0.86, 1.0), 0.2 * rnd.uniform(0.85, 1.15)), at=(x, y, z),
                  rot=(rnd.uniform(-0.06, 0.06), -a + PI / 2, rnd.uniform(-0.08, 0.08)), zone='stone', bevel=0.03)


# ---- the ground: trodden earth and ash round the hearth
b.cyl(0.98, 0.04, at=(0, 0.02, 0), zone='ash', sides=14)
# ---- the hearth: an oval of stones five courses high, filled with daub, the fire pit on top
HX, HZ = -0.05, 0.05
stone_ring(HX, HZ, 0.52, 0.42, 0.04, 4, h=0.14, n=13)
HT = 0.04 + 4 * 0.14
b.cyl(0.5, HT - 0.04, at=(HX, (HT + 0.04) / 2, HZ), zone='daub', sides=12, caps=(False, True))
# the fire pit: a dished bed of coals glowing, lumps of charcoal on it, ash at the rim
b.lathe([(0.0, HT - 0.06), (0.3, HT - 0.04), (0.42, HT + 0.02), (0.45, HT + 0.02)], at=(HX, 0, HZ), zone='glow_orange', sides=12,
        zones=['glow_orange', 'soot', 'ash'])
for i in range(16):
    a, r = rnd.uniform(0, TAU), rnd.uniform(0.05, 0.32)
    b.box((rnd.uniform(0.06, 0.1), 0.05, rnd.uniform(0.05, 0.09)), at=(HX + math.cos(a) * r, HT - 0.02, HZ + math.sin(a) * r * 0.8),
          rot=(rnd.uniform(-0.4, 0.4), rnd.uniform(0, PI), rnd.uniform(-0.4, 0.4)), zone='coal' if i % 3 else 'glow_red', bevel=0.012)
# the clay crucible sitting in the coals, its lip glowing
b.lathe([(0, HT - 0.04), (0.08, HT - 0.04), (0.11, HT + 0.08), (0.1, HT + 0.16), (0.085, HT + 0.16), (0.07, HT + 0.12), (0, HT + 0.12)],
        at=(HX + 0.05, 0, HZ - 0.02), zone='terracotta', sides=10, zones=['soot', 'terracotta', 'terracotta', 'glow_amber', 'glow_amber', 'glow_amber'])

# ---- the flue behind the fire: a stone stack with a daub skin, a hide hood on two poles over it
FX, FZ = HX, -0.5
for c in range(9):
    y = HT - 0.2 + c * 0.13
    w = 0.6 - c * 0.025
    for i, (dx, dz, ry) in enumerate(((0, 0.12, 0), (0, -0.14, 0), (-w / 2, 0, PI / 2), (w / 2, 0, PI / 2))):
        L = w if ry == 0 else 0.3
        b.box((L * rnd.uniform(0.92, 1.05), 0.12, 0.12), at=(FX + dx, y + 0.06, FZ + dz), rot=(0, ry + rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05)), zone='stone', bevel=0.025)
FT = HT - 0.2 + 9 * 0.13
b.box((0.4, 0.06, 0.2), at=(FX, FT + 0.03, FZ), zone='soot', bevel=0.02)
# the ledge and the clay lamp (status) on the flue's right shoulder
b.box((0.2, 0.05, 0.18), at=(FX + 0.38, HT + 0.32, FZ), zone='stone', bevel=0.02)
b.lathe([(0, HT + 0.345), (0.06, HT + 0.35), (0.07, HT + 0.38), (0.03, HT + 0.4), (0, HT + 0.4)], at=(FX + 0.38, 0, FZ), zone='terracotta', sides=8)
lamp = m.part('lamp', pivot=(FX + 0.38, HT + 0.44, FZ))
lamp.lathe([(0, HT + 0.4), (0.025, HT + 0.41), (0.015, HT + 0.48), (0, HT + 0.5)], at=(FX + 0.38, 0, FZ), zone='glow_white', sides=6)
# the hood: two forked poles and a stretched hide over the flue mouth, lashed
for s in (-1, 1):
    b.tube([(FX + s * 0.55, 0.0, FZ - 0.35), (FX + s * 0.42, FT + 0.2, FZ - 0.05)], 0.035, zone='bark', sides=6)
b.loft([[(FX - 0.48, FT + 0.18, FZ - 0.2), (FX + 0.48, FT + 0.18, FZ - 0.2), (FX + 0.48, FT + 0.18, FZ - 0.18), (FX - 0.48, FT + 0.18, FZ - 0.18)],
        [(FX - 0.4, FT + 0.3, FZ + 0.1), (FX + 0.4, FT + 0.3, FZ + 0.1), (FX + 0.4, FT + 0.3, FZ + 0.12), (FX - 0.4, FT + 0.3, FZ + 0.12)],
        [(FX - 0.44, FT + 0.22, FZ + 0.32), (FX + 0.44, FT + 0.22, FZ + 0.32), (FX + 0.44, FT + 0.22, FZ + 0.34), (FX - 0.44, FT + 0.22, FZ + 0.34)]], zone='sheet_orange_hero')  # a bent panel of the pod's hull
for s in (-1, 1):
    b.tube([(FX + s * 0.43, FT + 0.23, FZ - 0.06), (FX + s * 0.47, FT + 0.18, FZ - 0.19)], 0.008, zone='straw', sides=4)
m.anchor('smoke', (FX, FT + 0.1, FZ))

# ---- the tripod of poles over the fire, a chain and pot hook
TOPY = 1.55
for k in range(3):
    a = TAU * k / 3 + 0.5
    b.tube([(HX + math.cos(a) * 0.72, 0.0, HZ + math.sin(a) * 0.62), (HX, TOPY, HZ + 0.05)], 0.028, zone='bark', sides=5)
b.cyl(0.05, 0.06, at=(HX, TOPY - 0.03, HZ + 0.05), zone='straw', sides=6)
for i in range(6):
    y = TOPY - 0.1 - i * 0.07
    b.box((0.012, 0.06, 0.03), at=(HX, y, HZ + 0.05), rot=(0, (i % 2) * PI / 2, 0), zone='iron')
b.tube([(HX, TOPY - 0.52, HZ + 0.05), (HX, TOPY - 0.6, HZ + 0.05), (HX + 0.05, TOPY - 0.6, HZ + 0.05), (HX + 0.05, TOPY - 0.55, HZ + 0.05)], 0.01, zone='iron', sides=4)

# ---- the tuyere and the goatskin bellows on the left: a clay pipe into the fire, the bag between two boards
TY = HT - 0.05
b.tube([(HX - 0.22, TY, HZ), (HX - 0.7, TY + 0.05, HZ)], 0.045, zone='terracotta', sides=8)
b.cyl(0.065, 0.05, at=(HX - 0.66, TY + 0.05, HZ), rot=AX, zone='daub', sides=8)
BX, BZ, BY = -0.66, 0.38, 0.36
# the frame: two short posts and a cross bar the hinge hangs on
for s in (-1, 1):
    b.box((0.06, BY + 0.12, 0.06), at=(BX + s * 0.22, (BY + 0.12) / 2, BZ - 0.36), zone='wood_dark', bevel=0.008)
b.box((0.5, 0.06, 0.06), at=(BX, BY + 0.1, BZ - 0.36), zone='wood_dark', bevel=0.008)
# bottom board on stones, the hide bag (a loft that swells in the middle), the nozzle into the tuyere
b.box((0.44, 0.04, 0.66), at=(BX, BY - 0.12, BZ), zone='wood', bevel=0.008)
for s in (-1, 1):
    b.box((0.16, 0.12, 0.14), at=(BX + s * 0.14, BY - 0.2, BZ + 0.1), zone='stone', bevel=0.03)
sec = []
for zz, wf, hf in ((-0.3, 0.38, 0.02), (-0.1, 0.46, 0.12), (0.12, 0.44, 0.14), (0.3, 0.24, 0.06), (0.36, 0.1, 0.02)):
    y0 = BY - 0.1
    sec.append([(BX - wf / 2, y0, BZ + zz), (BX + wf / 2, y0, BZ + zz), (BX + wf / 2 + 0.02, y0 + hf, BZ + zz), (BX - wf / 2 - 0.02, y0 + hf, BZ + zz)])
b.loft(sec, zone='leather')
b.tube([(BX, BY - 0.06, BZ + 0.36), (BX, BY - 0.06, BZ + 0.48), (BX + 0.05, TY + 0.02, HZ + 0.25), (HX - 0.62, TY + 0.05, HZ + 0.06)], 0.03, zone='iron', sides=6, bend=0.05)
for zz in (-0.1, 0.12):
    b.tube([(BX - 0.25, BY - 0.04, BZ + zz), (BX + 0.25, BY - 0.04, BZ + zz)], 0.006, zone='straw', sides=4)
# the top board and its pole lever (part0, rocking about the back hinge)
bel = m.part('part0', pivot=(BX, BY + 0.06, BZ - 0.33))
bel.box((0.44, 0.04, 0.66), at=(BX, BY + 0.04, BZ), rot=(-0.12, 0, 0), zone='wood', bevel=0.008)
bel.box((0.06, 0.05, 0.06), at=(BX, BY + 0.1, BZ - 0.1), zone='wood_dark', bevel=0.006)
bel.tube([(BX, BY + 0.12, BZ - 0.1), (BX + 0.02, 1.06, BZ + 0.32)], 0.028, zone='bark', sides=6)
bel.cyl(0.036, 0.16, at=(BX + 0.02, 1.08, BZ + 0.34), rot=(0.9, 0, 0), zone='leather', sides=6)
work_station(m, b, (BX - 0.05, 0.74), (0, 1), w=0.5, d=0.3, y=0.04, zone='ash', edge=None)

# ---- round the hearth: anvil on a stump, quench bucket, tongs, a log stack, the ore basket, the cooling stone
AXX, AZZ = 0.64, 0.5
log(b, (AXX, 0.02, AZZ), (AXX, 0.46, AZZ), r=0.16, sides=9)
b.box((0.24, 0.07, 0.12), at=(AXX, 0.5, AZZ), rot=(0, 0.3, 0), zone='iron', bevel=0.012)
b.box((0.1, 0.05, 0.08), at=(AXX + 0.12 * math.cos(0.3), 0.51, AZZ - 0.12 * math.sin(0.3)), rot=(0, 0.3, 0.3), zone='iron', bevel=0.012)
# the quench bucket: wooden staves bound with two iron hoops, water in it
b.lathe([(0, 0.04), (0.15, 0.04), (0.17, 0.34), (0.155, 0.34), (0.135, 0.06), (0, 0.06)], at=(0.7, 0, -0.1), zone='wood', sides=12)
b.cyl(0.14, 0.01, at=(0.7, 0.3, -0.1), zone='water', sides=12)
for y in (0.1, 0.28):
    b.cyl(0.165 if y > 0.2 else 0.155, 0.025, at=(0.7, y, -0.1), zone='iron', sides=12)
for a in (-0.15, 0.15):
    b.tube([(0.7, 0.3, -0.1), (0.7 + math.sin(a) * 0.1, 0.72, -0.1 + 0.15)], 0.008, zone='iron', sides=4)
# the log stack (front left), the ore basket (back right)
for i, (x, y, z) in enumerate(((-0.62, 0.1, 0.82), (-0.38, 0.1, 0.82), (-0.5, 0.27, 0.82))):
    log(b, (x, y, z - 0.0), (x + 0.02, y, z - 0.0 - 0.001) if False else (x, y, z), r=0.0001, sides=3) if False else None
    log(b, (x - 0.0, y, 0.6), (x + 0.0, y, 0.98), r=0.09, sides=7)
OX, OZ = 0.6, -0.68
b.lathe([(0, 0.04), (0.2, 0.04), (0.25, 0.3), (0.23, 0.3), (0.18, 0.06), (0, 0.06)], at=(OX, 0, OZ), zone='straw', sides=10)
for i in range(6):
    a = TAU * i / 6
    b.box((0.09, 0.07, 0.08), at=(OX + math.cos(a) * 0.1, 0.29, OZ + math.sin(a) * 0.1), rot=(a, a, 0), zone='ore', bevel=0.02)
b.box((0.1, 0.08, 0.1), at=(OX, 0.32, OZ), zone='ore', bevel=0.025)
m.anchor('in0', (OX, 0.35, OZ))
# the cooling stone with rough ingots on it (front)
b.box((0.46, 0.08, 0.3), at=(0.1, 0.06, 0.78), rot=(0, 0.08, 0.02), zone='stone', bevel=0.03)
for i in range(2):
    b.box((0.16, 0.04, 0.07), at=(0.02 + i * 0.17, 0.12, 0.78), rot=(0, 0.1, 0), zone='iron', bevel=0.012)
m.anchor('out', (0.1, 0.15, 0.82))
# tongs leaning on the hearth
for a in (-0.06, 0.06):
    b.tube([(0.5, 0.04, 0.0 + a), (0.38, 0.7, 0.12 + a * 2)], 0.009, zone='iron', sides=4)
# ---- hero pass (V9 4.1): salvage colour (the hood is a panel of the pod's hull), rust, a water drum and a fuel can
import _detail as D
D.stencil(m, ((FX, FT + 0.31, FZ + 0.11), (0, 1, 0)), 'U07', (0.62, 0.28), fg=0xe5dbc3, up=(0, 0, -1))
c = D.spot(m, [(-0.62, -0.74), (-0.72, -0.5), (0.7, 0.85), (-0.75, -0.2), (0.75, -0.95)], 0.18)
for x, z in ([c] if c else []):
    if True:
        D.drum(b, (x, D.top(m, x, z), z), r=0.18, h=0.5, zone='enamel_blue')
        D.stencil(m, ((x, 0.3, z + 0.18), (0, 0, 1)), 'H2O', (0.36, 0.2), fg=0xe5dbc3)
if D.free(m, 0.86, 0.2, 0.1):
    D.can(b, (0.86, D.top(m, 0.86, 0.2), 0.2), 'enamel_orange', yaw=1.4)
m.export()
