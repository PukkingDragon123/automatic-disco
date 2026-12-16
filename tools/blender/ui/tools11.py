"""THE TOOLS, REMADE (polish 3): every hand tool as a low-poly DIY build (welded scrap, hose clamps, tape, zip ties,
salvaged motors, mismatched bolts; every part has a job, CREATURE-BIBLE section 4), with the kit's pixel-art textures
(_ind.PIX) and a black line, rendered as 64 x 64 pixel icons into the icon pipeline's raw folder
(tools/icons/r3d/raw/tool_<id>.png, upscaled 4x nearest so the atlas levels 128 and 64 stay exact):

    tools/blender/.venv/bin/python tools/blender/ui/tools11.py [ids...]
    tools/blender/.venv/bin/python tools/icons/make.py            # rebuilds the atlas from the raws
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import _ind  # noqa: E402
from _ind import (PAL, REPO, camera, circle, cylinder_x, fastener, flat, glass, metal, prism, rect, render, reset,  # noqa: E402
                  ring, rubber, sphere, sun, worn)

_ind.PIX.update(texel=24, low=True, colors=32)
RAW = os.path.join(REPO, 'tools', 'icons', 'r3d', 'raw')
SIZE = 64
JOBS = {}


def job(fn):
    JOBS[fn.__name__] = fn
    return fn


def M():
    return dict(
        st=metal('st', '#a9adac', rough=0.3, P=2.0, seed=3, grime=0.8),
        dk=worn('dk', '#2d3134', P=2.0, seed=4, wear=1.0, edge=0.12),
        yel=worn('y', PAL['yellow'], P=2.0, seed=5, wear=0.6, edge=0.14),
        org=worn('o', PAL['orange'], P=2.0, seed=6, wear=0.6, edge=0.14),
        olv=worn('ol', PAL['olive'], P=2.0, seed=7, wear=0.6, edge=0.14),
        br=metal('br', '#a9864a', rough=0.3, P=2.0, seed=8),
        cu=metal('cu', '#b06a3c', rough=0.3, P=2.0, seed=9),
        tape=flat('tp', '#8a8a82', 0.8),
        bone=worn('bn', '#d8cfb2', P=2.0, seed=10, wear=0.5, edge=0.1),
        rub=rubber('rb', '#191919', seed=11),
        well=flat('w', '#0b0c0d', 0.8),
        glass=glass('g'),
        goo=flat('goo', '#6fbf4a', 0.3, k=1.0),
    )


def rotz(o, a):
    o.rotation_euler.z += a
    return o


def grip(m, x0, x1, r=0.11):
    """a rubber grip with two bands of tape (where the hand goes)"""
    x0 = max(x0, -0.8)
    cylinder_x('grip', r, x1 - x0, ((x0 + x1) / 2, 0, 0), m['rub'], n=8)
    for x in (x0 + 0.08, x1 - 0.08):
        cylinder_x('tape', r + 0.015, 0.07, (x, 0, 0), m['tape'], n=8)


def clamp(m, x, r):
    """a hose clamp with its screw housing"""
    cylinder_x('hc', r + 0.02, 0.06, (x, 0, 0), m['st'], n=8)
    prism('hcs', rect(0.08, 0.06, 0.0, cx=x, cy=r + 0.03), -0.03, 0.03, m['st'])


def zip_tie(m, x, r):
    cylinder_x('zt', r + 0.012, 0.03, (x, 0, 0), m['well'], n=6)
    prism('ztl', rect(0.04, 0.05, 0.0, cx=x, cy=-r - 0.03), -0.02, 0.02, m['well'])


@job
def claw():
    m = M()
    grip(m, -0.95, -0.35)
    cylinder_x('shaft', 0.06, 0.7, (0.0, 0, 0), m['st'], n=6)
    clamp(m, -0.3, 0.07)
    cylinder_x('can', 0.16, 0.3, (0.38, 0, 0), m['yel'], n=8)       # the pull spring's housing
    zip_tie(m, 0.3, 0.16)
    for a, s in ((0.55, 1), (-0.55, -1), (0.0, 1)):                  # three hooked fingers on one pivot
        f = prism('f', [(0.0, -0.035), (0.42, -0.04), (0.55, 0.06 * s), (0.5, 0.12 * s), (0.42, 0.03), (0.0, 0.035)], -0.03, 0.03, m['bone'] if a == 0 else m['st'])
        f.location = (0.52, 0, 0.02 * s); rotz(f, a * 0.6)
    fastener('hex', (0.55, 0, 0.06), 0.05, m['br'], m['well'], rot=0.3)


@job
def scanner():
    m = M()
    grip(m, -0.95, -0.4)
    cylinder_x('bat', 0.15, 0.45, (-0.12, 0, 0), m['olv'], n=8)      # a salvaged battery pack, taped on
    cylinder_x('tp', 0.165, 0.08, (-0.12, 0, 0), m['tape'], n=8)
    d = sphere('dish', 0.38, (0.48, 0, 0), m['st'], seg=10); d.scale = (0.35, 1.0, 1.0)
    sphere('horn', 0.06, (0.62, 0, 0), m['cu'], seg=6)
    cylinder_x('arm', 0.03, 0.3, (0.26, 0, 0), m['st'], n=6)
    prism('ant', rect(0.03, 0.5, 0.0, cx=-0.05, cy=0.35), -0.015, 0.015, m['st'])
    sphere('tip', 0.04, (-0.05, 0.6, 0), m['org'], seg=6)


@job
def sampler():
    m = M()
    grip(m, -0.95, -0.45)
    clamp(m, -0.4, 0.1)
    cylinder_x('tube', 0.12, 0.6, (0.0, 0, 0), m['glass'], n=8)       # the sample tube (glass)
    cylinder_x('goo', 0.09, 0.32, (0.08, 0, 0), m['goo'], n=8)
    for x in (-0.3, 0.3):
        cylinder_x('cap', 0.14, 0.06, (x, 0, 0), m['br'], n=8)
    cylinder_x('core', 0.04, 0.4, (0.52, 0, 0), m['st'], n=6)        # the coring needle
    prism('pl', rect(0.05, 0.3, 0.0, cx=-0.38, cy=0.18), -0.02, 0.02, m['st'])


@job
def seeder():
    m = M()
    grip(m, -0.95, -0.45)
    o = prism('hop', [(-0.35, -0.05), (0.2, -0.05), (0.3, 0.42), (-0.45, 0.42)], -0.15, 0.15, m['olv'])  # a cut fuel can as hopper
    _ = o
    prism('lid', rect(0.8, 0.06, 0.0, cx=-0.08, cy=0.45), -0.16, 0.16, m['dk'])
    cylinder_x('drill', 0.05, 0.55, (0.45, -0.1, 0), m['st'], n=6)
    zip_tie(m, 0.25, 0.05)
    prism('crank', rect(0.04, 0.3, 0.0, cx=0.0, cy=0.62), -0.02, 0.02, m['st'])
    sphere('knob', 0.05, (0.0, 0.78, 0), m['org'], seg=6)


@job
def grab():
    m = M()
    grip(m, -0.95, -0.45)
    cylinder_x('core', 0.09, 0.8, (0.0, 0, 0), m['st'], n=8)
    for k in range(5):                                               # the coil, hand-wound copper
        cylinder_x('coil', 0.16, 0.07, (-0.25 + k * 0.11, 0, 0), m['cu'], n=8)
    cylinder_x('plate', 0.32, 0.06, (0.45, 0, 0), m['dk'], n=10)      # the grab plate
    for a in range(4):
        fastener('hex', (0.48, 0.2 * math.cos(a * 1.57), 0.2 * math.sin(a * 1.57)), 0.03, m['br'], m['well'])


@job
def drill():
    m = M()
    grip(m, -0.95, -0.5)
    cylinder_x('mot', 0.2, 0.45, (-0.2, 0, 0), m['yel'], n=8)        # a salvaged motor
    for x in (-0.34, -0.06):
        clamp(m, x, 0.2)
    cylinder_x('chuck', 0.11, 0.16, (0.12, 0, 0), m['st'], n=8)
    for k in range(6):                                               # the bit, stepped like a twist
        cylinder_x('bit', 0.07 - k * 0.009, 0.08, (0.24 + k * 0.08, 0, 0), m['st'], n=6)
    prism('side', rect(0.06, 0.4, 0.0, cx=-0.2, cy=-0.38), -0.04, 0.04, m['rub'])


@job
def weld():
    m = M()
    grip(m, -0.95, -0.5)
    sphere('bottle', 0.22, (-0.25, 0.22, 0), m['org'], seg=8).scale = (1.6, 1.0, 1.0)  # the gas bottle, strapped on
    clamp(m, -0.25, 0.1)
    cylinder_x('lance', 0.05, 0.55, (0.05, 0, 0), m['br'], n=6)
    cylinder_x('noz', 0.08, 0.18, (0.4, 0, 0), m['cu'], n=8)
    sphere('valve', 0.05, (-0.05, 0.4, 0), m['st'], seg=6)


@job
def cannon():
    m = M()
    grip(m, -0.95, -0.55)
    cylinder_x('barrel', 0.13, 0.95, (0.05, 0, 0), m['dk'], n=8)     # a pipe section
    for x in (-0.25, 0.1, 0.42):
        cylinder_x('tp', 0.145, 0.07, (x, 0, 0), m['tape'], n=8)
    cylinder_x('muz', 0.17, 0.1, (0.52, 0, 0), m['st'], n=8)
    prism('sight', rect(0.18, 0.1, 0.0, cx=0.1, cy=0.2), -0.03, 0.03, m['st'])
    prism('stock', [(-0.95, -0.05), (-0.6, -0.05), (-0.7, -0.32), (-1.0, -0.3)], -0.05, 0.05, m['bone'])


@job
def lift():
    m = M()
    grip(m, -0.95, -0.5)
    cylinder_x('drum', 0.22, 0.3, (-0.25, 0, 0), m['yel'], n=8)      # the winch drum
    cylinder_x('rope', 0.235, 0.18, (-0.25, 0, 0), m['tape'], n=8)
    prism('jib', [(-0.1, -0.03), (0.45, 0.25), (0.45, 0.31), (-0.1, 0.03)], -0.03, 0.03, m['st'])
    prism('line', rect(0.015, 0.4, 0.0, cx=0.45, cy=0.08), -0.01, 0.01, m['well'])
    prism('hook', [(0.4, -0.12), (0.5, -0.12), (0.52, -0.25), (0.42, -0.3), (0.36, -0.24), (0.42, -0.24), (0.45, -0.18)], -0.03, 0.03, m['st'])


@job
def carry():
    m = M()
    grip(m, -0.95, -0.5)
    prism('frame', rect(0.08, 0.7, 0.0, cx=-0.35, cy=0.0), -0.05, 0.05, m['olv'])
    for y in (-0.28, 0.28):                                          # two forks, hand-cut plate
        prism('fork', [(-0.35, y - 0.04), (0.55, y - 0.03), (0.6, y), (0.55, y + 0.03), (-0.35, y + 0.04)], -0.03, 0.03, m['st'])
        fastener('hex', (-0.35, y, 0.06), 0.035, m['br'], m['well'])


def shoot(name, build):
    reset(32)
    camera(1.75, 1.75, SIZE / 1.75)
    sun(4.4)
    before = set(bpy.data.objects)
    build()
    piv = bpy.data.objects.new('piv', None); bpy.context.scene.collection.objects.link(piv)
    for o in bpy.data.objects:
        if o not in before and o is not piv and o.parent is None:
            o.parent = piv
    piv.rotation_euler = (-0.55, 0.25, 0.62)                         # the item view: tip up-right, seen from a little above
    p = os.path.join(RAW, '_t11.png')
    render(p)
    from PIL import Image
    im = Image.open(p).convert('RGBA').resize((SIZE * 4, SIZE * 4), Image.NEAREST)
    im.save(os.path.join(RAW, 'tool_%s.png' % name))
    os.remove(p)
    print('tool', name, flush=True)


if __name__ == '__main__':
    names = sys.argv[1:]
    for k, fn in JOBS.items():
        if not names or k in names:
            shoot(k, fn)
