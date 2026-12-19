"""THE V1 PARTS, MADE IN BLENDER (polish 5): every frame, bezel and control of the V1 UI as low-poly models with the
kit's hand-painted, texel-snapped materials (worn paint over primer, bare and brushed steel, brass, rubber, glass;
tools/blender/ui/_ind.py), lit by one 3/4 key from the top left and a cool fill, rendered top-down at ONE pixel per
CSS pixel through the V1 housing's oblique (a part's depth shows down and to the right, as machine.ts drew it), then
finished as pixel art: hard alpha, a 32-colour palette per sprite, a dark ink line where a nearer part meets another
and a black outline round the silhouette (tools12.ink).

Every part has a job (src/life/CREATURE-BIBLE.md section 4):
  plate.<tone>.<rail>     the housing: a cut-corner steel slab with a raised rail round its lip (9-slice; rail 0/5/8 px)
  guard.<corner>          corner guards: bent steel angle that takes the knocks where a panel meets the world
  bolt / bolt.l           hex bolts on washers: what holds the housing to the machine behind it
  rivet.<tone>            the rail's rivets, painted over with the panel
  screw / screw.l         slot screws that hold a well's lip or a key's bezel
  well.<lip>              a window: a dark recess behind a raised lip (9-slice)
  vent                    louvres over the electronics behind a hood (9-slice)
  gland.<cable>           a cable gland: the nut and rubber boot where a lead leaves the housing, and the lead
  handle                  a grab handle on two mounts (3-slice)
  hinge                   the hood's hinge: the lid over a panel's lamps and nameplate swings up on two of these
  weld.h / weld.v         weld beads along a joint (vertical seams, extra welds)
  hazard                  a yellow and black striped plate on a foot or a heavy key (9-slice)
  nameplate.<ground>      a printed plate on two rivets, the words drawn over it (9-slice)
  lamp.<s|m|l>.<col>.<0|1>  a pilot lamp: steel bezel, chrome ring, a glass lens off or lit
  toggle.<0|1>            a toggle switch down / up
  knob.<0..7>             a rotary knob at eight positions
  slot.<0..4>             an item socket: empty, filled, hot, picked, locked (9-slice)
  kbz.<tone>              a key's bezel with the well its cap sits in (9-slice)
  kcap.<tone>.<0..4>      a key cap: rest, hover, pressed, lit, disabled (9-slice)
  mbev / mface.<f>.<0..4> the title menu key: brushed bevel and anodised face per state (9-slice)
  led.<col>.<0|1>         the title key's LED in its brass ring
  mtrack / mthumb.<0..2>  the title slider: channel and its machined thumb (normal, hover, pressed)
  gear.<0..3>             a small brass gear in four steps of a tooth: turns only while what it drives is used
  needle.<0..15>          a gauge needle with its hub at sixteen angles
  tframe.<tone> / twell   the title panels: rounded anodised slab in a bright bevel, and their content well

    tools/blender/.venv/bin/python tools/blender/ui_v1/parts.py [name-prefix ...]   -> public/ui/v1/parts.png + parts.json
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'ui'))
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
import _ind  # noqa: E402
import tools12 as T  # noqa: E402
from _ind import (REPO, circle, flat, glass, lens, metal, prism, reset, ring, rubber, sphere, sun, area, link,  # noqa: E402
                  worn, bevel, hazard_fn, paint)

_ind.PIX.update(texel=28, low=True, colors=32, grain=1.0, tile=2)   # the V1 kit: hand-pixel grain on every material
U = 1.0 / 28.0                       # one CSS px in Blender units (28 texels a unit: one texel a pixel)
OUT = os.path.join(REPO, 'public', 'ui', 'v1')
TMP = os.path.join(HERE, '_tmp')
SHEAR = (-0.22, 0.36)                # the V1 oblique: depth shows down and to the right
# the V1 tones (machine.ts toneRamp base and light)
TONES = {'gun': ('#4f5a63', '#6f7b84'), 'steel': ('#aaafb3', '#d8dbd9'), 'dark': ('#45484d', '#6a6a6a'),
         'olive': ('#6d6f4a', '#959567'), 'cream': ('#d6caac', '#efe6cc'), 'red': ('#ab3c2f', '#d95d49'),
         'yellow': ('#d8b44a', '#f0d070'), 'blue': ('#3a5883', '#5e7ca5'), 'teal': ('#4d6f57', '#729575'),
         'brass': ('#b99d54', '#e8c772')}
LAMPS = {'green': '#74c862', 'amber': '#e8a33a', 'red': '#d8492e', 'white': '#eee4c6', 'teal': '#5cbfb4', 'violet': '#9a6cd0', 'lime': '#b4d24a', 'ember': '#e07a32'}
CABLES = {'k': '#1a1a18', 'y': '#c8a020', 'b': '#2a3440', 'r': '#7a1810'}
JOBS = []
META = {}


def job(name, w, h, nine=None, samples=24):
    def deco(fn):
        JOBS.append((name, w, h, nine, samples, fn))
        return fn
    return deco


# ------------------------------------------------------------------ px helpers (x right, y DOWN, z toward the viewer)
def R(x, y, w, h, ch=0.0):
    return _ind.rect(w * U, h * U, ch * U, cx=(x + w / 2) * U, cy=-(y + h / 2) * U)


def RR(x, y, w, h, r, n=3):
    """a rounded rectangle (low poly: n steps a corner)"""
    pts, cx, cy = [], x + w / 2, y + h / 2
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        ox, oy = cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)
        a0 = k * math.pi / 2 - math.pi / 2 + math.pi / 2
        for i in range(n + 1):
            a = a0 + (math.pi / 2) * i / n
            pts.append((ox + math.cos(a) * r * 1.0, oy + math.sin(a) * r))
    # y down to y up, counter-clockwise
    pts = [(px * U, -py * U) for px, py in pts]
    pts.reverse()
    return pts


def C(x, y, r, n=12, rot=0.0):
    return circle(r * U, n, x * U, -y * U, rot)


def P(x, y, z=0.0):
    return (x * U, -y * U, z * U)


def slab(name, pts, z0, z1, mat, bev=0.0):
    o = prism(name, pts, z0 * U, z1 * U, mat)
    if bev:
        bevel(o, bev * U, 1, 40)
    return o


def zcyl(name, x, y, r, z0, z1, mat, n=10, rot=0.0):
    return slab(name, C(x, y, r, n, rot), z0, z1, mat)


def dome(name, x, y, r, z, mat, sz=0.5, seg=10):
    return sphere(name, r * U, P(x, y, z), mat, sz=sz, seg=seg)


def rbox(name, w, h, d, loc, mat, rot):
    """a box w x h x d px centred on loc (px), turned by rot (euler) about its own centre"""
    o = prism(name, _ind.rect(w * U, h * U), -d / 2 * U, d / 2 * U, mat)
    o.location = P(*loc)
    o.rotation_euler = rot
    return o


def rod(name, a, b, r, mat, n=6):
    return T.cone(name, r * U, r * U, P(*a), P(*b), mat, n)


# ------------------------------------------------------------------ materials
def tone_mat(t, light=False, wear=0.8, seed=3):
    base, lt = TONES[t]
    return worn('t_%s_%d' % (t, light), lt if light else base, P=2.0, seed=seed, wear=wear, edge=0.14, grime=1.5)


def mats():
    return dict(
        steel=metal('st', '#9aa29c', rough=0.32, P=2.0, seed=3, grime=0.9),
        chrome=metal('cr', '#c4ccc8', rough=0.18, P=2.0, seed=13, brushed=0.6, grime=0.4),
        brushed=metal('bs', '#c3c6c2', rough=0.22, P=2.0, seed=13, brushed=1.0, grime=0.5),
        machined=metal('mc', '#b0b6b4', rough=0.26, P=2.0, seed=19, brushed=0.4, grime=0.6),
        dsteel=worn('ds', '#3c4246', P=2.0, seed=4, wear=1.0, edge=0.14),
        brass=metal('br', '#b08c4c', rough=0.3, P=2.0, seed=8),
        rub=rubber('rb', '#1d1c1b', seed=11),
        well=worn('w', '#121416', P=2.0, seed=21, wear=0.2, edge=0.05, grime=0.4),
        ink=flat('ink', '#121314', 0.6),
        cream=worn('cm', '#e4dcc0', P=2.0, seed=10, wear=0.5, edge=0.1),
        red=worn('rd', '#8a2018', P=2.0, seed=14, wear=0.6, edge=0.12),
    )


# ------------------------------------------------------------------ render one sprite
def shoot(name, w, h, samples, build):
    reset(samples)
    sc0 = bpy.context.scene
    sc0.world.node_tree.nodes['Background'].inputs[1].default_value = 0.22
    sun(2.5)
    area((-2.0, 2.0, 7.0), (w * U / 2, -h * U / 2, 0), 14, 6, name='fill')
    before = set(bpy.data.objects)
    build()
    piv = link(bpy.data.objects.new('piv', None))
    sh = Matrix(((1, 0, SHEAR[0], 0), (0, 1, SHEAR[1], 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in objs:
        if o.parent is None:
            o.parent = piv
            o.matrix_parent_inverse = sh
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h) * U; cam.clip_end = 200
    co = link(bpy.data.objects.new('cam', cam)); co.location = (w * U / 2, -h * U / 2, 40); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.cycles.filter_width = 0.75
    os.makedirs(TMP, exist_ok=True)
    p, pid = os.path.join(TMP, '_c.png'), os.path.join(TMP, '_id.png')
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    T.id_pass(pid, objs)
    out = os.path.join(TMP, name + '.png')
    T.ink(p, pid, out, rim=0.5, colors=40)
    print('part', name, w, 'x', h, flush=True)


# ================================================================== the housing
PL, PPAD, PCUT, PD = 168, 12, 8, 8          # plate size, pad, corner cut, depth
for _t in TONES:
    for _rw in (0, 5, 8):
        def _plate(t=_t, rw=_rw):
            m = mats()
            x0 = PPAD
            slab('slab', R(x0, x0, PL, PL, PCUT), -PD, 0, tone_mat(t, False, 1.0, 3), bev=2.0)
            if rw:
                ring('rail', R(x0, x0, PL, PL, PCUT), R(x0 + rw, x0 + rw, PL - 2 * rw, PL - 2 * rw, max(2, PCUT - rw * 0.55)), 0, 2.6 * U, tone_mat(t, True, 1.4, 7))
            del m
        job('plate.%s.%d' % (_t, _rw), PL + 2 * PPAD, PL + 2 * PPAD, nine=[40, 40, 40, 40])(_plate)


def _guard(fx, fy):
    def b():
        m = mats()
        L, c = PCUT + 16, PCUT
        pts = [(c, 0), (L, 0), (L, 5), (5, L), (0, L), (0, c)]
        pts = [((3 + x) if fx else (27 - x), (3 + y) if fy else (27 - y)) for x, y in pts]
        q = [(x * U, -y * U) for x, y in pts]
        area_ = sum(q[i][0] * q[(i + 1) % 6][1] - q[(i + 1) % 6][0] * q[i][1] for i in range(6))
        if area_ < 0:
            q.reverse()
        o = prism('guard', q, 0, 1.6 * U, m['dsteel']); bevel(o, 0.5 * U, 1, 40)
    return b


for _n, _fx, _fy in (('tl', 1, 1), ('tr', 0, 1), ('bl', 1, 0), ('br', 0, 0)):
    job('guard.' + _n, 30, 30)(_guard(_fx, _fy))


@job('bolt', 9, 9)
def _bolt():
    m = mats()
    _ind.hexbolt(P(4.5, 4.5, 0), 1.8 * U, m['steel'], washer=m['dsteel'], rot=0.3)


@job('bolt.l', 13, 13)
def _boltl():
    m = mats()
    _ind.hexbolt(P(6.5, 6.5, 0), 3.0 * U, m['chrome'], washer=m['dsteel'], rot=0.5)


for _t in TONES:
    def _rv(t=_t):
        dome('rivet', 3.5, 3.5, 1.4, 0, tone_mat(t, True, 1.3, 9), sz=0.6, seg=8)
    job('rivet.' + _t, 7, 7, samples=16)(_rv)


@job('screw', 7, 7)
def _screw():
    m = mats()
    _ind.screw(P(3.5, 3.5, 0), 1.5 * U, m['chrome'], m['ink'], rot=0.7)


@job('screw.l', 9, 9)
def _screwl():
    m = mats()
    _ind.screw(P(4.5, 4.5, 0), 2.6 * U, m['chrome'], m['ink'], rot=0.5)


for _lt in ('dark', 'brass'):
    def _well(lt=_lt):
        m = mats()
        lip, wc = 4, 5
        slab('back', R(8, 8, 48, 48, 2), -4, -3, m['well'])
        mt = m['brass'] if lt == 'brass' else worn('lip', '#3a3e44', P=2.0, seed=12, wear=1.0, edge=0.14)
        o = ring('lip', R(8 - lip, 8 - lip, 48 + 2 * lip, 48 + 2 * lip, wc + lip * 0.6), R(8, 8, 48, 48, wc), -3 * U, 3.4 * U, mt)
        bevel(o, 1.2 * U, 1, 40)
    job('well.' + _lt, 64, 64, nine=[16, 16, 16, 16])(_well)


@job('vent', 72, 24, nine=[8, 6, 8, 6])
def _vent():
    m = mats()
    ring('frame', R(2, 2, 68, 20, 2), R(4, 4, 64, 16, 1), 0, 1.4 * U, tone_mat('dark', True))
    slab('hole', R(4, 4, 64, 16), -3, -2, m['well'])
    for j in range(4):
        rbox('slat', 63, 2.4, 1.0, (36, 4 + 2 + j * 4, -0.6), m['dsteel'], (-0.55, 0, 0))


for _c, _col in CABLES.items():
    def _gland(col=_col, c=_c):
        m = mats()
        zcyl('nut', 8, 5, 3.4, 0, 2.2, m['steel'], n=6, rot=0.3)
        zcyl('boot', 8, 5, 2.6, 2.2, 4.4, m['rub'], n=10)
        cm = rubber('cab' + c, col, seed=5)
        pts = [(8, 5, 4.2), (8.4, 9, 5.6), (9.2, 15, 5.4), (9.6, 21, 3.6), (9.6, 28, 2.0)]
        T.cable('lead', 1.6 * U, [P(*p) for p in pts], cm)
    job('gland.' + _c, 18, 30)(_gland)


@job('handle', 14, 56, nine=[0, 14, 0, 14])
def _handle():
    m = mats()
    for y in (7, 49):
        zcyl('mount', 7, y, 3.0, 0, 1.2, m['dsteel'], n=8)
        zcyl('post', 7, y, 1.8, 1.2, 5.4, m['steel'], n=8)
    rod('grip', (7, 6, 5.6), (7, 50, 5.6), 1.5, m['chrome'], n=6)


@job('hinge', 22, 10)
def _hinge():
    m = mats()
    slab('leafa', R(2, 1, 8, 7, 1), 0, 0.8, m['dsteel'])
    slab('leafb', R(12, 1, 8, 7, 1), 0, 0.8, m['dsteel'])
    T.cyl('barrel', 1.8 * U, 4 * U, 18 * U, m['steel'], n=8, y=-4.5 * U, z=1.6 * U)
    for x in (5, 17):
        _ind.screw(P(x, 4.5, 0.8), 1.1 * U, m['chrome'], m['ink'], rot=0.4 + x)


for _d in ('h', 'v'):
    def _weld(d=_d):
        m = mats()
        pts = []
        for i in range(-2, 9):
            t = 2 + i * 2.6
            pts.append(((t if d == 'h' else 4) * U, -(4 if d == 'h' else t) * U, 0.2 * U, 0.6 if d == 'h' else 0.6 + math.pi / 2))
        _ind.bead('bead', pts, 1.4 * U, m['steel'], sz=0.55, seed=2)
    job('weld.' + _d, 28 if _d == 'h' else 8, 8 if _d == 'h' else 28, nine=[6, 0, 6, 0] if _d == 'h' else [0, 6, 0, 6])(_weld)


@job('hazard', 72, 16, nine=[4, 4, 4, 4])
def _hazard():
    yel = worn('hzy', '#d8a82a', P=2.0, seed=2, wear=0.7, edge=0.08)
    blk = worn('hzk', '#17171a', P=2.0, seed=4, wear=0.7, edge=0.04)
    o = slab('hz', R(2, 2, 68, 12, 1.5), -2.6, 1.4, yel); bevel(o, 0.4 * U, 1, 40)

    def clip(poly, lo, hi):
        for x0, keep in ((lo, lambda x: x >= lo), (hi, lambda x: x <= hi)):
            out = []
            for i in range(len(poly)):
                a, b = poly[i], poly[(i + 1) % len(poly)]
                if keep(a[0]):
                    out.append(a)
                if keep(a[0]) != keep(b[0]):
                    t = (x0 - a[0]) / (b[0] - a[0]); out.append((x0, a[1] + (b[1] - a[1]) * t))
            poly = out
            if not poly:
                break
        return poly
    # the black chevrons painted on, one every 8 px (the 9-slice's middle repeats whole periods)
    for x0 in range(-16, 76, 8):
        pts = clip([(x0, 13.0), (x0 + 4, 13.0), (x0 + 13, 3.0), (x0 + 9, 3.0)], 3.0, 69.0)
        if len(pts) >= 3:
            prism('stripe', [(x * U, -y * U) for x, y in reversed(pts)], 1.4 * U, 1.55 * U, blk)


for _g, _gc in (('yellow', '#d8b44a'), ('brass', '#b99d54'), ('cream', '#d6caac'), ('dark', '#3a3e44')):
    def _np(gc=_gc, g=_g):
        m = mats()
        mt = worn('np' + g, gc, P=2.0, seed=6, wear=0.5, edge=0.1)
        o = slab('plate', R(2, 2, 48, 20, 2), -2.7, 1.3, mt); bevel(o, 0.4 * U, 1, 40)
        for x in (5.5, 46.5):
            dome('rv', x, 12, 1.2, 1.3, m['chrome'], sz=0.7, seg=8)
    job('nameplate.' + _g, 52, 24, nine=[9, 6, 9, 6])(_np)


for _sz, _r in (('s', 2.0), ('m', 3.0), ('l', 5.0)):
    for _col, _hex in LAMPS.items():
        for _on in (0, 1):
            def _lamp(r=_r, hx=_hex, on=_on, col=_col):
                m = mats()
                S = math.ceil(2 * (r + 2.5)) + 2
                c = S / 2
                zcyl('bez', c, c, r + 1.8, 0, 1.4, m['dsteel'], n=12)
                o = _ind.ring('chr', C(c, c, r + 1.4, 12), C(c, c, r + 0.4, 12), 1.4 * U, 2.0 * U, m['chrome'])
                dome('lens', c, c, r, 1.4, lens('ln%s%d' % (col, on), hx, bool(on)), sz=0.8, seg=10)
            _S = math.ceil(2 * (_r + 2.5)) + 2
            job('lamp.%s.%s.%d' % (_sz, _col, _on), _S, _S, samples=20)(_lamp)


for _on in (0, 1):
    def _toggle(on=_on):
        m = mats()
        zcyl('nut', 6, 12, 3.1, 0, 1.4, m['steel'], n=6, rot=0.3)
        zcyl('boss', 6, 12, 2.1, 1.4, 3.4, m['chrome'], n=10)
        a, L = (0.62 if on else -0.62), 10
        tip = (6, 12 - math.sin(a) * L, 3.4 + math.cos(a) * L * 0.4)
        rod('lever', (6, 12, 3.2), tip, 1.1, m['chrome'])
        dome('ball', tip[0], tip[1], 1.7, tip[2], m['chrome'], sz=1.0, seg=8)
    job('toggle.%d' % _on, 12, 24)(_toggle)


for _i in range(8):
    def _knob(i=_i):
        m = mats()
        a = i * math.tau / 8
        zcyl('skirt', 7, 7, 5.6, 0, 0.8, m['steel'], n=14)
        slab('cap', C(7, 7, 4.4, 12), 0.8, 4.0, worn('kb', '#1e1f22', P=2.0, seed=4, wear=0.6, edge=0.1))
        rbox('mark', 1.2, 4.2, 0.6, (7 + math.sin(a) * 2.2, 7 - math.cos(a) * 2.2, 4.3), m['cream'], (0, 0, -a))
    job('knob.%d' % _i, 14, 14, samples=16)(_knob)


# ================================================================== sockets and keys
SS, SP = 56, 6
for _st in range(5):
    def _slot(st=_st):
        m = mats()
        lip = 7
        o = _ind.ring('cup', R(SP, SP, SS, SS, 6), R(SP + lip, SP + lip, SS - 2 * lip, SS - 2 * lip, 4), -6 * U, 0, tone_mat('gun', False, 0.9, 31))
        bevel(o, 1.4 * U, 1, 40)
        bed = rubber('bed', '#2a2c2e' if st != 4 else '#1a1b1c', seed=7)
        slab('bed', R(SP + lip - 1, SP + lip - 1, SS - 2 * lip + 2, SS - 2 * lip + 2, 4), -7.5, -6.5, bed)
        if st == 2:
            slab('glow', R(SP + lip, SP + SS - lip - 3, SS - 2 * lip, 2.5), -6.4, -6.2, flat('gl', '#9cc8d0', 0.4, k=0.9))
        if st == 3:
            slab('bar', R(SP + lip + 3, SP + SS - lip - 3, SS - 2 * lip - 6, 1.6), -6.2, -5.0, flat('amb', '#e8a33a', 0.4, k=1.0))
        _ind.hexbolt(P(SP + SS - 5, SP + SS - 5, 0), 1.5 * U, m['steel'], washer=m['dsteel'], rot=0.2)
        _ind.screw(P(SP + 5, SP + SS - 5, 0), 1.2 * U, m['chrome'], m['ink'], rot=0.8)
        if st == 4:
            for a in (0.785, -0.785):
                rbox('bar', SS - 12, 2.4, 2.0, (SP + SS / 2, SP + SS / 2, 1.2), m['red'], (0, 0, a))
    job('slot.%d' % _st, SS + 2 * SP, SS + 2 * SP, nine=[19, 19, 19, 19])(_slot)


KW, KH, KP = 48, 34, 6
for _t in ('dark', 'gun', 'olive'):
    def _kbz(t=_t):
        m = mats()
        o = slab('bez', R(KP, KP, KW, KH, 4), -3, 0, tone_mat(t, False, 1.0, 5)); bevel(o, 0.9 * U, 1, 40)
        del m
    job('kbz.' + _t, KW + 2 * KP, KH + 2 * KP, nine=[12, 12, 12, 12])(_kbz)


@job('kpit', 44, 32, nine=[6, 6, 6, 6])
def _kpit():
    """the hole a key cap travels in: dark walls, a darker floor"""
    m = mats()
    _ind.ring('wall', R(2, 2, 40, 28, 2), R(4, 4, 36, 24, 1), -4 * U, 0, worn('pw', '#202326', P=2.0, seed=3, wear=0.4))
    slab('floor', R(3, 3, 38, 26, 1), -5, -4, m['well'])

CW, CH, CP = 36, 24, 6
ZST = {0: 8.0, 1: 8.0, 2: 1.4, 3: 4.0, 4: 8.0}
DIM = {0: 1.0, 1: 1.16, 2: 0.88, 3: 1.05, 4: 0.55}
for _t in ('cream', 'yellow', 'red', 'gun', 'olive', 'steel', 'dark'):
    for _st in range(5):
        def _cap(t=_t, st=_st):
            base, lt = TONES[t]
            k = DIM[st]
            mt = worn('cap%s%d' % (t, st), base, P=2.0, seed=5, wear=0.5, edge=0.12, shade=k)
            o = slab('cap', R(CP, CP + 2, CW, CH, 3), ZST[st] - 11, ZST[st], mt); bevel(o, 1.1 * U, 1, 40)
            if st == 3:  # lit: the cap's own lamp glows through a frosted strip along its foot
                slab('strip', R(CP + 4, CP + 2 + CH - 4, CW - 8, 1.5), ZST[st], ZST[st] + 0.3, flat('lit', '#e8a33a', 0.4, k=1.0))
        job('kcap.%s.%d' % (_t, _st), CW + 2 * CP, CH + 2 * CP + 4, nine=[11, 11, 11, 11], samples=20)(_cap)


# ================================================================== the title kit (menu, settings, codex)
for _t, _c in (('gun', '#4a535c'), ('dark', '#2e343a'), ('steel', '#7a828a')):
    def _tframe(t=_t, c=_c):
        m = mats()
        o = slab('bevel', RR(9, 9, 174, 174, 17), -14, -2, m['brushed']); bevel(o, 1.0 * U, 1, 40)
        an = metal('an' + t, c, rough=0.46, P=2.0, seed=23, grime=0.5)
        o = slab('slab', RR(12, 12, 168, 168, 14), -16, 0, an); bevel(o, 1.4 * U, 1, 40)
    job('tframe.' + _t, 192, 192, nine=[40, 40, 40, 40])(_tframe)


@job('twell', 64, 64, nine=[18, 18, 18, 18])
def _twell():
    m = mats()
    o = _ind.ring('lip', RR(3, 3, 58, 58, 9), RR(8, 8, 48, 48, 6), 0, 3 * U, m['machined']); bevel(o, 0.8 * U, 1, 40)
    slab('rec', RR(7, 7, 50, 50, 6), -2, -1, flat('blk', '#060708', 0.95))


@job('mbev', 64, 40, nine=[12, 12, 12, 12])
def _mbev():
    m = mats()
    _ind.ring('bev', RR(6, 6, 52, 28, 6), RR(9, 9, 46, 22, 4.5), -5 * U, 0, m['brushed'])


FACE = {'steel': '#39414a', 'amber': '#c0862c', 'red': '#9a2e24'}
MK = {0: 1.0, 1: 1.22, 2: 0.82, 3: 1.1, 4: 0.55}
for _f, _fc in FACE.items():
    for _st in range(5):
        def _mface(fc=_fc, st=_st, f=_f):
            mt = metal('mf%s%d' % (f, st), fc, rough=0.42, P=2.0, seed=7, grime=0.4)
            mt.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0.2
            k = MK[st]
            # the anodised face's brightness per state (hover lifts it, a press sinks and darkens it, lit warms it)
            z0 = -0.6 if st == 2 else 1.0
            o = slab('face', RR(9, 9, 46, 22, 4.5), z0 - 4, z0, mt); bevel(o, 0.8 * U, 1, 40)
            bs = mt.node_tree.nodes['Principled BSDF']
            mul = mt.node_tree.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
            mul.inputs['Factor'].default_value = 1.0
            src = bs.inputs['Base Color'].links[0].from_socket if bs.inputs['Base Color'].links else None
            if src is not None:
                mt.node_tree.links.new(src, mul.inputs['A'])
                mul.inputs['B'].default_value = (k, k * (0.96 if st == 3 else 1), k * (0.86 if st == 3 else 1), 1)
                mt.node_tree.links.new(mul.outputs['Result'], bs.inputs['Base Color'])
        job('mface.%s.%d' % (_f, _st), 64, 40, nine=[12, 12, 12, 12], samples=20)(_mface)


for _c, _hx in (('green', LAMPS['green']), ('amber', LAMPS['amber']), ('red', LAMPS['red'])):
    for _on in (0, 1):
        def _led(hx=_hx, on=_on, c=_c):
            m = mats()
            T.torus('ring', 4.6 * U, 1.2 * U, P(7, 7, 1.2), m['brass'], axis='Z', seg=12, tube=4)
            dome('led', 7, 7, 3.4, 1.0, lens('led%s%d' % (c, on), hx, bool(on)), sz=0.8, seg=10)
        job('led.%s.%d' % (_c, _on), 14, 14, samples=20)(_led)


@job('mtrack', 76, 40, nine=[18, 20, 18, 20])
def _mtrack():
    m = mats()
    o = slab('bev', RR(6, 6, 64, 28, 5), -5, 0, m['brushed']); bevel(o, 0.8 * U, 1, 40)
    slab('slab', RR(9, 9, 58, 22, 3.5), 0, 1.6, metal('an', '#2e343a', rough=0.46, P=2.0, seed=5, grime=0.5))
    _ind.ring('lip', RR(13, 12, 50, 16, 2.5), RR(15, 14, 46, 12, 2), 1.6 * U, 3.4 * U, m['machined'])
    slab('chan', RR(15, 14, 46, 12, 2), 0.6, 1.8, flat('blk', '#040507', 0.95))


for _st in range(3):
    def _thumb(st=_st):
        m = mats()
        z = 0.0 if st != 2 else -1.6
        slab('collar', RR(4.5, 17, 19, 12, 1.5), -1 + z, 2.2 + z, m['brass'])
        k = 1.18 if st == 1 else 0.86 if st == 2 else 1.0
        mt = metal('kn%d' % st, '#b0b6b4', rough=0.26, P=2.0, seed=19, brushed=0.4, grime=0.6)
        bs = mt.node_tree.nodes['Principled BSDF']
        mul = mt.node_tree.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        src = bs.inputs['Base Color'].links[0].from_socket
        mt.node_tree.links.new(src, mul.inputs['A']); mul.inputs['B'].default_value = (k, k, k, 1)
        mt.node_tree.links.new(mul.outputs['Result'], bs.inputs['Base Color'])
        o = slab('cap', RR(6, 6, 16, 34, 3), 2 + z, 9 + z, mt); bevel(o, 1.0 * U, 1, 40)
        for dx in (-4, 4):
            slab('rib', R(14 + dx - 0.7, 11, 1.4, 24), 9 + z, 9.8 + z, m['dsteel'])
        slab('index', R(13, 10, 2, 26, 0.5), 9 + z, 10.2 + z, flat('idx', '#e8a33a', 0.4, k=1.0))
    job('mthumb.%d' % _st, 28, 46)(_thumb)


for _f in range(4):
    def _gear(f=_f):
        m = mats()
        rot = f * (math.tau / 8) / 4
        pts = []
        for i in range(32):
            a = rot + i * math.tau / 32
            r = 5.6 if (i // 2) % 2 == 0 else 4.2
            pts.append((8 + r * math.cos(a), 8 - r * math.sin(a)))
        q = [(x * U, -y * U) for x, y in pts]
        prism('gear', q, 0, 1.6 * U, m['brass'])
        zcyl('hub', 8, 8, 1.8, 1.6, 2.4, m['dsteel'], n=8)
        zcyl('axle', 8, 8, 0.8, 2.4, 2.9, m['steel'], n=6)
        # a single spoke hole so the turn reads
        zcyl('hole', 8 + 3.0 * math.cos(rot + 0.4), 8 - 3.0 * math.sin(rot + 0.4), 0.8, 1.6, 1.8, m['ink'], n=6)
    job('gear.%d' % _f, 16, 16, samples=20)(_gear)


for _i in range(16):
    def _needle(i=_i):
        m = mats()
        a = -math.pi * 0.75 + i * (math.pi * 1.5) / 15
        L = 9.0
        tip = (12 + math.sin(a) * L, 12 - math.cos(a) * L, 1.6)
        tail = (12 - math.sin(a) * 3, 12 + math.cos(a) * 3, 1.6)
        rod('shaft', tail, tip, 0.7, worn('nd', '#1a1b1c', P=2.0, seed=2, wear=0.3), n=4)
        mid = (12 + math.sin(a) * L * 0.72, 12 - math.cos(a) * L * 0.72, 1.7)
        rod('tip', mid, tip, 0.75, m['red'], n=4)
        zcyl('hub', 12, 12, 2.0, 0, 2.6, m['brass'], n=10)
    job('needle.%d' % _i, 24, 24, samples=16)(_needle)


# ================================================================== pack
def pack(names):
    from PIL import Image
    ims = {n: Image.open(os.path.join(TMP, n + '.png')).convert('RGBA') for n in names if os.path.exists(os.path.join(TMP, n + '.png'))}
    order = sorted(ims, key=lambda n: (-ims[n].size[1], n))
    W, x, y, rowh, at = 1024, 0, 0, 0, {}
    for n in order:
        w, h = ims[n].size
        if x + w > W:
            x, y, rowh = 0, y + rowh + 1, 0
        at[n] = (x, y, w, h)
        x += w + 1
        rowh = max(rowh, h)
    H = y + rowh
    atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for n, (x, y, w, h) in at.items():
        atlas.paste(ims[n], (x, y))
    os.makedirs(OUT, exist_ok=True)
    atlas.save(os.path.join(OUT, 'parts.png'), optimize=True)
    nine = {j[0]: j[3] for j in JOBS}
    meta = {n: list(at[n]) + (nine.get(n) or []) for n in sorted(at)}
    json.dump({'v': 1, 'parts': meta}, open(os.path.join(OUT, 'parts.json'), 'w'), separators=(',', ':'))
    # a review sheet at 3x on a mid grey
    sheet = atlas.resize((W * 2, H * 2), Image.NEAREST)
    bg = Image.new('RGBA', sheet.size, (58, 64, 70, 255)); bg.alpha_composite(sheet)
    bg.save(os.path.join(TMP, 'sheet.png'))
    print('atlas', W, 'x', H, len(at), 'parts', os.path.getsize(os.path.join(OUT, 'parts.png')), 'bytes', flush=True)


if __name__ == '__main__':
    pre = [a for a in sys.argv[1:] if not a.startswith('-')]
    for name, w, h, nine, samples, fn in JOBS:
        if '--pack' in sys.argv:
            break
        if not pre or any(name.startswith(p) for p in pre):
            shoot(name, w, h, samples, fn)
    pack([j[0] for j in JOBS])
