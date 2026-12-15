"""The Plant Pot (building 'plant_pot', 1 x 1 cell) without its plant: the game grows a local species in it (anchor
'plant', on the soil). A thrown terracotta pot with a rolled rim and a crack mended with wire, on a glazed saucer, the
saucer on a three-legged plank stand; dark soil with a few stones, a tin watering can beside it, spilled earth.
"""
import math

from lib import Model, PI, TAU
from _bio import mound, stain

MODELS = ['prop_pot']
m = Model('prop_pot', density=32, notes='plant pot; plant = where the game plants a local species')
b = m.body
SY = 0.2                      # stand top
# ---- the stand: a round plank top on three splayed legs, a ring stretcher
b.cyl(0.3, 0.04, at=(0, SY - 0.02, 0), zone='wood_dark', sides=10)
for k in range(3):
    a = TAU * k / 3 + 0.5
    b.tube([(math.cos(a) * 0.18, SY - 0.04, -math.sin(a) * 0.18), (math.cos(a) * 0.27, 0.0, -math.sin(a) * 0.27)], 0.025, zone='wood_dark', sides=5)
ring = [(math.cos(TAU * i / 9) * 0.22, 0.08, -math.sin(TAU * i / 9) * 0.22) for i in range(9)]
b.tube(ring, 0.01, zone='iron', sides=4, closed=True, caps=False)
# ---- the saucer and the pot (outer wall up, the rim rolled over, the inner wall down to the soil)
b.lathe([(0, SY), (0.24, SY), (0.27, SY + 0.04), (0.255, SY + 0.045), (0.225, SY + 0.012), (0, SY + 0.012)], zone='ceramic', sides=12)
P0 = SY + 0.012
prof = [(0, P0), (0.15, P0), (0.17, P0 + 0.04), (0.22, P0 + 0.34), (0.245, P0 + 0.36), (0.25, P0 + 0.4), (0.232, P0 + 0.42),
        (0.214, P0 + 0.4), (0.2, P0 + 0.33), (0, P0 + 0.33)]
b.lathe(prof, zone='terracotta', sides=12)
mound(b, (0, 0), 0.19, 0.19, 0.03, 'soil', seed=3, n=10, rings=2, lump=0.15, y0=P0 + 0.33, top=0.5)
for k, (x, z, r) in enumerate(((0.1, 0.06, 0.025), (-0.08, -0.1, 0.02))):
    b.lathe([(0, P0 + 0.34), (r, P0 + 0.345), (r * 0.8, P0 + 0.34 + r * 0.7), (0, P0 + 0.34 + r)], at=(x, 0, z), zone='gravel', sides=5, phase=k)
# the mended crack: a dark line down the side and two turns of wire round the pot
b.box((0.006, 0.2, 0.004), at=(0.0, P0 + 0.22, 0.212), rot=(0.12, 0, 0.1), zone='firebrick_soot')
for y in (P0 + 0.16, P0 + 0.28):
    r = 0.17 + (y - P0 - 0.04) / 0.3 * 0.05 + 0.006
    b.tube([(math.cos(TAU * i / 12) * r, y, -math.sin(TAU * i / 12) * r) for i in range(12)], 0.004, zone='iron', sides=3, closed=True, caps=False)
# ---- the watering can on the floor: a tin body, a spout with its rose, a handle
WX, WZ = 0.39, 0.33
b.lathe([(0, 0), (0.085, 0), (0.09, 0.018), (0.085, 0.17), (0.06, 0.2), (0, 0.2)], at=(WX, 0, WZ), zone='tin', sides=10)
b.tube([(WX, 0.05, WZ - 0.07), (WX, 0.15, WZ - 0.17), (WX, 0.22, WZ - 0.24)], 0.011, zone='tin', sides=5, r_end=0.007)
b.cyl(0.026, 0.018, at=(WX, 0.23, WZ - 0.25), rot=(-0.8, 0, 0), zone='brass', sides=8)
b.tube([(WX, 0.18, WZ + 0.05), (WX, 0.27, WZ + 0.03), (WX, 0.27, WZ - 0.03), (WX, 0.2, WZ - 0.05)], 0.007, zone='tin', sides=4)
stain(b, 0.0, 0.0, 0.42, zone='mud', seed=4)
stain(b, WX, WZ - 0.25, 0.1, zone='mud', seed=8)
m.anchor('plant', (0.0, P0 + 0.33, 0.0))
m.export(decimate=0.75)  # V9 4.1: props a little lower poly (the silhouette holds)
