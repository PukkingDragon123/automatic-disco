"""The Sequencer (bio machine 'sequencer', 2 x 1 cells): reads a tissue sample into a gene vial for one body slot. On a
channel skid with rubber feet: a riveted olive cabinet built of panels with a glazed, hinged front door; behind the
glass a lit three-tier brass carousel of stoppered glass vials (teal, red, amber, green, violet) turns ('part0', spin
about y). Over the cabinet a bank of glass valves glows amber behind a wire guard. On the right a console: a sloped
panel with the gene readout, three dials, toggles and knobs, the punched-tape reader whose two spools turn ('part1', 'part2',
spin about z) and whose tape spills into a wire basket; the sample drawer ('in0') and a reagent rack of bottles over
it, a small centrifuge on the console top. Conduit down the back. 'lamp' is the status lens on the cabinet top,
'work' the operator's spot in front, 'out' the finished vials' tray.
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, gauge, plate, weld, stencil, hand_wheel, AX, AZ
from _bio import vial, bottle, jar, stain, rot_to

MODELS = ['bio_sequencer']
m = Model('bio_sequencer', density=32, max_atlas=512, notes='sequencer; part0 = vial carousel (spin y), part1, part2 = tape spools (spin z)')
b = m.body
import _detail as D
D.recolor(m, {'sheet_olive': 'sheet_teal_hero'})
rnd = random.Random(5)
FLUIDS = ['vial_teal', 'vial_red', 'vial_amber', 'vial_green', 'vial_violet']
Y0 = 0.1
# ---- the skid: two C channels along x, cross members, rubber feet
for z in (-0.32, 0.3):
    b.channel((-0.96, 0.05, z), (0.96, 0.05, z), w=0.06, h=0.08, t=0.006, zone='paint_dark', up=(0, 1, 0))
for x in (-0.9, -0.2, 0.5, 0.9):
    b.box((0.06, 0.05, 0.6), at=(x, 0.075, -0.01), zone='paint_dark')
for x in (-0.9, 0.9):
    for z in (-0.32, 0.3):
        b.foot((x, 0.0, z), r=0.035, h=0.012)
# ---- the cabinet of panels (so the carousel inside keeps its texels), x -0.95..0.22
CX0, CX1, CZ0, CZ1, CY1 = -0.95, 0.22, -0.4, 0.32, 1.42
cx = (CX0 + CX1) / 2
b.box((CX1 - CX0, 0.05, CZ1 - CZ0), at=(cx, Y0 + 0.025, (CZ0 + CZ1) / 2), zone='sheet_olive', bevel=0.006)
b.box((CX1 - CX0, 0.06, CZ1 - CZ0), at=(cx, CY1 - 0.03, (CZ0 + CZ1) / 2), zone='sheet_olive', bevel=0.008)
for x in (CX0 + 0.025, CX1 - 0.025):
    p = b.box((0.05, CY1 - Y0 - 0.1, CZ1 - CZ0), at=(x, (CY1 + Y0) / 2, (CZ0 + CZ1) / 2), zone='sheet_olive', bevel=0.006)
    b.inset(b.side(p, (math.copysign(1, x - cx), 0, 0)), 0.05, -0.008)
b.box((CX1 - CX0 - 0.1, CY1 - Y0 - 0.1, 0.04), at=(cx, (CY1 + Y0) / 2, CZ0 + 0.02), zone='sheet_olive', bevel=0.004)
# the front frame round the door opening, the lower kick panel with its vents
b.box((CX1 - CX0, 0.22, 0.05), at=(cx, Y0 + 0.16, CZ1 - 0.025), zone='sheet_olive', bevel=0.006)
b.grille(0.6, 0.12, (cx, Y0 + 0.16, CZ1 + 0.002), zone='steel_dark')
b.box((CX1 - CX0, 0.08, 0.05), at=(cx, CY1 - 0.1, CZ1 - 0.025), zone='sheet_olive', bevel=0.006)
for x in (CX0 + 0.06, CX1 - 0.06):
    b.box((0.08, CY1 - Y0 - 0.36, 0.05), at=(x, Y0 + 0.27 + (CY1 - Y0 - 0.36) / 2, CZ1 - 0.025), zone='sheet_olive', bevel=0.006)
m.rivet_line((CX0 + 0.03, Y0 + 0.24, CZ1 + 0.001), (CX1 - 0.03, Y0 + 0.24, CZ1 + 0.001), 0.06)
m.rivet_line((CX0 + 0.03, CY1 - 0.07, CZ1 + 0.001), (CX1 - 0.03, CY1 - 0.07, CZ1 + 0.001), 0.06)
stencil(m, b, 'GENE', (CX0 - 0.001, 0.9, -0.04), (-1, 0, 0), size=(0.55, 0.18), fg=0xe8e2cc)
# the glazed door: a steel frame, the glass, two hinges, the handle
DX0, DX1, DY0, DY1, DZ = CX0 + 0.1, CX1 - 0.1, Y0 + 0.28, CY1 - 0.14, CZ1 + 0.012
for (a, c) in (((DX0, DY0), (DX1, DY0)), ((DX0, DY1), (DX1, DY1))):
    b.box((DX1 - DX0, 0.04, 0.025), at=((a[0] + c[0]) / 2, a[1], DZ), zone='steel_dark', bevel=0.004)
for x in (DX0, DX1):
    b.box((0.04, DY1 - DY0, 0.025), at=(x, (DY0 + DY1) / 2, DZ), zone='steel_dark', bevel=0.004)
b.box((DX1 - DX0 - 0.03, DY1 - DY0 - 0.03, 0.006), at=((DX0 + DX1) / 2, (DY0 + DY1) / 2, DZ), zone='glass')
for y in (DY0 + 0.12, DY1 - 0.12):
    b.cyl(0.016, 0.08, at=(DX0 - 0.02, y, DZ + 0.006), zone='steel', sides=6)
b.handle((DX1 - 0.04, (DY0 + DY1) / 2 - 0.1, DZ + 0.012), (DX1 - 0.04, (DY0 + DY1) / 2 + 0.1, DZ + 0.012), r=0.009, out=0.03, zone='chrome')
# the light strip inside, along the top
b.box((CX1 - CX0 - 0.2, 0.02, 0.04), at=(cx, CY1 - 0.18, CZ1 - 0.12), zone='glow_white')
# ---- the carousel (part0): spindle, three brass tiers, vials round each
RX, RZ = cx, (CZ0 + CZ1) / 2 + 0.02
car = m.part('part0', pivot=(RX, Y0 + 0.5, RZ))
car.cyl(0.02, DY1 - DY0 + 0.1, at=(RX, (DY0 + DY1) / 2, RZ), zone='steel', sides=6)
for t, y in enumerate((DY0 + 0.04, DY0 + 0.33, DY0 + 0.62)):
    car.cyl(0.29, 0.016, at=(RX, y, RZ), zone='brass', sides=16)
    car.cyl(0.05, 0.03, at=(RX, y + 0.02, RZ), zone='steel_dark', sides=8)
    n = 11
    for k in range(n):
        a = TAU * k / n + t * 0.3
        vial(car, (RX + math.cos(a) * 0.24, y + 0.008, RZ - math.sin(a) * 0.24), r=0.019, h=0.15, fluid=FLUIDS[(k + t * 2) % 5],
             fill=0.45 + 0.4 * ((k * 7 + t) % 5) / 4, cap='rubber' if k % 3 else 'brass', sides=6)
# ---- the valve bank on top: a perforated deck, eight glass valves glowing in a wire guard
VX0, VX1 = CX0 + 0.12, CX1 - 0.12
b.box((VX1 - VX0 + 0.1, 0.06, 0.4), at=((VX0 + VX1) / 2, CY1 + 0.03, -0.05), zone='perf', bevel=0.006)
for k in range(8):
    x = VX0 + 0.05 + k * (VX1 - VX0 - 0.1) / 7
    z = -0.12 + (k % 2) * 0.14
    b.cyl(0.03, 0.03, at=(x, CY1 + 0.075, z), zone='plastic_black', sides=8)
    b.lathe([(0.022, CY1 + 0.09), (0.026, CY1 + 0.17), (0.018, CY1 + 0.205), (0.0, CY1 + 0.215), (0.0, CY1 + 0.205), (0.014, CY1 + 0.198), (0.021, CY1 + 0.168), (0.017, CY1 + 0.095)], at=(x, 0, z), zone='glass', sides=7)
    b.cyl(0.008, 0.06, at=(x, CY1 + 0.14, z), zone='glow_amber', sides=5)
for x in (VX0 - 0.02, VX1 + 0.02):
    b.tube([(x, CY1 + 0.06, -0.24), (x, CY1 + 0.26, -0.24), (x, CY1 + 0.26, 0.12), (x, CY1 + 0.06, 0.12)], 0.006, zone='steel', sides=4)
for k in range(5):
    z = -0.24 + k * 0.09
    b.tube([(VX0 - 0.02, CY1 + 0.26, z), (VX1 + 0.02, CY1 + 0.26, z)], 0.004, zone='steel', sides=3)
# ---- the console on the right: a pedestal, the sloped panel, the readout, dials, toggles, knobs
KX0, KX1 = 0.28, 0.95
kx = (KX0 + KX1) / 2
b.box((KX1 - KX0, 0.78, 0.62), at=(kx, Y0 + 0.39, -0.05), zone='sheet_olive', bevel=0.012)
p = b.box((KX1 - KX0, 0.03, 0.36), at=(kx, Y0 + 0.86, 0.08), rot=(0.45, 0, 0), zone='paint_dark', bevel=0.006)
b.box((KX1 - KX0, 0.36, 0.3), at=(kx, Y0 + 0.86, -0.2), zone='sheet_olive', bevel=0.012)
SN = (0, math.cos(0.45), math.sin(0.45))
def on_panel(u, v, out=0.016):
    """a point on the sloped panel: u across (x), v up the slope from its front edge"""
    return (kx + u, Y0 + 0.86 - 0.18 * math.sin(0.45) + v * math.sin(0.45) + SN[1] * out, 0.08 + 0.18 * math.cos(0.45) - v * math.cos(0.45) + SN[2] * out)
b.box((0.38, 0.12, 0.012), at=on_panel(-0.08, 0.24, 0.018), rot=(0.45 - PI / 2, 0, 0), zone='display')
deco(m, b, 'leds', on_panel(0.22, 0.24, 0.02), SN, size=(0.1, 0.08))
for k, u in enumerate((-0.22, -0.08, 0.06)):
    gauge(m, b, on_panel(u, 0.08, 0.015), normal=SN, r=0.035, needle=0.6 + k * 0.5, zone='steel')
for k in range(5):
    q = on_panel(0.14 + (k % 3) * 0.045, 0.06 + (k // 3) * 0.06, 0.01)
    b.cyl(0.006, 0.03, at=q, rot=(0.45 - 0.3, 0, 0), zone='chrome', sides=4)
b.knob(on_panel(0.27, 0.06, 0.015), r=0.02, depth=0.02, normal=SN)
b.knob(on_panel(0.27, 0.13, 0.015), r=0.016, depth=0.02, normal=SN, zone='plastic_red')
b.box((0.34, 0.06, 0.07), at=(kx, Y0 + 1.03, -0.05), zone='steel_dark', bevel=0.006)
# the punched-tape reader on the console's back riser: two spools (part1), the tape and its basket
TY = Y0 + 1.03
b.box((0.5, 0.28, 0.04), at=(kx, Y0 + 1.06, -0.36), zone='paint_dark', bevel=0.006)
for k, s in enumerate((-1, 1)):
    spl = m.part('part%d' % (k + 1), pivot=(kx + s * 0.15, TY + 0.08, -0.32))   # each spool turns about its own hub
    spl.cyl(0.09, 0.03, at=(kx + s * 0.15, TY + 0.08, -0.32), rot=AZ, zone='alu', sides=12)
    spl.cyl(0.07, 0.032, at=(kx + s * 0.15, TY + 0.08, -0.32), rot=AZ, zone='paper', sides=12)
    spl.cyl(0.015, 0.04, at=(kx + s * 0.15, TY + 0.08, -0.31), rot=AZ, zone='steel_dark', sides=6)
b.box((0.32, 0.012, 0.03), at=(kx, TY + 0.15, -0.3), zone='paper')
tape = [(KX1 - 0.04, TY - 0.02, 0.05), (KX1 + 0.02, TY - 0.2, 0.12), (KX1 + 0.01, 0.55, 0.2), (KX1 - 0.04, 0.35, 0.3), (KX1 - 0.1, 0.25, 0.28)]
from lib import spline
b.sweep([(-0.003, -0.025), (0.003, -0.025), (0.003, 0.025), (-0.003, 0.025)], spline(tape, 4), zone='paper', up=(1, 0, 0))
b.lathe([(0, 0.1), (0.13, 0.1), (0.15, 0.32), (0.145, 0.32), (0.125, 0.105), (0, 0.105)], at=(KX1 - 0.12, 0, 0.3), zone='perf', sides=10)
for k in range(4):
    a = k * 1.6
    b.box((0.05, 0.004, 0.18), at=(KX1 - 0.12 + math.cos(a) * 0.05, 0.25 + k * 0.012, 0.3 + math.sin(a) * 0.05), rot=(0.3, a, 0.4), zone='paper')
# the sample drawer (in0) with a tube in it, the reagent rack, the centrifuge
b.box((0.3, 0.12, 0.04), at=(kx - 0.1, Y0 + 0.62, 0.265), zone='paint_dark', bevel=0.006)
b.handle((kx - 0.16, Y0 + 0.62, 0.285), (kx - 0.04, Y0 + 0.62, 0.285), r=0.007, out=0.02, zone='chrome')
m.anchor('in0', (kx - 0.1, Y0 + 0.62, 0.3))
b.box((0.62, 0.025, 0.22), at=(kx, Y0 + 1.25, -0.28), zone='wood', bevel=0.004)
for s in (-1, 1):
    b.box((0.025, 0.3, 0.2), at=(kx + s * 0.3, Y0 + 1.12, -0.28), zone='wood_dark', bevel=0.004)
for k in range(5):
    bottle(b, (kx - 0.24 + k * 0.12, Y0 + 1.26, -0.28), r=0.04, h=0.17, zone='glass_dark' if k % 2 else 'glass', fluid=None if k % 2 else ('vial_amber' if k else 'vial_teal'), stopper='cork')
b.cyl(0.11, 0.12, at=(KX0 + 0.12, Y0 + 1.14, 0.0), zone='enamel', sides=12)
b.cyl(0.1, 0.02, at=(KX0 + 0.12, Y0 + 1.21, 0.0), zone='steel', sides=12)
b.knob((KX0 + 0.12, Y0 + 1.22, 0.0), r=0.02, normal=(0, 1, 0))
# the finished vials' tray (out) at the console's front edge
b.box((0.22, 0.03, 0.1), at=(KX1 - 0.15, Y0 + 0.79, 0.28), zone='steel', bevel=0.004)
for k in range(3):
    vial(b, (KX1 - 0.22 + k * 0.07, Y0 + 0.8, 0.28), r=0.016, h=0.1, fluid=FLUIDS[k + 1], fill=0.7, cap='brass', sides=6)
m.anchor('out', (KX1 - 0.15, Y0 + 0.85, 0.3))
# ---- conduit down the back, mains box, status lamp, plates
b.box((0.16, 0.22, 0.08), at=(0.7, 0.55, -0.4), zone='paint_dark', bevel=0.01)
b.hose([(0.7, 0.45, -0.42), (0.72, 0.2, -0.46), (0.8, 0.02, -0.48)], 0.016, zone='cable_black')
b.tube([(-0.6, CY1, -0.42), (-0.6, CY1 + 0.1, -0.44), (0.5, CY1 + 0.1, -0.44), (0.62, 0.66, -0.44)], 0.018, zone='steel_dark', sides=6, bend=0.06)
from _factory import status_lamp
status_lamp(m, b, (CX1 - 0.1, CY1 + 0.135, 0.22), post=0.06)
stencil(m, b, 'SEQ', (kx, Y0 + 0.36, 0.257), (0, 0, 1), size=(0.4, 0.17), fg=0xe8e2cc)
deco(m, b, 'hazard', (kx, Y0 + 0.1, 0.257), (0, 0, 1), size=(0.6, 0.06))
m.anchor('work', (kx, 0.0, 0.9))
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.lamps(m, b, D.hit(m, (CX1 - 0.2, Y0 + 0.17, 3), D.FRONT), ('teal', 'magenta', 'green', 'amber'), step=0.05, r=0.015)
D.plate(m, b, D.hit(m, (-3, CY1 - 0.35, (CZ0 + CZ1) / 2), D.LEFT), (0.5, 0.22), 'enamel_magenta', text='GENE', fg=0xe5dbc3)
D.jbox(m, b, D.hit(m, (-3, 0.55, (CZ0 + CZ1) / 2), D.LEFT), size=(0.18, 0.22, 0.07), zone='enamel_magenta', drop=True)
D.stencil(m, D.hit(m, (-0.4, CY1 - 0.3, -3), D.BACK), 'SEQ-1', (0.5, 0.2), fg=0xe5dbc3)
m.export()
