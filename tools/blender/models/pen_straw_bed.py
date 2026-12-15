"""The Straw Bed (beast furniture 'straw_bed', 2 x 3 cells): a bedded stall a cow-sized beast lies down in lengthwise
(along z, facing out of the open front). A post-and-rail partition on the left (three posts on iron shoes, two rails, kick
boards), a breast board across the back, a low kerb plank on the right and a worn sill beam across the open front.
Deep straw fills it, pressed into a hollow where the beast lies, stalks spilling over the kerbs; a twine-bound bale
waits against the back board, a striped blanket hangs over the partition's top rail, a halter on a hook, a tin water
bucket in the back corner, a pitchfork leaning at the front post, a dung pat by the sill.
Anchors: 'bed' where the beast lies (on the straw), 'head' where its head goes.
"""
import math
import random

from lib import Model, PI
from _factory import plank, stencil, deco, plate
from _bio import mound, stalks, dung, stain, strap, post, bale, rope_coil, chain

MODELS = ['pen_straw_bed']
m = Model('pen_straw_bed', density=32, max_atlas=512, notes='straw bed (stall); bed = where the beast lies, head = its head end')
b = m.body
import _detail as D
D.recolor(m, {'wood_worn': 'wood_paint_red'})
rnd = random.Random(8)
XL, XR, ZB, ZF = -0.94, 0.94, -1.44, 1.42

# ---- the left partition: three posts, two rails, kick boards to 0.42 m
for z in (ZB, -0.05, ZF - 0.04):
    post(b, XL, z, 1.25, s=0.11, zone='wood_dark')
for y in (0.78, 1.14):
    plank(b, (XL + 0.065, y, ZB - 0.05), (XL + 0.065, y, ZF), w=0.13, t=0.035, up=(1, 0, 0), zone='wood')
for k in range(3):
    plank(b, (XL + 0.065, 0.08 + k * 0.14, ZB), (XL + 0.065, 0.08 + k * 0.14, ZF - 0.08), w=0.13, t=0.03, up=(1, 0, 0), zone='wood_worn' if k == 0 else 'wood', nails=True)
# iron rail brackets (straps bent round the posts)
for z in (ZB, -0.05, ZF - 0.04):
    for y in (0.78, 1.14):
        b.box((0.13, 0.05, 0.13), at=(XL + 0.01, y, z), zone='iron', bevel=0.004)
# ---- the back: a breast board of two planks between the left post and a right corner post; the right kerb
post(b, XR, ZB, 0.62, s=0.1, zone='wood_dark')
for k in range(3):
    plank(b, (XL, 0.1 + k * 0.15, ZB + 0.07), (XR, 0.1 + k * 0.15, ZB + 0.07), w=0.14, t=0.035, up=(0, 0, 1), zone='wood' if k % 2 else 'wood_worn')
plank(b, (XR - 0.02, 0.1, ZB + 0.1), (XR - 0.02, 0.1, ZF), w=0.18, t=0.05, up=(1, 0, 0), zone='wood_worn', nails=False)
for z in (-0.9, 0.0, 0.9):
    b.box((0.05, 0.22, 0.05), at=(XR + 0.04, 0.11, z), zone='wood_dark', bevel=0.004)
    b.bolt((XR + 0.068, 0.15, z), (1, 0, 0), 0.013, zone='iron')
# ---- the front sill beam the beast steps over, its top worn pale
b.box((XR - XL + 0.06, 0.14, 0.14), at=(0, 0.07, ZF), zone='wood_worn', bevel=0.02)
for x in (-0.6, 0.6):
    b.box((0.05, 0.015, 0.15), at=(x, 0.145, ZF), zone='iron')
    b.bolt((x, 0.15, ZF + 0.04), (0, 1, 0), 0.012, zone='iron')
b.box((0.02, 0.2, 0.44), at=(XL - 0.066, 0.96, ZF - 0.36), zone='wood', bevel=0.004)
stencil(m, b, 'BED', (XL - 0.077, 0.96, ZF - 0.36), (-1, 0, 0), size=(0.4, 0.17), fg=0xe8e2cc)

# ---- the straw: a deep bed pressed into a hollow where the beast lies, a fresh heap at the back, loose stalks
mound(b, (-0.02, -0.05), 0.9, 1.4, 0.3, 'bedding', seed=3, n=14, rings=5, lump=0.1, top=0.55, sag=0.12)
mound(b, (0.35, -1.05), 0.48, 0.32, 0.42, 'bedding', seed=5, n=10, rings=3, lump=0.18, top=0.25)
mound(b, (-0.55, 0.9), 0.38, 0.45, 0.34, 'bedding', seed=6, n=10, rings=3, lump=0.16, top=0.3)
stalks(b, (-0.02, -0.05), 0.9, 1.4, 0.24, 120, seed=9, zone='straw', spill=1.12)
stalks(b, (0.0, ZF + 0.12), 0.8, 0.1, 0.0, 16, seed=10, zone='straw', spill=1.0)
# the bale against the back board, and a forkful of hay on it
bale(b, (-0.42, 0.18, ZB + 0.32), size=(0.82, 0.4, 0.44), yaw=0.04, zone='bedding')
mound(b, (-0.42, ZB + 0.32), 0.3, 0.18, 0.12, 'hay', seed=12, n=8, rings=2, y0=0.56, top=0.3)

# ---- the blanket over the top rail (two stripes), the halter on a hook, the bucket, the fork
by = 1.14
strap(b, [(XL + 0.32, 0.6, 0.0), (XL + 0.2, 0.95, 0.0), (XL + 0.08, 1.2, 0.0), (XL - 0.06, 1.2, 0.0), (XL - 0.18, 0.96, 0.0), (XL - 0.26, 0.66, 0.0)],
      w=0.72, t=0.025, zone='blanket', across=(0, 0, 1))
for zz in (-0.22, 0.22):
    deco(m, b, 'band', (XL + 0.23, 0.9, zz), (0.9, 0.35, 0), size=(0.1, 0.7), fg=0xe0cfa6, up=(0, 0, 1))
b.bolt((XL + 0.06, 1.0, ZB + 0.25), (1, 0, 0), 0.016, zone='iron')
rope_coil(b, (XL + 0.1, 1.0, ZB + 0.25), r=0.13, turns=2, thick=0.022, zone='leather', axis_up=False)
chain(b, (XL + 0.1, 0.88, ZB + 0.25), (XL + 0.12, 0.55, ZB + 0.3), link=0.045, r=0.005)
b.lathe([(0, 0.0), (0.13, 0.0), (0.15, 0.02), (0.17, 0.3), (0.162, 0.3), (0.142, 0.03), (0, 0.03)], at=(0.62, 0, ZB + 0.26), zone='tin', sides=10)
b.cyl(0.15, 0.01, at=(0.62, 0.24, ZB + 0.26), zone='water', sides=10)
b.tube([(0.47, 0.28, ZB + 0.26), (0.55, 0.5, ZB + 0.26), (0.69, 0.5, ZB + 0.26), (0.77, 0.28, ZB + 0.26)], 0.006, zone='iron', sides=4)
b.tube([(XL + 0.14, 0.02, ZF - 0.32), (XL + 0.12, 1.3, ZF - 0.12)], 0.016, zone='wood', sides=5)
for k in range(4):
    b.tube([(XL + 0.12 + (k - 1.5) * 0.03, 1.3, ZF - 0.12), (XL + 0.12 + (k - 1.5) * 0.045, 1.33, ZF - 0.08), (XL + 0.12 + (k - 1.5) * 0.045, 1.55, ZF - 0.05)], 0.005, zone='iron', sides=3)
b.box((0.16, 0.03, 0.03), at=(XL + 0.12, 1.3, ZF - 0.12), zone='iron')

# ---- a dung pat and a wet patch by the sill, a dark trodden stain where the beast gets up
dung(b, 0.45, ZF - 0.28, r=0.13, seed=14, y0=0.12)
stain(b, 0.2, ZF + 0.22, 0.32, zone='mud', seed=15)
m.anchor('bed', (0.0, 0.22, -0.05))
m.anchor('head', (0.0, 0.5, ZF - 0.35))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.stencil(m, D.hit(m, (-0.3, 0.35, 3), D.FRONT), 'STALL', (0.6, 0.2), fg=0xe5dbc3)
m.export(decimate=0.75)  # V9 4.1: props a little lower poly (the silhouette holds)
