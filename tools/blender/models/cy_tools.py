"""TOOL ARMS (cy_drill, cy_saw, cy_welder, cy_gripper; catalog slot 'tool'). Two ways onto a body:
  SHOULDER  a boom like an excavator's on the right shoulder of a quadruped: body WRAP the shoulder's mounting plate
            (bolted into the shoulder blade, stapled and bandaged scar), m_turret MOUNT the slewing ring and the yoke
            (anchor shoulder: the boom's pin), boom and fore STRETCH the two booms, hub RIGID the elbow bearing,
            barrel / rod STRETCH the elbow ram, tool RIGID the tool head (local +y out along the tool from the wrist at
            y = 0, x the wrist pin's axis, z the tool's 'up').
  LIMB      in place of a forearm (a spliced extra arm, a biped's arm): the cy_stump cuff and cup at the elbow, fore
            STRETCH from the cup to the wrist, tool at the wrist.
Tools (V9.md 4.1, DIY and weird, the _diy scrap kit): a tin-motor drill with a rebar bit and a tooth point; a scavenged
blade under half a hubcap; an arc welder of odd gas bottles in twine with a pipe torch; a three-finger gripper of
bone and pipe with chitin nails and wire-lashed knuckles (curled: a walking arm knuckles on them).
"""
import math

from lib import Model, PI, TAU
import _cyber as K
import _diy as D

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
    p.cyl(0.05, 0.05, (x0, 0.025, 0.0), zone='cy_frame', sides=8)
    p.cyl(0.056, 0.012, (x0, 0.055, 0.0), zone='pipe_rust', sides=6)


def drill(p, m, x0):
    """a finned motor out of a washing machine, hose-clamped into a cut-plate saddle, a battery taped to its flank; a
    twisted rebar bit with welded flights and a tooth lashed to its point"""
    wrist(p, x0)
    D.bead(p, [(x0 + math.cos(a) * 0.053, 0.05, math.sin(a) * 0.053) for a in [k * TAU / 8 for k in range(9)]], r=0.005, seed=1)
    D.cut(p, 0.16, 0.1, 0.012, (x0, 0.12, -0.08), (0, 0, 0), 'chip_yellow', seed=3, holes=1)
    D.motor(p, (x0, 0.16, 0.0), 'y', r=0.07, L=0.15, zone='motor_grey', fins=3, seed=3)
    D.clamp(p, (x0, 0.12, 0.0), 'y', r=0.077, ang=2.6)
    D.clamp(p, (x0, 0.2, 0.0), 'y', r=0.077, ang=2.9)
    D.pack(p, (x0 + 0.1, 0.15, 0.0), (0.12, 0.05, 0.08), rot=(0, 0, PI / 2), cells=3, seed=3)
    p.cyl(0.045, 0.04, (x0, 0.275, 0.0), zone='greasy', sides=7, r2=0.032)
    pts = []
    for i in range(22):
        t = i / 21
        a = t * TAU * 3
        r = 0.04 * (1 - t * 0.5)
        pts.append((x0 + math.cos(a) * r, 0.3 + t * 0.22, math.sin(a) * r))
    p.tube(pts, 0.01, 'raw_steel', sides=4)
    p.cyl(0.013, 0.26, (x0, 0.42, 0.0), zone='raw_steel', sides=5)
    D.claw(p, (x0, 0.52, 0.0), (x0 + 0.01, 0.62, 0.0), r=0.026, bend=(0.015, 0, 0), zone='bone')
    D.lash(p, (x0, 0.52, 0.0), 'y', r=0.02, turns=3)
    p.hose([(x0 + 0.1, 0.22, 0.03), (x0 + 0.08, 0.26, 0.06), (x0 + 0.03, 0.19, 0.075)], 0.007, 'cable_red')
    D.ztie(p, (x0 + 0.095, 0.24, 0.04), (0, 1, 0), r=0.01)


def saw(p, m, x0):
    """a scavenged blade on a pipe arbor, driven by a salvaged motor on a welded plate bracket, a guard cut from a
    hubcap and wired on, a bone grip wound in tape"""
    wrist(p, x0)
    D.cut(p, 0.12, 0.2, 0.012, (x0 - 0.03, 0.17, -0.05), (0, 0, 0), 'chip_red', seed=5, holes=2)
    D.bead(p, [(x0 - 0.08, 0.06, -0.044), (x0 + 0.02, 0.06, -0.044)], r=0.005, seed=5)
    D.motor(p, (x0, 0.14, 0.02), 'y', r=0.06, L=0.12, zone='chip_teal', fins=2, seed=5)
    D.clamp(p, (x0, 0.15, 0.02), 'y', r=0.067, ang=0.6)
    p.cyl(0.022, 0.1, (x0, 0.24, 0.0), (0, 0, PI / 2), 'raw_steel', sides=6)
    n = 16
    pts = []
    for i in range(n * 2):
        a = TAU * i / (n * 2)
        r = 0.19 if i % 2 == 0 else 0.165
        pts.append((math.cos(a) * r, math.sin(a) * r))
    p.prism(pts, 0.008, at=(x0 + 0.035, 0.3, 0.0), rot=(0, PI / 2, 0), zone='raw_steel')
    D.bolts(p, [(x0 + 0.045, 0.3, 0.0)], (1, 0, 0), seed=2, size=0.022)
    p.cyl(0.03, 0.01, (x0 + 0.04, 0.3, 0.0), (0, 0, PI / 2), 'brass', sides=6)
    # the guard: half a hubcap, wired on, not quite straight
    p.lathe([(0.0, -0.03), (0.2, -0.03), (0.215, -0.02), (0.215, 0.025), (0.0, 0.025)], at=(x0 + 0.035, 0.31, 0.0), rot=(0.08, 0, PI / 2), zone='chip_yellow', sides=10, angle=PI * 0.9, phase=PI / 2)
    D.lash(p, (x0 + 0.03, 0.2, 0.05), 'z', r=0.02, turns=3)
    D.bone(p, (x0 - 0.04, 0.1, -0.07), (x0 - 0.06, 0.28, -0.12), r=0.016)
    D.wrap(p, (x0 - 0.045, 0.15, -0.085), (x0 - 0.055, 0.24, -0.11), r=0.016, seed=5, turns=3)
    m.decal('warn', (x0 + 0.066, 0.36, 0.1), normal=(1, 0, 0), size=(0.07, 0.07))


def welder(p, m, x0):
    """an arc welder: a cut-plate box with a patch welded on, two odd gas bottles hose-clamped to it, a bent pipe
    torch, a jar-lid shield"""
    wrist(p, x0)
    p.box((0.1, 0.1, 0.1), (x0, 0.11, 0.0), zone='chip_teal', bevel=0.006)
    D.patch(p, (x0 + 0.051, 0.1, 0.0), (0, PI / 2, 0), 0.06, 0.06, 'raw_steel', seed=7, t=0.006, r=0.004)
    for sg, z, rr in ((-1, 'chip_yellow', 0.03), (1, 'chip_red', 0.036)):
        p.cyl(rr, 0.22, (x0 + sg * 0.075, 0.16, -0.04), zone=z, sides=8)
        p.cyl(0.012, 0.03, (x0 + sg * 0.075, 0.285, -0.04), zone='brass', sides=5)
        D.clamp(p, (x0 + sg * 0.075, 0.2, -0.04), 'y', r=rr, ang=1.6, w=0.01)
    p.box((0.2, 0.014, 0.085), (x0, 0.1, -0.04), zone='tape')
    D.pipe(p, [(x0, 0.16, 0.0), (x0, 0.28, 0.02), (x0, 0.36, 0.07)], r=0.014, collar=False)
    D.wrap(p, (x0, 0.24, 0.012), (x0, 0.3, 0.03), r=0.016, zone='leather', seed=7, turns=3)
    p.cyl(0.018, 0.05, (x0, 0.38, 0.085), (0.75, 0, 0), 'copper', sides=6, r2=0.012)
    p.cyl(0.009, 0.014, (x0, 0.402, 0.105), (0.75, 0, 0), 'cy_led_cyan', sides=6)
    p.cyl(0.07, 0.008, (x0, 0.27, 0.075), (0.4 + PI / 2, 0, 0), 'cy_lens', sides=8)
    p.cyl(0.075, 0.006, (x0, 0.27, 0.07), (0.4 + PI / 2, 0, 0), 'tin', sides=8)
    p.hose([(x0 - 0.075, 0.27, -0.04), (x0 - 0.03, 0.3, 0.0), (x0, 0.29, 0.02)], 0.007, 'cable_red')
    D.ztie(p, (x0 - 0.035, 0.298, -0.005), (1, 0, 0.6), r=0.008)


def gripper(p, m, x0):
    """a heavy three-finger grab, sized like a great ape's hand: a welded cut-plate palm on a motor-tin wrist, two
    bone-and-pipe fingers and an opposed thumb curled in (knuckles out: a walking arm knuckles on them), chitin
    nails, wire-lashed and bolted knuckles"""
    wrist(p, x0)
    D.can(p, (x0, 0.1, 0.0), 'y', r=0.075, h=0.09, label=True, seed=8)
    D.clamp(p, (x0, 0.1, 0.0), 'y', r=0.078, ang=1.0)
    D.cut(p, 0.2, 0.16, 0.05, (x0, 0.165, 0.0), (PI / 2, 0, 0), 'chip_green', seed=9, holes=0)
    D.bead(p, [(x0 - 0.06, 0.142, 0.07), (x0 + 0.06, 0.142, 0.07)], r=0.005, seed=9)
    D.bolts(p, [(x0 - 0.06, 0.165, 0.071), (x0 + 0.05, 0.165, 0.071), (x0, 0.165, -0.071)], (0, 0, 1), seed=3, size=0.012)

    def finger(x, sg, k):
        a0 = (x, 0.185, sg * 0.05)
        a1 = (x, 0.28, sg * 0.068)
        a2 = (x, 0.34, sg * 0.03)
        a3 = (x, 0.35, -sg * 0.03)
        p.square_tube(a0, a1, s=0.045, zone='chip_orange', up=(1, 0, 0))
        p.cyl(0.01, 0.06, a1, (0, 0, PI / 2), 'steel_dark' if k else 'brass', sides=6)
        D.bone(p, a1, a2, r=0.018)
        D.claw(p, a2, a3, r=0.02, bend=(0, 0.02, 0))
        if k == 2:
            D.lash(p, a1, 'x', r=0.028, turns=2)
    finger(x0 - 0.05, 1, 0)
    finger(x0 + 0.05, 1, 1)
    finger(x0, -1, 2)
    p.led((x0 + 0.08, 0.12, 0.05), 0.012, 'green', (0.7, 0, 0.7))


def build(name, head):
    m = Model(name, density=40, max_atlas=256, ground=False, ao_dist=0.12, notes='tool arm: shoulder plate, turret, booms, elbow ram, cuff and cup for a limb, ' + head.__name__)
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
    m.export(decimate=0.8 if name in ('cy_gripper', 'cy_drill') else None)  # the claws and the auger run them past 2000 tris


build('cy_drill', drill)
build('cy_saw', saw)
build('cy_welder', welder)
build('cy_gripper', gripper)
