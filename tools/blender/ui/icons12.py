"""THE HUD ICONS, MADE IN BLENDER (polish 4): the V1 HUD's always-visible icons as low-poly models with the kit's
texel-snapped worn paint, metal, brass, rubber and glass, shot in tools12.py's item rig (one 3/4 key from the top left,
a fill, 64 x 64, a 32-colour palette, a black outline and a dark ink line between parts), readable at HUD size.

    tools/blender/.venv/bin/python tools/blender/ui/icons12.py [ids...]      -> tools/icons/blender/<id>.png, then src/ui/icons8/bl.gen.ts

ids: bolt battery crate pod worker heart o2 meal badge lock close dock_build dock_lab dock_path gear
     dock_beasts dock_troops pause x1 x2 x3 globe lake building coins drone flask beast rival peak fall spring geyser
     cave pass vent ore crystal danger (polish 5)
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402,F401
import tools12 as T  # noqa: E402
from tools12 import M, box, cable, cone, cyl, rod, torus, job  # noqa: E402,F401
from _ind import circle, fastener, prism, rect, sphere  # noqa: E402

T.JOBS.clear()
VIEW = {}


def vcyl(name, r, y0, y1, mat, n=10, x=0.0, z=0.0):
    """an upright cylinder from y0 to y1"""
    return cone(name, r, r, (x, y0, z), (x, y1, z), mat, n)


def zcyl(name, r, z0, z1, mat, n=8, x=0.0, y=0.0):
    """a cylinder facing the viewer (along z)"""
    return cone(name, r, r, (x, y, z0), (x, y, z1), mat, n)


def view(rot):
    def deco(fn):
        VIEW[fn.__name__] = rot
        return fn
    return deco


@job
@view((0.35, -0.5, 0.0))
def bolt():
    m = M()
    pts = [(-0.1, 0.7), (0.32, 0.7), (0.08, 0.16), (0.36, 0.16), (-0.24, -0.72), (-0.04, -0.1), (-0.32, -0.1)]
    prism('bolt', pts, -0.09, 0.09, m['yel'])
    prism('back', [(x + 0.06, y - 0.06) for x, y in pts], -0.13, -0.09, m['dk'])


@job
@view((0.4, -0.45, 0.0))
def battery():
    m = M()
    vcyl('cell', 0.3, -0.5, 0.5, m['dk'])
    for y0 in (0.5, -0.56):
        vcyl('cap', 0.32, y0, y0 + 0.06, m['brushed'])
    vcyl('term', 0.12, 0.56, 0.66, m['br'], n=8)
    box('win', 0.2, 0.62, 0.04, (0, -0.02, 0.29), m['glass'])
    for k in range(4):
        box('bar', 0.14, 0.1, 0.02, (0, -0.24 + k * 0.14, 0.3), m['goo'])
    vcyl('band', 0.31, 0.31, 0.41, m['yel'])


@job
@view((0.5, -0.6, 0.0))
def crate():
    m = M()
    box('box', 1.2, 0.62, 0.6, (0, 0, 0), m['olv'], ch=0.04)       # a steel ammo box
    box('lid', 1.24, 0.12, 0.64, (0, 0.34, 0), m['dk'], ch=0.02)
    for x in (-0.42, 0.42):
        box('latch', 0.12, 0.2, 0.06, (x, 0.18, 0.31), m['brushed'])
    rod('handle', 0.03, (-0.2, 0.42, 0), (0.2, 0.42, 0), m['rub'])
    box('sten', 0.5, 0.12, 0.01, (0, -0.06, 0.305), m['yel'])


@job
@view((0.35, -0.5, 0.0))
def pod():
    m = M()
    sphere('dome', 0.55, (0, 0.05, 0), m['bone'], seg=12).scale = (1, 0.9, 1)
    vcyl('belt', 0.57, -0.06, 0.06, m['org'], n=12)
    box('hatch', 0.26, 0.3, 0.05, (0, -0.08, 0.54), m['dk'])
    for a in (-0.7, 0.7):
        rod('leg', 0.05, (0.42 * math.sin(a), -0.3, 0.3 * math.cos(a)), (0.68 * math.sin(a), -0.72, 0.5 * math.cos(a)), m['st'])
        sphere('foot', 0.08, (0.68 * math.sin(a), -0.74, 0.5 * math.cos(a)), m['dk'], seg=6)
    rod('ant', 0.02, (0.1, 0.5, 0), (0.18, 0.86, 0), m['st'])
    sphere('anttip', 0.05, (0.18, 0.88, 0), m['red'], seg=6)


@job
@view((0.2, -0.45, 0.0))
def worker():
    m = M()
    box('torso', 0.9, 0.5, 0.42, (0, -0.48, 0), m['cloth'], ch=0.08)   # a work jacket
    box('strap', 0.12, 0.52, 0.02, (-0.18, -0.46, 0.22), m['olv'])
    sphere('head', 0.26, (0, 0.1, 0.02), m['bone'], seg=10)
    sphere('helm', 0.3, (0, 0.2, 0), m['bone'], seg=10).scale = (1, 0.72, 1)
    box('visor', 0.36, 0.1, 0.08, (0, 0.08, 0.24), m['glass'])
    zcyl('lamp', 0.06, 0.22, 0.3, m['lamp'], n=6, y=0.34)


@job
@view((0.25, -0.35, 0.0))
def heart():
    m = M()
    pts = []
    for i in range(24):                                              # the heart outline, cut from plate and bevelled
        t = math.tau * i / 24
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((x / 22, y / 22 + 0.08))
    prism('heart', pts, -0.12, 0.12, m['red'])
    prism('back', [(x * 1.08 + 0.03, y * 1.08 - 0.04) for x, y in pts], -0.18, -0.12, m['dk'])
    sphere('shine', 0.09, (-0.3, 0.34, 0.1), m['bone'], seg=6).scale = (1.2, 0.8, 0.4)
    fastener('hex', (0.0, -0.05, 0.13), 0.06, m['br'], m['well'])


@job
@view((0.4, -0.5, 0.0))
def o2():
    m = M()
    vcyl('tank', 0.26, -0.55, 0.4, m['blu'])
    sphere('top', 0.26, (0, 0.4, 0), m['blu'], seg=10)
    vcyl('valve', 0.08, 0.6, 0.78, m['br'], n=6)
    rod('wheel', 0.04, (-0.16, 0.8, 0), (0.16, 0.8, 0), m['red'])
    sphere('gauge', 0.1, (0.18, 0.62, 0.1), m['brushed'], seg=8)
    vcyl('band', 0.27, -0.15, -0.05, m['yel'])


@job
@view((0.55, -0.5, 0.0))
def meal():
    m = M()
    vcyl('tin', 0.4, -0.3, 0.3, m['st'], n=12)
    vcyl('label', 0.41, -0.18, 0.18, m['red'], n=12)
    vcyl('lid', 0.36, 0.3, 0.33, m['brushed'], n=12)
    torus('ring', 0.1, 0.02, (0.16, 0.34, 0.1), m['brushed'], axis='Y', seg=10, tube=4)
    rod('spoon', 0.03, (-0.1, 0.3, -0.1), (-0.5, 0.86, -0.1), m['brushed'])


@job
@view((0.3, -0.4, 0.0))
def badge():
    m = M()
    pts = []
    for i in range(10):
        r = 0.62 if i % 2 == 0 else 0.28
        a = math.pi / 2 + i * math.tau / 10
        pts.append((r * math.cos(a), r * math.sin(a)))
    prism('star', pts, -0.06, 0.06, m['br'])
    prism('disc', circle(0.22, 12), 0.06, 0.1, m['red'])


@job
@view((0.3, -0.45, 0.0))
def lock():
    m = M()
    box('body', 0.8, 0.6, 0.34, (0, -0.25, 0), m['br'], ch=0.06)
    torus('shackle', 0.26, 0.07, (0, 0.12, 0), m['brushed'], axis='Z', seg=12, tube=6)
    box('keyhole', 0.08, 0.18, 0.02, (0, -0.26, 0.17), m['well'])


@job
@view((0.3, -0.4, 0.0))
def close():
    m = M()
    prism('disc', circle(0.6, 12), -0.1, 0.06, m['red'])
    prism('rim', circle(0.66, 12), -0.14, -0.06, m['dk'])
    for a in (0.785, -0.785):
        o = box('x', 0.7, 0.16, 0.06, (0, 0, 0.09), m['bone']); o.rotation_euler = (0, 0, a)


@job
@view((0.25, -0.5, 0.0))
def dock_build():
    m = M()
    sphere('shell', 0.6, (0, 0, 0), m['yel'], seg=12).scale = (1, 0.7, 1.05)   # a hard hat
    vcyl('brim', 0.78, -0.03, 0.03, m['yel'], n=12)
    box('ridge', 0.14, 0.12, 1.1, (0, 0.4, 0), m['yel'])
    zcyl('lamp', 0.13, 0.52, 0.68, m['dk'], y=0.18)
    zcyl('lens', 0.09, 0.68, 0.71, m['lamp'], y=0.18)
    rod('cable', 0.025, (0.12, 0.18, 0.55), (0.5, 0.08, 0.35), m['well'])


@job
@view((0.35, -0.5, 0.0))
def dock_lab():
    m = M()
    for y0 in (-0.6, 0.5):
        vcyl('cap', 0.36, y0 - 0.07, y0 + 0.07, m['dk'])
    vcyl('glass', 0.3, -0.53, 0.43, m['glass'])
    vcyl('fluid', 0.26, -0.53, 0.18, m['goo'])
    sphere('spec', 0.12, (0, -0.1, 0), m['bone'], seg=8)
    for a in range(3):
        rod('post', 0.03, (0.33 * math.cos(a * 2.1), -0.55, 0.33 * math.sin(a * 2.1)), (0.33 * math.cos(a * 2.1), 0.45, 0.33 * math.sin(a * 2.1)), m['brushed'])
    torus('bail', 0.22, 0.03, (0, 0.62, 0), m['brushed'], axis='Y', seg=10, tube=4)


@job
@view((0.45, -0.3, 0.0))
def dock_path():
    m = M()
    prism('case', circle(0.6, 14), -0.08, 0.06, m['br'])           # a brass pocket compass
    prism('face', circle(0.5, 14), 0.06, 0.08, m['bone'])
    torus('bow', 0.13, 0.04, (0, 0.7, 0), m['br'], axis='Y', seg=10, tube=4)
    vcyl('crown', 0.07, 0.58, 0.68, m['br'], n=6)
    prism('n', [(0.0, 0.42), (0.06, 0.0), (-0.06, 0.0)], 0.09, 0.11, m['red'])
    prism('s', [(0.0, -0.42), (0.06, 0.0), (-0.06, 0.0)], 0.09, 0.11, m['brushed'])
    sphere('hub', 0.05, (0, 0, 0.11), m['br'], seg=6)
    for k in range(4):
        a = k * math.pi / 2
        box('tick', 0.04, 0.1, 0.01, (0.4 * math.cos(a), 0.4 * math.sin(a), 0.085), m['dk']).rotation_euler = (0, 0, a)


@job
@view((0.0, 0.0, 0.2))
def gear():
    m = M()
    pts = []
    for i in range(32):
        a = i * math.tau / 32
        r = 0.62 if (i // 2) % 2 == 0 else 0.48
        pts.append((r * math.cos(a), r * math.sin(a)))
    prism('gear', pts, -0.1, 0.1, m['brushed'])
    prism('hub', circle(0.22, 10), 0.1, 0.16, m['dk'])
    prism('axle', circle(0.08, 6), 0.16, 0.2, m['br'])



# ------------------------------------------------------------------ polish 5: the beasts bay, troops, time keys, map and empire
def thin(name, col, seed=3):
    """paint for a thin plate (a flag, a sign, a film of water): wear only right at its edges"""
    from _ind import worn
    return worn(name, col, P=2.0, seed=seed, wear=0.6, edge=0.03)


WATER = '#3d6f8e'
@job
@view((0.25, -0.55, 0.0))
def dock_beasts():
    """a stiltwool, the first beast a colony pens: wool body, long legs, a halter and lead rope, a brass ear tag"""
    m = M()
    for x, y, r in ((-0.18, 0.12, 0.3), (0.12, 0.14, 0.32), (0.0, 0.3, 0.26), (0.3, 0.08, 0.22), (-0.38, 0.06, 0.2)):
        sphere('wool', r, (x, y, 0), m['bone'], seg=8)
    for x, z in ((-0.36, 0.1), (-0.2, -0.12), (0.26, 0.12), (0.38, -0.1)):
        rod('leg', 0.045, (x, -0.05, z), (x + 0.02, -0.78, z), m['dk'])
        box('hoof', 0.1, 0.06, 0.1, (x + 0.02, -0.8, z), m['rub'])
    rod('neck', 0.09, (0.36, 0.26, 0), (0.56, 0.64, 0), m['bone'])
    box('head', 0.3, 0.16, 0.16, (0.66, 0.68, 0), m['cloth'], ch=0.04)
    for z in (-0.06, 0.06):
        box('ear', 0.06, 0.14, 0.03, (0.58, 0.8, z), m['cloth'])
    box('halter', 0.04, 0.18, 0.18, (0.62, 0.68, 0), m['rub'])
    cable('rope', 0.022, [(0.64, 0.6, 0.09), (0.6, 0.34, 0.16), (0.74, 0.0, 0.2)], m['tape'])
    box('tag', 0.05, 0.06, 0.02, (0.6, 0.76, 0.08), m['br'])


@job
@view((0.4, -0.45, 0.0))
def dock_troops():
    """a guard's steel helmet: stencilled band, chin strap, a clipped-on radio with its whip aerial"""
    m = M()
    sphere('shell', 0.56, (0, -0.05, 0), m['olv'], seg=12).scale = (1, 0.78, 1)
    vcyl('brim', 0.62, -0.12, -0.05, m['olv'], n=12)
    vcyl('band', 0.565, 0.02, 0.12, m['dk'], n=12)
    box('sten', 0.24, 0.07, 0.01, (0, 0.07, 0.565), m['yel'])
    rod('strap', 0.02, (-0.5, -0.12, 0.1), (0, -0.48, 0.3), m['rub'])
    rod('strap', 0.02, (0.5, -0.12, 0.1), (0, -0.48, 0.3), m['rub'])
    box('radio', 0.16, 0.22, 0.1, (0.56, 0.0, 0.1), m['dk'], ch=0.02)
    rod('whip', 0.012, (0.6, 0.1, 0.1), (0.72, 0.62, 0.1), m['st'])


def _tri(name, x, mat, back):
    pts = [(x - 0.2, -0.32), (x + 0.24, 0.0), (x - 0.2, 0.32)]
    prism(name, pts, -0.06, 0.06, mat)
    prism(name + 'b', [(px + 0.04, py - 0.04) for px, py in pts], -0.1, -0.06, back)


@job
@view((0.2, -0.3, 0.0))
def pause():
    """the time key: two stamped steel bars on a plate (the clock held)"""
    m = M()
    for x in (-0.18, 0.18):
        box('bar', 0.2, 0.72, 0.12, (x, 0, 0), m['dk'], ch=0.03)
        box('barb', 0.2, 0.72, 0.04, (x + 0.04, -0.04, -0.08), m['well'])


@job
@view((0.2, -0.3, 0.0))
def x1():
    m = M()
    _tri('t', 0.0, m['dk'], m['well'])


@job
@view((0.2, -0.3, 0.0))
def x2():
    m = M()
    for x in (-0.22, 0.2):
        _tri('t', x, m['dk'], m['well'])


@job
@view((0.2, -0.3, 0.0))
def x3():
    m = M()
    for x in (-0.42, 0.0, 0.42):
        _tri('t', x, m['dk'], m['well'])


@job
@view((0.35, -0.45, 0.0))
def globe():
    """the survey globe on its brass meridian and stand"""
    m = M()
    sphere('ball', 0.46, (0, 0.12, 0), m['blu'], seg=12)
    for x, y, r in ((-0.12, 0.26, 0.16), (0.18, 0.0, 0.14), (0.02, -0.08, 0.1)):
        sphere('land', r, (x, y, 0.34), m['olv'], seg=6).scale = (1, 0.8, 0.35)
    torus('mer', 0.54, 0.03, (0, 0.12, 0), m['br'], axis='Z', seg=16, tube=4)
    rod('post', 0.04, (0, -0.42, 0), (0, -0.62, 0), m['br'])
    vcyl('foot', 0.3, -0.72, -0.62, m['dk'], n=10)


@job
@view((0.3, -0.5, 0.0))
def lake():
    """the water layer: a pool in a stony basin, reeds at its edge"""
    m = M()
    vcyl('basin', 0.62, -0.3, -0.16, m['dk'], n=12)
    vcyl('water', 0.52, -0.17, -0.12, thin('lw', WATER), n=12)
    for x, z, h in ((-0.42, 0.2, 0.4), (-0.34, 0.3, 0.3), (0.44, -0.1, 0.34)):
        rod('reed', 0.02, (x, -0.14, z), (x + 0.04, -0.14 + h, z), m['olv'])


@job
@view((0.45, -0.55, 0.0))
def building():
    """a works shed: corrugated walls, a pitched roof, a door and a vent stack"""
    m = M()
    box('wall', 1.0, 0.56, 0.6, (0, -0.2, 0), m['olv'], ch=0.02)
    prism('roof', [(-0.58, 0.06), (0.58, 0.06), (0.0, 0.42)], -0.34, 0.34, m['red'])
    box('door', 0.24, 0.36, 0.02, (-0.16, -0.3, 0.31), m['dk'])
    vcyl('stack', 0.06, 0.2, 0.56, m['st'], n=6, x=0.3)
    box('win', 0.2, 0.14, 0.02, (0.24, -0.14, 0.31), m['glass'])


@job
@view((0.4, -0.55, 0.0))
def coins():
    """a stack of UNAA credit chits, stamped brass"""
    m = M()
    for i in range(4):
        vcyl('chit', 0.36, -0.4 + i * 0.13, -0.3 + i * 0.13, m['br'], n=10, x=-0.12 + (i % 2) * 0.04)
    vcyl('chit', 0.36, -0.4, -0.3, m['br'], n=10, x=0.36)
    box('stamp', 0.2, 0.01, 0.2, (-0.08, 0.13, 0), m['cu'])


@job
@view((0.35, -0.5, 0.0))
def drone():
    """a survey drone: a body pod, four arms, rotor guards, a camera under it"""
    m = M()
    box('body', 0.42, 0.16, 0.42, (0, 0, 0), m['dk'], ch=0.04)
    for a in range(4):
        x, z = 0.48 * math.cos(a * math.pi / 2 + 0.78), 0.48 * math.sin(a * math.pi / 2 + 0.78)
        rod('arm', 0.03, (0, 0, 0), (x, 0.02, z), m['st'])
        torus('guard', 0.2, 0.025, (x, 0.06, z), m['yel'], axis='Y', seg=12, tube=4)
    sphere('cam', 0.08, (0, -0.12, 0.12), m['glass'], seg=6)


@job
@view((0.35, -0.45, 0.0))
def flask():
    """a lab flask with a sample in it, a rubber bung"""
    m = M()
    cone('bulb', 0.4, 0.12, (0, -0.55, 0), (0, 0.1, 0), m['glass'], n=10)
    cone('fluid', 0.36, 0.2, (0, -0.52, 0), (0, -0.2, 0), m['goo'], n=10)
    vcyl('neck', 0.12, 0.1, 0.45, m['glass'], n=8)
    vcyl('bung', 0.13, 0.45, 0.58, m['rub'], n=8)


@job
@view((0.25, -0.55, 0.0))
def beast():
    dock_beasts()


@job
@view((0.4, -0.45, 0.0))
def rival():
    """a rival outfit's banner on a pole"""
    m = M()
    rod('pole', 0.035, (-0.3, -0.7, 0), (-0.3, 0.7, 0), m['st'])
    prism('flag', [(-0.27, 0.66), (0.5, 0.5), (-0.27, 0.22)], -0.04, 0.04, thin('fl', '#9c3226'))
    prism('mark', [(-0.12, 0.52), (0.1, 0.46), (-0.12, 0.38)], 0.04, 0.06, thin('mk', '#d9cfae'))


@job
@view((0.3, -0.4, 0.0))
def peak():
    m = M()
    prism('rock', [(-0.7, -0.4), (0.7, -0.4), (0.1, 0.5), (-0.1, 0.42)], -0.3, 0.3, m['dk'])
    prism('snow', [(-0.12, 0.38), (0.1, 0.5), (0.25, 0.28), (-0.2, 0.26)], 0.3, 0.36, thin('sn', '#e8e4d8'))


@job
@view((0.3, -0.4, 0.0))
def fall():
    m = M()
    box('cliff', 0.5, 1.0, 0.3, (-0.3, 0, 0), m['dk'])
    box('water', 0.2, 0.9, 0.08, (0.0, -0.05, 0.12), thin('wa', WATER))
    box('pool', 0.8, 0.12, 0.5, (0.1, -0.5, 0), thin('wp', WATER))


@job
@view((0.3, -0.45, 0.0))
def spring():
    m = M()
    vcyl('pool', 0.5, -0.4, -0.3, thin('sp', WATER), n=10)
    vcyl('rim', 0.56, -0.44, -0.36, m['dk'], n=10)
    for x, y in ((0.0, -0.1), (0.1, 0.1), (-0.08, 0.22)):
        sphere('bub', 0.07, (x, y, 0), m['glass'], seg=10)


@job
@view((0.3, -0.45, 0.0))
def geyser():
    m = M()
    vcyl('cone', 0.4, -0.5, -0.3, m['org'], n=10)
    cone('jet', 0.14, 0.05, (0, -0.3, 0), (0, 0.6, 0), m['glass'], n=8)
    sphere('steam', 0.2, (0, 0.62, 0), m['bone'], seg=10)


@job
@view((0.3, -0.4, 0.0))
def cave():
    m = M()
    prism('rock', [(-0.7, -0.45), (0.7, -0.45), (0.5, 0.3), (0.0, 0.5), (-0.5, 0.3)], -0.3, 0.3, m['dk'])
    prism('mouth', [(-0.28, -0.45), (0.28, -0.45), (0.2, 0.05), (0.0, 0.16), (-0.2, 0.05)], 0.3, 0.32, m['well'])


@job
@view((0.3, -0.4, 0.0))
def pass_():
    m = M()
    prism('l', [(-0.8, -0.4), (-0.1, -0.4), (-0.3, 0.5)], -0.3, 0.3, m['dk'])
    prism('r', [(0.1, -0.4), (0.8, -0.4), (0.35, 0.42)], -0.3, 0.3, m['dk'])
    box('road', 0.16, 0.5, 0.02, (0, -0.2, 0.3), m['bone'])


@job
@view((0.3, -0.45, 0.0))
def vent():
    m = M()
    vcyl('mound', 0.46, -0.5, -0.3, m['dk'], n=10)
    vcyl('throat', 0.18, -0.3, -0.24, m['org'], n=8)
    sphere('smoke', 0.22, (0.06, 0.2, 0), thin('sm', '#8a8c88'), seg=10)


@job
@view((0.35, -0.45, 0.0))
def ore():
    m = M()
    sphere('lump', 0.42, (0, 0, 0), m['dk'], seg=10).scale = (1.1, 0.8, 1)
    for x, y in ((-0.14, 0.12), (0.18, -0.02), (0.0, -0.18)):
        sphere('seam', 0.1, (x, y, 0.32), thin('cu2', '#b86c3c'), seg=10)


@job
@view((0.3, -0.4, 0.0))
def crystal():
    m = M()
    for x, h, a in ((0.0, 0.7, 0.0), (-0.24, 0.45, 0.3), (0.24, 0.5, -0.3)):
        o = cone('xtal', 0.14, 0.02, (x, -0.5, 0), (x + a * 0.4, -0.5 + h, 0), m['glass'], n=6)
    vcyl('base', 0.4, -0.6, -0.5, m['dk'], n=8)


@job
@view((0.2, -0.3, 0.0))
def danger():
    m = M()
    prism('sign', [(-0.62, -0.5), (0.62, -0.5), (0.0, 0.6)], -0.04, 0.04, thin('dg', '#d8a82a'))
    box('bar', 0.1, 0.4, 0.02, (0, -0.02, 0.05), m['well'])
    box('dot', 0.1, 0.1, 0.02, (0, -0.36, 0.05), m['well'])


# 'pass' is a Python word: the map's mountain pass icon is defined as pass_ and keyed as pass
T.JOBS['pass'] = T.JOBS.pop('pass_')
VIEW['pass'] = VIEW.pop('pass_')


def shoot_view(name, fn):
    rot = VIEW.get(name, (0.4, -0.4, 0.0))
    T.ROT = rot
    T.shoot(name, fn)


if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('-')]
    for k, fn in T.JOBS.items():
        if not names or k in names:
            shoot_view(k, fn)
    if os.environ.get('SHEET'):
        T.sheet([k for k in T.JOBS])
    T.gen()
