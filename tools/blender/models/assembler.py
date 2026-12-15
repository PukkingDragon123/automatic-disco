"""The assembler (factory building 'assembler', 3 x 3 cells): a panelled machine bed carrying a cleated conveyor on
rollers, a back cabinet (control screen, vents, doubler plates) with two intake ports, two robot columns joined by a
gantry beam, and on each column a SCARA arm (nodes 'part0' / 'part1', yawing about the column) with an elbow, a
quill and a two-finger gripper, cable carriers from the arms to the cabinet, and the operator's console at the front.
Anchors: 'in0' / 'in1' (intake ports), 'out' (chute); node 'lamp' (status lens).
"""
import math

from lib import Model, PI, TAU
from _factory import pad, chute, status_lamp

MODELS = ['assembler']
m = Model('assembler', density=32, max_atlas=512, notes='factory assembler: bed, conveyor, cabinet, two SCARA arms part0/part1 (yaw about y at their pivots)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_blue', 'paint_yellow': 'enamel_yellow', 'paint_red': 'enamel_orange', 'paint_cream': 'enamel_yellow'})
pad(b, 3, 3)
Y0 = 0.18
BW, BD, BH = 2.6, 2.6, 0.48            # machine bed
by1 = Y0 + BH                          # bed top (0.66)

# ---- the bed: a panelled steel cabinet on a plinth rail, bolted top flange
b.box((BW + 0.04, 0.06, BD + 0.04), at=(0, Y0 + 0.03, 0), zone='paint_dark', bevel=0.008)
bed = b.box((BW, BH - 0.06, BD), at=(0, Y0 + 0.06 + (BH - 0.06) / 2, 0), zone='paint_olive', bevel=0.015, zones={'py': 'tread'})
for n in ((1, 0, 0), (-1, 0, 0), (0, 0, 1)):
    for f in b.side(bed, n):
        cells = b.grid_split([f], 4 if n[2] == 0 else 4, 1)
        b.inset(cells, 0.035, -0.008)
b.frame([(-BW / 2, by1 - 0.02, -BD / 2), (BW / 2, by1 - 0.02, -BD / 2), (BW / 2, by1 - 0.02, BD / 2), (-BW / 2, by1 - 0.02, BD / 2)], s=0.05, zone='paint_dark', up=(0, 1, 0))
for s in (-1, 1):
    b.bolts([(s * (BW / 2 + 0.031), by1 - 0.02, -1.1 + k * 0.44) for k in range(6)], (s, 0, 0), 0.016)

# ---- the conveyor: side channels on legs, rollers showing at both ends, the cleated belt
CW = 1.2
for s in (-1, 1):
    b.channel((s * (CW / 2 + 0.05), by1 + 0.06, -1.28), (s * (CW / 2 + 0.05), by1 + 0.06, 1.28), 0.06, 0.1, zone='paint_dark')
    for z in (-1.1, -0.36, 0.36, 1.1):
        b.box((0.05, 0.04, 0.05), at=(s * (CW / 2 + 0.05), by1 + 0.0, z), zone='steel_dark')
b.box((CW, 0.03, 2.4), at=(0, by1 + 0.085, 0), zone='belt')
for z in (-1.2, 1.2):
    b.cyl(0.05, CW + 0.08, at=(0, by1 + 0.06, z), rot=(0, 0, PI / 2), zone='steel', sides=10)
    for s in (-1, 1):
        b.cyl(0.03, 0.03, at=(s * (CW / 2 + 0.1), by1 + 0.06, z), rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
# guide rails on posts along the belt
for s in (-1, 1):
    b.tube([(s * (CW / 2 + 0.02), by1 + 0.2, -1.0), (s * (CW / 2 + 0.02), by1 + 0.2, 1.0)], 0.012, zone='steel', sides=6)
    for z in (-0.9, 0, 0.9):
        b.box((0.016, 0.1, 0.016), at=(s * (CW / 2 + 0.03), by1 + 0.15, z), zone='steel_dark')

# ---- the back cabinet: body with a front screen bay, vents and doubler plates on the back, a roof plate
cz, cy = -1.05, by1 + 0.55
cab = b.box((2.4, 1.1, 0.5), at=(0, cy, cz), zone='paint_olive', bevel=0.02)
fr = b.side(cab, (0, 0, 1))
# a recessed screen bay on the left and a label plate on the right
bay = b.box((0.68, 0.52, 0.03), at=(-0.6, cy + 0.04, cz + 0.255), zone='paint_dark', bevel=0.008)
scr = b.inset(b.side(bay, (0, 0, 1)), 0.04, -0.012, zone='display')
b.box((0.66, 0.3, 0.012), at=(0.5, cy + 0.1, cz + 0.256), zone='steel', bevel=0.003)
m.decal('text', at=(0.5, cy + 0.15, cz + 0.262), size=(0.62, 0.2), text='ASSY', fg=0x1e232c)
m.decal('hazard', at=(0.5, cy - 0.01, cz + 0.262), size=(0.62, 0.06))
b.bolts([(0.18, cy + 0.23, cz + 0.262), (0.82, cy + 0.23, cz + 0.262), (0.18, cy - 0.03, cz + 0.262), (0.82, cy - 0.03, cz + 0.262)], (0, 0, 1), 0.012)
b.cyl(0.05, 0.03, at=(-0.05, cy + 0.32, cz + 0.265), rot=(PI / 2, 0, 0), zone='steel', sides=10)
m.decal('gauge', at=(-0.05, cy + 0.32, cz + 0.282), size=(0.09, 0.09))
for k, c in enumerate(('green', 'amber', 'red')):
    b.led((0.2 + k * 0.08, cy - 0.3, cz + 0.252), 0.022, c)
for s in (-1, 1):
    b.grille(0.62, 0.38, at=(s * 0.6, cy + 0.02, cz - 0.258), rot=(0, PI, 0))
    b.box((0.18, 0.9, 0.014), at=(s * 1.1, cy, cz - 0.257), zone='paint_olive', bevel=0.003)
b.box((2.5, 0.08, 0.6), at=(0, cy + 0.59, cz), zone='steel', bevel=0.012)
m.rivet_line((-1.2, cy + 0.59, cz + 0.301), (1.2, cy + 0.59, cz + 0.301), 0.12)
# a roof vent box and a cable gland on top
b.box((0.4, 0.14, 0.3), at=(-0.5, cy + 0.7, cz), zone='paint_dark', bevel=0.01)
b.grille(0.34, 0.1, at=(-0.5, cy + 0.7, cz + 0.152))

# intake ports on the back: square mouths with a flange and rubber curtain (belts feed them at bed height)
for i, x in enumerate((-0.8, 0.8)):
    pz = cz - 0.25
    b.box((0.5, 0.42, 0.18), at=(x, 0.78, pz - 0.09), zone='paint_dark', bevel=0.012)
    mouth = b.box((0.42, 0.34, 0.02), at=(x, 0.78, pz - 0.19), zone='steel_dark')
    b.inset(b.side(mouth, (0, 0, -1)), 0.03, -0.06, zone='rubber')
    for k in range(4):
        b.box((0.085, 0.28, 0.006), at=(x - 0.135 + k * 0.09, 0.79, pz - 0.205), zone='rubber')
    b.box((0.5, 0.04, 0.02), at=(x, 1.0, pz - 0.19), zone='hazard')
    m.anchor('in%d' % i, (x, 0.78, pz - 0.2))

# ---- robot columns and the gantry beam joining their tops
PX, PY, PZ = 1.2, 2.0, 0.4
for s in (-1, 1):
    x = s * PX
    b.box((0.36, 0.03, 0.36), at=(x, by1 + 0.015, PZ), zone='steel_dark', bevel=0.006)
    for k in range(6):
        a = k * TAU / 6
        b.bolt((x + math.cos(a) * 0.14, by1 + 0.03, PZ + math.sin(a) * 0.14), (0, 1, 0), 0.016)
    b.box((0.18, 1.42, 0.18), at=(x, by1 + 0.03 + 0.71, PZ), zone='paint_yellow', bevel=0.012)
    # a slewing ring where the arm sits
    b.cyl(0.15, 0.06, at=(x, 1.52, PZ), zone='steel_dark', sides=12)
b.box((2.56, 0.16, 0.2), at=(0, 2.2, PZ), zone='paint_olive', bevel=0.012)
b.box((2.5, 0.05, 0.012), at=(0, 2.2, PZ + 0.106), zone='hazard')
# cable carriers: from each column top down the back to the cabinet roof
for s in (-1, 1):
    b.hose([(s * PX, 2.28, PZ - 0.05), (s * PX, 2.4, -0.2), (s * 1.0, 2.2, -0.7), (s * 0.95, cy + 0.63, cz + 0.1)], 0.03, zone='cable_black')

# ---- the SCARA arms (parts): a turret ring on the slewing ring, upper link, elbow, forearm, quill, gripper.
# Each arm reaches in over the belt; the game yaws it about the column (pivot = the column axis).
for i, s in enumerate((-1, 1)):
    x = s * PX
    arm = m.part('part%d' % i, pivot=(x, PY, PZ))
    inward = -s
    with arm.at((x, 1.58, PZ), (0, 0 if inward > 0 else PI, 0)):
        arm.cyl(0.13, 0.1, at=(0, 0.02, 0), zone='steel', sides=12)
        arm.cyl(0.1, 0.12, at=(0, 0.13, 0), zone='paint_red', sides=10)
        # upper link: a tapered plate box from the turret to the elbow
        arm.prism([(0, -0.07), (0.42, -0.05), (0.42, 0.05), (0, 0.07)], 0.12, at=(0.0, 0.13, 0), rot=(PI / 2, 0, 0), zone='paint_red', bevel=0.01)
        arm.cyl(0.075, 0.14, at=(0.42, 0.13, 0), zone='paint_red', sides=10)
        arm.cyl(0.05, 0.03, at=(0.42, 0.215, 0), zone='steel', sides=10)
        # forearm a little lower, ending in the quill housing
        arm.prism([(0, -0.055), (0.3, -0.045), (0.3, 0.045), (0, 0.055)], 0.08, at=(0.42, 0.02, 0), rot=(PI / 2, 0, 0), zone='paint_red', bevel=0.008)
        arm.box((0.12, 0.2, 0.12), at=(0.72, 0.04, 0), zone='paint_dark', bevel=0.01)
        arm.cyl(0.025, 0.5, at=(0.72, -0.25, 0), zone='chrome', sides=8)
        arm.box((0.14, 0.05, 0.08), at=(0.72, -0.5, 0), zone='steel_dark', bevel=0.006)
        for f in (-1, 1):
            arm.box((0.02, 0.1, 0.05), at=(0.72 + f * 0.05, -0.57, 0), zone='steel')
        # a cable loop from the turret to the quill housing
        arm.hose([(0.05, 0.2, 0.06), (0.3, 0.28, 0.08), (0.6, 0.2, 0.07), (0.72, 0.15, 0.0)], 0.014, zone='cable_yellow')
        arm.bolts([(0.42 + c * 0.04, 0.23, d * 0.04) for c, d in ((1, 0), (-1, 0), (0, 1), (0, -1))], (0, 1, 0), 0.012)

# ---- operator's console at the front right: a sloped desk on a pedestal, buttons, a small screen
with b.at((1.0, Y0, 1.1)):
    b.box((0.36, 0.5, 0.26), at=(0, 0.25, 0), zone='paint_cream', bevel=0.012)
    desk = b.box((0.52, 0.06, 0.34), at=(0, 0.56, 0.04), rot=(-0.5, 0, 0), zone='paint_cream', bevel=0.012)
with b.at((1.0, Y0 + 0.56, 1.14), (-0.5, 0, 0)):
    b.box((0.2, 0.012, 0.12), at=(-0.1, 0.032, -0.02), zone='display')
    for k, c in enumerate(('green', 'red', 'amber')):
        b.knob((0.08 + k * 0.06, 0.03, 0.04), 0.014, 0.012, normal=(0, 1, 0), zone='plastic_' + ('green' if c == 'green' else 'red' if c == 'red' else 'yellow'))
    b.knob((0.15, 0.03, -0.06), 0.022, 0.02, normal=(0, 1, 0), zone='plastic_red')

chute(m, b, 0, 0.6, 3)
status_lamp(m, b, (1.05, 1.95, -1.05), post=0.06)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.pad_dress(m, b, 3, 3, number='A1', ext=[(-1.3, 1.3), (1.3, 1.3), (-1.3, -1.3), (1.3, -1.3), (-1.3, 0.0)])
D.lamps(m, b, D.hit(m, (-0.5, 1.55, 3), D.FRONT), ('green', 'amber', 'red', 'cyan'))
D.jbox(m, b, D.hit(m, (-3, 1.1, -0.9), D.LEFT), zone='enamel_blue', drop=True)
D.plate(m, b, D.hit(m, (3, 0.3, 0.6), D.RIGHT), (0.6, 0.16), 'enamel_yellow', text='ROBOT')
D.plate(m, b, D.hit(m, (-3, 0.3, 0.6), D.LEFT), (0.6, 0.16), 'enamel_yellow', text='ROBOT')
m.export()
