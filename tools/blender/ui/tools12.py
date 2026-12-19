"""THE TOOLS, REMADE FOR V1 (polish 4): the claw, the nine colony tools and the bench's four swappable heads (lens, core
bit, claw, torch) as low-poly DIY builds in Blender. Each part has a job (CREATURE-BIBLE section 4): a rubber grip where
the hand goes, a trigger and its guard, a salvaged cell slung under the grip feeding the head by a cable, hose clamps
and bolts where parts meet, tape where something was mended. Detail is densest at the working end. Materials are the
kit's worn paint, bare and brushed metal, brass, copper, rubber and glass (_ind), snapped to texels (pixel-art
textures). Each one renders as a 64 x 64 V1 pixel icon (item view, tip up and right, lit from the top left): hard
alpha, one 32-colour palette, a black outline round the silhouette and a dark ink line wherever a part stands in front
of another (from a flat object-id pass), so every part reads.

    tools/blender/.venv/bin/python tools/blender/ui/tools12.py [ids...]     -> tools/icons/blender/<id>.png, and
    src/ui/icons8/bl.gen.ts (every PNG there, palette + run-length, decoded synchronously by src/ui/icons8/bl.ts)

ids: claw scanner sampler seeder grab drill weld lift cannon carry head_lens head_bit head_claw head_torch
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402
import _ind  # noqa: E402
from _ind import (PAL, REPO, _mesh, cylinder_x, fastener, flat, glass, metal, prism, rect, reset,  # noqa: E402
                  rubber, sphere, sun, worn, area, link)

_ind.PIX.update(texel=28, low=True, colors=32)
OUT = os.path.join(REPO, 'tools', 'icons', 'blender')
SIZE = int(os.environ.get('ICON_SIZE', '64'))   # 32 for the small HUD set (<id>@32.png)
JOBS = {}
# the item view: tip up-right, its top turned to the light (icons12.py sets its own per subject)
ROT = (0.55, 0.0, 0.64)


def job(fn):
    JOBS[fn.__name__] = fn
    return fn


def M():
    return dict(
        st=metal('st', '#a3a8a7', rough=0.32, P=2.0, seed=3, grime=0.9),
        brushed=metal('bs', '#c3c6c2', rough=0.22, P=2.0, seed=13, brushed=1.0, grime=0.5),
        dk=worn('dk', '#3a3f44', P=2.0, seed=4, wear=1.0, edge=0.14),
        yel=worn('y', PAL['yellow'], P=2.0, seed=5, wear=0.8, edge=0.16),
        org=worn('o', PAL['orange'], P=2.0, seed=6, wear=0.8, edge=0.16),
        olv=worn('ol', '#66703f', P=2.0, seed=7, wear=0.8, edge=0.16),
        red=worn('rd', '#9c3226', P=2.0, seed=14, wear=0.8, edge=0.16),
        blu=worn('bl', '#2f5f8e', P=2.0, seed=15, wear=0.7, edge=0.16),
        br=metal('br', '#b08c4c', rough=0.3, P=2.0, seed=8),
        cu=metal('cu', '#b86c3c', rough=0.3, P=2.0, seed=9),
        tape=flat('tp', '#77736a', 0.85),
        cloth=flat('cl', '#6a5236', 0.9),
        bone=worn('bn', '#d9cfae', P=2.0, seed=10, wear=0.5, edge=0.1),
        rub=rubber('rb', '#1d1c1b', seed=11),
        well=flat('w', '#0e0f10', 0.8),
        glass=glass('g'),
        goo=flat('goo', '#7fae46', 0.3, k=1.0),
        lamp=flat('lp', '#e8b04a', 0.4, k=1.0),
    )


# ------------------------------------------------------------------ shapes along any axis
def cyl(name, r, x0, x1, mat, n=8, y=0.0, z=0.0):
    """a cylinder along X from x0 to x1"""
    return cylinder_x(name, r, x1 - x0, ((x0 + x1) / 2, y, z), mat, n=n)


def cone(name, r0, r1, a, b, mat, n=8):
    """a frustum from point a (radius r0) to point b (radius r1)"""
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r0, radius2=r1, depth=(b - a).length)
    o = _mesh(name, bm, mat)
    o.location = (a + b) / 2
    o.rotation_euler = (b - a).normalized().to_track_quat('Z', 'Y').to_euler()
    return o


def rod(name, r, a, b, mat, n=6):
    return cone(name, r, r, a, b, mat, n)


def cable(name, r, pts, mat):
    """a hose or cable through points (straight runs with a joint ball at each bend)"""
    for i in range(len(pts) - 1):
        rod(name, r, pts[i], pts[i + 1], mat, n=6)
        if 0 < i:
            sphere(name + 'j', r, pts[i], mat, seg=6)


def box(name, w, h, d, loc, mat, ch=0.0):
    x, y, z = loc
    return prism(name, rect(w, h, ch, cx=x, cy=y), z - d / 2, z + d / 2, mat)


def torus(name, R, r, loc, mat, axis='X', seg=16, tube=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=tube, location=loc)
    o = bpy.context.active_object
    o.name = name
    if axis == 'X':
        o.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'Y':
        o.rotation_euler = (math.pi / 2, 0, 0)
    o.data.materials.append(mat)
    return o


# ------------------------------------------------------------------ the parts every hand tool shares
def handle(m, x0=-0.98, x1=-0.56, r=0.1, cell=True, col='dk'):
    """the hand end, kept small so the working end leads: a rubber grip with a tape mend where it split, a red trigger
    in a bent-rod guard, a steel end cap, a collar bolted to the body, and a salvaged cell slung under the body (the
    power, its lead running forward to the head)"""
    cyl('grip', r, x0, x1, m['rub'], n=8)
    cyl('tape', r + 0.014, x0 + 0.16, x0 + 0.24, m['tape'], n=8)
    cyl('cap', r + 0.02, x0 - 0.05, x0, m['st'], n=8)
    box('trig', 0.06, 0.12, 0.05, (x1 - 0.1, -r - 0.05, 0), m['red'])
    rod('guard', 0.018, (x1 - 0.24, -r - 0.01, 0), (x1 - 0.18, -r - 0.15, 0), m['st'])
    rod('guard', 0.018, (x1 - 0.18, -r - 0.15, 0), (x1 + 0.02, -r - 0.15, 0), m['st'])
    cyl('collar', r + 0.04, x1, x1 + 0.09, m[col], n=8)
    fastener('hex', (x1 + 0.045, 0, r + 0.045), 0.03, m['br'], m['well'], rot=0.4)
    if cell:
        cyl('cell', 0.075, x1 + 0.12, x1 + 0.42, m['olv'], n=8, y=-0.2)
        cyl('cellcap', 0.045, x1 + 0.42, x1 + 0.47, m['br'], n=6, y=-0.2)
        cable('lead', 0.018, [(x1 + 0.47, -0.2, 0.02), (x1 + 0.6, -0.17, 0.05), (x1 + 0.68, -0.07, 0.06)], m['well'])


def clamp(m, x, r):
    """a hose clamp with its screw housing"""
    cyl('hc', r + 0.022, x - 0.035, x + 0.035, m['brushed'], n=8)
    box('hcs', 0.09, 0.06, 0.07, (x, r + 0.04, 0), m['brushed'])


def flange(m, x, r=0.24, bolts=4):
    """the bayonet flange a bench head bolts on with"""
    cyl('flg', r, x - 0.06, x, m['dk'], n=10)
    cyl('flgb', r * 0.6, x - 0.2, x - 0.06, m['st'], n=8)
    for k in range(bolts):
        a = k * math.tau / bolts + 0.4
        fastener('hex', (x - 0.03, r * 0.72 * math.cos(a), r * 0.72 * math.sin(a) + 0.0), 0.03, m['br'], m['well'], rot=a)
    box('lug', 0.08, 0.1, 0.1, (x - 0.03, -r - 0.03, 0), m['st'])


# ------------------------------------------------------------------ the working ends
def claw_fingers(m, x, r=0.2, n=3, mat='st'):
    """three hooked, forged fingers on one pivot block, each on its own hinge pin"""
    cyl('palm', r, x - 0.08, x + 0.06, m['dk'], n=8)
    for k in range(n):
        a = k * math.tau / n + 0.5
        cy, cz = math.cos(a), math.sin(a)
        p0 = (x + 0.04, cy * r * 0.8, cz * r * 0.8)
        p1 = (x + 0.36, cy * r * 1.45, cz * r * 1.45)
        p2 = (x + 0.58, cy * r * 1.0, cz * r * 1.0)
        p3 = (x + 0.64, cy * r * 0.45, cz * r * 0.45)
        rod('fin', 0.06, p0, p1, m[mat], n=6)
        rod('fin', 0.05, p1, p2, m[mat], n=6)
        cone('tip', 0.045, 0.012, p2, p3, m['brushed'], n=6)
        sphere('pin', 0.05, p0, m['br'], seg=6)


def emitter_dish(m, x, r=0.36):
    """a stepped emitter dish: a back cone, a brushed rim, three rings of the reflector and a copper horn at the focus"""
    cone('dishb', 0.12, r, (x - 0.16, 0, 0), (x + 0.02, 0, 0), m['dk'], n=12)
    cyl('rim', r + 0.02, x + 0.02, x + 0.07, m['brushed'], n=12)
    cyl('refl', r - 0.04, x + 0.05, x + 0.075, m['st'], n=12)
    cyl('refl2', r * 0.55, x + 0.06, x + 0.09, m['dk'], n=10)
    rod('feed', 0.022, (x + 0.08, 0, 0), (x + 0.28, 0, 0), m['st'])
    cone('horn', 0.03, 0.07, (x + 0.24, 0, 0), (x + 0.34, 0, 0), m['cu'], n=6)
    for k in range(3):
        a = k * math.tau / 3 + 0.3
        rod('strut', 0.014, (x + 0.06, math.cos(a) * r * 0.8, math.sin(a) * r * 0.8), (x + 0.26, 0, 0), m['st'])


def core_bit(m, x0, x1, r=0.11):
    """a twin-flute core bit: the flutes are stepped, twisting segments with a hardened tip"""
    n = 7
    for k in range(n):
        t = k / n
        xa, xb = x0 + (x1 - x0) * t, x0 + (x1 - x0) * (t + 1 / n)
        rr = r * (1.0 - t * 0.25)
        o = box('flute', xb - xa + 0.01, rr * 2, rr * 0.7, ((xa + xb) / 2, 0, 0), m['brushed'] if k % 2 else m['st'])
        o.rotation_euler = (k * 0.55, 0, 0)
    cone('tip', r * 0.75, 0.01, (x1, 0, 0), (x1 + 0.16, 0, 0), m['br'], n=6)


def torch_head(m, x):
    """a welding nozzle: copper shroud, ceramic cup, the two arc electrodes and the arc between them"""
    cone('shroud', 0.11, 0.08, (x, 0, 0), (x + 0.26, 0, 0), m['cu'], n=8)
    cyl('cup', 0.085, x + 0.26, x + 0.34, m['bone'], n=8)
    for s in (-1, 1):
        rod('elec', 0.02, (x + 0.3, 0.03 * s, 0.0), (x + 0.48, 0.07 * s, 0.0), m['brushed'])
    sphere('arc', 0.045, (x + 0.5, 0, 0), m['lamp'], seg=6)


# ------------------------------------------------------------------ the claw and the colony tools
@job
def claw():
    m = M()
    handle(m)
    cyl('shaft', 0.08, -0.32, 0.3, m['st'], n=8)                     # a scaffold pipe for the shaft
    clamp(m, -0.2, 0.08)
    cyl('spring', 0.16, 0.0, 0.3, m['yel'], n=8)                     # the pull spring's can
    cyl('sprtp', 0.172, 0.12, 0.2, m['tape'], n=8)
    rod('pull', 0.02, (-0.45, 0.17, 0.05), (0.05, 0.19, 0.05), m['well'])  # the pull cable from the trigger
    claw_fingers(m, 0.38, r=0.24)


@job
def scanner():
    m = M()
    handle(m)
    box('body', 0.5, 0.3, 0.3, (-0.1, 0.02, 0), m['blu'], ch=0.04)  # a junction box as the body
    box('scr', 0.22, 0.14, 0.02, (-0.1, 0.05, 0.16), m['glass'])    # the readout's sight glass
    box('scrg', 0.16, 0.08, 0.01, (-0.1, 0.05, 0.16), m['goo'])
    for x in (-0.3, 0.1):
        fastener('slot', (x, 0.13, 0.15), 0.03, m['st'], m['well'], rot=x)
    rod('ant', 0.016, (-0.3, 0.16, -0.05), (-0.42, 0.62, -0.05), m['st'])   # the whip antenna
    sphere('anttip', 0.045, (-0.42, 0.64, -0.05), m['org'], seg=6)
    cyl('neck', 0.07, 0.15, 0.3, m['st'], n=8)
    emitter_dish(m, 0.44)


@job
def sampler():
    m = M()
    handle(m)
    clamp(m, -0.3, 0.12)
    cyl('tube', 0.14, -0.28, 0.32, m['glass'], n=8)                  # the sample tube
    cyl('goo', 0.11, -0.2, 0.12, m['goo'], n=8)
    for x0, x1 in ((-0.34, -0.26), (0.3, 0.38)):
        cyl('cap', 0.17, x0, x1, m['br'], n=8)
    for a in (0.6, 2.7, 4.8):
        rod('tierod', 0.016, (-0.3, 0.16 * math.cos(a), 0.16 * math.sin(a)), (0.34, 0.16 * math.cos(a), 0.16 * math.sin(a)), m['st'])
    cone('needle', 0.06, 0.012, (0.38, 0, 0), (0.86, 0, 0), m['brushed'], n=6)   # the coring needle
    rod('plunger', 0.025, (-0.34, 0.06, 0), (-0.72, 0.36, 0), m['st'])           # the plunger and its T-knob
    rod('tknob', 0.035, (-0.78, 0.3, 0), (-0.66, 0.42, 0), m['red'])


@job
def seeder():
    m = M()
    handle(m)
    prism('hop', [(-0.38, -0.05), (0.22, -0.05), (0.32, 0.46), (-0.48, 0.46)], -0.17, 0.17, m['olv'])  # a cut fuel can
    box('lid', 0.84, 0.06, 0.38, (-0.08, 0.49, 0), m['dk'])
    rod('hinge', 0.025, (-0.48, 0.5, -0.19), (-0.48, 0.5, 0.19), m['st'])
    box('stencil', 0.3, 0.08, 0.01, (-0.08, 0.22, 0.175), m['yel'])
    cone('funnel', 0.12, 0.05, (0.2, -0.02, 0), (0.42, -0.08, 0), m['brushed'], n=8)
    rod('feed', 0.045, (0.42, -0.08, 0), (0.78, -0.14, 0), m['st'])
    cone('dibber', 0.05, 0.01, (0.78, -0.14, 0), (0.92, -0.16, 0), m['br'], n=6)
    rod('crank', 0.022, (0.0, 0.52, 0.12), (0.0, 0.74, 0.12), m['st'])
    rod('crankh', 0.022, (0.0, 0.74, 0.12), (0.16, 0.74, 0.12), m['st'])
    rod('crankk', 0.04, (0.16, 0.74, 0.12), (0.16, 0.74, 0.26), m['red'])


@job
def grab():
    m = M()
    handle(m)
    cyl('core', 0.1, -0.34, 0.26, m['st'], n=8)                      # an iron core with a hand-wound coil
    for k in range(6):
        cyl('coil', 0.18, -0.28 + k * 0.09, -0.21 + k * 0.09, m['cu'], n=8)
    cyl('endp', 0.22, 0.26, 0.32, m['dk'], n=10)
    for a in range(4):
        fastener('hex', (0.32, 0.15 * math.cos(a * 1.57 + 0.4), 0.15 * math.sin(a * 1.57 + 0.4)), 0.028, m['br'], m['well'])
    claw_fingers(m, 0.4, r=0.17)


@job
def drill():
    m = M()
    handle(m)
    cyl('mot', 0.22, -0.34, 0.12, m['yel'], n=8)                     # a salvaged motor
    for k in range(5):                                               # its cooling fins
        cyl('fin', 0.25, -0.3 + k * 0.08, -0.27 + k * 0.08, m['dk'], n=8)
    for x in (-0.36, 0.1):
        clamp(m, x, 0.22)
    cyl('chuck', 0.13, 0.12, 0.3, m['brushed'], n=8)
    for a in range(3):
        box('jaw', 0.1, 0.03, 0.03, (0.3, 0.1 * math.cos(a * 2.09), 0.1 * math.sin(a * 2.09)), m['st'])
    core_bit(m, 0.3, 1.0, r=0.13)
    rod('side', 0.05, (-0.05, 0.22, 0), (-0.12, 0.56, 0), m['rub'])  # the side handle


@job
def weld():
    m = M()
    handle(m)
    sphere('bottle', 0.2, (-0.22, 0.3, 0), m['org'], seg=10).scale = (1.9, 1.0, 1.0)  # the gas bottle, strapped on
    for x in (-0.42, -0.02):
        cyl('strap', 0.205, x - 0.03, x + 0.03, m['cloth'], n=8, y=0.3)
    cyl('valve', 0.06, 0.14, 0.26, m['br'], n=6, y=0.3)
    sphere('gauge', 0.08, (0.2, 0.42, 0.0), m['brushed'], seg=8)
    box('gface', 0.1, 0.1, 0.01, (0.2, 0.42, 0.075), m['bone'])
    cable('hose', 0.028, [(0.26, 0.3, 0), (0.36, 0.22, 0.05), (0.3, 0.08, 0.06)], m['well'])
    cyl('lance', 0.06, -0.32, 0.32, m['br'], n=6)
    torch_head(m, 0.32)


@job
def lift():
    m = M()
    handle(m)
    cyl('neck', 0.09, -0.32, 0.2, m['st'], n=8)
    box('fork', 0.16, 0.62, 0.1, (0.26, 0, 0), m['dk'])            # the fork that holds the field ring
    torus('ring', 0.34, 0.06, (0.6, 0, 0), m['cu'], axis='Z', seg=14, tube=6)     # the field ring, facing its load
    torus('ring2', 0.25, 0.03, (0.6, 0, 0.02), m['brushed'], axis='Z', seg=12, tube=4)
    cyl('emit', 0.07, 0.56, 0.64, m['lamp'], n=6)
    for a in range(4):
        sphere('stud', 0.055, (0.6 + 0.34 * math.cos(a * 1.57 + 0.78), 0.34 * math.sin(a * 1.57 + 0.78), 0.05), m['blu'], seg=6)
    for y in (-0.3, 0.3):
        rod('pivot', 0.035, (0.26, y, -0.08), (0.26, y, 0.08), m['br'])


@job
def cannon():
    m = M()
    handle(m, cell=False)
    prism('stock', [(-1.12, -0.06), (-0.72, -0.06), (-0.84, -0.36), (-1.18, -0.32)], -0.06, 0.06, m['bone'])
    box('breech', 0.4, 0.3, 0.3, (-0.18, 0.02, 0), m['dk'], ch=0.04)
    box('mag', 0.16, 0.26, 0.14, (-0.22, -0.26, 0), m['olv'])
    cyl('barrel', 0.12, 0.02, 0.92, m['dk'], n=8)                    # a pipe section with coils for rails
    for x in (0.16, 0.36, 0.56, 0.76):
        cyl('coil', 0.16, x, x + 0.08, m['cu'], n=8)
    cyl('muz', 0.17, 0.92, 1.02, m['brushed'], n=8)
    cyl('bore', 0.08, 1.01, 1.03, m['well'], n=8)
    box('sight', 0.2, 0.1, 0.04, (0.0, 0.22, 0), m['st'])
    cable('lead', 0.025, [(-0.02, -0.12, 0.1), (0.2, -0.18, 0.12), (0.5, -0.16, 0.12)], m['well'])


@job
def carry():
    m = M()
    handle(m)
    box('frame', 0.12, 0.72, 0.2, (-0.3, 0.1, 0), m['olv'])        # a winch on a bent-plate frame
    cyl('drum', 0.22, -0.2, 0.16, m['yel'], n=8, y=0.18)
    cyl('rope', 0.24, -0.14, 0.1, m['cloth'], n=8, y=0.18)
    for x in (-0.22, 0.18):
        cyl('cheek', 0.27, x - 0.02, x + 0.02, m['dk'], n=8, y=0.18)
    rod('crank', 0.025, (0.2, 0.18, 0.0), (0.2, 0.18, 0.3), m['st'])
    rod('crankh', 0.04, (0.2, 0.18, 0.3), (0.32, 0.3, 0.3), m['red'])
    rod('jib', 0.04, (0.1, 0.38, 0), (0.62, 0.5, 0), m['st'])
    rod('line', 0.014, (0.62, 0.5, 0), (0.62, 0.0, 0), m['cloth'])
    prism('hook', [(0.58, 0.02), (0.66, 0.02), (0.68, -0.16), (0.6, -0.26), (0.48, -0.24), (0.46, -0.14), (0.52, -0.14), (0.55, -0.19), (0.61, -0.16)], -0.04, 0.04, m['st'])


# ------------------------------------------------------------------ the bench's swappable heads (on their flange)
@job
def head_lens():
    m = M()
    flange(m, -0.2)
    emitter_dish(m, 0.02, r=0.42)


@job
def head_bit():
    m = M()
    flange(m, -0.3)
    cyl('chuck', 0.16, -0.3, -0.06, m['brushed'], n=8)
    core_bit(m, -0.06, 0.62, r=0.15)


@job
def head_claw():
    m = M()
    flange(m, -0.3)
    cyl('pist', 0.08, -0.3, -0.08, m['brushed'], n=8)
    claw_fingers(m, 0.0, r=0.22)


@job
def head_torch():
    m = M()
    flange(m, -0.3)
    cyl('body', 0.13, -0.3, 0.0, m['br'], n=8)
    cable('hose', 0.03, [(-0.28, 0.1, 0.1), (-0.4, 0.3, 0.12), (-0.55, 0.36, 0.1)], m['well'])
    torch_head(m, 0.0)


# ------------------------------------------------------------------ the item shot
def frame_camera(objs, margin=1.1):
    """an orthographic camera framing every mesh vertex (after the pivot), square, the subject centred"""
    xs, ys = [], []
    bpy.context.view_layer.update()
    for o in objs:
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            xs.append(w.x); ys.append(w.y)
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    span = max(max(xs) - min(xs), max(ys) - min(ys)) * margin
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = span; cam.clip_end = 200
    o = link(bpy.data.objects.new('cam', cam)); o.location = (cx, cy, 40); sc.camera = o
    sc.render.resolution_x = sc.render.resolution_y = SIZE


def id_pass(path, objs):
    """a flat render where each mesh is one exact grey: twice its depth rank (nearer = lighter)"""
    sc = bpy.context.scene
    bpy.context.view_layer.update()
    def zc(o):
        return sum(((o.matrix_world @ v.co).z for v in o.data.vertices)) / max(1, len(o.data.vertices))
    order = sorted(objs, key=zc)
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    for i, o in enumerate(order):
        g = lin(min(255, 2 * (i + 1)) / 255)
        mt = bpy.data.materials.new('id%d' % i); mt.use_nodes = True
        N, L = mt.node_tree.nodes, mt.node_tree.links
        for n in list(N):
            N.remove(n)
        em, out = N.new('ShaderNodeEmission'), N.new('ShaderNodeOutputMaterial')
        em.inputs[0].default_value = (g, g, g, 1); em.inputs[1].default_value = 1.0
        L.new(em.outputs[0], out.inputs[0])
        for sl in o.material_slots:
            sl.material = mt
        if not o.material_slots:
            o.data.materials.append(mt)
    # Cycles, one sample, no filter, no denoise: every pixel is exactly one part's grey (headless: no Workbench/EEVEE)
    sc.cycles.samples = 1; sc.cycles.use_denoising = False; sc.cycles.filter_width = 0.01; sc.cycles.max_bounces = 0
    sc.render.dither_intensity = 0.0
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def ink(colour_png, id_png, out_png, rim=0.0, colors=32):
    """the V1 finish: hard alpha, a 32-colour palette, a dark ink line on a part wherever a nearer part meets it, and a
    black outline round the silhouette. rim > 0 (the V1 kit): before the palette, each part's edges facing the light
    (up, left) take a lit 1 px rim and those facing away (down, right) a shade, wherever it meets something farther"""
    from PIL import Image, ImageFilter
    import numpy as np
    im = Image.open(colour_png).convert('RGBA')
    a = im.split()[3].point(lambda v: 255 if v >= 110 else 0)
    A = np.array(a) > 0
    idm = np.array(Image.open(id_png).convert('RGBA')).astype(np.int32)
    rank = np.where(idm[..., 3] > 0, (idm[..., 0] + 1) // 2, -1)
    H, W = rank.shape
    rgb = Image.new('RGB', im.size, (0, 0, 0)); rgb.paste(im.convert('RGB'), mask=a)
    if rim:
        c = np.array(rgb).astype(np.float32)
        def far(dy, dx):
            nb = np.full((H, W), -1)
            ys0, ys1 = max(0, -dy), H - max(0, dy)
            xs0, xs1 = max(0, -dx), W - max(0, dx)
            nb[ys0:ys1, xs0:xs1] = rank[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx]
            return A & (rank >= 0) & (nb < rank - 1)
        lit = far(-1, 0) | far(0, -1)
        shade = (far(1, 0) | far(0, 1)) & ~lit
        warm = np.array([255, 244, 222], np.float32)
        c[lit] = c[lit] + (warm - c[lit]) * (0.30 * rim)
        c[shade] = c[shade] * (1 - 0.22 * rim)
        rgb = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8), 'RGB')
    q = np.array(rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')).astype(np.int32)
    line = np.zeros((H, W), bool)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = np.full((H, W), -1)
        ys0, ys1 = max(0, -dy), H - max(0, dy)
        xs0, xs1 = max(0, -dx), W - max(0, dx)
        nb[ys0:ys1, xs0:xs1] = rank[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx]
        line |= A & (rank >= 0) & (nb > rank + 1)
    q[line] = (q[line] * 0.18 + np.array([10, 11, 14]) * 0.82).astype(np.int32)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ring = a.filter(ImageFilter.MaxFilter(3))
    out.paste((6, 7, 8, 255), mask=ring)
    out.paste(Image.fromarray(q.astype(np.uint8), 'RGB'), mask=a)
    out.save(out_png, optimize=True)


def shoot(name, build):
    reset(40)
    sun(4.2)
    area((-3, 3, 6), (0, 0, 0), 120, 4, name='fill')
    before = set(bpy.data.objects)
    build()
    piv = bpy.data.objects.new('piv', None); bpy.context.scene.collection.objects.link(piv)
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in bpy.data.objects:
        if o not in before and o is not piv and o.parent is None and o.type == 'MESH':
            o.parent = piv
    piv.rotation_euler = ROT
    frame_camera(objs)
    os.makedirs(OUT, exist_ok=True)
    p, pid = os.path.join(OUT, '_c.png'), os.path.join(OUT, '_id.png')
    sc = bpy.context.scene
    sc.cycles.filter_width = 0.75
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    id_pass(pid, objs)
    ink(p, pid, os.path.join(OUT, name + ('' if SIZE == 64 else '@%d' % SIZE) + '.png'))
    os.remove(p); os.remove(pid)
    print('tool', name, flush=True)


def sheet(names):
    from PIL import Image
    im = Image.new('RGBA', (len(names) * (SIZE * 2 + 8), SIZE * 2 + 8), (52, 60, 70, 255))
    for i, n in enumerate(names):
        t = Image.open(os.path.join(OUT, n + '.png')).resize((SIZE * 2, SIZE * 2), Image.NEAREST)
        im.alpha_composite(t, (i * (SIZE * 2 + 8) + 4, 4))
    im.save(os.environ.get('SHEET', os.path.join(OUT, '..', 'tools_sheet.png')))


def gen():
    """pack every icon in OUT into src/ui/icons8/bl.gen.ts: per icon base64 of [size, n colours, n x rgb, (run, index)...],
    index 255 transparent, rows of size px (px.gen.ts's packing with the size in front)"""
    import base64
    from PIL import Image
    rows = []
    for f in sorted(os.listdir(OUT)):
        if not f.endswith('.png'):
            continue
        im = Image.open(os.path.join(OUT, f)).convert('RGBA')
        pal, idx = [], []
        for r, g, b, a in im.getdata():
            if a < 128:
                idx.append(255); continue
            c = (r, g, b)
            if c not in pal:
                pal.append(c)
            idx.append(pal.index(c))
        assert len(pal) < 255, f
        out = [im.size[0], len(pal)] + [v for c in pal for v in c]
        i = 0
        while i < len(idx):
            j = i
            while j < len(idx) and idx[j] == idx[i] and j - i < 255:
                j += 1
            out += [j - i, idx[i]]
            i = j
        rows.append("  '%s': '%s'," % (f[:-4], base64.b64encode(bytes(out)).decode()))
    src = ('// GENERATED by tools/blender/ui/tools12.py gen() from tools/icons/blender/*.png (Blender-made V1 pixel icons:\n'
           '// the claw, the tools, the bench heads and the HUD icons). Do not edit.\n'
           'export const BL: Record<string, string> = {\n%s\n};\n' % '\n'.join(rows))
    open(os.path.join(REPO, 'src', 'ui', 'icons8', 'bl.gen.ts'), 'w').write(src)
    print('bl.gen.ts', len(rows), 'icons', len(src), 'bytes', flush=True)


if __name__ == '__main__':
    _ind.PIX['texel'] = 28
    names = [a for a in sys.argv[1:] if not a.startswith('-')]
    for k, fn in JOBS.items():
        if not names or k in names:
            shoot(k, fn)
    if os.environ.get('SHEET'):
        sheet([k for k in JOBS if os.path.exists(os.path.join(OUT, k + '.png'))])
    gen()
