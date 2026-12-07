"""The lead pole (prop 'lead_pole'): what the robot leads a caught beast home with. A 2.2 m steel catch pole lying
along +z from the grip: a rubber grip with a finger guard, the cable lock (a thumb lever and a ratchet collar), the
pole with two taped bands, a swivel head at the far end and the noose (a plastic-sheathed wire loop) leaving it, a
lead rope clipped to the head and coiled back to a hook at the grip. Anchors: 'grip' (the robot's hand, origin),
'noose' (the beast's neck: the centre of the loop).
"""
import math

from lib import Model, PI, TAU
from _factory import deco
from _bio import rope_coil

MODELS = ['pen_lead_pole']
m = Model('pen_lead_pole', density=32, notes='catch / lead pole along +z; grip = the hand (origin), noose = the neck loop')
b = m.body
L = 2.2
Y = 0.0
# the grip, the finger guard, the lock lever and collar
b.cyl(0.026, 0.3, at=(0, Y, 0.0), rot=(PI / 2, 0, 0), zone='rubber', sides=8)
for k in range(6):
    b.cyl(0.028, 0.012, at=(0, Y, -0.12 + k * 0.05), rot=(PI / 2, 0, 0), zone='rubber', sides=8)
b.cyl(0.024, 0.04, at=(0, Y, -0.17), rot=(PI / 2, 0, 0), zone='rubber', sides=8, r2=0.03)
b.cyl(0.05, 0.016, at=(0, Y, 0.17), rot=(PI / 2, 0, 0), zone='plastic_red', sides=10)
b.cyl(0.032, 0.08, at=(0, Y, 0.23), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
for k in range(5):
    b.cyl(0.035, 0.006, at=(0, Y, 0.2 + k * 0.014), rot=(PI / 2, 0, 0), zone='steel', sides=8)
with b.at((0, Y + 0.03, 0.22), (-0.35, 0, 0)):
    b.box((0.022, 0.016, 0.14), at=(0, 0.01, 0.06), zone='paint_red', bevel=0.004)
    b.cyl(0.008, 0.04, at=(0, 0.0, 0.0), rot=(0, 0, PI / 2), zone='steel', sides=5)
# the pole: a steel tube with two taped bands and a hook for the rope coil
b.cyl(0.02, L - 0.3, at=(0, Y, 0.27 + (L - 0.3) / 2), rot=(PI / 2, 0, 0), zone='alu', sides=8)
for z in (0.9, 1.5):
    b.cyl(0.022, 0.08, at=(0, Y, z), rot=(PI / 2, 0, 0), zone='hazard', sides=8)
b.tube([(0, Y + 0.02, 0.4), (0, Y + 0.07, 0.4), (0, Y + 0.08, 0.44), (0, Y + 0.06, 0.46)], 0.005, zone='steel', sides=4)
# the swivel head and the noose (out and down, as it hangs round a neck)
HZ = 0.27 + L - 0.3
b.cyl(0.03, 0.1, at=(0, Y, HZ + 0.03), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
b.cyl(0.024, 0.06, at=(0, Y, HZ + 0.1), rot=(PI / 2, 0, 0), zone='steel', sides=8, r2=0.016)
b.box((0.05, 0.03, 0.03), at=(0, Y - 0.02, HZ + 0.12), zone='steel_dark', bevel=0.004)
NR = 0.22
NC = (0, Y - 0.05 - NR * 0.8, HZ + 0.15 + NR * 0.6)
loop = [(NC[0] + math.sin(t) * NR * 0.9, NC[1] + math.cos(t) * NR * 0.8, NC[2] + math.cos(t) * NR * 0.6) for t in [k * TAU / 16 for k in range(16)]]
b.tube(loop, 0.009, zone='plastic_yellow', sides=5, closed=True, caps=False)
b.tube([(0, Y - 0.02, HZ + 0.13), loop[0]], 0.009, zone='plastic_yellow', sides=5)
# the lead rope: clipped at the head, back along the pole, coiled over the hook
b.box((0.02, 0.05, 0.012), at=(0.03, Y - 0.01, HZ + 0.06), zone='steel', bevel=0.003)
b.hose([(0.03, Y - 0.03, HZ + 0.06), (0.05, Y - 0.14, HZ - 0.6), (0.04, Y - 0.12, 0.9), (0.02, Y + 0.0, 0.44)], 0.009, zone='rope')
rope_coil(b, (0.0, Y + 0.08, 0.44), r=0.09, turns=3, thick=0.012, axis_up=False)
deco(m, b, 'band', (0, Y + 0.021, 0.6), (0, 1, 0), up=(0, 0, 1), size=(0.18, 0.024), fg=0xd8ac5b)
m.anchor('grip', (0, Y, 0.0))
m.anchor('noose', NC)
m.export()
