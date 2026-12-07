"""MERIDIAN's habitat pieces (origin at the footprint centre on the floor, +Z front; one tile = 2 m):

  space/pod           2 x 2 tiles: the crew's lander, set down in the first cave. A scorched white capsule on four
                      shock-absorbing legs with foot pads, a hatch with a fold-down ladder, windows, RCS quads, a dish
                      and whip antennas, stencils, a cargo pallet of crates and an O2 bottle rack at its side.
                      Anchors: 'door' (the foot of the ladder).
  space/bunk          quarters: a double bunk (square-tube frame, mattresses, blankets, pillows, ladder), a locker,
                      a reading lamp.
  space/mess_table    mess: a steel table with meal trays and mugs, two benches, a water dispenser.
  space/lab_bench     lab: a workbench with a microscope, a sample rack of vials, a terminal, drawers.
  space/med_bed       medbay: a bed with a mattress and pillow, an IV stand, a monitor arm, a medkit.
  space/storage_rack  cargo: a two-bay shelving unit with crates, drums and a strapped bundle.
  space/fabricator    workshop: a print-chamber cabinet with a gantry head, hoppers and a screen.
"""
import math

from lib import Model, PI, TAU
from _space import skid, control_box, pipe_run, plate, nugget, _h  # noqa: F401

MODELS = ['space/pod', 'space/bunk', 'space/mess_table', 'space/lab_bench', 'space/med_bed', 'space/storage_rack', 'space/fabricator']


def crate(b, at, size, zone='plastic_grey', lid='paint_dark', rot=0.0):
    x, y, z = at
    w, h, d = size
    with b.at((x, y, z), (0, rot, 0)):
        b.box((w, h, d), at=(0, h / 2, 0), zone=zone, bevel=0.012)
        b.box((w + 0.012, 0.03, d + 0.012), at=(0, h - 0.015, 0), zone=lid, bevel=0.004)
        b.box((w + 0.012, 0.03, d + 0.012), at=(0, 0.03, 0), zone=lid, bevel=0.004)
        for s in (-1, 1):
            b.handle((s * (w / 2 + 0.002), h * 0.55, -0.06), (s * (w / 2 + 0.002), h * 0.55, 0.06), 0.008, 0.025, normal=(s, 0, 0))


# ============================================================================================== the lander
m = Model('space/pod', density=26, notes='crew lander: capsule on legs, hatch + ladder, crates, O2 rack (anchor door)')
b = m.body
CY0 = 0.9                       # capsule bottom
# the capsule: heat-shield base, conical body, docking collar
prof = [(0, CY0 - 0.05), (1.1, CY0 - 0.05), (1.32, CY0 + 0.1), (1.32, CY0 + 0.25), (1.24, CY0 + 0.3), (0.95, CY0 + 1.6), (0.6, CY0 + 2.05),
        (0.6, CY0 + 2.2), (0.5, CY0 + 2.25), (0.5, CY0 + 2.35), (0, CY0 + 2.35)]
b.lathe(prof, zone='hull_white', sides=16,
        zones=['rust', 'rust', 'steel_dark', 'steel_dark', 'hull_white', 'hull_white', 'steel_dark', 'steel', 'steel', 'steel'])
m.decal('band', at=(0, CY0 + 0.55, 1.2), normal=(0, 0.2, 0.98), size=(1.4, 0.08), fg=0xbc913a)
m.decal('text', at=(0.0, CY0 + 1.2, 1.03), normal=(0, 0.25, 0.97), size=(1.2, 0.22), text='UNAA', fg=0x2c3a4c)
m.decal('text', at=(-1.05, CY0 + 0.9, 0.0), normal=(-0.97, 0.25, 0), up=(0, 1, 0), size=(1.3, 0.22), text='MERIDIAN', fg=0x2c3a4c)
m.decal('text', at=(0.97, CY0 + 0.9, -0.4), normal=(0.9, 0.25, -0.36), size=(0.8, 0.22), text='LDR-1', fg=0x2c3a4c)
# scorch streaks up from the heat shield (painted as soot bands on the lower hull)
for k in range(6):
    a = k * TAU / 6 + 0.3
    b.box((0.18, 0.5, 0.01), at=(math.sin(a) * 1.18, CY0 + 0.52, math.cos(a) * 1.18), rot=(0, a, 0), zone='firebrick_soot')
# windows: three portholes round the upper body
for k, a in enumerate((-0.5, 0.0, 2.6)):
    x, z = math.sin(a) * 0.9, math.cos(a) * 0.9
    with b.at((x, CY0 + 1.55, z), (0, a, 0)):
        b.cyl(0.17, 0.06, at=(0, 0, 0.06), rot=(PI / 2 - 0.28, 0, 0), zone='steel_dark', sides=10)
        b.cyl(0.12, 0.07, at=(0, 0, 0.07), rot=(PI / 2 - 0.28, 0, 0), zone='glass_dark', sides=10)
# the hatch on the front with its frame, handle and the ladder down to the floor
with b.at((0, CY0 + 0.75, 1.2), (-0.17, 0, 0)):
    b.box((0.7, 0.9, 0.08), at=(0, 0, 0.0), zone='hull_slate', bevel=0.02)
    b.box((0.6, 0.8, 0.05), at=(0, 0, 0.03), zone='paint_grey', bevel=0.015)
    b.handle((0.2, -0.1, 0.06), (0.2, 0.15, 0.06), 0.014, 0.04)
    b.bolts([(sx * 0.3, sy * 0.4, 0.045) for sx in (-1, 1) for sy in (-1, 0, 1)], (0, 0, 1), 0.016)
    b.led((-0.22, 0.32, 0.06), 0.02, 'green')
for s in (-1, 1):
    b.tube([(s * 0.22, 0.0, 1.75), (s * 0.22, CY0 + 0.35, 1.32)], 0.02, 'steel', 6)
for k in range(5):
    t = (k + 0.5) / 5
    b.tube([(-0.22, t * (CY0 + 0.35), 1.75 - t * 0.43), (0.22, t * (CY0 + 0.35), 1.75 - t * 0.43)], 0.015, 'steel', 6)
m.anchor('door', (0, 0, 1.85))
# four legs: an upper strut and shock absorber to a hinged foot pad, a cross brace
for k in range(4):
    a = PI / 4 + k * PI / 2
    hx, hz = math.sin(a) * 1.15, math.cos(a) * 1.15
    fx, fz = math.sin(a) * 1.75, math.cos(a) * 1.75
    b.tube([(hx, CY0 + 0.3, hz), (fx, 0.18, fz)], 0.05, 'steel', 8)
    b.tube([(hx * 0.95, CY0 + 0.1, hz * 0.95), (fx * 0.97, 0.45, fz * 0.97)], 0.035, 'chrome', 8)
    mx, my, mz = (hx * 0.95 + fx * 0.97) / 2, (CY0 + 0.1 + 0.45) / 2, (hz * 0.95 + fz * 0.97) / 2
    b.tube([(mx + (hx - fx) * 0.12, my + 0.12, mz + (hz - fz) * 0.12), (mx - (hx - fx) * 0.08, my - 0.08, mz - (hz - fz) * 0.08)], 0.06, 'paint_dark', 8)
    b.lathe([(0, 0.0), (0.26, 0.0), (0.28, 0.04), (0.18, 0.1), (0.05, 0.14), (0, 0.14)], at=(fx, 0, fz), zone='steel_dark', sides=10)
    b.tube([(hx * 0.7, CY0 - 0.02, hz * 0.7), ((hx + fx) / 2, 0.55, (hz + fz) / 2)], 0.025, 'steel_dark', 6)
# RCS quads on the shoulders and the antennas on top
for k in range(4):
    a = k * PI / 2
    x, z = math.sin(a) * 1.08, math.cos(a) * 1.08
    with b.at((x, CY0 + 0.75, z), (0, a, 0)):
        b.box((0.2, 0.2, 0.12), at=(0, 0, 0.06), zone='hull_slate', bevel=0.012)
        for dx, dy in ((-0.1, 0), (0.1, 0), (0, 0.1)):
            b.lathe([(0.02, 0), (0.035, -0.06), (0.04, -0.07), (0, -0.07)], at=(dx * 1.3, dy * 1.3, 0.1), rot=(0, 0, PI / 2 if dx else 0), zone='steel_dark', sides=6)
b.tube([(0.25, CY0 + 2.35, 0.0), (0.25, CY0 + 3.05, 0.0)], 0.012, 'steel', 5)
b.cyl(0.02, 0.04, at=(0.25, CY0 + 3.06, 0.0), zone='glow_red', sides=6)
b.tube([(-0.2, CY0 + 2.35, 0.1), (-0.45, CY0 + 2.75, 0.2)], 0.02, 'steel', 6)
b.lathe([(0.0, 0.0), (0.28, 0.1), (0.3, 0.12), (0.27, 0.12), (0.0, 0.03)], at=(-0.45, CY0 + 2.72, 0.2), rot=(0.5, 0, 0.4), zone='paint_white', sides=12)
# the cargo pallet and O2 bottle rack at its side
b.box((1.1, 0.12, 0.9), at=(-1.4, 0.06, 1.2), zone='wood', bevel=0.01)
crate(b, (-1.65, 0.12, 1.2), (0.5, 0.42, 0.7), 'plastic_grey')
crate(b, (-1.12, 0.12, 1.25), (0.45, 0.36, 0.55), 'paint_olive', rot=0.2)
crate(b, (-1.4, 0.54, 1.2), (0.4, 0.3, 0.5), 'plastic_orange', rot=-0.1)
b.cable((-1.95, 0.5, 0.85), (-0.9, 0.5, 0.85), 0.012, 0.05, 'cable_yellow')
for k in range(4):
    x = 1.2 + k * 0.2
    b.lathe([(0, 0), (0.08, 0), (0.09, 0.05), (0.09, 0.85), (0.05, 0.95), (0.02, 1.0), (0, 1.0)], at=(x, 0, 1.3), zone='paint_white', sides=10)
    b.cyl(0.092, 0.06, at=(x, 0.8, 1.3), zone='paint_green', sides=10)
    b.cyl(0.025, 0.06, at=(x, 1.02, 1.3), zone='brass', sides=6)
b.square_tube((1.08, 0.5, 1.42), (1.92, 0.5, 1.42), 0.03, zone='paint_dark')
b.square_tube((1.08, 0.5, 1.18), (1.92, 0.5, 1.18), 0.03, zone='paint_dark')
for x in (1.08, 1.92):
    b.square_tube((x, 0.0, 1.42), (x, 0.7, 1.42), 0.03, zone='paint_dark')
m.export()


# ============================================================================================== bunk
m = Model('space/bunk', density=36, notes='quarters: double bunk, locker, reading lamp')
b = m.body
BW, BL = 0.9, 1.95
BX = -0.45
for sx in (-1, 1):
    for sz in (-1, 1):
        b.square_tube((BX + sx * BW / 2, 0, sz * BL / 2), (BX + sx * BW / 2, 1.75, sz * BL / 2), 0.045, zone='paint_slate')
for y in (0.32, 1.22):
    b.frame([(BX - BW / 2, y, -BL / 2), (BX + BW / 2, y, -BL / 2), (BX + BW / 2, y, BL / 2), (BX - BW / 2, y, BL / 2)], s=0.04, zone='paint_slate', up=(0, 1, 0))
    b.box((BW - 0.06, 0.03, BL - 0.06), at=(BX, y + 0.02, 0), zone='perf')
    b.box((BW - 0.1, 0.14, BL - 0.1), at=(BX, y + 0.1, 0), zone='mattress', bevel=0.03)
    b.box((BW - 0.08, 0.06, BL * 0.55), at=(BX, y + 0.19, 0.3), zone='fabric_blue', bevel=0.025)
    b.box((0.5, 0.08, 0.3), at=(BX, y + 0.21, -BL / 2 + 0.25), zone='linen', bevel=0.03)
b.frame([(BX + BW / 2, 1.22, -BL / 2), (BX + BW / 2, 1.55, -BL / 2), (BX + BW / 2, 1.55, BL / 2), (BX + BW / 2, 1.22, BL / 2)], s=0.03, zone='paint_slate', closed=False, up=(1, 0, 0))
for k in range(4):
    b.tube([(BX + BW / 2 + 0.01, 0.15 + k * 0.28, 0.7), (BX + BW / 2 + 0.01, 0.15 + k * 0.28, 0.95)], 0.014, 'steel', 6)
# locker against the right side, door with louvres and a name tape, a reading lamp clamped on the upper bunk
LX = 0.55
lk = b.box((0.55, 1.9, 0.55), at=(LX, 0.95, -0.6), zone='paint_grey', bevel=0.012)
b.grille(0.3, 0.2, (LX, 1.6, -0.32), slats=5)
b.grille(0.3, 0.2, (LX, 0.3, -0.32), slats=5)
b.handle((LX + 0.18, 0.9, -0.32), (LX + 0.18, 1.1, -0.32), 0.01, 0.03)
b.box((0.3, 0.06, 0.01), at=(LX, 1.35, -0.322), zone='paper')
b.box((0.55, 0.5, 0.45), at=(LX, 0.25, 0.4), zone='paint_slate', bevel=0.012)
b.box((0.5, 0.02, 0.4), at=(LX, 0.51, 0.4), zone='wood', bevel=0.004)
b.lathe([(0, 0), (0.05, 0), (0.04, 0.1), (0, 0.1)], at=(LX + 0.1, 0.52, 0.5), zone='plastic_red', sides=8)
b.box((0.16, 0.03, 0.22), at=(LX - 0.1, 0.535, 0.35), zone='paper')
with b.at((BX - BW / 2 + 0.05, 1.45, -0.6)):
    b.tube([(0, 0, 0), (0.12, 0.2, 0), (0.25, 0.22, 0.0)], 0.01, 'steel', 6)
    b.lathe([(0, 0.0), (0.06, -0.06), (0.065, -0.07), (0, -0.02)], at=(0.25, 0.22, 0), zone='paint_dark', sides=8)
    b.cyl(0.03, 0.01, at=(0.25, 0.16, 0), zone='glow_warm', sides=8)
m.export()

# ============================================================================================== mess table
m = Model('space/mess_table', density=36, notes='mess: table with trays and mugs, two benches, water dispenser')
b = m.body
TH = 0.76
b.box((1.5, 0.05, 0.8), at=(0, TH, 0), zone='steel', bevel=0.008)
b.box((1.4, 0.08, 0.7), at=(0, TH - 0.06, 0), zone='paint_dark', bevel=0.004)
for sx in (-1, 1):
    b.square_tube((sx * 0.55, 0, 0), (sx * 0.55, TH - 0.08, 0), 0.07, zone='paint_dark')
    b.box((0.08, 0.03, 0.7), at=(sx * 0.55, 0.015, 0), zone='paint_dark', bevel=0.005)
for sz in (-1, 1):
    b.box((1.4, 0.05, 0.3), at=(0, 0.45, sz * 0.62), zone='vinyl_seat', bevel=0.012)
    for sx in (-1, 1):
        b.square_tube((sx * 0.55, 0, sz * 0.62), (sx * 0.55, 0.43, sz * 0.62), 0.04, zone='paint_dark')
    for k in range(2):
        x = -0.35 + k * 0.7
        b.box((0.38, 0.03, 0.28), at=(x, TH + 0.04, sz * 0.2), zone='steel', bevel=0.006)
        b.box((0.14, 0.02, 0.1), at=(x - 0.08, TH + 0.06, sz * 0.2 - 0.04), zone='soil')
        b.box((0.12, 0.02, 0.1), at=(x + 0.1, TH + 0.06, sz * 0.2 - 0.04), zone='leaf')
        b.box((0.24, 0.025, 0.08), at=(x, TH + 0.065, sz * 0.2 + 0.07), zone='paint_yellow')
        b.lathe([(0, 0), (0.035, 0), (0.04, 0.09), (0, 0.09)], at=(x + 0.25, TH + 0.025, sz * 0.25), zone='plastic_white', sides=8)
# the water dispenser at the end: a body with a bottle, taps and a drip tray
b.box((0.3, 1.0, 0.3), at=(0.95, 0.5, -0.6), zone='plastic_white', bevel=0.02)
b.lathe([(0, 1.0), (0.12, 1.0), (0.13, 1.08), (0.13, 1.35), (0.06, 1.42), (0.03, 1.45), (0, 1.45)], at=(0.95, 0, -0.6), zone='water', sides=10)
for s in (-1, 1):
    b.box((0.04, 0.06, 0.05), at=(0.95 + s * 0.06, 0.78, -0.43), zone='paint_blue' if s < 0 else 'paint_red')
b.box((0.24, 0.03, 0.1), at=(0.95, 0.62, -0.42), zone='grate')
m.export()

# ============================================================================================== lab bench
m = Model('space/lab_bench', density=36, notes='lab: bench, microscope, vials rack, terminal, drawers')
b = m.body
TH = 0.9
b.box((1.7, 0.05, 0.75), at=(0, TH, -0.3), zone='epoxy', bevel=0.008)
b.box((0.5, TH - 0.03, 0.7), at=(-0.55, (TH - 0.03) / 2, -0.3), zone='paint_white', bevel=0.012)
for k in range(3):
    y = 0.15 + k * 0.27
    b.box((0.44, 0.22, 0.02), at=(-0.55, y, 0.055), zone='paint_white', bevel=0.004)
    b.handle((-0.65, y + 0.05, 0.065), (-0.45, y + 0.05, 0.065), 0.008, 0.02)
for sx in (0.3, 0.8):
    b.square_tube((sx, 0, -0.62), (sx, TH - 0.03, -0.62), 0.05, zone='paint_dark')
    b.square_tube((sx, 0, 0.02), (sx, TH - 0.03, 0.02), 0.05, zone='paint_dark')
b.box((0.5, 0.03, 0.6), at=(0.55, 0.22, -0.3), zone='steel_dark', bevel=0.004)
# microscope
MX = 0.0
b.box((0.18, 0.04, 0.22), at=(MX, TH + 0.045, -0.2), zone='paint_white', bevel=0.008)
b.box((0.05, 0.28, 0.05), at=(MX, TH + 0.2, -0.28), zone='paint_white', bevel=0.006)
b.box((0.12, 0.012, 0.12), at=(MX, TH + 0.14, -0.18), zone='steel_dark')
b.cyl(0.03, 0.18, at=(MX, TH + 0.3, -0.2), rot=(0.5, 0, 0), zone='steel_dark', sides=8)
b.cyl(0.018, 0.1, at=(MX, TH + 0.42, -0.27), rot=(0.5, 0, 0), zone='plastic_black', sides=8)
b.knob((MX + 0.04, TH + 0.2, -0.28), 0.025, 0.02, (1, 0, 0))
# sample rack with vials of coloured fluids
b.box((0.4, 0.05, 0.12), at=(0.5, TH + 0.05, -0.5), zone='plastic_white', bevel=0.006)
for k in range(6):
    z = 'fluid_green' if k % 3 == 0 else 'fluid_amber' if k % 3 == 1 else 'fluid_teal'
    b.cyl(0.018, 0.14, at=(0.35 + k * 0.06, TH + 0.12, -0.5), zone='glass', sides=6)
    b.cyl(0.015, 0.08, at=(0.35 + k * 0.06, TH + 0.08, -0.5), zone=z, sides=6)
# a flask and a terminal
b.lathe([(0, 0), (0.07, 0), (0.07, 0.01), (0.025, 0.12), (0.025, 0.18), (0, 0.18)], at=(0.25, TH + 0.025, -0.15), zone='glass', sides=10)
b.lathe([(0, 0), (0.06, 0), (0.06, 0.01), (0.03, 0.07), (0, 0.07)], at=(0.25, TH + 0.03, -0.15), zone='fluid_green', sides=10)
with b.at((-0.5, TH + 0.025, -0.5), (0, 0.3, 0)):
    b.box((0.2, 0.02, 0.15), at=(0, 0.01, 0), zone='paint_dark')
    b.box((0.04, 0.2, 0.04), at=(0, 0.12, -0.03), zone='paint_dark')
    b.box((0.44, 0.3, 0.04), at=(0, 0.36, 0), zone='plastic_black', bevel=0.008)
    b.box((0.4, 0.26, 0.01), at=(0, 0.36, 0.022), zone='display')
b.box((0.4, 0.02, 0.14), at=(-0.45, TH + 0.035, -0.15), zone='plastic_beige', bevel=0.004)
m.export()

# ============================================================================================== med bed
m = Model('space/med_bed', density=36, notes='medbay: bed, IV stand, monitor arm, medkit')
b = m.body
BY = 0.62
b.box((0.85, 0.08, 1.95), at=(-0.2, BY, 0), zone='paint_white', bevel=0.012)
for sx in (-1, 1):
    for sz in (-1, 1):
        b.square_tube((-0.2 + sx * 0.36, 0.1, sz * 0.85), (-0.2 + sx * 0.36, BY - 0.04, sz * 0.85), 0.04, zone='steel')
        b.caster((-0.2 + sx * 0.36, 0, sz * 0.85), 0.04)
b.box((0.8, 0.12, 1.85), at=(-0.2, BY + 0.1, 0.02), zone='mattress', bevel=0.03)
b.box((0.5, 0.08, 0.3), at=(-0.2, BY + 0.2, -0.72), zone='linen', bevel=0.03)
b.box((0.82, 0.05, 0.9), at=(-0.2, BY + 0.18, 0.4), zone='fabric_teal', bevel=0.02)
for s in (-1, 1):
    b.frame([(-0.2 + s * 0.43, BY + 0.05, -0.4), (-0.2 + s * 0.43, BY + 0.32, -0.4), (-0.2 + s * 0.43, BY + 0.32, 0.4), (-0.2 + s * 0.43, BY + 0.05, 0.4)], s=0.025, zone='steel', closed=False, up=(1, 0, 0))
# IV stand
IX = 0.55
b.cyl(0.02, 1.8, at=(IX, 0.95, -0.5), zone='chrome', sides=6)
for k in range(5):
    a = k * TAU / 5
    b.tube([(IX, 0.1, -0.5), (IX + math.cos(a) * 0.22, 0.04, -0.5 + math.sin(a) * 0.22)], 0.012, 'chrome', 5)
b.tube([(IX - 0.15, 1.82, -0.5), (IX + 0.15, 1.82, -0.5)], 0.01, 'chrome', 5)
b.box((0.1, 0.16, 0.04), at=(IX + 0.12, 1.68, -0.5), zone='water', bevel=0.02)
b.cable((IX + 0.12, 1.6, -0.5), (-0.1, BY + 0.25, -0.3), 0.005, 0.3, 'cable_black')
# monitor arm with a live display
b.cyl(0.04, 1.4, at=(0.55, 0.7, 0.4), zone='paint_white', sides=8)
b.tube([(0.55, 1.4, 0.4), (0.3, 1.5, 0.25)], 0.025, 'paint_white', 6)
with b.at((0.25, 1.5, 0.2), (0, -0.6, 0)):
    b.box((0.36, 0.26, 0.05), at=(0, 0, 0), zone='plastic_white', bevel=0.012)
    b.box((0.3, 0.2, 0.01), at=(0, 0.0, 0.03), zone='display')
b.box((0.36, 0.22, 0.2), at=(0.55, 0.11, 0.65), zone='plastic_white', bevel=0.02)
b.box((0.14, 0.04, 0.01), at=(0.55, 0.13, 0.755), zone='plastic_red')
b.box((0.04, 0.14, 0.01), at=(0.55, 0.13, 0.756), zone='plastic_red')
m.export()

# ============================================================================================== storage rack
m = Model('space/storage_rack', density=32, notes='cargo: shelving with crates, drums, strapped bundle')
b = m.body
RW, RD = 1.8, 0.7
for sx in (-1, 0, 1):
    for sz in (-1, 1):
        b.angle((sx * RW / 2 - (0.02 if sx > 0 else 0), 0, sz * RD / 2), (sx * RW / 2, 2.0, sz * RD / 2), 0.05, zone='paint_orange', up=(0, 0, 1))
for y in (0.15, 0.85, 1.55):
    for s in (-1, 1):
        b.box((RW, 0.06, 0.05), at=(0, y, s * RD / 2), zone='paint_orange', bevel=0.004)
    b.box((RW - 0.04, 0.02, RD - 0.02), at=(0, y + 0.035, 0), zone='grate')
crate(b, (-0.5, 0.19, 0.0), (0.6, 0.45, 0.5), 'plastic_grey')
crate(b, (0.4, 0.19, 0.05), (0.5, 0.36, 0.45), 'paint_olive', rot=0.12)
for k in range(2):
    b.lathe([(0, 0), (0.2, 0), (0.21, 0.03), (0.21, 0.5), (0.2, 0.53), (0, 0.53)], at=(-0.55 + k * 0.45, 0.89, 0), zone='paint_blue' if k else 'paint_red', sides=12)
    for y in (0.17, 0.36):
        b.cyl(0.215, 0.03, at=(-0.55 + k * 0.45, 0.89 + y, 0), zone='steel_dark', sides=12, caps=(False, False))
crate(b, (0.55, 0.89, 0.0), (0.45, 0.3, 0.45), 'plastic_orange')
b.box((1.1, 0.25, 0.45), at=(-0.25, 1.72, 0), zone='insulation', bevel=0.03)
for x in (-0.6, 0.1):
    b.box((0.04, 0.27, 0.47), at=(x, 1.72, 0), zone='fabric_ochre')
crate(b, (0.6, 1.59, 0.0), (0.4, 0.28, 0.4), 'plastic_grey')
m.decal('text', at=(0, 0.17, RD / 2 + 0.03), normal=(0, 0, 1), size=(0.6, 0.17), text='BAY A', fg=0x13161c)
m.export()

# ============================================================================================== fabricator
m = Model('space/fabricator', density=34, notes='workshop: print cabinet, gantry head, hoppers, screen')
b = m.body
top = skid(b, 1.5, 1.2)
cab = b.box((1.3, 1.3, 1.0), at=(0, top + 0.65, -0.05), zone='paint_slate', bevel=0.02)
# the print chamber window and the part on the bed inside (seen through glass), the gantry head
b.box((0.9, 0.6, 0.02), at=(-0.1, top + 0.8, 0.46), zone='glass_dark')
b.frame([(-0.57, top + 0.48, 0.47), (0.37, top + 0.48, 0.47), (0.37, top + 1.12, 0.47), (-0.57, top + 1.12, 0.47)], s=0.04, zone='steel_dark')
b.box((0.8, 0.03, 0.6), at=(-0.1, top + 0.55, 0.1), zone='steel', bevel=0.004)
b.box((0.3, 0.16, 0.25), at=(-0.15, top + 0.65, 0.1), zone='glow_amber', bevel=0.01)
b.box((0.8, 0.04, 0.04), at=(-0.1, top + 1.02, 0.2), zone='steel_dark')
b.box((0.1, 0.1, 0.1), at=(0.05, top + 0.96, 0.2), zone='paint_yellow', bevel=0.008)
# material hoppers on top (ore, carbon) and a feed tube
for k, (x, z) in enumerate(((-0.35, -0.3), (0.2, -0.3))):
    b.lathe([(0.06, top + 1.3), (0.24, top + 1.62), (0.25, top + 1.66), (0.0, top + 1.66)], at=(x, 0, z), zone='steel', sides=4, phase=PI / 4)
    for j in range(3):
        nugget(b, (x + (j - 1) * 0.08, top + 1.64, z), 0.06, 500 + k * 3 + j, 'ore_iron' if k == 0 else 'coal_shine', 0.6, 5)
# side panel: the screen, keys, a status strip; an exhaust grille at the back
b.box((0.04, 0.4, 0.5), at=(0.66, top + 0.95, 0.1), zone='plastic_black', bevel=0.008)
b.box((0.01, 0.3, 0.4), at=(0.685, top + 0.97, 0.1), zone='display')
for k in range(4):
    b.knob((0.68, top + 0.6, -0.15 + k * 0.1), 0.02, 0.02, (1, 0, 0))
b.grille(0.6, 0.3, (0, top + 0.8, -0.556), rot=(0, PI, 0), slats=6)
m.decal('hazard', at=(-0.1, top + 0.4, 0.455), normal=(0, 0, 1), size=(1.1, 0.06))
plate(m, b, (0.48, top + 1.2, 0.455), (0, 0, 1), (0.44, 0.24), 'FAB')
m.export()
