"""The Lamp (building 'lamp', 1 x 1 cell): the room light a Barn, Clinic or Research Room needs. A square timber post on a
cast footing (an iron shoe bolted through it, a poured block under that), a bracket arm braced back to the post with an
angle strut and an iron hanger plate; on the hook a hurricane lantern burns (tin fount, wire guard, glass globe, a
warm flame). A wick-trimmer and a spare can of lamp oil at the foot, a coil of rope hung on a peg, a hook for a
lead rope. Always lit: no status node.
"""
import math

from lib import Model, PI, TAU
from _factory import deco
from _bio import lantern, rope_coil, stain

MODELS = ['prop_lamp']
m = Model('prop_lamp', density=32, notes='room lamp: a lantern on a bracket post (always lit)')
b = m.body
PX, PZ, H = -0.18, -0.18, 2.32
# ---- the footing and iron shoe
b.box((0.34, 0.12, 0.34), at=(PX, 0.06, PZ), zone='concrete', bevel=0.02)
b.box((0.16, 0.24, 0.16), at=(PX, 0.24, PZ), zone='iron', bevel=0.004)
for n in ((1, 0, 0), (0, 0, 1)):
    for y in (0.18, 0.3):
        b.bolt((PX + n[0] * 0.082, y, PZ + n[2] * 0.082), n, 0.016, zone='steel_dark', washer=True)
for s in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
    b.bolt((PX + s[0] * 0.13, 0.125, PZ + s[1] * 0.13), (0, 1, 0), 0.02, zone='steel_dark')
# ---- the post, its chamfered cap, the bracket arm and its strut
b.box((0.12, H - 0.12, 0.12), at=(PX, 0.12 + (H - 0.12) / 2, PZ), zone='wood_dark', bevel=0.012)
b.cyl(0.09, 0.05, at=(PX, H + 0.025, PZ), zone='wood_dark', sides=4, r2=0.04, phase=PI / 4)
AX0, AX1, AY = PX, 0.42, H - 0.16
b.box((AX1 - AX0 + 0.12, 0.1, 0.08), at=((AX0 + AX1) / 2 + 0.06, AY, PZ), zone='wood', bevel=0.01)
b.box((0.18, 0.2, 0.01), at=(PX + 0.1, AY - 0.02, PZ + 0.066), zone='iron')
b.box((0.18, 0.2, 0.01), at=(PX + 0.1, AY - 0.02, PZ - 0.066), zone='iron')
for s in (-1, 1):
    b.bolts([(PX + 0.04, AY + 0.04, PZ + s * 0.072), (PX + 0.16, AY - 0.06, PZ + s * 0.072)], (0, 0, s), 0.014)
b.angle((PX + 0.06, AY - 0.5, PZ - 0.02), (AX1 - 0.12, AY - 0.05, PZ - 0.02), w=0.04, t=0.006, zone='iron', up=(0, 0, 1))
b.bolt((PX + 0.066, AY - 0.5, PZ), (1, 0, 0), 0.014)
# the hanger: an iron strap over the arm's end, a ring and S-hook
HX = AX1 - 0.02
b.box((0.04, 0.14, 0.1), at=(HX, AY, PZ), zone='iron', bevel=0.003)
ring = [(HX + math.cos(TAU * i / 8) * 0.03, AY - 0.1 + math.sin(TAU * i / 8) * 0.03, PZ) for i in range(8)]
b.tube(ring, 0.006, zone='iron', sides=4, closed=True, caps=False)
b.tube([(HX, AY - 0.13, PZ), (HX + 0.02, AY - 0.16, PZ), (HX, AY - 0.2, PZ), (HX - 0.02, AY - 0.23, PZ), (HX, AY - 0.25, PZ)], 0.005, zone='iron', sides=4)
lantern(b, (HX, AY - 0.25, PZ), scale=1.25)
# a little soot on the arm over the chimney
b.box((0.16, 0.006, 0.084), at=(HX - 0.04, AY - 0.052, PZ), zone='firebrick_soot')
# ---- the peg with its coil of rope, a lead-rope hook, the oil can and the trimmer at the foot
b.cyl(0.018, 0.12, at=(PX, 1.42, PZ + 0.11), rot=(PI / 2 - 0.2, 0, 0), zone='wood', sides=6)
rope_coil(b, (PX, 1.3, PZ + 0.12), r=0.13, turns=4, thick=0.016, axis_up=False)
b.tube([(PX + 0.062, 1.0, PZ), (PX + 0.11, 1.0, PZ), (PX + 0.13, 0.96, PZ), (PX + 0.11, 0.93, PZ)], 0.008, zone='iron', sides=4)
OX, OZ = 0.18, 0.2
b.box((0.16, 0.24, 0.1), at=(OX, 0.12, OZ), rot=(0, 0.4, 0), zone='paint_red', bevel=0.012)
b.cyl(0.02, 0.05, at=(OX + 0.03, 0.26, OZ - 0.01), zone='brass', sides=6)
b.handle((OX - 0.05, 0.245, OZ + 0.02), (OX + 0.0, 0.245, OZ - 0.0), r=0.007, out=0.04, zone='steel', normal=(0, 1, 0))
deco(m, b, 'warn', (OX + 0.022, 0.12, OZ + 0.046), (math.sin(0.4), 0, math.cos(0.4)), size=(0.07, 0.07))
b.box((0.12, 0.012, 0.03), at=(0.0, 0.006, 0.3), rot=(0, 0.9, 0), zone='steel')
stain(b, OX - 0.02, OZ + 0.02, 0.16, zone='mud', seed=4)
stain(b, PX, PZ, 0.3, zone='mud', seed=6, y0=0.121)
m.export(decimate=0.75)  # V9 4.1: props a little lower poly (the silhouette holds)
