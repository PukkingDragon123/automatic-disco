"""The Nest (beast furniture 'nest', 2 x 2 cells): a Breeding Pen's whelping box and incubator. A low box of nailed
planks between four corner posts (the front wall cut down so a heavy mother steps in), iron straps round the corners,
deep straw with a bowl of twisted straw rope at its heart lined with fleece. Over the back half a curved tin hood on
two posts shelters it; from the hood's beam a heat lamp hangs on a chain (an enamel reflector, the bulb glowing
orange), its cable looping to a switch box on the post; a dial thermometer on the other post, a galvanised water
basin in the front corner, a sack of fleece for fresh lining. Anchor 'nest' is where the mother lies.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import plank, stencil, deco, gauge, plate
from _bio import mound, stalks, stain, post, chain, sack, bundle, rot_to

MODELS = ['bio_nest']
m = Model('bio_nest', density=32, max_atlas=512, notes='nest / incubator; nest = where the mother lies')
b = m.body
import _detail as D
D.recolor(m, {'wood_worn': 'wood_paint_red', 'enamel_red': 'enamel_magenta'})
rnd = random.Random(4)
H = 0.46       # wall height
X0, Z0 = 0.92, 0.92
# ---- the box: corner posts, two planks each side, one at the front; iron corner straps
for sx in (-1, 1):
    for sz in (-1, 1):
        post(b, sx * X0, sz * Z0, H + 0.04, s=0.09, zone='wood_dark', cap=False)
        b.box((0.11, 0.06, 0.11), at=(sx * X0, H - 0.04, sz * Z0), zone='iron', bevel=0.003)
for k in range(2):
    y = 0.11 + k * 0.2
    plank(b, (-X0, y, -Z0 + 0.05), (X0, y, -Z0 + 0.05), w=0.19, t=0.032, up=(0, 0, 1), zone='wood' if k else 'wood_worn')
    for sx in (-1, 1):
        plank(b, (sx * (X0 - 0.05), y, -Z0), (sx * (X0 - 0.05), y, Z0), w=0.19, t=0.032, up=(1, 0, 0), zone='wood_worn' if k else 'wood')
plank(b, (-X0, 0.11, Z0 - 0.05), (X0, 0.11, Z0 - 0.05), w=0.19, t=0.04, up=(0, 0, 1), zone='wood_worn')
b.box((2 * X0 - 0.1, 0.04, 0.12), at=(0, 0.225, Z0 - 0.05), zone='wood_worn', bevel=0.012)
stencil(m, b, 'NEST', (0.35, 0.11, Z0 - 0.028), (0, 0, 1), size=(0.6, 0.17), fg=0xe8e2cc)

# ---- the bedding: deep straw, the bowl of twisted straw rope (four rings) lined with fleece
mound(b, (0, 0), 0.84, 0.84, 0.2, 'bedding', seed=2, n=14, rings=3, lump=0.08, top=0.6)
CX, CZ = -0.05, 0.05
for k in range(4):
    r = 0.62 - k * 0.07
    y = 0.2 + k * 0.055
    ring = [(CX + math.cos(TAU * i / 14) * r, y + 0.012 * math.sin(i * 2.7 + k), CZ - math.sin(TAU * i / 14) * r) for i in range(14)]
    b.tube(ring, 0.06 - k * 0.006, zone='bedding' if k % 2 else 'rope', sides=5, closed=True, caps=False)
mound(b, (CX, CZ), 0.48, 0.48, 0.06, 'wool', seed=7, n=12, rings=2, lump=0.12, y0=0.2, top=0.5)
stalks(b, (0, 0), 0.84, 0.84, 0.2, 70, seed=3, zone='straw', spill=1.05)
for k in range(8):
    a = k * 0.8 + 0.3
    b.box((0.012, 0.008, 0.3), at=(CX + math.cos(a) * 0.62, 0.42, CZ + math.sin(a) * 0.62), rot=(0.4, a, 0.3), zone='straw')

# ---- the hood: two posts at the back, a beam, a curved tin hood of three bent sheets on two bows
HY = 1.32
for sx in (-1, 1):
    b.box((0.09, HY - H, 0.09), at=(sx * X0, H + (HY - H) / 2, -Z0), zone='wood_dark', bevel=0.008)
    b.bolt((sx * X0, H + 0.05, -Z0 + 0.046), (0, 0, 1), 0.014, zone='iron')
b.box((2 * X0 + 0.12, 0.1, 0.1), at=(0, HY + 0.02, -Z0), zone='wood_dark', bevel=0.01)
arc = [(math.sin(t) * 0.95 - Z0, HY + 0.06 + math.cos(t) * 0.36 - 0.36 + 0.12) for t in [k * 0.25 for k in range(7)]]
for x in (-X0 + 0.05, X0 - 0.05):
    b.tube([(x, y, z) for z, y in arc], 0.014, zone='iron', sides=4)
for k in range(len(arc) - 1):
    (z0, y0), (z1, y1) = arc[k], arc[k + 1]
    ang = math.atan2(y1 - y0, z1 - z0)
    b.box((2 * X0 + 0.14, 0.012, math.hypot(z1 - z0, y1 - y0) + 0.02), at=(0, (y0 + y1) / 2 + 0.018, (z0 + z1) / 2), rot=(-ang, 0, 0), zone='sheet_galv')
    for j in range(10):
        x = -X0 + 0.04 + j * 0.205
        b.box((0.02, 0.016, math.hypot(z1 - z0, y1 - y0) + 0.02), at=(x, (y0 + y1) / 2 + 0.03, (z0 + z1) / 2), rot=(-ang, 0, 0), zone='rust')
for x in (-0.6, 0.0, 0.6):
    b.bolt((x, arc[1][1] + 0.05, arc[1][0]), (0, 1, 0.3), 0.012, zone='iron')

# ---- the heat lamp: a chain from the hood bow, the enamel reflector (red outside, white inside), the bulb
LX, LZ, LY = 0.0, -0.3, 0.98
chain(b, (LX, arc[2][1] + 0.02, arc[2][0] + 0.02), (LX, LY + 0.24, LZ), link=0.05, r=0.005)
b.cyl(0.03, 0.06, at=(LX, LY + 0.2, LZ), zone='iron', sides=6)
b.lathe([(0.025, LY + 0.14), (0.07, LY + 0.12), (0.16, LY + 0.03), (0.19, LY - 0.025), (0.2, LY - 0.02), (0.17, LY + 0.04), (0.08, LY + 0.14), (0.03, LY + 0.17)],
        at=(LX, 0, LZ), zone='enamel_red', sides=12, zones=['enamel', 'enamel', 'enamel', 'steel_dark', 'enamel_red', 'enamel_red', 'enamel_red'])
b.lathe([(0, LY + 0.14), (0.05, LY + 0.12), (0.075, LY + 0.06), (0.06, LY + 0.01), (0, LY - 0.005)], at=(LX, 0, LZ), zone='glow_orange', sides=10)
b.hose([(LX, LY + 0.2, LZ), (0.3, LY + 0.35, LZ - 0.1), (0.7, LY + 0.25, -Z0 + 0.1), (X0 - 0.08, 0.95, -Z0 + 0.06)], 0.009, zone='cable_black')
b.box((0.14, 0.2, 0.08), at=(X0, 0.88, -Z0 + 0.09), zone='paint_dark', bevel=0.01)
b.box((0.03, 0.05, 0.02), at=(X0, 0.92, -Z0 + 0.14), zone='plastic_black')
b.led((X0 + 0.04, 0.84, -Z0 + 0.135), 0.014, 'orange')
b.hose([(X0, 0.78, -Z0 + 0.09), (X0 + 0.04, 0.4, -Z0 + 0.0), (X0 + 0.05, 0.02, -Z0 - 0.04)], 0.009, zone='cable_black')
gauge(m, b, (-X0, 0.9, -Z0 + 0.05), normal=(0, 0, 1), r=0.055, needle=0.9, zone='brass')

# ---- the water basin in the front left corner, a sack of fleece at the right
b.lathe([(0, 0.0), (0.18, 0.0), (0.22, 0.03), (0.26, 0.13), (0.25, 0.135), (0.21, 0.035), (0, 0.03)], at=(-0.6, 0.18, 0.62), zone='tin', sides=12)
b.cyl(0.235, 0.012, at=(-0.6, 0.29, 0.62), zone='water', sides=12)
sack(b, (0.66, 0.16, 0.58), h=0.5, r=0.2, zone='burlap', yaw=0.4, lean=-0.1)
mound(b, (0.66, 0.58), 0.12, 0.1, 0.1, 'wool', seed=9, n=8, rings=2, y0=0.62, top=0.3)
stain(b, 0.2, 1.02, 0.18, zone='mud', seed=3)
m.anchor('nest', (CX, 0.25, CZ))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.stencil(m, D.hit(m, (0.4, H * 0.55, -3), D.BACK), 'NEST 1', (0.5, 0.2), fg=0xe5dbc3)
m.export()
