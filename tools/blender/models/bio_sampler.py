"""The Sampler (bio machine 'sampler', 1 x 1 cell): where a beast stands to give a tissue sample. A steel column on a
cast cross foot carries a swinging boom; from its spring balancer the biopsy gun hangs on a coiled cable (a pistol
grip, a trigger guard, the glass sample chamber and the needle). Beside it a stainless trolley: on top a rack of
glass tubes holding pink tissue in fluid, a swab jar, a scalpel tray and a clipboard; underneath the chiller (cream
enamel, a frosted lid, its compressor grille and the status lens 'lamp') and a red sharps tin. A drain grate and
blood drips on the floor. Anchor 'work' is where the beast stands (in front), 'out' the sample rack.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, gauge, plate, weld, weld_ring, stencil, AX, AZ
from _bio import vial, jar, stain, rot_to

MODELS = ['bio_sampler']
m = Model('bio_sampler', density=32, max_atlas=512, notes='sampler; lamp = chiller status lens, work = where the beast stands')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_teal', 'paint_red': 'enamel_magenta'})
rnd = random.Random(2)
# ---- the column on its cast foot, the swing boom, the spring balancer, the coiled cable, the gun
CX, CZ = -0.3, -0.28
for a in (0.25, 0.25 + PI / 2, 0.25 + PI, 0.25 + 3 * PI / 2):
    b.box((0.36, 0.05, 0.07), at=(CX + math.cos(a) * 0.15, 0.025, CZ - math.sin(a) * 0.15), rot=(0, a, 0), zone='iron', bevel=0.01)
    b.bolt((CX + math.cos(a) * 0.3, 0.05, CZ - math.sin(a) * 0.3), (0, 1, 0), 0.016, zone='steel_dark')
b.cyl(0.08, 0.06, at=(CX, 0.08, CZ), zone='iron', sides=10)
b.cyl(0.042, 1.5, at=(CX, 0.86, CZ), zone='paint_olive', sides=10)
weld_ring(b, (CX, 0.11, CZ), 0.045)
b.cyl(0.06, 0.08, at=(CX, 1.4, CZ), zone='steel_dark', sides=10)
BY = 1.46
b.box((0.06, 0.08, 0.06), at=(CX, BY, CZ), zone='steel_dark', bevel=0.006)
b.square_tube((CX, BY, CZ), (0.18, BY, 0.22), 0.05, zone='paint_olive')
b.square_tube((CX, BY - 0.24, CZ), (CX + 0.2, BY - 0.02, CZ + 0.2), 0.03, zone='paint_olive')
b.cyl(0.04, 0.16, at=(0.18, BY - 0.1, 0.22), zone='paint_red', sides=8)
b.cyl(0.012, 0.1, at=(0.18, BY - 0.23, 0.22), zone='steel', sides=5)
coil = [(0.18 + math.cos(t * 1.9) * 0.03, BY - 0.28 - t * 0.04, 0.22 + math.sin(t * 1.9) * 0.03) for t in [k * 0.25 for k in range(26)]]
b.tube(coil, 0.006, zone='cable_yellow', sides=4)
GY = coil[-1][1] - 0.05
gx, gz = 0.18, 0.22
b.box((0.05, 0.1, 0.22), at=(gx, GY, gz), zone='paint_dark', bevel=0.012)
b.box((0.045, 0.13, 0.05), at=(gx, GY - 0.1, gz - 0.07), rot=(0.35, 0, 0), zone='rubber', bevel=0.01)
b.tube([(gx, GY - 0.05, gz - 0.01), (gx, GY - 0.12, gz + 0.0), (gx, GY - 0.1, gz + 0.06)], 0.006, zone='steel', sides=4)
vial(b, (gx, GY + 0.012, gz + 0.07), r=0.018, h=0.07, fluid='vial_red', fill=0.5, cap=None)
b.cyl(0.004, 0.12, at=(gx, GY, gz + 0.16), rot=AZ, zone='chrome', sides=4)
b.cyl(0.02, 0.03, at=(gx, GY, gz + 0.1), rot=AZ, zone='brass', sides=6)
# ---- the trolley: four square-tube legs on casters, a stainless top with a lip, a lower shelf
TX, TZ, TW, TD, TY = 0.15, -0.15, 0.6, 0.5, 0.84
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = TX + sx * (TW / 2 - 0.03), TZ + sz * (TD / 2 - 0.03)
        b.square_tube((x, 0.09, z), (x, TY - 0.02, z), 0.03, zone='steel')
        b.caster((x, 0.0, z), r=0.03)
b.box((TW, 0.025, TD), at=(TX, TY, TZ), zone='steel', bevel=0.004)
for s in (-1, 1):
    b.box((TW, 0.03, 0.01), at=(TX, TY + 0.02, TZ + s * TD / 2), zone='steel', bevel=0.002)
    b.box((0.01, 0.03, TD), at=(TX + s * TW / 2, TY + 0.02, TZ), zone='steel', bevel=0.002)
b.box((TW - 0.04, 0.02, TD - 0.04), at=(TX, 0.22, TZ), zone='steel_dark', bevel=0.003)
# the rack of sample tubes (two rows of five), the tissue in them
b.box((0.3, 0.04, 0.1), at=(TX - 0.08, TY + 0.035, TZ + 0.12), zone='plastic_white', bevel=0.006)
for row in range(2):
    for k in range(5):
        x, z = TX - 0.2 + k * 0.06, TZ + 0.09 + row * 0.06
        vial(b, (x, TY + 0.03, z), r=0.013, h=0.1, fluid='vial_red' if (k + row) % 3 else 'vial_amber', fill=0.55 if k % 2 else 0.7, cap='plastic_red' if row else 'rubber', sides=6)
# the swab jar, the scalpel tray, the clipboard
jar(b, (TX + 0.2, TY + 0.013, TZ + 0.12), r=0.045, h=0.14, fluid=None, fill=0, lid='steel', sides=8)
for k in range(5):
    b.cyl(0.004, 0.16, at=(TX + 0.2 + math.cos(k) * 0.02, TY + 0.1, TZ + 0.12 + math.sin(k) * 0.02), rot=(0.12 * math.cos(k * 2), 0, 0.12 * math.sin(k * 2)), zone='wood', sides=3)
    b.cyl(0.008, 0.02, at=(TX + 0.2 + math.cos(k) * 0.03, TY + 0.18, TZ + 0.12 + math.sin(k) * 0.03), zone='linen', sides=4)
b.box((0.24, 0.015, 0.14), at=(TX + 0.06, TY + 0.02, TZ - 0.12), zone='steel', bevel=0.004)
for k in range(3):
    b.box((0.012, 0.006, 0.11), at=(TX + 0.0 + k * 0.05, TY + 0.03, TZ - 0.12), rot=(0, 0.1 * k, 0), zone='chrome')
b.box((0.2, 0.01, 0.27), at=(TX - 0.18, TY + 0.018, TZ - 0.1), rot=(0, 0.2, 0), zone='wood', bevel=0.002)
b.box((0.18, 0.004, 0.24), at=(TX - 0.18, TY + 0.025, TZ - 0.09), rot=(0, 0.2, 0), zone='paper')
b.box((0.06, 0.02, 0.03), at=(TX - 0.18, TY + 0.03, TZ - 0.22), rot=(0, 0.2, 0), zone='steel')
# ---- the chiller on the lower shelf: cream enamel, frosted lid, grille, the status lens
KX, KY, KZ = TX - 0.06, 0.4, TZ
b.box((0.42, 0.34, 0.4), at=(KX, KY, KZ), zone='enamel', bevel=0.02)
b.box((0.44, 0.05, 0.42), at=(KX, KY + 0.19, KZ), zone='enamel', bevel=0.012)
b.box((0.34, 0.012, 0.32), at=(KX, KY + 0.22, KZ), zone='frost')
b.grille(0.26, 0.14, (KX, KY - 0.06, KZ + 0.205), zone='steel_dark')
b.handle((KX - 0.08, KY + 0.12, KZ + 0.205), (KX + 0.08, KY + 0.12, KZ + 0.205), r=0.008, out=0.025, zone='chrome')
deco(m, b, 'band', (KX, KY + 0.06, KZ + 0.201), (0, 0, 1), size=(0.42, 0.03), fg=0x2f7a88)
lamp = m.part('lamp', pivot=(KX + 0.15, KY + 0.12, KZ + 0.21))
lamp.cyl(0.018, 0.02, at=(KX + 0.15, KY + 0.12, KZ + 0.21), rot=AZ, zone='glow_white', sides=8)
b.cyl(0.024, 0.01, at=(KX + 0.15, KY + 0.12, KZ + 0.203), rot=AZ, zone='chrome', sides=8)
b.hose([(KX - 0.2, KY, KZ - 0.1), (KX - 0.33, KY - 0.1, KZ - 0.2), (CX, 0.12, CZ + 0.06)], 0.011, zone='cable_black')
# the sharps tin
b.cyl(0.07, 0.16, at=(TX + 0.2, 0.31, TZ + 0.1), zone='enamel_red', sides=10)
b.cyl(0.072, 0.02, at=(TX + 0.2, 0.4, TZ + 0.1), zone='steel_dark', sides=10)
deco(m, b, 'warn', (TX + 0.2, 0.31, TZ + 0.171), (0, 0, 1), size=(0.08, 0.08))
# ---- the floor: drain grate, blood drips under the gun, a wet patch where the beast stands
b.box((0.24, 0.012, 0.24), at=(0.25, 0.006, 0.32), zone='steel_dark', bevel=0.003)
b.box((0.2, 0.014, 0.2), at=(0.25, 0.008, 0.32), zone='grate')
stain(b, 0.12, 0.3, 0.1, zone='blood', seed=4)
stain(b, 0.3, 0.12, 0.05, zone='blood', seed=5)
stain(b, 0.0, 0.42, 0.3, zone='mud', seed=6)
deco(m, b, 'band', (CX, 0.7, CZ + 0.043), (0, 0, 1), size=(0.09, 0.05), fg=0xd8ac5b)
deco(m, b, 'hazard', (CX, 0.3, CZ + 0.043), (0, 0, 1), size=(0.09, 0.2))
m.anchor('work', (0.1, 0.0, 0.95))
m.anchor('out', (TX - 0.08, TY + 0.1, TZ + 0.12))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.lamps(m, b, D.hit(m, (TX + 0.12, TY - 0.08, 3), D.FRONT), ('teal', 'magenta', 'amber'), step=0.05, r=0.015)
D.jbox(m, b, D.hit(m, (-3, 0.75, CZ), D.LEFT), size=(0.16, 0.2, 0.07), zone='enamel_magenta', drop=True)
D.warn(m, D.hit(m, (TX - 0.12, TY - 0.08, 3), D.FRONT), 0.09)
m.export()
