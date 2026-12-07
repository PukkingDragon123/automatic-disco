"""The pod's wreckage that is worth stripping (V9 2.1 salvage, src/models/debris.ts): five machined pieces torn off
pod CP-07 on the way in, each lying on the ground as it came to rest (origin at the ground under its middle, +Z its
front). The sheet-metal pieces (heat-shield segments, hull panels) are crumpled at runtime; these are the ones with
real machinery in them:
  wreck_engine    the auxiliary BURNER ENGINE: a one-cylinder engine on its torn mounting rails, finned barrel and
                  head, rocker cover and plug lead, the flywheel, the fuel pump and its line, the air cleaner, the
                  exhaust stub, a ripped-off piece of the hull bracket still bolted on (yields 1 burner engine)
  wreck_strut     a LANDING STRUT snapped at the knuckle: the white outer cylinder with its collars, the chromed rod,
                  the torque-link scissor, the ball-jointed foot pad on its rubber sole, the torn trunnion bracket,
                  the hydraulic hose hanging off (yields 2 iron plate)
  wreck_loom      the avionics CABLE LOOM ripped out with a length of its ladder tray: a bundle of coloured
                  cables in clamps spilling onto the ground, a round multipin plug at one end, the cut copper at
                  the other (yields 4 copper wire)
  wreck_rcs       an RCS THRUSTER QUAD on its torn mounting panel: the valve block, four bell nozzles, the solenoid
                  valves, the propellant line ripped at its flange (yields 2 copper wire)
  wreck_avionics  the AVIONICS BOX burst open: the chassis with its handles, vents and connectors, the lid sprung
                  back, the circuit cards half out of their guides, the pigtail torn at the back (yields 2 copper wire)
No nodes or anchors: each is one static prop.
"""
import math

from lib import Model, PI, TAU

MODELS = ['wreck_engine', 'wreck_strut', 'wreck_loom', 'wreck_rcs', 'wreck_avionics']

AX = (0, 0, -PI / 2)   # local +Y onto +X
AZ = (PI / 2, 0, 0)    # local +Y onto +Z
FLAT = (-PI / 2, 0, 0)  # a prism's outline (x, y) laid flat: y onto -z, its depth up


def jag(w, h, seed, n=5, depth=0.06):
    """a torn plate outline: a rectangle w x h whose right edge is ripped (counter-clockwise, centred)"""
    pts = [(-w / 2, -h / 2), (w / 2 - depth, -h / 2)]
    for i in range(1, n):
        y = -h / 2 + h * i / n
        k = math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
        k = k - math.floor(k)
        pts.append((w / 2 - depth * (0.2 + k), y))
    pts += [(w / 2 - depth * 0.5, h / 2), (-w / 2, h / 2)]
    return pts


# ==================================================================== the auxiliary burner engine
m = Model('wreck_engine', density=32, notes='salvage: the pod\'s auxiliary burner engine (1 burner_engine)')
b = m.body
# mounting rails (angle iron), torn off the pod at one end, their feet bolted through
for z in (-0.19, 0.19):
    b.angle((-0.42, 0.0, z), (0.36, 0.0, z), w=0.06, t=0.008, zone='paint_dark', up=(0, 1, 0))
    b.bolts([(-0.3, 0.064, z), (0.22, 0.064, z)], (0, 1, 0), 0.016)
# a ripped-off piece of the pod's hull bracket still on the rails' torn end
b.prism(jag(0.2, 0.46, 3, depth=0.07), 0.012, at=(-0.47, 0.13, 0), rot=(0, PI / 2, 0.12), zone='paint_white')
b.bolts([(-0.465, 0.11, -0.14), (-0.465, 0.11, 0.14), (-0.465, 0.24, 0)], (-1, 0, 0), 0.014)
# crankcase and sump
cc = b.box((0.44, 0.26, 0.34), at=(0, 0.2, 0), zone='iron', bevel=0.02)
b.box((0.36, 0.07, 0.28), at=(0, 0.06, 0), zone='steel_dark', bevel=0.012)
b.bolts([(-0.15 + k * 0.1, 0.087, 0.142) for k in range(4)], (0, 0, 1), 0.012)
b.cyl(0.026, 0.03, at=(0.13, 0.03, 0.08), zone='steel', sides=6)  # drain plug
# the finned barrel and the head
fins = [(0.1, 0.33)]
for k in range(6):
    y = 0.35 + k * 0.042
    fins += [(0.1, y), (0.15, y), (0.15, y + 0.014), (0.1, y + 0.014)]
fins += [(0.1, 0.61), (0, 0.61)]
b.lathe(fins, at=(0.02, 0, 0), zone='iron', sides=10)
b.box((0.3, 0.07, 0.3), at=(0.02, 0.645, 0), zone='iron', bevel=0.012)
rock = b.box((0.24, 0.07, 0.2), at=(0.02, 0.715, -0.02), zone='paint_red', bevel=0.016)
b.bolts([(0.02 + sx * 0.09, 0.752, -0.02 + sz * 0.07) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.012)
# spark plug, its lead to the coil on the crankcase
b.cyl(0.016, 0.06, at=(0.13, 0.66, 0.12), rot=(0.5, 0, -0.4), zone='ceramic', sides=6)
b.cyl(0.04, 0.09, at=(-0.13, 0.4, 0.15), rot=AZ, zone='plastic_black', sides=8)
b.hose([(0.15, 0.69, 0.14), (0.12, 0.76, 0.2), (-0.05, 0.62, 0.22), (-0.13, 0.45, 0.2)], 0.008, zone='cable_red')
# flywheel on the right: rim, web, hub nut
fw = b.cyl(0.25, 0.055, at=(0.26, 0.27, 0), rot=AX, zone='iron', sides=14)
rim = b.side(fw, (1, 0, 0))
b.inset(rim, 0.05, -0.02, zone='iron')
b.cyl(0.06, 0.05, at=(0.3, 0.27, 0), rot=AX, zone='steel', sides=8)
b.bolt((0.326, 0.27, 0), (1, 0, 0), 0.024)
# crank pulley on the left with a stub of torn belt
b.cyl(0.08, 0.05, at=(-0.245, 0.24, 0), rot=AX, zone='steel_dark', sides=10)
b.hose([(-0.27, 0.32, 0.02), (-0.28, 0.24, 0.09), (-0.28, 0.12, 0.12), (-0.3, 0.02, 0.2)], 0.012, zone='rubber')
# fuel pump and its line up to the carburettor; the air cleaner on the back
b.box((0.08, 0.1, 0.07), at=(-0.15, 0.24, 0.2), zone='paint_dark', bevel=0.01)
b.cyl(0.035, 0.05, at=(-0.15, 0.31, 0.2), zone='brass', sides=8)
b.box((0.1, 0.08, 0.08), at=(0.02, 0.5, -0.2), zone='alu', bevel=0.01)
b.hose([(-0.15, 0.34, 0.2), (-0.17, 0.46, 0.08), (-0.06, 0.52, -0.16), (-0.03, 0.5, -0.2)], 0.009, zone='rubber')
b.cyl(0.085, 0.07, at=(0.02, 0.5, -0.31), rot=AZ, zone='paint_olive', sides=10)
b.cyl(0.09, 0.012, at=(0.02, 0.5, -0.35), rot=AZ, zone='steel_dark', sides=10)
# the exhaust: a bent stub off the head, its flange torn
b.tube([(0.02, 0.6, 0.16), (0.02, 0.6, 0.27), (0.02, 0.44, 0.33), (0.02, 0.36, 0.36)], 0.032, zone='iron', sides=8, bend=0.05)
b.cyl(0.05, 0.016, at=(0.02, 0.6, 0.165), rot=AZ, zone='rust', sides=8)
# a few pod cables cut where it was torn out
b.hose([(-0.32, 0.3, -0.1), (-0.42, 0.24, -0.16), (-0.5, 0.06, -0.2), (-0.6, 0.01, -0.12)], 0.01, zone='cable_yellow')
b.hose([(-0.32, 0.27, -0.06), (-0.45, 0.18, -0.02), (-0.52, 0.03, 0.05)], 0.01, zone='cable_black')
b.cyl(0.006, 0.02, at=(-0.6, 0.012, -0.115), rot=AX, zone='copper', sides=5)
m.decal('band', at=(0, 0.24, 0.171), size=(0.38, 0.035), fg=0xbf6346)
m.decal('warn', at=(-0.08, 0.17, 0.171), size=(0.09, 0.09))
m.rivet_line((-0.19, 0.31, 0.171), (0.19, 0.31, 0.171), 0.07)
m.export()


# ==================================================================== a landing strut, snapped at the knuckle
m = Model('wreck_strut', density=32, notes='salvage: a landing strut (2 iron_plate)')
b = m.body
Y = 0.125
# the outer cylinder lying along x, collars at both ends
b.cyl(0.1, 0.86, at=(-0.28, Y, 0), rot=AX, zone='paint_white', sides=10)
for x, r in ((-0.72, 0.118), (0.16, 0.115), (-0.3, 0.108)):
    b.cyl(r, 0.05, at=(x, Y, 0), rot=AX, zone='steel_dark', sides=10)
# the rod and its gland nut, a scuffed chrome length
b.cyl(0.052, 0.56, at=(0.46, Y, 0), rot=AX, zone='chrome', sides=8)
b.cyl(0.07, 0.04, at=(0.2, Y, 0), rot=AX, zone='steel', sides=8)
# the trunnion at the top end, snapped: two lugs, the pin, the torn bracket plate
b.box((0.14, 0.18, 0.2), at=(-0.79, Y + 0.01, 0), zone='steel_dark', bevel=0.012)
for z in (-0.075, 0.075):
    b.prism([(-0.07, -0.06), (0.07, -0.06), (0.05, 0.08), (-0.05, 0.08)], 0.03, at=(-0.9, Y + 0.02, z), rot=(0, 0, PI / 2), zone='steel_dark')
b.cyl(0.03, 0.22, at=(-0.93, Y + 0.02, 0), rot=AZ, zone='chrome', sides=8)
b.prism(jag(0.24, 0.36, 7, depth=0.08), 0.014, at=(-1.02, Y + 0.05, 0.02), rot=(0.1, PI / 2, 0.35), zone='paint_white')
b.bolts([(-1.0, Y + 0.12, -0.1), (-1.0, Y + 0.12, 0.12), (-1.0, Y - 0.02, 0.0)], (-1, 0, 0), 0.014)
# the torque link: two plates scissoring from the cylinder collar to the rod end, the knee pin
knee = (0.3, Y + 0.22, 0)
for z in (-0.022, 0.022):
    b.square_tube((0.02, Y + 0.115, z), (knee[0], knee[1], z), s=0.026, zone='paint_dark', up=(0, 0, 1))
    b.square_tube((knee[0], knee[1], z), (0.58, Y + 0.075, z), s=0.024, zone='paint_dark', up=(0, 0, 1))
b.cyl(0.016, 0.075, at=knee, rot=AZ, zone='steel', sides=6)
b.box((0.05, 0.05, 0.075), at=(0.02, Y + 0.105, 0), zone='steel_dark')
b.box((0.05, 0.05, 0.075), at=(0.58, Y + 0.065, 0), zone='steel_dark')
# the ball joint and the foot pad lying beside it on its rubber sole
b.lathe([(0, -0.07), (0.05, -0.06), (0.07, 0), (0.05, 0.06), (0, 0.07)], at=(0.76, Y, 0), zone='steel', sides=8)
pad_at = (0.98, 0.0, 0.08)
b.lathe([(0.0, 0.0), (0.33, 0.0), (0.33, 0.03), (0.3, 0.05), (0.1, 0.09), (0.06, 0.12), (0, 0.12)], at=pad_at, rot=(0.05, 0, -0.08),
        zone='paint_dark', sides=14, zones=['rubber', 'rubber', 'steel_dark', 'paint_dark', 'paint_dark', 'steel'])
for k in range(4):
    a = PI / 4 + k * TAU / 4
    b.box((0.2, 0.05, 0.016), at=(pad_at[0] + math.cos(a) * 0.17, 0.08, pad_at[2] + math.sin(a) * 0.17), rot=(0, -a, 0.22), zone='paint_dark')
# the hydraulic hose off the top collar, ripped, and its P-clamp
b.hose([(-0.66, Y + 0.1, 0.04), (-0.6, Y + 0.24, 0.12), (-0.48, Y + 0.12, 0.3), (-0.3, 0.02, 0.36), (-0.12, 0.01, 0.3)], 0.017, zone='rubber')
b.cyl(0.026, 0.04, at=(-0.11, 0.015, 0.3), rot=AX, zone='brass', sides=6)
b.cyl(0.11, 0.025, at=(-0.55, Y, 0), rot=AX, zone='steel', sides=10)
m.decal('band', at=(-0.42, Y + 0.1, 0), normal=(0, 1, 0), size=(0.07, 0.2), fg=0xbf6346)
m.decal('text', at=(-0.12, Y + 0.1, 0), normal=(0, 1, 0), size=(0.38, 0.2), text='LG2', fg=0x2a2a28)
m.rivet_line((-0.7, Y + 0.1, -0.03), (-0.7, Y + 0.1, 0.03), 0.03)
m.export()


# ==================================================================== the avionics cable loom
m = Model('wreck_loom', density=32, notes='salvage: a cable loom with a length of its ladder tray (4 copper_wire)')
b = m.body
# a length of ladder tray (two channels, rungs), lying tilted on the ground
for z in (-0.13, 0.13):
    b.channel((-0.5, 0.03, z), (0.18, 0.06, z), w=0.03, h=0.06, t=0.004, zone='steel', up=(0, 1, 0))
for k in range(5):
    x = -0.44 + k * 0.14
    b.box((0.025, 0.012, 0.26), at=(x, 0.02 + (x + 0.5) * 0.04, 0), zone='steel_dark')
# the bundle: five cables laid in the tray, spilling over its torn end in a loose S onto the ground
path = [(-0.62, 0.08, -0.02), (-0.3, 0.07, 0.0), (0.05, 0.08, 0.0), (0.24, 0.09, 0.02), (0.38, 0.05, 0.12), (0.4, 0.02, 0.3), (0.25, 0.015, 0.4), (0.06, 0.015, 0.36)]
cols = ['cable_black', 'cable_red', 'cable_yellow', 'cable_blue', 'cable_green']
offs = [(0, 0), (0.024, 0.012), (-0.022, 0.014), (0.012, -0.018), (-0.014, -0.02)]
for c, (oy, oz) in zip(cols, offs):
    b.hose([(x, y + oy * (1 if y > 0.03 else 0.2), z + oz) for x, y, z in path], 0.012, zone=c, seg=3)
# a few strays fanning out of the cut end, copper showing
for k, (dx, dz) in enumerate(((0.05, -0.08), (0.1, 0.02), (0.03, 0.09))):
    b.hose([(0.06, 0.015, 0.36), (0.0 - dx, 0.012, 0.36 + dz * 0.5), (-0.08 - dx, 0.01, 0.38 + dz)], 0.008, zone=cols[k + 1], seg=3)
    b.cyl(0.005, 0.02, at=(-0.09 - dx, 0.01, 0.38 + dz), rot=AX, zone='copper', sides=5)
# spiral clamps on the bundle
for t in (0.1, 0.25, 0.42, 0.62):
    i = int(t * (len(path) - 1))
    a0, a1 = path[i], path[min(len(path) - 1, i + 1)]
    f = t * (len(path) - 1) - i
    p = tuple(a0[j] + (a1[j] - a0[j]) * f for j in range(3))
    yaw = math.atan2(a1[2] - a0[2], a1[0] - a0[0])
    b.cyl(0.04, 0.022, at=(p[0], p[1], p[2]), rot=(0, -yaw, -PI / 2), zone='plastic_black', sides=8)
# the round multipin plug at the tray end, its coupling nut and backshell
b.cyl(0.05, 0.08, at=(-0.68, 0.08, -0.02), rot=AX, zone='alu', sides=10)
b.cyl(0.058, 0.035, at=(-0.735, 0.08, -0.02), rot=AX, zone='brass', sides=10)
b.cyl(0.04, 0.06, at=(-0.62, 0.08, -0.02), rot=AX, zone='steel_dark', sides=8)
m.decal('band', at=(-0.3, 0.098, 0.0), normal=(0, 1, 0), size=(0.04, 0.07), fg=0xf2d36b)
m.export()


# ==================================================================== an RCS thruster quad on its torn panel
m = Model('wreck_rcs', density=32, notes='salvage: an RCS thruster quad (2 copper_wire)')
b = m.body
# the torn mounting panel (hull skin with its doubler), lying almost flat
b.prism(jag(0.78, 0.6, 11, depth=0.1), 0.02, at=(0, 0.012, 0), rot=FLAT, zone='paint_white')
b.prism(jag(0.5, 0.44, 5, depth=0.05), 0.012, at=(-0.03, 0.028, 0), rot=FLAT, zone='steel_dark')
b.bolts([(-0.25 + k * 0.12, 0.036, z) for k in range(4) for z in (-0.19, 0.19)], (0, 1, 0), 0.013)
# the valve block on a standoff and its four nozzles: +x, -x, +z and one canted up
b.box((0.18, 0.05, 0.18), at=(-0.03, 0.06, 0), zone='steel_dark', bevel=0.008)
blk = b.box((0.2, 0.16, 0.2), at=(-0.03, 0.165, 0), zone='paint_dark', bevel=0.014)
bell = [(0, 0), (0.035, 0), (0.035, 0.02), (0.026, 0.04), (0.04, 0.08), (0.06, 0.13), (0.064, 0.14), (0.058, 0.14), (0.03, 0.05), (0, 0.05)]
for at, rot in (((0.07, 0.165, 0), AX), ((-0.13, 0.165, 0), (0, 0, PI / 2)), ((-0.03, 0.165, 0.1), AZ), ((-0.03, 0.245, -0.03), (-0.55, 0, 0))):
    b.lathe(bell, at=at, rot=rot, zone='iron', sides=10, zones=['steel', 'steel', 'steel', 'iron', 'iron', 'iron', 'iron', 'rust', 'rust'])
# solenoid valves on the back with their leads, the propellant line ripped at its flange
for z in (-0.05, 0.05):
    b.cyl(0.025, 0.07, at=(-0.03 + z, 0.27, -0.08), zone='brass', sides=8)
    b.cyl(0.028, 0.02, at=(-0.03 + z, 0.31, -0.08), zone='plastic_black', sides=8)
b.hose([(-0.08, 0.32, -0.08), (-0.14, 0.36, -0.16), (-0.24, 0.2, -0.22), (-0.3, 0.04, -0.26)], 0.008, zone='cable_red')
b.hose([(0.02, 0.32, -0.08), (0.0, 0.37, -0.18), (-0.1, 0.18, -0.26), (-0.2, 0.04, -0.3)], 0.008, zone='cable_black')
b.tube([(-0.03, 0.165, -0.1), (-0.03, 0.165, -0.2), (0.12, 0.11, -0.22), (0.26, 0.05, -0.2)], 0.018, zone='steel', sides=6, bend=0.04)
b.cyl(0.036, 0.014, at=(0.27, 0.05, -0.2), rot=AX, zone='steel_dark', sides=8)
# a scrap of heat blanket still taped to the block
b.box((0.16, 0.01, 0.14), at=(0.14, 0.04, 0.18), rot=(0.1, 0.4, 0.15), zone='insulation')
m.decal('hazard', at=(-0.03, 0.245, 0.0), normal=(0, 1, 0), size=(0.18, 0.05))
m.decal('band', at=(0.075, 0.2, 0.101), size=(0.05, 0.05), fg=0xbf6346)
m.export()


# ==================================================================== the avionics box, burst open
m = Model('wreck_avionics', density=32, notes='salvage: the avionics box (2 copper_wire)')
b = m.body
W, H, D, T = 0.5, 0.22, 0.38, 0.014
# the chassis as real sheet: floor, four walls (the top is gone), corner angles
b.box((W, T, D), at=(0, T / 2 + 0.012, 0), zone='paint_dark', bevel=0.003)
for sx in (-1, 1):
    b.box((T, H, D), at=(sx * (W / 2 - T / 2), H / 2 + 0.012, 0), zone='paint_dark', bevel=0.003)
for sz in (-1, 1):
    b.box((W - 2 * T, H, T), at=(0, H / 2 + 0.012, sz * (D / 2 - T / 2)), zone='paint_dark', bevel=0.003)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.angle((sx * (W / 2 + 0.003), 0.012, sz * (D / 2 + 0.003)), (sx * (W / 2 + 0.003), H + 0.012, sz * (D / 2 + 0.003)), w=0.025, t=0.004,
                zone='steel', up=(-sx, 0, -sz))
# rubber feet
for sx in (-1, 1):
    for sz in (-1, 1):
        b.cyl(0.02, 0.012, at=(sx * 0.2, 0.006, sz * 0.15), zone='rubber', sides=6)
# the front: connector receptacles, handles, a label plate
FZ = D / 2 + 0.001
for k, x in enumerate((-0.14, 0.0, 0.14)):
    b.lathe([(0, 0), (0.034, 0), (0.034, 0.012), (0.026, 0.012), (0.026, 0.03), (0, 0.03)], at=(x, 0.1, FZ), rot=AZ, zone='alu', sides=8)
b.handle((-W / 2 + 0.03, 0.05, FZ), (-W / 2 + 0.03, 0.2, FZ), out=0.035, zone='steel')
b.handle((W / 2 - 0.03, 0.05, FZ), (W / 2 - 0.03, 0.2, FZ), out=0.035, zone='steel')
b.box((0.22, 0.05, 0.004), at=(0, 0.19, FZ + 0.002), zone='alu')
m.decal('band', at=(0, 0.19, FZ + 0.005), size=(0.18, 0.02), fg=0x2a2a28)
# vents on the sides
for sx in (-1, 1):
    b.grille(0.22, 0.1, at=(sx * (W / 2 + 0.002), 0.12, 0), rot=(0, sx * PI / 2, 0), zone='steel_dark', slats=4, depth=0.008)
# the lid sprung back on its bent hinge, resting on the ground behind
b.box((W, 0.012, D), at=(0, 0.13, -D / 2 - 0.15), rot=(-1.1, 0, 0.06), zone='paint_dark', bevel=0.003)
b.cyl(0.012, W * 0.8, at=(0, H + 0.01, -D / 2), rot=AX, zone='steel', sides=6)
# the card cage: guides and five cards, two half out and canted
for k in range(5):
    x = -0.17 + k * 0.085
    b.box((0.012, 0.012, D - 0.05), at=(x, 0.03, 0), zone='steel')
    lift, lean = ((0.0, 0.0), (0.07, 0.18), (0.0, 0.0), (0.12, -0.3), (0.03, 0.08))[k]
    b.box((0.008, 0.16, D - 0.08), at=(x, 0.11 + lift, 0), rot=(0, 0, lean), zone='plastic_green')
    b.box((0.016, 0.03, 0.06), at=(x, 0.2 + lift, D / 2 - 0.08), rot=(0, 0, lean), zone='plastic_black')
    b.box((0.012, 0.05, 0.05), at=(x + 0.006, 0.1 + lift, -0.05), rot=(0, 0, lean), zone='plastic_black')
# the pigtail out of the back, torn
b.cyl(0.03, 0.03, at=(0.12, 0.1, -D / 2 - 0.012), rot=AZ, zone='alu', sides=8)
b.hose([(0.12, 0.1, -D / 2 - 0.03), (0.16, 0.08, -0.32), (0.26, 0.02, -0.38), (0.34, 0.012, -0.34)], 0.014, zone='cable_black')
b.hose([(0.1, 0.09, -D / 2 - 0.03), (0.06, 0.05, -0.3), (0.12, 0.012, -0.42)], 0.009, zone='cable_yellow')
b.cyl(0.006, 0.02, at=(0.35, 0.012, -0.34), rot=AX, zone='copper', sides=5)
m.rivet_line((-W / 2 + 0.02, H, FZ), (W / 2 - 0.02, H, FZ), 0.05)
m.export()
