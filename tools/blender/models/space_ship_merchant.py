"""MERIDIAN's three merchant classes (they roam the sector's lanes; trade with them or raid them). Bow +Z, keel just
above y = 0 (see _ships.py for the node conventions):

  space/ship_hauler    ~36 m Kessler Combine bulk hauler: an ochre cab block, an open truss spine carrying six
                       stencilled containers (the two fore ones loose: x_cargo_a / x_cargo_b), a four-bell drive block
                       with radiator fins, a point-defence gun on the cab roof ('turret')
  space/ship_tanker    ~31 m Halcyon Waterworks ice tanker: a blue cab, three insulated spherical tanks in a tubular
                       frame (the fore tank loose: x_tank), twin drives, a roof gun ('turret'), a cargo boom (x_boom)
  space/ship_clipper   ~19 m Free Traders Guild clipper: a long cream needle hull with red flashes, swept wings
                       (x_wing_l / x_wing_r), two big drives, a dorsal gun ('turret'), a ventral cargo pod
"""
import math

from lib import Model, PI, TAU  # noqa: F401
from _ships import sec, hull, nacelle, turret, radiator, container, tank, plates, greebles, rcs, lights, antenna, canopy, name_top, nozzle, rng_for, INK, CREAM, WHITE  # noqa: F401

MODELS = ['space/ship_hauler', 'space/ship_tanker', 'space/ship_clipper']


def truss(b, z0, z1, x, y, s=0.32, zone='paint_dark', bays=6):
    """a square spine truss along z: four longerons, frames and diagonal braces"""
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.square_tube((sx * x, y + sy * 0.5, z0), (sx * x, y + sy * 0.5, z1), s, zone=zone)
    for k in range(bays + 1):
        z = z0 + (z1 - z0) * k / bays
        b.frame([(-x, y - 0.5, z), (x, y - 0.5, z), (x, y + 0.5, z), (-x, y + 0.5, z)], s=0.22, zone=zone, up=(0, 0, 1))
        if k < bays:
            z2 = z0 + (z1 - z0) * (k + 1) / bays
            for sx in (-1, 1):
                b.tube([(sx * x, y - 0.5, z), (sx * x, y + 0.5, z2)], 0.09, 'steel', 5)


# ============================================================================================== hauler
m = Model('space/ship_hauler', density=8, max_atlas=512, ground=False, ao_dist=1.6, ao_rays=10, notes='Kessler bulk hauler: turret, x_cargo_a/b, eng_0..3')
b = m.body
rng = rng_for('hauler')
# the cab block at the bow
hull(b, [sec(12.5, 3.0, 4.6, 0.6), sec(15.5, 3.1, 4.8, 0.5), sec(17.6, 2.4, 4.2, 1.0), sec(18.6, 1.4, 3.4, 1.6, c=0.3)], 'hull_kessler')
b.box((4.6, 0.5, 0.3), at=(0, 4.1, 17.9), rot=(-0.6, 0, 0), zone='canopy')
for s in (-1, 1):
    b.box((0.2, 0.45, 2.2), at=(s * 2.75, 4.0, 16.4), rot=(0, s * -0.25, 0), zone='canopy')
    rcs(b, (s * 2.9, 3.6, 13.0), s)
b.box((5.4, 0.4, 3.4), at=(0, 4.95, 14.4), zone='hull_kessler', bevel=0.06)
greebles(b, rng, (-2.2, 2.2, 12.8, 14.2, 5.15), 5)
antenna(b, (-1.6, 5.15, 15.6), 1.6, dish=0.6)
turret(m, 'turret', (1.2, 5.15, 15.4), r=0.62, barrels=1, L=2.0, gun_r=0.14, zone='hull_kessler')
name_top(m, (0, 4.82, 17.1), 'KESSLER', 4.0, 0.7, fg=INK)
# the spine truss and its six containers
truss(b, -11.0, 12.6, 0.9, 2.4)
cols = ['cont_red', 'cont_blue', 'cont_green', 'cont_yellow', 'cont_grey', 'cont_red']
labels = ['K-114', 'K-207', 'K-032', 'K-551', 'K-090', 'K-318']
for i, (s, z) in enumerate([(sx, zz) for zz in (8.6, 2.0, -4.6) for sx in (-1, 1)]):
    if i < 2:
        pc = m.part('x_cargo_' + 'ab'[i], pivot=(s * 1.55, 1.0, z))
        container(m, pc, (s * 1.55, 1.0, z), (2.5, 2.6, 6.2), cols[i], labels[i])
    else:
        container(m, b, (s * 1.55, 1.0, z), (2.5, 2.6, 6.2), cols[i], labels[i])
# the drive block
hull(b, [sec(-16.5, 3.0, 4.4, 0.6), sec(-14.5, 3.4, 4.7, 0.4), sec(-11.0, 3.2, 4.4, 0.6), sec(-10.2, 2.0, 3.6, 1.2)], 'hull_kessler', zones=['hull_gun', 'hull_kessler', 'hull_kessler'])
k = 0
for sx in (-1, 1):
    for sy in (0, 1):
        nozzle(b, (sx * 1.55, 1.5 + sy * 1.9, -16.5), 0.85, 1.3, 'glow_orange')
        m.anchor('eng_%d' % k, (sx * 1.55, 1.5 + sy * 1.9, -17.9))
        k += 1
for s in (-1, 1):
    radiator(b, (s * 3.3, 3.2, -13.2), 3.6, 2.6, s, ribs=3, sweep=-0.6)
    lights(b, (s * 5.8, 3.2, -14.4), 'red' if s < 0 else 'green')
    plates(b, 1.0, 3.6, 3.3, -16.0, -11.2, s, rng, zone='hull_gun', thick=0.1)
plates(b, -2.6, 2.6, 4.7, -15.6, -11.6, 0, rng, zone='hull_gun', thick=0.08)
m.decal('hazard', at=(0, 4.8, -16.2), normal=(0, 1, 0), up=(0, 0, 1), size=(5.0, 0.5))
m.anchor('shield', (0, 2.6, 0))
m.export()


# ============================================================================================== tanker
m = Model('space/ship_tanker', density=8, max_atlas=512, ground=False, ao_dist=1.6, ao_rays=10, notes='Halcyon ice tanker: turret, x_tank, x_boom, eng_0/1')
b = m.body
rng = rng_for('tanker')
hull(b, [sec(9.5, 2.6, 4.4, 0.7), sec(12.5, 2.8, 4.6, 0.6), sec(14.6, 2.0, 4.0, 1.1), sec(15.6, 0.9, 3.2, 1.7, c=0.3)], 'hull_halcyon')
b.box((3.8, 0.45, 0.28), at=(0, 3.9, 14.9), rot=(-0.6, 0, 0), zone='canopy')
for s in (-1, 1):
    b.box((0.18, 0.4, 1.8), at=(s * 2.45, 3.8, 13.4), rot=(0, s * -0.25, 0), zone='canopy')
    rcs(b, (s * 2.6, 3.4, 10.4), s)
greebles(b, rng, (-1.9, 1.9, 9.8, 12.0, 4.5), 6)
turret(m, 'turret', (0, 4.6, 10.6), r=0.62, barrels=2, L=1.9, gun_r=0.11, zone='hull_halcyon')
name_top(m, (0, 4.55, 13.0), 'HALCYON', 3.6, 0.65, fg=WHITE)
# the tank frame: two keel tubes, rings round each tank
for sx in (-1, 1):
    b.square_tube((sx * 1.7, 0.9, -9.6), (sx * 1.7, 0.9, 9.8), 0.42, zone='paint_dark')
    b.square_tube((sx * 1.7, 4.6, -9.6), (sx * 1.7, 4.6, 9.8), 0.3, zone='paint_dark')
tz = [5.6, -0.2, -6.0]
for i, z in enumerate(tz):
    p = m.part('x_tank', pivot=(0, 2.8, z)) if i == 0 else b
    tank(p, (0, 2.8, z), 2.7, zone='mli' if i != 1 else 'mli_silver')
    m.decal('text', at=(0, 5.5, z), normal=(0, 1, 0), up=(0, 0, 1), size=(2.4, 0.6), text='H2O', fg=INK)
    for sx in (-1, 1):
        b.tube([(sx * 1.7, 0.9, z), (sx * 2.2, 2.8, z), (sx * 1.7, 4.6, z)], 0.12, 'steel_dark', 6)
for z0, z1 in ((8.4, 2.8), (2.8, -3.0), (-3.0, -8.6)):
    b.tube([(0.9, 5.3, z0), (0.9, 5.3, z1)], 0.14, 'copper', 6)
# drive section
hull(b, [sec(-13.2, 2.4, 4.2, 0.8), sec(-11.6, 2.9, 4.6, 0.5), sec(-9.4, 2.7, 4.4, 0.7), sec(-8.8, 1.8, 3.6, 1.3)], 'hull_halcyon', zones=['hull_gun', 'hull_halcyon', 'hull_halcyon'])
for i, s in enumerate((-1, 1)):
    nozzle(b, (s * 1.3, 2.4, -13.2), 1.1, 1.6, 'glow_orange')
    m.anchor('eng_%d' % i, (s * 1.3, 2.4, -14.9))
    radiator(b, (s * 2.8, 3.0, -11.0), 2.8, 2.2, s, ribs=3, sweep=-0.5)
    lights(b, (s * 4.9, 3.0, -12.0), 'red' if s < 0 else 'green')
plates(b, -2.0, 2.0, 4.6, -12.6, -9.8, 0, rng, zone='hull_gun', thick=0.08)
boom = m.part('x_boom', pivot=(-2.0, 4.8, 8.6))
boom.square_tube((-2.0, 4.8, 8.6), (-2.0, 7.2, 4.0), 0.28, zone='paint_yellow')
boom.cyl(0.35, 0.5, at=(-2.0, 4.85, 8.6), rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
boom.cable((-2.0, 7.2, 4.0), (-2.0, 5.6, 3.6), 0.04, 0.1)
boom.box((0.6, 0.3, 0.6), at=(-2.0, 5.5, 3.6), zone='paint_yellow', bevel=0.04)
m.decal('hazard', at=(0, 4.65, -12.9), normal=(0, 1, 0), up=(0, 0, 1), size=(3.6, 0.45))
m.anchor('shield', (0, 2.8, 0))
m.export()


# ============================================================================================== clipper
m = Model('space/ship_clipper', density=10, max_atlas=512, ground=False, ao_dist=1.4, ao_rays=10, notes='Guild clipper: turret, x_wing_l/r, eng_0/1')
b = m.body
rng = rng_for('clipper')
S = [sec(-8.0, 1.6, 2.4, 0.7), sec(-6.0, 2.0, 2.7, 0.5), sec(-1.0, 1.9, 2.8, 0.5), sec(4.0, 1.4, 2.6, 0.7), sec(8.0, 0.7, 2.1, 1.0), sec(10.8, 0.15, 1.6, 1.35, c=0.06)]
hull(b, S, 'hull_guild')
b.loft([sec(-5.5, 0.9, 3.15, 2.3), sec(0.5, 0.8, 3.2, 2.4), sec(3.6, 0.35, 2.9, 2.3, c=0.15)], zone='hull_guild_red')
canopy(b, (0, 2.55, 5.2), 0.7, 2.4, 0.5)
for i, s in enumerate((-1, 1)):
    nacelle(m, b, (s * 2.55, 1.6, -5.6), 0.95, 5.6, glow='glow_cyan', zone='hull_guild', anchor='eng_%d' % i, pylon=s * 1.7, cowl=False)
    m.decal('band', at=(s * 1.9, 1.9, 1.5), normal=(s, 0, 0), size=(8.0, 0.35), fg=0xd8503a)
    rcs(b, (s * 1.25, 2.0, 6.4), s)
    w = m.part('x_wing_' + ('l' if s < 0 else 'r'), pivot=(s * 1.8, 1.4, -1.0))
    w.prism([(0, -3.6), (s * 5.2, -5.6), (s * 5.6, -4.6), (s * 0.2, 1.6)] if s > 0 else [(s * 0.2, 1.6), (s * 5.6, -4.6), (s * 5.2, -5.6), (0, -3.6)], 0.14,
            at=(s * 1.8, 1.4, -1.0), rot=(PI / 2, 0, 0), zone='hull_guild', bevel=0.03)
    w.box((0.3, 0.2, 1.4), at=(s * 7.2, 1.4, -6.0), zone='hull_guild_red', bevel=0.04)
    lights(w, (s * 7.25, 1.5, -5.3), 'red' if s < 0 else 'green')
    m.decal('band', at=(s * 4.5, 1.49, -5.2), normal=(0, 1, 0), up=(0, 0, 1), size=(2.2, 1.0), fg=0xd8503a)
turret(m, 'turret', (0, 3.15, -2.6), r=0.7, barrels=2, L=2.2, gun_r=0.11, zone='hull_guild')
greebles(b, rng, (-1.1, 1.1, -7.6, -6.2, 2.45), 4)
b.box((2.2, 1.0, 4.0), at=(0, 0.5, -1.0), zone='hull_gun', bevel=0.08)
name_top(m, (0, 2.62, 2.2), 'GUILD', 2.0, 0.6, fg=INK)
m.anchor('shield', (0, 1.8, 0))
m.export()
