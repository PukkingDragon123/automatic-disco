"""MERIDIAN's sector props: the star map's bodies, battle debris, the missile and the cargo the trade screen's icons are
rendered from (never drawn by hand). Origin under the model, +Z front.

  space/station        ~44 m trade station seen small on the star map: a habitat ring on four spokes round a hub,
                       docking arms with lit ports, two solar wings, an antenna mast; node 'ring' turns about Y
  space/pirate_base    a hollowed rock (~30 m) with a scaffold gantry, a docking arm, red beacons and gun turrets
  space/asteroid       a lumpy rock (~12 m) with ore and ice veins: asteroid fields and the home rock on the map
  space/debris         six battle chunks, the body and nodes d1..d5 (a bent hull plate, a girder stub, a tank half, a ribbed
                       panel, a pipe run with a flange, a cracked engine bell); the game clones one node per chunk
  space/missile        a 2.6 m ship-to-ship missile: seeker nose, body bands, four fins, a motor nozzle
  space/cargo_fuel     a fuel cell canister in a carry frame (trade icon)
  space/cargo_parts    an open crate of machine parts: gears, a motor, bearings (trade icon)
  space/cargo_salvage  a heap of torn hull plate and a bent beam (trade icon)
"""
import math
import random

from lib import Model, PI, TAU  # noqa: F401
import _space  # noqa: F401  (registers the asteroid zones: rockface, ore_rust, ice, solar_cell ...)
from _space import nugget, crystal, _h
from _ships import sec, nozzle, turret, radiator, lights, antenna, tank, container, INK, CREAM, WHITE  # noqa: F401

MODELS = ['space/station', 'space/pirate_base', 'space/asteroid', 'space/debris', 'space/missile', 'space/cargo_fuel', 'space/cargo_parts', 'space/cargo_salvage']


def rock(b, seed, R, n=26, zones=('rockface', 'rockdark', 'rockface', 'regolith'), veins=(), y0=None):
    """a lumpy asteroid of overlapping nuggets (radius ~R) with mineral veins poking out"""
    rng = random.Random(seed)
    y0 = R if y0 is None else y0
    nugget(b, (0, y0, 0), R * 0.85, seed, zones[0], 0.8, 9)
    for k in range(n):
        a, e = rng.uniform(0, TAU), rng.uniform(-0.8, 0.9)
        d = R * rng.uniform(0.45, 0.8)
        r = R * rng.uniform(0.25, 0.5)
        nugget(b, (math.cos(a) * math.cos(e) * d, y0 + math.sin(e) * d * 0.8, math.sin(a) * math.cos(e) * d), r, seed + k * 7, zones[k % len(zones)], rng.uniform(0.7, 1.1), 7)
    for k, z in enumerate(veins):
        a = rng.uniform(0, TAU)
        d = R * 0.85
        nugget(b, (math.cos(a) * d, y0 + rng.uniform(-0.2, 0.6) * R, math.sin(a) * d), R * 0.22, seed + 300 + k, z, 0.8, 6)


# ============================================================================================== station
m = Model('space/station', density=3, max_atlas=512, ground=False, ao_dist=3.0, ao_rays=8, notes='trade station: ring (turns about Y), docking arms')
b = m.body
Y = 6.0
b.lathe([(0, Y - 7), (3.5, Y - 7), (5.5, Y - 5), (6.0, Y - 1), (6.0, Y + 2), (4.5, Y + 4.5), (2.0, Y + 6), (0, Y + 6.2)], zone='hull_gun', sides=16,
        zones=['hull_gun', 'hull_mer', 'hull_mer_dark', 'hull_mer', 'hull_mer', 'hull_gun', 'hull_gun'])
b.cyl(6.3, 0.8, at=(0, Y + 0.5, 0), zone='steel_dark', sides=16)
for k in range(8):
    a = k * TAU / 8
    b.box((1.6, 1.2, 0.3), at=(math.cos(a) * 6.1, Y + 1.2, math.sin(a) * 6.1), rot=(0, -a + PI / 2, 0), zone='glow_warm')
ring = m.part('ring', pivot=(0, Y, 0))
R = 17.0
circ = [(math.cos(TAU * i / 32) * R, Y, math.sin(TAU * i / 32) * R) for i in range(32)]
ring.sweep([(-1.6, -1.4), (1.6, -1.4), (1.9, 0), (1.6, 1.4), (-1.6, 1.4), (-1.9, 0)], circ, 'hull_mer', closed_path=True, caps=False, up=(0, 1, 0),
           zones=['hull_mer_dark', 'hull_mer', 'hull_mer', 'hull_mer', 'hull_mer_dark', 'hull_mer'])
for i in range(16):
    a = TAU * (i + 0.5) / 16
    ring.box((1.0, 0.25, 1.6), at=(math.cos(a) * (R + 1.75), Y + 0.3, math.sin(a) * (R + 1.75)), rot=(0, -a, 0), zone='glow_warm')
for k in range(4):
    a = k * TAU / 4 + PI / 4
    ring.square_tube((math.cos(a) * 6.2, Y, math.sin(a) * 6.2), (math.cos(a) * (R - 1.5), Y, math.sin(a) * (R - 1.5)), 1.3, zone='hull_gun')
    ring.tube([(math.cos(a) * 6.2, Y + 1.0, math.sin(a) * 6.2), (math.cos(a) * (R - 1.6), Y + 1.0, math.sin(a) * (R - 1.6))], 0.3, 'copper', 6)
# docking arms with lit ports (along the axes, out past the ring)
for k in range(4):
    a = k * TAU / 4
    ca, sa = math.cos(a), math.sin(a)
    b.square_tube((ca * 5.8, Y - 3.5, sa * 5.8), (ca * 26, Y - 3.5, sa * 26), 1.6, zone='hull_mer_dark')
    b.box((3.0, 3.0, 3.0), at=(ca * 27, Y - 3.5, sa * 27), rot=(0, -a, 0), zone='hull_mer', bevel=0.2)
    b.cyl(1.0, 0.6, at=(ca * 28.7, Y - 3.5, sa * 28.7), rot=(0, -a, PI / 2), zone='glow_green' if k % 2 else 'glow_amber', sides=8)
    lights(b, (ca * 27, Y - 1.9, sa * 27), 'red' if k % 2 else 'green')
# solar wings and a mast
for s in (-1, 1):
    b.square_tube((0, Y + 4, 0), (0, Y + 4, s * 14), 0.6, zone='steel_dark')
    b.box((10.0, 0.25, 8.0), at=(0, Y + 4.2, s * 16), zone='solar_cell', bevel=0.1)
    b.box((10.4, 0.3, 0.3), at=(0, Y + 4.25, s * 12.1), zone='steel_dark')
antenna(b, (0, Y + 6.0, 0), 8.0, dish=2.4)
m.decal('text', at=(0, Y + 6.25, -3.0), normal=(0, 1, 0), up=(0, 0, 1), size=(9.0, 2.4), text='DOCK', fg=INK)
m.export()


# ============================================================================================== pirate base
m = Model('space/pirate_base', density=3, max_atlas=512, ground=False, ao_dist=3.0, ao_rays=8, notes='pirate base: a gutted rock with gantries')
b = m.body
rock(b, 71, 11.0, n=22, zones=('rockdark', 'rockface', 'rockdark', 'carbon'), veins=('ore_rust', 'ore_iron'))
# the gantry: a scaffold tower and a long docking arm with a raider tied up
for sx in (-1, 1):
    for sz in (-1, 1):
        b.square_tube((10 + sx * 2.5, 2, -4 + sz * 2.5), (10 + sx * 2.5, 18, -4 + sz * 2.5), 0.7, zone='rust')
for y in (4, 9, 14, 18):
    b.frame([(7.5, y, -6.5), (12.5, y, -6.5), (12.5, y, -1.5), (7.5, y, -1.5)], s=0.5, zone='rust', up=(0, 1, 0))
b.box((6.0, 0.4, 6.0), at=(10, 18.2, -4), zone='tread', bevel=0.1)
b.square_tube((10, 12, -1.5), (10, 12, 22), 1.2, zone='steel_dark')
for z in (6, 12, 18):
    b.frame([(8.5, 10.5, z), (11.5, 10.5, z), (11.5, 13.5, z), (8.5, 13.5, z)], s=0.4, zone='rust', up=(0, 0, 1))
container(m, b, (13.8, 8.8, 14.0), (2.4, 2.6, 6.0), 'cont_red', None)
container(m, b, (6.2, 8.8, 10.0), (2.4, 2.6, 6.0), 'cont_grey', None)
for k, (x, y, z) in enumerate(((10, 19.2, -4), (-6, 18.5, 4), (4, 21.0, 2), (-9, 10, -9), (10, 12.6, 22.4))):
    b.cyl(0.6, 1.2, at=(x, y, z), zone='steel_dark', sides=6)
    b.cyl(0.55, 0.8, at=(x, y + 0.9, z), zone='glow_red', sides=6)
turret(m, 'turret', (-4.5, 19.0, -2.0), r=1.6, barrels=2, L=5.0, gun_r=0.35, zone='hull_scrap')
turret(m, 'turret_b', (3.0, 20.5, 6.0), r=1.4, barrels=2, L=4.4, gun_r=0.3, zone='hull_pirate')
for k in range(6):
    a = k * TAU / 6 + 0.3
    b.box((4.0, 2.2, 0.4), at=(math.cos(a) * 10.5, 9 + (k % 3) * 3, math.sin(a) * 10.5), rot=(0, -a + PI / 2, 0.2), zone='hull_scrap', bevel=0.1)
m.decal('text', at=(10, 18.45, -4), normal=(0, 1, 0), up=(0, 0, 1), size=(5.0, 1.6), text='XIII', fg=0xd8503a)
m.export()


# ============================================================================================== asteroid
m = Model('space/asteroid', density=4, max_atlas=256, ground=False, ao_dist=2.0, ao_rays=8, notes='an asteroid with ore and ice veins')
rock(m.body, 33, 6.0, n=18, zones=('rockface', 'regolith', 'rockdark', 'rockface'), veins=('ore_rust', 'ice', 'ore_iron', 'ice_deep', 'carbon'))
for k in range(3):
    a = k * 2.1 + 0.4
    crystal(m.body, (math.cos(a) * 4.6, 7.5, math.sin(a) * 4.6), 0.5, 1.4, 0.6, a, 'ice_deep')
m.export()


# ============================================================================================== debris
m = Model('space/debris', density=12, max_atlas=256, ground=False, ao_dist=0.6, ao_rays=8, notes='battle chunks: body + d1..d5 (one node each)')
# d0 (the body node): a bent hull plate with seams, a frame rib and a torn edge
p = m.body
p.prism([(-1.4, -0.9), (1.2, -1.1), (1.5, 0.2), (0.9, 0.5), (1.1, 1.0), (-0.3, 1.1), (-0.8, 0.6), (-1.5, 0.7)], 0.12, at=(0, 0.6, 0), rot=(PI / 2, 0, 0.15), zone='hull_mer', bevel=0.02)
p.box((0.18, 0.22, 2.0), at=(0.2, 0.5, 0.0), rot=(0, 0.2, 0.15), zone='steel_dark')
p.bolts([(x, 0.7, z) for x, z in ((-0.9, -0.5), (0.6, -0.6), (0.8, 0.3), (-0.5, 0.6))], (0, 1, 0), 0.1)
# d1: a girder stub (I-beam) with a torn plate still welded on
p = m.part('d1', pivot=(3.5, 0.5, 0))
p.ibeam((2.4, 0.5, -0.3), (4.6, 0.6, 0.4), w=0.4, h=0.5, t=0.06, zone='paint_dark')
p.prism([(-0.5, -0.4), (0.6, -0.5), (0.4, 0.5), (-0.6, 0.3)], 0.08, at=(3.0, 0.8, -0.1), rot=(PI / 2, 0, 0.3), zone='hull_kessler')
# d2: half a pressure tank, torn open
p = m.part('d2', pivot=(-3.5, 0.9, 0))
p.lathe([(0, -0.9), (0.6, -0.75), (0.9, -0.3), (0.95, 0.1), (0.8, 0.2)], at=(-3.5, 0.9, 0), rot=(0.4, 0, 0.3), zone='mli', sides=12, angle=TAU * 0.62)
p.cyl(0.97, 0.12, at=(-3.5, 0.9, 0), rot=(0.4, 0, 0.3), zone='steel_dark', sides=12)
# d3: a ribbed panel off a container
p = m.part('d3', pivot=(0, 0.4, 3.5))
p.box((1.8, 0.1, 1.3), at=(0, 0.4, 3.5), rot=(0.1, 0.4, 0), zone='cont_blue', bevel=0.02)
for k in range(4):
    p.box((0.1, 0.16, 1.3), at=(-0.7 + k * 0.45, 0.48, 3.5), rot=(0.1, 0.4, 0), zone='cont_blue')
# d4: a pipe run with a flange
p = m.part('d4', pivot=(0, 0.4, -3.5))
p.tube([(-1.2, 0.3, -3.8), (0.0, 0.4, -3.4), (0.9, 0.6, -3.9), (1.3, 0.5, -3.0)], 0.16, 'copper', 8, bend=0.3)
p.cyl(0.3, 0.1, at=(-1.2, 0.3, -3.8), rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
# d5: a cracked engine bell
p = m.part('d5', pivot=(3.5, 0.9, 3.5))
with p.at((3.5, 0.9, 3.5), (1.2, 0.5, 0)):
    p.lathe([(0.3, -0.6), (0.45, -0.2), (0.75, 0.3), (0.95, 0.7), (0.85, 0.72), (0.4, -0.1)], zone='nozzle_hot', sides=10, angle=TAU * 0.75)
m.export()


# ============================================================================================== missile
m = Model('space/missile', density=20, max_atlas=128, ground=False, ao_dist=0.2, ao_rays=8, notes='missile (bow +Z): motor exit at z = -1.3')
b = m.body
with b.at((0, 0.4, 0), (PI / 2, 0, 0)):
    b.lathe([(0, -1.3), (0.16, -1.3), (0.2, -1.0), (0.2, 0.7), (0.17, 0.95), (0.1, 1.15), (0, 1.28)], zone='paint_white', sides=8,
            zones=['steel_dark', 'steel_dark', 'paint_white', 'paint_red', 'paint_red', 'glass_dark'])
b.cyl(0.21, 0.08, at=(0, 0.4, 0.2), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
for k in range(4):
    a = k * PI / 2 + PI / 4
    with b.at((0, 0.4, -0.9), (0, 0, a)):
        b.prism([(0.18, -0.35), (0.48, -0.42), (0.48, -0.25), (0.18, 0.15)], 0.03, rot=(PI / 2, 0, 0), zone='paint_dark')
nozzle(b, (0, 0.4, -1.3), 0.13, 0.18, 'glow_orange')
m.export()


# ============================================================================================== cargo icons
m = Model('space/cargo_fuel', density=32, max_atlas=256, notes='a fuel cell canister in a carry frame')
b = m.body
b.cyl(0.24, 0.8, at=(0, 0.5, 0), zone='paint_yellow', sides=12)
for y in (0.2, 0.5, 0.8):
    b.cyl(0.25, 0.05, at=(0, y, 0), zone='steel_dark', sides=12)
b.lathe([(0.24, 0.9), (0.2, 0.96), (0.08, 1.0), (0, 1.0)], zone='paint_yellow', sides=12)
b.cyl(0.05, 0.1, at=(0, 1.04, 0), zone='brass', sides=6)
b.cyl(0.09, 0.025, at=(0, 1.09, 0), zone='paint_red', sides=8)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.square_tube((sx * 0.27, 0.02, sz * 0.27), (sx * 0.27, 1.0, sz * 0.27), 0.03, zone='steel_dark')
b.frame([(-0.27, 1.0, -0.27), (0.27, 1.0, -0.27), (0.27, 1.0, 0.27), (-0.27, 1.0, 0.27)], s=0.03, zone='steel_dark', up=(0, 1, 0))
b.box((0.6, 0.04, 0.6), at=(0, 0.02, 0), zone='steel_dark')
m.decal('warn', at=(0, 0.62, 0.245), normal=(0, 0, 1), size=(0.16, 0.14))
m.decal('text', at=(0, 0.38, 0.245), normal=(0, 0, 1), size=(0.3, 0.1), text='H2', fg=INK)
m.export()

m = Model('space/cargo_parts', density=32, max_atlas=256, notes='an open crate of machine parts')
b = m.body
b.box((0.9, 0.06, 0.6), at=(0, 0.03, 0), zone='paint_olive')
for s in (-1, 1):
    b.box((0.9, 0.36, 0.05), at=(0, 0.21, s * 0.28), zone='paint_olive', bevel=0.008)
    b.box((0.05, 0.36, 0.6), at=(s * 0.43, 0.21, 0), zone='paint_olive', bevel=0.008)
    b.handle((s * 0.46, 0.3, -0.12), (s * 0.46, 0.3, 0.12), normal=(s, 0, 0))
for k, (x, z, r) in enumerate(((-0.2, -0.08, 0.15), (0.12, 0.1, 0.12), (0.25, -0.12, 0.09))):
    b.cyl(r, 0.06, at=(x, 0.42 + k * 0.02, z), rot=(0.3, 0, 0.2), zone='steel', sides=8)
    for t in range(8):
        a = t * TAU / 8
        b.box((0.04, 0.06, 0.04), at=(x + math.cos(a) * r, 0.42 + k * 0.02, z + math.sin(a) * r), rot=(0.3, -a, 0.2), zone='steel')
b.cyl(0.11, 0.26, at=(0.02, 0.36, -0.14), rot=(0, 0, PI / 2), zone='paint_blue', sides=8)
b.cyl(0.03, 0.08, at=(0.17, 0.36, -0.14), rot=(0, 0, PI / 2), zone='steel', sides=6)
m.decal('text', at=(0, 0.2, 0.306), normal=(0, 0, 1), size=(0.64, 0.17), text='PARTS', fg=CREAM)
m.export()

m = Model('space/cargo_salvage', density=32, max_atlas=256, notes='a heap of torn hull plate and a bent beam')
b = m.body
rng = random.Random(5)
for k in range(5):
    b.prism([(-0.3, -0.2), (0.25, -0.25), (0.35, 0.1), (0.1, 0.28), (-0.25, 0.2)], 0.04, at=(rng.uniform(-0.2, 0.2), 0.06 + k * 0.05, rng.uniform(-0.15, 0.15)),
            rot=(PI / 2 + rng.uniform(-0.4, 0.4), rng.uniform(0, PI), rng.uniform(-0.3, 0.3)), zone=['hull_mer', 'hull_rust', 'hull_kessler', 'hull_scrap', 'hull_halcyon'][k])
b.ibeam((-0.4, 0.1, 0.2), (0.35, 0.35, -0.15), w=0.1, h=0.12, t=0.015, zone='paint_dark')
b.tube([(-0.35, 0.05, -0.2), (-0.05, 0.2, -0.25), (0.3, 0.12, -0.05)], 0.035, 'copper', 6, bend=0.08)
m.export()
