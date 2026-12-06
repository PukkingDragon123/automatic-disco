"""Shared pieces of the factory machines (MODELS v9): the poured pad every machine stands on, the output chute on
the front, the intake hopper on the back and the status lamp. Positions match the old procedural models
(src/factory/models.ts pad / chute / intake / lamp) so belts, cables and smoke still meet them.

Game space: +Y up, +Z the machine's front (its output side), metres, origin at the base centre.
The status lamp is its own node 'lamp' (lens only, painted white-hot): the game tints it per instance with the
machine's status colour. Anchors: 'out' (the chute lip), 'in0'.. (intake mouths), 'smoke' where given.
"""
import math

from lib import PI, TAU


def pad(b, w, d, h=0.18):
    """a poured plinth: chamfered top edge, a steel bearing plate with anchor bolts at each corner, a drain grate and
    a hazard-painted kerb strip along the output face"""
    b.box((w - 0.04, h + 0.12, d - 0.04), at=(0, h / 2 - 0.06, 0), zone='concrete', bevel=0.035, open=())
    # kerb strip along the front (output) edge
    b.box((w - 0.24, 0.012, 0.12), at=(0, h + 0.006, d / 2 - 0.12), zone='hazard')
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.15), sz * (d / 2 - 0.15)
            b.box((0.14, 0.014, 0.14), at=(x, h + 0.007, z), zone='steel_dark', bevel=0.004)
            for ox in (-0.04, 0.04):
                b.bolt((x + ox, h + 0.014, z + ox * sx * sz), (0, 1, 0), 0.02)
    if w >= 2:
        gx, gz = -w / 2 + 0.34, -d / 2 + 0.28
        b.box((0.3, 0.01, 0.2), at=(gx, h + 0.002, gz), zone='steel_dark')
        b.box((0.26, 0.012, 0.16), at=(gx, h + 0.004, gz), zone='grate')


def chute(m, b, x, y, d):
    """the output chute on the front face: a folded steel trough on two side brackets, a rubber curtain at the lip"""
    z = d / 2 - 0.12
    with b.at((x, y, z), (0.35, 0, 0)):
        # trough: floor and folded side walls (a U section), lip rolled down
        b.sweep([(-0.21, 0.1), (-0.21, 0.0), (0.21, 0.0), (0.21, 0.1), (0.19, 0.1), (0.19, 0.02), (-0.19, 0.02), (-0.19, 0.1)],
                [(0, 0, -0.2), (0, 0, 0.18)], zone='steel', caps=True)
        b.box((0.44, 0.03, 0.03), at=(0, 0.0, 0.19), zone='steel_dark', bevel=0.006)
        for s in (-1, 1):
            b.bolts([(s * 0.215, 0.06, -0.1), (s * 0.215, 0.06, 0.08)], (s, 0, 0), 0.014)
        # rubber curtain strips hanging off the lip
        for k in range(4):
            b.box((0.095, 0.11, 0.008), at=(-0.15 + k * 0.1, -0.05, 0.205), zone='rubber')
    # brackets back to the machine
    for s in (-1, 1):
        b.square_tube((x + s * 0.2, y - 0.04, z - 0.14), (x + s * 0.2, y - 0.24, z - 0.24), 0.03, zone='paint_dark')
    m.anchor('out', (x, y + 0.05, z + 0.22))


def intake(m, b, x, y, d, name='in0', facing=-1):
    """an intake hopper on the back face (facing -1) or front: a square funnel with a bolted flange collar, a grille
    of flat bars over its mouth and a hazard band on the rim"""
    z = facing * (d / 2 - 0.22)
    s2 = math.sqrt(2)
    # funnel (a four-sided lathe: square sections), its neck and the flange collar
    b.lathe([(0, y - 0.2), (0.15 * s2, y - 0.2), (0.15 * s2, y - 0.12), (0.26 * s2, y + 0.13), (0.28 * s2, y + 0.13), (0.28 * s2, y + 0.17),
             (0.245 * s2, y + 0.17), (0.13 * s2, y - 0.07), (0, y - 0.07)], at=(x, 0, z), zone='paint_dark', sides=4, phase=PI / 4,
            zones=['steel_dark', 'steel_dark', 'paint_dark', 'steel_dark', 'steel_dark', 'steel_dark', 'rust', 'rust'])
    b.box((0.58, 0.012, 0.05), at=(x, y + 0.176, z - facing * 0.26), zone='hazard')
    for k in range(-2, 3):
        b.box((0.016, 0.02, 0.5), at=(x + k * 0.09, y + 0.17, z), zone='steel')
    b.box((0.5, 0.02, 0.016), at=(x, y + 0.172, z), zone='steel')
    for a in (-1, 1):
        for c in (-1, 1):
            b.bolt((x + a * 0.235, y + 0.17, z + c * 0.235), (0, 1, 0), 0.014)
    m.anchor(name, (x, y + 0.18, z))


def status_lamp(m, b, at, post=0.1):
    """the status beacon: a base flange on a short stem, a wire cage, the lens as its own node 'lamp' (tinted by the
    game: steady green working, blinking amber / red when something is wrong)"""
    x, y, z = at
    b.cyl(0.05, 0.016, at=(x, y - 0.075 - post, z), zone='steel_dark', sides=8)
    b.cyl(0.018, post, at=(x, y - 0.075 - post / 2, z), zone='steel_dark', sides=6)
    b.cyl(0.055, 0.03, at=(x, y - 0.06, z), zone='paint_dark', sides=8)
    for k in range(4):
        a = PI / 4 + k * PI / 2
        cx, cz = x + math.cos(a) * 0.056, z + math.sin(a) * 0.056
        b.box((0.008, 0.12, 0.008), at=(cx, y + 0.0, cz), zone='steel_dark')
    b.cyl(0.062, 0.012, at=(x, y + 0.066, z), zone='steel_dark', sides=8, caps=(True, True))
    lamp = m.part('lamp', pivot=(x, y, z))
    lamp.lathe([(0, y - 0.045), (0.045, y - 0.045), (0.045, y + 0.03), (0.03, y + 0.055), (0, y + 0.062)], at=(x, 0, z), zone='glow_white', sides=8)
    return lamp
