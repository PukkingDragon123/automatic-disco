"""A fodder sack (prop 'fodder_sack'): a tied burlap sack of beast fodder, the mouth opened and turned down, a tin
scoop stood in it, a little spill of pellets and chaff round its foot, a painted stencil. Carried by the robot to a
trough, stacked in barns and stores. Anchor 'grab' is the neck (where a hand or a drone hook takes it).
"""
import math

from lib import Model, PI, TAU
from _factory import deco
from _bio import mound, stalks, stain

MODELS = ['prop_fodder_sack']
m = Model('prop_fodder_sack', density=32, notes='fodder sack (open, a scoop in it); grab = the neck')
b = m.body
r, h = 0.24, 0.66
# the sack: a burlap shell, its mouth rolled down, the fodder heaped inside, a twine round the roll
p = [(0, 0.0), (r * 0.85, 0.0), (r * 1.0, 0.06), (r * 1.06, h * 0.3), (r * 1.02, h * 0.6), (r * 0.92, h * 0.78),
     (r * 0.96, h * 0.84), (r * 1.02, h * 0.9), (r * 0.98, h * 0.94), (r * 0.86, h * 0.95), (r * 0.84, h * 0.88), (r * 0.82, h * 0.74), (0, h * 0.74)]
with b.at((0, 0, 0), (0, 0.4, 0), scale=(1, 1, 0.84)):
    b.lathe(p, zone='burlap', sides=11, phase=0.15)
    b.lathe([(0, h * 0.87), (r * 0.84, h * 0.87), (r * 0.84, h * 0.88), (0, h * 0.88)], zone='burlap', sides=11, phase=0.15)
    mound(b, (0, 0), r * 0.8, r * 0.8, 0.09, 'fodder', seed=2, n=10, rings=2, lump=0.18, y0=h * 0.86, top=0.4)
    b.tube([(r * 1.0 * math.cos(TAU * k / 12), h * 0.885, -r * 1.0 * math.sin(TAU * k / 12)) for k in range(12)], 0.008, zone='rope', sides=4, closed=True, caps=False)
    deco(m, b, 'band', (0, h * 0.46, r * 1.07), (0, 0, 1), size=(r * 1.4, 0.04), fg=0x2f5a3a)
    deco(m, b, 'band', (0, h * 0.24, r * 1.07), (0, 0, 1), size=(r * 1.4, 0.03), fg=0x8a3020)
# the scoop stood in it (a tin scoop on a short handle)
with b.at((0.06, h * 0.9, -0.02), (0.5, 0.3, 0.2)):
    b.lathe([(0, -0.06), (0.05, -0.055), (0.06, 0.04), (0.056, 0.04), (0.046, -0.05), (0, -0.054)], at=(0, 0, 0), zone='tin', sides=9)
    b.cyl(0.014, 0.12, at=(0, 0.1, 0), zone='wood', sides=6)
# the spill at its foot
mound(b, (0.28, 0.12), 0.14, 0.1, 0.03, 'fodder', seed=4, n=8, rings=2, lump=0.3, top=0.3)
stalks(b, (0.2, 0.1), 0.25, 0.2, 0.02, 14, seed=5, zone='hay', length=(0.1, 0.2))
stain(b, 0.0, 0.0, 0.38, zone='mud', seed=6)
m.anchor('grab', (0.0, h * 0.9, 0.0))
m.export(decimate=0.75)  # V9 4.1: props a little lower poly (the silhouette holds)
