"""The burner engine (item 'burner_engine', the wreck's auxiliary engine rebuilt by hand as the colony's generator,
V9 4.2): the one-cylinder engine (_mach.engine) on a timber skid of oak runners and bolted cross boards, its hot bulb
heated by a cast firepot glowing through a barred door; a salvaged dynamo direct-coupled beyond the flywheel on a
welded mounting plate, its leads zip-tied up a post to the switch box with a voltmeter under glass, the heavy output
cable coiled off it. The fuel tank (a red drum strapped into a welded cradle, a brass filler, a fuel tap) feeds the
carburettor through a clamped hose; the exhaust runs through a tape-wrapped silencer wired to its bracket. A starting
crank hung on the skid, an oil can. Node 'part0' = the flywheel (with the coupling: spun about +x through the
crank). Anchor 'smoke' (the tail pipe). 120 texels/m.
"""
import math

from lib import Model, PI, TAU
from _factory import plank, AX
import _detail as D
import _diy as DY
import _mach as K

MODELS = ['burner']
m = Model('burner', density=120, max_atlas=1024, notes='burner engine on a skid; part0 = flywheel (spin x about the crank)')
K.calm(m)
b = m.body
SK = 0.124                                  # skid top
# ---- the skid: oak runners with steel end straps, cross boards bolted down
for z in (-0.27, 0.27):
    b.box((1.08, 0.1, 0.1), at=(-0.01, 0.05, z), zone='oak_dark', bevel=0.012)
    for x in (-0.5, 0.48):
        b.box((0.04, 0.104, 0.104), at=(x, 0.05, z), zone='raw_steel', bevel=0.004)
for x in (-0.4, -0.12, 0.16, 0.42):
    plank(b, (x, 0.112, -0.33), (x, 0.112, 0.33), w=0.12, t=0.024, zone='oak')
fly = m.part('part0', pivot=(0.16, SK + 0.27, -0.02))
E = K.engine(m, b, fly, at=(-0.1, SK, -0.02), seed=2)

# ---- the dynamo, direct-coupled beyond the flywheel, on a welded plate; its post and switch box, voltmeter, leads
K.scrap(b, (0.42, SK, -0.02), (-PI / 2, 0, 0), 0.26, 0.3, 'raw_steel', seed=4, sides=2)
K.motor(b, (0.42, SK + 0.27, -0.02), (-1, 0, 0), r=0.105, L=0.2, zone='chip_teal', feet=SK + 0.012)
m.decal('text', at=(0.42, SK + 0.27, 0.095), normal=(0, 0, 1), size=(0.12, 0.05), text='DYN', fg=0xe8e2cc, worn=0.4)
b.square_tube((0.47, 0.1, -0.31), (0.47, 0.98, -0.31), s=0.04, zone='chip_orange')
K.seam(b, [(0.44, 0.102, -0.285), (0.5, 0.102, -0.285)], seed=3)
g = K.ibox(m, b, (0.47, 0.8, -0.29), (0, 0, 0), size=(0.18, 0.22, 0.08), zone='chip_blue', seed=5, lamp='amber', label='VOLT')
b.cyl(0.012, 0.08, at=(0.47, 0.95, -0.25), zone='raw_steel', sides=5)
K.gauge(m, b, (0.47, 1.0, -0.25), normal=(0, 0, 1), r=0.05, needle=1.9, stem=0.01)
K.cable(b, [(0.42, SK + 0.4, -0.02), (0.44, 0.6, -0.2), (0.47, g[1] - 0.02, -0.25)], r=0.01, zone='cable_black', glands=False)
K.cable(b, [(0.5, g[1], -0.25), (0.53, 0.35, -0.34), (0.45, 0.03, -0.37), (0.15, 0.02, -0.37)], r=0.014, zone='cable_red', glands=False)

# ---- the firepot under the hot bulb: a cast pot on a ring of legs, a barred door glowing, its pipe to the head
b.cyl(0.11, 0.2, at=(0.4, SK + 0.14, 0.24), zone='cast_hot', sides=10, r2=0.09)
b.cyl(0.065, 0.02, at=(0.4, SK + 0.14, 0.336), rot=(PI / 2, 0, 0), zone='glow_orange', sides=8)
for k in range(3):
    b.box((0.012, 0.11, 0.012), at=(0.37 + k * 0.03, SK + 0.14, 0.346), zone='steel_dark')
K.run(b, [(0.4, SK + 0.24, 0.24), (0.4, 0.55, 0.24), (0.2, 0.66, 0.14), (0.06, 0.74, 0.06)], r=0.022, zone='pipe_hot', bend=0.05, flanges=(False, True))
K.soot(m, (0.4, SK + 0.2, 0.33), r=0.16, k=1.1, rise=2.0)

# ---- the fuel tank strapped into its welded cradle, the tap, the clamped hose down to the carburettor
TX, TY, TZ = -0.32, 0.86, -0.26
b.lathe([(0, -0.19), (0.09, -0.19), (0.115, -0.17), (0.115, 0.17), (0.09, 0.19), (0, 0.19)], at=(TX, TY, TZ), rot=(0, 0, PI / 2),
        zone='chip_red', sides=10)
for x in (TX - 0.11, TX + 0.11):
    b.cyl(0.119, 0.028, at=(x, TY, TZ), rot=AX, zone='raw_steel', sides=10, caps=(False, False))
    b.square_tube((x, 0.1, -0.29), (x, TY - 0.1, -0.29), s=0.035, zone='chip_orange')
    b.box((0.03, 0.03, 0.22), at=(x, TY - 0.11, TZ), zone='chip_orange')
    K.seam(b, [(x - 0.02, TY - 0.125, -0.27), (x + 0.02, TY - 0.125, -0.27)], seed=int(x * 30))
    K.seam(b, [(x - 0.02, 0.102, -0.27), (x + 0.02, 0.102, -0.27)], seed=int(x * 40))
b.cyl(0.032, 0.04, at=(TX - 0.05, TY + 0.125, TZ), zone='brass', sides=8)
m.decal('stencil', at=(TX, TY + 0.01, TZ + 0.116), normal=(0, 0, 1), size=(0.3, 0.1), text='FUEL', fg=0xe8e2cc, worn=0.35)
b.cyl(0.014, 0.06, at=(TX + 0.08, TY - 0.13, TZ), zone='brass', sides=6)
b.box((0.05, 0.01, 0.012), at=(TX + 0.1, TY - 0.13, TZ), zone='chip_red')
fx, fy, fz = E['fuel']
b.hose([(TX + 0.08, TY - 0.16, TZ), (TX + 0.08, 0.7, -0.24), (fx - 0.02, 0.66, fz - 0.03), (fx, fy, fz)], 0.009, zone='rubber')
DY.clamp(b, (TX + 0.08, TY - 0.17, TZ), 'y', 0.009, w=0.012)
DY.tape(b, (TX + 0.06, 0.72, -0.24), 'y', r=0.01, w=0.04, seed=3)

# ---- the exhaust: an elbow off the port into a tape-wrapped silencer wired to its bracket, the tail pipe
ex, ey, ez = E['exhaust'][0]
K.run(b, [(ex, ey, ez), (ex - 0.06, ey, ez), (-0.47, ey - 0.12, 0.08), (-0.47, ey - 0.12, 0.2)], r=0.03, zone='pipe_hot', bend=0.05, flanges=(True, False))
SX_, SZ_ = -0.47, 0.22
b.lathe([(0.03, 0.56), (0.08, 0.6), (0.085, 0.62), (0.085, 0.98), (0.08, 1.0), (0.03, 1.04)], at=(SX_, 0, SZ_), zone='raw_steel', sides=10)
DY.tape(b, (SX_, 0.74, SZ_), 'y', r=0.085, w=0.12, zone='tape', seed=5, tail=True)
DY.lash(b, (SX_, 0.9, SZ_), 'y', r=0.086, turns=3, wire=0.005)
b.tube([(SX_, 1.03, SZ_), (SX_, 1.16, SZ_), (-0.5, 1.27, 0.26)], 0.028, zone='pipe_hot', sides=6)
DY.clamp(b, (SX_, 1.08, SZ_), 'y', 0.028, w=0.016)
m.anchor('smoke', (-0.5, 1.3, 0.26))
K.soot(m, (-0.5, 1.22, 0.26), r=0.14, k=1.3, rise=1.0)
b.box((0.03, 0.72, 0.012), at=(SX_ + 0.02, 0.46, SZ_ + 0.1), zone='chip_orange', bevel=0.003)
b.box((0.1, 0.012, 0.1), at=(SX_ + 0.02, SK + 0.006, SZ_ + 0.06), zone='raw_steel')
K.seam(b, [(SX_ - 0.02, SK + 0.014, SZ_ + 0.095), (SX_ + 0.06, SK + 0.014, SZ_ + 0.095)], seed=7)

# ---- a starting crank hung on the skid, an oil can and a rag on the boards
b.tube([(0.36, 0.06, 0.33), (0.36, 0.06, 0.36), (0.04, 0.06, 0.36), (0.04, 0.2, 0.36)], 0.011, zone='raw_steel', sides=5, bend=0.02)
b.cyl(0.018, 0.08, at=(0.04, 0.24, 0.36), zone='oak', sides=6)
for x in (0.3, 0.1):
    b.box((0.02, 0.03, 0.03), at=(x, 0.06, 0.335), zone='raw_steel')
DY.can(b, (-0.3, SK + 0.08, 0.2), axis='y', r=0.045, h=0.14, seed=4, zone='tin')
b.tube([(-0.3, SK + 0.15, 0.2), (-0.3, SK + 0.2, 0.2), (-0.24, SK + 0.26, 0.24)], 0.005, zone='tin', sides=4)
b.box((0.12, 0.012, 0.08), at=(-0.18, SK + 0.006, 0.28), rot=(0, 0.4, 0.05), zone='cloth')
K.grease(m, (-0.18, SK, 0.28), r=0.1, k=0.9, drip=1)
m.export()
