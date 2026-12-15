"""The Loom (factory building 'loom', 2 x 2 cells): a timber floor loom and a spinning wheel. A pegged frame of four
posts, side rails and a top beam; the warp beam at the back wound with yarn, the warp running forward over the
back rest through the heddles to the woven cloth rolling onto the cloth beam at the front. The two heddle shafts
hang from the top beam ('part0', lifting along y); the beater swings on its pivots below ('part1', rocking about x);
treadles under the frame, a ratchet and pawl on each beam, a bench for the weaver. Beside it a spinning wheel turns
('part2', its wheel spinning about z) with a basket of carded wool (the wool basket is 'in0'); bolts of cloth stand
by the bench ('out'); skeins hang on pegs. The bench is the beast's work station ('work'); 'lamp' is a lantern.
"""
import math

from lib import Model, PI, TAU
from _factory import plank, stencil, deco, work_station, AX, AZ

MODELS = ['loom']
m = Model('loom', density=32, notes='loom; part0 = heddles (bob y), part1 = beater (rock x), part2 = spinning wheel (spin z)')
b = m.body
import _detail as D
D.recolor(m, {'wood_dark': 'wood_paint_blue', 'iron': 'iron_rusty'})
# ---- the floor: boards on bearers
for z in (-0.7, 0.6):
    b.box((1.9, 0.07, 0.1), at=(0, 0.035, z), zone='wood_dark', bevel=0.012)
for i in range(9):
    x = -0.88 + i * 0.22
    plank(b, (x, 0.083, -0.92), (x, 0.083, 0.9), w=0.2, t=0.024, zone='wood' if i % 3 else 'wood_dark')
F0 = 0.095
LX0, LX1 = -0.75, 0.35       # loom frame x extent
ZB, ZF = -0.75, 0.45         # back / front posts
TOP = 1.75
# ---- the frame: four posts, side rails low and high, the top beam (castle) and its cross bar
for x in (LX0, LX1):
    for z in (ZB, ZF):
        b.box((0.09, TOP - F0, 0.09) if z == ZB or True else None, at=(x, (TOP + F0) / 2, z), zone='wood_dark', bevel=0.012)
    b.box((0.07, 0.08, ZF - ZB + 0.12), at=(x, 0.3, (ZB + ZF) / 2), zone='wood_dark', bevel=0.01)
    b.box((0.07, 0.08, ZF - ZB + 0.12), at=(x, 0.98, (ZB + ZF) / 2), zone='wood_dark', bevel=0.01)
    for z in (ZB, ZF):
        for y in (0.3, 0.98):
            b.cyl(0.014, 0.12, at=(x, y, z), rot=AX, zone='wood', sides=5)
b.box((LX1 - LX0 + 0.16, 0.1, 0.1), at=((LX0 + LX1) / 2, TOP - 0.05, -0.15), zone='wood_dark', bevel=0.012)
for x in (LX0, LX1):
    b.box((0.08, TOP - 1.0, 0.08), at=(x, (TOP + 1.0) / 2, -0.15), zone='wood_dark', bevel=0.01)
b.box((LX1 - LX0 + 0.12, 0.08, 0.08), at=((LX0 + LX1) / 2, 0.3, ZB), zone='wood_dark', bevel=0.01)
stencil(m, b, 'L1', (LX0 - 0.046, 0.6, ZF), (-1, 0, 0), size=(0.3, 0.2), fg=0xe8e2cc)
# ---- the warp beam at the back (wound yarn), its ratchet, the back rest; the cloth beam and breast beam at the front
WY, CY = 0.6, 0.62
b.cyl(0.05, LX1 - LX0 + 0.1, at=((LX0 + LX1) / 2, WY, ZB + 0.04), rot=AX, zone='wood', sides=8)
b.cyl(0.13, LX1 - LX0 - 0.2, at=((LX0 + LX1) / 2, WY, ZB + 0.04), rot=AX, zone='yarn', sides=12)
b.cyl(0.1, 0.03, at=(LX1 + 0.08, WY, ZB + 0.04), rot=AX, zone='iron', sides=12)
b.box((0.02, 0.1, 0.03), at=(LX1 + 0.09, WY + 0.1, ZB + 0.1), rot=(0.5, 0, 0), zone='iron')
b.box((LX1 - LX0, 0.06, 0.06), at=((LX0 + LX1) / 2, 0.98, ZB + 0.05), zone='wood', bevel=0.01)       # back rest
b.box((LX1 - LX0, 0.06, 0.08), at=((LX0 + LX1) / 2, 0.98, ZF - 0.02), zone='wood', bevel=0.01)       # breast beam
b.cyl(0.05, LX1 - LX0 + 0.1, at=((LX0 + LX1) / 2, CY, ZF - 0.04), rot=AX, zone='wood', sides=8)
b.cyl(0.11, LX1 - LX0 - 0.22, at=((LX0 + LX1) / 2, CY, ZF - 0.04), rot=AX, zone='cloth', sides=12)
b.cyl(0.09, 0.03, at=(LX0 - 0.08, CY, ZF - 0.04), rot=AX, zone='iron', sides=12)
b.box((0.02, 0.1, 0.03), at=(LX0 - 0.09, CY + 0.09, ZF + 0.02), rot=(-0.5, 0, 0), zone='iron')
# ---- the warp: from the warp beam over the back rest to the fell; the woven cloth from the fell over the breast beam
WW = LX1 - LX0 - 0.26
CX = (LX0 + LX1) / 2
b.loft([[(CX - WW / 2, WY + 0.13, ZB + 0.06), (CX + WW / 2, WY + 0.13, ZB + 0.06), (CX + WW / 2, WY + 0.135, ZB + 0.06), (CX - WW / 2, WY + 0.135, ZB + 0.06)],
        [(CX - WW / 2, 1.01, ZB + 0.06), (CX + WW / 2, 1.01, ZB + 0.06), (CX + WW / 2, 1.015, ZB + 0.06), (CX - WW / 2, 1.015, ZB + 0.06)]], zone='yarn', caps=(False, False))
FELL = 0.2
for dy in (0.0, 0.08):
    b.loft([[(CX - WW / 2, 1.01, ZB + 0.06), (CX + WW / 2, 1.01, ZB + 0.06), (CX + WW / 2, 1.012, ZB + 0.06), (CX - WW / 2, 1.012, ZB + 0.06)],
            [(CX - WW / 2, 1.01 + dy, -0.15), (CX + WW / 2, 1.01 + dy, -0.15), (CX + WW / 2, 1.012 + dy, -0.15), (CX - WW / 2, 1.012 + dy, -0.15)],
            [(CX - WW / 2, 1.03, FELL), (CX + WW / 2, 1.03, FELL), (CX + WW / 2, 1.032, FELL), (CX - WW / 2, 1.032, FELL)]], zone='yarn', caps=(False, False))
b.loft([[(CX - WW / 2, 1.03, FELL), (CX + WW / 2, 1.03, FELL), (CX + WW / 2, 1.034, FELL), (CX - WW / 2, 1.034, FELL)],
        [(CX - WW / 2, 1.01, ZF - 0.02), (CX + WW / 2, 1.01, ZF - 0.02), (CX + WW / 2, 1.014, ZF - 0.02), (CX - WW / 2, 1.014, ZF - 0.02)],
        [(CX - WW / 2, CY + 0.11, ZF + 0.0), (CX + WW / 2, CY + 0.11, ZF + 0.0), (CX + WW / 2, CY + 0.114, ZF + 0.0), (CX - WW / 2, CY + 0.114, ZF + 0.0)]],
       zone='cloth', caps=(False, False))
deco(m, b, 'grille', (CX, 1.02, ZB + 0.45), (0, 1, 0), up=(1, 0, 0), size=(WW, 0.9), fg=0xb8a888)
# ---- the heddles (part0): two shafts hanging from the castle on cords over pulleys
hd = m.part('part0', pivot=(CX, 1.3, -0.15))
for k, dz in enumerate((-0.05, 0.05)):
    z = -0.15 + dz
    hd.box((WW + 0.12, 0.03, 0.025), at=(CX, 1.32, z), zone='wood', bevel=0.004)
    hd.box((WW + 0.12, 0.03, 0.025), at=(CX, 0.82, z), zone='wood', bevel=0.004)
    hd.box((WW, 0.46, 0.006), at=(CX, 1.07, z), zone='yarn')
    for x in (CX - WW / 2 - 0.05, CX + WW / 2 + 0.05):
        hd.tube([(x, 1.33, z), (x, TOP - 0.12, z)], 0.005, zone='straw', sides=4)
        hd.tube([(x, 0.81, z), (x, 0.3, z + 0.2)], 0.005, zone='straw', sides=4)
deco(m, hd, 'grille', (CX, 1.07, -0.2 - 0.004), (0, 0, -1), up=(0, 1, 0), size=(WW, 0.44), fg=0xd8ccb0)
for x in (CX - WW / 2 - 0.05, CX + WW / 2 + 0.05):
    b.cyl(0.035, 0.03, at=(x, TOP - 0.14, -0.15), rot=AX, zone='wood', sides=8)
# ---- the beater (part1): two swords from pivots on the low rails up to the reed and its cap, swinging about x
bt = m.part('part1', pivot=(CX, 0.32, 0.08))
for x in (LX0 + 0.05, LX1 - 0.05):
    bt.box((0.04, 0.8, 0.05), at=(x, 0.72, 0.12), rot=(0.08, 0, 0), zone='wood_dark', bevel=0.006)
bt.box((WW + 0.2, 0.06, 0.06), at=(CX, 0.98, 0.16), zone='wood', bevel=0.008)
bt.box((WW + 0.2, 0.05, 0.05), at=(CX, 1.24, 0.17), zone='wood', bevel=0.008)
bt.box((WW, 0.2, 0.01), at=(CX, 1.12, 0.165), zone='grate')
# the shuttle lying on the race
bt.box((0.26, 0.04, 0.05), at=(CX + 0.1, 1.03, 0.14), zone='wood', bevel=0.012)
# ---- treadles under the front, the bench (work station)
for k in range(2):
    x = CX - 0.12 + k * 0.24
    b.box((0.06, 0.03, 0.7), at=(x, 0.16, 0.0), rot=(-0.1, 0, 0), zone='wood_dark', bevel=0.006)
BZ = 0.78
b.box((0.8, 0.06, 0.26), at=(CX, 0.6, BZ), zone='wood', bevel=0.012)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.box((0.05, 0.52, 0.05), at=(CX + sx * 0.33, 0.35, BZ + sz * 0.08), rot=(sz * 0.08, 0, sx * 0.06), zone='wood_dark', bevel=0.006)
work_station(m, b, (CX - 0.25, 0.75), (0, 1), w=0.36, d=0.3, y=F0, zone='leather', edge=None)
# ---- the spinning wheel on the right (part2: the wheel about z), its stand, treadle and flyer
SX, SZ = 0.72, -0.15
SY = 0.72
for s in (-1, 1):
    b.box((0.04, SY + 0.12 - F0, 0.04), at=(SX + s * 0.06, (SY + 0.12 + F0) / 2, SZ), rot=(0, 0, s * 0.05), zone='wood_dark', bevel=0.004)
b.box((0.2, 0.06, 0.6), at=(SX, F0 + 0.15, SZ + 0.05), rot=(0.15, 0, 0), zone='wood', bevel=0.01)      # table
for z in (-0.18, 0.28):
    b.box((0.04, 0.2, 0.04), at=(SX, F0 + 0.08, SZ + z), zone='wood_dark', bevel=0.004)
wh = m.part('part2', pivot=(SX, SY, SZ))
ring = [(SX + math.cos(TAU * k / 16) * 0.3, SY + math.sin(TAU * k / 16) * 0.3, SZ) for k in range(16)]
wh.tube(ring, 0.022, zone='wood', sides=5, closed=True, caps=False)
for k in range(8):
    a = TAU * k / 8
    wh.tube([(SX, SY, SZ), (SX + math.cos(a) * 0.29, SY + math.sin(a) * 0.29, SZ)], 0.008, zone='wood_dark', sides=4)
wh.cyl(0.04, 0.1, at=(SX, SY, SZ), rot=AZ, zone='wood_dark', sides=8)
wh.tube([(SX, SY, SZ + 0.06), (SX, SY - 0.08, SZ + 0.06)], 0.006, zone='iron', sides=4)
b.box((0.05, 0.36, 0.05), at=(SX, F0 + 0.45, SZ + 0.32), zone='wood_dark', bevel=0.004)          # mother of all
b.box((0.04, 0.04, 0.22), at=(SX, F0 + 0.66, SZ + 0.38), zone='wood', bevel=0.004)                 # flyer
b.cyl(0.035, 0.12, at=(SX, F0 + 0.66, SZ + 0.38), rot=AZ, zone='yarn', sides=8)
b.tube([(SX + 0.02, SY + 0.28, SZ), (SX + 0.02, F0 + 0.7, SZ + 0.36), (SX + 0.02, SY - 0.28, SZ), (SX + 0.02, F0 + 0.62, SZ + 0.38)], 0.003, zone='yarn', sides=3)
b.box((0.16, 0.02, 0.3), at=(SX, F0 + 0.05, SZ + 0.1), rot=(-0.2, 0, 0), zone='wood_dark', bevel=0.004)  # treadle
# ---- the wool basket (in0) by the wheel, the cloth bolts (out) by the bench, skeins on pegs, the lantern
OX, OZ = 0.72, -0.72
b.lathe([(0, F0), (0.2, F0), (0.24, F0 + 0.28), (0.22, F0 + 0.28), (0.18, F0 + 0.02), (0, F0 + 0.02)], at=(OX, 0, OZ), zone='straw', sides=10)
b.lathe([(0.23, F0 + 0.22), (0.18, F0 + 0.32), (0.08, F0 + 0.38), (0, F0 + 0.39)], at=(OX, 0, OZ), zone='wool', sides=10)
for k in range(4):
    a = k * 1.6
    b.box((0.1, 0.07, 0.08), at=(OX + math.cos(a) * 0.1, F0 + 0.36, OZ + math.sin(a) * 0.1), rot=(a, a, 0.3), zone='wool', bevel=0.03)
m.anchor('in0', (OX, F0 + 0.4, OZ))
QX, QZ = 0.62, 0.62
for k, zn in enumerate(('cloth', 'fabric_teal', 'cloth')):
    b.cyl(0.08, 0.6, at=(QX + (k % 2) * 0.17, F0 + 0.08 + (k // 2) * 0.15, QZ + (k // 2) * 0.0), rot=AZ, zone=zn, sides=8)
m.anchor('out', (QX + 0.08, F0 + 0.3, QZ))
for k in range(3):
    y = 1.25 + 0.0
    x = LX0 - 0.06
    b.cyl(0.012, 0.08, at=(x, 1.3, ZB + 0.25 + k * 0.22), rot=AX, zone='wood', sides=5)
    sk = [(x - 0.04, 1.3 - 0.13 + math.cos(TAU * j / 8) * 0.13, ZB + 0.25 + k * 0.22 + math.sin(TAU * j / 8) * 0.04) for j in range(8)]
    b.tube(sk, 0.02, zone=('yarn', 'fabric_ochre', 'fabric_red')[k], sides=4, closed=True, caps=False)
LXX, LYY, LZZ = LX1 + 0.12, 1.45, -0.15
b.tube([(LX1 + 0.04, LYY + 0.24, LZZ), (LXX, LYY + 0.24, LZZ), (LXX, LYY + 0.15, LZZ)], 0.008, zone='iron', sides=5, bend=0.02)
b.cyl(0.05, 0.03, at=(LXX, LYY + 0.12, LZZ), zone='iron', sides=8, r2=0.025)
b.cyl(0.045, 0.02, at=(LXX, LYY - 0.1, LZZ), zone='iron', sides=8)
lamp = m.part('lamp', pivot=(LXX, LYY + 0.01, LZZ))
lamp.cyl(0.035, 0.18, at=(LXX, LYY + 0.01, LZZ), zone='glow_white', sides=8)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear

m.export()
