"""The Splice Rig (bio machine 'splice_rig', 2 x 2 cells): where gene vials are loaded into a pairing. A welded bench of
square tube with a steel top and drip lip, a lower shelf carrying the coolant tank (gauge, valve) and a tool box. Over
it a gantry (two portal posts braced to the floor, an I-beam): the injector carriage runs along a rail on the beam
('part0', sliding along x): a pneumatic cylinder, a brass collar, the fine needle and a magnifier on an arm, its hose
looping back to the beam. On the bench: the vial magazine, a brass revolver drum of six chambers holding stoppered
vials ('part1', turning about y), two parent sample dewars with frosted lids at the bench ends, and the embryo stage
(a heated plate with a glass dish under its own lamp) under the needle's path. On the back between the posts: the
readout board (the gene bars, six slot lights, dials) and a junction box. 'lamp' is the status lens on the beam,
'work' the operator's spot in front, 'vials' the magazine.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, gauge, plate, weld, weld_ring, gusset, stencil, hand_wheel, status_lamp, AX, AZ
from _bio import vial, jar, bottle, stain, rot_to

MODELS = ['bio_splice_rig']
m = Model('bio_splice_rig', density=32, max_atlas=512, notes='splice rig; part0 = injector carriage (slide x), part1 = vial drum (spin y)')
b = m.body
import _detail as D
D.recolor(m, {'paint_slate': 'enamel_teal', 'paint_yellow': 'enamel_yellow'})
FLUIDS = ['vial_teal', 'vial_red', 'vial_amber', 'vial_green', 'vial_violet', 'vial_teal']
BX, BZ, BW, BD, BY = 0.0, 0.12, 1.72, 0.86, 0.9
# ---- the bench: legs and rails of square tube, feet plates, the top and its drip lip, the lower shelf
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = BX + sx * (BW / 2 - 0.04), BZ + sz * (BD / 2 - 0.04)
        b.square_tube((x, 0.012, z), (x, BY - 0.03, z), 0.05, zone='paint_slate')
        b.box((0.1, 0.012, 0.1), at=(x, 0.006, z), zone='steel_dark')
        b.bolt((x + 0.03, 0.012, z + 0.03), (0, 1, 0), 0.012)
        weld_ring(b, (x, 0.014, z), 0.03, r=0.006)
for y in (0.2, BY - 0.06):
    for sz in (-1, 1):
        b.square_tube((BX - BW / 2 + 0.04, y, BZ + sz * (BD / 2 - 0.04)), (BX + BW / 2 - 0.04, y, BZ + sz * (BD / 2 - 0.04)), 0.04, zone='paint_slate')
    for sx in (-1, 1):
        b.square_tube((BX + sx * (BW / 2 - 0.04), y, BZ - BD / 2 + 0.04), (BX + sx * (BW / 2 - 0.04), y, BZ + BD / 2 - 0.04), 0.04, zone='paint_slate')
b.box((BW + 0.04, 0.03, BD + 0.04), at=(BX, BY, BZ), zone='steel', bevel=0.004)
for s in (-1, 1):
    b.box((BW + 0.04, 0.03, 0.012), at=(BX, BY + 0.025, BZ + s * (BD / 2 + 0.02)), zone='steel', bevel=0.002)
    b.box((0.012, 0.03, BD + 0.04), at=(BX + s * (BW / 2 + 0.02), BY + 0.025, BZ), zone='steel', bevel=0.002)
b.box((BW - 0.06, 0.02, BD - 0.06), at=(BX, 0.23, BZ), zone='grate')
# the coolant tank on the shelf, its gauge and valve; the tool box
b.cyl(0.16, 0.42, at=(BX - 0.45, 0.46, BZ - 0.1), rot=AX, zone='sheet_teal', sides=12)
for x in (-0.62, -0.28):
    b.cyl(0.168, 0.03, at=(BX + x, 0.46, BZ - 0.1), rot=AX, zone='steel_dark', sides=12)
gauge(m, b, (BX - 0.45, 0.64, BZ - 0.1), normal=(0, 1, 0.3), r=0.04, needle=1.2, zone='brass')
hand_wheel(b, (BX - 0.24, 0.46, BZ - 0.1), normal=(1, 0, 0), r=0.05, stem=0.04)
b.hose([(BX - 0.45, 0.62, BZ - 0.22), (BX - 0.6, 0.8, BZ - 0.42), (BX - 0.3, BY + 0.03, BZ - 0.36)], 0.011, zone='rubber')
b.box((0.5, 0.2, 0.24), at=(BX + 0.45, 0.35, BZ + 0.05), zone='paint_red', bevel=0.012)
b.handle((BX + 0.35, 0.46, BZ + 0.05), (BX + 0.55, 0.46, BZ + 0.05), r=0.008, out=0.03, normal=(0, 1, 0))
deco(m, b, 'band', (BX + 0.45, 0.33, BZ + 0.171), (0, 0, 1), size=(0.5, 0.03), fg=0x2a2418)

# ---- the gantry: two posts at the back braced to the floor, the I-beam, the rail, gussets
GZ, GY = -0.42, 2.22
for s in (-1, 1):
    x = s * 0.9
    b.square_tube((x, 0.0, GZ), (x, GY - 0.06, GZ), 0.08, zone='paint_slate', bevel=0.006)
    b.box((0.18, 0.016, 0.18), at=(x, 0.008, GZ), zone='steel_dark', bevel=0.003)
    b.bolts([(x + dx, 0.016, GZ + dz) for dx in (-0.06, 0.06) for dz in (-0.06, 0.06)], (0, 1, 0), 0.016)
    b.square_tube((x, 0.6, GZ - 0.02), (x - s * 0.0, 0.02, GZ - 0.5), 0.04, zone='paint_slate')
    gusset(b, (x - s * 0.04, GY - 0.24, GZ), 0.18, rot=(0, 0 if s < 0 else PI, 0), zone='paint_slate')
b.ibeam((-1.0, GY, GZ), (1.0, GY, GZ), w=0.1, h=0.14, t=0.01, zone='paint_slate')
b.box((1.8, 0.03, 0.03), at=(0, GY - 0.03, GZ + 0.07), zone='chrome')
for x in (-0.88, 0.88):
    b.box((0.04, 0.1, 0.06), at=(x, GY - 0.03, GZ + 0.07), zone='steel_dark')
stencil(m, b, 'SPLICE', (0.0, GY, GZ + 0.051), (0, 0, 1), size=(0.6, 0.1), fg=0xe8e2cc)
deco(m, b, 'hazard', (-0.62, GY, GZ + 0.052), (0, 0, 1), size=(0.36, 0.1))
deco(m, b, 'hazard', (0.62, GY, GZ + 0.052), (0, 0, 1), size=(0.36, 0.1))
# ---- the injector carriage (part0): a block on the rail, the cylinder, the collar, the needle, the magnifier
IX, IZ = 0.18, GZ + 0.12
ij = m.part('part0', pivot=(IX, GY - 0.03, IZ))
ij.box((0.2, 0.16, 0.12), at=(IX, GY - 0.03, IZ), zone='paint_yellow', bevel=0.012)
for s in (-1, 1):
    ij.cyl(0.02, 0.03, at=(IX + s * 0.07, GY + 0.06, IZ - 0.05), rot=AZ, zone='steel_dark', sides=8)
ij.cyl(0.04, 0.5, at=(IX, GY - 0.36, IZ + 0.08), zone='paint_yellow', sides=10)
ij.cyl(0.046, 0.04, at=(IX, GY - 0.12, IZ + 0.08), zone='steel_dark', sides=10)
ij.cyl(0.018, 0.3, at=(IX, GY - 0.72, IZ + 0.08), zone='chrome', sides=8)
ij.cyl(0.035, 0.06, at=(IX, GY - 0.88, IZ + 0.08), zone='brass', sides=10)
ij.cyl(0.012, 0.08, at=(IX, GY - 0.95, IZ + 0.08), zone='steel', sides=6, r2=0.004)
ij.cyl(0.002, 0.08, at=(IX, GY - 1.03, IZ + 0.08), zone='chrome', sides=3)
ij.tube([(IX, GY - 0.8, IZ + 0.08), (IX + 0.08, GY - 0.82, IZ + 0.12), (IX + 0.1, GY - 0.88, IZ + 0.16)], 0.006, zone='steel_dark', sides=4)
ij.lathe([(0.05, GY - 0.9), (0.056, GY - 0.9), (0.056, GY - 0.88), (0.05, GY - 0.88)], at=(IX + 0.1, 0, IZ + 0.2), zone='steel_dark', sides=10)
ij.cyl(0.05, 0.006, at=(IX + 0.1, GY - 0.89, IZ + 0.2), zone='glass', sides=10)
ij.hose([(IX - 0.06, GY - 0.12, IZ + 0.1), (IX - 0.25, GY - 0.3, IZ + 0.05), (IX - 0.45, GY - 0.2, IZ - 0.02), (IX - 0.55, GY - 0.05, GZ + 0.04)], 0.012, zone='rubber')
# ---- the vial magazine (part1): a brass drum of six chambers, a vial in each, on a bearing plate
MX, MZ, MY = -0.42, BZ + 0.08, BY + 0.015
b.cyl(0.2, 0.03, at=(MX, MY + 0.015, MZ), zone='steel_dark', sides=14)
b.cyl(0.03, 0.06, at=(MX, MY + 0.05, MZ), zone='steel', sides=6)
dm = m.part('part1', pivot=(MX, MY, MZ))
dm.cyl(0.17, 0.05, at=(MX, MY + 0.06, MZ), zone='brass', sides=14)
dm.cyl(0.16, 0.02, at=(MX, MY + 0.2, MZ), zone='brass', sides=14)
for k in range(6):
    a = TAU * k / 6
    x, z = MX + math.cos(a) * 0.11, MZ - math.sin(a) * 0.11
    dm.cyl(0.028, 0.012, at=(x, MY + 0.091, z), zone='steel_dark', sides=8)
    vial(dm, (x, MY + 0.085, z), r=0.022, h=0.16, fluid=FLUIDS[k] if k != 4 else 'vial_teal', fill=0.25 if k == 3 else 0.7, cap='brass' if k % 2 else 'rubber', sides=7)
for k in range(3):
    a = TAU * k / 3 + 0.5
    dm.cyl(0.008, 0.12, at=(MX + math.cos(a) * 0.15, MY + 0.14, MZ - math.sin(a) * 0.15), zone='brass', sides=5)
m.anchor('vials', (MX, MY + 0.25, MZ))
# the two parent dewars at the bench ends: tin flasks, frosted lids, labels
for s, lab in ((-1, 'A'), (1, 'B')):
    x = s * 0.72
    b.lathe([(0, BY + 0.015), (0.1, BY + 0.015), (0.11, BY + 0.04), (0.11, BY + 0.32), (0.08, BY + 0.36), (0.0, BY + 0.36)], at=(x, 0, BZ + 0.22), zone='tin', sides=12)
    b.cyl(0.085, 0.05, at=(x, BY + 0.38, BZ + 0.22), zone='frost', sides=10)
    b.cyl(0.02, 0.03, at=(x, BY + 0.42, BZ + 0.22), zone='rubber', sides=6)
    b.box((0.08, 0.06, 0.004), at=(x, BY + 0.2, BZ + 0.33), zone='paper')
    b.hose([(x, BY + 0.38, BZ + 0.14), (x * 0.8, BY + 0.5, BZ - 0.05), (x * 0.5, BY + 0.06, BZ - 0.1)], 0.008, zone='cable_blue')
# the embryo stage: a heated plate, the glass dish with its culture, a gooseneck lamp
EX, EZ = IX, IZ + 0.08
b.box((0.3, 0.05, 0.26), at=(EX, BY + 0.04, EZ), zone='enamel', bevel=0.01)
b.cyl(0.11, 0.01, at=(EX, BY + 0.07, EZ), zone='glow_amber', sides=12)
b.lathe([(0, BY + 0.075), (0.085, BY + 0.075), (0.09, BY + 0.1), (0.085, BY + 0.1), (0.08, BY + 0.08), (0, BY + 0.08)], at=(EX, 0, EZ), zone='glass', sides=12)
b.cyl(0.075, 0.01, at=(EX, BY + 0.082, EZ), zone='vial_red', sides=12)
b.knob((EX + 0.1, BY + 0.05, EZ + 0.131), r=0.016, normal=(0, 0, 1))
b.tube([(EX - 0.14, BY + 0.06, EZ + 0.1), (EX - 0.16, BY + 0.4, EZ + 0.12), (EX - 0.08, BY + 0.5, EZ + 0.1)], 0.008, zone='steel_dark', sides=5, bend=0.06)
b.lathe([(0, BY + 0.47), (0.055, BY + 0.465), (0.06, BY + 0.47), (0.03, BY + 0.53), (0.0, BY + 0.53)], at=(EX - 0.06, 0, EZ + 0.1), zone='enamel_green', sides=10)
b.cyl(0.04, 0.008, at=(EX - 0.06, BY + 0.47, EZ + 0.1), zone='glow_white', sides=8)
# a rack of loose vials waiting, a spare reagent bottle, the logbook
b.box((0.24, 0.04, 0.08), at=(-0.1, BY + 0.035, BZ + 0.3), zone='wood', bevel=0.004)
for k in range(5):
    vial(b, (-0.2 + k * 0.05, BY + 0.04, BZ + 0.3), r=0.012, h=0.09, fluid=FLUIDS[(k + 2) % 5], fill=0.6, cap='rubber', sides=5)
bottle(b, (0.5, BY + 0.015, BZ - 0.22), r=0.045, h=0.2, zone='glass_dark', stopper='cork')
b.box((0.24, 0.03, 0.18), at=(0.52, BY + 0.03, BZ + 0.24), rot=(0, -0.2, 0), zone='leather', bevel=0.006)
b.box((0.22, 0.034, 0.16), at=(0.52, BY + 0.03, BZ + 0.24), rot=(0, -0.2, 0), zone='paper')

# ---- the readout board between the posts, the slot lights, dials, a junction box and cable runs
RY = 1.45
b.box((1.6, 0.7, 0.05), at=(0, RY, GZ - 0.01), zone='sheet_olive', bevel=0.01)
m.rivet_line((-0.78, RY + 0.33, GZ + 0.016), (0.78, RY + 0.33, GZ + 0.016), 0.08)
m.rivet_line((-0.78, RY - 0.33, GZ + 0.016), (0.78, RY - 0.33, GZ + 0.016), 0.08)
b.box((0.8, 0.3, 0.02), at=(-0.2, RY + 0.12, GZ + 0.02), zone='steel_dark', bevel=0.004)
b.box((0.74, 0.25, 0.01), at=(-0.2, RY + 0.12, GZ + 0.03), zone='display')
for k in range(11):
    h = 0.05 + ((k * 7) % 5) * 0.035
    b.box((0.045, h, 0.006), at=(-0.52 + k * 0.064, RY + 0.02 + h / 2, GZ + 0.037), zone='glow_amber')
for k in range(6):
    b.cyl(0.026, 0.02, at=(-0.5 + k * 0.12, RY - 0.17, GZ + 0.03), rot=AZ, zone='steel_dark', sides=8)
    b.led((-0.5 + k * 0.12, RY - 0.17, GZ + 0.04), 0.03, 'green' if k < 2 else ('amber' if k < 4 else 'red'))
gauge(m, b, (0.45, RY + 0.15, GZ + 0.015), normal=(0, 0, 1), r=0.07, needle=1.0, zone='steel')
gauge(m, b, (0.65, RY + 0.15, GZ + 0.015), normal=(0, 0, 1), r=0.05, needle=2.0, zone='steel')
deco(m, b, 'leds', (0.55, RY - 0.15, GZ + 0.016), (0, 0, 1), size=(0.3, 0.08))
b.box((0.2, 0.26, 0.1), at=(0.9, 1.05, GZ + 0.09), zone='paint_dark', bevel=0.01)
deco(m, b, 'warn', (0.9, 1.08, GZ + 0.141), (0, 0, 1), size=(0.1, 0.1))
b.hose([(0.9, 0.92, GZ + 0.09), (0.96, 0.5, GZ + 0.12), (1.0, 0.02, GZ + 0.15)], 0.014, zone='cable_black')
b.tube([(0.86, 1.18, GZ + 0.09), (0.86, RY - 0.36, GZ + 0.09)], 0.012, zone='steel_dark', sides=5)
status_lamp(m, b, (-0.8, GY + 0.07 + 0.075 + 0.08, GZ), post=0.08)
m.anchor('work', (0.1, 0.0, 0.98))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.lamps(m, b, D.hit(m, (0.5, BY - 0.06, 3), D.FRONT), ('magenta', 'teal', 'amber'), step=0.05, r=0.015)
D.plate(m, b, D.hit(m, (-0.35, BY - 0.07, 3), D.FRONT), (0.5, 0.21), 'enamel_magenta', text='SPLICE', fg=0xe5dbc3, bolts=4)
D.jbox(m, b, D.hit(m, (3, 1.25, GZ), D.RIGHT), size=(0.18, 0.24, 0.08), zone='enamel_magenta', drop=True)
m.export()
