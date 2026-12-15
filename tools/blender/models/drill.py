"""The Burner Drill (factory building 'burner_drill', 2 x 2 cells, over a seam): the wreck's burner engine on a skid
frame driving a rotary drill through a flat belt, a line shaft and a bevel box. A four-legged angle-iron derrick
(girts, X bracing, gusseted feet) carries the crown sheave; the kelly bar turns in the rotary table over the casing,
the auger below it. The winch on the right (drum, crank, brake lever) is the beast's work station ('work'); the
firebox and fuel hopper on the back take wood, charcoal or coal ('in0'); spoil goes out the chute on the front
('out'). Nodes: 'part0' = kelly, rotary table and auger (spin about +y through the bore), 'part1' = the engine's
flywheel (spin about +x), 'lamp' (status lens). Anchors: 'smoke' (exhaust stack), 'work', 'in0', 'out'.
"""
import math

from lib import Model, PI, TAU
from _factory import (chute, status_lamp, burner_engine, weld, weld_ring, gauge, lever, plank, gusset, stencil, deco,
                      work_station, AX, AZ)

MODELS = ['burner_drill']
m = Model('burner_drill', density=32, max_atlas=512, notes='burner drill: skid, derrick, engine; part0 = kelly/auger (spin y), part1 = flywheel (spin x)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_orange', 'paint_yellow': 'enamel_yellow'})
BX, BZ = 0.2, 0.22          # bore centre
DK = 0.3                    # deck top

# ---- the skid: two steel channel runners on timber sleepers, cross members, a checker-plate deck with a bore hole
for z in (-0.82, 0.0, 0.82):
    b.box((1.96, 0.1, 0.16), at=(0, 0.05, z), zone='wood_dark', bevel=0.014)
for x in (-0.84, 0.84):
    b.channel((x, 0.17, -0.96), (x, 0.17, 0.96), 0.08, 0.14, zone='paint_olive', up=(0, 1, 0))
    for z in (-0.82, 0.0, 0.82):
        b.bolt((x, 0.245, z + 0.05), (0, 1, 0), 0.02)
        b.bolt((x, 0.245, z - 0.05), (0, 1, 0), 0.02)
for z in (-0.6, -0.1, 0.6):
    b.box((1.6, 0.06, 0.06), at=(0, 0.21, z), zone='paint_dark', bevel=0.006)
deck = b.box((1.74, 0.03, 1.86), at=(0, DK - 0.015, 0), zone='tread', bevel=0.006)
m.rivet_line((-0.86, DK, -0.92), (0.86, DK, -0.92), 0.12)
m.rivet_line((-0.86, DK, 0.92), (0.86, DK, 0.92), 0.12)
stencil(m, b, 'BD-1', (-0.5, DK + 0.001, 0.72), (0, 1, 0), size=(0.6, 0.22), up=(0, 0, -1))

# ---- the casing and the rotary table over the bore, its bevel gearbox and the line shaft from the belt
b.cyl(0.17, 0.5, at=(BX, DK - 0.25, BZ), zone='iron', sides=12)
b.cyl(0.27, 0.12, at=(BX, DK + 0.06, BZ), zone='paint_olive', sides=12)       # table housing
b.cyl(0.29, 0.025, at=(BX, DK + 0.012, BZ), zone='steel_dark', sides=12)
for k in range(8):
    a = TAU * k / 8
    b.bolt((BX + math.cos(a) * 0.255, DK + 0.025, BZ + math.sin(a) * 0.255), (0, 1, 0), 0.018)
# bevel box on the table's left and the line shaft to the belt pulley
b.box((0.22, 0.2, 0.22), at=(BX - 0.36, DK + 0.1, BZ), zone='paint_olive', bevel=0.02)
b.bolts([(BX - 0.36 + sx * 0.08, DK + 0.2, BZ + sz * 0.08) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.014)
SY = DK + 0.12
b.cyl(0.025, 0.62, at=(BX - 0.78, SY, BZ), rot=AX, zone='chrome', sides=8)
for x in (-0.62, -0.95):
    b.box((0.08, 0.12, 0.12), at=(x, SY - 0.03, BZ), zone='paint_dark', bevel=0.01)    # pillow blocks
    b.box((0.16, 0.02, 0.1), at=(x, DK + 0.01, BZ), zone='steel_dark')
    b.bolts([(x - 0.06, DK + 0.02, BZ), (x + 0.06, DK + 0.02, BZ)], (0, 1, 0), 0.012)
PX = -0.98
b.cyl(0.14, 0.07, at=(PX, SY, BZ), rot=AX, zone='steel_dark', sides=14)
b.cyl(0.05, 0.075, at=(PX, SY, BZ), rot=AX, zone='steel', sides=8)

# ---- the engine on the back left, its crank pulley belted forward to the line shaft pulley
EX, EZ = -0.33, -0.48
fly = m.part('part1', pivot=(EX + 0.26, DK + 0.27, EZ))
burner_engine(m, b, at=(EX, DK, EZ), fly=fly)
# the flat belt: a loop round the crank pulley (r .08 at x EX-.245) and the line pulley (r .14), tangent runs
CX = EX - 0.245
c1, r1 = (DK + 0.24, EZ), 0.085
c2, r2 = (SY, BZ), 0.145
loop = []
for k in range(9):
    a = PI / 2 + PI * k / 8
    loop.append((PX, c1[0] + math.sin(a) * r1, c1[1] + math.cos(a) * r1))
for k in range(9):
    a = -PI / 2 + PI * k / 8
    loop.append((PX, c2[0] + math.sin(a) * r2, c2[1] + math.cos(a) * r2))
b.cyl(0.085, 0.06, at=(PX, DK + 0.24, EZ), rot=AX, zone='steel_dark', sides=10)   # an idler pulley on the crank's line
b.tube([(CX, DK + 0.24, EZ), (PX, DK + 0.24, EZ)], 0.022, zone='chrome', sides=6)
b.sweep([(-0.03, -0.006), (0.03, -0.006), (0.03, 0.006), (-0.03, 0.006)], loop, zone='belt', closed_path=True, caps=False, up=(1, 0, 0))
# a perforated guard over the top run, on two brackets
b.box((0.12, 0.012, 0.66), at=(PX, DK + 0.42, (EZ + BZ) / 2), rot=(0.08, 0, 0), zone='perf', bevel=0.003)
for z in (EZ + 0.08, BZ - 0.08):
    b.box((0.02, 0.2, 0.03), at=(PX + 0.07, DK + 0.32, z), zone='paint_yellow')

# ---- the firebox and fuel hopper on the back right (fed from the back), a hot pipe up to the engine's bulb
FX, FZ = 0.42, -0.6
fb = b.box((0.46, 0.42, 0.42), at=(FX, DK + 0.21, FZ), zone='iron', bevel=0.02)
door = b.box((0.24, 0.2, 0.03), at=(FX, DK + 0.18, FZ - 0.225), zone='steel_dark', bevel=0.006)
glow = b.box((0.16, 0.1, 0.01), at=(FX, DK + 0.17, FZ - 0.242), zone='glow_orange')
for k in range(4):
    b.box((0.012, 0.12, 0.012), at=(FX - 0.06 + k * 0.04, DK + 0.17, FZ - 0.25), zone='steel_dark')
b.cyl(0.02, 0.05, at=(FX + 0.15, DK + 0.18, FZ - 0.25), rot=AZ, zone='steel', sides=6)  # latch
b.box((0.08, 0.02, 0.02), at=(FX + 0.17, DK + 0.18, FZ - 0.275), zone='wood')
for s in (-1, 1):
    b.box((0.03, 0.04, 0.03), at=(FX - 0.13, DK + 0.18 + s * 0.07, FZ - 0.235), zone='steel_dark')       # hinges
m.rivet_line((FX - 0.22, DK + 0.4, FZ - 0.212), (FX + 0.22, DK + 0.4, FZ - 0.212), 0.07)
# the hopper on top of the firebox: a flared steel funnel, coal heaped in it, a hazard rim
HY = DK + 0.42
b.lathe([(0, HY), (0.17 * 1.414, HY), (0.17 * 1.414, HY + 0.04), (0.3 * 1.414, HY + 0.3), (0.32 * 1.414, HY + 0.3), (0.32 * 1.414, HY + 0.33),
         (0.29 * 1.414, HY + 0.33), (0.15 * 1.414, HY + 0.08), (0, HY + 0.08)], at=(FX, 0, FZ), sides=4, phase=PI / 4, zone='paint_dark',
        zones=['steel_dark', 'steel_dark', 'paint_olive', 'steel_dark', 'steel_dark', 'steel_dark', 'rust', 'rust'])
b.lathe([(0.27 * 1.414, HY + 0.2), (0.2, HY + 0.29), (0.08, HY + 0.33), (0, HY + 0.34)], at=(FX, 0, FZ), sides=4, phase=PI / 4, zone='coal')
for k in range(5):
    a = k * 1.3
    b.box((0.06, 0.05, 0.07), at=(FX + math.cos(a) * 0.12, HY + 0.31, FZ + math.sin(a) * 0.12), rot=(a, a * 0.7, 0.3), zone='coal', bevel=0.012)
b.box((0.62, 0.012, 0.05), at=(FX, HY + 0.335, FZ - 0.31), zone='hazard')
stencil(m, b, 'FUEL', (FX, HY + 0.17, FZ - 0.3), (0, 0.4, -0.92), size=(0.6, 0.22), fg=0xe8e2cc)
m.anchor('in0', (FX, HY + 0.33, FZ))
b.tube([(FX - 0.12, DK + 0.42, FZ + 0.12), (FX - 0.25, DK + 0.62, FZ + 0.12), (EX + 0.12, DK + 0.66, EZ + 0.12)], 0.025, zone='iron', sides=6, bend=0.05)
# the exhaust stack off the engine head, rising behind the derrick, a rain cap
SX, SZ = EX + 0.02, EZ + 0.36
b.tube([(EX + 0.02, DK + 0.6, EZ + 0.16), (SX, DK + 0.6, SZ), (SX, 2.3, SZ)], 0.04, zone='iron', sides=8, bend=0.06)
b.cyl(0.055, 0.1, at=(SX, 2.32, SZ), zone='soot', sides=8)
b.cyl(0.1, 0.02, at=(SX, 2.44, SZ), zone='steel_dark', sides=8, r2=0.03)
for k in range(3):
    a = TAU * k / 3
    b.box((0.008, 0.08, 0.008), at=(SX + math.cos(a) * 0.05, 2.4, SZ + math.sin(a) * 0.05), zone='steel_dark')
b.box((0.04, 0.03, 0.2), at=(SX, 1.7, SZ - 0.1), zone='paint_dark')      # stack stay to the derrick
m.anchor('smoke', (SX, 2.46, SZ))

# ---- the derrick: four raked angle-iron legs on gusseted foot plates, girts and X bracing, the crown frame
TOP = 2.3
LEG = [(BX + sx * 0.56, BZ + sz * 0.56) for sx in (-1, 1) for sz in (-1, 1)]
TOPP = [(BX + sx * 0.14, BZ + sz * 0.14) for sx in (-1, 1) for sz in (-1, 1)]
for (x0, z0), (x1, z1) in zip(LEG, TOPP):
    b.square_tube((x0, DK, z0), (x1, TOP, z1), 0.05, zone='paint_yellow', up=(1, 0, 0))
    b.box((0.16, 0.016, 0.16), at=(x0, DK + 0.008, z0), zone='steel_dark', bevel=0.003)
    b.bolts([(x0 + 0.05, DK + 0.016, z0 + 0.05), (x0 - 0.05, DK + 0.016, z0 - 0.05)], (0, 1, 0), 0.016)
    weld_ring(b, (x0, DK + 0.018, z0), 0.035)


def lerp2(p, q, t):
    return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)


girts = (0.35, 0.7)
order = [0, 1, 3, 2]
for t in girts:
    y = DK + (TOP - DK) * t
    ring = [lerp2(LEG[i], TOPP[i], t) for i in order]
    for k in range(4):
        p, q = ring[k], ring[(k + 1) % 4]
        b.square_tube((p[0], y, p[1]), (q[0], y, q[1]), 0.035, zone='paint_yellow')
# X bracing between deck and the first girt on the left and back faces, then to the second girt on all faces
for t0, t1 in ((0.0, 0.35), (0.35, 0.7)):
    y0, y1 = DK + (TOP - DK) * t0, DK + (TOP - DK) * t1
    for i, j in ((0, 1), (1, 3), (3, 2), (2, 0)):
        if t0 == 0.0 and (i, j) in ((0, 1),):
            continue  # the belt runs through the left face low down
        p0, p1 = lerp2(LEG[i], TOPP[i], t0), lerp2(LEG[i], TOPP[i], t1)
        q0, q1 = lerp2(LEG[j], TOPP[j], t0), lerp2(LEG[j], TOPP[j], t1)
        b.angle((p0[0], y0, p0[1]), (q1[0], y1, q1[1]), w=0.025, t=0.004, zone='paint_yellow')
        b.angle((q0[0], y0, q0[1]), (p1[0], y1, p1[1]), w=0.025, t=0.004, zone='paint_yellow')
# the crown: a plate, the sheave in its cheeks, a lifting eye
b.box((0.4, 0.04, 0.4), at=(BX, TOP + 0.02, BZ), zone='steel_dark', bevel=0.006)
for s in (-1, 1):
    b.box((0.02, 0.22, 0.24), at=(BX + s * 0.05, TOP + 0.15, BZ), zone='paint_yellow', bevel=0.004)
b.cyl(0.1, 0.05, at=(BX, TOP + 0.16, BZ), rot=AX, zone='steel', sides=12)
b.cyl(0.02, 0.14, at=(BX, TOP + 0.16, BZ), rot=AX, zone='steel_dark', sides=6)
# wire rope: over the sheave, down to the swivel (front fall) and back to the winch drum (back fall)
WX, WZ, WY = 0.72, -0.05, DK + 0.3
b.tube([(BX, TOP + 0.26, BZ), (BX, TOP + 0.16 - 0.1, BZ + 0.1), (BX, 1.95, BZ + 0.0)], 0.008, zone='cable_black', sides=4)
b.tube([(BX + 0.05, TOP + 0.25, BZ - 0.02), (WX - 0.05, WY + 0.12, WZ)], 0.008, zone='cable_black', sides=4)

# ---- the kelly, its swivel and drive bushing, the auger (part0, spun about the bore axis)
k = m.part('part0', pivot=(BX, 0, BZ))
k.cyl(0.21, 0.03, at=(BX, DK + 0.135, BZ), zone='steel', sides=12)             # table top
for a in range(4):
    aa = TAU * a / 4 + PI / 4
    k.box((0.06, 0.04, 0.05), at=(BX + math.cos(aa) * 0.15, DK + 0.16, BZ + math.sin(aa) * 0.15), rot=(0, -aa, 0), zone='paint_red', bevel=0.006)
k.box((0.16, 0.1, 0.16), at=(BX, DK + 0.2, BZ), zone='steel_dark', bevel=0.012)   # drive bushing
k.box((0.07, 1.6, 0.07), at=(BX, DK + 0.25 + 0.8, BZ), rot=(0, PI / 4, 0), zone='chrome', bevel=0.008)   # square kelly
k.cyl(0.07, 0.14, at=(BX, 1.98, BZ), zone='paint_red', sides=10)                    # swivel
k.cyl(0.04, 0.08, at=(BX, 2.09, BZ), zone='steel_dark', sides=8)
k.bolts([(BX + 0.07 * math.cos(a), 2.05, BZ + 0.07 * math.sin(a)) for a in (0, PI / 2, PI, 3 * PI / 2)], (0, 1, 0), 0.012)
# the auger flights showing in the casing mouth (a helix of short plates) and its stem
k.cyl(0.04, 0.6, at=(BX, DK - 0.2, BZ), zone='steel_dark', sides=8)
for i in range(10):
    a = i * 0.9
    y = DK - 0.02 - i * 0.045
    k.box((0.24, 0.012, 0.08), at=(BX + math.cos(a) * 0.08, y, BZ + math.sin(a) * 0.08), rot=(0.25, -a, 0), zone='steel')

# ---- the winch on the right: side plates, the drum with rope wound on, crank handle, ratchet, brake lever
for s in (-1, 1):
    b.prism([(-0.17, 0), (0.17, 0), (0.12, 0.42), (-0.12, 0.42)], 0.02, at=(WX, DK, WZ + s * 0.2), zone='paint_olive', bevel=0.004)
    b.bolts([(WX - 0.12, DK + 0.03, WZ + s * 0.212), (WX + 0.12, DK + 0.03, WZ + s * 0.212)], (0, 0, s), 0.014)
b.cyl(0.09, 0.36, at=(WX, WY, WZ), rot=AZ, zone='steel_dark', sides=12)
b.cyl(0.105, 0.26, at=(WX, WY, WZ), rot=AZ, zone='cable_black', sides=12)
for s in (-1, 1):
    b.cyl(0.13, 0.015, at=(WX, WY, WZ + s * 0.14), rot=AZ, zone='steel', sides=12)
b.cyl(0.14, 0.02, at=(WX, WY, WZ - 0.235), rot=AZ, zone='steel', sides=16)     # ratchet wheel
b.box((0.1, 0.025, 0.02), at=(WX + 0.1, WY + 0.13, WZ - 0.235), rot=(0, 0, -0.5), zone='paint_red')   # pawl
b.tube([(WX, WY, WZ + 0.21), (WX, WY, WZ + 0.3), (WX, WY + 0.25, WZ + 0.3), (WX, WY + 0.25, WZ + 0.38)], 0.016, zone='steel', sides=6, bend=0.03)
b.cyl(0.026, 0.14, at=(WX, WY + 0.25, WZ + 0.44), rot=AZ, zone='wood', sides=6)  # crank grip
lever(b, (WX + 0.12, DK + 0.1, WZ - 0.28), length=0.75, tilt=0.3, axis='x', zone='paint_red')
b.box((0.24, 0.02, 0.16), at=(WX - 0.02, DK + 0.06, WZ - 0.3), zone='steel_dark')
gauge(m, b, (0.86, DK + 0.62, -0.42), normal=(1, 0, 0), r=0.055)
b.box((0.05, 0.62, 0.05), at=(0.86, DK + 0.31, -0.42), zone='paint_dark', bevel=0.006)
work_station(m, b, (0.72, 0.42), (1, 0), w=0.5, d=0.36, y=DK)

# ---- the spoil box round the casing mouth and the chute out the front
b.box((0.5, 0.18, 0.12), at=(BX, DK + 0.09, BZ + 0.36), zone='paint_olive', bevel=0.012)
chute(m, b, BX, DK + 0.1, 2.0)
# tools and spares on the left: drill rods racked, a fuel can, a shovel against the leg
for i in range(3):
    b.cyl(0.022, 1.3, at=(-0.82, DK + 0.75, 0.55 + i * 0.07), rot=(0.12, 0, 0.05), zone='steel', sides=6)
b.box((0.06, 0.08, 0.3), at=(-0.82, DK + 0.12, 0.62), zone='paint_dark', bevel=0.006)
b.box((0.18, 0.26, 0.12), at=(-0.55, DK + 0.13, 0.8), zone='paint_red', bevel=0.012)
b.tube([(-0.6, DK + 0.26, 0.8), (-0.6, DK + 0.31, 0.8), (-0.5, DK + 0.31, 0.8), (-0.5, DK + 0.26, 0.8)], 0.01, zone='steel', sides=5)
deco(m, b, 'warn', (-0.55, DK + 0.14, 0.861), size=(0.1, 0.1))
b.tube([(-0.25, DK, 0.86), (-0.12, DK + 1.0, 0.72)], 0.014, zone='wood', sides=5)
b.box((0.16, 0.2, 0.02), at=(-0.27, DK + 0.06, 0.88), rot=(0.1, 0, -0.12), zone='steel_dark', bevel=0.004)
status_lamp(m, b, (BX + 0.3, TOP - 0.1, BZ - 0.32), post=0.06)
b.box((0.18, 0.02, 0.1), at=(BX + 0.3, TOP - 0.25, BZ - 0.3), zone='paint_dark')
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.lamps(m, b, D.hit(m, (EX, DK + 0.7, 3), D.FRONT), ('green', 'amber', 'red'))
D.stencil(m, D.hit(m, (-0.4, DK - 0.12, 3), D.FRONT), 'BD-1', (0.5, 0.18), fg=0x1e232c)
c = D.spot(m, [(-0.8, 0.75), (-0.75, 0.2), (0.75, -0.75), (-0.8, -0.85)], 0.13, below=DK + 0.05)
if c:
    D.can(b, (c[0], D.top(m, *c), c[1]), 'enamel_orange', yaw=0.4)
D.jbox(m, b, D.hit(m, (-3, DK + 0.3, EZ), D.LEFT), zone='enamel_blue', drop=True)
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=4, seed=6, size=(0.12, 0.22), top=0)  # V9 4.2: scrap patches stitch-welded over its old damage
m.export()
