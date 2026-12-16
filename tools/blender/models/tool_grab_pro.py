"""THE CLAW, remade (tool remake sample): a realistic three-finger hydraulic grab, low poly, pixel-art texture.

    tools/blender/.venv/bin/python tools/blender/models/tool_grab_pro.py [out_dir]

Built along +x from its mounting flange at x = 0 (y up), as every tool head (src/tools/models fits it to the arm):
  - a machined MOUNTING FLANGE (six bolts) and a reducer collar;
  - a box-section BOOM, welded, with a gusset under its root;
  - a double-acting HYDRAULIC CYLINDER riding on the boom: yellow barrel, end glands, chrome rod, clevis pins;
    two pressure hoses run from the flange's ports to the barrel's ends with crimped brass fittings;
  - the WRIST HOUSING, a turned casting with three clevis lugs; the cylinder's rod drives the central ram;
  - part 'claw': three FINGERS on the lugs, each a pair of side plates to the knuckle, a curved hardened finger with
    a bolted wear tip and a gripping pad, and a push link from the ram's spider (they close together).
Paint: gunmetal structure, worn safety yellow on the moving parts (the one accent), chipped to steel where it is
handled and where it bites; grease in the joints. Every texture is crisp pixels from the master palette, no dither.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import lib  # noqa: E402
import tex  # noqa: E402
from lib import Model, PI, TAU  # noqa: E402

if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py'):
    lib.OUT = os.path.abspath(sys.argv[-1])

RX = (0, 0, PI / 2)       # a cylinder's axis (local y) onto x
Z = tex.Z
R = tex.ramp
# no-dither zones: flat planar tones, crisp clusters (the user's rule: no dither)
tex.ZONES.update({
    'cl_gun': Z(ramp=R('steel'), base=2.1, wear=0.18, bare=R('steel'), grime=0.6, noise=0.08, streaks=0.0, dither=0.0),
    'cl_yellow': Z(ramp=R('ochre'), base=3.5, wear=0.2, bare=R('steel'), grime=0.55, noise=0.06, streaks=0.0, dither=0.0),
    'cl_yellow_s': Z(ramp=R('ochre'), base=3.5, wear=0.05, edge=0.4, bare=R('steel'), grime=0.4, noise=0.05, streaks=0.0, dither=0.0),
    'cl_steel': Z(ramp=R('steel'), base=3.8, pat='brushed', wear=0.15, edge=1.2, grime=0.6, dither=0.0),
    'cl_dark': Z(ramp=R('steel'), base=1.7, pat='brushed', wear=0.2, edge=1.0, grime=0.7, noise=0.25, dither=0.0),
    'cl_chrome': Z(ramp=R('quartz'), base=3.8, pat='brushed', wear=0.0, edge=1.5, grime=0.25, dither=0.0),
    'cl_rubber': Z(ramp=R('basalt'), base=1.8, wear=0.0, edge=0.5, noise=0.2, grime=0.3, dither=0.0),
    'cl_brass': Z(ramp=R('brass'), base=3.3, pat='brushed', wear=0.1, edge=1.2, grime=0.6, dither=0.0),
    'cl_pad': Z(ramp=R('basalt'), base=2.2, pat='tread', wear=0.0, edge=0.4, grime=0.4, dither=0.0),
})


def ring_pts(x, r, n, a0=0.0):
    return [(x, math.cos(a0 + TAU * k / n) * r, math.sin(a0 + TAU * k / n) * r) for k in range(n)]


def add(a, b, k=1.0):
    return tuple(a[i] + b[i] * k for i in range(3))


def grab():
    m = Model('tool_grab', density=128, max_atlas=512, ground=False, ao_dist=0.12,
              notes='hydraulic three-finger grab: flange, box boom, cylinder and hoses, wrist housing, three fingers')
    b = m.body
    # ---- the mounting flange and reducer collar
    b.cyl(0.13, 0.03, (0.015, 0, 0), RX, 'cl_gun', sides=16, bevel=0.004)
    for p in ring_pts(0.031, 0.1, 6, 0.26):
        b.bolt(p, (1, 0, 0), 0.022, 'cl_dark', washer=True)
    b.lathe([(0.085, 0.0), (0.085, 0.012), (0.066, 0.03), (0.06, 0.07)], (0.03, 0, 0), (0, 0, -PI / 2), 'cl_gun', sides=12)
    # ---- the boom: welded box section with a gusset under its root
    b.square_tube((0.09, 0, 0), (0.64, 0, 0), s=0.082, zone='cl_gun', bevel=0.008)
    b.prism([(0.0, 0.0), (0.18, 0.0), (0.0, -0.075)], 0.014, (0.1, -0.041, 0.0), (0, 0, 0), 'cl_gun', bevel=0.002)
    # the cylinder's rear clevis on the boom, its pin
    for s in (-1, 1):
        b.box((0.05, 0.05, 0.01), (0.15, 0.06, s * 0.024), zone='cl_gun', bevel=0.003)
    b.cyl(0.01, 0.07, (0.15, 0.072, 0), (PI / 2, 0, 0), 'cl_steel', sides=8)
    # ---- the hydraulic cylinder: barrel, glands, rod
    cy = 0.1
    b.cyl(0.036, 0.02, (0.175, cy, 0), RX, 'cl_gun', sides=14, bevel=0.003)
    b.cyl(0.032, 0.22, (0.295, cy, 0), RX, 'cl_yellow_s', sides=14)
    b.cyl(0.038, 0.026, (0.415, cy, 0), RX, 'cl_gun', sides=14, bevel=0.003)
    b.cyl(0.015, 0.2, (0.528, cy, 0), RX, 'cl_chrome', sides=10)
    b.cyl(0.02, 0.03, (0.43, cy, 0), RX, 'cl_dark', sides=10)
    # ports and the two pressure hoses with crimped brass fittings
    for x in (0.2, 0.39):
        b.cyl(0.011, 0.03, (x, cy + 0.04, 0), (0, 0, 0), 'cl_brass', sides=6)
    b.hose([(0.035, 0.07, 0.06), (0.07, 0.14, 0.07), (0.15, 0.16, 0.03), (0.2, cy + 0.055, 0.0)], 0.011, 'cl_rubber')
    b.hose([(0.035, 0.05, -0.07), (0.1, 0.15, -0.08), (0.3, 0.18, -0.05), (0.39, cy + 0.055, 0.0)], 0.011, 'cl_rubber')
    for p in ((0.035, 0.07, 0.06), (0.035, 0.05, -0.07)):
        b.cyl(0.014, 0.026, add(p, (0.01, 0, 0)), RX, 'cl_brass', sides=6)
    # the rod end's clevis on the wrist
    for s in (-1, 1):
        b.box((0.05, 0.05, 0.01), (0.64, cy - 0.005, s * 0.022), zone='cl_gun', bevel=0.003)
    b.cyl(0.01, 0.06, (0.64, cy, 0), (PI / 2, 0, 0), 'cl_steel', sides=8)
    # ---- the wrist housing: a turned casting
    b.lathe([(0.0, 0.0), (0.075, 0.0), (0.1, 0.03), (0.118, 0.06), (0.118, 0.13), (0.1, 0.15), (0.05, 0.155), (0.0, 0.155)],
            (0.63, 0, 0), (0, 0, -PI / 2), 'cl_gun', sides=16)
    for p in ring_pts(0.7, 0.121, 8, 0.2):
        b.bolt(p, (0, p[1] / 0.121, p[2] / 0.121), 0.016, 'cl_dark')
    # ---- part 'claw': the ram's spider and the three fingers
    c = m.part('claw', pivot=(0.78, 0, 0))
    c.cyl(0.028, 0.07, (0.815, 0, 0), RX, 'cl_chrome', sides=10)
    c.cyl(0.04, 0.025, (0.85, 0, 0), RX, 'cl_dark', sides=6, bevel=0.003)
    for k in range(3):
        a = k * TAU / 3 + PI / 2
        d = (0.0, math.cos(a), math.sin(a))           # the finger's outward direction
        n = (0.0, -math.sin(a), math.cos(a))          # its hinge axis
        P = lambda x, r: (x, d[1] * r, d[2] * r)
        hinge_rot = (a, 0, 0)                         # cyl (local y) onto the hinge axis: rotate about x
        # the lug on the housing
        for s in (-1, 1):
            c.box((0.06, 0.04, 0.012), add(P(0.79, 0.1), n, s * 0.03), (a - PI / 2, 0, 0), 'cl_gun', bevel=0.003)
        c.cyl(0.012, 0.08, P(0.8, 0.105), hinge_rot, 'cl_steel', sides=8)
        # the side plates to the knuckle
        k0, k1 = P(0.8, 0.105), P(1.02, 0.185)
        for s in (-1, 1):
            c.sweep([(-0.005, -0.022), (0.005, -0.022), (0.005, 0.022), (-0.005, 0.022)],
                    [add(k0, n, s * 0.025), add(k1, n, s * 0.025)], 'cl_yellow', up=d)
        c.cyl(0.016, 0.075, k1, hinge_rot, 'cl_steel', sides=8)
        # the finger: a curved, tapered beam, hardened tip bolted on, a pad on its inner face
        path = [k1, P(1.13, 0.2), P(1.24, 0.17), P(1.32, 0.11), P(1.36, 0.06)]
        c.sweep([(-0.02, -0.024), (0.02, -0.024), (0.022, 0.0), (0.02, 0.024), (-0.02, 0.024), (-0.022, 0.0)],
                path, 'cl_yellow', up=d, scale=[1.0, 0.95, 0.85, 0.72, 0.6])
        tip0, tip1 = P(1.335, 0.085), P(1.39, 0.03)
        c.sweep([(-0.014, -0.014), (0.014, -0.014), (0.014, 0.014), (-0.014, 0.014)], [tip0, tip1], 'cl_dark', up=d, scale=[1.0, 0.35])
        c.bolt(add(P(1.3, 0.13), d, 0.0), d, 0.012, 'cl_dark')
        pad = [P(1.12, 0.175), P(1.22, 0.15)]
        c.sweep([(-0.016, -0.006), (0.016, -0.006), (0.016, 0.006), (-0.016, 0.006)], pad, 'cl_pad', up=d)
        # the push link from the spider to the finger
        c.tube([P(0.86, 0.04), P(1.06, 0.15)], 0.009, 'cl_chrome', sides=6)
        c.cyl(0.011, 0.03, P(1.06, 0.15), hinge_rot, 'cl_steel', sides=6)
    return m.export()


if __name__ == '__main__':
    grab()
