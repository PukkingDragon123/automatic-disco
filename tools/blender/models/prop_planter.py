"""The Planter Box (building 'planterbox', 1 x 1 cell) without its plant: the game plants a local species in it
(anchor 'plant', on the soil). Three courses of nailed planks a side between corner posts, iron corner straps top and
bottom, a rim cap mitred round the top, a drainage gap at the foot; the soil is dark and lumpy with a few stones, a
hand trowel stuck in it and a label stake (a painted slat). Wet soil stains the planks under the rim.
"""
import math

from lib import Model, PI, TAU
from _factory import plank
from _bio import mound, stain

MODELS = ['prop_planter']
m = Model('prop_planter', density=32, notes='planter box; plant = where the game plants a local species')
b = m.body
X0 = 0.42
# ---- corner posts on little feet, iron corner straps
for sx in (-1, 1):
    for sz in (-1, 1):
        b.box((0.1, 0.5, 0.1), at=(sx * X0, 0.27, sz * X0), zone='wood_dark', bevel=0.01)
        b.box((0.11, 0.03, 0.11), at=(sx * X0, 0.01, sz * X0), zone='wood_dark', bevel=0.004)
        for y in (0.09, 0.42):
            b.box((0.112, 0.06, 0.112), at=(sx * X0, y, sz * X0), zone='iron', bevel=0.003)
            b.bolt((sx * X0, y, sz * (X0 + 0.057)), (0, 0, sz), 0.011)
            b.bolt((sx * (X0 + 0.057), y, sz * X0), (sx, 0, 0), 0.011)
# ---- the plank courses (nailed), wet stains under the rim
for k in range(3):
    y = 0.1 + k * 0.15
    for s in (-1, 1):
        plank(b, (-X0 + 0.05, y, s * X0), (X0 - 0.05, y, s * X0), w=0.14, t=0.04, up=(0, 0, 1), zone='wood_worn' if k == 1 else 'wood')
        plank(b, (s * X0, y, -X0 + 0.05), (s * X0, y, X0 - 0.05), w=0.14, t=0.04, up=(1, 0, 0), zone='wood' if k == 1 else 'wood_worn')
for s in (-1, 1):
    b.box((0.7, 0.12, 0.004), at=(0, 0.36, s * (X0 + 0.021)), zone='mud')
# ---- the rim cap
for s in (-1, 1):
    b.box((0.98, 0.04, 0.09), at=(0, 0.52, s * 0.445), zone='wood_dark', bevel=0.008)
    b.box((0.09, 0.04, 0.8), at=(s * 0.445, 0.52, 0), zone='wood_dark', bevel=0.008)
# ---- the soil: a lumpy surface, some stones, the trowel and the label stake
mound(b, (0, 0), 0.4, 0.4, 0.05, 'soil', seed=3, n=12, rings=2, lump=0.2, y0=0.44, top=0.5)
for k, (x, z, r) in enumerate(((0.27, 0.22, 0.04), (-0.28, -0.24, 0.035), (0.3, -0.27, 0.03), (-0.2, 0.3, 0.025))):
    b.lathe([(0, 0.46), (r, 0.47), (r * 0.9, 0.47 + r * 0.6), (r * 0.4, 0.47 + r * 0.95), (0, 0.47 + r)], at=(x, 0, z), zone='gravel', sides=5, phase=k)
TX, TZ = -0.26, 0.12
with b.at((TX, 0.5, TZ), (0.0, 0.6, -0.5)):
    b.box((0.07, 0.11, 0.008), at=(0, -0.03, 0), zone='steel', bevel=0.002)
    b.cyl(0.006, 0.05, at=(0, 0.04, 0), zone='steel', sides=4)
    b.cyl(0.016, 0.11, at=(0, 0.12, 0), zone='wood', sides=6)
b.box((0.05, 0.22, 0.012), at=(0.3, 0.56, 0.0), rot=(0, 0.3, 0.12), zone='paint_cream', bevel=0.002)
b.cyl(0.026, 0.008, at=(0.3, 0.64, 0.0), rot=(PI / 2, 0.3, 0.12), zone='paint_olive', sides=6)
stain(b, 0.0, 0.0, 0.6, zone='mud', seed=5, n=11)
m.anchor('plant', (0.0, 0.48, 0.0))
m.export(decimate=0.75)  # V9 4.1: props a little lower poly (the silhouette holds)
