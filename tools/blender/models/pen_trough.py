"""The Trough (beast furniture 'trough', 2 x 1 cells), rebuilt from salvage (V9 4.2): a feed-and-water trough sized
for cow-sized beasts (rim at 0.69 m, a Longstride reaches the rack). Half of an old tank cut lengthwise, its rim
rolled with a welded rod, hand-cut end plates stitch-welded on, girth bands bolted through, the front rim capped
with angle iron the beasts' chins have rubbed bright; it sits on two welded trestles. A welded divider keeps the
right end for water, fed from a header tank on a stand (sight glass, globe valve, a ball float on its arm) and kept
from freezing by a heater on a cable from a thermostat box. Behind the feed end a hay rack of iron rods between two
posts, stuffed with hay; fodder lies in the trough and spills on the floor, a tin scoop hangs on the left post, a
dung pat by the left leg. Anchors: 'in0' where haulers tip fodder, 'eat' where a beast's head goes (in front, on the
floor). 120 texels/m.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import stencil
from _bio import mound, stalks, dung, stain, bundle, _tri
import _diy as DY
import _mach as K

MODELS = ['pen_trough']
m = Model('pen_trough', density=120, max_atlas=1024, notes='trough; in0 = fodder drop, eat = head position (floor, front)')
K.calm(m)
b = m.body
ZC = 0.06                 # the trough's centre line (z)
RIM = 0.69                # the cut line: the half tank's axis and rim
TR = 0.3                  # its radius
L = 1.88                  # length along x
X0, X1 = -L / 2, L / 2
WX = 0.6                  # the divider: feed to its left, water to its right
ARC = [(math.cos(PI + PI * k / 12), math.sin(PI + PI * k / 12)) for k in range(13)]

# ---- the trestles: welded A-frames of square tube on foot plates, a saddle strap under the tank, a stretcher
for x in (-0.66, 0.66):
    for s in (-1, 1):
        b.square_tube((x, 0.0, ZC + s * 0.34), (x, RIM - TR + 0.05, ZC + s * 0.17), s=0.05, zone='chip_green', up=(1, 0, 0))
        b.box((0.12, 0.012, 0.12), at=(x, 0.006, ZC + s * 0.34), zone='raw_steel')
        DY.bolts(b, [(x + 0.04, 0.012, ZC + s * 0.34 + 0.03), (x - 0.04, 0.012, ZC + s * 0.34 - 0.03)], (0, 1, 0), seed=int(4 + x * 5 + s), size=0.018)
    b.square_tube((x, 0.18, ZC - 0.28), (x, 0.18, ZC + 0.28), s=0.04, zone='chip_green')
    R = TR + 0.012
    b.tube([(x, RIM - 0.03, ZC - R)] + [(x, RIM + sn * R, ZC + c * R) for c, sn in ARC[1:-1:2]] + [(x, RIM - 0.03, ZC + R)], 0.012, 'cast_hot',
           sides=4)
    K.seam(b, [(x - 0.03, RIM - TR + 0.03, ZC + s * 0.15) for s in (-1, 1)], seed=int(7 + x), r=0.006, step=0.05)
b.square_tube((-0.66, 0.18, ZC), (0.66, 0.18, ZC), s=0.04, zone='chip_green')

# ---- the half tank: a band of plate swept along x, the rolled rims, hand-cut end plates welded on, girth bands
RI = TR - 0.012
prof = [(c * TR, s * TR) for c, s in ARC] + [(RI, 0.0)] + [(c * RI, s * RI) for c, s in reversed(ARC[1:-1])] + [(-RI, 0.0)]
b.sweep(prof, [(X0, RIM, ZC), (X1, RIM, ZC)], zone='chip_teal', caps=False, up=(0, 1, 0))
for s in (-1, 1):
    b.tube([(X0, RIM + 0.008, ZC + s * (TR - 0.006)), (X1, RIM + 0.008, ZC + s * (TR - 0.006))], 0.014, 'raw_steel' if s > 0 else 'cast_hot', sides=5)
b.angle((X0 + 0.04, RIM + 0.024, ZC + TR + 0.016), (X1 - 0.04, RIM + 0.024, ZC + TR + 0.016), w=0.04, t=0.005, zone='raw_steel', up=(0, 1, 0))
for i, x in enumerate((X0 - 0.007, X1 + 0.007)):
    rng = random.Random(20 + i)
    poly = []
    for j, (c, sn) in enumerate(ARC[::2]):
        rr = TR + 0.014 + (rng.uniform(-0.008, 0.006) if 0 < j < 6 else 0.0)
        poly.append((rr * c, rr * sn if 0 < j < 6 else 0.03))
    b.prism([(-z, y) for z, y in poly][::-1] if x > 0 else poly, 0.014, at=(x, RIM, ZC), rot=(0, PI / 2 if x > 0 else -PI / 2, 0), zone='chip_teal',
            bevel=0.002)
    K.seam(b, [(x - math.copysign(0.004, x), RIM + sn * TR * 0.98, ZC + c * TR * 0.98) for c, sn in ARC[1:-1:2]], seed=30 + i, r=0.007, step=0.05)
    DY.bolts(b, [(x + math.copysign(0.008, x), RIM - TR * 0.45, ZC + dz) for dz in (-0.08, 0.08)], (math.copysign(1, x), 0, 0), seed=i, size=0.016)
for x in (-0.33, 0.33):
    R = TR + 0.006
    b.tube([(x, RIM + 0.02, ZC - R)] + [(x, RIM + sn * R, ZC + c * R) for c, sn in ARC[1:-1:2]] + [(x, RIM + 0.02, ZC + R)], 0.01, 'cast_hot', sides=4)
    m.rivets([(x + 0.025, RIM + sn * (TR + 0.001), ZC + c * (TR + 0.001)) for c, sn in ARC[1:-1:2]])
K.scrap(b, (-0.62, RIM - 0.17, ZC + TR * math.cos(0.6)), (0.6, 0, 0), 0.24, 0.14, 'hull_grey', seed=6, sides=3)
stencil(m, b, 'FEED', (-0.12, RIM - 0.1, ZC + TR * math.cos(0.34) + 0.002), (0, -math.sin(0.34), math.cos(0.34)), size=(0.5, 0.17), fg=0xe8e2cc)
# the divider (a half disc welded in), the water in the right end, its ball float on an arm
RD = RI - 0.002
b.prism([(c * RD, sn * RD) for c, sn in ARC[::2]], 0.012, at=(WX, RIM, ZC), rot=(0, -PI / 2, 0), zone='raw_steel', bevel=0.0)
K.seam(b, [(WX + 0.008, RIM + sn * RD * 0.98, ZC + c * RD * 0.98) for c, sn in ARC[1:-1:2]], seed=40, r=0.006, step=0.05)
b.box((X1 - WX - 0.02, 0.01, 2 * math.sqrt(RI ** 2 - 0.08 ** 2)), at=((X1 + WX) / 2, RIM - 0.08, ZC), zone='water')

# ---- the header tank on its stand at the right end: sight glass, globe valve, the pipe down, ball float
TX, TY, TZ = 0.79, 1.06, -0.4
b.square_tube((1.0, 0.0, TZ), (1.0, 1.5, TZ), s=0.06, zone='cast_hot', bevel=0.005, up=(1, 0, 0))
b.box((0.12, 0.012, 0.12), at=(1.0, 0.006, TZ), zone='raw_steel')
b.square_tube((0.58, TY - 0.02, TZ), (1.0, TY - 0.02, TZ), s=0.05, zone='cast_hot')
b.lathe([(0, TY), (0.15, TY), (0.16, TY + 0.02), (0.16, TY + 0.36), (0.15, TY + 0.38), (0.0, TY + 0.38)], at=(TX, 0, TZ), zone='galv_old', sides=12)
for y in (TY + 0.09, TY + 0.29):
    b.cyl(0.166, 0.025, at=(TX, y, TZ), zone='cast_hot', sides=12, caps=(False, False))
b.cyl(0.05, 0.05, at=(TX + 0.06, TY + 0.4, TZ - 0.04), zone='cast_hot', sides=8)
K.sight(b, (TX, TY + 0.06, TZ + 0.16), (TX, TY + 0.32, TZ + 0.16), (0, 0, 1), r=0.012, fluid='water', level=0.55)
m.decal('text', at=(TX - 0.08, TY + 0.2, TZ + 0.163), normal=(0, 0, 1), size=(0.12, 0.05), text='H2O', fg=0xe8e2cc, worn=0.3)
K.run(b, [(TX, TY, TZ), (TX, 0.86, TZ), (TX, 0.86, ZC - 0.12), (TX, 0.7, ZC - 0.12)], r=0.02, zone='pipe', bend=0.05, flanges=(True, False))
K.valve(b, (TX, 0.96, TZ), 'y', r=0.02, out=(0, 0, 1), wheel_r=0.06, wzone='chip_red')
b.tube([(TX, 0.7, ZC - 0.12), (TX - 0.08, 0.63, ZC - 0.02)], 0.006, 'raw_steel', sides=4)
b.lathe([(0, -0.045), (0.03, -0.04), (0.045, 0), (0.03, 0.04), (0, 0.045)], at=(TX - 0.1, 0.62, ZC - 0.0), zone='chip_red', sides=8)
# the thermostat box on the stand post, the heater's cable over the rim into the water
g = K.ibox(m, b, (0.97, 0.88, TZ + 0.032), (0, 0, 0), size=(0.12, 0.16, 0.06), zone='chip_blue', seed=3, lamp='amber')
K.cable(b, [g, (0.99, 0.7, -0.26), (0.94, 0.78, ZC - 0.12), (0.86, 0.64, ZC - 0.05)], r=0.008, glands=False)

# ---- the hay rack behind the feed end: two posts, rails, iron rods, hay stuffed in it
RZ = ZC - TR - 0.12
RX0, RX1 = -0.96, 0.58
for x in (RX0, RX1):
    b.square_tube((x, 0.0, RZ - 0.04), (x, 1.5, RZ - 0.04), s=0.07, zone='oak_dark', bevel=0.006, up=(1, 0, 0))
top = (RZ - 0.12, 1.42)
bot = (RZ + 0.02, RIM + 0.07)
for z, y in (top, bot):
    b.box((RX1 - RX0 + 0.06, 0.06, 0.06), at=((RX0 + RX1) / 2, y, z), zone='oak_dark', bevel=0.006)
    DY.bolts(b, [(RX0 - 0.036, y, z), (RX1 + 0.036, y, z)], (1, 0, 0), seed=int(y * 10), size=0.016)
for k in range(12):
    x = RX0 + 0.1 + k * 0.12
    b.tube([(x, bot[1], bot[0]), (x, top[1], top[0])], 0.009, 'cast_hot', sides=4)
rnd = random.Random(12)
secs = []
NS, NP = 10, 12
for i in range(NS + 1):
    x = RX0 + 0.06 + (RX1 - RX0 - 0.12) * i / NS
    ring = []
    for j in range(NP):
        t = j / NP
        f = 0.5 - 0.5 * math.cos(t * TAU)
        side = 1 if t < 0.5 else -1
        yy = bot[1] - 0.02 + (top[1] + 0.12 - bot[1]) * f
        zr = bot[0] + (top[0] - bot[0]) * f
        bulge = math.sin(f * PI) ** 0.6 * (0.1 if side > 0 else 0.24) + 0.03
        j2 = 1 + rnd.uniform(-0.3, 0.3) * (1 if 0 < i < NS else 0.3)
        ring.append((x + rnd.uniform(-0.04, 0.04) * (0 < i < NS), yy + rnd.uniform(-0.04, 0.04), zr + side * bulge * j2 - 0.1))
    secs.append(ring[::-1])
_tri(b, b.loft(secs, 'm_hay', caps=(True, True)))
for k in range(9):
    f = 0.2 + 0.6 * ((k * 0.37) % 1)
    x = RX0 + 0.16 + k * 0.15
    yy = bot[1] + (top[1] - bot[1]) * f
    zz = bot[0] + (top[0] - bot[0]) * f
    bundle(b, (x, yy - 0.12, zz + 0.02), (x + 0.03, yy + 0.12, zz), 0.05, 0.05, 'm_hay' if k % 2 else 'm_straw', seed=60 + k, n=6, segs=3,
           lump=0.25, up=(0, 0, 1))
mound(b, ((RX0 + RX1) / 2, top[0] - 0.1), 0.7, 0.16, 0.1, 'm_hay', seed=47, n=12, rings=2, y0=top[1] + 0.04, top=0.5, lump=0.14)
for k in range(46):
    x = rnd.uniform(RX0 + 0.08, RX1 - 0.08)
    f = rnd.uniform(0.0, 1.08)
    y = bot[1] + (top[1] - bot[1]) * f
    z = bot[0] + (top[0] - bot[0]) * f - 0.1 + rnd.uniform(-0.04, 0.14)
    hang = k % 4 == 0
    b.box((0.012, rnd.uniform(0.22, 0.4), 0.006), at=(x, y - (0.12 if hang else 0.0), z),
          rot=((rnd.uniform(-0.3, 0.3) if hang else rnd.uniform(-1.4, 1.4)), rnd.uniform(0, PI), rnd.uniform(-1.2, 1.2) if not hang else rnd.uniform(-0.3, 0.3)),
          zone='m_hay' if k % 3 else 'm_straw')

# ---- the fodder in the feed end, a tin scoop on a nail on the left post
b.box((WX - X0 - 0.02, 0.01, 0.47), at=((WX + X0) / 2, RIM - 0.16, ZC), zone='m_fodder')
for k, (x, rx) in enumerate(((-0.5, 0.34), (0.2, 0.34))):
    mound(b, (x, ZC), rx, 0.2, 0.12, 'm_fodder', seed=11 + k, n=10, rings=3, y0=RIM - 0.16, top=0.35)
stalks(b, (-0.15, ZC), 0.65, 0.2, 0.12, 12, seed=4, zone='m_hay', y0=RIM - 0.12, spill=0.9)
m.anchor('in0', (0, RIM + 0.05, ZC))
b.bolt((RX0, 1.05, RZ + 0.0), (0, 0, 1), 0.012)
b.lathe([(0, 0.82), (0.07, 0.82), (0.08, 0.84), (0.08, 0.98), (0.074, 0.98), (0.074, 0.835), (0, 0.835)], at=(RX0, 0, RZ + 0.1), zone='tin', sides=9)
b.tube([(RX0, 0.98, RZ + 0.03), (RX0, 1.05, RZ + 0.005)], 0.006, 'tin', sides=4)

# ---- the floor: spilled fodder, a dung pat, the wet patch under the water end
mound(b, (0.15, 0.45), 0.2, 0.07, 0.04, 'm_fodder', seed=31, n=8, rings=2, top=0.3)
mound(b, (-0.4, 0.42), 0.12, 0.06, 0.03, 'm_fodder', seed=32, n=7, rings=2, top=0.3)
stalks(b, (-0.1, 0.42), 0.6, 0.1, 0.02, 8, seed=7, zone='m_hay', spill=1.0)
stain(b, 0.75, 0.3, 0.32, zone='m_mud', seed=4)
dung(b, -0.86, 0.45, r=0.1, seed=6)
K.grease(m, (0.79, 0.86, -0.28), r=0.05, k=0.5, drip=4.0)
m.anchor('eat', (0, 0.0, 0.85))
m.export()
