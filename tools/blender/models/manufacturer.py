"""The Manufacturer (factory building 'manufacturer', 4 x 4 cells): a whole shop under one roof frame. Four I-beam
columns with knee braces carry two crane rails and an open roof truss (a few corrugated sheets left on); an
overhead travelling crane spans the rails ('part0', sliding along x) with its hoist and hook. Under it: a cleated
conveyor runs back to front through the shop, a six-axis robot arm on a pedestal ('part1', yawing) works over it,
a press station stamps parts on the line ('part2', the press head, pressing along -y), a welding bay behind a
curtain, jigs with a heavy frame being built, parts bins, cable trays, a control cabinet. Four intake hatches at the
back ('in0'..'in3'), the chute out the front ('out'); the operator's desk at the front left is the beast's work
station ('work'); 'lamp' is the status beacon on the crane.
"""
import math

from lib import Model, PI, TAU
from _factory import (pad, chute, intake, status_lamp, weld, weld_ring, gauge, hand_wheel, pipe, flange, ladder, rail,
                      gusset, stencil, deco, plate, work_station, AX, AZ)

MODELS = ['manufacturer']
m = Model('manufacturer', density=32, max_atlas=512, notes='manufacturer; part0 = crane bridge (slide x), part1 = robot arm (yaw), part2 = press head (press -y)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_blue', 'paint_yellow': 'enamel_yellow', 'paint_orange': 'enamel_orange', 'paint_blue': 'enamel_blue'})
pad(b, 4, 4)
Y0 = 0.18
H = 3.2            # crane rail height
C = 1.82           # column offset
# ---- the shop floor: an epoxy-painted slab with walkway lines
b.box((3.5, 0.02, 3.5), at=(0, Y0 + 0.01, 0), zone='paint_slate', bevel=0.004)
for x in (-0.55, 0.55):
    b.box((0.05, 0.022, 3.3), at=(x, Y0 + 0.012, 0), zone='paint_yellow')
# ---- columns, knee braces, crane rails, the roof truss with a few sheets
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * C, sz * C
        b.ibeam((x, Y0, z), (x, H + 0.4, z), w=0.14, h=0.16, t=0.014, zone='paint_olive', up=(1, 0, 0))
        b.box((0.3, 0.025, 0.3), at=(x, Y0 + 0.0125, z), zone='steel_dark', bevel=0.004)
        b.bolts([(x + a * 0.1, Y0 + 0.025, z + c * 0.1) for a in (-1, 1) for c in (-1, 1)], (0, 1, 0), 0.02)
        b.angle((x, H - 0.5, z), (x, H - 0.08, z - sz * 0.45), w=0.05, t=0.006, zone='paint_olive', up=(1, 0, 0))
        b.box((0.24, 0.2, 0.2), at=(x - sx * 0.02, H - 0.1, z), zone='paint_olive', bevel=0.01)    # crane bracket
    b.ibeam((sx * C, H, -C - 0.1), (sx * C, H, C + 0.1), w=0.12, h=0.18, t=0.012, zone='paint_olive')
    b.box((0.04, 0.03, 3.8), at=(sx * C, H + 0.105, 0), zone='steel')
    deco(m, b, 'hazard', (sx * (C + 0.061), H, 0), (sx, 0, 0), size=(3.4, 0.12))
# roof truss: two trusses across x at the ends, purlins along z, three corrugated sheets at the back
TY = H + 0.42
for z in (-C, C):
    b.angle((-C, TY, z), (0, TY + 0.6, z), w=0.05, t=0.006, zone='paint_dark', up=(0, 0, 1))
    b.angle((C, TY, z), (0, TY + 0.6, z), w=0.05, t=0.006, zone='paint_dark', up=(0, 0, 1))
    b.angle((-C, TY, z), (C, TY, z), w=0.05, t=0.006, zone='paint_dark', up=(0, 0, 1))
    for k in range(1, 6):
        x = -C + k * C / 3
        y = TY + 0.6 * (1 - abs(x) / C)
        b.angle((x, TY, z), (x * 0.8, y, z), w=0.035, t=0.005, zone='paint_dark', up=(0, 0, 1))
for x in (-C, -C / 2, 0, C / 2, C):
    y = TY + 0.6 * (1 - abs(x) / C) + 0.04
    b.channel((x, y, -C - 0.1), (x, y, C + 0.1), 0.05, 0.08, zone='paint_dark')
for k in range(3):
    z0 = -C - 0.15 + k * 0.62
    for s in (-1, 1):
        b.loft([[(0, TY + 0.66, z0), (0, TY + 0.66, z0 + 0.6), (0, TY + 0.68, z0 + 0.6), (0, TY + 0.68, z0)],
                [(s * C * 1.04, TY - 0.0, z0), (s * C * 1.04, TY - 0.0, z0 + 0.6), (s * C * 1.04, TY + 0.02, z0 + 0.6), (s * C * 1.04, TY + 0.02, z0)]],
               zone='sheet_galv')
stencil(m, b, 'SHOP 4', (0, TY + 0.25, C + 0.004), (0, 0, 1), size=(0.9, 0.24), fg=0xe8e2cc)
# ---- the overhead crane (part0): bridge girder, end trucks on the rails, the hoist and hook
cr = m.part('part0', pivot=(0, H + 0.2, 0))
cr.box((0.24, 0.3, 3.7), at=(0, H + 0.33, 0), zone='paint_yellow', bevel=0.012)
cr.inset(cr.side(cr.box((0.25, 0.26, 3.5), at=(0, H + 0.33, 0), zone='paint_yellow'), (1, 0, 0)), 0.03, -0.01)
for sz in (-1, 1):
    cr.box((0.5, 0.2, 0.26), at=(0, H + 0.24, sz * C), zone='paint_yellow', bevel=0.012)
    for sx in (-1, 1):
        cr.cyl(0.07, 0.06, at=(sx * 0.16, H + 0.17, sz * C), rot=AZ, zone='steel_dark', sides=10)
deco(m, cr, 'hazard', (0.126, H + 0.33, 0), (1, 0, 0), size=(3.4, 0.1), up=(0, 1, 0))
cr.box((0.4, 0.26, 0.36), at=(0, H + 0.08, 0.3), zone='paint_red', bevel=0.02)          # hoist
cr.cyl(0.1, 0.42, at=(0, H + 0.1, 0.3), rot=AX, zone='steel_dark', sides=10)
for s in (-1, 1):
    cr.tube([(s * 0.04, H - 0.06, 0.3), (s * 0.04, H - 1.1, 0.3)], 0.008, zone='steel_dark', sides=4)
cr.box((0.16, 0.14, 0.1), at=(0, H - 1.16, 0.3), zone='paint_yellow', bevel=0.012)
cr.tube([(0, H - 1.23, 0.3), (0, H - 1.33, 0.3), (0.06, H - 1.36, 0.3), (0.08, H - 1.3, 0.3)], 0.018, zone='steel', sides=5)
# ---- the conveyor through the middle (back to front) on legs, with a drive drum at the front
CW = 0.7
for s in (-1, 1):
    b.channel((s * (CW / 2 + 0.04), Y0 + 0.7, -1.6), (s * (CW / 2 + 0.04), Y0 + 0.7, 1.45), 0.05, 0.1, zone='paint_dark')
    for z in (-1.4, -0.5, 0.4, 1.3):
        b.square_tube((s * (CW / 2 + 0.04), Y0, z), (s * (CW / 2 + 0.04), Y0 + 0.65, z), 0.05, zone='paint_dark', up=(1, 0, 0))
b.box((CW, 0.025, 3.0), at=(0, Y0 + 0.75, -0.08), zone='belt')
for z in (-1.58, 1.42):
    b.cyl(0.05, CW + 0.06, at=(0, Y0 + 0.73, z), rot=AX, zone='steel', sides=10)
b.box((0.3, 0.26, 0.24), at=(CW / 2 + 0.2, Y0 + 0.66, 1.3), zone='paint_blue', bevel=0.012)
# parts riding on the belt
for z, zn in ((-1.0, 'steel'), (-0.2, 'paint_olive'), (0.95, 'steel_dark')):
    b.box((0.26, 0.12, 0.22), at=(0, Y0 + 0.83, z), zone=zn, bevel=0.012)
# ---- the robot arm (part1) on a pedestal right of the belt: turret, shoulder, upper arm, forearm, wrist, gripper
RX, RZ = 0.95, -0.35
b.cyl(0.24, 0.5, at=(RX, Y0 + 0.25, RZ), zone='paint_dark', sides=12)
b.cyl(0.3, 0.04, at=(RX, Y0 + 0.02, RZ), zone='steel_dark', sides=12)
for k in range(8):
    a = TAU * k / 8
    b.bolt((RX + math.cos(a) * 0.27, Y0 + 0.04, RZ + math.sin(a) * 0.27), (0, 1, 0), 0.018)
arm = m.part('part1', pivot=(RX, Y0 + 0.5, RZ))
with arm.at((RX, Y0 + 0.5, RZ), (0, PI * 0.75, 0)):
    arm.cyl(0.22, 0.16, at=(0, 0.08, 0), zone='paint_orange', sides=12)
    arm.box((0.3, 0.3, 0.3), at=(0, 0.3, 0), zone='paint_orange', bevel=0.03)
    arm.cyl(0.13, 0.36, at=(0, 0.34, 0), rot=(0, 0, PI / 2), zone='steel_dark', sides=10)
    arm.prism([(-0.1, 0), (0.1, 0), (0.07, 0.75), (-0.07, 0.75)], 0.18, at=(0, 0.34, 0), rot=(0, 0, -0.35), zone='paint_orange', bevel=0.02)
    ex, ey = math.sin(0.35) * 0.75, 0.34 + math.cos(0.35) * 0.75
    arm.cyl(0.1, 0.22, at=(ex, ey, 0), rot=(PI / 2, 0, 0), zone='steel_dark', sides=10)
    arm.prism([(-0.07, 0), (0.07, 0), (0.05, 0.6), (-0.05, 0.6)], 0.14, at=(ex, ey, 0), rot=(0, 0, -1.9), zone='paint_orange', bevel=0.015)
    wx, wy = ex + math.sin(1.9) * 0.6, ey + math.cos(1.9) * 0.6
    arm.cyl(0.06, 0.16, at=(wx, wy, 0), rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
    arm.box((0.1, 0.16, 0.1), at=(wx + 0.06, wy - 0.1, 0), zone='paint_dark', bevel=0.01)
    for f in (-1, 1):
        arm.box((0.03, 0.12, 0.05), at=(wx + 0.06, wy - 0.23, f * 0.04), zone='steel')
    arm.hose([(0.0, 0.45, 0.16), (ex * 0.5, ey * 0.7, 0.14), (ex, ey + 0.1, 0.12), (wx, wy + 0.05, 0.08)], 0.02, zone='cable_black')
    deco(m, arm, 'stencil', (0, 0.3, 0.152), (0, 0, 1), size=(0.28, 0.2), text='R3', fg=0x1e232c)
# ---- the press station over the belt at the front (part2 = the head), its frame and guard
PZ = 0.55
for s in (-1, 1):
    b.box((0.12, 1.6, 0.4), at=(s * 0.55, Y0 + 0.8, PZ), zone='paint_blue', bevel=0.012)
b.box((1.26, 0.3, 0.44), at=(0, Y0 + 1.72, PZ), zone='paint_blue', bevel=0.015)
b.cyl(0.12, 0.3, at=(0, Y0 + 2.0, PZ), zone='steel_dark', sides=10)
plate(m, b, 'P-60', (0, Y0 + 1.72, PZ + 0.225), (0, 0, 1), size=(0.56, 0.22))
ph = m.part('part2', pivot=(0, Y0 + 1.5, PZ))
ph.cyl(0.05, 0.4, at=(0, Y0 + 1.36, PZ), zone='chrome', sides=8)
ph.box((0.5, 0.14, 0.3), at=(0, Y0 + 1.1, PZ), zone='paint_yellow', bevel=0.012)
ph.box((0.3, 0.06, 0.2), at=(0, Y0 + 1.0, PZ), zone='steel_dark', bevel=0.006)
for s in (-1, 1):
    b.box((0.02, 0.5, 0.36), at=(s * 0.48, Y0 + 1.1, PZ), zone='perf', bevel=0.003)
# ---- the welding bay at the back left: a curtain on a frame, a welder cart, a jig with a heavy frame
WX, WZ = -1.15, -0.9
for x, z in ((-0.5, -1.5), (-0.5, -0.3), (-1.7, -0.3)):
    b.square_tube((x, Y0, z), (x, Y0 + 1.8, z), 0.04, zone='paint_dark', up=(1, 0, 0))
b.tube([(-1.7, Y0 + 1.8, -0.3), (-0.5, Y0 + 1.8, -0.3), (-0.5, Y0 + 1.8, -1.5)], 0.02, zone='steel', sides=5)
b.box((0.02, 1.4, 1.1), at=(-0.5, Y0 + 1.05, -0.9), zone=dict(ramp=__import__('tex').RAMPS['coral'], base=2.2, pat='fabric', cls='glass', alpha=170, wear=0.0, grime=0.2, noise=0.3, edge=0.3, crease=0.0, seams=None, rivets=None, light=1.0, ao=0.5, bare=None, top=0.0, pat2=None, dens=1.0))
b.box((1.1, 1.4, 0.02), at=(-1.1, Y0 + 1.05, -0.3), zone='glass_dark')
b.box((1.0, 0.1, 0.6), at=(WX, Y0 + 0.5, WZ), zone='steel_dark', bevel=0.01)      # jig table
for s in (-1, 1):
    b.box((0.08, 0.45, 0.5), at=(WX + s * 0.42, Y0 + 0.23, WZ), zone='paint_dark', bevel=0.01)
for s in (-1, 1):
    b.ibeam((WX - 0.4, Y0 + 0.63, WZ + s * 0.2), (WX + 0.4, Y0 + 0.63, WZ + s * 0.2), w=0.08, h=0.12, t=0.01, zone='iron')
    b.ibeam((WX + s * 0.36, Y0 + 0.63, WZ - 0.2), (WX + s * 0.36, Y0 + 0.63, WZ + 0.2), w=0.08, h=0.12, t=0.01, zone='iron')
weld(b, [(WX - 0.36, Y0 + 0.7, WZ - 0.16), (WX - 0.36, Y0 + 0.7, WZ + 0.16)])
b.box((0.04, 0.03, 0.04), at=(WX + 0.1, Y0 + 0.71, WZ + 0.2), zone='glow_cyan')
b.box((0.4, 0.5, 0.3), at=(-1.45, Y0 + 0.25, -1.45), zone='paint_red', bevel=0.02)  # welder set
gauge(m, b, (-1.45, Y0 + 0.4, -1.29), normal=(0, 0, 1), r=0.05, needle=1.2)
b.hose([(-1.4, Y0 + 0.4, -1.3), (-1.2, Y0 + 0.15, -1.1), (WX + 0.1, Y0 + 0.75, WZ + 0.2)], 0.014, zone='cable_red')
for k in range(2):
    b.cyl(0.09, 1.1, at=(-1.65 + k * 0.2, Y0 + 0.55, -1.65), zone='paint_green' if k else 'paint_blue', sides=10)
    b.cyl(0.04, 0.08, at=(-1.65 + k * 0.2, Y0 + 1.14, -1.65), zone='brass', sides=6)
# ---- parts bins and the cabinet on the right side, a cable tray along the column line
for k in range(3):
    z = -1.4 + k * 0.42
    bn = b.box((0.42, 0.32, 0.38), at=(1.45, Y0 + 0.16, z + 0.4), zone='paint_blue' if k % 2 else 'paint_yellow', bevel=0.012)
    b.inset(b.side(bn, (0, 1, 0)), 0.03, -0.2, zone='steel_dark')
    b.box((0.3, 0.12, 0.28), at=(1.45, Y0 + 0.26, z + 0.4), zone=('steel', 'copper', 'iron')[k], bevel=0.02)
b.box((0.5, 1.5, 0.4), at=(1.45, Y0 + 0.75, 1.15), zone='paint_cream', bevel=0.02)
b.box((0.02, 1.2, 0.3), at=(1.19, Y0 + 0.8, 1.15), zone='paint_cream', bevel=0.004)
b.box((0.01, 0.3, 0.22), at=(1.18, Y0 + 1.1, 1.15), zone='display')
for k in range(4):
    b.led((1.18, Y0 + 0.82 - k * 0.07, 1.06), 0.02, ('green', 'amber', 'green', 'red')[k], normal=(-1, 0, 0))
b.handle((1.18, Y0 + 0.6, 1.25), (1.18, Y0 + 0.9, 1.25), normal=(-1, 0, 0), out=0.04)
b.box((0.3, 0.05, 3.4), at=(C - 0.2, H - 0.6, 0), zone='perf', bevel=0.004)
for z in (-1.0, 0.0, 1.0):
    b.box((0.03, 0.6, 0.03), at=(C - 0.2, H - 0.3, z), zone='paint_dark')
b.hose([(C - 0.25, H - 0.57, -1.5), (C - 0.1, H - 0.57, 0.0), (C - 0.3, H - 0.57, 1.0)], 0.03, zone='cable_black', seg=3)
b.hose([(C - 0.2, H - 0.58, 1.05), (1.55, Y0 + 1.6, 1.12), (1.45, Y0 + 1.5, 1.15)], 0.025, zone='cable_black')
# ---- the operator's desk at the front left (the work station)
DX, DZ = -1.2, 1.2
b.box((0.6, 0.72, 0.42), at=(DX, Y0 + 0.36, DZ), zone='paint_cream', bevel=0.02)
with b.at((DX, Y0 + 0.82, DZ + 0.04), (-0.45, 0, 0)):
    b.box((0.66, 0.06, 0.42), at=(0, 0, 0), zone='paint_cream', bevel=0.015)
    b.box((0.3, 0.012, 0.18), at=(-0.12, 0.036, -0.04), zone='display')
    for k, zn in enumerate(('plastic_green', 'plastic_red', 'plastic_yellow', 'plastic_blue')):
        b.knob((0.12 + (k % 2) * 0.08, 0.035, -0.08 + (k // 2) * 0.1), 0.02, 0.016, normal=(0, 1, 0), zone=zn)
    b.knob((0.24, 0.035, 0.12), 0.035, 0.03, normal=(0, 1, 0), zone='plastic_red')
b.box((0.04, 0.5, 0.36), at=(DX, Y0 + 1.25, DZ - 0.2), zone='paint_dark', bevel=0.008)
b.box((0.01, 0.36, 0.28), at=(DX + 0.025, Y0 + 1.27, DZ - 0.2), zone='display')
work_station(m, b, (DX, 1.62), (0, 1), w=0.6, d=0.34, y=Y0)
# ---- four intakes on the back, the chute out the front
for i, x in enumerate((-1.2, -0.4, 0.4, 1.2)):
    pz = -C - 0.05
    b.box((0.5, 0.5, 0.2), at=(x, Y0 + 0.62, pz + 0.12), zone='paint_dark', bevel=0.015)
    mouth = b.box((0.42, 0.4, 0.02), at=(x, Y0 + 0.62, pz + 0.01), zone='steel_dark')
    b.inset(b.side(mouth, (0, 0, -1)), 0.03, -0.06, zone='rubber')
    for k in range(4):
        b.box((0.09, 0.32, 0.006), at=(x - 0.135 + k * 0.09, Y0 + 0.62, pz - 0.005), zone='rubber')
    b.box((0.5, 0.05, 0.02), at=(x, Y0 + 0.9, pz + 0.01), zone='hazard')
    stencil(m, b, str(i + 1), (x, Y0 + 1.0, pz + 0.21), (0, 0, -1), size=(0.2, 0.2), fg=0xe8e2cc)
    m.anchor('in%d' % i, (x, Y0 + 0.62, pz - 0.02))
    if x in (-0.4, 0.4):
        b.square_tube((x, Y0 + 0.62, pz + 0.22), (x * 0.3, Y0 + 0.78, -1.5), 0.08, zone='sheet_galv')
chute(m, b, 0, 0.55, 4.0)
status_lamp(m, b, (C, H + 0.62, C), post=0.1)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
D.pad_dress(m, b, 4, 4, number='MF1', ext=[(-1.82, -1.82), (1.82, -1.82), (-1.82, 1.82), (1.82, 1.82)])
m.export()
