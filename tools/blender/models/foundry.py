"""The Foundry (factory building 'foundry', 3 x 3 cells): two cupola furnaces and a crucible. Each furnace is a
riveted steel shell on four legs over a sand bed, firebrick showing at its tap hole, a bustle pipe of tuyeres round
its waist fed by the blower, a charging door up top and a stack with a spark arrestor ('smoke', 'smoke1'). A
charging platform of grating with rails and a ladder joins them; a monorail hoist runs between the stacks ('part2',
sliding along x). Before them the teeming ladle hangs in trunnions on a stand ('part0', tilting about x), worked by
the geared hand wheel at its side (the beast's work station, 'work'); it pours into ingot moulds on the casting bed
that leads to the chute ('out'). The blower on the right (scroll housing, motor, belt) spins its pulley ('part1',
about x). Ore and coal come in at the back hoppers ('in0', 'in1'). 'lamp' is the status lens.
"""
import math

from lib import Model, PI, TAU
from _factory import (pad, chute, intake, status_lamp, weld, weld_ring, gauge, hand_wheel, pipe, flange, ladder, rail,
                      gusset, stencil, deco, plate, work_station, AX, AZ)

MODELS = ['foundry']
m = Model('foundry', density=32, max_atlas=512, notes='foundry; part0 = ladle (rock x), part1 = blower pulley (spin x), part2 = hoist trolley (slide x)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_blue', 'paint_yellow': 'enamel_yellow', 'paint_red': 'enamel_orange'})
pad(b, 3, 3)
Y0 = 0.18
FZ = -0.5                       # furnace centres z
FXS = (-0.78, 0.62)             # furnace centres x
R = 0.44                        # shell radius
SH0, SH1 = 0.62, 2.3            # shell bottom / top
PLAT = 1.9                      # platform level

# ---- the sand bed under the furnaces and the casting bed in front
b.box((2.7, 0.06, 1.2), at=(0, Y0 + 0.03, FZ), zone='gravel', bevel=0.01)
for i, x in enumerate(FXS):
    # legs (H beams) with base plates and gussets, a bottom ring
    for k in range(4):
        a = TAU * k / 4 + PI / 4
        lx, lz = x + math.cos(a) * (R - 0.04), FZ + math.sin(a) * (R - 0.04)
        b.ibeam((lx, Y0 + 0.06, lz), (lx, SH0 + 0.02, lz), w=0.08, h=0.08, t=0.01, zone='paint_dark', up=(math.cos(a), 0, math.sin(a)))
        b.box((0.16, 0.02, 0.16), at=(lx, Y0 + 0.07, lz), zone='steel_dark', bevel=0.003)
        b.bolts([(lx + 0.05, Y0 + 0.08, lz + 0.05), (lx - 0.05, Y0 + 0.08, lz - 0.05)], (0, 1, 0), 0.016)
    b.cyl(R + 0.04, 0.06, at=(x, SH0, FZ), zone='steel_dark', sides=14)
    # the shell: a lathe with the drop-bottom doors below, riveted courses (girth bands), a cone to the stack
    b.lathe([(R * 0.7, SH0 - 0.06), (R, SH0 + 0.02), (R, SH1), (R * 0.62, SH1 + 0.22), (0.17, SH1 + 0.3), (0.17, SH1 + 0.32)],
            at=(x, 0, FZ), zone='sheet_rust', sides=16, zones=['steel_dark', 'sheet_rust', 'paint_dark', 'paint_dark', 'paint_dark'])
    for y in (0.95, 1.4, 1.85):
        b.cyl(R + 0.012, 0.035, at=(x, y, FZ), zone='steel_dark', sides=16)
    m.rivet_line((x - R * 0.7, 1.2, FZ + R * 0.71 + 0.005), (x + R * 0.7, 1.2, FZ + R * 0.71 + 0.005), 0.08)
    # the stack and its spark arrestor (a mesh cage), a rain cap
    b.cyl(0.15, 0.7, at=(x, SH1 + 0.66, FZ), zone='paint_dark', sides=10)
    b.cyl(0.16, 0.04, at=(x, SH1 + 0.36, FZ), zone='steel_dark', sides=10)
    b.cyl(0.22, 0.26, at=(x, SH1 + 1.12, FZ), zone='perf', sides=10, caps=(False, True))
    b.cyl(0.12, 0.04, at=(x, SH1 + 0.99, FZ), zone='soot', sides=10)
    m.anchor('smoke' if i == 0 else 'smoke1', (x, SH1 + 1.3, FZ))
    # the tap hole at the front: a firebrick breast, a clay plug glowing round its edge, a spout to the ladle
    b.box((0.36, 0.34, 0.12), at=(x, SH0 + 0.24, FZ + R - 0.02), zone='firebrick', bevel=0.02)
    b.cyl(0.07, 0.05, at=(x, SH0 + 0.22, FZ + R + 0.05), rot=AZ, zone='glow_orange', sides=8)
    b.cyl(0.04, 0.06, at=(x, SH0 + 0.22, FZ + R + 0.07), rot=AZ, zone='terracotta', sides=8)
    b.sweep([(-0.09, 0.06), (-0.09, 0.0), (0.09, 0.0), (0.09, 0.06), (0.07, 0.06), (0.07, 0.02), (-0.07, 0.02), (-0.07, 0.06)],
            [(x, SH0 + 0.14, FZ + R + 0.04), (x, SH0 + 0.06, FZ + R + 0.4)], zone='firebrick', caps=True)
    # the bustle pipe and four tuyeres (short elbows into the shell), a peep sight glowing
    ring = [(x + math.cos(TAU * k / 14) * (R + 0.16), 0.84, FZ + math.sin(TAU * k / 14) * (R + 0.16)) for k in range(14)]
    b.tube(ring, 0.06, zone='paint_dark', sides=8, closed=True, caps=False)
    for k in range(4):
        a = TAU * k / 4 + PI / 4
        cx, cz = x + math.cos(a) * (R + 0.16), FZ + math.sin(a) * (R + 0.16)
        b.tube([(cx, 0.84, cz), (cx, 0.74, cz), (x + math.cos(a) * R, 0.72, FZ + math.sin(a) * R)], 0.035, zone='paint_dark', sides=6, bend=0.03)
        b.cyl(0.03, 0.02, at=(cx, 0.9, cz), zone='glow_amber', sides=6)
    # charging door on the platform side, hinged, a glow at its edge
    a = PI / 2 * (1 if i == 0 else 1)
    b.box((0.36, 0.34, 0.05), at=(x, PLAT + 0.22, FZ + R + 0.0), zone='iron', bevel=0.01)
    b.box((0.28, 0.03, 0.02), at=(x, PLAT + 0.05, FZ + R + 0.02), zone='glow_orange')
    b.handle((x - 0.1, PLAT + 0.22, FZ + R + 0.025), (x + 0.1, PLAT + 0.22, FZ + R + 0.025), out=0.05)
    stencil(m, b, 'F%d' % (i + 1), (x, 1.62, FZ + R + 0.004), (0, 0, 1), size=(0.36, 0.22), scale=1)
    deco(m, b, 'hazard', (x, 1.42, FZ + R + 0.004), size=(0.6, 0.06))

# ---- the blast main: from the blower on the right along the back to each bustle pipe
BWX, BWZ = 1.18, -0.2
pipe(b, [(BWX - 0.15, 0.84, BWZ - 0.3), (BWX - 0.15, 0.84, -1.2), (FXS[0], 0.84, -1.2), (FXS[0], 0.84, FZ - R - 0.16)], r=0.07, zone='paint_dark')
pipe(b, [(FXS[1], 0.84, -1.2), (FXS[1], 0.84, FZ - R - 0.16)], r=0.06, zone='paint_dark')
# the blower: a scroll housing standing on a frame, its motor, the belt and the pulley (part1)
b.box((0.5, 0.1, 0.7), at=(BWX, Y0 + 0.05, BWZ), zone='paint_dark', bevel=0.01)
scroll = [(math.cos(TAU * k / 14) * (0.22 + 0.06 * k / 14), math.sin(TAU * k / 14) * (0.22 + 0.06 * k / 14)) for k in range(14)] + [(0.28, -0.08), (0.28, 0.0)]
b.prism(scroll, 0.22, at=(BWX - 0.05, 0.62, BWZ - 0.1), rot=(0, PI / 2, 0), zone='paint_olive', bevel=0.01)
b.box((0.24, 0.24, 0.28), at=(BWX - 0.05, 0.75, BWZ - 0.34), zone='paint_olive', bevel=0.01)   # outlet
b.cyl(0.1, 0.36, at=(BWX + 0.05, 0.36, BWZ + 0.24), rot=AX, zone='paint_olive', sides=10)       # motor
b.box((0.3, 0.04, 0.22), at=(BWX + 0.05, Y0 + 0.12, BWZ + 0.24), zone='steel_dark')
b.cyl(0.05, 0.05, at=(BWX + 0.25, 0.36, BWZ + 0.24), rot=AX, zone='steel', sides=8)
pul = m.part('part1', pivot=(BWX + 0.22, 0.62, BWZ - 0.1))
pw = pul.cyl(0.14, 0.05, at=(BWX + 0.22, 0.62, BWZ - 0.1), rot=AX, zone='steel_dark', sides=14)
for k in range(4):
    a = TAU * k / 4
    pul.box((0.012, 0.02, 0.2), at=(BWX + 0.25, 0.62 + math.sin(a) * 0.07, BWZ - 0.1 + math.cos(a) * 0.07), rot=(-a, 0, 0), zone='paint_red')
b.tube([(BWX + 0.25, 0.76, BWZ - 0.1), (BWX + 0.27, 0.41, BWZ + 0.24)], 0.012, zone='belt', sides=4)
b.tube([(BWX + 0.25, 0.48, BWZ - 0.1), (BWX + 0.27, 0.31, BWZ + 0.24)], 0.012, zone='belt', sides=4)
gauge(m, b, (BWX - 0.05, 0.92, BWZ - 0.34), normal=(0, 1, 0), r=0.05, needle=0.9)

# ---- the charging platform between and behind the furnaces: grating on beams, posts, rails, a ladder
PZ0, PZ1 = -1.38, FZ - 0.05
b.box((2.8, 0.04, PZ1 - PZ0), at=(-0.08, PLAT, (PZ0 + PZ1) / 2), zone='grate', bevel=0.004)
for z in (PZ0 + 0.05, PZ1 - 0.05):
    b.channel((-1.45, PLAT - 0.06, z), (1.3, PLAT - 0.06, z), 0.06, 0.1, zone='paint_yellow')
for x in (-1.4, 0.05, 1.25):
    b.square_tube((x, Y0 + 0.06, PZ0 + 0.06), (x, PLAT - 0.1, PZ0 + 0.06), 0.07, zone='paint_yellow', up=(1, 0, 0))
    b.box((0.14, 0.015, 0.14), at=(x, Y0 + 0.068, PZ0 + 0.06), zone='steel_dark')
    gusset(b, (x, PLAT - 0.11, PZ0 + 0.1), 0.14, rot=(0, -PI / 2, PI), zone='paint_yellow')
rail(b, [(-1.42, PLAT, PZ1 - 0.04), (-1.42, PLAT, PZ0 + 0.02), (1.28, PLAT, PZ0 + 0.02), (1.28, PLAT, PZ1 - 0.04)], h=0.9)
ladder(b, 1.42, -0.95, Y0, PLAT + 0.9, w=0.4, facing=(1, 0, 0), zone='paint_yellow')
# charge on the platform: a barrow of ore and a heap of coal
b.box((0.4, 0.2, 0.3), at=(-0.1, PLAT + 0.12, -1.05), zone='steel_dark', bevel=0.02)
b.box((0.36, 0.08, 0.26), at=(-0.1, PLAT + 0.22, -1.05), zone='ore', bevel=0.03)
b.lathe([(0.3, PLAT + 0.02), (0.18, PLAT + 0.16), (0, PLAT + 0.2)], at=(0.7, 0, -1.15), zone='coal', sides=7)

# ---- the monorail over the platform and its hoist trolley (part2, slides along x)
MY = 3.0
b.ibeam((-1.3, MY, -0.95), (1.2, MY, -0.95), w=0.1, h=0.14, t=0.012, zone='paint_yellow')
for x in (-1.4, 1.25):
    b.square_tube((x, PLAT, PZ0 + 0.06), (x, MY + 0.07, PZ0 + 0.06), 0.07, zone='paint_yellow', up=(1, 0, 0))
    b.square_tube((x, MY, PZ0 + 0.06), (x * 0.93, MY, -0.95), 0.06, zone='paint_yellow')
ho = m.part('part2', pivot=(0, MY - 0.1, -0.95))
for s in (-1, 1):
    ho.box((0.02, 0.16, 0.18), at=(0.0, MY - 0.02, -0.95 + s * 0.08), zone='paint_red', bevel=0.004)
    ho.cyl(0.035, 0.03, at=(-0.05, MY + 0.05, -0.95 + s * 0.06), rot=AZ, zone='steel', sides=8)
    ho.cyl(0.035, 0.03, at=(0.05, MY + 0.05, -0.95 + s * 0.06), rot=AZ, zone='steel', sides=8)
ho.box((0.2, 0.18, 0.16), at=(0, MY - 0.18, -0.95), zone='paint_red', bevel=0.02)
for k in range(8):
    ho.box((0.012, 0.05, 0.03), at=(0, MY - 0.3 - k * 0.05, -0.95), rot=(0, (k % 2) * PI / 2, 0), zone='steel_dark')
ho.tube([(0, MY - 0.7, -0.95), (0, MY - 0.76, -0.95), (0.04, MY - 0.76, -0.95)], 0.012, zone='steel', sides=4)

# ---- the ladle on its stand (part0 tilts about the trunnion axis x), the geared hand wheel, the casting bed
LX, LY, LZ = -0.08, 1.02, 0.42
for s in (-1, 1):
    b.prism([(-0.16, 0), (0.16, 0), (0.06, LY - Y0), (-0.06, LY - Y0)], 0.08, at=(LX + s * 0.52, Y0, LZ), rot=(0, PI / 2, 0), zone='paint_olive', bevel=0.01)
    b.box((0.18, 0.02, 0.42), at=(LX + s * 0.52, Y0 + 0.01, LZ), zone='steel_dark')
    b.bolts([(LX + s * 0.52, Y0 + 0.02, LZ + z) for z in (-0.16, 0.16)], (0, 1, 0), 0.02)
    b.cyl(0.08, 0.1, at=(LX + s * 0.52, LY, LZ), rot=AX, zone='steel_dark', sides=10)   # trunnion bearing
lad = m.part('part0', pivot=(LX, LY, LZ))
lad.lathe([(0, LY - 0.32), (0.26, LY - 0.3), (0.32, LY + 0.1), (0.34, LY + 0.14), (0.3, LY + 0.14), (0.27, LY + 0.06), (0, LY + 0.06)],
          at=(LX, 0, LZ), zone='paint_dark', sides=14, zones=['paint_dark', 'paint_dark', 'steel_dark', 'firebrick_soot', 'firebrick_soot', 'glow_orange'])
lad.cyl(0.345, 0.04, at=(LX, LY - 0.05, LZ), zone='steel_dark', sides=14)
for s in (-1, 1):
    lad.cyl(0.05, 0.18, at=(LX + s * 0.42, LY, LZ), rot=AX, zone='steel', sides=8)
lad.box((0.1, 0.06, 0.16), at=(LX, LY + 0.12, LZ + 0.34), zone='firebrick_soot', bevel=0.01)   # pouring lip
deco(m, lad, 'stencil', (LX, LY - 0.12, LZ + 0.31), (0, -0.15, 1), size=(0.36, 0.16), text='12T', fg=0xe8e2cc)
# the gear box and the hand wheel on the right trunnion (the work station faces it from the right)
b.box((0.16, 0.3, 0.3), at=(LX + 0.68, LY - 0.05, LZ), zone='paint_olive', bevel=0.02)
b.cyl(0.13, 0.04, at=(LX + 0.6, LY, LZ), rot=AX, zone='steel', sides=14)
hand_wheel(b, (LX + 0.76, LY - 0.08, LZ + 0.06), normal=(1, 0, 0), r=0.2, zone='paint_red', stem=0.1)
work_station(m, b, (1.18, 0.62), (1, 0), w=0.5, d=0.38, y=Y0)
# the casting bed: a cast-iron bed plate with a row of ingot moulds, two glowing fresh-poured
CZ = 1.02
b.box((1.5, 0.12, 0.44), at=(LX - 0.1, Y0 + 0.06, CZ), zone='iron', bevel=0.015)
for k in range(5):
    x = LX - 0.62 + k * 0.26
    mo = b.box((0.22, 0.1, 0.32), at=(x, Y0 + 0.17, CZ), zone='iron', bevel=0.012)
    b.inset(b.side(mo, (0, 1, 0)), 0.03, -0.05, zone='glow_orange' if k in (1, 2) else 'soot')
deco(m, b, 'hazard', (LX - 0.1, Y0 + 0.06, CZ + 0.221), size=(1.4, 0.08))
chute(m, b, 0.72, 0.42, 3.0)
# a flue dust bin and a slag pot at the left front, a gauge board
b.lathe([(0, Y0), (0.2, Y0), (0.26, Y0 + 0.36), (0.24, Y0 + 0.36), (0.18, Y0 + 0.04), (0, Y0 + 0.04)], at=(-1.15, 0, 0.95), zone='iron', sides=12)
b.lathe([(0.23, Y0 + 0.3), (0.1, Y0 + 0.34), (0, Y0 + 0.35)], at=(-1.15, 0, 0.95), zone='ash', sides=12)
b.box((0.06, 1.2, 0.06), at=(-1.3, Y0 + 0.6, 0.35), zone='paint_dark', bevel=0.006)
b.box((0.04, 0.46, 0.7), at=(-1.3, Y0 + 1.22, 0.35), zone='paint_olive', bevel=0.01)
for k, nd in enumerate((0.4, 1.2)):
    gauge(m, b, (-1.278, Y0 + 1.33 - k * 0.18, 0.35), normal=(1, 0, 0), r=0.05, needle=nd)
plate(m, b, 'STEEL', (-1.278, Y0 + 1.1, 0.35), (1, 0, 0), size=(0.68, 0.22))

# ---- the intakes at the back (ore left, coal right)
intake(m, b, -0.55, 0.8, 3.0, name='in0')
intake(m, b, 0.55, 0.8, 3.0, name='in1')
status_lamp(m, b, (1.25, MY + 0.2, PZ0 + 0.06), post=0.08)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.pad_dress(m, b, 3, 3, number='F1', ext=[(-1.32, 1.3), (-1.32, -1.3), (1.32, -1.3), (0.0, 1.32)])
D.gauge(m, b, D.hit(m, (FXS[0], 1.2, 3), D.FRONT), r=0.07, needle=2.5)
D.gauge(m, b, D.hit(m, (FXS[1], 1.2, 3), D.FRONT), r=0.07, needle=1.9)
D.jbox(m, b, D.hit(m, (-3, 1.0, -0.2), D.LEFT), zone='enamel_blue', drop=True)
D.lamps(m, b, D.hit(m, (-3, 1.35, -0.2), D.LEFT), ('green', 'amber', 'red'))
m.export()
