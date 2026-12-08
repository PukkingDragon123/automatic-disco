"""The Splice Lab scene pieces (src/scenes: the breeding and implant scenes; not factory buildings).

bio_incubator  the incubation tank: a riveted plinth drum (drain wheel, gauges, maker's plate, a coolant pipe up a
               post), a glass cylinder in two steel bands ('glass', lifts at the birth), four square-tube posts to a
               top ring, the domed lid ('lid') with three hose ports and a status beacon. 'core' is the tank's middle,
               'floor' the grate the newborn lands on, 'port0..2' the hose ports on the lid.
bio_cradle     a parent cradle: a steel skid on feet, a padded vinyl bed, two C-clamp jaws ('jaw0' at -z, 'jaw1' at
               +z, hinged along x at the skid: open they lean out, shut they hug the beast) driven by hydraulic rams,
               a back post with a junction box and the hose port 'port'. 'beast' is where the beast stands.
bio_gantry     the overhead gantry rail: a 12 m I-beam on ceiling hangers, a festoon cable track, drop ports
               'port0..7' (where the lab's hoses hang from), a hazard band along its web.
bio_arm        a gantry robot arm, hung from its trolley (the body: the game slides it along x on the rail): a turret ('turret',
               turns about y), the upper arm ('upper', pitch at the shoulder), the forearm ('fore', pitch at the elbow)
               and the tool head ('head', pitch at the wrist): a needle cluster, a welding torch and a three-finger
               claw, cables lashed along the arm with wire and tape. 'tip' is the tool point, in the head.
bio_console    the lever pedestal: a sloped desk on a welded column (gauges, toggle row, lamps, a stencilled
               SPLICE), and the big pull lever ('lever', pitch about x at its boss).
"""
import math
import random

from lib import Model, PI, TAU
from _factory import deco, gauge, plate, weld_ring, gusset, stencil, hand_wheel, status_lamp, flange, AX, AZ
from _bio import vial, strap, chain

MODELS = ['bio_incubator', 'bio_cradle', 'bio_gantry', 'bio_arm', 'bio_console']
rnd = random.Random(7)

# ================================================================================================= the incubator
m = Model('bio_incubator', density=32, notes='incubation tank; glass lifts, lid; core / floor / port0..2')
b = m.body
R0, YB, YG, YT = 0.95, 0.46, 0.5, 2.52      # plinth radius, plinth top, glass bottom, glass top
b.cyl(R0, YB, at=(0, YB / 2, 0), zone='paint_slate', sides=12, bevel=0.01)
b.cyl(R0 + 0.03, 0.06, at=(0, 0.03, 0), zone='steel_dark', sides=12)
b.cyl(R0 + 0.02, 0.05, at=(0, YB - 0.02, 0), zone='steel', sides=12)
for k in range(12):
    a = TAU * (k + 0.5) / 12
    b.bolt((math.cos(a) * (R0 - 0.06), YB + 0.005, math.sin(a) * (R0 - 0.06)), (0, 1, 0), 0.016)
    b.bolt((math.cos(a) * (R0 + 0.01), 0.24, math.sin(a) * (R0 + 0.01)), (math.cos(a), 0, math.sin(a)), 0.014)
for k in range(4):
    a = TAU * k / 4 + PI / 4
    b.box((0.2, 0.05, 0.2), at=(math.cos(a) * (R0 - 0.05), 0.025, math.sin(a) * (R0 - 0.05)), rot=(0, -a, 0), zone='rubber', bevel=0.01)
deco(m, b, 'hazard', (0, 0.12, R0 + 0.005), (0, 0, 1), size=(0.7, 0.08))
plate(m, b, 'INCUBATOR', (-0.42, 0.3, R0 - 0.08), (math.sin(-0.45), 0, math.cos(-0.45)), size=(0.34, 0.11))
gauge(m, b, (0.38, 0.3, R0 - 0.06), normal=(math.sin(0.4), 0, math.cos(0.4)), r=0.06, needle=1.1)
gauge(m, b, (0.58, 0.32, R0 - 0.24), normal=(math.sin(0.65), 0, math.cos(0.65)), r=0.045, needle=-0.4)
hand_wheel(b, (-R0 - 0.02, 0.22, 0.25), normal=(-1, 0, 0), r=0.09, stem=0.06)
b.cyl(0.05, 0.16, at=(-R0 - 0.06, 0.22, 0.25), rot=AX, zone='brass', sides=8)
b.box((1.2, 0.012, 1.2), at=(0, YG - 0.02, 0), zone='grate')
b.cyl(0.74, 0.04, at=(0, YG - 0.02, 0), zone='steel_dark', sides=16)
# the four posts, braced, to the top ring
for k in range(4):
    a = TAU * k / 4 + PI / 4
    x, z = math.cos(a) * 0.84, math.sin(a) * 0.84
    b.square_tube((x, YB, z), (x, YT + 0.12, z), 0.07, zone='paint_slate', bevel=0.006)
    b.box((0.14, 0.014, 0.14), at=(x, YB + 0.007, z), zone='steel_dark', bevel=0.003)
    b.bolts([(x + dx, YB + 0.015, z + dz) for dx in (-0.045, 0.045) for dz in (-0.045, 0.045)], (0, 1, 0), 0.012)
    weld_ring(b, (x, YT + 0.1, z), 0.045, r=0.006)
b.tube([(math.cos(TAU * k / 16) * 0.84, YT + 0.14, math.sin(TAU * k / 16) * 0.84) for k in range(16)], 0.045, zone='steel', sides=6, closed=True)
# the coolant pipe up the back post, flanged, and a cable bundle down another
pipe_pts = [(-0.3, 0.3, -R0 + 0.02), (-0.3, 0.3, -R0 - 0.12), (-0.62, 0.3, -R0 - 0.12), (-0.62, YT + 0.3, -R0 - 0.12), (-0.3, YT + 0.42, -0.55)]
b.tube(pipe_pts, 0.04, zone='copper', sides=7, bend=0.08)
flange(b, (-0.62, 1.2, -R0 - 0.12), 'y', 0.06)
flange(b, (-0.62, 2.0, -R0 - 0.12), 'y', 0.06)
b.hose([(0.62, YB + 0.02, -0.62), (0.75, 1.2, -0.75), (0.66, 2.2, -0.66), (0.4, YT + 0.36, -0.4)], 0.022, zone='cable_red')
b.hose([(0.66, YB + 0.02, -0.56), (0.79, 1.4, -0.69), (0.7, 2.3, -0.62), (0.45, YT + 0.36, -0.3)], 0.016, zone='cable_black')
for y in (1.0, 1.8):
    strap(b, [(0.78, y, -0.78), (0.86, y, -0.62)], w=0.04, t=0.01, zone='plastic_black')
m.anchor('core', (0, (YG + YT) / 2, 0))
m.anchor('floor', (0, YG, 0))
# ---- the glass (lifts at the birth): the cylinder, two bands with bolt lugs
gl = m.part('glass', pivot=(0, YG, 0))
gl.cyl(0.72, YT - YG, at=(0, (YG + YT) / 2, 0), zone='glass', sides=16, caps=(False, False))
for y in (YG + 0.04, YT - 0.04, (YG + YT) / 2):
    gl.cyl(0.74, 0.06, at=(0, y, 0), zone='steel', sides=16, caps=(False, False))
    for k in range(4):
        a = TAU * k / 4
        gl.box((0.05, 0.08, 0.04), at=(math.cos(a) * 0.76, y, math.sin(a) * 0.76), rot=(0, -a, 0), zone='steel_dark', bevel=0.004)
# ---- the lid: a dome, three hose ports, the beacon
ld = m.part('lid', pivot=(0, YT, 0))
ld.lathe([(0.0, YT + 0.34), (0.3, YT + 0.31), (0.56, YT + 0.22), (0.74, YT + 0.1), (0.78, YT + 0.02), (0.78, YT), (0.0, YT)], zone='paint_slate', sides=16)
ld.cyl(0.8, 0.04, at=(0, YT + 0.02, 0), zone='steel_dark', sides=16)
for k in range(16):
    a = TAU * (k + 0.5) / 16
    ld.bolt((math.cos(a) * 0.77, YT + 0.045, math.sin(a) * 0.77), (0, 1, 0), 0.012)
for k in range(3):
    a = TAU * k / 3 + 0.3
    x, z = math.cos(a) * 0.38, math.sin(a) * 0.38
    ld.cyl(0.05, 0.16, at=(x, YT + 0.36, z), zone='brass', sides=8)
    ld.cyl(0.07, 0.03, at=(x, YT + 0.44, z), zone='steel_dark', sides=8)
    m.anchor('port%d' % k, (x, YT + 0.46, z), parent='lid')
ld.cyl(0.08, 0.06, at=(0, YT + 0.37, 0), zone='steel_dark', sides=8)
status_lamp(m, ld, (0, YT + 0.5, 0), post=0.04)
deco(m, ld, 'hazard', (0, YT + 0.15, 0.68), (0, 0.3, 1), size=(0.5, 0.06))
m.export()

# ================================================================================================= the cradle
m = Model('bio_cradle', density=32, notes='parent cradle; jaw0 (-z) / jaw1 (+z) hinge along x; beast / port')
b = m.body
L, W, SY = 1.9, 1.15, 0.42
for sz in (-1, 1):
    b.ibeam((-L / 2, 0.08, sz * (W / 2 - 0.08)), (L / 2, 0.08, sz * (W / 2 - 0.08)), w=0.1, h=0.16, zone='paint_slate')
    for sx in (-1, 1):
        b.box((0.16, 0.04, 0.16), at=(sx * (L / 2 - 0.12), 0.02, sz * (W / 2 - 0.08)), zone='rubber', bevel=0.01)
for x in (-L / 2 + 0.1, 0, L / 2 - 0.1):
    b.square_tube((x, 0.16, -W / 2 + 0.08), (x, 0.16, W / 2 - 0.08), 0.06, zone='paint_slate', up=(1, 0, 0))
b.box((L, 0.05, W - 0.1), at=(0, SY - 0.12, 0), zone='tread', bevel=0.006)
deco(m, b, 'hazard', (0, SY - 0.12, W / 2 - 0.045), (0, 0, 1), size=(L - 0.1, 0.05))
for sx in (-1, 1):
    b.square_tube((sx * (L / 2 - 0.1), 0.16, 0), (sx * (L / 2 - 0.1), SY - 0.14, 0), 0.08, zone='steel_dark')
# the padded bed: a shallow trough of vinyl cushions, stitched seams, two leather straps
for k in range(4):
    x = -L / 2 + 0.3 + k * (L - 0.6) / 3
    b.box(((L - 0.5) / 4 - 0.02, 0.08, W - 0.5), at=(x, SY - 0.05, 0), zone='vinyl_seat', bevel=0.025, seg=2)
for sx in (-1, 1):
    strap(b, [(sx * 0.5, SY - 0.01, -W / 2 + 0.22), (sx * 0.5, SY + 0.0, W / 2 - 0.22)], w=0.06, t=0.008, zone='leather', across=(1, 0, 0))
# the rams' cylinders (the rods are in the jaws), a hydraulic block and its hoses
for sz in (-1, 1):
    for sx in (-1, 1):
        b.cyl(0.045, 0.34, at=(sx * 0.62, 0.3, sz * (W / 2 + 0.06)), rot=(sz * 0.5, 0, 0), zone='paint_yellow', sides=8)
        b.box((0.1, 0.08, 0.08), at=(sx * 0.62, 0.14, sz * (W / 2 + 0.0)), zone='steel_dark', bevel=0.006)
b.box((0.34, 0.24, 0.26), at=(L / 2 + 0.1, 0.16, -0.2), zone='paint_red', bevel=0.012)
gauge(m, b, (L / 2 + 0.271, 0.2, -0.2), normal=(1, 0, 0), r=0.045, needle=0.9)
b.hose([(L / 2 + 0.05, 0.22, -0.33), (L / 2 - 0.2, 0.12, -W / 2 - 0.1), (0.62, 0.14, -W / 2 - 0.06)], 0.014, zone='rubber')
b.hose([(L / 2 + 0.05, 0.22, -0.07), (L / 2 - 0.1, 0.1, W / 2 + 0.12), (0.62, 0.14, W / 2 + 0.06)], 0.014, zone='rubber')
# the back post: junction box, a hose port, a lamp
PX, PZ = -L / 2 - 0.06, -W / 2 - 0.02
b.square_tube((PX, 0.0, PZ), (PX, 1.9, PZ), 0.09, zone='paint_slate', bevel=0.006)
gusset(b, (PX + 0.06, 0.12, PZ), 0.16, zone='paint_slate')
b.box((0.24, 0.32, 0.14), at=(PX + 0.02, 1.2, PZ + 0.1), zone='paint_olive', bevel=0.01)
b.bolts([(PX + 0.02 + dx, 1.2 + dy, PZ + 0.172) for dx in (-0.09, 0.09) for dy in (-0.13, 0.13)], (0, 0, 1), 0.01)
b.led((PX - 0.04, 1.3, PZ + 0.172), color='green')
b.led((PX + 0.0, 1.3, PZ + 0.172), color='amber')
b.cyl(0.05, 0.12, at=(PX, 1.92, PZ), zone='brass', sides=8)
m.anchor('port', (PX, 1.98, PZ))
status_lamp(m, b, (PX + 0.12, 1.75, PZ), post=0.06)
b.hose([(PX, 1.86, PZ + 0.04), (PX + 0.3, 1.5, PZ + 0.1), (PX + 0.04, 1.36, PZ + 0.1)], 0.012, zone='cable_black')
m.anchor('beast', (0, SY, 0))
# ---- the jaws: a C of plate on two arms, padded with rubber blocks, the ram rods
for j, sz in enumerate((-1, 1)):
    jw = m.part('jaw%d' % j, pivot=(0, SY - 0.06, sz * (W / 2 - 0.02)))
    zb = sz * (W / 2 - 0.02)
    for sx in (-1, 1):
        x = sx * 0.62
        jw.square_tube((x, SY - 0.06, zb), (x, SY + 0.55, zb), 0.07, zone='paint_orange', bevel=0.006)
        jw.square_tube((x, SY + 0.55, zb), (x, SY + 0.92, zb - sz * 0.22), 0.06, zone='paint_orange', bevel=0.006)
        jw.cyl(0.05, 0.08, at=(x, SY - 0.06, zb), rot=AX, zone='steel_dark', sides=8)
        jw.cyl(0.018, 0.3, at=(x, SY - 0.1, zb + sz * 0.1), rot=(sz * 0.5, 0, 0), zone='chrome', sides=6)
    jw.box((1.4, 0.12, 0.04), at=(0, SY + 0.5, zb - sz * 0.03), zone='paint_orange', bevel=0.008)
    jw.box((1.4, 0.1, 0.04), at=(0, SY + 0.88, zb - sz * 0.21), rot=(sz * 0.55, 0, 0), zone='paint_orange', bevel=0.008)
    for k in range(5):
        x = -0.56 + k * 0.28
        jw.box((0.2, 0.16, 0.07), at=(x, SY + 0.5, zb - sz * 0.08), zone='rubber', bevel=0.02)
        jw.bolt((x, SY + 0.5, zb + sz * 0.0), (0, 0, sz), 0.012)
    deco(m, jw, 'hazard', (0, SY + 0.5, zb + sz * 0.021), (0, 0, sz), size=(1.2, 0.08))
m.export()

# ================================================================================================= the gantry rail
m = Model('bio_gantry', density=32, max_atlas=512, notes='12 m overhead rail; port0..7 hose drops')
b = m.body
GL, GY = 12.0, 0.0   # the rail's top at y = 0 (hang it from the ceiling)
b.ibeam((-GL / 2, -0.15, 0), (GL / 2, -0.15, 0), w=0.22, h=0.3, t=0.014, zone='paint_yellow')
deco(m, b, 'hazard', (0, -0.15, 0.012), (0, 0, 1), size=(GL - 0.4, 0.12))
for x in (-GL / 2 + 0.2, -2.0, 2.0, GL / 2 - 0.2):
    b.square_tube((x, 0.0, 0), (x, 0.9, 0), 0.08, zone='paint_slate', bevel=0.006)
    b.box((0.3, 0.02, 0.3), at=(x, 0.9, 0), zone='steel_dark', bevel=0.004)
    b.bolts([(x + dx, 0.88, dz) for dx in (-0.1, 0.1) for dz in (-0.1, 0.1)], (0, -1, 0), 0.014)
    gusset(b, (x + 0.06, 0.06, 0), 0.14, zone='paint_slate')
for s in (-1, 1):
    b.box((GL - 0.2, 0.03, 0.03), at=(0, 0.02, s * 0.16), zone='steel_dark')
for k in range(int(GL / 0.5)):
    x = -GL / 2 + 0.25 + k * 0.5
    b.box((0.03, 0.05, 0.36), at=(x, 0.035, 0), zone='steel_dark')
# the festoon cable track hung off the rail on hooks, with sagging loops of cable
for k in range(12):
    x = -GL / 2 + 0.5 + k * (GL - 1) / 11
    b.box((0.02, 0.12, 0.02), at=(x, -0.36, 0.2), zone='steel_dark')
    if k < 11:
        b.cable((x, -0.42, 0.2), (x + (GL - 1) / 11, -0.42, 0.2), r=0.014, sag=0.14, zone='cable_black')
for k in range(8):
    x = -GL / 2 + 0.9 + k * (GL - 1.8) / 7
    b.box((0.12, 0.1, 0.12), at=(x, -0.34, -0.14), zone='steel_dark', bevel=0.006)
    b.cyl(0.04, 0.08, at=(x, -0.43, -0.14), zone='brass', sides=8)
    m.anchor('port%d' % k, (x, -0.47, -0.14))
m.export()

# ================================================================================================= the arm
m = Model('bio_arm', density=32, notes='gantry arm: the body is the trolley (slide x) > turret (yaw) > upper (pitch) > fore (pitch) > head (pitch); tip')
b = m.body
U, F = 1.05, 0.95   # upper arm and forearm lengths (they hang along -y at rest)
tr = b   # the trolley is the body: the game slides the whole model along the rail
tr.box((0.5, 0.18, 0.44), at=(0, -0.38, 0), zone='paint_yellow', bevel=0.014)
for sx in (-1, 1):
    for sz in (-1, 1):
        tr.cyl(0.06, 0.04, at=(sx * 0.16, -0.24, sz * 0.13), rot=AZ, zone='steel_dark', sides=8)
tr.box((0.3, 0.06, 0.3), at=(0, -0.5, 0), zone='steel_dark', bevel=0.006)
deco(m, tr, 'hazard', (0, -0.38, 0.221), (0, 0, 1), size=(0.42, 0.06))
tr.led((0.18, -0.34, 0.222), color='amber')
tu = m.part('turret', pivot=(0, -0.53, 0))
tu.cyl(0.16, 0.12, at=(0, -0.59, 0), zone='paint_slate', sides=10)
tu.box((0.2, 0.22, 0.26), at=(0, -0.76, 0), zone='paint_slate', bevel=0.012)
for sz in (-1, 1):
    tu.cyl(0.11, 0.04, at=(0, -0.82, sz * 0.15), rot=AZ, zone='steel_dark', sides=10)
up = m.part('upper', pivot=(0, -0.82, 0), parent='turret')
Y0 = -0.82
up.cyl(0.1, 0.24, at=(0, Y0, 0), rot=AZ, zone='steel', sides=10)
up.box((0.14, U - 0.1, 0.12), at=(0, Y0 - U / 2, 0), zone='paint_orange', bevel=0.014)
up.cyl(0.035, U * 0.7, at=(0.1, Y0 - U * 0.45, 0), zone='chrome', sides=6)
up.cyl(0.05, U * 0.35, at=(0.1, Y0 - U * 0.25, 0), zone='paint_yellow', sides=8)
up.hose([(-0.08, Y0 - 0.05, 0.06), (-0.12, Y0 - U * 0.5, 0.08), (-0.08, Y0 - U + 0.05, 0.06)], 0.016, zone='cable_red')
for k in range(3):
    up.box((0.16, 0.02, 0.14), at=(0, Y0 - 0.25 - k * 0.28, 0), zone='rubber')   # tape lashings
deco(m, up, 'hazard', (0, Y0 - U * 0.3, 0.061), (0, 0, 1), size=(0.12, 0.2))
fo = m.part('fore', pivot=(0, Y0 - U, 0), parent='upper')
Y1 = Y0 - U
fo.cyl(0.08, 0.2, at=(0, Y1, 0), rot=AZ, zone='steel', sides=10)
fo.box((0.11, F - 0.08, 0.1), at=(0, Y1 - F / 2, 0), zone='paint_orange', bevel=0.012)
fo.hose([(0.07, Y1 - 0.05, 0.05), (0.1, Y1 - F * 0.5, 0.06), (0.06, Y1 - F + 0.05, 0.04)], 0.012, zone='cable_black')
for k in range(2):
    fo.box((0.13, 0.02, 0.12), at=(0, Y1 - 0.3 - k * 0.3, 0), zone='insulation')   # wire lashing on padding
hd = m.part('head', pivot=(0, Y1 - F, 0), parent='fore')
Y2 = Y1 - F
hd.cyl(0.07, 0.16, at=(0, Y2, 0), rot=AZ, zone='steel', sides=10)
hd.box((0.2, 0.12, 0.16), at=(0, Y2 - 0.1, 0), zone='paint_slate', bevel=0.012)
# a needle cluster (three chrome needles), the welding torch, the claw's three fingers
for k in range(3):
    a = TAU * k / 3
    hd.cyl(0.006, 0.22, at=(math.cos(a) * 0.03, Y2 - 0.27, math.sin(a) * 0.03), zone='chrome', sides=4, r2=0.002)
hd.cyl(0.035, 0.08, at=(0, Y2 - 0.18, 0), zone='brass', sides=8)
hd.cyl(0.022, 0.18, at=(0.11, Y2 - 0.2, 0.03), rot=(0, 0, 0.35), zone='copper', sides=6, r2=0.01)
for k in range(3):
    a = TAU * k / 3 + PI / 3
    x, z = math.cos(a) * 0.08, math.sin(a) * 0.08
    hd.tube([(x * 0.6, Y2 - 0.15, z * 0.6), (x * 1.3, Y2 - 0.26, z * 1.3), (x * 0.9, Y2 - 0.36, z * 0.9)], 0.014, zone='steel_dark', sides=5)
m.anchor('tip', (0, Y2 - 0.38, 0), parent='head')
m.export()

# ================================================================================================= the console
m = Model('bio_console', density=32, notes='lever pedestal; lever pitches about x')
b = m.body
b.box((0.6, 0.06, 0.5), at=(0, 0.03, 0), zone='steel_dark', bevel=0.008)
b.bolts([(dx, 0.062, dz) for dx in (-0.24, 0.24) for dz in (-0.19, 0.19)], (0, 1, 0), 0.014)
b.box((0.36, 0.86, 0.3), at=(0, 0.49, -0.02), zone='paint_slate', bevel=0.012)
b.grille(0.26, 0.3, at=(0, 0.42, 0.132), zone='steel_dark')
deco(m, b, 'hazard', (0, 0.12, 0.131), (0, 0, 1), size=(0.34, 0.1))
# the sloped desk: gauges, a row of toggles, lamps, the stencil
DY = 0.98
b.box((0.72, 0.08, 0.42), at=(0, DY, 0.02), rot=(0.35, 0, 0), zone='paint_slate', bevel=0.012)
b.box((0.68, 0.01, 0.38), at=(0, DY + 0.042, 0.03), rot=(0.35, 0, 0), zone='steel')
with b.at((0, DY + 0.05, 0.02), (0.35, 0, 0)):
    gauge(m, b, (-0.2, 0.0, -0.07), normal=(0, 1, 0), r=0.055, needle=0.7)
    gauge(m, b, (0.02, 0.0, -0.07), normal=(0, 1, 0), r=0.045, needle=-0.6)
    for k in range(5):
        b.box((0.02, 0.02, 0.04), at=(-0.24 + k * 0.06, 0.012, 0.08), zone='chrome')
        b.led((-0.24 + k * 0.06, 0.006, 0.12), color='green' if k < 3 else 'red', normal=(0, 1, 0))
    stencil(m, b, 'SPLICE', (-0.08, 0.002, 0.155), (0, 1, 0), size=(0.3, 0.05), up=(0, 0, -1))
b.hose([(0.1, 0.1, -0.17), (0.2, 0.0, -0.4), (0.5, 0.0, -0.6)], 0.02, zone='cable_black')
b.hose([(-0.1, 0.1, -0.17), (-0.15, 0.0, -0.45), (-0.4, 0.0, -0.7)], 0.016, zone='cable_yellow')
# the lever: the boss on the desk's right, the bar, the red knob
LX, LY, LZ = 0.3, DY + 0.06, -0.08
b.cyl(0.06, 0.1, at=(LX, LY, LZ), rot=AX, zone='steel_dark', sides=10)
b.box((0.03, 0.14, 0.14), at=(LX - 0.06, LY - 0.04, LZ), zone='steel_dark', bevel=0.006)
lv = m.part('lever', pivot=(LX + 0.02, LY, LZ))
lv.cyl(0.045, 0.06, at=(LX + 0.06, LY, LZ), rot=AX, zone='chrome', sides=8)
lv.tube([(LX + 0.08, LY, LZ), (LX + 0.08, LY + 0.5, LZ - 0.08)], 0.02, zone='steel', sides=6)
lv.cyl(0.04, 0.12, at=(LX + 0.08, LY + 0.56, LZ - 0.09), rot=(-0.16, 0, 0), zone='plastic_red', sides=8)
lv.cyl(0.05, 0.04, at=(LX + 0.08, LY + 0.63, LZ - 0.1), rot=(-0.16, 0, 0), zone='plastic_red', sides=8)
m.export()
