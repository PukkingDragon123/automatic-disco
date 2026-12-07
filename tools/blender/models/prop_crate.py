"""Crates: 'prop_crate' is the storage crate (building 'crate', 1 x 1): a nailed plank crate with end battens, iron
corner straps, rope handles and a hinged lid propped half open on its stay, sacking and a tool inside, stencilled.
'prop_crate_vials' is a sample crate for the labs (open top): straw packing, a wooden divider grid and glass vials
standing in it, two more in the straw, its lid leaning against it.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, stencil
from _bio import crate_box, vial, mound, stalks, stain

MODELS = ['prop_crate', 'prop_crate_vials']

# ---- the storage crate
m = Model('prop_crate', density=32, notes='storage crate, lid propped open')
b = m.body
W, H, D = 0.86, 0.6, 0.72
crate_box(b, (0, 0.06, 0), size=(W, H, D), open_top=True)
for x in (-W / 2 + 0.1, 0, W / 2 - 0.1):
    b.box((0.08, 0.06, D + 0.04), at=(x, 0.03, 0), zone='wood_dark', bevel=0.006)    # skids
stencil(m, b, 'STORE', (0, 0.06 + H * 0.5, D / 2 + 0.024), (0, 0, 1), size=(0.6, 0.17), fg=0x2a2418)
# the hinged lid, propped open at about 70 degrees on an iron stay
LY = 0.06 + H
with b.at((0, LY, -D / 2), (-1.2, 0, 0)):
    for k in range(3):
        b.box((W + 0.01, 0.022, D / 3 - 0.006), at=(0, 0.011, D / 6 + k * D / 3), zone='wood' if k % 2 else 'wood_dark', bevel=0.004)
    for x in (-W / 2 + 0.1, W / 2 - 0.1):
        b.box((0.06, 0.02, D - 0.04), at=(x, -0.01, D / 2), zone='wood_dark', bevel=0.003)
    for x in (-W / 2 + 0.16, W / 2 - 0.16):
        b.box((0.05, 0.006, 0.16), at=(x, 0.025, 0.08), zone='iron')
b.tube([(W / 2 - 0.03, LY - 0.02, -D / 2 + 0.2), (W / 2 - 0.03, LY + 0.3, -D / 2 + 0.1)], 0.007, zone='iron', sides=4)
for x in (-W / 2 + 0.16, W / 2 - 0.16):
    b.cyl(0.014, 0.06, at=(x, LY, -D / 2 - 0.01), rot=(0, 0, PI / 2), zone='iron', sides=6)
# inside: sacking and a crowbar
mound(b, (0, 0.05), W / 2 - 0.06, D / 2 - 0.08, 0.1, 'burlap', seed=3, n=10, rings=2, lump=0.25, y0=0.06 + H - 0.2, top=0.4)
b.cyl(0.012, 0.7, at=(0.1, 0.06 + H - 0.05, 0.05), rot=(0.25, 0.5, PI / 2 - 0.15), zone='paint_red', sides=5)
stain(b, 0, 0, 0.52, zone='mud', seed=4)
m.export()

# ---- the sample crate (vials in straw)
m = Model('prop_crate_vials', density=32, notes='sample crate: vials in straw, open')
b = m.body
W, H, D = 0.6, 0.34, 0.44
crate_box(b, (0, 0, 0), size=(W, H, D), open_top=True)
deco(m, b, 'warn', (-0.12, H * 0.5, D / 2 + 0.014), (0, 0, 1), size=(0.14, 0.14))
deco(m, b, 'band', (0.1, H * 0.5, D / 2 + 0.014), (0, 0, 1), size=(0.2, 0.05), fg=0x8a3020)
mound(b, (0, 0), W / 2 - 0.03, D / 2 - 0.03, 0.04, 'straw', seed=6, n=10, rings=2, lump=0.2, y0=H - 0.07, top=0.5)
stalks(b, (0, 0), W / 2, D / 2, 0.04, 26, seed=7, zone='straw', y0=H - 0.05, length=(0.08, 0.16), spill=1.15)
# the divider grid
for k in range(1, 4):
    b.box((0.008, 0.1, D - 0.05), at=(-W / 2 + k * W / 4, H - 0.06, 0), zone='plywood')
b.box((W - 0.05, 0.1, 0.008), at=(0, H - 0.06, 0), zone='plywood')
fl = ['vial_red', 'vial_teal', 'vial_amber', 'vial_green', 'vial_violet', 'vial_red', 'vial_teal', 'vial_amber']
for k in range(8):
    x, z = -W / 2 + (k % 4 + 0.5) * W / 4, (k // 4 - 0.5) * D / 2
    vial(b, (x, H - 0.06, z), r=0.024, h=0.17, fluid=fl[k], fill=0.78, cap='rubber' if k % 3 else 'plastic_red', sides=7)
# the lid leaning on its end, and two vials lying in the straw beside
with b.at((W / 2 + 0.06, 0, 0), (0, 0, 0.22)):
    for k in range(3):
        b.box((0.022, H + 0.05, D / 3 - 0.006), at=(0, (H + 0.05) / 2, -D / 3 + k * D / 3), zone='wood' if k % 2 else 'wood_dark', bevel=0.004)
    b.box((0.018, 0.06, D), at=(-0.02, 0.1, 0), zone='wood_dark', bevel=0.003)
mound(b, (-0.36, 0.22), 0.14, 0.1, 0.04, 'straw', seed=8, n=7, rings=2, lump=0.3, top=0.4)
for k, (x, z, a) in enumerate(((-0.38, 0.2, 0.4), (-0.32, 0.27, -0.6))):
    with b.at((x, 0.05, z), (0, a, PI / 2)):
        vial(b, (0, -0.08, 0), r=0.024, h=0.17, fluid='vial_teal' if k else 'vial_green', fill=0.6, cap='rubber', sides=7)
m.export()
