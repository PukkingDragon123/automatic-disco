"""The Shearing Post (prop / building 'shearing_post', 2 x 1 cells): where a wool beast is held and shorn. A
slatted timber platform (the beast stands lengthwise on it, along x) on bearers; at its +x end a heavy post pair with a
neck bail: two upright bars that close round the neck in a slot (the movable bar on a pivot at the foot, a latch
bar with a notched rack at the top), tall enough for a Longstride's neck, padded with sacking where it bears. A side
rail on the far side for the shearer to lean the beast on, a wool sack hung open on its square frame at the -x end,
fleece tufts on the slats and floor, hand shears and a comb on a nail in the post, a tin of tar for nicks. Anchors:
'work' (the beast's spot, the platform's centre), 'head' (the neck in the bail), 'out' (the wool sack's mouth).
"""
import math
import random

from lib import Model, PI, TAU
from _factory import plank, stencil, deco
from _bio import mound, stalks, stain, post, sack, strap, buckle, rope_coil

MODELS = ['pen_shearing_post']
m = Model('pen_shearing_post', density=32, notes='shearing post: slatted stand + neck bail; work = beast spot, head = neck, out = wool sack')
b = m.body
import _detail as D
D.recolor(m, {'wood_dark': 'wood_paint_blue', 'wood_worn': 'wood_paint_red'})
rnd = random.Random(9)
PX0, PX1, PZ, PY = -0.76, 0.66, 0.36, 0.16       # platform x span, half depth, top height
# ---- the platform: bearers, slats across, an edge board, wool tufts caught on it
for z in (-PZ + 0.06, 0.0, PZ - 0.06):
    b.box((PX1 - PX0, 0.1, 0.09), at=((PX0 + PX1) / 2, 0.05, z), zone='wood_dark', bevel=0.01)
n = 11
for k in range(n):
    x = PX0 + 0.06 + k * (PX1 - PX0 - 0.12) / (n - 1)
    plank(b, (x, PY - 0.02, -PZ), (x, PY - 0.02, PZ), w=0.1, t=0.04, up=(0, 1, 0), zone='wood_worn' if k % 3 else 'wood')
for s in (-1, 1):
    b.box((PX1 - PX0, 0.06, 0.035), at=((PX0 + PX1) / 2, PY - 0.02, s * (PZ + 0.02)), zone='wood_dark', bevel=0.006)
for k in range(7):
    mound(b, (rnd.uniform(PX0 + 0.1, PX1 - 0.1), rnd.uniform(-PZ + 0.1, PZ - 0.1)), rnd.uniform(0.06, 0.12), rnd.uniform(0.05, 0.09), 0.04,
          'wool', seed=10 + k, n=7, rings=2, lump=0.35, y0=PY, top=0.4)
for k in range(5):
    mound(b, (rnd.uniform(-0.9, 0.9), rnd.choice((-1, 1)) * rnd.uniform(0.42, 0.48)), rnd.uniform(0.04, 0.08), 0.04, 0.03,
          'wool', seed=30 + k, n=6, rings=2, lump=0.35, top=0.3)
stain(b, -0.1, 0.0, 0.8, zone='dung_stain', seed=2, n=12)
# ---- the bail: two heavy posts at +x with a top beam and a sill; the fixed bar, the swinging bar on its foot pivot,
# the notched latch rack on top, sacking pads where the neck bears
BX, BH = 0.86, 2.04
for s in (-1, 1):
    post(b, BX, s * 0.4, BH, s=0.12, zone='wood_dark', cap=True)
b.box((0.14, 0.14, 0.98), at=(BX, BH - 0.04, 0), zone='wood_dark', bevel=0.012)
b.box((0.16, 0.14, 0.92), at=(BX, 0.07, 0), zone='wood_dark', bevel=0.012)
for s in (-1, 1):
    b.box((0.13, 0.16, 0.012), at=(BX, BH - 0.04, s * 0.495), zone='iron')
    b.bolts([(BX - 0.03, BH - 0.04, s * 0.502), (BX + 0.03, BH - 0.04, s * 0.502)], (0, 0, s), 0.014)
b.box((0.08, BH - 0.2, 0.08), at=(BX, 0.14 + (BH - 0.2) / 2, -0.17), zone='wood', bevel=0.01)       # the fixed bar
with b.at((BX, 0.16, 0.06), (0.2, 0, 0)):                                                                # the swinging bar, opened
    b.box((0.08, BH - 0.24, 0.08), at=(0, (BH - 0.24) / 2, 0), zone='wood', bevel=0.01)
    b.cyl(0.03, 0.18, at=(0, 0.0, 0), rot=(0, 0, PI / 2), zone='iron', sides=6)
    for y in (0.7, 1.05, 1.4):
        b.box((0.09, 0.22, 0.03), at=(0, y, -0.05), zone='burlap', bevel=0.012)
for y in (0.7, 1.05, 1.4):
    b.box((0.09, 0.22, 0.03), at=(BX, y, -0.12), zone='burlap', bevel=0.012)
    b.bolt((BX + 0.046, y + 0.09, -0.12), (1, 0, 0), 0.01)
b.box((0.05, 0.04, 0.62), at=(BX - 0.08, BH - 0.17, 0.1), zone='iron', bevel=0.004)
for k in range(6):
    b.box((0.052, 0.03, 0.02), at=(BX - 0.08, BH - 0.14, -0.1 + k * 0.08), zone='steel_dark')
b.cyl(0.012, 0.18, at=(BX - 0.08, BH - 0.12, 0.38), zone='steel', sides=5)
# hand shears and a comb on a nail, a tar tin on the sill
NX = BX - 0.07
b.cyl(0.006, 0.06, at=(NX, 1.32, -0.4), rot=(0, 0, PI / 2), zone='iron', sides=4)
with b.at((NX - 0.02, 1.2, -0.4), (0, 0, 0.1)):
    for s in (-1, 1):
        b.box((0.006, 0.24, 0.03), at=(0, -0.08, s * 0.018), rot=(s * 0.08, 0, 0), zone='chrome', bevel=0.002)
    b.tube([(0, 0.04, -0.02), (0, 0.12, -0.03), (0, 0.15, 0.0), (0, 0.12, 0.03), (0, 0.04, 0.02)], 0.008, zone='steel', sides=4)
b.box((0.01, 0.06, 0.2), at=(NX - 0.01, 0.95, -0.4), zone='steel', bevel=0.002)
for k in range(9):
    b.box((0.008, 0.06, 0.006), at=(NX - 0.012, 0.9, -0.48 + k * 0.02), zone='steel')
b.cyl(0.07, 0.1, at=(BX - 0.2, 0.05, 0.42), zone='tin', sides=10)
b.cyl(0.062, 0.01, at=(BX - 0.2, 0.1, 0.42), zone='firebrick_soot', sides=10)
b.cyl(0.006, 0.18, at=(BX - 0.18, 0.15, 0.42), rot=(0.4, 0, 0.3), zone='wood', sides=4)
# ---- the side rail along the far (-z) side, the lean board
for x in (PX0 + 0.06, (PX0 + PX1) / 2, PX1 - 0.06):
    b.box((0.08, 1.0, 0.08), at=(x, 0.5, -PZ - 0.08), zone='wood_dark', bevel=0.008)
    b.box((0.1, 0.08, 0.1), at=(x, 0.04, -PZ - 0.08), zone='iron', bevel=0.003)
for y in (0.6, 0.95):
    plank(b, (PX0, y, -PZ - 0.04), (PX1, y, -PZ - 0.04), w=0.19 if y < 0.7 else 0.12, t=0.035, up=(0, 0, 1), zone='wood_worn')
mound(b, (-0.2, -PZ - 0.04), 0.1, 0.03, 0.04, 'wool', seed=50, n=6, rings=1, lump=0.3, y0=0.98, top=0.3)
deco(m, b, 'hazard', (0.0, 0.6, -PZ - 0.0215), (0, 0, 1), size=(0.5, 0.12))
# ---- the wool sack on its square frame at -x: four legs, a top frame holding the sack's mouth open
SX = -0.95
for sx in (-1, 1):
    for sz in (-1, 1):
        b.tube([(SX + sx * 0.04, 0.0, sz * 0.2), (SX + sx * 0.04, 0.95, sz * 0.2)], 0.018, zone='wood_dark', sides=5)
b.frame([(SX - 0.04, 0.95, -0.2), (SX + 0.04, 0.95, -0.2), (SX + 0.04, 0.95, 0.2), (SX - 0.04, 0.95, 0.2)], s=0.035, zone='wood_dark')
with b.at((SX, 0.12, 0), (0, PI / 2, 0), scale=(1, 1, 0.3)):
    b.lathe([(0, 0.0), (0.16, 0.0), (0.2, 0.08), (0.22, 0.4), (0.2, 0.7), (0.19, 0.84), (0.185, 0.84), (0.19, 0.7), (0, 0.7)], zone='burlap', sides=10)
mound(b, (SX, 0.0), 0.05, 0.16, 0.08, 'wool', seed=60, n=8, rings=2, lump=0.3, y0=0.92, top=0.5)
m.anchor('work', ((PX0 + PX1) / 2, PY, 0.0))
m.anchor('head', (BX + 0.1, 1.3, -0.05))
m.anchor('out', (SX, 0.95, 0.0))
m.export()
