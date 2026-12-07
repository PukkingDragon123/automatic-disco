"""MERIDIAN's life-support machines, one 2 m tile each (the base's grid; origin at the tile centre on the floor):

  space/electrolyzer   O2 generator: three stacked electrolysis cells in a frame, water manifold with a valve wheel,
                       white O2 receiver with a green band and gauge, red-capped H2 vent, control box.
                       Nodes: 'fan' (cooling fan on top, spins about Y), 'lamp' (status lens, tinted per instance).
  space/ice_melter     a hopper of ice chunks over a foil-wrapped melt drum with a copper heating coil, a sight tube
                       of water, the outlet valve and blue pipe. Nodes: 'lamp'.
  space/solar          a solar wing on a gimbal mast bolted to the crust. Node 'wing' (pivot at the gimbal: tilts about X).
  space/rtg            a finned radioisotope generator on a cradle, trefoil and hazard bands, converter box. Node 'lamp'.
  space/battery        a battery bank cabinet: three pull-out modules, a charge display, grilles, cable gland. Node 'lamp'.
  space/water_tank     a vertical tank on legs with a ladder, sight-level tube, top hatch, inlet/outlet valves.
"""
import math

from lib import Model, PI, TAU
from _space import skid, control_box, pipe_run, plate, crystal, nugget, TILE  # noqa: F401

MODELS = ['space/electrolyzer', 'space/ice_melter', 'space/solar', 'space/rtg', 'space/battery', 'space/water_tank']


def lamp(m, at, post=0.1):
    """the status lamp: a short post, a guard and the lens (its own node 'lamp', painted white-hot, tinted in game)"""
    b = m.body
    x, y, z = at
    b.cyl(0.02, post, at=(x, y + post / 2, z), zone='steel_dark', sides=6)
    b.cyl(0.05, 0.03, at=(x, y + post, z), zone='paint_dark', sides=8)
    lp = m.part('lamp', pivot=(x, y + post + 0.04, z))
    lp.lathe([(0.04, y + post + 0.015), (0.04, y + post + 0.05), (0.025, y + post + 0.075), (0, y + post + 0.08)], at=(x, 0, z), zone='glow_white', sides=8)
    for k in range(3):
        b.box((0.006, 0.07, 0.1), at=(x, y + post + 0.05, z), rot=(0, k * PI / 3, 0), zone='steel_dark')


# ============================================================================================== electrolyzer
m = Model('space/electrolyzer', density=32, notes='O2 generator: water in, O2 out (fan, lamp nodes)')
b = m.body
top = skid(b, 1.7, 1.5)
# the cell frame: four corner posts of square tube, top and mid rails
FX, FZ, FH = 0.62, 0.42, 1.55
for sx in (-1, 1):
    for sz in (-1, 1):
        b.square_tube((sx * FX, top, sz * FZ), (sx * FX, top + FH, sz * FZ), 0.06, zone='paint_teal')
for y in (top + 0.5, top + FH - 0.03):
    b.frame([(-FX, y, -FZ), (FX, y, -FZ), (FX, y, FZ), (-FX, y, FZ)], s=0.05, zone='paint_teal', up=(0, 1, 0))
# three cell stacks: end plates, ribbed plate packs, tie rods
for k, x in enumerate((-0.36, 0.0, 0.36)):
    prof = [(0.17, top + 0.05), (0.17, top + 0.1)]
    y = top + 0.1
    for i in range(9):
        prof += [(0.15, y), (0.15, y + 0.05), (0.165, y + 0.05), (0.165, y + 0.09)]
        y += 0.09
    prof += [(0.17, y), (0.17, y + 0.06), (0.05, y + 0.08), (0, y + 0.08)]
    b.lathe(prof, at=(x, 0, 0), zone='paint_white', sides=10,
            zones=(['steel_dark'] * 2 + ['paint_white', 'steel', 'copper', 'steel'] * 9 + ['steel_dark'] * 4)[:len(prof) - 1])
    for a in range(4):
        aa = PI / 4 + a * PI / 2
        b.tube([(x + math.cos(aa) * 0.19, top + 0.06, math.sin(aa) * 0.19), (x + math.cos(aa) * 0.19, y + 0.05, math.sin(aa) * 0.19)], 0.01, 'steel', 6)
    # O2 take-off on each cell top into the collector header
    b.tube([(x, y + 0.08, 0), (x, y + 0.22, 0), (x, y + 0.22, 0.3)], 0.025, 'paint_white', 8, bend=0.06)
    b.cable((x + 0.12, top + 0.3, 0.17), (x + 0.2, top + 0.02, 0.5), 0.014, 0.1, 'cable_red')
CY = top + 1.25
b.tube([(-0.5, CY, 0.3), (0.55, CY, 0.3)], 0.04, 'paint_white', 8)
m.decal('band', at=(0, CY, 0.342), normal=(0, 0, 1), size=(0.9, 0.04), fg=0x459155)
# the O2 receiver: a white vessel standing at the right front, green band, gauge, relief valve
RX, RZ = 0.58, 0.5
b.lathe([(0, top), (0.2, top), (0.22, top + 0.06), (0.22, top + 0.82), (0.18, top + 0.95), (0.06, top + 1.0), (0, top + 1.0)],
        at=(RX, 0, RZ), zone='paint_white', sides=12)
b.cyl(0.225, 0.08, at=(RX, top + 0.62, RZ), zone='paint_green', sides=12)
m.decal('text', at=(RX, top + 0.4, RZ + 0.222), normal=(0, 0, 1), size=(0.3, 0.18), text='O2', fg=0x1f5532)
b.tube([(0.55, CY, 0.3), (RX, CY, 0.3), (RX, top + 1.02, RZ)], 0.03, 'paint_white', 8, bend=0.08)
b.cyl(0.05, 0.03, at=(RX + 0.1, top + 1.0, RZ), zone='steel', sides=10, rot=(0, 0, -0.5))
m.decal('gauge', at=(RX + 0.115, top + 1.01, RZ + 0.002), normal=(0.5, 0.86, 0), size=(0.08, 0.08))
b.cyl(0.02, 0.1, at=(RX - 0.08, top + 1.05, RZ), zone='brass', sides=6)
# water manifold on the left: a blue pipe in from the floor, a gate valve with a wheel, a filter can
WX = -0.78
pipe_run(b, [(WX, 0.05, -0.6), (WX, 0.6, -0.6), (WX, 0.6, 0.1), (-0.48, 0.6, 0.1)], 0.035, 'paint_blue', bend=0.1)
b.cyl(0.07, 0.16, at=(WX, 0.6, -0.25), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
b.cyl(0.01, 0.12, at=(WX - 0.08, 0.6, -0.25), rot=(0, 0, PI / 2), zone='steel', sides=6)
b.lathe([(0.0, -0.005), (0.09, -0.005), (0.09, 0.005), (0.075, 0.005), (0.075, -0.005), (0, -0.005)], at=(WX - 0.14, 0.6, -0.25), rot=(0, 0, PI / 2), zone='paint_red', sides=12)
for a in range(4):
    b.box((0.006, 0.15, 0.01), at=(WX - 0.14, 0.6, -0.25), rot=(a * PI / 4, 0, 0), zone='paint_red')
b.lathe([(0, 0.28), (0.07, 0.28), (0.08, 0.32), (0.08, 0.5), (0.06, 0.54), (0, 0.54)], at=(WX, 0, 0.35), zone='paint_blue', sides=10)
# the H2 vent stack at the back: a thin pipe up past the frame with a red rain cap
pipe_run(b, [(-0.1, CY + 0.1, -0.2), (-0.1, CY + 0.1, -0.55), (-0.1, 2.2, -0.55)], 0.025, 'steel', bend=0.06)
b.lathe([(0.06, 2.2), (0.06, 2.24), (0.02, 2.3), (0, 2.31)], at=(-0.1, 0, -0.55), zone='paint_red', sides=8)
for k in range(3):
    b.box((0.008, 0.08, 0.008), at=(-0.1 + math.cos(k * TAU / 3) * 0.04, 2.21, -0.55 + math.sin(k * TAU / 3) * 0.04), zone='steel_dark')
m.decal('text', at=(-0.1, 1.95, -0.52), normal=(0, 0, 1), size=(0.26, 0.18), text='H2', fg=0xb13c2b)
# control box on the front left post, the cooling fan on the top rail (node), the status lamp
control_box(m, b, (-0.45, top + 0.75, FZ + 0.03), (0, 0, 0), 0.32, 0.4, 0.13, None)
fy = top + FH + 0.02
b.box((0.5, 0.04, 0.5), at=(0.0, fy, -0.05), zone='paint_dark', bevel=0.008)
b.lathe([(0.21, fy + 0.02), (0.21, fy + 0.12), (0.19, fy + 0.12), (0.19, fy + 0.03)], at=(0, 0, -0.05), zone='steel_dark', sides=12)
fan = m.part('fan', pivot=(0, fy + 0.08, -0.05))
fan.cyl(0.04, 0.05, at=(0, fy + 0.08, -0.05), zone='steel', sides=8)
for k in range(5):
    fan.box((0.17, 0.006, 0.06), at=(math.cos(k * TAU / 5) * 0.1, fy + 0.08, -0.05 + math.sin(k * TAU / 5) * 0.1), rot=(0.35, -k * TAU / 5, 0), zone='paint_grey')
for k in range(6):
    b.box((0.4, 0.006, 0.008), at=(0, fy + 0.13, -0.05 - 0.15 + k * 0.06), zone='steel_dark')
lamp(m, (0.45, fy, -0.4))
plate(m, b, (0.0, top + 0.3, FZ + 0.03), (0, 0, 1), (0.72, 0.24), 'OXY-3')
m.export()

# ============================================================================================== ice melter
m = Model('space/ice_melter', density=32, notes='ice melter: hopper, foil drum with heating coil, sight tube (lamp node)')
b = m.body
top = skid(b, 1.6, 1.4)
DY0, DY1, DR = top + 0.1, top + 1.0, 0.5
# the drum: foil (MLI) wrap between steel end rings, three tension straps with buckles
b.lathe([(0, DY0), (DR, DY0), (DR, DY0 + 0.06), (DR - 0.02, DY0 + 0.06), (DR - 0.02, DY1 - 0.06), (DR, DY1 - 0.06), (DR, DY1), (0.2, DY1 + 0.06), (0, DY1 + 0.06)],
        at=(0, 0, 0.05), zone='mli_gold', sides=14, zones=['steel_dark', 'steel_dark', 'steel_dark', 'mli_gold', 'steel_dark', 'steel_dark', 'steel', 'steel'])
for y in (DY0 + 0.25, DY0 + 0.5, DY0 + 0.75):
    b.cyl(DR + 0.004, 0.035, at=(0, y, 0.05), zone='steel_dark', sides=14, caps=(False, False))
    b.box((0.06, 0.05, 0.04), at=(DR, y, 0.05), zone='steel', bevel=0.005)
# the copper heating coil showing through a cut window in the foil, glowing faintly
for k in range(5):
    y = DY0 + 0.2 + k * 0.12
    b.tube([(-0.3, y, 0.05 + 0.42), (0.3, y + 0.06, 0.05 + 0.42)], 0.016, 'copper', 6)
b.box((0.7, 0.62, 0.02), at=(0, DY0 + 0.46, 0.05 + 0.43), zone='glow_orange')
b.frame([(-0.36, DY0 + 0.15, 0.5), (0.36, DY0 + 0.15, 0.5), (0.36, DY0 + 0.78, 0.5), (-0.36, DY0 + 0.78, 0.5)], s=0.03, zone='steel_dark')
for k in range(5):
    b.box((0.012, 0.6, 0.012), at=(-0.28 + k * 0.14, DY0 + 0.46, 0.515), zone='steel_dark')
# the hopper of ice on top: a four-sided funnel with ribs, ice chunks heaped in it
HY = DY1 + 0.06
b.lathe([(0.12, HY), (0.16, HY + 0.08), (0.5, HY + 0.55), (0.53, HY + 0.58), (0.53, HY + 0.62), (0.48, HY + 0.62), (0.45, HY + 0.58), (0.13, HY + 0.12), (0, HY + 0.12)],
        at=(0, 0, 0.05), zone='steel', sides=4, phase=PI / 4, zones=['steel_dark', 'steel', 'steel_dark', 'steel_dark', 'steel_dark', 'steel', 'steel', 'steel'])
for k in range(8):
    a = k * TAU / 8
    crystal(b, (math.cos(a) * 0.22, HY + 0.38, 0.05 + math.sin(a) * 0.22), 0.06, 0.18, 0.5, a, 'ice', 'frost')
for k in range(6):
    nugget(b, (math.cos(k * 1.1) * 0.15, HY + 0.45, 0.05 + math.sin(k * 1.1) * 0.15), 0.09, 300 + k, 'ice_deep', 0.8, 6)
m.decal('hazard', at=(0, HY + 0.6, 0.05 + 0.53), normal=(0, 0, 1), size=(0.9, 0.04))
# the sight tube (water inside), its guard and the outlet: valve, blue pipe away to the left
SX = -0.6
b.tube([(SX, DY0 + 0.1, 0.3), (SX, DY1 - 0.05, 0.3)], 0.03, 'glass', 8)
b.tube([(SX, DY0 + 0.1, 0.3), (SX, DY0 + 0.6, 0.3)], 0.022, 'water', 8)
for y in (DY0 + 0.08, DY1 - 0.03):
    b.cyl(0.045, 0.04, at=(SX, y, 0.3), zone='brass', sides=8)
    b.tube([(SX, y, 0.3), (-DR + 0.05, y, 0.25)], 0.012, 'brass', 6)
pipe_run(b, [(-0.3, top + 0.12, 0.45), (-0.3, top + 0.12, 0.65), (-0.75, top + 0.12, 0.65)], 0.04, 'paint_blue', bend=0.1)
b.cyl(0.07, 0.12, at=(-0.5, top + 0.12, 0.65), rot=(0, 0, PI / 2), zone='steel_dark', sides=8)
b.cyl(0.01, 0.1, at=(-0.5, top + 0.22, 0.65), zone='steel', sides=6)
b.lathe([(0, 0), (0.07, 0), (0.07, 0.012), (0, 0.012)], at=(-0.5, top + 0.27, 0.65), zone='paint_red', sides=10)
control_box(m, b, (0.55, top + 0.55, 0.42), (0, 0.6, 0), 0.28, 0.36, 0.12, None)
b.cable((0.6, top + 0.35, 0.45), (0.7, 0.05, 0.62), 0.015, 0.1, 'cable_black')
lamp(m, (0.55, top + 0.73, 0.42), 0.05)
plate(m, b, (0, DY0 + 0.92, 0.05 + DR + 0.01), (0, 0, 1), (0.46, 0.24), 'H2O')
m.export()

# ============================================================================================== solar wing
m = Model('space/solar', density=28, notes='solar wing on a gimbal mast (wing node tilts about X)')
b = m.body
b.box((0.8, 0.04, 0.8), at=(0, 0.02, 0), zone='steel_dark', bevel=0.008)
b.bolts([(sx * 0.32, 0.04, sz * 0.32) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.024)
b.lathe([(0.16, 0.04), (0.16, 0.1), (0.09, 0.14), (0.08, 1.5), (0.11, 1.52), (0.11, 1.6), (0, 1.6)], zone='paint_white', sides=10,
        zones=['steel_dark', 'steel_dark', 'paint_white', 'steel', 'steel', 'steel'])
for a in range(4):
    aa = a * PI / 2 + PI / 4
    b.prism([(0, 0), (0.22, 0), (0, 0.4)], 0.012, at=(math.cos(aa) * 0.08, 0.04, math.sin(aa) * 0.08), rot=(0, -aa, 0), zone='paint_white')
b.box((0.24, 0.3, 0.14), at=(0, 0.5, 0.12), zone='paint_grey', bevel=0.01)
b.led((-0.06, 0.6, 0.192), 0.016, 'green')
m.decal('text', at=(0, 0.46, 0.192), normal=(0, 0, 1), size=(0.22, 0.2), text='PV', fg=0xd8ac5b)
b.cable((0, 0.4, 0.19), (0.35, 0.02, 0.35), 0.016, 0.06, 'cable_black')
# the gimbal yoke and the wing (its own node, pivot on the yoke axis)
GY = 1.66
for s in (-1, 1):
    b.box((0.04, 0.18, 0.1), at=(s * 0.16, GY, 0), zone='steel', bevel=0.006)
b.box((0.36, 0.04, 0.1), at=(0, GY - 0.08, 0), zone='steel', bevel=0.006)
w = m.part('wing', pivot=(0, GY, 0))
w.cyl(0.04, 0.4, at=(0, GY, 0), rot=(0, 0, PI / 2), zone='steel', sides=8)
WW, WD = 1.9, 1.3
w.frame([(-WW / 2, GY + 0.08, -WD / 2), (WW / 2, GY + 0.08, -WD / 2), (WW / 2, GY + 0.08, WD / 2), (-WW / 2, GY + 0.08, WD / 2)], s=0.04, zone='alu', up=(0, 1, 0))
for k in range(2):
    x0 = -WW / 2 + 0.03 + k * (WW / 2)
    w.box((WW / 2 - 0.04, 0.02, WD - 0.06), at=(x0 + (WW / 2 - 0.04) / 2, GY + 0.09, 0), zone='solar_cell')
w.box((0.03, 0.03, WD), at=(0, GY + 0.09, 0), zone='alu')
for z in (-0.3, 0.3):
    w.square_tube((-0.8, GY + 0.05, z), (0.8, GY + 0.05, z), 0.03, zone='alu')
w.square_tube((0, GY, 0), (0, GY + 0.05, 0.4), 0.03, zone='alu')
w.square_tube((0, GY, 0), (0, GY + 0.05, -0.4), 0.03, zone='alu')
m.decal('text', at=(0.75, GY + 0.105, 0.58), normal=(0, 1, 0), up=(0, 0, -1), size=(0.6, 0.2), text='PV-2', fg=0xb1b2aa)
m.export()

# ============================================================================================== RTG
m = Model('space/rtg', density=32, notes='radioisotope thermoelectric generator on a cradle (lamp node)')
b = m.body
top = skid(b, 1.5, 1.3, zone='paint_yellow')
# the cradle: two saddles under a horizontal finned core
for x in (-0.4, 0.4):
    b.prism([(-0.4, 0), (0.4, 0), (0.4, 0.2), (0.3, 0.32), (-0.3, 0.32), (-0.4, 0.2)], 0.08, at=(x, top, 0), rot=(0, PI / 2, 0), zone='paint_dark', bevel=0.006)
    b.bolts([(x, top + 0.1, s * 0.3) for s in (-1, 1)], (1, 0, 0), 0.02)
CY = top + 0.62
b.lathe([(0, -0.62), (0.18, -0.62), (0.24, -0.56), (0.24, 0.56), (0.18, 0.62), (0, 0.62)], at=(0, CY, 0), rot=(0, 0, PI / 2), zone='paint_dark', sides=12)
for k in range(8):
    a = k * TAU / 8
    b.box((1.0, 0.26, 0.018), at=(0, CY + math.sin(a) * 0.33, math.cos(a) * 0.33), rot=(a, 0, 0), zone='steel_dark', bevel=0.003)
for x in (-0.45, 0.45):
    b.cyl(0.25, 0.05, at=(x, CY, 0), rot=(0, 0, PI / 2), zone='steel', sides=12)
    b.bolts([(x + (0.026 if x > 0 else -0.026), CY + math.sin(a) * 0.2, math.cos(a) * 0.2) for a in [k * TAU / 6 for k in range(6)]], (1 if x > 0 else -1, 0, 0), 0.016)
m.decal('warn', at=(0.62, CY, 0), normal=(1, 0, 0), size=(0.22, 0.22))
m.decal('hazard', at=(0, top + 0.1, 0.66), normal=(0, 0, 1), size=(1.3, 0.1))
# the converter box at the back and the output cables
b.box((0.6, 0.4, 0.26), at=(0, top + 0.2, -0.5), zone='paint_grey', bevel=0.012)
b.grille(0.4, 0.2, (0, top + 0.22, -0.632), rot=(0, PI, 0), slats=5)
for k, zc in enumerate(('cable_red', 'cable_black')):
    b.hose([(-0.55 - k * 0.05, CY, 0), (-0.7 - k * 0.04, CY - 0.2, -0.2), (-0.4 + k * 0.1, top + 0.3, -0.5)], 0.02, zc)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.cyl(0.025, 0.9, at=(sx * 0.7, 0.45, sz * 0.62), zone='paint_yellow', sides=6)
        b.cyl(0.035, 0.04, at=(sx * 0.7, 0.92, sz * 0.62), zone='paint_red', sides=6)
for sz in (-1, 1):
    b.cable((-0.7, 0.85, sz * 0.62), (0.7, 0.85, sz * 0.62), 0.008, 0.08, 'cable_yellow')
lamp(m, (0.25, top + 0.4, -0.5), 0.06)
plate(m, b, (-0.25, top + 0.25, -0.37), (0, 0, 1), (0.46, 0.24), 'RTG')
m.export()

# ============================================================================================== battery bank
m = Model('space/battery', density=32, notes='battery bank cabinet: three modules, charge display (lamp node)')
b = m.body
top = skid(b, 1.4, 1.0)
CW, CH, CD = 1.2, 1.5, 0.7
cab = b.box((CW, CH, CD), at=(0, top + CH / 2, -0.05), zone='paint_slate', bevel=0.02)
front = b.side(cab, (0, 0, 1))
fz = -0.05 + CD / 2
for k in range(3):
    y = top + 0.22 + k * 0.36
    b.box((CW - 0.16, 0.3, 0.04), at=(0, y, fz + 0.02), zone='paint_grey', bevel=0.008)
    b.handle((-0.2, y, fz + 0.04), (0.2, y, fz + 0.04), 0.012, 0.04)
    for j in range(5):
        b.box((0.08, 0.04, 0.01), at=(-0.36 + j * 0.06, y + 0.08, fz + 0.045), zone='glow_green' if j < 4 - k else 'plastic_black')
    b.bolts([(sx * (CW / 2 - 0.12), y + sy * 0.1, fz + 0.045) for sx in (-1, 1) for sy in (-1, 1)], (0, 0, 1), 0.014)
    m.decal('text', at=(0.32, y - 0.06, fz + 0.042), normal=(0, 0, 1), size=(0.3, 0.16), text='C%d' % (k + 1), fg=0xd8ac5b)
# the display and grilles on top band
b.box((0.5, 0.2, 0.02), at=(-0.25, top + CH - 0.16, fz + 0.005), zone='display')
b.grille(0.4, 0.16, (0.32, top + CH - 0.16, fz + 0.006), slats=4)
for s in (-1, 1):
    b.grille(0.4, 0.5, (s * (CW / 2 + 0.006), top + 0.7, -0.05), rot=(0, s * PI / 2, 0), slats=8)
for k, zc in enumerate(('cable_red', 'cable_black', 'cable_red')):
    b.hose([(-0.3 + k * 0.2, top + CH + 0.01, -0.2), (-0.3 + k * 0.2, top + CH + 0.25, -0.3), (-0.5 + k * 0.1, top + CH + 0.1, -0.5)], 0.02, zc)
b.cyl(0.06, 0.06, at=(0, top + CH + 0.03, -0.2), zone='plastic_black', sides=8)
lamp(m, (0.45, top + CH, 0.1), 0.05)
m.decal('hazard', at=(0, top + 0.04, fz + 0.01), normal=(0, 0, 1), size=(CW - 0.1, 0.06))
m.export()

# ============================================================================================== water tank
m = Model('space/water_tank', density=30, notes='vertical water tank on legs, ladder, sight tube')
b = m.body
R, Y0, Y1 = 0.72, 0.45, 2.1
b.lathe([(0, Y0 - 0.1), (0.45, Y0 - 0.1), (R, Y0 + 0.08), (R, Y1 - 0.08), (0.5, Y1 + 0.12), (0.2, Y1 + 0.16), (0, Y1 + 0.16)], zone='paint_blue', sides=16,
        zones=['paint_blue', 'paint_blue', 'paint_blue', 'paint_blue', 'paint_blue', 'paint_blue'])
for y in (Y0 + 0.4, Y0 + 0.85, Y0 + 1.3):
    b.cyl(R + 0.01, 0.04, at=(0, y, 0), zone='steel_dark', sides=16, caps=(False, False))
m.rivet_line((-R, Y0 + 0.4, 0.01), (R, Y0 + 0.4, 0.01))
for k in range(4):
    a = PI / 4 + k * PI / 2
    x, z = math.cos(a) * (R - 0.1), math.sin(a) * (R - 0.1)
    b.square_tube((x, 0, z), (x, Y0 + 0.2, z), 0.07, zone='paint_dark')
    b.box((0.14, 0.02, 0.14), at=(x, 0.01, z), zone='steel_dark', bevel=0.004)
for k in range(4):
    a1, a2 = PI / 4 + k * PI / 2, PI / 4 + (k + 1) * PI / 2
    b.square_tube((math.cos(a1) * (R - 0.1), 0.15, math.sin(a1) * (R - 0.1)), (math.cos(a2) * (R - 0.1), 0.15, math.sin(a2) * (R - 0.1)), 0.04, zone='paint_dark')
# ladder on the front-right, a top hatch with handwheel, the sight tube, inlet and outlet with valves
LA = 0.35
lx, lz = math.sin(LA) * (R + 0.12), math.cos(LA) * (R + 0.12)
for s in (-1, 1):
    ox, oz = math.cos(LA) * 0.18 * s, -math.sin(LA) * 0.18 * s
    b.tube([(lx + ox, 0.0, lz + oz), (lx + ox, Y1 + 0.45, lz + oz)], 0.016, 'steel', 6)
for k in range(10):
    y = 0.25 + k * 0.2
    b.tube([(lx - math.cos(LA) * 0.18, y, lz + math.sin(LA) * 0.18), (lx + math.cos(LA) * 0.18, y, lz - math.sin(LA) * 0.18)], 0.012, 'steel', 6)
b.cyl(0.22, 0.08, at=(0, Y1 + 0.2, 0), zone='steel_dark', sides=12)
b.lathe([(0, 0), (0.12, 0), (0.12, 0.012), (0, 0.012)], at=(0, Y1 + 0.3, 0), zone='paint_red', sides=10)
b.cyl(0.012, 0.06, at=(0, Y1 + 0.26, 0), zone='steel', sides=6)
SX = -R - 0.08
b.tube([(SX, Y0 + 0.1, 0.2), (SX, Y1 - 0.1, 0.2)], 0.03, 'glass', 8)
b.tube([(SX, Y0 + 0.1, 0.2), (SX, Y0 + 1.1, 0.2)], 0.022, 'water', 8)
for y in (Y0 + 0.1, Y1 - 0.1):
    b.tube([(SX, y, 0.2), (-R + 0.03, y, 0.2)], 0.014, 'brass', 6)
for k in range(6):
    m.decal('text', at=(SX - 0.035, Y0 + 0.2 + k * 0.25, 0.2), normal=(-1, 0, 0), size=(0.12, 0.17), text='-', fg=0xe5dbc3)
pipe_run(b, [(0.2, 0.3, R - 0.05), (0.2, 0.3, R + 0.35)], 0.04, 'paint_blue')
b.cyl(0.07, 0.12, at=(0.2, 0.3, R + 0.15), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
m.decal('text', at=(0, Y0 + 0.62, R + 0.01), normal=(0, 0, 1), size=(0.7, 0.18), text='H2O', fg=0xe5dbc3)
m.decal('band', at=(0, Y0 + 0.85, R + 0.012), normal=(0, 0, 1), size=(1.0, 0.04), fg=0xbc913a)
m.export()
