"""The Research Desk (building 'research_desk', 2 x 2 cells): where samples and survey notes become Research Points. A
heavy timber desk (a drawer pedestal with brass pulls on the left, turned legs and a stretcher on the right, a
leather writing pad set in the top) against a hutch: two uprights, two shelves of books, specimen jars (pickled
tissue in amber spirit), a beast's skull, and a pin board of notes and charts. On the desk a brass microscope with its
mirror and slide stage, the open field notebook, a slide box, a rack of sample vials, an inkwell and pen, a green
enamel reading lamp (lit). A three-legged stool in front, a wire basket of screwed-up paper, a crate of jars on the
floor. 'lamp' is the reading lamp's status jewel on its base, 'work' the reader's spot.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, plate, stencil, AX, AZ
from _bio import jar, vial, bottle, crate_box, mound, rot_to

MODELS = ['bio_research_desk']
m = Model('bio_research_desk', density=32, max_atlas=512, notes='research desk; lamp = reading lamp jewel, work = reader spot')
b = m.body
import _detail as D
D.recolor(m, {'paint_dark': 'enamel_teal'})
rnd = random.Random(6)
DZ, DW, DD, DY = -0.36, 1.76, 0.8, 0.78    # desk centre z, width, depth, top height
# ---- the desk: pedestal, legs, stretcher, top with its leather pad, modesty panel
PX0, PX1 = -DW / 2 + 0.02, -DW / 2 + 0.5
b.box((PX1 - PX0, DY - 0.05, DD - 0.06), at=((PX0 + PX1) / 2, (DY - 0.05) / 2, DZ), zone='wood_dark', bevel=0.012)
for k in range(3):
    y = 0.14 + k * 0.22
    d = b.box((PX1 - PX0 - 0.06, 0.18, 0.02), at=((PX0 + PX1) / 2, y, DZ + DD / 2 - 0.02), zone='wood', bevel=0.008)
    b.handle(((PX0 + PX1) / 2 - 0.06, y + 0.02, DZ + DD / 2 - 0.008), ((PX0 + PX1) / 2 + 0.06, y + 0.02, DZ + DD / 2 - 0.008), r=0.007, out=0.02, zone='brass')
    b.box((0.06, 0.03, 0.006), at=((PX0 + PX1) / 2, y - 0.04, DZ + DD / 2 - 0.007), zone='brass')
for z in (DZ - DD / 2 + 0.06, DZ + DD / 2 - 0.06):
    x = DW / 2 - 0.06
    b.lathe([(0, 0), (0.03, 0), (0.035, 0.05), (0.028, 0.12), (0.04, 0.2), (0.03, 0.3), (0.034, 0.5), (0.04, 0.62), (0.045, DY - 0.04), (0, DY - 0.04)], at=(x, 0, z), zone='wood_dark', sides=8)
b.box((0.04, 0.05, DD - 0.12), at=(DW / 2 - 0.06, 0.16, DZ), zone='wood_dark', bevel=0.006)
b.box((DW - 0.6, 0.4, 0.025), at=(0.24, DY - 0.25, DZ - DD / 2 + 0.03), zone='wood', bevel=0.006)
top = b.box((DW, 0.05, DD), at=(0, DY - 0.025, DZ), zone='wood_dark', bevel=0.012)
b.box((0.8, 0.006, 0.46), at=(0.1, DY + 0.003, DZ + 0.06), zone='leather', bevel=0.002)
# ---- the hutch at the back: uprights, two shelves, the pin board
HZ = DZ - DD / 2 + 0.12
for x in (-DW / 2 + 0.04, DW / 2 - 0.04):
    b.box((0.04, 0.82, 0.22), at=(x, DY + 0.41, HZ), zone='wood_dark', bevel=0.006)
for y in (DY + 0.34, DY + 0.8):
    b.box((DW, 0.03, 0.24), at=(0, y, HZ), zone='wood_dark', bevel=0.006)
b.box((DW - 0.08, 0.3, 0.02), at=(0, DY + 0.17, HZ - 0.1), zone='wood', bevel=0.004)
b.box((DW - 0.08, 0.44, 0.02), at=(0, DY + 0.57, HZ - 0.11), zone='wood', bevel=0.004)
# notes and charts pinned to the lower back board
for k, (x, y, w, h, rz) in enumerate(((-0.6, DY + 0.18, 0.24, 0.2, 0.05), (-0.3, DY + 0.2, 0.2, 0.24, -0.04), (0.1, DY + 0.17, 0.3, 0.2, 0.02), (0.45, DY + 0.19, 0.22, 0.22, -0.06))):
    b.box((w, h, 0.004), at=(x, y, HZ - 0.088), rot=(0, 0, rz), zone='paper')
    b.bolt((x, y + h / 2 - 0.02, HZ - 0.085), (0, 0, 1), 0.012, zone='brass')
deco(m, b, 'band', (0.1, DY + 0.2, HZ - 0.085), (0, 0, 1), size=(0.24, 0.02), fg=0x3a2a1a)
deco(m, b, 'band', (0.1, DY + 0.15, HZ - 0.085), (0, 0, 1), size=(0.18, 0.02), fg=0x3a2a1a)
deco(m, b, 'leds', (-0.3, DY + 0.2, HZ - 0.085), (0, 0, 1), size=(0.14, 0.16))
# books on the top shelf, leaning; jars on the lower shelf with pickled tissue
x = -DW / 2 + 0.1
zs = ['leather', 'fabric_red', 'fabric_olive', 'leather', 'fabric_blue', 'wood_dark', 'fabric_ochre', 'leather', 'fabric_plum']
for k in range(14):
    h, t = rnd.uniform(0.18, 0.28), rnd.uniform(0.03, 0.06)
    lean = 0.0 if k < 11 else 0.25
    b.box((t, h, 0.18), at=(x + t / 2, DY + 0.815 + h / 2, HZ + 0.01), rot=(0, 0, -lean), zone=zs[k % len(zs)], bevel=0.004)
    x += t + 0.006
def pickle(bb, y0, y1, r):
    def put(cx, cz):
        bb.lathe([(0, y0 + 0.01), (r * 0.45, y0 + 0.02), (r * 0.55, (y0 + y1) / 2), (r * 0.35, y1 - 0.02), (0, y1)], at=(cx, 0, cz), zone='tissue', sides=6)
    return put
for k, x in enumerate((0.25, 0.42, 0.6, 0.76)):
    r = 0.06 if k % 2 else 0.05
    jar(b, (x, DY + 0.35 + 0.015, HZ), r=r, h=0.2 if k % 2 else 0.16, fluid='vial_amber', fill=0.85, lid='brass' if k % 2 else 'steel', sides=8,
        inside=lambda bb, y0, y1, rr, x=x: pickle(bb, y0, y1, rr)(x, HZ))
# the skull on the lower shelf (a long beast's): cranium, snout, jaw, the horn cores
SX, SY, SZ = -0.5, DY + 0.365, HZ + 0.02
with b.at((SX, SY, SZ), (0, 0.5, 0)):
    b.lathe([(0, -0.08), (0.05, -0.07), (0.075, -0.02), (0.07, 0.04), (0.05, 0.07), (0, 0.08)], at=(0, 0.07, 0), rot=(PI / 2, 0, 0), zone='bone', sides=8)
    b.cyl(0.035, 0.16, at=(0, 0.05, 0.14), rot=(PI / 2 - 0.15, 0, 0), zone='bone', sides=6, r2=0.022)
    b.box((0.06, 0.02, 0.18), at=(0, 0.01, 0.12), zone='bone', bevel=0.006)
    for s in (-1, 1):
        b.cyl(0.018, 0.012, at=(s * 0.045, 0.09, 0.05), rot=(PI / 2, 0, 0), zone='plastic_black', sides=6)
        b.cyl(0.016, 0.12, at=(s * 0.07, 0.13, -0.02), rot=(-0.6, 0, s * 0.7), zone='bone', sides=5, r2=0.005)
# ---- on the desk: the microscope (foot, pillar, arm, tube, eyepiece, stage, mirror)
MX, MZ = -0.42, DZ + 0.05
b.box((0.16, 0.025, 0.2), at=(MX, DY + 0.012, MZ), zone='brass', bevel=0.006)
b.box((0.04, 0.18, 0.04), at=(MX, DY + 0.11, MZ - 0.06), zone='brass', bevel=0.004)
b.box((0.03, 0.04, 0.16), at=(MX, DY + 0.22, MZ - 0.0), rot=(0.4, 0, 0), zone='paint_dark', bevel=0.004)
b.cyl(0.024, 0.2, at=(MX, DY + 0.27, MZ + 0.05), rot=(0.35, 0, 0), zone='brass', sides=8)
b.cyl(0.018, 0.05, at=(MX, DY + 0.38, MZ + 0.01), rot=(0.35, 0, 0), zone='paint_dark', sides=8)
b.cyl(0.014, 0.04, at=(MX, DY + 0.16, MZ + 0.09), rot=(0.35, 0, 0), zone='chrome', sides=6)
b.box((0.1, 0.008, 0.08), at=(MX, DY + 0.13, MZ + 0.06), zone='paint_dark')
b.box((0.06, 0.003, 0.02), at=(MX, DY + 0.136, MZ + 0.06), zone='glass')
b.cyl(0.025, 0.006, at=(MX, DY + 0.06, MZ + 0.06), rot=(0.5, 0, 0), zone='chrome', sides=8)
for s in (-1, 1):
    b.knob((MX + s * 0.02, DY + 0.22, MZ - 0.02), r=0.016, depth=0.012, normal=(s, 0, 0), zone='brass')
# the open notebook, the pen and inkwell, the slide box, the vial rack
for s in (-1, 1):
    b.box((0.2, 0.012, 0.27), at=(0.05 + s * 0.1, DY + 0.01, DZ + 0.12), rot=(0, 0, -s * 0.05), zone='paper', bevel=0.002)
b.box((0.42, 0.008, 0.29), at=(0.05, DY + 0.004, DZ + 0.12), zone='leather')
for k in range(4):
    deco(m, b, 'band', (0.05 + (k % 2 * 2 - 1) * 0.1, DY + 0.018, DZ + 0.04 + k // 2 * 0.1), (0, 1, 0), up=(0, 0, -1), size=(0.14, 0.012), fg=0x3a2a1a)
b.cyl(0.004, 0.15, at=(0.3, DY + 0.01, DZ + 0.16), rot=(PI / 2, 0.6, 0), zone='paint_dark', sides=4)
b.cyl(0.03, 0.04, at=(0.4, DY + 0.02, DZ + 0.02), zone='glass_dark', sides=8)
b.cyl(0.012, 0.012, at=(0.4, DY + 0.045, DZ + 0.02), zone='brass', sides=6)
b.box((0.14, 0.05, 0.1), at=(-0.18, DY + 0.025, DZ + 0.2), zone='wood', bevel=0.006)
b.box((0.14, 0.015, 0.1), at=(-0.18, DY + 0.058, DZ + 0.16), rot=(-0.9, 0, 0), zone='wood_dark', bevel=0.003)
b.box((0.26, 0.04, 0.07), at=(0.58, DY + 0.02, DZ + 0.22), zone='wood', bevel=0.004)
for k in range(5):
    vial(b, (0.48 + k * 0.05, DY + 0.025, DZ + 0.22), r=0.012, h=0.09, fluid=['vial_red', 'vial_teal', 'vial_amber', 'vial_green', 'vial_violet'][k], fill=0.6, cap='rubber', sides=5)
# the reading lamp: weighted base, a stem, the green enamel shade, the bulb; the status jewel on the base
LX, LZ = 0.72, DZ - 0.12
b.cyl(0.08, 0.03, at=(LX, DY + 0.015, LZ), zone='brass', sides=10)
b.tube([(LX, DY + 0.03, LZ), (LX, DY + 0.32, LZ), (LX - 0.12, DY + 0.38, LZ + 0.06)], 0.01, zone='brass', sides=5, bend=0.05)
b.lathe([(0, DY + 0.33), (0.1, DY + 0.31), (0.11, DY + 0.305), (0.06, DY + 0.38), (0.0, DY + 0.4)], at=(LX - 0.14, 0, LZ + 0.07), zone='enamel_green', sides=10,
        zones=['glow_warm', 'enamel', 'enamel_green', 'enamel_green'])
lamp = m.part('lamp', pivot=(LX, DY + 0.035, LZ + 0.08))
lamp.cyl(0.014, 0.012, at=(LX, DY + 0.035, LZ + 0.08), zone='glow_white', sides=6)
b.hose([(LX + 0.05, DY + 0.02, LZ - 0.05), (LX + 0.2, DY - 0.1, LZ - 0.1), (DW / 2 - 0.05, 0.02, DZ - DD / 2 + 0.05)], 0.006, zone='cable_black')
# ---- the stool, the waste basket, the crate of jars
SX2, SZ2 = 0.15, 0.42
b.cyl(0.18, 0.04, at=(SX2, 0.52, SZ2), zone='wood', sides=10)
for k in range(3):
    a = TAU * k / 3 + 0.3
    b.tube([(SX2 + math.cos(a) * 0.11, 0.5, SZ2 - math.sin(a) * 0.11), (SX2 + math.cos(a) * 0.2, 0.0, SZ2 - math.sin(a) * 0.2)], 0.018, zone='wood_dark', sides=5)
    b.tube([(SX2 + math.cos(a) * 0.15, 0.22, SZ2 - math.sin(a) * 0.15), (SX2 + math.cos(a + TAU / 3) * 0.15, 0.22, SZ2 - math.sin(a + TAU / 3) * 0.15)], 0.01, zone='wood_dark', sides=4)
b.lathe([(0, 0.0), (0.13, 0.0), (0.16, 0.34), (0.155, 0.34), (0.125, 0.006), (0, 0.006)], at=(0.68, 0, 0.18), zone='perf', sides=10)
for k in range(3):
    mound(b, (0.66 + (k - 1) * 0.06, 0.18 + (k % 2) * 0.05), 0.05, 0.05, 0.07, 'paper', seed=20 + k, n=6, rings=2, y0=0.26 + k * 0.02, lump=0.35, top=0.3)
crate_box(b, (-0.62, 0.0, 0.5), size=(0.56, 0.3, 0.4), yaw=0.15, open_top=True, zone='wood')
for k in range(4):
    jar(b, (-0.74 + (k % 2) * 0.22, 0.03, 0.42 + (k // 2) * 0.16), r=0.05, h=0.14, fluid='vial_amber' if k % 2 else 'vial_green', fill=0.7, lid='brass', sides=7)
mound(b, (-0.62, 0.5), 0.24, 0.16, 0.06, 'straw', seed=31, n=9, rings=2, y0=0.16, lump=0.3, top=0.5)
m.anchor('work', (0.15, 0.0, 0.95))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
# a woven rug where the reader stands: a ruby field, an ochre border, a teal medallion
import tex
tex.ZONES.setdefault('rug', tex.Z(ramp=tex.ramp('ruby'), base=2.8, pat='weave', wear=0.0, grime=0.5, noise=0.3, edge=0.3, crease=0.3))
b.box((1.4, 0.01, 0.72), at=(0.1, 0.005, 0.46), zone='rug', bevel=0.003)
for (w, d, c) in ((1.34, 0.66, 0xdaa614), (1.22, 0.54, 0x8c2238), (0.56, 0.3, 0x127567), (0.4, 0.16, 0xda66a9)):
    m.decal('band', at=(0.1, 0.01, 0.46), normal=(0, 1, 0), up=(0, 0, -1), size=(w, d), fg=c, worn=0.15, zones=['rug'])
D.plate(m, b, D.hit(m, (0.2, DY - 0.08, 3), D.FRONT), (0.5, 0.21), 'enamel_teal', text='LAB', fg=0xe5dbc3, bolts=0, t=0.006)
m.export()
