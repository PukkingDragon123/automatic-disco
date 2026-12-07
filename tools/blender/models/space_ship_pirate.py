"""The sector's pirates: cobbled, rusty, re-plated hulls with welded scrap armour and red war paint. Bow +Z, keel just
above y = 0 (see _ships.py for the node conventions):

  space/ship_raider    ~15 m raider: an asymmetric wedge of mismatched plates, a ram prow with welded spikes, a heavy
                       single-barrel autocannon ('turret'), one big drive and a smaller salvaged one, a scrap radiator
                       (x_rad), a bolted-on armour slab (x_plate), a whip antenna (x_mast)
  space/ship_marauder  ~25 m marauder: a converted ore freighter, slab armour welded over the flanks (x_armor_l /
                       x_armor_r), two gun turrets ('turret', 'turret_b'), a missile rack, three mismatched drives
"""
import math

from lib import Model, PI, TAU  # noqa: F401
from _ships import sec, hull, nacelle, turret, missile_pod, radiator, plates, greebles, rcs, lights, antenna, canopy, name_top, nozzle, rng_for, INK, CREAM, WHITE  # noqa: F401

MODELS = ['space/ship_raider', 'space/ship_marauder']


def slab(b, at, size, rot, zone, rng):
    """a welded scrap slab: plate, weld beads at its edges, a few bolts"""
    x, y, z = at
    w, h, d = size
    b.box(size, at=at, rot=rot, zone=zone, bevel=0.03)
    with b.at(at, rot):
        b.box((w + 0.06, 0.06, 0.08), at=(0, h / 2, d / 2 - 0.05), zone='steel_dark')
        b.box((w + 0.06, 0.06, 0.08), at=(0, h / 2, -d / 2 + 0.05), zone='steel_dark')
        b.bolts([(sx * (w / 2 - 0.2), h / 2, sz * (d / 2 - 0.25)) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.1)


# ============================================================================================== raider
m = Model('space/ship_raider', density=10, max_atlas=512, ground=False, ao_dist=1.3, ao_rays=10, notes='pirate raider: turret, x_rad, x_plate, x_mast, eng_0/1')
b = m.body
rng = rng_for('raider')
S = [sec(-6.5, 1.9, 2.3, 0.6), sec(-5.0, 2.4, 2.6, 0.4), sec(-0.5, 2.6, 2.8, 0.35), sec(3.5, 2.0, 2.5, 0.5), sec(6.5, 1.0, 1.9, 0.8, c=0.3)]
hull(b, S, 'hull_rust', zones=['hull_scrap', 'hull_rust', 'hull_pirate', 'hull_rust'])
# the ram prow: a wedge with welded spikes
b.loft([sec(5.8, 1.6, 2.2, 0.7), sec(7.6, 0.9, 1.8, 1.0), sec(8.8, 0.2, 1.45, 1.25, c=0.06)], zone='steel_dark')
for x, y in ((-0.7, 1.6), (0.7, 1.6), (0.0, 1.1), (-1.0, 1.0), (1.0, 1.0)):
    b.cyl(0.16, 1.6, at=(x, y, 8.4 - abs(x) * 0.8), rot=(PI / 2, 0, 0), zone='rust', sides=5, r2=0.02)
# a hump cockpit offset to port (salvaged)
canopy(b, (-0.8, 2.6, 2.6), 0.6, 1.8, 0.5, frame='rust')
# the big gun forward of amidships
turret(m, 'turret', (0.7, 2.85, 0.6), r=0.8, barrels=1, L=3.6, gun_r=0.2, zone='hull_scrap')
# drives: one big bell, one salvaged smaller pod
nozzle(b, (-0.6, 1.5, -6.5), 1.05, 1.5, 'glow_red')
m.anchor('eng_0', (-0.6, 1.5, -8.0))
nacelle(m, b, (2.7, 1.3, -4.6), 0.6, 3.6, glow='glow_red', zone='hull_scrap', anchor='eng_1', pylon=2.0, cowl=False)
rcs(b, (-2.45, 2.0, -5.6), -1)
rcs(b, (1.9, 2.0, 4.0), 1)
for k in range(5):
    slab(b, (rng.uniform(-1.6, 1.6), 2.8 + 0.06, rng.uniform(-5.0, -1.6)), (rng.uniform(0.8, 1.5), 0.1, rng.uniform(0.9, 1.6)), (0, rng.uniform(-0.3, 0.3), 0),
         rng.choice(['hull_scrap', 'rust', 'hull_pirate']), rng)
greebles(b, rng, (-1.4, 1.4, -6.2, -5.4, 2.4), 3, zones=('rust', 'steel_dark', 'hull_scrap'))
xr = m.part('x_rad', pivot=(-2.5, 1.8, -2.4))
radiator(xr, (-2.5, 1.8, -2.4), 2.6, 2.4, -1, ribs=3, zone='rust', frame='steel_dark', sweep=-0.9)
lights(xr, (-4.9, 1.8, -3.5), 'red')
xp = m.part('x_plate', pivot=(2.7, 1.5, 1.2))
slab(xp, (2.7, 1.5, 1.2), (0.16, 1.5, 3.4), (0, 0.12, 0.25), 'hull_pirate', rng)
mast = m.part('x_mast', pivot=(-1.4, 2.8, -1.0))
mast.tube([(-1.4, 2.8, -1.0), (-1.5, 4.6, -1.6), (-1.6, 5.6, -2.6)], 0.05, 'steel', 5)
mast.cyl(0.1, 0.18, at=(-1.6, 5.65, -2.6), zone='glow_red', sides=6)
# war paint: red teeth on the prow, a stencilled tally
for s in (-1, 1):
    m.decal('hazard', at=(s * 1.55, 1.5, 6.2), normal=(s, 0, 0), size=(2.6, 0.6), fg=0xd8503a, bg=0x1e232c, stripe=2)
name_top(m, (0, 2.82, -5.6), 'XIII', 1.6, 0.6, fg=0xd8503a, worn=0.45)
m.anchor('shield', (0, 1.7, 0))
m.export()


# ============================================================================================== marauder
m = Model('space/ship_marauder', density=9, max_atlas=512, ground=False, ao_dist=1.5, ao_rays=10, notes='pirate marauder: turret, turret_b, x_armor_l/r, eng_0..2, msl_0')
b = m.body
rng = rng_for('marauder')
S = [sec(-11.0, 2.6, 3.4, 0.6), sec(-9.0, 3.1, 3.8, 0.4), sec(-2.0, 3.2, 4.0, 0.4), sec(5.0, 3.0, 3.9, 0.5), sec(9.0, 2.2, 3.4, 0.9), sec(11.4, 0.9, 2.6, 1.4, c=0.3)]
hull(b, S, 'hull_scrap', zones=['hull_rust', 'hull_scrap', 'hull_pirate', 'hull_scrap', 'hull_rust'])
b.loft([sec(-8.0, 2.0, 5.0, 3.8), sec(-4.0, 2.2, 5.3, 3.8), sec(-2.2, 1.6, 5.0, 3.8, c=0.3)], zone='hull_rust')
b.box((3.0, 0.4, 0.3), at=(0, 5.0, -2.2), rot=(-0.5, 0, 0), zone='canopy')
turret(m, 'turret', (0, 3.95, 5.2), r=1.0, barrels=2, L=3.0, gun_r=0.17, zone='hull_pirate')
turret(m, 'turret_b', (1.3, 5.3, -5.8), r=0.8, barrels=2, L=2.4, gun_r=0.13, zone='hull_scrap')
missile_pod(m, b, (-1.9, 3.95, 1.0), cols=3, rows=2, cell=0.45, depth=2.2, zone='hull_rust', anchor='msl_0')
nozzle(b, (0, 1.8, -11.0), 1.2, 1.7, 'glow_red')
m.anchor('eng_0', (0, 1.8, -12.8))
nacelle(m, b, (-3.8, 1.6, -8.4), 0.8, 4.4, glow='glow_red', zone='hull_rust', anchor='eng_1', pylon=-2.8)
nacelle(m, b, (3.9, 2.0, -8.0), 0.65, 3.6, glow='glow_orange', zone='hull_scrap', anchor='eng_2', pylon=2.9, cowl=False)
for k in range(8):
    slab(b, (rng.uniform(-2.4, 2.4), 4.0 + 0.06, rng.uniform(-10.2, 9.0)), (rng.uniform(0.9, 1.8), 0.12, rng.uniform(1.0, 2.2)), (0, rng.uniform(-0.25, 0.25), 0),
         rng.choice(['hull_scrap', 'rust', 'hull_pirate', 'armor']), rng)
for x, y in ((-1.0, 2.2), (1.0, 2.2), (0.0, 1.6)):
    b.cyl(0.2, 1.8, at=(x, y, 11.8), rot=(PI / 2, 0, 0), zone='rust', sides=5, r2=0.02)
for s, nm in ((-1, 'x_armor_l'), (1, 'x_armor_r')):
    a = m.part(nm, pivot=(s * 3.3, 2.2, 0.0))
    for k, (z0, z1) in enumerate(((-7.5, -2.5), (-2.2, 3.2), (3.5, 8.0))):
        slab(a, (s * 3.35, 2.2, (z0 + z1) / 2), (0.22, 2.4, z1 - z0), (0, 0, s * (0.08 + 0.04 * k)), ['armor', 'hull_rust', 'hull_scrap'][k], rng)
    lights(a, (s * 3.5, 3.5, -7.0), 'red')
greebles(b, rng, (-2.0, 2.0, -10.6, -9.2, 3.8), 4, zones=('rust', 'steel_dark', 'hull_scrap'))
antenna(b, (-1.2, 5.3, -6.4), 2.0)
for s in (-1, 1):
    m.decal('hazard', at=(s * 2.6, 2.0, 9.6), normal=(s, 0, 0), size=(3.0, 0.8), fg=0xd8503a, bg=0x1e232c, stripe=2)
name_top(m, (0, 3.92, 8.6), 'RED XIII', 3.6, 0.7, fg=0xd8503a, worn=0.4)
m.anchor('shield', (0, 2.4, 0))
m.export()
