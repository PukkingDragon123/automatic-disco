"""MERIDIAN's own hulls (the player's fleet), bow +Z, keel just above y = 0 (see _ships.py for the node conventions):

  space/ship_cutter    ~16 m light escort: a white UNAA hull with a faceted bow and canopy, a dorsal twin autocannon
                       (node 'turret'), a 2x2 missile pod, two engine nacelles on pylons, folding radiator wings
                       (loose: x_wing_l / x_wing_r) and a sensor mast with a dish (loose: x_mast)
  space/ship_frigate   ~26 m gunship: an armoured prow, a bridge tower, two twin turrets ('turret' fore, 'turret_b' aft),
                       two 3x2 missile pods, a main drive between two side nacelles, radiator wings (x_rad_l / x_rad_r),
                       an antenna farm (x_mast) and a shield emitter dome
"""
import math

from lib import Model, PI, TAU  # noqa: F401
from _ships import sec, hull, nacelle, turret, missile_pod, radiator, plates, greebles, rcs, lights, antenna, canopy, name_top, nozzle, rng_for, INK, CREAM  # noqa: F401

MODELS = ['space/ship_cutter', 'space/ship_frigate']


# ============================================================================================== cutter
m = Model('space/ship_cutter', density=10, max_atlas=512, ground=False, ao_dist=1.4, ao_rays=10, notes='player cutter: turret, x_wing_l/r, x_mast, eng_0/1, msl_0')
b = m.body
rng = rng_for('cutter')
S = [sec(-7.0, 1.7, 2.3, 0.7), sec(-5.6, 2.3, 2.7, 0.45), sec(-1.2, 2.5, 3.0, 0.35), sec(2.8, 2.1, 2.85, 0.45), sec(5.8, 1.25, 2.3, 0.8), sec(8.0, 0.3, 1.65, 1.25, c=0.12)]
hull(b, S, 'hull_mer', zones=['hull_mer_dark', 'hull_mer', 'hull_mer', 'hull_mer', 'hull_mer'])
# a raised spine and the bow chine strakes
b.loft([sec(-6.4, 0.7, 3.05, 2.2), sec(-1.0, 0.85, 3.35, 2.5), sec(2.0, 0.6, 3.1, 2.4), sec(3.2, 0.2, 2.9, 2.5, c=0.1)], zone='hull_mer_dark')
for s in (-1, 1):
    b.box((0.12, 0.3, 5.5), at=(s * 2.42, 1.7, 1.2), rot=(0, s * -0.12, 0), zone='steel_dark', bevel=0.03)
    b.box((0.1, 0.25, 3.0), at=(s * 1.75, 1.15, 5.6), rot=(0, s * -0.32, 0), zone='steel_dark')
canopy(b, (0, 2.75, 4.1), 0.75, 2.2, 0.55)
# engines on pylons
for i, s in enumerate((-1, 1)):
    nacelle(m, b, (s * 3.35, 1.55, -4.4), 0.72, 4.4, glow='glow_orange', zone='hull_mer', anchor='eng_%d' % i, pylon=s * 2.2)
    rcs(b, (s * 1.5, 2.0, 5.0), s)
    rcs(b, (s * 2.0, 2.2, -6.4), s)
nozzle(b, (0, 1.5, -7.0), 0.5, 0.8, 'glow_orange')
m.anchor('eng_2', (0, 1.5, -7.9))
# the dorsal turret aft of the spine hump
turret(m, 'turret', (0, 3.3, -2.6), r=0.85, barrels=2, L=2.7, gun_r=0.13, zone='hull_mer')
# missile pod on the starboard shoulder, sensor box to port
missile_pod(m, b, (1.35, 2.72, 1.6), cols=2, rows=2, cell=0.42, depth=1.7, zone='hull_mer_dark', anchor='msl_0')
b.box((0.8, 0.4, 1.2), at=(-1.3, 2.9, 1.5), zone='paint_dark', bevel=0.05)
b.box((0.5, 0.04, 0.7), at=(-1.3, 3.12, 1.5), zone='radfin')
plates(b, -1.6, 1.6, 2.92, -5.6, -3.8, 0, rng, zone='armor', thick=0.07)
greebles(b, rng, (-1.6, 1.6, -0.6, 1.0, 2.98), 6)
greebles(b, rng, (-1.3, 1.3, -6.6, -5.8, 2.6), 3)
# radiator wings (loose parts) with their running lights
for s, nm, col in ((-1, 'x_wing_l', 'red'), (1, 'x_wing_r', 'green')):
    w = m.part(nm, pivot=(s * 2.45, 1.95, -0.2))
    radiator(w, (s * 2.45, 1.95, -0.2), 3.6, 3.2, s, sweep=-1.3)
    lights(w, (s * 5.6, 1.95, -1.7), col)
mast = m.part('x_mast', pivot=(0.55, 3.3, -0.2))
antenna(mast, (0.55, 3.3, -0.2), 1.9, dish=0.55)
# markings
name_top(m, (0, 2.92, 1.3 - 0.0), 'MER-01', 2.6, 0.6, fg=INK)
m.decal('hazard', at=(0, 2.95, -6.0), normal=(0, 1, 0), up=(0, 0, 1), size=(2.4, 0.35))
for s in (-1, 1):
    m.decal('band', at=(s * 2.5, 1.9, -1.2), normal=(s, 0, 0), size=(5.0, 0.3), fg=CREAM)
    m.decal('text', at=(s * 2.52, 1.4, 1.5), normal=(s, 0, 0), size=(2.2, 0.55), text='UNAA', fg=INK)
m.anchor('shield', (0, 1.8, 0))
m.export()


# ============================================================================================== frigate
m = Model('space/ship_frigate', density=9, max_atlas=512, ground=False, ao_dist=1.6, ao_rays=10, notes='player frigate: turret, turret_b, x_rad_l/r, x_mast, eng_0..2, msl_0/1')
b = m.body
rng = rng_for('frigate')
S = [sec(-11.5, 2.6, 3.0, 0.6), sec(-9.5, 3.2, 3.5, 0.4), sec(-3.0, 3.4, 3.8, 0.3), sec(4.0, 3.2, 3.7, 0.35), sec(8.5, 2.4, 3.3, 0.6), sec(11.5, 1.4, 2.7, 1.0), sec(13.2, 0.4, 2.0, 1.4, c=0.15)]
hull(b, S, 'hull_mer', zones=['hull_mer_dark', 'hull_mer', 'hull_mer', 'hull_mer', 'hull_mer', 'hull_mer_dark'])
# armoured prow: a wedge of plate over the bow
b.loft([sec(6.0, 2.7, 4.0, 3.4), sec(10.0, 1.9, 3.7, 3.1), sec(12.6, 0.6, 3.1, 2.4, c=0.2)], zone='armor')
# bridge tower amidships
b.loft([sec(-3.5, 1.9, 5.0, 3.6), sec(-0.5, 2.0, 5.4, 3.6), sec(1.6, 1.5, 5.2, 3.6), sec(2.6, 0.9, 4.6, 3.6, c=0.3)], zone='hull_mer_dark')
b.box((2.6, 0.22, 0.35), at=(0, 5.0, 2.25), rot=(-0.5, 0, 0), zone='canopy')
for s in (-1, 1):
    b.box((0.3, 0.16, 1.2), at=(s * 1.4, 5.0, 1.0), zone='canopy')
    plates(b, 0.5, 3.1, 3.4, -9.0, 6.0, s, rng, zone='armor', thick=0.1)
    b.box((0.16, 0.4, 16.0), at=(s * 3.45, 2.0, -1.5), zone='steel_dark', bevel=0.03)
antenna(b, (0.9, 5.4, -1.5), 1.0)
# drives: a big main bell between two nacelles
nozzle(b, (0, 1.9, -11.5), 1.15, 1.7, 'glow_orange')
m.anchor('eng_0', (0, 1.9, -13.3))
for i, s in enumerate((-1, 1)):
    nacelle(m, b, (s * 4.3, 1.8, -8.6), 0.95, 5.2, glow='glow_orange', zone='hull_mer', anchor='eng_%d' % (i + 1), pylon=s * 3.1)
    rcs(b, (s * 2.05, 3.0, 9.8), s)
    rcs(b, (s * 3.3, 3.2, -10.6), s)
# guns
turret(m, 'turret', (0, 3.75, 5.4), r=1.05, barrels=2, L=3.2, gun_r=0.16, zone='hull_mer')
turret(m, 'turret_b', (0, 3.8, -6.4), r=1.05, barrels=2, L=3.2, gun_r=0.16, zone='hull_mer')
for i, s in enumerate((-1, 1)):
    missile_pod(m, b, (s * 2.15, 3.72, -1.8), cols=3, rows=2, cell=0.42, depth=2.2, zone='hull_mer_dark', anchor='msl_%d' % i)
# shield emitter dome on the tower
b.lathe([(0, 0), (0.7, 0.0), (0.7, 0.2), (0.55, 0.5), (0.2, 0.7), (0, 0.72)], at=(-0.6, 5.4, -2.2), zone='steel', sides=10)
b.cyl(0.4, 0.2, at=(-0.6, 5.85, -2.2), zone='glow_cyan', sides=8)
plates(b, -2.4, 2.4, 3.78, -10.8, -8.6, 0, rng, zone='armor', thick=0.08)
greebles(b, rng, (-2.6, 2.6, 7.6, 9.4, 3.3), 6)
greebles(b, rng, (-2.3, 2.3, -4.4, -3.6, 3.8), 4)
for s, nm in ((-1, 'x_rad_l'), (1, 'x_rad_r')):
    w = m.part(nm, pivot=(s * 3.5, 2.6, 1.8))
    radiator(w, (s * 3.5, 2.6, 1.8), 5.0, 3.6, s, ribs=5, sweep=-1.5)
    lights(w, (s * 7.0, 2.6, -0.2), 'red' if s < 0 else 'green')
mast = m.part('x_mast', pivot=(-0.9, 5.4, 0.2))
antenna(mast, (-0.9, 5.4, 0.2), 2.4, dish=0.75)
name_top(m, (0, 3.42, 9.7), 'MER-02', 3.2, 0.7, fg=INK)
m.decal('hazard', at=(0, 3.85, -9.7), normal=(0, 1, 0), up=(0, 0, 1), size=(4.0, 0.45))
for s in (-1, 1):
    m.decal('band', at=(s * 3.48, 2.6, -1.5), normal=(s, 0, 0), size=(14.0, 0.35), fg=CREAM)
    m.decal('text', at=(s * 3.62, 1.6, 4.0), normal=(s, 0, 0), size=(3.0, 0.7), text='UNAA', fg=INK)
m.anchor('shield', (0, 2.4, 0))
m.export()
