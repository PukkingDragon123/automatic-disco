"""The Trough (beast furniture 'trough', 2 x 1 cells): a feed trough sized for cow-sized beasts (rim at 0.66 m, a
Longstride reaches the rack). Sawn planks in a V (a bottom board, two sloping boards each side) closed by end boards,
held by three iron bands bolted through, its front rim capped with angle iron the beasts' chins have rubbed bright.
It sits on two splayed timber trestles tied by a stretcher. Behind it a hay rack of iron rods between two posts,
stuffed with hay; fodder lies in the trough and spills on the floor, a tin scoop hangs on the right post, a dung pat
by the left leg. Anchors: 'in0' where haulers tip fodder, 'eat' where a beast's head goes (in front, on the floor).
"""
import math

from lib import Model, PI, TAU
from _factory import plank, stencil, deco, weld
from _bio import mound, stalks, dung, stain, strap, post, rot_to, bundle, _tri

MODELS = ['pen_trough']
m = Model('pen_trough', density=32, max_atlas=512, notes='trough; in0 = fodder drop, eat = head position (floor, front)')
b = m.body
import _detail as D
D.recolor(m, {'wood_dark': 'wood_paint_teal', 'wood_worn': 'wood_paint_red'})
ZC = 0.06                 # the trough's centre line (z)
YB = 0.40                 # underside of the bottom board
TH = 0.04                 # board thickness
HB = 0.13                 # half width of the bottom board
DZ, DY = 0.19, 0.25       # a side's run out and up from the bottom edge to the rim
L = 1.88                  # length along x
ang = math.atan2(DZ, DY)
slope = math.hypot(DZ, DY)

# ---- the trestles: two splayed legs each side, a saddle under the trough, a stretcher between them
for x in (-0.7, 0.7):
    for s in (-1, 1):
        b.box((0.07, 0.46, 0.07), at=(x, 0.2, ZC + s * 0.24), rot=(-s * 0.32, 0, 0), zone='wood_dark', bevel=0.008)
        b.box((0.11, 0.03, 0.12), at=(x, 0.015, ZC + s * 0.31), zone='iron', bevel=0.004)
    b.box((0.08, 0.07, 0.56), at=(x, YB - 0.035, ZC), zone='wood_dark', bevel=0.008)
    for s in (-1, 1):
        b.bolt((x + 0.045, YB - 0.035, ZC + s * 0.2), (1, 0, 0), 0.014, zone='iron')
    b.box((0.06, 0.06, 0.44), at=(x, 0.14, ZC), zone='wood_dark', bevel=0.006)
b.box((1.4, 0.06, 0.06), at=(0, 0.14, ZC), zone='wood_dark', bevel=0.006)
for x in (-0.7, 0.7):
    b.bolt((x - math.copysign(0.07, x), 0.14, ZC + 0.032), (0, 0, 1), 0.012, zone='iron')

# ---- the trough: bottom board, two boards up each sloping side, end boards
b.box((L, TH, 2 * HB + 0.02), at=(0, YB + TH / 2, ZC), zone='wood_worn', bevel=0.005)
for s in (-1, 1):
    nz, ny = s * math.cos(ang), -math.sin(ang)          # the board's outward normal (z, y)
    for k, f in enumerate((0.27, 0.76)):
        z = ZC + s * (HB + DZ * f) + nz * TH / 2
        y = YB + TH + DY * f + ny * TH / 2
        b.box((L, slope * 0.5 - 0.008, TH), at=(0, y, z), rot=(s * ang, 0, 0), zone='wood' if k else 'wood_worn', bevel=0.006)
fz, fy = ZC + HB + DZ * 0.5 + math.cos(ang) * TH, YB + TH + DY * 0.5 - math.sin(ang) * TH
stencil(m, b, 'FEED', (0.35, fy, fz), (0, -math.sin(ang), math.cos(ang)), size=(0.62, 0.21), fg=0xe8e2cc)
# the end boards (trapezoids, standing proud of the sides)
tz = [(-HB - 0.02, YB - 0.02), (HB + 0.02, YB - 0.02), (HB + DZ + 0.06, YB + TH + DY + 0.03), (-HB - DZ - 0.06, YB + TH + DY + 0.03)]
for x in (-L / 2 - 0.025, L / 2 + 0.025):
    b.prism([(zz, y) for zz, y in tz], 0.05, at=(x, 0, ZC), rot=(0, PI / 2, 0), zone='wood_dark', bevel=0.006)
    for zz in (-0.12, 0.12):
        b.bolt((x + math.copysign(0.026, x), YB + 0.12, ZC + zz), (math.copysign(1, x), 0, 0), 0.013, zone='iron')
# the iron bands round the outside, bolted through the boards
RIM = YB + TH + DY
for x in (-0.62, 0.0, 0.62):
    o = 0.012
    pts = [(x, RIM + 0.02, ZC - HB - DZ - o - 0.02), (x, YB - o, ZC - HB - o), (x, YB - o, ZC + HB + o), (x, RIM + 0.02, ZC + HB + DZ + o + 0.02)]
    strap(b, pts, w=0.05, t=0.006, zone='iron', across=(1, 0, 0))
    for s in (-1, 1):
        b.bolt((x, YB + TH + DY * 0.55 - 0.005, ZC + s * (HB + DZ * 0.55 + TH + 0.006)), (0, -math.sin(ang), s * math.cos(ang)), 0.014, zone='steel_dark')
# the front rim: angle iron, rubbed bright; the back rim: a capping plank
b.angle((-L / 2, RIM - 0.01, ZC + HB + DZ + 0.035), (L / 2, RIM - 0.01, ZC + HB + DZ + 0.035), w=0.045, t=0.005, zone='steel', up=(0, 1, 0))
b.box((L + 0.06, 0.035, 0.1), at=(0, RIM + 0.012, ZC - HB - DZ - 0.03), zone='wood_dark', bevel=0.006)
m.rivet_line((-L / 2 + 0.05, RIM + 0.03, ZC - HB - DZ - 0.03), (L / 2 - 0.05, RIM + 0.03, ZC - HB - DZ - 0.03), 0.3)

# ---- the fodder in it (a long lumpy heap), stalks of hay through it
for k, (x, rx) in enumerate(((-0.45, 0.5), (0.35, 0.55))):
    mound(b, (x, ZC), rx, 0.2, 0.13, 'fodder', seed=11 + k, n=10, rings=3, y0=YB + TH + 0.02, top=0.35)
stalks(b, (0, ZC), 0.85, 0.2, 0.15, 18, seed=4, zone='hay', y0=YB + TH + 0.02, spill=0.9)
for k in range(5):
    b.box((0.07, 0.05, 0.06), at=(-0.7 + k * 0.33, YB + TH + 0.15, ZC + 0.05 * math.sin(k * 2.1)), rot=(k, k * 0.7, 0), zone='fodder', bevel=0.015)
m.anchor('in0', (0, RIM + 0.05, ZC))

# ---- the hay rack behind: two posts, a top rail leaning back, iron rods, hay stuffed in it
RZ = ZC - HB - DZ - 0.1
post(b, -0.96, RZ - 0.04, 1.5, s=0.08, zone='wood_dark')
post(b, 0.96, RZ - 0.04, 1.5, s=0.08, zone='wood_dark')
top = (RZ - 0.12, 1.42)
bot = (RZ + 0.02, RIM + 0.06)
b.box((1.86, 0.06, 0.06), at=(0, top[1], top[0]), zone='wood_dark', bevel=0.006)
b.box((1.86, 0.06, 0.06), at=(0, bot[1], bot[0]), zone='wood_dark', bevel=0.006)
for k in range(15):
    x = -0.84 + k * 0.12
    b.tube([(x, bot[1], bot[0]), (x, top[1], top[0])], 0.009, zone='iron', sides=4)
for x in (-0.93, 0.93):
    b.bolt((x + math.copysign(0.04, x), top[1], top[0]), (math.copysign(1, x), 0, 0), 0.014, zone='iron')
    b.bolt((x + math.copysign(0.04, x), bot[1], bot[0]), (math.copysign(1, x), 0, 0), 0.014, zone='iron')
# the hay: one stuffed mass behind the rods (sections along x, each a lens from the bottom rail to over the top
# rail, swelling out between the rods), a tuft over the top, and many stalks poking through and hanging down
rnd = __import__('random').Random(12)
secs = []
NS, NP = 12, 12
for i in range(NS + 1):
    x = -0.9 + 1.8 * i / NS
    ring = []
    for j in range(NP):
        t = j / NP
        g = t * TAU
        f = 0.5 - 0.5 * math.cos(g)                        # 0 at the bottom, 1 at the top, 0 again
        side = 1 if t < 0.5 else -1                          # front (+z: toward the rods) / back
        yy = bot[1] - 0.02 + (top[1] + 0.12 - bot[1]) * f
        zr = bot[0] + (top[0] - bot[0]) * f
        bulge = math.sin(f * PI) ** 0.6 * (0.1 if side > 0 else 0.26) + 0.03
        j2 = 1 + rnd.uniform(-0.3, 0.3) * (1 if 0 < i < NS else 0.3)
        ring.append((x * (0.97 if j in (0, NP // 2) else 1.0) + rnd.uniform(-0.04, 0.04) * (0 < i < NS), yy + rnd.uniform(-0.04, 0.04), zr + side * bulge * j2 - 0.1))
    secs.append(ring[::-1])
_tri(b, b.loft(secs, 'hay', caps=(True, True)))
for k in range(14):
    f = 0.2 + 0.6 * ((k * 0.37) % 1)
    x = -0.78 + k * 0.12
    yy = bot[1] + (top[1] - bot[1]) * f
    zz = bot[0] + (top[0] - bot[0]) * f
    bundle(b, (x, yy - 0.12, zz + 0.02), (x + 0.03, yy + 0.12, zz + 0.0), 0.05, 0.05, 'hay' if k % 2 else 'straw', seed=60 + k, n=6, segs=3, lump=0.25, up=(0, 0, 1))
mound(b, (0, top[0] - 0.1), 0.86, 0.16, 0.1, 'hay', seed=47, n=12, rings=2, y0=top[1] + 0.04, top=0.5, lump=0.14)
for k in range(110):
    x = rnd.uniform(-0.88, 0.88)
    f = rnd.uniform(0.0, 1.08)
    y = bot[1] + (top[1] - bot[1]) * f
    z = bot[0] + (top[0] - bot[0]) * f - 0.1 + rnd.uniform(-0.04, 0.14)
    hang = k % 5 == 0
    b.box((0.012, rnd.uniform(0.22, 0.4), 0.006), at=(x, y - (0.12 if hang else 0.0), z),
          rot=((rnd.uniform(-0.3, 0.3) if hang else rnd.uniform(-1.4, 1.4)), rnd.uniform(0, PI), rnd.uniform(-1.2, 1.2) if not hang else rnd.uniform(-0.3, 0.3)),
          zone='hay' if k % 3 else 'straw')

# ---- a tin scoop on a nail on the right post, a chalked tally
b.bolt((0.96, 1.05, RZ), (0, 0, 1), 0.012, zone='iron')
b.lathe([(0, 0.82), (0.07, 0.82), (0.08, 0.84), (0.08, 0.98), (0.074, 0.98), (0.074, 0.835), (0, 0.835)], at=(0.96, 0, RZ + 0.1), zone='tin', sides=9)
b.tube([(0.96, 0.98, RZ + 0.03), (0.96, 1.05, RZ + 0.005)], 0.006, zone='tin', sides=4)

# ---- the floor: spilled fodder, a dung pat, a wet stain under the front rim
mound(b, (0.25, 0.42), 0.2, 0.07, 0.04, 'fodder', seed=31, n=8, rings=2, top=0.3)
mound(b, (-0.3, 0.38), 0.12, 0.06, 0.03, 'fodder', seed=32, n=7, rings=2, top=0.3)
stalks(b, (0.0, 0.38), 0.7, 0.1, 0.02, 10, seed=7, zone='hay', spill=1.0)
stain(b, 0.1, 0.25, 0.3, zone='mud', seed=4)
dung(b, -0.88, 0.38, r=0.1, seed=6)
m.anchor('eat', (0, 0.0, 0.85))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.stencil(m, D.hit(m, (0.0, 0.45, 3), D.FRONT), 'FEED', (0.5, 0.2), fg=0xe5dbc3)
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=4, seed=8, size=(0.1, 0.2), top=0, zones=('raw_steel', 'chip_orange', 'tin'))  # V9 4.2: scrap patches stitch-welded over its old damage
m.export(decimate=0.75)  # V9 4.1: props a little lower poly (the silhouette holds)
