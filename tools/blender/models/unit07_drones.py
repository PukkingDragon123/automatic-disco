"""UNIT 07's DRONES (src/colony/drones.ts: the scout and the carrier), built at size 1 (the game scales them by
DRONE_DEF[kind].size) about the hull's centre, +z forward. src/colony/unit07Glb.ts hangs them in place of the stand-in.
unit07_survey   the survey drone: a light quad on carbon arms, open two-blade props over brushless motors, a GPS puck
                and whip antennas, skids, a stabilised camera ball under the nose
  rotor0..3     the props (part nodes about each motor's shaft: they spin about y)
  gimbal        the camera yoke and ball (pivot at its pan bearing)
unit07_hauler   the hauler drone: a box-frame chassis with four ducted fans, battery packs slung either side, a
                winch drum under the belly
  rotor0..3     the five-blade fans inside the ducts
  hook          the hook block on the winch line (pivot where the line meets it: the game lowers it)
  anchor carry  where a load hangs from the hook
"""
import math

from lib import Model
import tex

MODELS = ['unit07_survey', 'unit07_hauler']

# the drones' white enamel: worn at the edges, cleaner across the panels than the stock paint at this density
tex.ZONES['u7_white'] = tex.Z(ramp=tex.ramp('snow'), base=3.7, wear=0.22, bare=tex.ramp('steel'), grime=0.25)
BOLT = dict(hi=0xa3aaab, lo=0x2a2f32)
ARM = 0.62


def corners():
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        yield i, math.sin(a) * ARM, math.cos(a) * ARM


def prop(p, c, r, blades, zone, pitch=0.3, chord=0.05):
    """blades about c in the xz plane, each a thin twisted slab"""
    for k in range(blades):
        a = math.tau * k / blades
        with p.at(c, (0, a, 0)):
            p.box((r - 0.03, 0.008, chord), at=((r + 0.03) / 2, 0, 0), rot=(pitch, 0, 0), zone=zone, bevel=0.002)


def survey():
    m = Model('unit07_survey', density=48, max_atlas=256, ground=False, ao_dist=0.2)
    b = m.body
    import _detail as D   # hero pass (V9 4.1): the pod's signal enamels
    D.recolor(m, {'paint_orange': 'enamel_orange', 'paint_yellow': 'enamel_yellow'})
    # the fuselage: a chamfered white hull, the orange canopy over the electronics, a battery sled underneath
    b.box((0.36, 0.14, 0.62), at=(0, 0, 0), zone='u7_white', bevel=0.04)
    b.box((0.3, 0.07, 0.44), at=(0, 0.09, -0.03), zone='paint_orange', bevel=0.03)
    b.box((0.24, 0.07, 0.36), at=(0, -0.1, -0.04), zone='paint_dark', bevel=0.015)
    b.box((0.2, 0.05, 0.03), at=(0, 0.02, 0.31), zone='glass_dark')
    b.box((0.06, 0.02, 0.01), at=(0.1, 0.03, 0.31), zone='glow_green')
    b.cyl(0.05, 0.03, at=(0, 0.14, -0.12), zone='plastic_white', sides=10)
    b.cyl(0.05, 0.01, at=(0, 0.16, -0.12), zone='paint_dark', sides=10)
    for s in (-1, 1):
        b.tube([(s * 0.1, 0.12, -0.2), (s * 0.12, 0.34, -0.26)], 0.004, zone='steel_dark', sides=4)
    m.decal('stencil', (0, 0.1251, 0.05), normal=(0, 1, 0), up=(0, 0, 1), size=(0.24, 0.12), text='07', fg=0x1c1e20, scale=1, worn=0.2, zones=['paint_orange'])
    for i, x, z in corners():
        # carbon arm, the motor bell with its cooling slots, an LED under the tip (green to port, red to starboard)
        b.square_tube((math.copysign(0.12, x), 0.0, math.copysign(0.2, z)), (x * 0.95, 0.02, z * 0.95), s=0.04, zone='composite')
        b.cyl(0.05, 0.06, at=(x, 0.04, z), zone='steel_dark', sides=10)
        b.cyl(0.045, 0.03, at=(x, 0.085, z), zone='paint_orange', sides=10)
        b.cyl(0.012, 0.012, at=(x * 1.04, -0.03, z * 1.04), zone='glow_green' if x < 0 else 'glow_red', sides=6)
        r = m.part('rotor%d' % i, pivot=(x, 0.11, z))
        r.cyl(0.02, 0.03, at=(x, 0.11, z), zone='steel', sides=6)
        prop(r, (x, 0.11, z), 0.25, 2, 'plastic_black', pitch=0.28 if i % 2 else -0.28, chord=0.045)
    # skids
    for s in (-1, 1):
        for zz in (-0.16, 0.16):
            b.tube([(s * 0.13, -0.05, zz), (s * 0.2, -0.24, zz * 1.2)], 0.009, zone='steel', sides=5)
        b.tube([(s * 0.2, -0.24, -0.27), (s * 0.2, -0.24, 0.27)], 0.012, zone='rubber', sides=6)
    # the camera: a yoke under the nose, the ball, its lens and ring light
    g = m.part('gimbal', pivot=(0, -0.08, 0.2))
    g.cyl(0.035, 0.03, at=(0, -0.08, 0.2), zone='steel_dark', sides=8)
    for s in (-1, 1):
        g.box((0.012, 0.1, 0.04), at=(s * 0.075, -0.13, 0.2), zone='steel_dark', bevel=0.004)
    g.lathe([(0, -0.065), (0.045, -0.05), (0.065, 0.0), (0.045, 0.05), (0, 0.065)], at=(0, -0.17, 0.2), zone='paint_dark', sides=10)
    g.cyl(0.03, 0.02, at=(0, -0.17, 0.265), rot=(math.pi / 2, 0, 0), zone='glass_dark', sides=10)
    g.cyl(0.036, 0.006, at=(0, -0.17, 0.258), rot=(math.pi / 2, 0, 0), zone='glow_cyan', sides=10)
    m.anchor('cam', (0, -0.17, 0.28))
    m.export()


def hauler():
    m = Model('unit07_hauler', density=40, max_atlas=512, ground=False, ao_dist=0.25)
    b = m.body
    import _detail as D   # hero pass (V9 4.1): the pod's signal enamels
    D.recolor(m, {'paint_orange': 'enamel_orange', 'paint_yellow': 'enamel_yellow'})
    # the chassis: two box rails and cross members, a deck plate, the avionics box on top
    for s in (-1, 1):
        b.box((0.06, 0.1, 0.92), at=(s * 0.22, 0, 0), zone='paint_yellow', bevel=0.01)
    for z in (-0.38, 0.0, 0.38):
        b.box((0.38, 0.06, 0.06), at=(0, 0, z), zone='paint_yellow', bevel=0.008)
    b.box((0.44, 0.02, 0.86), at=(0, 0.06, 0), zone='tread')
    b.box((0.3, 0.14, 0.4), at=(0, 0.14, -0.08), zone='paint_dark', bevel=0.02)
    b.box((0.12, 0.05, 0.03), at=(0, 0.13, 0.125), zone='glow_green')
    b.grille(0.2, 0.08, at=(0, 0.14, -0.2801), rot=(0, math.pi, 0))
    m.decal('hazard', (0, 0.0, 0.4801), normal=(0, 0, 1), size=(0.4, 0.06), zones=['paint_yellow'])
    m.decal('stencil', (0.2501, 0.0, 0.0), normal=(1, 0, 0), up=(0, 1, 0), size=(0.5, 0.14), text='U07-H', fg=0x1c1e20, scale=1, worn=0.3, zones=['paint_yellow'])
    # battery packs slung either side
    for s in (-1, 1):
        b.box((0.12, 0.14, 0.5), at=(s * 0.33, -0.04, 0.02), zone='paint_dark', bevel=0.015)
        m.rivet_line((s * 0.391, 0.02, -0.2), (s * 0.391, 0.02, 0.24), step=0.11, **BOLT)
    # the ducts: a white lathe ring each on a strut, the motor on a spider inside
    for i, x, z in corners():
        b.square_tube((math.copysign(0.25, x), 0.0, math.copysign(0.3, z)), (x * 0.62, 0.03, z * 0.62), s=0.06, zone='paint_yellow')
        b.lathe([(0.27, -0.08), (0.3, -0.06), (0.3, 0.07), (0.27, 0.09), (0.25, 0.07), (0.25, -0.06), (0.27, -0.08)], at=(x, 0.04, z), zone='u7_white', sides=20)
        b.cyl(0.05, 0.12, at=(x, 0.04, z), zone='steel_dark', sides=8)
        for k in range(3):
            a = math.tau * k / 3 + 0.4
            with b.at((x, -0.01, z), (0, a, 0)):
                b.box((0.2, 0.015, 0.02), at=(0.15, 0, 0), zone='steel_dark')
        r = m.part('rotor%d' % i, pivot=(x, 0.05, z))
        r.cyl(0.035, 0.03, at=(x, 0.05, z), zone='steel', sides=8)
        prop(r, (x, 0.05, z), 0.235, 5, 'steel', pitch=0.35 if i % 2 else -0.35, chord=0.05)
        b.cyl(0.014, 0.014, at=(x * 1.43, 0.04, z * 1.43), zone='glow_green' if x < 0 else 'glow_red', sides=6)
    # skids, the winch under the belly
    for s in (-1, 1):
        for zz in (-0.3, 0.3):
            b.tube([(s * 0.22, -0.05, zz), (s * 0.3, -0.32, zz * 1.1)], 0.015, zone='steel', sides=5)
        b.tube([(s * 0.3, -0.32, -0.42), (s * 0.3, -0.32, 0.42)], 0.02, zone='steel', sides=6)
    b.cyl(0.07, 0.26, at=(0, -0.12, 0.12), rot=(0, 0, math.pi / 2), zone='steel_dark', sides=10)
    b.cyl(0.074, 0.18, at=(0, -0.12, 0.12), rot=(0, 0, math.pi / 2), zone='cable_black', sides=10)
    for s in (-1, 1):
        b.box((0.02, 0.18, 0.18), at=(s * 0.14, -0.1, 0.12), zone='paint_yellow', bevel=0.01)
    b.box((0.1, 0.1, 0.12), at=(0.2, -0.1, 0.12), zone='paint_dark', bevel=0.01)
    b.box((0.08, 0.05, 0.08), at=(0, -0.2, 0.0), zone='steel_dark', bevel=0.01)      # the fairlead the line runs through
    # the hook block: a yellow block with its sheave pin, a swivel, the hook with its safety latch
    h = m.part('hook', pivot=(0, -0.5, 0))
    h.box((0.16, 0.14, 0.1), at=(0, -0.57, 0), zone='paint_yellow', bevel=0.02)
    h.cyl(0.02, 0.18, at=(0, -0.56, 0), rot=(0, 0, math.pi / 2), zone='steel', sides=6)
    h.cyl(0.025, 0.06, at=(0, -0.67, 0), zone='steel_dark', sides=6)
    hk = [(0.0, -0.7, 0.0), (0.0, -0.76, 0.0), (0.045, -0.81, 0.0), (0.06, -0.87, 0.0), (0.02, -0.91, 0.0), (-0.04, -0.89, 0.0), (-0.06, -0.84, 0.0)]
    h.tube(hk, 0.016, zone='steel', sides=6)
    h.box((0.008, 0.06, 0.012), at=(-0.03, -0.79, 0), rot=(0, 0, -0.5), zone='paint_red')
    m.decal('hazard', (0, -0.57, 0.0501), normal=(0, 0, 1), size=(0.15, 0.1), zones=['paint_yellow'])
    m.anchor('carry', (0, -0.86, 0), parent='hook')
    m.export()


survey()
hauler()
