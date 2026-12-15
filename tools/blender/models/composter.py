"""The Composter (factory building 'composter', 2 x 2 cells, outdoors): three slatted timber bays where dung and plant
waste rot hot. Posts with grooves hold drop-in front boards (the right bay's half out, for turning), heaps of
compost steam in the bays ('steam'), a lean-to of corrugated sheet on poles shades the back, a long-stem thermometer
stands in the hot heap. At the front a hand-cranked trommel (a drum sieve of mesh on a frame, 'part0', spinning about
x) screens the finished heap into a sack; its crank is the beast's work station ('work'). Dung is tipped into the first
bay ('in0'); filled sacks of fertilizer stand at the front left ('out'); 'lamp' is a lantern on the end post.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import plank, log, stencil, deco, work_station, gauge, weld, AX, AZ

MODELS = ['composter']
m = Model('composter', density=32, max_atlas=512, notes='composter; part0 = trommel (spin x)')
b = m.body
import _detail as D
D.recolor(m, {'wood_dark': 'wood_paint_teal', 'iron': 'iron_rusty'})
rnd = random.Random(3)
# ---- the ground: trodden earth with straw spilled, a drain gully
b.cyl(0.98, 0.03, at=(0, 0.015, 0), zone='soil', sides=16)
b.box((1.8, 0.02, 0.1), at=(0, 0.035, 0.3), zone='gravel')
# ---- the bays: four posts per side line, back and partition walls of nailed boards, drop-in front boards
BZ0, BZ1 = -0.85, 0.2       # bay back / front
XS = (-0.92, -0.31, 0.31, 0.92)
PH = 1.05
for x in XS:
    for z in (BZ0, BZ1):
        b.box((0.09, PH, 0.09), at=(x, PH / 2, z), zone='wood_dark', bevel=0.01)
    b.box((0.08, 0.08, 0.08), at=(x, PH + 0.04, BZ1), zone='wood_dark', bevel=0.012)
for i in range(5):
    y = 0.1 + i * 0.19
    plank(b, (-0.96, y, BZ0 - 0.06), (0.96, y, BZ0 - 0.06), w=0.15, t=0.024, up=(0, 0, -1), zone='wood' if i % 2 else 'wood_dark')
    for x in XS:
        plank(b, (x, y, BZ0 + 0.04), (x, y, BZ1 - 0.04), w=0.15, t=0.024, up=(1, 0, 0), zone='wood' if (i + int(x * 10)) % 2 else 'wood_dark', nails=x in (-0.92, 0.92))
# front boards: left and middle bays full, the right bay down to two
for k, (x0, x1, n) in enumerate(((-0.87, -0.36, 4), (-0.26, 0.26, 3), (0.36, 0.87, 2))):
    for i in range(n):
        y = 0.1 + i * 0.19
        b.box((x1 - x0 + 0.1, 0.16, 0.03), at=((x0 + x1) / 2, y, BZ1 + 0.06), zone='wood' if (i + k) % 2 else 'wood_dark', bevel=0.008)
    # the groove battens on the posts
for x in XS:
    for s in (-1, 1):
        b.box((0.02, PH - 0.1, 0.03), at=(x + s * 0.06, PH / 2, BZ1 + 0.09), zone='wood_dark')
stencil(m, b, '1', (-0.62, 0.52, BZ1 + 0.077), size=(0.2, 0.2), fg=0xe8e2cc)
stencil(m, b, '2', (0.0, 0.33, BZ1 + 0.077), size=(0.2, 0.2), fg=0xe8e2cc)
stencil(m, b, '3', (0.62, 0.15, BZ1 + 0.077), size=(0.2, 0.2), fg=0xe8e2cc)
# ---- the heaps: rough mounds of compost, straw on top of the fresh one, dung lumps
for k, (x, h, zn) in enumerate(((-0.62, 0.78, 'straw'), (0.0, 0.66, 'compost'), (0.62, 0.42, 'compost'))):
    prof = [(0.3, 0.02), (0.28, h * 0.5), (0.22, h * 0.8), (0.1, h), (0.0, h + 0.03)]
    b.lathe(prof, at=(x, 0, (BZ0 + BZ1) / 2), zone=zn, sides=8, phase=0.3 * k, zones=[zn, zn, 'compost' if k == 0 else zn, zn])
    b.box((0.58, 0.04, 0.96), at=(x, 0.03, (BZ0 + BZ1) / 2), zone='compost')
for i in range(6):
    a = rnd.uniform(0, TAU)
    b.box((0.08, 0.06, 0.07), at=(-0.62 + math.cos(a) * 0.12, 0.66 + rnd.uniform(0, 0.08), (BZ0 + BZ1) / 2 + math.sin(a) * 0.15), rot=(a, a, 0), zone='soil', bevel=0.02)
m.anchor('steam', (0.0, 0.75, (BZ0 + BZ1) / 2))
# the long-stem thermometer in the middle heap
b.cyl(0.008, 0.6, at=(0.08, 0.6, -0.3), rot=(0.25, 0, 0.1), zone='steel', sides=5)
gauge(m, b, (0.11, 0.9, -0.22), normal=(0, 0.3, 1), r=0.05, needle=1.6, zone='steel')
# ---- the lean-to roof over the back half: poles, a rafter pair, corrugated sheets
for x in (-0.95, 0.95):
    b.tube([(x, PH, BZ0 - 0.02), (x, 1.55, BZ0 - 0.02)], 0.04, zone='bark', sides=6)
    b.box((0.06, 0.08, 0.95), at=(x, 1.5, BZ0 + 0.4), rot=(-0.12, 0, 0), zone='wood_dark', bevel=0.008)
for k in range(3):
    x = -0.66 + k * 0.66
    b.box((0.7, 0.02, 1.0), at=(x, 1.56, BZ0 + 0.4), rot=(-0.12, 0, 0.01 * (k - 1)), zone='sheet_rust', bevel=0.004)
    for z in (BZ0, BZ0 + 0.8):
        b.bolt((x, 1.58 + (BZ0 - z) * 0.12 + 0.05, z), (0, 1, 0), 0.016, zone='iron')
# ---- the trommel at the front (part0): two end rings, mesh barrel, spider and axle, on a timber frame, crank
TX, TY, TZ = 0.25, 0.52, 0.62
for x in (TX - 0.45, TX + 0.45):
    for s in (-1, 1):
        b.box((0.06, TY + 0.06, 0.06), at=(x, (TY + 0.06) / 2, TZ + s * 0.16), rot=(s * 0.25, 0, 0), zone='wood_dark', bevel=0.008)
    b.box((0.06, 0.06, 0.4), at=(x, TY - 0.02, TZ), zone='wood_dark', bevel=0.008)
    b.box((0.1, 0.08, 0.08), at=(x, TY + 0.03, TZ), zone='iron', bevel=0.01)
tr = m.part('part0', pivot=(TX, TY, TZ))
tr.cyl(0.015, 1.06, at=(TX, TY, TZ), rot=AX, zone='steel', sides=6)
for x in (TX - 0.34, TX + 0.34):
    ring = [(x, TY + math.sin(TAU * k / 12) * 0.25, TZ + math.cos(TAU * k / 12) * 0.25) for k in range(12)]
    tr.tube(ring, 0.02, zone='iron', sides=4, closed=True, caps=False)
    for k in range(3):
        a = TAU * k / 3
        tr.tube([(x, TY, TZ), (x, TY + math.sin(a) * 0.25, TZ + math.cos(a) * 0.25)], 0.012, zone='iron', sides=4)
tr.cyl(0.24, 0.66, at=(TX, TY, TZ), rot=AX, zone='perf', sides=12, caps=(False, False))
for k in range(4):
    a = TAU * k / 4
    tr.box((0.68, 0.02, 0.02), at=(TX, TY + math.sin(a) * 0.245, TZ + math.cos(a) * 0.245), zone='iron')
tr.tube([(TX + 0.53, TY, TZ), (TX + 0.53, TY + 0.2, TZ), (TX + 0.62, TY + 0.2, TZ)], 0.014, zone='steel', sides=5)
tr.cyl(0.022, 0.12, at=(TX + 0.66, TY + 0.2, TZ), rot=AX, zone='wood', sides=6)
# the sack under the trommel's low end and the chute board
b.box((0.36, 0.03, 0.3), at=(TX - 0.25, 0.22, TZ), rot=(0, 0, 0.3), zone='wood', bevel=0.006)
b.lathe([(0, 0.03), (0.14, 0.03), (0.16, 0.2), (0.12, 0.3), (0.14, 0.34), (0.0, 0.3)], at=(TX - 0.55, 0, TZ), zone='fabric_ochre', sides=8)
work_station(m, b, (0.9, 0.72), (1, 0), w=0.3, d=0.26, y=0.03, zone='wood_dark', edge=None)
# ---- the full sacks at the front left (out); dung is tipped into the first bay (in0)
WX, WZ = -0.55, 0.62
for k in range(3):
    x, z = WX + (k % 2) * 0.22 - 0.1, WZ + (k // 2) * 0.2 - 0.06
    b.lathe([(0, 0.03), (0.12, 0.03), (0.14, 0.18), (0.11, 0.3), (0.05, 0.34), (0, 0.33)], at=(x, 0, z), zone='fabric_ochre', sides=8, phase=k)
    deco(m, b, 'stencil', (x, 0.18, z + 0.13), (0, 0, 1), size=(0.2, 0.2), text='F', fg=0x3a2a1a)
m.anchor('out', (WX, 0.35, WZ))
m.anchor('in0', (-0.62, 0.9, (BZ0 + BZ1) / 2))
# the pitchfork leaning on the left end post and a lantern (status lamp) on the right end post
b.tube([(-1.0, 0.03, 0.42), (-0.98, 1.2, 0.24)], 0.014, zone='wood', sides=5)
for k in range(3):
    b.tube([(-0.98 + (k - 1) * 0.03, 1.2, 0.24), (-0.98 + (k - 1) * 0.04, 1.42, 0.2)], 0.006, zone='iron', sides=4)
LX, LY, LZ = 0.92, 0.88, BZ1 + 0.14
b.tube([(LX, LY + 0.3, BZ1 + 0.05), (LX, LY + 0.3, LZ), (LX, LY + 0.2, LZ)], 0.01, zone='iron', sides=5, bend=0.02)
b.cyl(0.05, 0.03, at=(LX, LY + 0.17, LZ), zone='iron', sides=8, r2=0.025)
b.cyl(0.045, 0.02, at=(LX, LY - 0.06, LZ), zone='iron', sides=8)
lamp = m.part('lamp', pivot=(LX, LY + 0.05, LZ))
lamp.cyl(0.035, 0.15, at=(LX, LY + 0.05, LZ), zone='glow_white', sides=8)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear

m.export()
