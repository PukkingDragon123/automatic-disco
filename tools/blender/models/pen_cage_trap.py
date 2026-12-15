"""The Cage Trap (beast furniture 'cage_trap', 2 x 2 cells, outdoors): a live box trap for a medium beast. A timber sill
frame on the ground, corner posts and a top frame, iron bars through the rails on the sides and back (a flat bar
stiffener half way up), barred roof. The guillotine door runs in two tall steel channels at the front and is set
open (raised) on its latch; a trip arm on a pivot over the roof holds it, its cord running back down to the bait
hook over the treadle plate inside, where a tin pan of fodder is the bait. Four lifting eyes at the top corners for
the pod's drone. A stencilled LIVE TRAP board, mud on the sills. Node 'door' is the drop door (raised); anchors:
'bait' (the pan), 'in' (just inside the door).
"""
import math
import random

from lib import Model, PI, TAU
from _factory import stencil, deco, plate, weld
from _bio import mound, stalks, stain, post, rot_to

MODELS = ['pen_cage_trap']
m = Model('pen_cage_trap', density=32, notes='cage trap; door = the drop door (raised), bait = bait pan, in = inside the door')
b = m.body
import _detail as D
D.recolor(m, {'wood_dark': 'wood_paint_ochre', 'paint_dark': 'enamel_orange'})
W, D, H = 1.84, 1.84, 1.42
x0, z0 = W / 2, D / 2
# ---- sills, posts, top frame
for s in (-1, 1):
    b.box((0.12, 0.14, D + 0.12), at=(s * x0, 0.07, 0), zone='wood_dark', bevel=0.012)
    b.box((W - 0.12, 0.14, 0.12), at=(0, 0.07, s * z0), zone='wood_dark', bevel=0.012)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.box((0.1, H, 0.1), at=(sx * x0, H / 2 + 0.02, sz * z0), zone='wood_dark', bevel=0.01)
        b.box((0.13, 0.12, 0.13), at=(sx * x0, 0.2, sz * z0), zone='iron', bevel=0.003)
        b.box((0.13, 0.1, 0.13), at=(sx * x0, H - 0.04, sz * z0), zone='iron', bevel=0.003)
for s in (-1, 1):
    b.box((0.1, 0.1, D), at=(s * x0, H + 0.02, 0), zone='wood_dark', bevel=0.01)
    b.box((W, 0.1, 0.1), at=(0, H + 0.02, s * z0), zone='wood_dark', bevel=0.01)
# mud on the sills
for s in (-1, 1):
    b.box((0.124, 0.05, D * 0.7), at=(s * x0, 0.03, 0.1), zone='mud', bevel=0.01)
# ---- the bars: sides and back, through the sill and top rail, a flat bar stiffener at mid height
YB, YT = 0.14, H - 0.03
for k in range(1, 11):
    t = -z0 + k * D / 11
    for s in (-1, 1):
        b.tube([(s * x0, YB, t), (s * x0, YT, t)], 0.011, zone='iron', sides=5)
for k in range(1, 11):
    t = -x0 + k * W / 11
    b.tube([(t, YB, -z0), (t, YT, -z0)], 0.011, zone='iron', sides=5)
for y in (0.62, 1.0):
    for s in (-1, 1):
        b.box((0.05, 0.05, D - 0.1), at=(s * x0, y, 0), zone='steel_dark', bevel=0.004)
        b.bolts([(s * (x0 + 0.027), y, -z0 + 0.3), (s * (x0 + 0.027), y, z0 - 0.3)], (s, 0, 0), 0.013)
    b.box((W - 0.1, 0.05, 0.05), at=(0, y, -z0), zone='steel_dark', bevel=0.004)
# the front, either side of the door: bars between the corner posts and the door channels
for s in (-1, 1):
    for k in range(3):
        t = s * (0.52 + (k + 0.5) * (x0 - 0.57) / 3)
        b.tube([(t, YB, z0), (t, YT, z0)], 0.011, zone='iron', sides=5)
    b.box((x0 - 0.52, 0.05, 0.05), at=(s * (0.52 + x0) / 2, 0.8, z0), zone='steel_dark', bevel=0.004)
# the roof: bars across, two straps
for k in range(1, 9):
    t = -x0 + k * W / 9
    b.tube([(t, H + 0.075, -z0), (t, H + 0.075, z0)], 0.011, zone='iron', sides=5)
for z in (-0.45, 0.45):
    b.box((W, 0.012, 0.06), at=(0, H + 0.088, z), zone='steel_dark')
# lifting eyes at the four top corners
for sx in (-1, 1):
    for sz in (-1, 1):
        cx, cz = sx * (x0 - 0.02), sz * (z0 - 0.02)
        b.box((0.08, 0.02, 0.08), at=(cx, H + 0.08, cz), zone='steel_dark', bevel=0.004)
        ring = [(cx + math.cos(TAU * i / 8) * 0.045, H + 0.14 + math.sin(TAU * i / 8) * 0.045, cz) for i in range(8)]
        b.tube(ring, 0.01, zone='steel', sides=4, closed=True, caps=False)

# ---- the door channels (tall), the door itself (raised: set), the latch
CH = 2.26
for s in (-1, 1):
    b.channel((s * 0.52, 0.0, z0 + 0.06), (s * 0.52, CH, z0 + 0.06), w=0.05, h=0.07, t=0.006, zone='paint_dark', up=(0, 0, 1))
    weld(b, [(s * 0.52 - 0.03, H + 0.06, z0 + 0.02), (s * 0.52 + 0.03, H + 0.06, z0 + 0.02)])
b.box((1.1, 0.06, 0.07), at=(0, CH + 0.02, z0 + 0.06), zone='paint_dark', bevel=0.006)
dr = m.part('door', pivot=(0, 1.3, z0 + 0.06))
DY0, DY1 = 1.24, 2.2
dr.box((0.98, 0.05, 0.03), at=(0, DY0, z0 + 0.06), zone='steel_dark', bevel=0.004)
dr.box((0.98, 0.05, 0.03), at=(0, DY1, z0 + 0.06), zone='steel_dark', bevel=0.004)
for s in (-1, 1):
    dr.box((0.05, DY1 - DY0, 0.03), at=(s * 0.47, (DY0 + DY1) / 2, z0 + 0.06), zone='steel_dark', bevel=0.004)
for k in range(1, 7):
    t = -0.47 + k * 0.94 / 7
    dr.tube([(t, DY0, z0 + 0.06), (t, DY1, z0 + 0.06)], 0.01, zone='iron', sides=4)
dr.box((0.92, 0.18, 0.02), at=(0, DY0 + 0.12, z0 + 0.06), zone='wood_dark', bevel=0.004)
deco(m, dr, 'hazard', (0, DY0 + 0.12, z0 + 0.071), (0, 0, 1), size=(0.9, 0.16))
# ---- the trip arm on its pivot post over the roof, the cord to the door, the cord to the bait hook
PX, PZ = 0.0, 0.1
b.box((0.08, 0.34, 0.08), at=(PX, H + 0.24, PZ), zone='wood_dark', bevel=0.008)
b.box((0.12, 0.04, 0.12), at=(PX, H + 0.09, PZ), zone='iron')
b.cyl(0.02, 0.12, at=(PX, H + 0.38, PZ), rot=(0, 0, PI / 2), zone='steel', sides=6)
b.box((0.05, 0.05, 1.2), at=(PX, H + 0.42, PZ + 0.18), rot=(0.08, 0, 0), zone='wood', bevel=0.006)
b.cable((PX, H + 0.47, z0 + 0.1), (0, DY1 + 0.03, z0 + 0.06), r=0.005, sag=0.02, zone='rope')
b.cable((PX, H + 0.38, PZ - 0.42), (0.0, 0.62, -0.42), r=0.005, sag=0.0, zone='rope')
# the bait: a hook on the cord, a treadle plate, a tin pan of fodder
b.box((0.6, 0.012, 0.5), at=(0, 0.02, -0.42), zone='tread', bevel=0.004)
b.tube([(0.0, 0.62, -0.42), (0.0, 0.55, -0.42), (0.03, 0.52, -0.42)], 0.005, zone='steel', sides=4)
b.lathe([(0, 0.03), (0.22, 0.03), (0.25, 0.1), (0.24, 0.1), (0.21, 0.04), (0, 0.04)], at=(0.0, 0, -0.42), zone='tin', sides=12)
mound(b, (0.0, -0.42), 0.2, 0.2, 0.08, 'fodder', seed=5, n=9, rings=2, y0=0.04, top=0.3)
stalks(b, (0.0, -0.42), 0.2, 0.2, 0.08, 10, seed=6, zone='hay', y0=0.04, spill=1.3)
# the ground inside: trodden earth, a few stalks; the board on the front right
stain(b, 0.2, 0.1, 0.6, zone='mud', seed=8)
b.box((0.02, 0.22, 0.54), at=(x0 + 0.07, 0.9, 0.2), zone='wood', bevel=0.004)
stencil(m, b, 'TRAP', (x0 + 0.081, 0.9, 0.2), (1, 0, 0), size=(0.5, 0.18), fg=0xe8e2cc)
m.anchor('bait', (0.0, 0.1, -0.42))
m.anchor('in', (0.0, 0.0, 0.3))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.stencil(m, D.hit(m, (-3, 0.9, 0.0), D.LEFT), 'TRAP', (0.5, 0.2), fg=0x1e232c)
# V9 4.2: bodged together: copper wire lashed and zip-tied where the bars cross the stiffeners
import _diy as DY  # noqa: E402
for s in (-1, 1):
    for k in (2, 5, 8):
        DY.lash(b, (s * x0, 0.67, -z0 + k * 1.84 / 11), "y", r=0.012, turns=3, wire=0.005)
    for k in (3, 7, 10):
        DY.ztie(b, (s * x0, 1.05, -z0 + k * 1.84 / 11), "y", r=0.011, ang=s * 1.57, zone='ziptie_white')
for k in (2, 6, 9):
    DY.ztie(b, (-x0 + k * W / 11, 0.67, -z0), 'y', r=0.011, ang=3.14, zone='ziptie_white')
m.export()
