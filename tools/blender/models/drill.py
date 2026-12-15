"""The Burner Drill (factory building 'burner_drill', 2 x 2 cells, over a seam), rebuilt by hand from salvage (V9 4.2):
a deck of oak planks on bearers over two salvaged I-beams; the derrick a tower of scaffold tube in chipped yellow,
girts hose-clamped on, flat-bar X bracing, gusseted feet bolted through the deck, a crown of cut plate carrying the
sheave. The burner engine (_mach.engine, its flywheel 'part1' spinning about +x) sits on the back left; its crank-nose
pulley drives a flat leather belt forward to a line shaft on two pillow blocks and the bevel box on the rotary table,
whose turntable, kelly bar and the auger below are 'part0' (spinning about +y through the bore). Beyond the flywheel
a salvaged dynamo feeds the status lamp on its bracket up the derrick, its cable zip-tied along a leg. The winch (a
drum between two hand-cut cheek plates, a crank with a bone grip, a band brake on a long taped lever) is the beast's
work station ('work'); the drill line runs from its drum over the crown sheave down to the swivel. The firebox on
the back (glowing porthole, the hopper 'in0' on it) heats the engine's hot bulb through a lagged pipe; the exhaust
climbs through a wired silencer to a capped stack ('smoke'). Spare drill rods on the deck, spoil out the chute
('out'). 120 texels/m.
"""
import math

from lib import Model, PI, TAU
from _factory import chute, intake, status_lamp, work_station, gusset, stencil
import _diy as DY
import _mach as K

MODELS = ['burner_drill']
m = Model('burner_drill', density=120, max_atlas=1024, notes='burner drill: skid, derrick, engine; part0 = kelly/auger (spin y), part1 = flywheel (spin x)')
K.calm(m)
b = m.body
BX, BZ = 0.2, 0.22          # bore centre
DK = 0.3                    # deck top
TOP = 2.3                   # derrick top

# ---- the skid: two salvaged I-beams, bearers across them, oak planks
for z in (-0.72, 0.8):
    b.ibeam((-0.98, 0.09, z), (0.95, 0.09, z), w=0.1, h=0.18, t=0.012, zone='chip_orange')
for x in (-0.8, -0.2, 0.5, 0.88):
    b.square_tube((x, 0.215, -0.86), (x, 0.215, 0.94), s=0.07, zone='cast_hot')
for i, x in enumerate((-0.92, -0.69, -0.46, -0.23, 0.0, 0.23, 0.46, 0.69, 0.92)):
    w = 0.21 if abs(x) < 0.9 else 0.14
    b.box((w, 0.05, 1.8), at=(x, DK - 0.025, 0.04), rot=(0, (i % 3 - 1) * 0.004, 0), zone='oak' if i % 3 else 'oak_dark')
    m.rivets([(x + s * w * 0.3, DK + 0.001, z) for s in (-1, 1) for z in (-0.72, 0.8)])
stencil(m, b, 'BD-1', (-0.62, DK + 0.001, 0.8), (0, 1, 0), size=(0.42, 0.14), up=(0, 0, -1))
K.scrap(b, (-0.5, DK, 0.52), (-PI / 2, 0, 0), 0.34, 0.26, 'raw_steel', seed=3, sides=2)
b.cyl(0.13, 0.18, at=(BX, 0.16, BZ), zone='cast_hot', sides=10, caps=(True, False))


# ---- the derrick: four scaffold-tube legs, girts, X bracing, gusseted feet, hose clamps at the joints
def leg_at(sx, sz, y):
    o = 0.56 - 0.42 * (y - DK) / (TOP - DK)
    return (BX + sx * o, y, BZ + sz * o)


for i, (sx, sz) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
    b.tube([leg_at(sx, sz, DK), leg_at(sx, sz, TOP)], 0.032, 'chip_yellow', sides=6)
    x, _, z = leg_at(sx, sz, DK)
    b.box((0.13, 0.012, 0.13), at=(x, DK + 0.006, z), zone='raw_steel')
    DY.bolts(b, [(x + sx * 0.045, DK + 0.012, z - sz * 0.045), (x - sx * 0.045, DK + 0.012, z + sz * 0.045)], (0, 1, 0), seed=i, size=0.02)
    gusset(b, (x - sx * 0.01, DK + 0.012, z), size=0.11, rot=(0, 0 if sx < 0 else PI, 0), zone='raw_steel', t=0.01)
for y in (0.95, 1.6, 2.05):
    pts = [leg_at(sx, sz, y) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b.tube(pts, 0.022, 'chip_yellow', sides=5, closed=True, caps=False)
    sx, sz = (1, 1) if y < 1.5 else (-1, 1)
    DY.clamp(b, leg_at(sx, sz, y + 0.035), (0, 1, 0), 0.032, w=0.018, ang=2.0 + y)
for y0, y1 in ((DK + 0.05, 0.95), (0.95, 1.6)):
    for a0, a1 in (((-1, 1), (1, 1)), ((1, -1), (1, 1))):
        b.tube([leg_at(a0[0], a0[1], y0), leg_at(a1[0], a1[1], y1)], 0.011, 'raw_steel', sides=4)
        b.tube([leg_at(a1[0], a1[1], y0), leg_at(a0[0], a0[1], y1)], 0.011, 'raw_steel', sides=4)
# the crown: a cut plate on the leg tops, two cheeks and the sheave, the drill line both ways
K.slab(b, (0.42, 0.04, 0.42), at=(BX, TOP + 0.02, BZ), zone='cast_hot', bevel=0.006, sides=())
for z in (BZ - 0.06, BZ + 0.06):
    DY.cut(b, 0.26, 0.24, 0.014, at=(BX + 0.1, TOP + 0.14, z), zone='chip_orange', seed=int(z * 50) + 4, holes=1, bevel=0.0)
b.lathe([(0.11, -0.035), (0.09, -0.012), (0.09, 0.012), (0.11, 0.035), (0, 0.035)], at=(BX + 0.1, TOP + 0.14, BZ), rot=(PI / 2, 0, 0),
        zone='raw_steel', sides=12)
b.cyl(0.02, 0.15, at=(BX + 0.1, TOP + 0.14, BZ), rot=(PI / 2, 0, 0), zone='brass', sides=6)
K.grease(m, (BX + 0.1, TOP + 0.14, BZ + 0.08), r=0.08, k=0.8)
b.tube([(BX, TOP + 0.14, BZ), (BX, 2.06, BZ)], 0.008, 'raw_steel', sides=3)
b.tube([(BX + 0.2, TOP + 0.14, BZ), (0.72, 0.7, 0.0)], 0.008, 'raw_steel', sides=3)

# ---- the rotary table and its bevel box (body); the turntable, kelly and auger (part0); the swivel and its hose
K.slab(b, (0.4, 0.12, 0.4), at=(BX, DK + 0.06, BZ), zone='cast_hot', bevel=0.012, field=0.025, depth=-0.006)
SY = DK + 0.14              # line shaft height
K.slab(b, (0.16, 0.2, 0.16), at=(-0.04, DK + 0.1, BZ), zone='chip_green', bevel=0.01, field=0.02, depth=-0.004, sides=('nz', 'pz'))
DY.bolts(b, [(-0.04 + sx * 0.055, DK + 0.2, BZ + sz * 0.055) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), seed=5, size=0.016)
K.scrap(b, (BX, DK + 0.06, BZ + 0.2), (0, 0, 0.06), 0.2, 0.08, 'hull_grey', seed=6, sides=2)
K.grease(m, (BX, DK + 0.12, BZ + 0.2), r=0.12, k=0.8, drip=1.5)
k = m.part('part0', pivot=(BX, 0, BZ))
k.cyl(0.16, 0.04, at=(BX, DK + 0.14, BZ), zone='raw_steel', sides=12)
k.box((0.14, 0.05, 0.14), at=(BX, DK + 0.18, BZ), zone='chip_yellow', bevel=0.006)
for a in range(4):
    k.bolt((BX + math.cos(a * PI / 2 + 0.4) * 0.12, DK + 0.16, BZ + math.sin(a * PI / 2 + 0.4) * 0.12), (0, 1, 0), 0.02)
k.box((0.07, 1.32, 0.07), at=(BX, 1.14, BZ), zone='greasy', bevel=0.006)
k.lathe([(0, -0.2), (0.04, -0.2), (0.1, -0.17), (0.04, -0.12), (0.1, -0.09), (0.04, -0.04), (0.1, -0.01), (0.04, 0.04), (0.04, 0.26), (0, 0.26)],
        at=(BX, 0, BZ), zone='raw_steel', sides=8)
b.lathe([(0, 1.8), (0.07, 1.8), (0.075, 1.86), (0.06, 1.95), (0.03, 2.0), (0, 2.0)], at=(BX, 0, BZ), zone='chip_red', sides=8)
b.tube([(BX - 0.06, 1.97, BZ), (BX - 0.06, 2.06, BZ), (BX + 0.06, 2.06, BZ), (BX + 0.06, 1.97, BZ)], 0.01, 'raw_steel', sides=4)
b.hose([(BX + 0.07, 1.9, BZ), (BX + 0.3, 1.7, BZ + 0.15), (BX + 0.46, 1.0, BZ + 0.3), (BX + 0.5, DK + 0.03, BZ + 0.36)], 0.016, zone='rubber')

# ---- the engine on the back left (flywheel part1); crank-nose pulley belted to the line shaft; the dynamo
EX, EZ = -0.52, -0.62
fly = m.part('part1', pivot=(EX + 0.26, DK + 0.27, EZ))
E = K.engine(m, b, fly, at=(EX, DK, EZ), seed=3)
CPX = EX - 0.27
b.lathe([(0.1, -0.035), (0.11, -0.03), (0.11, 0.03), (0.1, 0.035), (0.03, 0.035), (0.03, -0.035), (0.1, -0.035)], at=(CPX, SY, BZ),
        rot=(0, 0, -PI / 2), zone='cast_hot', sides=10)
b.cyl(0.02, -0.08 - CPX, at=((CPX - 0.08) / 2, SY, BZ), rot=(0, 0, PI / 2), zone='raw_steel', sides=6)
for x in (-0.62, -0.3):
    b.square_tube((x, DK, BZ), (x, SY - 0.03, BZ), s=0.045, zone='cast_hot', up=(1, 0, 0))
    K.slab(b, (0.06, 0.07, 0.12), at=(x, SY, BZ), zone='chip_teal', bevel=0.006, sides=())
    b.box((0.06, 0.01, 0.12), at=(x, DK + 0.005, BZ), zone='raw_steel')
K.grease(m, (-0.62, SY, BZ + 0.06), r=0.06, k=0.8)
BELT = [(-0.03, 0.0), (0.03, 0.0), (0.03, 0.008), (-0.03, 0.008)]
for (y0, z0), (y1, z1) in (((DK + 0.27 + 0.072, EZ), (SY + 0.112, BZ)), ((DK + 0.27 - 0.08, EZ), (SY - 0.118, BZ))):
    b.sweep(BELT, [(CPX, y0, z0), (CPX, y1, z1)], zone='leather', up=(1, 0, 0))
K.motor(b, (EX + 0.47, DK + 0.27, EZ), (-1, 0, 0), r=0.07, L=0.14, zone='chip_blue', feet=DK)
L1 = leg_at(1, -1, 0.6)
K.cable(b, [(EX + 0.47, DK + 0.36, EZ), (0.0, 0.42, -0.45), (0.15, DK + 0.02, -0.3), (0.6, DK + 0.02, -0.26), (L1[0] + 0.04, 0.6, L1[2]),
            (0.59, 1.3, -0.13), (0.45, 1.95, 0.0), (0.5, 2.02, -0.1)], r=0.009, zone='cable_red', glands=False)

# ---- the firebox on the back (its hopper is 'in0'), the lagged hot-bulb pipe over to the engine head
FX, FZ = 0.42, -0.6
K.slab(b, (0.36, 0.38, 0.36), at=(FX, DK + 0.19, FZ), zone='cast_hot', bevel=0.014, field=0.04, depth=-0.008, sides=('px', 'nx', 'nz'))
b.cyl(0.08, 0.03, at=(FX, DK + 0.17, FZ + 0.185), rot=(PI / 2, 0, 0), zone='cast_hot', sides=10)
b.cyl(0.06, 0.012, at=(FX, DK + 0.17, FZ + 0.2), rot=(PI / 2, 0, 0), zone='glow_orange', sides=10)
for kk in range(3):
    b.box((0.012, 0.11, 0.012), at=(FX - 0.03 + kk * 0.03, DK + 0.17, FZ + 0.21), zone='steel_dark')
b.box((0.06, 0.03, 0.02), at=(FX + 0.1, DK + 0.17, FZ + 0.2), zone='raw_steel')
for s in (-1, 1):
    b.box((0.03, 0.04, 0.03), at=(FX - 0.1, DK + 0.17 + s * 0.05, FZ + 0.19), zone='steel_dark')
K.soot(m, (FX, DK + 0.25, FZ + 0.2), r=0.2, k=1.1, rise=1.0)
K.scrap(b, (FX + 0.18, DK + 0.18, FZ), (0, PI / 2, 0), 0.18, 0.16, 'hull_olive', seed=8, sides=3)
intake(m, b, FX, 0.87, 1.64, name='in0', facing=-1)
K.run(b, [(FX - 0.18, DK + 0.25, EZ), (0.1, DK + 0.25, EZ), (0.1, 0.92, EZ), (EX + 0.13, 0.92, EZ)], r=0.022, zone='pipe_hot', bend=0.05,
      flanges=(True, False))
DY.tape(b, (0.1, 0.72, EZ), 'y', r=0.022, w=0.14, zone='tape', seed=4)

# ---- the exhaust: off the port, a wired silencer, the capped stack outside the derrick
SX, SZ = -0.8, -0.3
ex, ey, ez = E['exhaust'][0]
K.run(b, [(ex, ey, ez), (SX, ey, ez), (SX, ey, SZ), (SX, 1.28, SZ)], r=0.032, zone='pipe_hot', bend=0.05, flanges=(True, False))
b.lathe([(0.035, 1.26), (0.075, 1.3), (0.08, 1.33), (0.08, 1.7), (0.075, 1.73), (0.035, 1.77)], at=(SX, 0, SZ), zone='raw_steel', sides=10)
DY.tape(b, (SX, 1.48, SZ), 'y', r=0.08, w=0.1, seed=7)
DY.lash(b, (SX, 1.62, SZ), 'y', r=0.081, turns=3, wire=0.005)
b.tube([(SX, 1.76, SZ), (SX, 2.42, SZ)], 0.032, 'pipe_hot', sides=6)
b.cyl(0.05, 0.03, at=(SX, 2.43, SZ), zone='cast_hot', sides=8)
b.box((0.1, 0.012, 0.1), at=(SX + 0.02, 2.455, SZ), rot=(0, 0, -0.35), zone='cast_hot')
L2 = leg_at(-1, -1, 1.9)
b.square_tube((SX + 0.03, 1.9, SZ), (L2[0] - 0.03, 1.9, L2[2]), s=0.025, zone='raw_steel', up=(0, 1, 0))
DY.clamp(b, (SX, 1.9, SZ), (0, 1, 0), 0.032, w=0.02, ang=0.3)
m.anchor('smoke', (SX, 2.46, SZ))
K.soot(m, (SX, 2.42, SZ), r=0.16, k=1.3, rise=1.0)

# ---- the winch: a drum between two hand-cut cheeks, the crank, the band brake and its long taped lever
WX, WZ, WY = 0.72, 0.0, DK + 0.3
for z in (WZ - 0.2, WZ + 0.2):
    DY.cut(b, 0.4, 0.42, 0.014, at=(WX, DK + 0.21, z), zone='chip_teal', seed=int(z * 40 + 9), holes=2, bevel=0.0)
    K.seam(b, [(WX - 0.18, DK + 0.008, z + 0.01), (WX + 0.18, DK + 0.008, z + 0.01)], seed=int(z * 33 + 2))
b.lathe([(0, -0.17), (0.15, -0.17), (0.15, -0.15), (0.1, -0.145), (0.1, 0.145), (0.15, 0.15), (0.15, 0.17), (0.0, 0.17)], at=(WX, WY, WZ),
        rot=(PI / 2, 0, 0), zone='cast_hot', sides=10, zones=['cast_hot', 'cast_hot', 'cast_hot', 'raw_steel', 'cast_hot', 'cast_hot', 'cast_hot'])
for t in range(4):
    b.tube([(WX + math.cos(a) * 0.105, WY + math.sin(a) * 0.105, WZ - 0.13 + t * 0.075) for a in (0.0, 1.2, 2.4, 3.6)], 0.008, 'raw_steel', sides=3)
b.cyl(0.025, 0.5, at=(WX, WY, WZ), rot=(PI / 2, 0, 0), zone='raw_steel', sides=6)
b.tube([(WX, WY, WZ + 0.25), (WX, WY + 0.16, WZ + 0.25), (WX, WY + 0.16, WZ + 0.33)], 0.013, 'raw_steel', sides=5)
DY.segs(b, (WX, WY + 0.16, WZ + 0.33), (WX, WY + 0.16, WZ + 0.44), r=0.022, n=2, zone='bone')
K.grease(m, (WX, WY, WZ + 0.21), r=0.08, k=0.9)
b.tube([(WX + math.cos(a) * 0.162, WY + math.sin(a) * 0.162, WZ - 0.16) for a in [kk * 0.6 - 1.4 for kk in range(8)]], 0.008, 'leather', sides=4)
b.tube([(0.9, DK + 0.1, WZ - 0.16), (0.96, 1.25, 0.28)], 0.018, 'raw_steel', sides=6)
b.cyl(0.04, 0.06, at=(0.9, DK + 0.1, WZ - 0.16), rot=(PI / 2, 0, 0), zone='cast_hot', sides=8)
DY.wrap(b, (0.952, 1.1, 0.24), (0.962, 1.27, 0.29), r=0.022, zone='tape_black', seed=2)
work_station(m, b, (0.72, 0.42), (1, 0), w=0.5, d=0.36, y=DK)

# ---- the lamp on its bracket up the derrick; spare drill rods on the deck; spoil out the chute
b.square_tube(leg_at(1, -1, 2.0), (0.5, 2.0, -0.1), s=0.03, zone='raw_steel')
b.box((0.1, 0.012, 0.1), at=(0.5, 2.012, -0.1), zone='raw_steel')
status_lamp(m, b, (0.5, 2.2, -0.1), post=0.1)
for i, (y, z) in enumerate(((DK + 0.042, 0.46), (DK + 0.042, 0.53), (DK + 0.09, 0.495))):
    b.cyl(0.03, 0.7, at=(-0.6 + i * 0.03, y, z), rot=(0, 0.02 * i, PI / 2), zone='raw_steel' if i != 1 else 'greasy', sides=6)
chute(m, b, BX, DK + 0.1, 2.0)
b.lathe([(0.0, DK), (0.2, DK), (0.12, DK + 0.07), (0.0, DK + 0.1)], at=(BX, 0, 0.62), zone='ore', sides=8)
m.export()
