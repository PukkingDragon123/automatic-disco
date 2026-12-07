"""TOOL ARMS (cy_drill, cy_saw, cy_welder, cy_gripper; catalog slot 'tool'). Two ways onto a body:
  SHOULDER  a boom like an excavator's on the right shoulder of a quadruped: body WRAP the shoulder's mounting plate
            (bolted into the shoulder blade, stapled and bandaged scar), m_turret MOUNT the slewing ring and the yoke
            (anchor shoulder: the boom's pin), boom and fore STRETCH the two booms, hub RIGID the elbow bearing,
            barrel / rod STRETCH the elbow ram, tool RIGID the tool head (local +y out along the tool from the wrist at
            y = 0, x the wrist pin's axis, z the tool's 'up').
  LIMB      in place of a forearm (a spliced extra arm, a biped's arm): the cy_stump cuff and cup at the elbow, fore
            STRETCH from the cup to the wrist, tool at the wrist.
Tools: a fluted rock drill; a guarded circular saw; an arc welder with its gas bottles and shield; a three-finger
gripper (two fingers and an opposed thumb, curled: a walking arm knuckles on them).
"""
import math

from lib import Model, PI, TAU
import _cyber as K

MODELS = ['cy_drill', 'cy_saw', 'cy_welder', 'cy_gripper']


def turret(m, top):
    t = m.part('m_turret', pivot=(0, top, 0))
    t.cyl(0.1, 0.03, (0, top + 0.015, 0), zone='cy_frame', sides=12)
    t.cyl(0.105, 0.012, (0, top + 0.036, 0), zone='cy_steel', sides=12)
    t.cyl(0.085, 0.05, (0, top + 0.067, 0), zone='cy_paint', sides=12)
    for sg in (-1, 1):
        t.prism([(-0.07, 0.0), (0.07, 0.0), (0.05, 0.11), (-0.04, 0.12)], 0.022, at=(sg * 0.06, top + 0.09, 0.0), rot=(0, PI / 2, 0), zone='cy_paint')
        t.cyl(0.035, 0.03, (sg * 0.075, top + 0.17, 0.0), (0, 0, PI / 2), 'cy_frame', sides=8)
    t.cyl(0.04, 0.08, (-0.11, top + 0.05, -0.04), zone='cy_frame', sides=8)
    for i in range(3):
        t.cyl(0.046, 0.008, (-0.11, top + 0.03 + i * 0.025, -0.04), zone='cy_steel', sides=8)
    K.gland(t, (0.0, top + 0.05, -0.09), (0, 0, -1), r=0.014)
    m.decal('hazard', (0, top + 0.067, 0.0851), normal=(0, 0, 1), size=(0.12, 0.03), zones=['cy_paint'])
    m.anchor('shoulder', (0, top + 0.17, 0.0), parent='m_turret')
    m.anchor('port', (0, top + 0.05, -0.12), parent='m_turret')


def wrist(p, x0):
    p.cyl(0.05, 0.05, (x0, 0.025, 0.0), zone='cy_frame', sides=10)
    p.cyl(0.055, 0.01, (x0, 0.055, 0.0), zone='cy_steel', sides=10)


def drill(p, m, x0):
    wrist(p, x0)
    p.cyl(0.07, 0.16, (x0, 0.14, 0.0), zone='cy_paint', sides=10)
    for i in range(4):
        p.cyl(0.074, 0.01, (x0, 0.08 + i * 0.03, 0.0), zone='cy_frame', sides=10)
    p.cyl(0.05, 0.05, (x0, 0.245, 0.0), zone='cy_frame', sides=8, r2=0.04)
    # the fluted bit: twisted square steps tapering to the point
    for k in range(5):
        r0, r1 = 0.032 - k * 0.006, 0.032 - (k + 1) * 0.006
        p.cyl(r0, 0.06, (x0, 0.3 + k * 0.06, 0.0), zone='cy_steel', sides=4, r2=max(0.004, r1), phase=k * 0.5)
    p.led((x0 + 0.05, 0.16, 0.05), 0.012, 'red', (0.7, 0, 0.7))
    m.decal('stencil', (x0 + 0.0, 0.14, 0.0701), normal=(0, 0, 1), up=(0, 1, 0), size=(0.13, 0.1), text='RD', fg=0x1e232c, worn=0.3, zones=['cy_paint'])


def saw(p, m, x0):
    wrist(p, x0)
    p.box((0.1, 0.16, 0.12), (x0, 0.14, 0.0), zone='cy_paint', bevel=0.012)
    p.cyl(0.03, 0.08, (x0, 0.24, 0.0), (0, 0, PI / 2), 'cy_frame', sides=8)
    # the blade: a toothed steel disc on the arbor (its axis along x)
    n = 24
    pts = []
    for i in range(n * 2):
        a = TAU * i / (n * 2)
        r = 0.2 if i % 2 == 0 else 0.185
        pts.append((math.cos(a) * r, math.sin(a) * r))
    p.prism(pts, 0.006, at=(x0 + 0.03, 0.3, 0.0), rot=(0, PI / 2, 0), zone='cy_steel')
    p.cyl(0.05, 0.012, (x0 + 0.03, 0.3, 0.0), (0, 0, PI / 2), 'cy_frame', sides=8)
    # the guard over the top half and the riving knife
    p.lathe([(0.0, -0.035), (0.215, -0.035), (0.225, -0.03), (0.225, 0.03), (0.215, 0.035), (0.0, 0.035)], at=(x0 + 0.03, 0.3, 0.0), rot=(0, 0, PI / 2), zone='cy_paint', sides=12, angle=PI, phase=PI / 2)
    m.decal('hazard', (x0 + 0.03, 0.3, 0.226), normal=(0, 0, 1), size=(0.06, 0.12), zones=['cy_paint'])
    m.decal('warn', (x0 + 0.066, 0.36, 0.1), normal=(1, 0, 0), size=(0.07, 0.07))


def welder(p, m, x0):
    wrist(p, x0)
    p.box((0.1, 0.1, 0.1), (x0, 0.11, 0.0), zone='cy_paint', bevel=0.01)
    # two gas bottles strapped along the head
    for sg, z in ((-1, 'cy_paint'), (1, 'cy_brass')):
        p.cyl(0.032, 0.22, (x0 + sg * 0.075, 0.16, -0.04), zone=z, sides=8)
        p.cyl(0.012, 0.03, (x0 + sg * 0.075, 0.285, -0.04), zone='cy_steel', sides=6)
        p.box((0.2, 0.012, 0.075), (x0, 0.12, -0.04), zone='cy_frame')
    # the torch neck, its nozzle, the arc's glow
    p.tube([(x0, 0.16, 0.0), (x0, 0.28, 0.02), (x0, 0.36, 0.07)], 0.016, 'cy_frame', sides=6, bend=0.04)
    p.cyl(0.018, 0.05, (x0, 0.38, 0.085), (0.75, 0, 0), 'cy_brass', sides=8, r2=0.012)
    p.cyl(0.009, 0.014, (x0, 0.402, 0.105), (0.75, 0, 0), 'cy_led_cyan', sides=6)
    # the blast shield
    p.box((0.14, 0.09, 0.006), (x0, 0.27, 0.075), rot=(0.4, 0, 0), zone='cy_lens')
    p.box((0.15, 0.1, 0.004), (x0, 0.27, 0.07), rot=(0.4, 0, 0), zone='cy_frame', open=('pz', 'nz'))
    p.hose([(x0 - 0.075, 0.27, -0.04), (x0 - 0.03, 0.3, 0.0), (x0, 0.29, 0.02)], 0.007, 'cable_red')
    m.decal('stencil', (x0 + 0.0501, 0.11, 0.0), normal=(1, 0, 0), up=(0, 1, 0), size=(0.2, 0.1), text='ARC', fg=0x1e232c, worn=0.3, zones=['cy_paint'])


def gripper(p, m, x0):
    """a heavy three-finger grab, sized like a great ape's hand: a slab palm on the wrist bearing, two fingers and an
    opposed thumb of boxed phalanges curled in (knuckles out: a walking arm knuckles on them), pin joints, a hose to
    the palm cylinder"""
    wrist(p, x0)
    p.cyl(0.078, 0.09, (x0, 0.1, 0.0), zone='cy_paint', sides=12)
    p.box((0.18, 0.055, 0.14), (x0, 0.165, 0.0), zone='cy_frame', bevel=0.01)
    p.cyl(0.03, 0.12, (x0 + 0.07, 0.11, -0.04), (0, 0, 0), 'cy_steel', sides=8)
    def finger(x, sg):
        a0 = (x, 0.185, sg * 0.05)
        a1 = (x, 0.28, sg * 0.068)
        a2 = (x, 0.34, sg * 0.03)
        a3 = (x, 0.35, -sg * 0.03)
        for (a, b, r, z) in ((a0, a1, 0.03, 'cy_paint'), (a1, a2, 0.026, 'cy_frame'), (a2, a3, 0.022, 'cy_steel')):
            p.square_tube(a, b, s=r * 1.6, zone=z, up=(1, 0, 0))
        for q in (a1, a2):
            p.cyl(0.026, 0.062, q, (0, 0, PI / 2), 'cy_steel', sides=6)
    finger(x0 - 0.05, 1)
    finger(x0 + 0.05, 1)
    finger(x0, -1)
    p.led((x0 + 0.08, 0.12, 0.05), 0.012, 'green', (0.7, 0, 0.7))
    m.decal('stencil', (x0 + 0.0, 0.1, 0.0781), normal=(0, 0, 1), up=(0, 1, 0), size=(0.2, 0.09), text='GR3', fg=0x1e232c, worn=0.3, zones=['cy_paint'])


def build(name, head):
    m = Model(name, density=56, max_atlas=256, ground=False, ao_dist=0.12, notes='tool arm: shoulder plate, turret, booms, elbow ram, cuff and cup for a limb, ' + head.__name__)
    b = m.body
    o, top = K.mount_plate(b, m, 0.26, 0.3, t=0.014, bolts=8, scar=0.03, staples=2, bandages=2, seed=len(name))
    turret(m, top)
    K.strut(m, (1.5, 0.0, 0.0), r=0.05, name='boom', label='07')
    K.strut(m, (2.0, 0.0, 0.0), r=0.04, name='fore')
    K.hub(m, (2.5, 0.0, 0.0), r=0.055, w=0.12)
    K.piston(m, (3.0, 0.0, 0.0), r=0.024)
    X = 3.8
    p = m.part('tool', pivot=(X, 0, 0))
    head(p, m, X)
    m.export()


build('cy_drill', drill)
build('cy_saw', saw)
build('cy_welder', welder)
build('cy_gripper', gripper)
