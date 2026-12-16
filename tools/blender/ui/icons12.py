"""THE HUD ICONS, MADE IN BLENDER (polish 4): the V1 HUD's always-visible icons as low-poly models with the kit's
texel-snapped worn paint, metal, brass, rubber and glass, shot in tools12.py's item rig (one 3/4 key from the top left,
a fill, 64 x 64, a 32-colour palette, a black outline and a dark ink line between parts), readable at HUD size.

    tools/blender/.venv/bin/python tools/blender/ui/icons12.py [ids...]      -> tools/icons/blender/<id>.png, then src/ui/icons8/bl.gen.ts

ids: bolt battery crate pod worker heart o2 meal badge lock close dock_build dock_lab dock_path gear
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402,F401
import tools12 as T  # noqa: E402
from tools12 import M, box, cone, cyl, rod, torus, job  # noqa: E402,F401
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
