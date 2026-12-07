"""CYBER LIMBS (the biological limb is cut below where it leaves the body; the runtime hides it from the cut down):
  cy_hydfore / cy_hydhind  Hydraulic Forelegs / Hind Legs.
     g_cuff    GIRTH on the stump (the LEG tube: z down the limb, 0 the cut, x round it from the front): the clamp
               band of segments bolted into the bone, the stapled scar above it, a bloodied bandage wrap
     socket    RIGID (local +y down the limb from the rim at y = 0, radius 0.09 at the rim): the cup the stump sits in
     strut     STRETCH: the boxed leg member (one per segment, cup -> knee -> hock -> fetlock)
     hub       RIGID (axis x): the knee / hock bearing
     barrel, rod  STRETCH: the hydraulic ram across each joint (barrel on the upper member, rod on the lower)
     foot      RIGID: the steel foot, the ground at y = 0, the ankle pin at y = FOOT_Y, +z forward
  cy_digclaw  Digging Claws: g_cuff and socket at the wrist, housing STRETCH (the powered wrist down to the fetlock),
     claws RIGID (like foot): a palm and three hardened scoop blades raking forward to the ground.
"""
import math

from lib import Model, PI, TAU
import _cyber as K

MODELS = ['cy_hydfore', 'cy_hydhind', 'cy_digclaw']
FOOT_Y = 0.12


def foot(m, at, r=0.07):
    p = m.part('foot', pivot=at)
    x, y, z = at
    # the ankle clevis and pin
    for sg in (-1, 1):
        p.box((0.016, 0.09, 0.07), (x + sg * 0.04, y + FOOT_Y - 0.01, z), zone='cy_frame', bevel=0.004)
    p.cyl(0.016, 0.11, (x, y + FOOT_Y, z), (0, 0, PI / 2), 'cy_steel', sides=6)
    p.box((0.07, 0.05, 0.08), (x, y + FOOT_Y - 0.045, z), zone='cy_paint', bevel=0.008)
    # the pad: a steel shoe with a rubber tread sole, a toe cap and three blunt claws
    p.lathe([(r * 1.05, y + 0.0), (r * 1.1, y + 0.02), (r * 0.95, y + 0.05), (r * 0.6, y + 0.07)], at=(x, 0, z + 0.02), zone='cy_frame', sides=10)
    p.cyl(r * 1.08, 0.018, (x, y + 0.009, z + 0.02), zone='tread', sides=10)
    for k in (-1, 0, 1):
        p.prism([(-0.012, 0.0), (0.012, 0.0), (0.006, 0.07), (-0.006, 0.07)], 0.025, at=(x + k * 0.035, y + 0.018, z + r * 0.95 + 0.02), rot=(-PI / 2 + 0.25, 0, 0), zone='cy_steel')
    m.decal('hazard', (x, y + 0.035, z + 0.02 + r * 1.07), normal=(0, 0, 1), size=(r * 1.5, 0.02), zones=['cy_frame'])
    return p


def hydraulic(name, hind):
    m = Model(name, density=56, max_atlas=256, ground=False, ao_dist=0.12, notes='hydraulic replacement leg (the stump cup, struts, hubs, rams, foot)')
    # the body: the label plate the runtime does not place (a stencilled service tag riveted to the cuff's front)
    b = m.body
    K.plate(b, K.rrect(0.05, 0.06, 0.3, 1), 0.004, at=(0, 0.026, 0.0), zone='cy_steel', rings=1, step=0.04)
    K.limb_cuff(m, seed=2 if hind else 1)
    K.socket_cup(m, (1.0, 0.0, 0.0))
    K.strut(m, (1.5, 0.0, 0.0), r=0.05 if hind else 0.045, label='H7' if hind else 'F7')
    K.hub(m, (2.0, 0.0, 0.0), r=0.065 if hind else 0.06)
    K.piston(m, (2.5, 0.0, 0.0), r=0.032 if hind else 0.028)
    foot(m, (3.2, 0.0, 0.0), r=0.08 if hind else 0.07)
    m.export()


def digclaw():
    m = Model('cy_digclaw', density=56, max_atlas=256, ground=False, ao_dist=0.12, notes='digging claws (wrist cuff, cup, powered housing, scoop claws)')
    b = m.body
    K.plate(b, K.rrect(0.05, 0.06, 0.3, 1), 0.004, at=(0, 0.026, 0.0), zone='cy_steel', rings=1, step=0.04)
    K.limb_cuff(m, seed=3)
    K.socket_cup(m, (1.0, 0.0, 0.0))
    # the powered wrist: a motor housing down the cannon with its gear hub
    X = 1.5
    h = m.part('housing', pivot=(X, 0, 0))
    L = K.STRETCH_L
    h.box((0.1, L * 0.9, 0.11), (X, L * 0.5, 0.0), zone='cy_paint', bevel=0.012)
    h.cyl(0.05, 0.13, (X, L * 0.75, 0.0), (0, 0, PI / 2), 'cy_frame', sides=10)
    for sg in (-1, 1):
        h.cyl(0.03, 0.02, (X + sg * 0.072, L * 0.75, 0.0), (0, 0, PI / 2), 'cy_steel', sides=8)
    for i in range(5):
        h.box((0.11, 0.008, 0.02), (X, L * (0.15 + i * 0.1), -0.06), zone='cy_frame')
    h.hose([(X + 0.05, L * 0.1, 0.05), (X + 0.07, L * 0.4, 0.06), (X + 0.05, L * 0.7, 0.05)], 0.012, 'cy_rubber')
    m.decal('stencil', (X + 0.051, L * 0.4, 0.0), normal=(1, 0, 0), up=(0, 1, 0), size=(0.1, 0.12), text='DC', fg=0x1e232c, worn=0.3, zones=['cy_paint'])
    m.decal('hazard', (X, L * 0.08, 0.056), normal=(0, 0, 1), size=(0.09, 0.03), zones=['cy_paint'])
    # the claws: a palm on the ankle pin and three scoop blades raking forward and down to the ground
    X = 2.2
    c = m.part('claws', pivot=(X, 0, 0))
    for sg in (-1, 1):
        c.box((0.016, 0.1, 0.08), (X + sg * 0.05, FOOT_Y - 0.01, 0.0), zone='cy_frame', bevel=0.004)
    c.cyl(0.018, 0.13, (X, FOOT_Y, 0.0), (0, 0, PI / 2), 'cy_steel', sides=6)
    c.box((0.16, 0.05, 0.12), (X, FOOT_Y - 0.05, 0.03), zone='cy_paint', bevel=0.01)
    for k in (-1, 0, 1):
        x = X + k * 0.055
        # a blade: three tapering hardened segments curling forward and down, its edge bright
        pts = [(x, FOOT_Y - 0.06, 0.07), (x + k * 0.01, FOOT_Y - 0.06, 0.16), (x + k * 0.015, 0.05, 0.23), (x + k * 0.016, 0.0, 0.25)]
        c.sweep([(-0.022, -0.01), (0.022, -0.01), (0.016, 0.012), (-0.016, 0.012)], pts, 'cy_steel', scale=[1.0, 0.9, 0.7, 0.3], up=(0, 1, 0))
        c.box((0.03, 0.012, 0.04), (x, FOOT_Y - 0.04, 0.11), zone='cy_frame')
    m.decal('hazard', (X, FOOT_Y - 0.02, 0.091), normal=(0, 0, 1), size=(0.14, 0.025), zones=['cy_paint'])
    m.export()


hydraulic('cy_hydfore', False)
hydraulic('cy_hydhind', True)
digclaw()
