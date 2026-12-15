"""THE COLONY'S TOOLS, SCRAP-BUILT (V9.md 4.2: "every tool is visibly DIY"). Unit 07 had no workshop when it crashed:
every tool head is bodged from the wreck and the wilds and shows how it was put together: hand-cut plates with
grinder-wandering edges, weld beads on every seam, worm-drive hose clamps, tape, zip ties, copper wire lashings,
mismatched bolts and washers, salvaged motors and battery packs, bone and chitin grips, cables run in the open.
Paint is chipped over rust, grease sits in the creases (the _diy kit's chip_* / greasy / weld_bead zones).
Every tool is built along +x from its mounting flange at x = 0 (y up); src/tools/models fits it onto the tool's own
frame and moves the named part:
  tool_drill    a finned washing-machine motor clamped into plate saddles on a welded spine, a plate gearbox, a bone
                carry handle, a battery pack; part 'bit': a rebar auger with welded flights and a tooth point (spins x)
  tool_grab     the CLAW: a bent pipe arm, a salvaged servo on a cut bracket, a welded plate-and-tin palm; part
                'claw': three bone fingers on bolted knuckles with chitin hooks, cable tendons (they flex)
  tool_cannon   a coilgun: a welded breech, three tin capacitors taped under it, a battery on top, a bone foregrip;
                part 'barrel': mismatched pipe with hand-wound copper coils, hose clamps, a funnel brake (recoils x)
  tool_carry    a winch: two odd cut-plate cheeks on spacer bolts, a geared motor, a crank; part 'spool' (a tin wound
                with cable, spins z), the cable down to a shackle and a chitin hook
  tool_lift     a tractor emitter: a hubcap dish, a motor and battery pack behind it, a taped crystal on a stalk; part
                'ring' (a copper coil ring on bottle-glass insulators, spins x)
  tool_scanner  an old radio box with a cracked readout, a coat-hanger whip, a jar-lid lens; part 'turntable' (a
                headlamp reflector dish and its feed horn on a fan-motor hub, turns about y)
  tool_sampler  a bicycle-pump probe telescoped from pipe offcuts, a pump motor with its hose loop, a chitin grip;
                part 'carousel' (a tin drum of six sample jars in rubber bands, indexes about x)
  tool_seeder   a tin-funnel hopper heaped with seed, a pipe auger housing, a fire-extinguisher air tank and gauge;
                part 'bit' (the planting bit, spins x)
  tool_weld     the TORCH: a plate transformer box with cooling holes and a fan, two odd gas bottles strapped on top,
                a brass regulator, a gooseneck with a bone grip and heat fins, a copper nozzle and its pilot flame;
                part 'torch' (the gooseneck)
"""
import math
import os

from lib import Model, PI, TAU, _rot_to
import _diy as D
import _factory as F

MODELS = ['tool_drill', 'tool_grab', 'tool_cannon', 'tool_carry', 'tool_lift', 'tool_scanner', 'tool_sampler', 'tool_seeder', 'tool_weld']
RX = (0, 0, PI / 2)       # a cylinder's axis onto x
RZ = (PI / 2, 0, 0)       # onto z
PX = (0, PI / 2, 0)       # a plate's face (local z) onto x
DENS = 120


def head(name, notes):
    return Model(name, density=DENS, max_atlas=512, ground=False, ao_dist=0.12, notes=notes)


def ring(c, axis, r, n=12):
    out = []
    for k in range(n + 1):
        a = TAU * k / n
        u, v = math.cos(a) * r, math.sin(a) * r
        out.append((c[0], c[1] + u, c[2] + v) if axis == 'x' else (c[0] + u, c[1], c[2] + v) if axis == 'y' else (c[0] + u, c[1] + v, c[2]))
    return out


def flange(b, seed, zone='chip_orange', stub=0.07):
    """the wrist flange: a hand-cut plate, a pipe stub welded on, bolted on with whatever bolts were at hand"""
    D.cut(b, 0.27, 0.27, 0.028, (0.014, 0, 0), PX, zone, seed=seed, holes=0, corner=0.3)
    D.bolts(b, [(0.029, math.cos(a) * 0.1, math.sin(a) * 0.1) for a in (0.3, 1.5, 2.6, 3.9, 5.1)], (1, 0, 0), seed=seed, size=0.016)
    b.cyl(stub, 0.08, (0.07, 0, 0), RX, 'raw_steel', sides=8)
    D.bead(b, ring((0.032, 0, 0), 'x', stub + 0.004, 12), r=0.007, seed=seed)


def drill():
    m = head('tool_drill', 'scrap drill: finned motor in welded saddles, plate gearbox, bone handle, rebar auger')
    b = m.body
    flange(b, 3)
    # the spine under it all, welded to the flange
    b.box((0.56, 0.05, 0.07), (0.31, -0.17, 0), zone='raw_steel', bevel=0.005)
    D.bead(b, [(0.03, -0.145, -0.035), (0.03, -0.145, 0.035)], r=0.007, seed=2)
    # the motor in two saddles, a hose clamp round each
    D.motor(b, (0.27, 0, 0), 'x', r=0.12, L=0.26, zone='motor_grey', fins=4, seed=3)
    for i, x in enumerate((0.19, 0.35)):
        D.cut(b, 0.2, 0.13, 0.014, (x, -0.11, 0), PX, 'chip_yellow', seed=10 + i, holes=1, corner=0.35)
        D.bead(b, [(x + 0.008, -0.145, -0.07), (x + 0.008, -0.145, 0.07)], r=0.006, seed=20 + i)
        D.clamp(b, (x, 0, 0), 'x', r=0.132, ang=2.4 + i * 0.3)
    # the gearbox: plates welded into a box, its cover bolted on
    b.box((0.14, 0.26, 0.24), (0.5, -0.03, 0), zone='chip_yellow', bevel=0.006)
    for sy, sz in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        D.bead(b, [(0.435, -0.03 + sy * 0.125, sz * 0.115), (0.565, -0.03 + sy * 0.125, sz * 0.115)], r=0.006, seed=30 + sy + sz * 2)
    D.cut(b, 0.24, 0.22, 0.014, (0.577, -0.03, 0), PX, 'chip_red', seed=5, holes=0)
    D.bolts(b, [(0.586, -0.03 + y, z) for y, z in ((0.08, 0.09), (0.08, -0.09), (-0.09, 0.08), (-0.08, -0.09))], (1, 0, 0), seed=6, size=0.015)
    D.patch(b, (0.5, -0.06, -0.12), (0, PI, 0), 0.1, 0.12, 'chip_cream', seed=7)
    b.box((0.05, 0.04, 0.04), (0.5, 0.12, 0.06), zone='plastic_red', bevel=0.004)          # a kill switch
    b.cyl(0.006, 0.05, (0.5, 0.15, 0.06), (0, 0, -0.5), 'chrome', sides=4)
    # the chuck: a greasy reducer, three jaws
    b.cyl(0.08, 0.11, (0.64, 0, 0), RX, 'greasy', sides=8, r2=0.06)
    for k in range(3):
        a = k * TAU / 3
        b.box((0.06, 0.03, 0.022), (0.68, math.cos(a) * 0.055, math.sin(a) * 0.055), (a, 0, 0), 'raw_steel')
    # the carry handle: bent pipe welded on, a bone over it for a grip, wired down
    D.pipe(b, [(0.14, 0.12, 0), (0.17, 0.3, 0), (0.45, 0.3, 0), (0.5, 0.1, 0)], r=0.018, collar=False)
    D.bone(b, (0.22, 0.3, 0), (0.4, 0.3, 0), r=0.027)
    for x in (0.22, 0.4):
        D.lash(b, (x, 0.3, 0), 'x', r=0.03, turns=3)
    D.bead(b, ring((0.14, 0.125, 0), 'y', 0.024, 8), r=0.005, seed=40)
    # the battery pack on the near flank, taped, its leads over the top to the terminal box (far side)
    D.pack(b, (0.28, -0.02, 0.2), (0.22, 0.1, 0.13), seed=4)
    b.hose([(0.4, 0.02, 0.21), (0.46, 0.16, 0.1), (0.4, 0.15, -0.06), (0.3, 0.0, -0.16)], 0.009, 'cable_red')
    b.hose([(0.4, -0.04, 0.22), (0.47, 0.1, 0.13), (0.44, 0.16, -0.08), (0.33, -0.01, -0.165)], 0.009, 'cable_black')
    D.ztie(b, (0.455, 0.15, 0.05), (0, 0, -1), r=0.02)
    # the auger: rebar shaft, welded flights, a tooth for a point
    p = m.part('bit', pivot=(0.7, 0, 0))
    p.cyl(0.05, 0.05, (0.72, 0, 0), RX, 'greasy', sides=8)
    p.cyl(0.026, 0.68, (1.04, 0, 0), RX, 'raw_steel', sides=6)
    pts = []
    for i in range(40):
        t = i / 39
        a = t * TAU * 3.2
        r = 0.11 * (1 - t * 0.45)
        pts.append((0.76 + t * 0.58, math.cos(a) * r, math.sin(a) * r))
    p.tube(pts, 0.014, 'raw_steel', sides=4)
    for i in (0, 13, 26):
        q = pts[i]
        D.bead(p, [(q[0], q[1] * 0.3, q[2] * 0.3), q], r=0.008, seed=50 + i)
    D.claw(p, (1.37, 0, 0), (1.62, 0.02, 0), r=0.055, bend=(0, 0.03, 0), zone='bone')
    D.lash(p, (1.39, 0, 0), 'x', r=0.038, turns=3)
    m.decal('stencil', (0.27, 0.1335, 0.0), normal=(0, 1, 0), size=(0.2, 0.09), up=(-1, 0, 0), text='3PH', fg=0x1e232c, worn=0.5, zones=['motor_grey'])
    m.decal('stencil', (0.5, -0.03, 0.1205), normal=(0, 0, 1), size=(0.11, 0.1), text='07', fg=0x1e232c, worn=0.4, zones=['chip_yellow'])
    m.export(decimate=0.8)


def grab():
    m = head('tool_grab', 'scrap claw: pipe arm, servo on a cut bracket, welded palm, bone fingers, chitin hooks')
    b = m.body
    flange(b, 4, 'chip_teal')
    D.pipe(b, [(0.06, 0, 0), (0.3, 0.035, 0.0), (0.64, 0.0, 0.0)], r=0.034)
    for x in (0.16, 0.5):
        D.clamp(b, (x, 0.012 if x < 0.3 else 0.01, 0), 'x', r=0.034, ang=1.0 + x)
    # the servo on a hand-cut bracket welded to the arm; its pulley pulls the tendons
    D.cut(b, 0.2, 0.09, 0.012, (0.32, 0.075, 0.0), (0, 0, 0), 'chip_yellow', seed=7, holes=2)
    D.bead(b, [(0.23, 0.035, 0.008), (0.41, 0.035, 0.008)], r=0.006, seed=8)
    D.motor(b, (0.3, 0.16, 0), 'x', r=0.055, L=0.12, zone='chip_red', fins=2, seed=5)
    for x in (0.27, 0.34):
        D.ztie(b, (x, 0.16, 0), 'x', r=0.068, ang=1.2)
    b.cyl(0.04, 0.03, (0.4, 0.16, 0), RX, 'brass', sides=8)
    D.wrap(b, (0.12, 0.03, 0), (0.24, 0.045, 0), r=0.034, zone='tape', seed=3, turns=3)
    # the palm: a tin welded between two hand-cut plates, gussets
    D.cut(b, 0.3, 0.3, 0.022, (0.66, 0, 0), PX, 'chip_red', seed=9, holes=1, corner=0.32)
    D.can(b, (0.74, 0, 0), 'x', r=0.12, h=0.14, label=True, dent=True, seed=4)
    D.cut(b, 0.3, 0.28, 0.022, (0.82, 0, 0), PX, 'chip_red', seed=11, holes=1, corner=0.32)
    D.bead(b, ring((0.645, 0, 0), 'x', 0.038, 10), r=0.007, seed=12)
    for k in range(3):
        a = k * TAU / 3 + PI / 2
        cy, cz = math.cos(a), math.sin(a)
        D.bead(b, [(0.67, cy * 0.122, cz * 0.122), (0.81, cy * 0.122, cz * 0.122)], r=0.006, seed=13 + k)
    D.bolts(b, [(0.832, math.cos(a) * 0.1, math.sin(a) * 0.1) for a in (0.2, 2.3, 4.4)], (1, 0, 0), seed=7, size=0.016)
    c = m.part('claw', pivot=(0.84, 0, 0))
    for k in range(3):
        a = k * TAU / 3 + PI / 2
        cy, cz = math.cos(a), math.sin(a)
        r0 = (0.87, cy * 0.11, cz * 0.11)
        r1 = (1.1, cy * 0.2, cz * 0.2)
        tip = (1.36, cy * 0.04, cz * 0.04)
        # the clevis: two scraps welded to the palm, a bolt through the bone's knuckle
        tz = (-cz, 0, cy)
        tz = (0, -cz, cy)
        for s in (-1, 1):
            c.box((0.07, 0.035, 0.012), (0.865, cy * 0.11 + tz[1] * s * 0.03, cz * 0.11 + tz[2] * s * 0.03), (a - PI / 2, 0, 0), 'raw_steel', bevel=0.003)
        c.cyl(0.011, 0.085, r0, (a, 0, 0), 'steel_dark', sides=6)
        D.bone(c, r0, r1, r=0.024)
        D.lash(c, (0.98, cy * 0.155, cz * 0.155), 'x', r=0.028, turns=2)
        c.cyl(0.013, 0.075, r1, (a, 0, 0), 'brass' if k == 1 else 'steel_dark', sides=6)
        D.claw(c, r1, tip, r=0.034, bend=(0.04, cy * 0.07, cz * 0.07))
        c.hose([(0.41, 0.16 + cy * 0.02, cz * 0.03), (0.6, 0.05 + cy * 0.15, cz * 0.16), (0.95, cy * 0.2, cz * 0.2), r1], 0.006, 'cable_black')
    m.export()


def cannon():
    m = head('tool_cannon', 'scrap coilgun: welded breech, taped tin capacitors, mismatched pipe barrel, hand-wound coils')
    b = m.body
    flange(b, 6, 'chip_green')
    b.box((0.3, 0.2, 0.2), (0.2, 0.02, 0), zone='chip_green', bevel=0.006)
    for sz in (-1, 1):
        D.bead(b, [(0.055, 0.12, sz * 0.098), (0.345, 0.12, sz * 0.098)], r=0.006, seed=60 + sz)
    D.cut(b, 0.22, 0.14, 0.012, (0.21, 0.02, 0.106), (0, 0, 0), 'chip_cream', seed=13, holes=0)
    D.patch(b, (0.24, 0.0, -0.1), (0, PI, 0), 0.16, 0.12, 'chip_orange', seed=23)
    D.bolts(b, [(0.12, 0.07, 0.112), (0.3, 0.08, 0.112), (0.13, -0.03, 0.112), (0.29, -0.03, 0.112)], (0, 0, 1), seed=6, size=0.014)
    # three tin capacitors taped under the breech
    for i, z in enumerate((-0.085, 0.0, 0.085)):
        D.can(b, (0.22, -0.13, z), 'x', r=0.042, h=0.22, label=i != 1, dent=i == 2, seed=20 + i)
    for x in (0.16, 0.29):
        b.box((0.035, 0.1, 0.27), (x, -0.13, 0), (0.05 * (x - 0.2) * 10, 0, 0), 'tape', bevel=0.003)
    # the battery on top, wired down; a bone foregrip under the muzzle end of the breech
    D.pack(b, (0.18, 0.17, 0), (0.2, 0.08, 0.12), seed=8, zone='cell_wrap2')
    b.hose([(0.29, 0.18, 0.04), (0.36, 0.2, 0.03), (0.42, 0.1, 0.06)], 0.008, 'cable_red')
    b.hose([(0.33, -0.12, 0.07), (0.4, -0.08, 0.1), (0.5, 0.0, 0.08)], 0.008, 'cable_black')
    D.bone(b, (0.32, -0.12, 0), (0.37, -0.36, 0), r=0.03)
    D.wrap(b, (0.335, -0.2, 0), (0.36, -0.32, 0), r=0.031, seed=6, turns=3)
    D.bead(b, ring((0.32, -0.08, 0), 'y', 0.03, 8), r=0.006, seed=61)
    p = m.part('barrel', pivot=(0.35, 0, 0))
    p.cyl(0.075, 0.3, (0.5, 0.02, 0), RX, 'raw_steel', sides=8)
    p.cyl(0.075, 0.07, (0.685, 0.02, 0), RX, 'raw_steel', sides=8, r2=0.055)
    D.bead(p, ring((0.65, 0.02, 0), 'x', 0.078, 10), r=0.006, seed=62)
    p.cyl(0.055, 0.5, (0.97, 0.02, 0), RX, 'pipe_rust', sides=7)
    p.cyl(0.066, 0.3, (1.36, 0.02, 0), RX, 'raw_steel', sides=8)
    D.clamp(p, (1.22, 0.02, 0), 'x', r=0.066, ang=0.8)
    D.clamp(p, (0.56, 0.02, 0), 'x', r=0.075, ang=1.4)
    p.cyl(0.11, 0.1, (1.56, 0.02, 0), RX, 'tin', sides=8, r2=0.075)       # a funnel muzzle brake
    D.tape(p, (1.5, 0.02, 0), 'x', r=0.066, w=0.05, zone='tape_black', seed=6)
    for i, x in enumerate((0.78, 0.86, 0.95, 1.04, 1.13)):
        p.cyl(0.074 + (i % 2) * 0.008, 0.06, (x, 0.02, 0), RX, 'lash', sides=8)
    for x in (0.82, 0.99):
        D.ztie(p, (x, 0.02, 0), 'x', r=0.083, ang=0.3)
    p.hose([(0.78, 0.1, 0.0), (0.9, 0.14, 0.02), (1.13, 0.1, 0.0)], 0.007, 'cable_red')
    D.tape(p, (0.45, 0.02, 0), 'x', r=0.075, w=0.06, zone='tape_red', seed=7)
    p.cyl(0.006, 0.09, (1.3, 0.13, 0), zone='raw_steel', sides=4)            # the sight: a bent nail
    p.cyl(0.035, 0.02, (0.55, 0.11, 0), RX, 'glass', sides=8)                 # and a bottle bottom
    m.export()


def carry():
    m = head('tool_carry', 'scrap winch: odd cut-plate cheeks, geared motor, tin spool, crank, chitin hook')
    b = m.body
    flange(b, 8, 'chip_yellow')
    D.pipe(b, [(0.06, 0, 0), (0.3, 0.02, 0.0)], r=0.035, collar=False)
    D.clamp(b, (0.18, 0.01, 0), 'x', r=0.035, ang=1.7)
    for sg, z, sd in ((1, 'chip_teal', 15), (-1, 'chip_yellow', 16)):
        D.cut(b, 0.42, 0.38, 0.018, (0.5, 0.0, sg * 0.15), (0, 0, 0), z, seed=sd, holes=2, corner=0.3)
        D.bead(b, [(0.28, -0.02, sg * 0.14), (0.3, 0.04, sg * 0.14)], r=0.007, seed=sd)
    # spacer bolts through both cheeks, a mismatched nut on each end
    for i, (x, y) in enumerate(((0.36, 0.14), (0.66, 0.14), (0.66, -0.14), (0.36, -0.15))):
        b.cyl(0.01, 0.34, (x, y, 0), RZ, 'raw_steel', sides=5)
        D.bolts(b, [(x, y, 0.161)], (0, 0, 1), seed=i, size=0.016)
        D.bolts(b, [(x, y, -0.161)], (0, 0, -1), seed=i + 3, size=0.016)
    # the geared motor slung below, its pinion on a big gear outside the near cheek
    D.motor(b, (0.5, -0.27, -0.02), 'z', r=0.06, L=0.2, zone='motor_grey', fins=3, seed=7)
    D.clamp(b, (0.5, -0.27, -0.06), 'z', r=0.07, ang=0.5)
    b.cyl(0.025, 0.03, (0.5, -0.27, 0.175), RZ, 'brass', sides=8)
    b.cyl(0.11, 0.02, (0.5, 0.03, 0.172), RZ, 'raw_steel', sides=12)
    for k in range(12):
        a = k * TAU / 12
        b.box((0.022, 0.02, 0.02), (0.5 + math.cos(a) * 0.115, 0.03 + math.sin(a) * 0.115, 0.172), (0, 0, a), 'raw_steel')
    b.hose([(0.44, -0.3, -0.07), (0.3, -0.28, -0.05), (0.2, -0.1, -0.02), (0.1, -0.04, 0.0)], 0.009, 'cable_black')
    sp = m.part('spool', pivot=(0.5, 0.03, 0))
    D.can(sp, (0.5, 0.03, 0), 'z', r=0.1, h=0.26, label=False, dent=False, seed=5)
    for k in range(5):
        sp.cyl(0.108 + (k % 2) * 0.004, 0.04, (0.5, 0.03, -0.09 + k * 0.045), RZ, 'cable_black', sides=8)
    # the crank outside the far cheek
    D.pipe(b, [(0.5, 0.03, -0.16), (0.5, 0.03, -0.22), (0.62, 0.17, -0.22), (0.62, 0.17, -0.3)], r=0.016, collar=False)
    b.cyl(0.024, 0.09, (0.62, 0.17, -0.34), RZ, 'wood', sides=6)
    # cable down to the shackle and the hook
    b.tube([(0.58, -0.04, 0.0), (0.74, -0.32, 0.0), (0.78, -0.52, 0.0)], 0.01, 'cable_black', sides=5)
    D.clamp(b, (0.78, -0.48, 0), 'y', r=0.014, ang=0.0)
    b.cyl(0.045, 0.014, (0.78, -0.55, 0.0), RZ, 'raw_steel', sides=8)
    D.claw(b, (0.78, -0.58, 0.0), (0.93, -0.66, 0.0), r=0.045, bend=(0.0, -0.13, 0.0))
    D.lash(b, (0.78, -0.58, 0.0), 'y', r=0.032, turns=3)
    m.decal('stencil', (0.5, -0.12, 0.1595), normal=(0, 0, 1), size=(0.18, 0.08), text='1T', fg=0x1e232c, worn=0.5, zones=['chip_teal'])
    m.export()


def lift():
    m = head('tool_lift', 'scrap tractor emitter: hubcap dish, motor and battery pack, coil ring on bottle insulators')
    b = m.body
    flange(b, 10, 'chip_blue')
    D.motor(b, (0.2, 0.02, 0), 'x', r=0.075, L=0.16, zone='chip_cream', fins=3, seed=9)
    D.pack(b, (0.19, -0.15, 0), (0.22, 0.1, 0.18), seed=10)
    for x in (0.13, 0.27):
        b.box((0.03, 0.3, 0.22), (x, -0.06, 0), zone='twine', bevel=0.004)
    b.hose([(0.3, -0.12, 0.08), (0.34, -0.02, 0.14), (0.3, 0.08, 0.1)], 0.009, 'cable_red')
    D.ztie(b, (0.33, -0.04, 0.135), (0, 1, 0), r=0.012)
    # the hubcap dish
    b.lathe([(0.0, 0.0), (0.12, 0.0), (0.24, 0.05), (0.3, 0.1), (0.31, 0.12), (0.29, 0.12), (0.22, 0.07), (0.0, 0.03)], at=(0.32, 0, 0), rot=(0, 0, -PI / 2), zone='tin', sides=12)
    D.bolts(b, [(0.36, math.cos(a) * 0.09, math.sin(a) * 0.09) for a in (0.0, 2.1, 4.2)], (1, 0, 0), seed=11, size=0.016)
    D.bead(b, ring((0.33, 0, 0), 'x', 0.08, 10), r=0.006, seed=70)
    r = m.part('ring', pivot=(0.5, 0, 0))
    r.lathe([(0.22, -0.035), (0.255, -0.035), (0.255, 0.035), (0.22, 0.035)], at=(0.5, 0, 0), rot=(0, 0, -PI / 2), zone='lash', sides=14)
    for k in range(4):
        a = k * TAU / 4 + 0.3
        c = (0.47, math.cos(a) * 0.235, math.sin(a) * 0.235)
        r.cyl(0.028, 0.09, (0.42, c[1], c[2]), RX, 'glass', sides=6, r2=0.018)
        D.tape(r, (0.5, c[1], c[2]), 'x', r=0.03, w=0.03, zone='tape', seed=k, tail=False)
    # the crystal on its bent stalk, taped and clamped
    D.pipe(b, [(0.34, 0, 0), (0.48, 0.02, 0.0), (0.58, -0.02, 0.0)], r=0.016, collar=False)
    b.cyl(0.05, 0.16, (0.66, -0.02, 0), RX, 'glow_teal', sides=5, r2=0.0)
    b.cyl(0.05, 0.05, (0.57, -0.02, 0), RX, 'glow_teal', sides=5, r2=0.03)
    D.tape(b, (0.58, -0.02, 0), 'x', r=0.04, w=0.04, seed=8)
    D.clamp(b, (0.44, 0.015, 0), 'x', r=0.017, ang=1.0)
    m.export()


def scanner():
    m = head('tool_scanner', 'scrap scanner: radio box, cracked readout, coat-hanger whip, headlamp dish on a fan hub')
    b = m.body
    flange(b, 12, 'chip_teal')
    # the old radio box: cut plates welded up, a louvre, a cracked readout taped in
    b.box((0.36, 0.22, 0.22), (0.25, 0, 0), zone='chip_cream', bevel=0.008)
    for sy in (1, -1):
        D.bead(b, [(0.075, sy * 0.105, 0.105), (0.43, sy * 0.105, 0.105)], r=0.006, seed=80 + sy)
    b.grille(0.16, 0.1, (0.17, -0.01, 0.112), zone='steel_dark', slats=5, frame='chip_teal')
    D.patch(b, (0.2, 0.111, 0.03), (-PI / 2, 0, 0.3), 0.15, 0.1, 'chip_red', seed=21)
    D.patch(b, (0.3, -0.04, -0.111), (0, PI, 0), 0.16, 0.1, 'raw_steel', seed=22)
    b.box((0.12, 0.07, 0.012), (0.34, 0.03, 0.112), zone='display')
    b.box((0.14, 0.012, 0.016), (0.34, 0.072, 0.114), (0, 0, 0.12), 'tape_black')
    b.box((0.012, 0.09, 0.016), (0.27, 0.03, 0.116), (0, 0, 0.1), 'tape_black')
    D.bolts(b, [(0.1, 0.07, 0.112), (0.42, 0.08, 0.112), (0.1, -0.08, 0.112), (0.42, -0.07, 0.112)], (0, 0, 1), seed=12, size=0.013)
    F.gauge(m, b, (0.42, -0.04, 0.11), (0, 0, 1), r=0.03, needle=0.3)
    D.pack(b, (0.25, -0.15, 0), (0.24, 0.08, 0.14), seed=12, zone='cell_wrap2')
    # the coat-hanger whip, a bead of solder at the top
    b.tube([(0.1, 0.11, -0.07), (0.08, 0.3, -0.08), (0.05, 0.52, -0.1)], 0.005, 'raw_steel', sides=4)
    b.cyl(0.014, 0.02, (0.05, 0.53, -0.1), zone='glow_red', sides=6)
    D.lash(b, (0.1, 0.13, -0.07), 'y', r=0.008, turns=3)
    # the jar-lid lens up front
    b.cyl(0.075, 0.04, (0.45, 0, 0), RX, 'tin', sides=10)
    b.cyl(0.06, 0.02, (0.475, 0, 0), RX, 'glass', sides=10)
    D.tape(b, (0.44, 0, 0), 'x', r=0.075, w=0.03, zone='tape_red', seed=12)
    # the mast and the turning dish
    D.pipe(b, [(0.3, 0.11, 0), (0.32, 0.26, 0.0), (0.36, 0.34, 0)], r=0.018)
    D.clamp(b, (0.31, 0.19, 0), 'y', r=0.018, ang=0.5)
    D.bead(b, ring((0.3, 0.112, 0), 'y', 0.022, 8), r=0.005, seed=81)
    t = m.part('turntable', pivot=(0.36, 0.34, 0))
    D.motor(t, (0.36, 0.37, 0), 'y', r=0.05, L=0.05, zone='motor_grey', fins=1, box=False)
    with t.at((0.36, 0.5, 0), (0, 0, -1.0)):
        t.lathe([(0.0, -0.04), (0.08, -0.03), (0.15, 0.01), (0.19, 0.06), (0.2, 0.08), (0.18, 0.08), (0.14, 0.04), (0.0, 0.0)], zone='chrome', sides=12)
        for k in range(3):
            a = k * TAU / 3
            t.tube([(math.cos(a) * 0.16, 0.06, math.sin(a) * 0.16), (0, 0.2, 0)], 0.004, 'raw_steel', sides=3)
        t.cyl(0.025, 0.05, (0, 0.21, 0), zone='brass', sides=6)
    t.box((0.03, 0.09, 0.03), (0.36, 0.43, 0), (0, 0, -1.0), 'raw_steel')
    m.export()


def sampler():
    m = head('tool_sampler', 'scrap sampler: bicycle-pump probe, pump motor and hose loop, tin carousel of jars, chitin grip')
    b = m.body
    flange(b, 14, 'chip_cream')
    # the backbone: an angle iron, the pump barrel clamped along it
    b.angle((0.04, -0.06, -0.06), (0.62, -0.06, -0.06), w=0.05, t=0.006, zone='raw_steel', up=(0, 0, 1))
    b.cyl(0.055, 0.46, (0.34, 0.02, 0), RX, 'chip_red', sides=10)
    b.cyl(0.06, 0.04, (0.12, 0.02, 0), RX, 'plastic_black', sides=10)
    for x in (0.22, 0.48):
        D.clamp(b, (x, 0.02, 0), 'x', r=0.055, ang=3.6)
    m.decal('stencil', (0.34, 0.02, 0.0551), normal=(0, 0, 1), size=(0.26, 0.075), text='PUMP', fg=0xe8e2cc, worn=0.6, zones=['chip_red'])
    # the pump motor on the far side, a hose loop to the probe
    D.motor(b, (0.3, -0.02, -0.13), 'x', r=0.05, L=0.12, zone='motor_grey', fins=2, seed=14)
    D.ztie(b, (0.3, -0.02, -0.13), 'x', r=0.062, ang=0.7)
    b.hose([(0.37, -0.04, -0.13), (0.46, -0.12, -0.1), (0.55, -0.06, -0.03), (0.62, 0.0, 0.0)], 0.012, 'rubber')
    # the probe: three pipe offcuts telescoped, a clamp at each step, a needle
    b.cyl(0.04, 0.2, (0.66, 0.02, 0), RX, 'raw_steel', sides=8)
    D.clamp(b, (0.6, 0.02, 0), 'x', r=0.055, ang=0.8)
    b.cyl(0.028, 0.24, (0.86, 0.02, 0), RX, 'chrome', sides=7)
    D.clamp(b, (0.75, 0.02, 0), 'x', r=0.04, ang=2.2)
    b.cyl(0.011, 0.26, (1.1, 0.02, 0), RX, 'raw_steel', sides=5)
    b.cyl(0.011, 0.06, (1.26, 0.02, 0), (0, 0, -PI / 2), 'chrome', sides=5, r2=0.0)
    D.lash(b, (0.98, 0.02, 0), 'x', r=0.028, turns=3)
    # the chitin grip under the barrel
    D.segs(b, (0.24, -0.04, 0), (0.18, -0.32, 0), r=0.028, n=3)
    D.bead(b, ring((0.24, -0.05, 0), 'y', 0.026, 8), r=0.006, seed=90)
    b.hose([(0.44, 0.08, 0.02), (0.44, 0.15, 0.06), (0.36, 0.2, 0.08)], 0.01, 'rubber')
    c = m.part('carousel', pivot=(0.3, 0.2, 0))
    D.can(c, (0.3, 0.2, 0), 'x', r=0.09, h=0.16, label=False, dent=False, seed=14)
    fl = ['fluid_green', 'fluid_amber', 'fluid_teal']
    for k in range(6):
        a = k * TAU / 6
        y, z = 0.2 + math.cos(a) * 0.11, math.sin(a) * 0.11
        c.cyl(0.03, 0.14, (0.3, y, z), RX, 'glass', sides=6)
        c.cyl(0.024, 0.08, (0.28, y, z), RX, fl[k % 3], sides=6)
        c.cyl(0.032, 0.02, (0.38, y, z), RX, 'tin' if k % 2 else 'plastic_red', sides=6)
    for x in (0.25, 0.35):
        c.cyl(0.145, 0.012, (x, 0.2, 0), RX, 'rubber', sides=10)
    m.export()


def seeder():
    m = head('tool_seeder', 'scrap seeder: tin-funnel hopper of seed, pipe auger housing, extinguisher air tank, planting bit')
    b = m.body
    flange(b, 16, 'chip_green')
    # the auger housing: a pipe welded to the flange stub, a crank motor on its back
    b.cyl(0.055, 0.6, (0.4, 0, 0), RX, 'pipe_rust', sides=8)
    D.bead(b, ring((0.11, 0, 0), 'x', 0.058, 10), r=0.006, seed=100)
    D.clamp(b, (0.55, 0, 0), 'x', r=0.055, ang=0.4)
    # the hopper: a tin funnel on a feed pipe, heaped with seed, wired to a cut-plate stay
    b.cyl(0.03, 0.16, (0.32, 0.12, 0), zone='raw_steel', sides=7)
    D.bead(b, ring((0.32, 0.05, 0), 'y', 0.033, 8), r=0.006, seed=101)
    b.lathe([(0.035, 0.0), (0.05, 0.02), (0.2, 0.16), (0.21, 0.19), (0.19, 0.19), (0.04, 0.035), (0.0, 0.035)], at=(0.32, 0.2, 0), zone='tin', sides=12)
    b.lathe([(0.19, 0.16), (0.12, 0.22), (0.0, 0.24)], at=(0.32, 0.2, 0), zone='gravel', sides=10)
    for k in range(5):
        a = k * 1.3
        b.cyl(0.014, 0.025, (0.32 + math.cos(a) * 0.09, 0.42, math.sin(a) * 0.09), (a, 0, 0.6), 'fabric_ochre', sides=5)
    D.cut(b, 0.08, 0.26, 0.012, (0.2, 0.18, -0.07), (0, 0, 0.5), 'chip_yellow', seed=17, holes=1)
    D.lash(b, (0.27, 0.3, -0.07), 'z', r=0.012, turns=3)
    # the air tank: a fire extinguisher in clamps under it, its gauge and a hose to the injector
    b.cyl(0.065, 0.34, (0.38, -0.13, 0.02), RX, 'chip_red', sides=10)
    b.cyl(0.065, 0.05, (0.575, -0.13, 0.02), RX, 'chip_red', sides=10, r2=0.03)
    b.cyl(0.02, 0.04, (0.61, -0.13, 0.02), RX, 'brass', sides=6)
    F.gauge(m, b, (0.63, -0.1, 0.03), (1, 0.3, 0.2), r=0.028, needle=0.7)
    for x in (0.3, 0.46):
        D.clamp(b, (x, -0.13, 0.02), 'x', r=0.065, ang=2.0)
        b.box((0.016, 0.1, 0.02), (x, -0.065, 0.02), zone='raw_steel')
    b.hose([(0.6, -0.15, 0.04), (0.72, -0.14, 0.06), (0.74, -0.05, 0.04)], 0.009, 'rubber')
    D.motor(b, (0.18, -0.02, 0.1), 'x', r=0.045, L=0.1, zone='motor_grey', fins=2, seed=16)
    D.ztie(b, (0.18, -0.02, 0.1), 'x', r=0.055, ang=0.4)
    # the injector nose: a reducer, two bent-nail soil prongs
    b.cyl(0.055, 0.08, (0.74, 0, 0), RX, 'greasy', sides=8, r2=0.035)
    for s in (-1, 1):
        b.tube([(0.74, -0.04, s * 0.04), (0.86, -0.08, s * 0.05), (0.96, -0.07, s * 0.05)], 0.006, 'raw_steel', sides=4)
    p = m.part('bit', pivot=(0.78, 0, 0))
    p.cyl(0.018, 0.24, (0.9, 0, 0), RX, 'raw_steel', sides=6)
    pts = []
    for i in range(20):
        t = i / 19
        a = t * TAU * 2.5
        pts.append((0.8 + t * 0.18, math.cos(a) * 0.035 * (1 - t * 0.4), math.sin(a) * 0.035 * (1 - t * 0.4)))
    p.tube(pts, 0.008, 'raw_steel', sides=4)
    p.cyl(0.018, 0.05, (1.04, 0, 0), (0, 0, -PI / 2), 'raw_steel', sides=6, r2=0.0)
    m.export()


def weld():
    m = head('tool_weld', 'scrap welder: plate transformer box, two odd gas bottles, brass regulator, gooseneck torch')
    b = m.body
    flange(b, 18, 'chip_yellow')
    # the transformer box: cut plates welded up, cooling holes, a salvaged fan on the near side
    b.box((0.3, 0.22, 0.22), (0.21, -0.02, 0), zone='chip_yellow', bevel=0.006)
    for sy, sz in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        D.bead(b, [(0.065, -0.02 + sy * 0.107, sz * 0.107), (0.355, -0.02 + sy * 0.107, sz * 0.107)], r=0.006, seed=110 + sy + sz * 2)
    b.grille(0.14, 0.12, (0.2, -0.03, -0.112), (0, PI, 0), zone='steel_dark', slats=5, frame='chip_yellow')
    D.patch(b, (0.12, -0.06, 0.11), (0, 0, 0.2), 0.1, 0.09, 'chip_teal', seed=19)
    D.patch(b, (0.3, -0.131, 0.0), (PI / 2, 0, 0), 0.14, 0.12, 'raw_steel', seed=20)
    b.cyl(0.08, 0.03, (0.22, -0.02, 0.125), RZ, 'plastic_black', sides=10)
    for k in range(5):
        a = k * TAU / 5
        b.box((0.06, 0.012, 0.006), (0.22 + math.cos(a) * 0.04, -0.02 + math.sin(a) * 0.04, 0.142), (0, 0, a + 0.4), 'raw_steel')
    b.cyl(0.02, 0.012, (0.22, -0.02, 0.146), RZ, 'brass', sides=6)
    m.decal('stencil', (0.21, 0.091, 0.0), normal=(0, 1, 0), size=(0.18, 0.08), up=(-1, 0, 0), text='HOT', fg=0x1e232c, worn=0.5, zones=['chip_yellow'])
    # two odd bottles on top: a propane cylinder and an extinguisher, strapped with tape, hose-clamped
    b.cyl(0.065, 0.3, (0.21, 0.155, -0.06), RX, 'chip_red', sides=10)
    b.lathe([(0.065, 0.0), (0.05, 0.035), (0.02, 0.05), (0.0, 0.05)], at=(0.36, 0.155, -0.06), rot=(0, 0, -PI / 2), zone='chip_red', sides=10)
    b.cyl(0.05, 0.34, (0.2, 0.14, 0.07), RX, 'chip_blue', sides=9)
    b.cyl(0.05, 0.04, (0.39, 0.14, 0.07), RX, 'chip_blue', sides=9, r2=0.02)
    for x in (0.12, 0.29):
        b.box((0.04, 0.12, 0.27), (x, 0.13, 0.0), (0.06, 0, 0), 'tape', bevel=0.003)
    D.clamp(b, (0.25, 0.155, -0.06), 'x', r=0.065, ang=1.2)
    # the brass regulator, a gauge, red and blue hoses to the torch
    b.box((0.05, 0.05, 0.05), (0.42, 0.155, -0.06), zone='brass', bevel=0.005)
    F.gauge(m, b, (0.42, 0.18, -0.06), (0, 1, 0), r=0.026, needle=0.55)
    b.hose([(0.445, 0.15, -0.06), (0.5, 0.1, -0.06), (0.52, 0.02, -0.02), (0.6, 0.0, -0.02)], 0.01, 'cable_red')
    b.hose([(0.41, 0.14, 0.07), (0.48, 0.08, 0.06), (0.52, 0.02, 0.02), (0.6, 0.0, 0.02)], 0.01, 'cable_blue')
    D.ztie(b, (0.52, 0.02, 0.0), (0, 1, 0), r=0.026, ang=0.2)
    # the ground clamp hanging on its cable
    b.hose([(0.3, -0.13, 0.08), (0.36, -0.26, 0.1), (0.42, -0.3, 0.08)], 0.008, 'cable_black')
    b.box((0.08, 0.02, 0.03), (0.45, -0.31, 0.08), (0, 0, -0.3), 'copper', bevel=0.003)
    b.box((0.08, 0.02, 0.03), (0.45, -0.335, 0.08), (0, 0, -0.1), 'copper', bevel=0.003)
    t = m.part('torch', pivot=(0.36, 0, 0))
    D.bead(t, ring((0.365, -0.02, 0), 'x', 0.035, 10), r=0.006, seed=111)
    D.pipe(t, [(0.36, -0.02, 0), (0.62, 0.0, 0.0), (0.86, -0.08, 0.0), (0.98, -0.18, 0.0)], r=0.024, collar=False)
    D.wrap(t, (0.46, -0.014, 0), (0.6, -0.002, 0), r=0.03, zone='leather', seed=4, turns=4)
    D.ztie(t, (0.455, -0.015, 0), 'x', r=0.034, ang=1.0)
    D.ztie(t, (0.605, -0.002, 0), 'x', r=0.034, ang=2.0)
    for i in range(4):
        x = 0.7 + i * 0.035
        y = -0.007 - (x - 0.62) * 0.33
        t.cyl(0.048, 0.012, (x, y, 0), (0, 0, PI / 2 + 0.32), 'raw_steel', sides=8)
    t.cyl(0.03, 0.1, (1.01, -0.215, 0), (0, 0, PI / 2 + 0.7), 'copper', sides=8, r2=0.02)
    t.cyl(0.018, 0.06, (1.06, -0.27, 0), (0, 0, PI / 2 + 0.7), 'glow_cyan', sides=6, r2=0.0)
    m.export()


ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
for fn in (drill, grab, cannon, carry, lift, scanner, sampler, seeder, weld):
    if not ONLY or fn.__name__ in ONLY:
        fn()
