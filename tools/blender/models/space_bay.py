"""MERIDIAN's robots and the bays that make and feed them (origin at the footprint centre on the floor, +Z front):

  space/drone_bay     2 x 1 tiles (4 x 2 m): a hazard-bordered charging deck with two contact cradles, the assembly
                      arm (node 'arm' turns about Y at its base; 'fore' bends at the elbow; parent 'arm'), a parts rack
                      (drill bits, track links, power cells), a fabricator cabinet with a live screen 'screen'. Node 'lamp'.
  space/drone_miner   the miner drone (about 1.3 m long): tracked chassis, armoured body with seams and stencils, a front
                      boom (node 'boom', pivots about X at the shoulder) with the drill (node 'drill', spins about Z;
                      parent 'boom'), headlamps, a rear ore hopper, an antenna.
  space/drone_hauler  the hauler drone (about 1.4 m long): four-wheel bogie chassis, a low cab pod with a sensor mast
                      and lamps, a ribbed cargo tub (node 'tub' tips about X at the rear hinge).
  space/hydroponics   2 x 1 tiles (4 x 2 m): two racks of grow trays with leafy crops under violet-white grow bars,
                      a nutrient tank and dosing pump, irrigation lines, a misting fan. Node 'lamp'.
"""
import math

from lib import Model, PI, TAU
from _space import skid, control_box, pipe_run, plate, nugget, _h  # noqa: F401

MODELS = ['space/drone_bay', 'space/drone_miner', 'space/drone_hauler', 'space/hydroponics']


def lamp(m, at, post=0.1):
    b = m.body
    x, y, z = at
    b.cyl(0.02, post, at=(x, y + post / 2, z), zone='steel_dark', sides=6)
    b.cyl(0.05, 0.03, at=(x, y + post, z), zone='paint_dark', sides=8)
    lp = m.part('lamp', pivot=(x, y + post + 0.04, z))
    lp.lathe([(0.04, y + post + 0.015), (0.04, y + post + 0.05), (0.025, y + post + 0.075), (0, y + post + 0.08)], at=(x, 0, z), zone='glow_white', sides=8)
    for k in range(3):
        b.box((0.006, 0.07, 0.1), at=(x, y + post + 0.05, z), rot=(0, k * PI / 3, 0), zone='steel_dark')


def track(b, x, L, r, w, y0=0.0):
    """a crawler track along z at side x: drive sprocket, idler, road wheels, the belt swept round them"""
    zf, zb = L / 2 - r, -L / 2 + r
    cy = y0 + r
    belt = []
    for k in range(9):
        a = PI / 2 - k * PI / 8
        belt.append((x, cy + math.sin(a) * r, zf + math.cos(a) * r))
    for k in range(9):
        a = -PI / 2 - k * PI / 8
        belt.append((x, cy + math.sin(a) * r, zb + math.cos(a) * r))
    prof = [(-w / 2, -0.012), (w / 2, -0.012), (w / 2, 0.012), (-w / 2, 0.012)]
    b.sweep(prof, belt, 'tread', closed_path=True, caps=False, up=(1, 0, 0))
    for z in (zf, zb):
        b.cyl(r * 0.82, w * 0.8, at=(x, cy, z), rot=(0, 0, PI / 2), zone='steel_dark', sides=10)
        b.cyl(r * 0.3, w * 0.9, at=(x, cy, z), rot=(0, 0, PI / 2), zone='steel', sides=6)
    for k in range(3):
        z = zb + (zf - zb) * (k + 1) / 4
        b.cyl(r * 0.5, w * 0.7, at=(x, y0 + r * 0.55, z), rot=(0, 0, PI / 2), zone='rubber', sides=8)
    b.box((0.03, r * 0.8, L - r * 1.6), at=(x - math.copysign(w * 0.1, x), cy, 0), zone='paint_dark', bevel=0.004)


# ============================================================================================== miner drone
m = Model('space/drone_miner', density=40, notes='miner drone: tracks, boom (node boom), drill (node drill)')
b = m.body
L = 1.2
for s in (-1, 1):
    track(b, s * 0.36, L, 0.12, 0.16)
# the hull: a chamfered armoured body with plating seams, a sloped glacis, side skirts
hull = b.prism([(-0.5, 0), (0.45, 0), (0.6, 0.16), (0.45, 0.36), (-0.4, 0.4), (-0.55, 0.28)], 0.5, at=(0, 0.2, -0.05), rot=(0, -PI / 2, 0),
               zone='paint_yellow', bevel=0.02)
for s in (-1, 1):
    b.box((0.02, 0.14, 1.0), at=(s * 0.27, 0.3, -0.02), zone='paint_dark', bevel=0.004)
    b.bolts([(s * 0.282, 0.33, -0.4 + k * 0.2) for k in range(5)], (s, 0, 0), 0.016)
m.decal('hazard', at=(0, 0.42, 0.52), normal=(0, 0.5, 0.86), size=(0.42, 0.06))
m.decal('text', at=(0.255, 0.42, -0.05), normal=(1, 0, 0), size=(0.34, 0.12), text='M-1', fg=0x13161c)
m.decal('text', at=(-0.255, 0.42, -0.05), normal=(-1, 0, 0), size=(0.34, 0.12), text='M-1', fg=0x13161c)
# the rear ore hopper: an open ribbed bin with ore lumps
b.lathe([(0.0, 0.58), (0.2, 0.58), (0.24, 0.8), (0.225, 0.8), (0.185, 0.6), (0, 0.6)], at=(0, 0, -0.32), zone='steel', sides=4, phase=PI / 4)
for k in range(4):
    nugget(b, (-0.07 + (k % 2) * 0.13, 0.72, -0.38 + (k // 2) * 0.12), 0.06, 200 + k, 'ore_iron' if k % 2 else 'ore_rust', 0.8, 5)
# headlamps either side of the boom, an antenna and a sensor dome
for s in (-1, 1):
    b.box((0.1, 0.07, 0.06), at=(s * 0.18, 0.55, 0.36), zone='paint_dark', bevel=0.008)
    b.box((0.08, 0.05, 0.02), at=(s * 0.18, 0.55, 0.39), zone='glow_white')
b.tube([(0.16, 0.6, -0.1), (0.16, 1.05, -0.12)], 0.008, 'steel', 5)
b.cyl(0.018, 0.03, at=(0.16, 1.06, -0.12), zone='glow_red', sides=6)
b.lathe([(0.07, 0.6), (0.07, 0.62), (0.05, 0.68), (0, 0.7)], at=(-0.12, 0, 0.05), zone='glass_dark', sides=8)
# the boom (shoulder at the front top) and the drill at its end
SH = (0, 0.5, 0.3)
bm = m.part('boom', pivot=SH)
for s in (-1, 1):
    bm.box((0.04, 0.1, 0.5), at=(s * 0.08, 0.46, 0.52), rot=(0.3, 0, 0), zone='paint_dark', bevel=0.006)
bm.cyl(0.06, 0.24, at=SH, rot=(0, 0, PI / 2), zone='steel', sides=8)
bm.cyl(0.035, 0.3, at=(0, 0.48, 0.55), rot=(PI / 2 + 0.3, 0, 0), zone='chrome', sides=8)
bm.box((0.2, 0.16, 0.14), at=(0, 0.38, 0.76), zone='paint_yellow', bevel=0.012)
bm.hose([(0.1, 0.5, 0.32), (0.14, 0.45, 0.55), (0.1, 0.38, 0.72)], 0.014, 'rubber')
DZ = 0.84
dr = m.part('drill', pivot=(0, 0.38, DZ), parent='boom')
prof = [(0, DZ - 0.02), (0.09, DZ), (0.09, DZ + 0.04)]
z = DZ + 0.04
for k in range(5):
    r = 0.085 - k * 0.015
    prof += [(r, z), (r + 0.02, z + 0.025), (r - 0.005, z + 0.05)]
    z += 0.05
prof += [(0.0, z + 0.06)]
with dr.at((0, 0.38, 0), (PI / 2, 0, 0)):
    dr.lathe(prof, zone='chrome', sides=8,
             zones=(['steel_dark', 'steel_dark'] + ['chrome', 'steel', 'steel'] * 5 + ['steel'])[:len(prof) - 1])
m.export()

# ============================================================================================== hauler drone
m = Model('space/drone_hauler', density=40, notes='hauler drone: bogie chassis, cab pod, tipping tub (node tub)')
b = m.body
# chassis rails and four wheels on bogie arms
for s in (-1, 1):
    b.channel((s * 0.3, 0.26, -0.62), (s * 0.3, 0.26, 0.62), w=0.06, h=0.1, zone='paint_dark', up=(0, 1, 0))
    for z in (-0.42, 0.42):
        b.box((0.06, 0.05, 0.3), at=(s * 0.36, 0.2, z), rot=(0.25 if z > 0 else -0.25, 0, 0), zone='steel_dark', bevel=0.005)
        b.cyl(0.18, 0.14, at=(s * 0.45, 0.18, z), rot=(0, 0, PI / 2), zone='rubber', sides=12)
        b.cyl(0.1, 0.15, at=(s * 0.45, 0.18, z), rot=(0, 0, PI / 2), zone='paint_orange', sides=8)
        b.bolts([(s * 0.53, 0.18 + math.sin(a) * 0.06, z + math.cos(a) * 0.06) for a in [k * TAU / 5 for k in range(5)]], (s, 0, 0), 0.014)
        for k in range(8):
            a = k * TAU / 8
            b.box((0.15, 0.03, 0.03), at=(s * 0.45, 0.18 + math.sin(a) * 0.175, z + math.cos(a) * 0.175), rot=(a, 0, 0), zone='rubber')
for z in (-0.5, 0, 0.5):
    b.box((0.6, 0.05, 0.06), at=(0, 0.26, z), zone='paint_dark', bevel=0.004)
b.box((0.66, 0.03, 1.3), at=(0, 0.33, 0), zone='tread', bevel=0.004)
# the cab pod at the front: rounded nose, sensor bar, lamps, mast
cab = b.prism([(-0.3, 0), (0.3, 0), (0.33, 0.06), (0.3, 0.34), (-0.25, 0.36), (-0.3, 0.3)], 0.62, at=(0, 0.35, 0.42), rot=(0, -PI / 2, 0), zone='paint_orange', bevel=0.02)
b.box((0.5, 0.06, 0.02), at=(0, 0.6, 0.735), zone='glass_dark')
for s in (-1, 1):
    b.box((0.08, 0.06, 0.03), at=(s * 0.22, 0.48, 0.74), zone='glow_white')
    b.box((0.05, 0.05, 0.02), at=(s * 0.26, 0.4, -0.66), zone='glow_red')
b.square_tube((0.2, 0.7, 0.3), (0.2, 1.05, 0.3), 0.03, zone='paint_dark')
b.box((0.2, 0.06, 0.08), at=(0.2, 1.08, 0.3), zone='paint_dark', bevel=0.006)
b.box((0.16, 0.03, 0.01), at=(0.2, 1.08, 0.342), zone='glow_cyan')
m.decal('text', at=(0.311, 0.5, 0.42), normal=(1, 0, 0), size=(0.36, 0.12), text='H-2', fg=0x13161c)
m.decal('text', at=(-0.311, 0.5, 0.42), normal=(-1, 0, 0), size=(0.36, 0.12), text='H-2', fg=0x13161c)
m.decal('hazard', at=(0, 0.38, 0.75), normal=(0, 0, 1), size=(0.56, 0.05))
# the tipping cargo tub on the rear deck (node 'tub', hinge at the back)
tb = m.part('tub', pivot=(0, 0.36, -0.62))
tb.lathe([(0, 0.36), (0.38, 0.36), (0.44, 0.7), (0.42, 0.72), (0.36, 0.38), (0, 0.38)], at=(0, 0, -0.25), zone='paint_grey', sides=4, phase=PI / 4,
         zones=['paint_grey', 'paint_grey', 'steel_dark', 'paint_grey', 'paint_grey'])
for s in (-1, 1):
    for k in range(3):
        tb.box((0.02, 0.3, 0.04), at=(s * 0.415, 0.53, -0.45 + k * 0.2), rot=(0, 0, s * 0.18), zone='paint_dark')
for k in range(3):
    nugget(tb, (-0.12 + k * 0.12, 0.5, -0.25 + (k % 2) * 0.1), 0.08, 400 + k, 'ice' if k == 1 else 'ore_rust', 0.8, 6)
m.export()

# ============================================================================================== drone bay
m = Model('space/drone_bay', density=28, notes='drone bay: charging deck, assembly arm (arm, fore), parts rack, fabricator (screen, lamp)')
b = m.body
W, D = 3.9, 1.9
b.box((W, 0.08, D), at=(0, 0.04, 0), zone='steel_dark', bevel=0.012)
b.box((W - 0.2, 0.012, D - 0.2), at=(0, 0.086, 0), zone='tread')
for s in (-1, 1):
    m.decal('hazard', at=(0, 0.093, s * (D / 2 - 0.05)), normal=(0, 1, 0), up=(0, 0, -1), size=(W - 0.1, 0.08))
# two charging cradles (contact arms and a pad each) on the left two thirds
for k, x in enumerate((-1.25, -0.25)):
    b.box((0.9, 0.02, 1.1), at=(x, 0.1, 0.1), zone='paint_slate', bevel=0.004)
    m.decal('text', at=(x, 0.112, 0.35), normal=(0, 1, 0), up=(0, 0, -1), size=(0.5, 0.2), text='D%d' % (k + 1), fg=0xd8ac5b)
    for s in (-1, 1):
        b.square_tube((x + s * 0.42, 0.1, -0.45), (x + s * 0.42, 0.62, -0.45), 0.05, zone='paint_dark')
        b.box((0.08, 0.06, 0.24), at=(x + s * 0.42, 0.6, -0.36), zone='copper', bevel=0.006)
    b.box((0.9, 0.06, 0.06), at=(x, 0.64, -0.45), zone='paint_dark', bevel=0.006)
    b.led((x, 0.64, -0.418), 0.02, 'green')
    b.cable((x + 0.3, 0.62, -0.48), (x + 0.5, 0.1, -0.85), 0.016, 0.08, 'cable_red')
# the parts rack at the back right: shelves of drill bits, track links and power cells
RX = 0.9
for s in (-1, 1):
    b.square_tube((RX + s * 0.45, 0.08, -0.85), (RX + s * 0.45, 1.6, -0.85), 0.04, zone='paint_dark')
    b.square_tube((RX + s * 0.45, 0.08, -0.55), (RX + s * 0.45, 1.6, -0.55), 0.04, zone='paint_dark')
for y in (0.45, 0.9, 1.35):
    b.box((0.94, 0.025, 0.34), at=(RX, y, -0.7), zone='steel', bevel=0.004)
for k in range(3):
    b.lathe([(0, 0.0), (0.05, 0.02), (0.05, 0.06), (0.06, 0.08), (0.02, 0.22), (0, 0.24)], at=(RX - 0.3 + k * 0.3, 0.465, -0.7), zone='chrome', sides=8)
for k in range(4):
    b.box((0.2, 0.06, 0.12), at=(RX - 0.32 + k * 0.21, 0.94, -0.7), zone='tread', bevel=0.006)
for k in range(3):
    b.box((0.18, 0.2, 0.14), at=(RX - 0.27 + k * 0.27, 1.47, -0.7), zone='paint_teal', bevel=0.01)
    b.box((0.04, 0.03, 0.04), at=(RX - 0.27 + k * 0.27 - 0.05, 1.585, -0.7), zone='copper')
    b.box((0.04, 0.03, 0.04), at=(RX - 0.27 + k * 0.27 + 0.05, 1.585, -0.7), zone='steel')
# the fabricator cabinet at the front right with its live screen
FX = 1.5
fab = b.box((0.7, 1.2, 0.6), at=(FX, 0.68, 0.45), zone='paint_slate', bevel=0.02)
b.box((0.5, 0.36, 0.02), at=(FX, 0.82, 0.76), zone='glass_dark')
b.frame([(FX - 0.27, 0.62, 0.765), (FX + 0.27, 0.62, 0.765), (FX + 0.27, 1.02, 0.765), (FX - 0.27, 1.02, 0.765)], s=0.03, zone='steel_dark')
b.box((0.4, 0.02, 0.3), at=(FX, 0.7, 0.5), zone='glow_amber')
m.screen('screen', 0.3, 0.18, (FX, 1.18, 0.755))
b.box((0.34, 0.22, 0.01), at=(FX, 1.18, 0.752), zone='plastic_black')
for k in range(4):
    b.knob((FX - 0.24 + k * 0.08, 0.42, 0.755), 0.018, 0.02)
b.grille(0.5, 0.14, (FX, 0.24, 0.755), slats=4)
plate(m, b, (FX, 1.36, 0.755), (0, 0, 1), (0.8, 0.26), 'FAB-1')
lamp(m, (FX + 0.25, 1.28, 0.3), 0.05)
# the assembly arm (base on the deck between rack and cradles): turret, shoulder, upper arm, forearm, gripper
AX, AZ = 0.55, 0.35
b.cyl(0.22, 0.1, at=(AX, 0.13, AZ), zone='paint_dark', sides=12)
b.bolts([(AX + math.cos(a) * 0.17, 0.185, AZ + math.sin(a) * 0.17) for a in [k * TAU / 8 for k in range(8)]], (0, 1, 0), 0.016)
arm = m.part('arm', pivot=(AX, 0.18, AZ))
arm.cyl(0.16, 0.2, at=(AX, 0.28, AZ), zone='paint_yellow', sides=10)
arm.cyl(0.08, 0.3, at=(AX, 0.45, AZ), rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
arm.box((0.12, 0.9, 0.14), at=(AX, 0.85, AZ - 0.1), rot=(-0.25, 0, 0), zone='paint_yellow', bevel=0.015)
arm.hose([(AX + 0.08, 0.4, AZ), (AX + 0.1, 0.8, AZ - 0.15), (AX + 0.08, 1.22, AZ - 0.2)], 0.015, 'rubber')
EL = (AX, 1.28, AZ - 0.22)
fore = m.part('fore', pivot=EL, parent='arm')
fore.cyl(0.07, 0.22, at=EL, rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
fore.box((0.1, 0.1, 0.7), at=(AX, 1.22, AZ + 0.1), rot=(0.3, 0, 0), zone='paint_yellow', bevel=0.012)
fore.cyl(0.05, 0.08, at=(AX, 1.06, AZ + 0.45), rot=(0.3, 0, 0), zone='steel', sides=8)
for s in (-1, 1):
    fore.box((0.02, 0.12, 0.04), at=(AX + s * 0.04, 0.98, AZ + 0.5), zone='steel_dark')
m.decal('hazard', at=(AX, 0.13, AZ + 0.222), normal=(0, 0, 1), size=(0.3, 0.06))
m.export()

# ============================================================================================== hydroponics
m = Model('space/hydroponics', density=28, notes='hydroponic racks: grow trays, crops, grow bars, nutrient tank (lamp node)')
b = m.body
W, D = 3.8, 1.6
for rx in (-0.95, 0.95):
    # rack frame
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.square_tube((rx + sx * 0.82, 0, sz * 0.62), (rx + sx * 0.82, 1.75, sz * 0.62), 0.045, zone='paint_white')
    for y in (0.35, 1.0):
        # tray: a shallow trough with a lip, the substrate and the plants
        b.box((1.7, 0.12, 1.2), at=(rx, y, 0), zone='plastic_white', bevel=0.01)
        b.box((1.62, 0.02, 1.12), at=(rx, y + 0.055, 0), zone='soil')
        for i in range(6):
            for j in range(4):
                px, pz = rx - 0.68 + i * 0.27, -0.42 + j * 0.28
                hh = 0.12 + 0.08 * _h(i, j, int(y * 10), 7)
                for k in range(5):
                    a = k * TAU / 5 + _h(i, j, k, 3)
                    b.prism([(0, 0), (0.05, 0.03), (0.07, hh * 0.7), (0.0, hh), (-0.04, hh * 0.6)], 0.006, at=(px, y + 0.06, pz), rot=(0.5, a, 0), zone='leaf' if k % 2 else 'leaf_dark')
        # the grow bar above the tray (hood + violet-white emitter strip)
        b.box((1.6, 0.05, 0.16), at=(rx, y + 0.52, 0), zone='paint_grey', bevel=0.008)
        b.box((1.5, 0.012, 0.1), at=(rx, y + 0.49, 0), zone='glow_violet')
        b.cable((rx + 0.8, y + 0.52, -0.1), (rx + 0.8, y + 0.9, -0.62), 0.01, 0.05, 'cable_black')
    # irrigation line along the back of each rack
    b.tube([(rx - 0.8, 0.5, -0.66), (rx + 0.8, 0.5, -0.66)], 0.02, 'paint_blue', 6)
    b.tube([(rx - 0.8, 1.15, -0.66), (rx + 0.8, 1.15, -0.66)], 0.02, 'paint_blue', 6)
    b.tube([(rx - 0.8, 0.5, -0.66), (rx - 0.8, 1.15, -0.66)], 0.02, 'paint_blue', 6)
# the nutrient tank and dosing pump between the racks at the back
b.lathe([(0, 0), (0.14, 0), (0.15, 0.04), (0.15, 0.7), (0.12, 0.76), (0, 0.76)], at=(0, 0, -0.45), zone='plastic_white', sides=12)
b.tube([(0.0, 0.15, -0.35), (0.0, 0.6, -0.35)], 0.025, 'fluid_green', 6)
b.box((0.2, 0.16, 0.16), at=(0.0, 0.1, -0.12), zone='paint_teal', bevel=0.01)
b.cyl(0.05, 0.08, at=(0.0, 0.2, -0.12), zone='steel', sides=8)
pipe_run(b, [(0, 0.2, -0.12), (0, 0.5, -0.12), (0, 0.5, -0.66)], 0.02, 'paint_blue', bend=0.05)
m.decal('text', at=(0, 0.45, -0.3), normal=(0, 0, 1), size=(0.46, 0.26), text='NUT', fg=0x1f5532)
control_box(m, b, (0.0, 1.3, -0.55), (0, 0, 0), 0.26, 0.3, 0.1, None)
lamp(m, (0.0, 1.75, -0.5), 0.06)
m.export()
