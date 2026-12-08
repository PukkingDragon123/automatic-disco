"""UNIT 07's ARM TOOLS, SCRAP-BUILT (V9.md 4.1: "Tools are DIY and weird"). The pod's arms swap these heads; each was
bodged from the wreck and the wilds (_diy kit: tape, wire lashings, mismatched bolts, tins, bent pipe, bone, chitin).
Every tool is built along +x from its mounting flange at x = 0 (the arm's wrist) to its working end; src/tools/models
fits it onto the tool's own frame and animates the named part:
  tool_drill   a soup-tin motor taped to a flange, a bent-pipe grab handle, a car battery in twine; part 'bit': a
               rebar auger with welded flights and a beast's tooth for a point (spins about x)
  tool_grab    a pipe arm, a coffee-tin palm, three bone fingers with chitin hooks hinged on wire lashings, rubber
               tendons back to a bicycle-brake lever; part 'claw' (the fingers: they flex)
  tool_cannon  a coilgun of mismatched pipe sections, six hand-wound copper coils, a gas-bottle accumulator under it,
               a bone stock, a bottle-bottom sight; part 'barrel' (recoils along x)
  tool_carry   a winch: two scrap-plate cheeks, part 'spool' (a tin wound with cable, spins about z), a pipe crank, a
               chitin hook on a shackle
  tool_lift    a tractor emitter: a hubcap dish, part 'ring' (a copper coil ring on bottle-glass insulators, spins
               about x), a glowing crystal taped to a bent stalk, a battery pack strapped behind
"""
import math

from lib import Model, PI, TAU
import _diy as D

MODELS = ['tool_drill', 'tool_grab', 'tool_cannon', 'tool_carry', 'tool_lift']
RX = (0, 0, PI / 2)
DENS = 28


def flange(b, seed):
    """the wrist flange: a scrap plate bolted on with whatever bolts were at hand"""
    b.cyl(0.13, 0.04, (0.02, 0, 0), RX, 'scrap_green', sides=8)
    D.bolts(b, [(0.045, math.cos(a) * 0.095, math.sin(a) * 0.095) for a in (0.3, 1.5, 2.6, 3.9, 5.1)], (1, 0, 0), seed=seed, size=0.016)


def drill():
    m = Model('tool_drill', density=DENS, max_atlas=256, ground=False, ao_dist=0.15, notes='scrap drill: tin motor, pipe handle, rebar auger, tooth tip')
    b = m.body
    flange(b, 3)
    D.can(b, (0.32, 0, 0), 'x', r=0.15, h=0.46, seed=2)
    D.tape(b, (0.17, 0, 0), 'x', r=0.15, w=0.06, seed=1)
    D.tape(b, (0.47, 0, 0), 'x', r=0.15, w=0.05, zone='tape_red', seed=2)
    # the bent-pipe grab handle over the top, lashed to the tin
    D.pipe(b, [(0.12, 0.13, 0.0), (0.16, 0.3, 0.02), (0.5, 0.31, 0.0), (0.56, 0.14, -0.02)], r=0.024)
    D.lash(b, (0.12, 0.15, 0.0), 'y', r=0.026, turns=4)
    D.lash(b, (0.56, 0.16, -0.02), 'y', r=0.026, turns=3)
    # a battery in twine on the side, its leads taped down
    b.box((0.2, 0.13, 0.09), (0.3, -0.05, 0.2), (0, 0.1, 0), 'plastic_black')
    b.box((0.04, 0.03, 0.03), (0.24, 0.03, 0.2), zone='brass')
    for x in (0.25, 0.36):
        b.cyl(0.075, 0.012, (x, -0.05, 0.2), RX, 'twine', sides=6)
    b.hose([(0.24, 0.04, 0.22), (0.2, 0.12, 0.17), (0.1, 0.1, 0.13)], 0.009, 'cable_red')
    b.hose([(0.4, 0.03, 0.22), (0.5, 0.1, 0.16), (0.6, 0.12, 0.1)], 0.009, 'cable_black')
    # the chuck: a rusty reducer, three set screws
    b.cyl(0.11, 0.12, (0.62, 0, 0), RX, 'pipe_rust', sides=7, r2=0.07)
    D.bolts(b, [(0.63, 0.1, 0.0), (0.63, -0.05, 0.08), (0.63, -0.05, -0.08)], (0, 1, 0), seed=5, size=0.014)
    # the auger: rebar shaft, welded flights, a tooth for a point
    p = m.part('bit', pivot=(0.68, 0, 0))
    p.cyl(0.028, 0.95, (1.15, 0, 0), RX, 'pipe', sides=6)
    pts = []
    for i in range(64):
        t = i / 63
        a = t * TAU * 4.5
        r = 0.1 * (1 - t * 0.55)
        pts.append((0.74 + t * 0.78, math.cos(a) * r, math.sin(a) * r))
    p.tube(pts, 0.016, 'steel', sides=4)
    D.claw(p, (1.6, 0, 0), (1.86, 0.02, 0), r=0.05, bend=(0, 0.03, 0), zone='bone')
    D.lash(p, (1.6, 0, 0), 'x', r=0.035, turns=3, zone='lash')
    m.decal('stencil', (0.32, 0.0, 0.1551), normal=(0, 0, 1), up=(0, 1, 0), size=(0.16, 0.08), text='SOUP', fg=0x2a323e, worn=0.5, zones=['tin_label'])
    m.export()


def grab():
    m = Model('tool_grab', density=DENS, max_atlas=256, ground=False, ao_dist=0.15, notes='scrap grabber: pipe arm, tin palm, bone fingers, chitin hooks')
    b = m.body
    flange(b, 4)
    D.pipe(b, [(0.04, 0, 0), (0.4, 0.03, 0.0), (0.72, -0.02, 0.0)], r=0.035)
    D.tape(b, (0.25, 0.015, 0), 'x', r=0.035, w=0.07, seed=3)
    # the brake lever and its tendons
    b.box((0.16, 0.025, 0.04), (0.33, 0.08, 0.0), (0, 0, 0.35), 'steel')
    b.cyl(0.02, 0.06, (0.27, 0.06, 0.0), (PI / 2, 0, 0), 'steel_dark', sides=6)
    D.can(b, (0.8, 0, 0), 'x', r=0.13, h=0.16, label=True, dent=True, seed=4)
    D.bolts(b, [(0.88, 0.1, 0.06), (0.88, -0.08, 0.09), (0.88, 0.02, -0.12)], (1, 0, 0), seed=7, size=0.014)
    c = m.part('claw', pivot=(0.88, 0, 0))
    for k in range(3):
        a = k * TAU / 3 + 0.4
        cy, cz = math.cos(a), math.sin(a)
        r0 = (0.9, cy * 0.12, cz * 0.12)
        r1 = (1.12, cy * 0.17, cz * 0.17)
        r2 = (1.3, cy * 0.09, cz * 0.09)
        D.bone(c, r0, r1, r=0.022)
        D.lash(c, r0, 'x', r=0.03, turns=2)
        D.claw(c, r1, (1.38, -cy * 0.01, -cz * 0.01), r=0.03, bend=(0.03, cy * 0.05, cz * 0.05))
        c.hose([(0.36, 0.08, 0.0), (0.6, cy * 0.12 + 0.05, cz * 0.12), (1.0, cy * 0.16, cz * 0.16)], 0.007, 'rubber')
    m.export()


def cannon():
    m = Model('tool_cannon', density=DENS, max_atlas=256, ground=False, ao_dist=0.15, notes='scrap coilgun: mismatched pipes, hand-wound coils, gas bottle, bone stock')
    b = m.body
    flange(b, 6)
    # the gas-bottle accumulator under the breech, in twine
    b.cyl(0.09, 0.5, (0.35, -0.13, 0), RX, 'scrap_yellow', sides=8)
    b.cyl(0.09, 0.05, (0.62, -0.13, 0), RX, 'scrap_yellow', sides=8, r2=0.03)
    b.cyl(0.03, 0.05, (0.66, -0.13, 0), RX, 'brass', sides=6)
    for x in (0.22, 0.48):
        b.cyl(0.1, 0.02, (x, -0.13, 0), RX, 'twine', sides=6)
    b.hose([(0.67, -0.13, 0), (0.75, -0.08, 0.05), (0.7, 0.0, 0.08)], 0.012, 'rubber')
    # the bone stock off the back of the breech
    D.bone(b, (0.1, 0.16, 0.0), (0.42, 0.13, 0.0), r=0.03)
    D.lash(b, (0.4, 0.12, 0.0), 'x', r=0.035, turns=3)
    p = m.part('barrel', pivot=(0.3, 0, 0))
    # mismatched barrel sections
    p.cyl(0.085, 0.4, (0.45, 0.02, 0), RX, 'pipe', sides=8)
    p.cyl(0.06, 0.5, (0.9, 0.02, 0), RX, 'pipe_rust', sides=7)
    p.cyl(0.07, 0.35, (1.32, 0.02, 0), RX, 'pipe', sides=8)
    p.cyl(0.11, 0.1, (1.52, 0.02, 0), RX, 'tin', sides=8, r2=0.075)       # a funnel muzzle brake
    for x in (0.66, 1.15):
        p.cyl(0.09, 0.05, (x, 0.02, 0), RX, 'pipe_rust', sides=6)
        D.bolts(p, [(x, 0.11, 0.0)], (0, 1, 0), seed=int(x * 10), size=0.014)
    # six hand-wound coils, uneven
    for i, x in enumerate((0.78, 0.86, 0.95, 1.03, 1.22, 1.38)):
        p.cyl(0.075 + (i % 2) * 0.008, 0.045, (x, 0.02, 0), RX, 'lash', sides=8)
    D.tape(p, (0.45, 0.02, 0), 'x', r=0.085, w=0.06, zone='tape_black', seed=6)
    p.hose([(0.78, 0.1, 0.0), (0.9, 0.16, 0.02), (1.38, 0.11, 0.0)], 0.008, 'cable_red')
    # the sight: a bent nail and a bottle bottom
    p.cyl(0.008, 0.1, (1.3, 0.13, 0), zone='steel', sides=4)
    p.cyl(0.04, 0.02, (0.55, 0.14, 0), RX, 'glass', sides=8)
    m.export()


def carry():
    m = Model('tool_carry', density=DENS, max_atlas=256, ground=False, ao_dist=0.15, notes='scrap winch: plate cheeks, tin spool, pipe crank, chitin hook')
    b = m.body
    flange(b, 8)
    D.pipe(b, [(0.04, 0, 0), (0.3, 0.02, 0.0)], r=0.035, collar=False)
    for sg in (-1, 1):
        b.prism([(0.08, -0.1), (0.3, -0.09), (0.32, 0.12), (0.1, 0.15)], 0.018, at=(0.28, 0.0, sg * 0.14), zone='scrap_teal' if sg > 0 else 'scrap_green')
        D.bolts(b, [(0.4, 0.1, sg * 0.15), (0.58, -0.05, sg * 0.15)], (0, 0, sg), seed=9 + sg, size=0.016)
    sp = m.part('spool', pivot=(0.48, 0.03, 0))
    D.can(sp, (0.48, 0.03, 0), 'z', r=0.1, h=0.24, label=False, dent=False, seed=5)
    for k in range(5):
        sp.cyl(0.108 + (k % 2) * 0.004, 0.035, (0.48, 0.03, -0.09 + k * 0.045), (PI / 2, 0, 0), 'cable_black', sides=8)
    # the crank on the near cheek
    D.pipe(b, [(0.48, 0.03, 0.16), (0.48, 0.03, 0.22), (0.62, 0.16, 0.22), (0.62, 0.16, 0.3)], r=0.016, collar=False)
    b.cyl(0.022, 0.08, (0.62, 0.16, 0.33), (PI / 2, 0, 0), 'wood', sides=6)
    # cable down to the shackle and the hook
    b.tube([(0.56, -0.05, 0.0), (0.72, -0.3, 0.0), (0.76, -0.5, 0.0)], 0.01, 'cable_black', sides=5)
    b.cyl(0.04, 0.012, (0.76, -0.53, 0.0), (PI / 2, 0, 0), 'steel_dark', sides=8)
    D.claw(b, (0.76, -0.56, 0.0), (0.9, -0.62, 0.0), r=0.04, bend=(0.0, -0.12, 0.0))
    D.lash(b, (0.76, -0.56, 0.0), 'y', r=0.03, turns=3)
    m.export()


def lift():
    m = Model('tool_lift', density=DENS, max_atlas=256, ground=False, ao_dist=0.15, notes='scrap tractor emitter: hubcap dish, coil ring on bottle insulators, taped crystal')
    b = m.body
    flange(b, 10)
    # the battery pack in twine behind the dish
    b.box((0.22, 0.16, 0.22), (0.18, 0, 0), zone='plastic_black')
    for x in (0.12, 0.24):
        b.cyl(0.135, 0.02, (x, 0, 0), RX, 'twine', sides=4, phase=PI / 4)
    b.hose([(0.18, 0.09, 0.05), (0.3, 0.16, 0.08), (0.4, 0.1, 0.05)], 0.01, 'cable_red')
    # the hubcap dish
    b.lathe([(0.0, 0.0), (0.12, 0.0), (0.24, 0.05), (0.3, 0.1), (0.31, 0.12), (0.29, 0.12), (0.22, 0.07), (0.0, 0.03)], at=(0.32, 0, 0), rot=(0, 0, -PI / 2), zone='tin', sides=10)
    D.bolts(b, [(0.34, math.cos(a) * 0.08, math.sin(a) * 0.08) for a in (0.0, 2.1, 4.2)], (1, 0, 0), seed=11, size=0.016)
    # the coil ring on its insulators
    r = m.part('ring', pivot=(0.5, 0, 0))
    r.lathe([(0.22, -0.03), (0.25, -0.03), (0.25, 0.03), (0.22, 0.03)], at=(0.5, 0, 0), rot=(0, 0, -PI / 2), zone='lash', sides=12)
    for k in range(4):
        a = k * TAU / 4 + 0.3
        c = (0.47, math.cos(a) * 0.235, math.sin(a) * 0.235)
        r.cyl(0.028, 0.08, (0.42, c[1], c[2]), RX, 'glass', sides=6, r2=0.018)
        D.tape(r, (0.5, c[1], c[2]), 'x', r=0.03, w=0.03, zone='tape', seed=k, tail=False)
    # the crystal on its bent stalk
    D.pipe(b, [(0.34, 0, 0), (0.48, 0.02, 0.0), (0.58, -0.02, 0.0)], r=0.016, collar=False)
    b.cyl(0.05, 0.16, (0.66, -0.02, 0), RX, 'glow_teal', sides=5, r2=0.0)
    b.cyl(0.05, 0.05, (0.57, -0.02, 0), RX, 'glow_teal', sides=5, r2=0.03)
    D.tape(b, (0.58, -0.02, 0), 'x', r=0.04, w=0.04, seed=8)
    m.export()


drill()
grab()
cannon()
carry()
lift()
