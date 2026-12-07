"""The Shelf (building 'shelf', 2 x 1 cells): storage racking for a room. Four slotted steel angle uprights on foot
plates, three plank shelves on angle rails bolted through the slots, a cross brace of flat bar at the back and on each
end. Stocked: on the bottom shelf two burlap sacks of fodder and a crate; on the middle a row of specimen jars, a
coil of rope, reagent bottles and a tin box; on the top a stack of ledgers, a lantern and a roll of canvas. Mud
splashes at the foot.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, stencil
from _bio import sack, jar, bottle, rope_coil, crate_box, stain, lantern

MODELS = ['prop_shelf']
m = Model('prop_shelf', density=32, notes='shelving: slotted angle racking, stocked')
b = m.body
rnd = random.Random(8)
W, D, H = 1.86, 0.62, 1.9
X0, Z0 = W / 2 - 0.03, D / 2 - 0.03
ZC = -0.1
SH = (0.16, 0.82, 1.48)
# ---- uprights (slotted angle, open to the inside), foot plates
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * X0, ZC + sz * Z0
        b.angle((x, 0.0, z), (x, H, z), w=0.05, t=0.006, zone='paint_slate', up=(-sx, 0, 0))
        b.box((0.09, 0.008, 0.09), at=(x - sx * 0.02, 0.004, z - sz * 0.02), zone='steel_dark')
        b.bolt((x - sx * 0.04, 0.01, z - sz * 0.04), (0, 1, 0), 0.012)
# slot holes: a painted row of dark slots up each upright face
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * X0, ZC + sz * Z0
        m.rivet_line((x + sx * 0.0035, 0.06, z - sz * 0.025), (x + sx * 0.0035, H - 0.04, z - sz * 0.025), 0.08)
# ---- the shelves: angle rails front and back, planks across, end rails
for y in SH:
    for sz in (-1, 1):
        b.angle((-X0, y, ZC + sz * Z0), (X0, y, ZC + sz * Z0), w=0.045, t=0.005, zone='paint_slate', up=(0, 1, 0))
        b.bolts([(sx * (X0 - 0.002), y + 0.02, ZC + sz * (Z0 + 0.004)) for sx in (-1, 1)], (0, 0, sz), 0.012)
    for sx in (-1, 1):
        b.angle((sx * X0, y, ZC - Z0), (sx * X0, y, ZC + Z0), w=0.04, t=0.005, zone='paint_slate', up=(0, 1, 0))
    for k in range(4):
        z = ZC - Z0 + 0.08 + k * (2 * Z0 - 0.16) / 3
        b.box((W - 0.1, 0.024, 0.13), at=(0, y + 0.012 + 0.005, z), zone='wood' if (k + int(y * 10)) % 2 else 'wood_worn', bevel=0.004)
# top rail and the cross braces (flat bar) at the back and the two ends
b.angle((-X0, H, ZC - Z0), (X0, H, ZC - Z0), w=0.04, t=0.005, zone='paint_slate')
for (a, c) in (((-X0, SH[0], ZC - Z0 - 0.006), (0, SH[2], ZC - Z0 - 0.006)), ((0, SH[0], ZC - Z0 - 0.006), (-X0, SH[2], ZC - Z0 - 0.006)),
               ((X0, SH[0], ZC - Z0 - 0.006), (0, SH[2], ZC - Z0 - 0.006)), ((0, SH[0], ZC - Z0 - 0.006), (X0, SH[2], ZC - Z0 - 0.006))):
    d = (c[0] - a[0], c[1] - a[1])
    L = math.hypot(*d)
    b.box((L, 0.035, 0.006), at=((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, a[2]), rot=(0, 0, math.atan2(d[1], d[0])), zone='steel_dark')
b.bolt((-X0 / 2, (SH[0] + SH[2]) / 2, ZC - Z0 - 0.012), (0, 0, -1), 0.014)
b.bolt((X0 / 2, (SH[0] + SH[2]) / 2, ZC - Z0 - 0.012), (0, 0, -1), 0.014)
for sx in (-1, 1):
    for (y0, y1, z0, z1) in ((SH[0], SH[1], -Z0, Z0), (SH[0], SH[1], Z0, -Z0)):
        L = math.hypot(y1 - y0, z1 - z0)
        b.box((0.006, 0.03, L), at=(sx * (X0 + 0.006), (y0 + y1) / 2, ZC), rot=(-math.atan2(y1 - y0, z1 - z0), 0, 0), zone='steel_dark')
# ---- stock: bottom shelf
Y0 = SH[0] + 0.03
sack(b, (-0.6, Y0, ZC + 0.02), h=0.56, r=0.2, zone='burlap', yaw=0.3, lean=0.05)
sack(b, (-0.2, Y0, ZC - 0.05), h=0.5, r=0.19, zone='burlap', yaw=-0.4, lean=-0.12, squash=0.7)
crate_box(b, (0.42, Y0, ZC - 0.02), size=(0.62, 0.36, 0.46), yaw=0.05, open_top=True)
for k in range(5):
    x = 0.2 + (k % 3) * 0.16
    b.box((0.12, 0.06, 0.1), at=(x, Y0 + 0.37 + (k // 3) * 0.06, ZC - 0.06 + (k % 2) * 0.12), rot=(0, rnd.uniform(-0.4, 0.4), 0), zone='fodder', bevel=0.02)
# middle shelf: jars of specimens, a rope coil, bottles, a tin box
Y1 = SH[1] + 0.03
for k in range(4):
    jar(b, (-0.78 + k * 0.15, Y1, ZC + 0.08 - (k % 2) * 0.1), r=0.06, h=0.2 if k % 2 else 0.16, fluid=['vial_amber', 'vial_green', 'vial_amber', 'vial_teal'][k], fill=0.8, lid='brass' if k % 2 else 'steel', sides=8)
rope_coil(b, (-0.05, Y1, ZC), r=0.17, turns=5, thick=0.02)
for k in range(5):
    bottle(b, (0.3 + k * 0.1, Y1, ZC + 0.12 - (k % 2) * 0.08), r=0.04, h=0.2 + (k % 3) * 0.03, zone='glass_dark' if k % 2 else 'glass',
           fluid=None if k % 2 else ['vial_red', 'vial_violet', 'vial_teal'][k // 2], stopper='cork' if k % 3 else 'rubber')
b.box((0.24, 0.12, 0.18), at=(0.72, Y1 + 0.06, ZC - 0.08), zone='tin', bevel=0.008)
b.box((0.25, 0.02, 0.19), at=(0.72, Y1 + 0.125, ZC - 0.08), zone='paint_red', bevel=0.004)
# top shelf: ledgers, a lantern (unlit), a canvas roll
Y2 = SH[2] + 0.03
for k in range(5):
    b.box((0.3, 0.05, 0.22), at=(-0.6, Y2 + 0.025 + k * 0.05, ZC + 0.0), rot=(0, rnd.uniform(-0.15, 0.15), 0),
          zone=['leather', 'fabric_red', 'fabric_olive', 'leather', 'fabric_blue'][k], bevel=0.006)
x = -0.3
for k in range(8):
    t, h = rnd.uniform(0.04, 0.07), rnd.uniform(0.22, 0.3)
    b.box((t, h, 0.2), at=(x + t / 2, Y2 + h / 2, ZC), rot=(0, 0, -0.28 if k == 7 else 0), zone=['fabric_ochre', 'leather', 'fabric_plum', 'wood_dark'][k % 4], bevel=0.004)
    x += t + 0.006
b.cyl(0.11, 0.7, at=(0.55, Y2 + 0.11, ZC - 0.05), rot=(0, 0, PI / 2), zone='canvas', sides=8)
b.cyl(0.08, 0.705, at=(0.55, Y2 + 0.11, ZC - 0.05), rot=(0, 0, PI / 2), zone='wood_dark', sides=8, caps=(True, True))
for x in (0.35, 0.75):
    b.cyl(0.113, 0.03, at=(x, Y2 + 0.11, ZC - 0.05), rot=(0, 0, PI / 2), zone='rope', sides=8)
stain(b, 0.0, ZC + Z0 + 0.06, 0.5, zone='mud', seed=3)
m.export()
