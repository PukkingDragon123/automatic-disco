"""THE DOCK'S MACHINE, V1 style (made in Blender like parts.py, which it reuses: one pixel per CSS pixel, the V1
oblique, texel-snapped worn materials, the V1 ink finish).

    tools/blender/.venv/bin/python tools/blender/ui_v1/mach.py      -> public/ui/v1/mach.png + mach.json

Over the dock's bays runs a guide: a steel channel with two chrome rods and a lead screw between them. A safety-yellow
carriage rides the rods and points down into the bay of the mode you aim at. The left drum is the drive (a motor
pinion turning the big gear on the screw's shaft, seen through its window); the right drum holds the encoder disc
that counts the screw's turns, read by an optical fork. While the carriage runs, the screw, the gears and the disc
turn: every moving part has four frames that loop (one thread pitch, one big-gear tooth, one disc hole), inked
together so the frames share one palette and nothing flickers.

Parts (all frames stacked in one column per part in the sheet):
  rail.<0..3>   a TILE of the guide, 56 px long (the paint noise, the rivets and the thread all repeat every 56 px)
  drum.l.<0..3> the drive drum, its bracket and the guide's end in its flange
  drum.r.<0..3> the encoder drum
  car           the carriage (its rods' bearings, saddle, nose, a lamp)
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import parts as V  # noqa: E402  (the V1 kit: helpers, materials, constants)
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402
import _ind  # noqa: E402
import tools12 as T  # noqa: E402
from _ind import NB, srgb, sun, area, link, reset, metal, flat, worn, bevel, prism  # noqa: E402

U, R, C, slab, zcyl, rod, dome, RR = V.U, V.R, V.C, V.slab, V.zcyl, V.rod, V.dome, V.RR
FRAMES = 4
TILE = 56                           # the guide repeats every 56 px (worn() paint noise period: P = 2 units)
RAIL_H = 26                         # the guide sprite's height: the channel spans y 3..21
AX = 12                             # the screw's axis (y) in the guide sprite
DRUM_W, DRUM_H, DY = 36, 44, 6      # drum sprites: the guide's y + DY


# ------------------------------------------------------------------ materials
def thread_mat(phase, cy, pitch=4.0):
    """the lead screw: bright machined steel cut by a dark helical groove, one turn every `pitch` px along x"""
    s = NB('thread%d_%d' % (int(phase * 100), int(cy)))
    x, y, z = s.co()                                    # object coordinates of a rod made along world x
    at = s.new('ShaderNodeMath', operation='ARCTAN2')
    s.put(at.inputs[0], s.math('SUBTRACT', z, -1.0 * U))
    s.put(at.inputs[1], s.math('ADD', y, cy * U))
    f = s.math('FRACT', s.math('ADD', s.math('ADD', s.math('DIVIDE', x, pitch * U), s.math('DIVIDE', at.outputs[0], math.tau)), phase))
    crest = s.math('ABSOLUTE', s.math('SUBTRACT', f, 0.5))
    groove = s.step(crest, 0.18, 0.24)
    base = s.mixc(groove, srgb('#c9ccc6'), srgb('#2a2823'))
    return s.out(base, 1.0, s.math('ADD', 0.25, s.math('MULTIPLY', groove, 0.4)))


def xrod(name, x0, x1, y, z, r, mat, n=10):
    """a rod along world x built in world coordinates (so a shader's object coordinates are the screen's)"""
    import bmesh
    bm = bmesh.new()
    a = [bm.verts.new((x0 * U, -(y + r * math.cos(math.tau * i / n)) * U, (z + r * math.sin(math.tau * i / n)) * U)) for i in range(n)]
    b = [bm.verts.new((x1 * U, -(y + r * math.cos(math.tau * i / n)) * U, (z + r * math.sin(math.tau * i / n)) * U)) for i in range(n)]
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    o = _ind._mesh(name, bm, mat)
    return _ind.smooth(o)


# ------------------------------------------------------------------ the guide
def guide(x0, x1, f, m, dy=0.0):
    """the channel, its lips and rivets, the two rods and the screw from x0 to x1 (px), the axis at AX + dy"""
    y0 = AX - 9 + dy
    slab('floor', R(x0, y0 + 2, x1 - x0, 14), -5, -3.4, m['well'])
    for yy in (y0, y0 + 16):                                       # the channel's two lips, riveted every 28 px
        slab('lip', R(x0, yy, x1 - x0, 2), -5, 0, V.tone_mat('dark', True, 1.2, 7), bev=0.6)
    for k in range(int(x0 // 28) - 1, int(x1 // 28) + 2):
        x = 14 + 28 * k
        if x0 + 1 < x < x1 - 1:
            for yy in (y0 + 1, y0 + 17):
                dome('rv', x, yy, 0.9, 0.0, m['steel'], sz=0.6, seg=8)
    for ry in (AX - 5 + dy, AX + 5 + dy):
        xrod('rod', x0, x1, ry, -1.4, 1.05, m['chrome'])
    xrod('screw', x0, x1, AX + dy, -1.0, 2.0, thread_mat(f / FRAMES, AX + dy), n=12)


@V.job('rail', TILE * 3, RAIL_H)
def _rail(f=0):
    guide(-4, TILE * 3 + 4, f, V.mats())


def gear_pts(T_, pr, phase, m=1.25):
    ra, rd, p, pts = pr + m * 0.9, pr - m, math.tau / T_, []
    for i in range(T_):
        c = phase + i * p
        for a, r in ((c - 0.36 * p, rd), (c - 0.18 * p, ra), (c + 0.18 * p, ra), (c + 0.36 * p, rd)):
            pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


def drum(side, f, m):
    """a drum on a bracket at the guide's end: its flange takes the channel, its window shows the moving part"""
    cx, cy = DRUM_W / 2, AX + DY
    housing = V.tone_mat('gun', False, 1.1, 5 if side == 'l' else 9)
    # the bracket: a web from the drum down to the console it is bolted to
    slab('web', [(p[0], p[1]) for p in R(cx - 7, cy, 14, DRUM_H - cy - 3, 3)], -9, -5.7, housing, bev=0.7)
    for bx in (cx - 4, cx + 4):
        dome('bb', bx, DRUM_H - 6, 1.0, -5.7, m['steel'], sz=0.6, seg=8)
    # (the guide itself is the HUD's rail strip, which runs on under the drum to its centre)
    # the housing: a ring round the window, six bolts
    dr = _ind.ring('drum', C(cx, cy, 16.4, 24), C(cx, cy, 12.4, 24), -6 * U, 1.2 * U, housing)
    bevel(dr, 0.8 * U, 1, 40)
    for k in range(6):
        a = math.tau * (k + 0.5) / 6 + (0.3 if side == 'r' else 0.0)
        dome('db', cx + 14.4 * math.cos(a), cy - 14.4 * math.sin(a), 1.0, 1.2, m['steel'], sz=0.6, seg=8)
    slab('win', C(cx, cy, 12.8, 24), -6.5, -5.5, m['ink'])
    if side == 'l':
        # the drive: the motor's pinion (6 teeth, bronze) turns the big gear (10 teeth) one tooth a loop
        a = f / FRAMES * math.tau / 8
        gc, pc = (cx - 2.4, cy + 2.4), (cx + 5.6, cy - 5.6)
        th = math.atan2(-(pc[1] - gc[1]), pc[0] - gc[0])          # from the big gear to the pinion (y up)
        big = [(gc[0] + x, gc[1] - y) for x, y in gear_pts(8, 7.0, th + a, m=1.9)]
        pin = [(pc[0] + x, pc[1] - y) for x, y in gear_pts(5, 3.6, th + math.pi + math.pi / 5 - a * 8 / 5, m=1.9)]
        prism('big', [(x * U, -y * U) for x, y in big], -5 * U, -3.6 * U, m['brass'])
        prism('pin', [(x * U, -y * U) for x, y in pin], -4.6 * U, -3.0 * U, m['brushed'])
        zcyl('bhub', gc[0], gc[1], 1.9, -3.6, -2.6, m['dsteel'], n=8)
        zcyl('bax', gc[0], gc[1], 0.8, -2.6, -2.3, m['chrome'], n=6)
        zcyl('phub', pc[0], pc[1], 1.2, -3.0, -2.2, m['dsteel'], n=6)
        for k in range(4):                                   # four lightening holes between the spokes
            t = th + a + math.pi / 4 + k * math.pi / 2
            zcyl('bhole', gc[0] + 4.1 * math.cos(t), gc[1] - 4.1 * math.sin(t), 1.45, -3.6, -3.5, m['ink'], n=8)
    else:
        # the encoder: a slotted disc on the screw's far shaft, six holes, one turn a hole a loop; the optical fork
        a = f / FRAMES * math.tau / 6
        disc = slab('disc', C(cx, cy, 10.0, 24), -5, -4, m['machined'])
        for k in range(6):
            t = a + math.tau * k / 6
            slab('hole', C(cx + 6.6 * math.cos(t), cy - 6.6 * math.sin(t), 1.7, 8), -3.95, -3.85, m['ink'])
        zcyl('ehub', cx, cy, 2.2, -4, -2.8, m['dsteel'], n=8)
        slab('mark', [(p[0], p[1]) for p in R(cx - 0.6, cy - 2.0, 1.2, 1.2)], -2.8, -2.7, m['brass'])
        del disc
        fork = slab('fork', R(cx + 6.5, cy - 3, 6, 6, 1), -5.5, -1.5, V.tone_mat('dark', False, 0.8, 11), bev=0.6)
        del fork
        dome('led', cx + 10.0, cy - 1.6, 0.8, -1.5, flat('fled', '#d8492e', 0.4), sz=0.5, seg=6)


@V.job('drum.l', DRUM_W, DRUM_H)
def _drum_l(f=0):
    drum('l', f, V.mats())


@V.job('drum.r', DRUM_W, DRUM_H)
def _drum_r(f=0):
    drum('r', f, V.mats())


@V.job('car', 32, 32)
def _car(f=0):
    m = V.mats()
    cx, cy = 16, AX
    yel = worn('car_y', '#d8b44a', P=2.0, seed=12, wear=0.55, edge=0.035, grime=0.5)
    for ry in (cy - 5, cy + 5):                                       # linear bearings on the rods
        slab('brg', R(cx - 11.5, ry - 2, 23, 4, 1), -2.4, 0.6, m['dsteel'], bev=0.5)
    sad = prism('saddle', [(x * U, -y * U) for x, y in [(cx - 7, cy - 8), (cx + 7, cy - 8), (cx + 9, cy - 6), (cx + 9, cy + 7), (cx - 9, cy + 7), (cx - 9, cy - 6)]][::-1], 0.6 * U, 3.0 * U, yel)
    bevel(sad, 0.8 * U, 1, 40)
    nose = prism('nose', [(x * U, -y * U) for x, y in [(cx - 4, cy + 7), (cx + 4, cy + 7), (cx + 1.2, cy + 14.5), (cx - 1.2, cy + 14.5)]][::-1], 0.8 * U, 2.8 * U, yel)
    bevel(nose, 0.5 * U, 1, 40)
    for sx, sy in ((-6, -5), (6, -5), (-6, 4), (6, 4)):
        zcyl('bolt', cx + sx, cy + sy, 1.0, 3.0, 3.7, m['dsteel'], n=6, rot=0.3)
    zcyl('lampb', cx, cy - 1, 2.6, 3.0, 3.6, m['dsteel'], n=10)
    zcyl('lamp', cx, cy - 1, 1.6, 3.6, 4.2, flat('clamp', '#e8a33a', 0.3), n=8)


# ------------------------------------------------------------------ the stores' conveyor
# A cleated rubber belt in side view looped round two pulleys. Belt speed is one cleat pitch (8 px) a loop of four
# frames. The pulleys' pitch radius makes half a turn round one exactly three pitches (pi * 7.64 = 24 px), so the
# cleats run on unbroken from the top run, round the pulley, onto the return run, and the pulley faces' six holes turn
# one hole a loop (60 degrees: 8 px / 7.64 px).
PITCH, RM, BT = 8, 24 / math.pi, 1.6          # cleat pitch, belt mid radius, belt thickness
BELT_H, BAX = 24, 12                           # the belt tile's height and its axis (y)
END_L_W, END_L_CX, END_L_H, END_L_CY = 26, 12, 38, 27   # the intake end: the pulley under its hood
END_R_W, END_R_CX = 22, 10


def poly(name, pts, z0, z1, mat, bev=0.0):
    """a prism from screen px points (y down), wound the way prism() wants them"""
    q = [(x * U, -y * U) for x, y in pts]
    if sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q))) < 0:
        q.reverse()
    o = _ind.prism(name, q, z0 * U, z1 * U, mat)
    if bev:
        bevel(o, bev * U, 1, 40)
    return o


def cleat_at(cx, cy, th, r0, w=2.0, h=1.5):
    """a cleat on the pulley arc: centre angle th (screen, clockwise), standing out from radius r0"""
    tx, ty, nx, ny = -math.sin(th), math.cos(th), math.cos(th), math.sin(th)
    bx, by = cx + nx * r0, cy + ny * r0
    return [(bx - tx * w / 2, by - ty * w / 2), (bx + tx * w / 2, by + ty * w / 2),
            (bx + tx * w / 2 + nx * h, by + ty * w / 2 + ny * h), (bx - tx * w / 2 + nx * h, by - ty * w / 2 + ny * h)]


def belt_runs(x0, x1, cy, f, rub, ox=0.0):
    """the top run (cleats up, moving right) and the return run (cleats down, moving left) from x0 to x1; cleat
    phase counted from ox (the left pulley's centre)"""
    top, bot = cy - RM - BT / 2, cy + RM - BT / 2
    poly('btop', [(x0, top), (x1, top), (x1, top + BT), (x0, top + BT)], -4.5, -0.5, rub)
    poly('bbot', [(x0, bot), (x1, bot), (x1, bot + BT), (x0, bot + BT)], -4.5, -0.5, rub)
    for k in range(int((x0 - ox) // PITCH) - 2, int((x1 - ox) // PITCH) + 2):
        a, b = ox + PITCH * k + 2 * f, ox + PITCH * k - 2 * f
        if x0 - 0.5 <= a and a + 2 <= x1 + 0.5:
            poly('cl', [(a, top - 1.5), (a + 2, top - 1.5), (a + 2, top + 0.2), (a, top + 0.2)], -4.3, -0.7, rub)
        if x0 - 0.5 <= b and b + 2 <= x1 + 0.5:
            poly('cl', [(b, bot + BT - 0.2), (b + 2, bot + BT - 0.2), (b + 2, bot + BT + 1.5), (b, bot + BT + 1.5)], -4.3, -0.7, rub)


def belt_frame(x0, x1, cy, m, ox=0.0):
    """the side frame between the runs: a riveted channel plate, an idler's axle bolt every 28 px, the dark behind"""
    poly('bback', [(x0, cy - RM + 1), (x1, cy - RM + 1), (x1, cy + RM - 1), (x0, cy + RM - 1)], -6, -5, m['well'])
    poly('bplate', [(x0, cy - 5.6), (x1, cy - 5.6), (x1, cy + 5.6), (x0, cy + 5.6)], -1.2, 0.4, V.tone_mat('gun', False, 1.0, 17), bev=0.5)
    poly('blip', [(x0, cy + 3.4), (x1, cy + 3.4), (x1, cy + 5.6), (x0, cy + 5.6)], 0.4, 0.9, V.tone_mat('dark', True, 1.2, 7), bev=0.4)
    for k in range(int((x0 - ox) // 28) - 1, int((x1 - ox) // 28) + 2):
        x = ox + 28 * k                                    # (on the tile's seam, never on the strip's cut ends)
        if x0 + 2 < x < x1 - 2:
            zcyl('ax', x, cy - 0.6, 1.5, 0.4, 1.2, m['dsteel'], n=6, rot=0.2)
            zcyl('axp', x, cy - 0.6, 0.6, 1.2, 1.5, m['chrome'], n=6)


def spokes(cx, cy, ro, ri, n, a0, z0, z1, mat, sw=1.3):
    """a spoked wheel's face: a rim ro..ri, n straight spokes from the hub (angle a0, screen clockwise)"""
    bevel(_ind.ring('rim', C(cx, cy, ro, 20), C(cx, cy, ri, 20), z0 * U, z1 * U, mat), 0.3 * U, 1, 40)
    for k in range(n):
        a = a0 + math.tau * k / n
        dx, dy, nx, ny = math.cos(a), math.sin(a), -math.sin(a) * sw / 2, math.cos(a) * sw / 2
        poly('spk', [(cx + nx, cy + ny), (cx + dx * (ri + 0.3) + nx, cy + dy * (ri + 0.3) + ny),
                     (cx + dx * (ri + 0.3) - nx, cy + dy * (ri + 0.3) - ny), (cx - nx, cy - ny)], z0, z1 - 0.3, mat)


def pulley(cx, cy, f, m, side):
    """a head pulley: the belt wrapped round its outer half, its machined face with six holes turning, the hub"""
    rub = m['rub']
    sgn = 1 if side == 'r' else -1
    n = 12
    seg = []
    for i in range(n):                                       # the wrap, from the top round to the bottom
        a0 = -math.pi / 2 + sgn * math.pi * i / n
        a1 = -math.pi / 2 + sgn * math.pi * (i + 1) / n
        r0, r1 = RM - BT / 2, RM + BT / 2
        seg.append([(cx + r1 * math.cos(a0), cy + r1 * math.sin(a0)), (cx + r1 * math.cos(a1), cy + r1 * math.sin(a1)),
                    (cx + r0 * math.cos(a1), cy + r0 * math.sin(a1)), (cx + r0 * math.cos(a0), cy + r0 * math.sin(a0))])
    for i, s in enumerate(seg):
        poly('wrap%d' % i, s, -4.5, -0.5, rub)
    # cleats on the wrap: arc position u = 2f + 8k from where the belt meets the pulley (the right one: from the top,
    # going down; the left: from the bottom, going up; both turn clockwise on screen)
    for k in range(3):
        u = 2 * f + PITCH * k + 1
        th = (-math.pi / 2 + u / RM) if side == 'r' else (math.pi / 2 + u / RM)
        poly('wcl', cleat_at(cx, cy, th, RM + BT / 2 - 0.2), -4.3, -0.7, rub)
    zcyl('pback', cx, cy, RM - BT / 2, -6, -5, m['well'], n=20)
    spokes(cx, cy, RM - BT / 2 - 0.3, RM - BT / 2 - 1.7, 6, math.radians(15 * f + 10), -4.6, -0.8, m['machined'])
    zcyl('phub', cx, cy, 1.9, -0.8, 0.2, m['dsteel'], n=8)
    zcyl('pax', cx, cy, 0.75, 0.2, 0.6, m['chrome'], n=6)


@V.job('belt', TILE * 3, BELT_H)
def _belt(f=0):
    m = V.mats()
    belt_runs(-4, TILE * 3 + 4, BAX, f, m['rub'])
    belt_frame(-4, TILE * 3 + 4, BAX, m)


@V.job('belt.l', END_L_W, END_L_H)
def _belt_l(f=0):
    m = V.mats()
    cx, cy = END_L_CX, END_L_CY
    pulley(cx, cy, f, m, 'l')
    belt_runs(cx, END_L_W + 0.5, cy, f, m['rub'], ox=cx)
    belt_frame(cx + RM - 0.5, END_L_W + 0.5, cy, m, ox=cx)
    # the intake hood over the belt's start: a sheet steel box the goods come out from under, a rubber curtain on its
    # open side, rivets, a lip along its top
    hood = V.tone_mat('dark', False, 1.1, 23)
    x0, x1, y0, y1 = cx - 11, cx + 12, cy - 25, cy - 8.2
    poly('hood', [(x0, y0 + 2), (x0 + 2, y0), (x1 - 1, y0), (x1, y0 + 1), (x1, y1), (x0, y1)], -7, 1.2, hood, bev=0.7)
    poly('hlip', [(x0 + 1, y0 + 3.2), (x1 - 1, y0 + 3.2), (x1 - 1, y0 + 4.6), (x0 + 1, y0 + 4.6)], 1.2, 1.7, V.tone_mat('dark', True, 1.2, 9), bev=0.3)
    poly('curtain', [(x1 - 0.2, y0 + 2), (x1 + 0.9, y0 + 2), (x1 + 0.9, y1 + 1.2), (x1 - 0.2, y1 + 1.2)], -7, 0.6, m['rub'])
    for rx, ry in ((x0 + 2.2, y0 + 7), (x1 - 2.2, y0 + 7), (x0 + 2.2, y1 - 2), (x1 - 2.2, y1 - 2)):
        dome('hr', rx, ry, 0.9, 1.2, m['steel'], sz=0.6, seg=8)
    for rx in (cx - 3.5, cx + 4.5):                          # two pressed stiffening ribs
        poly('hrib', [(rx - 0.8, y0 + 6), (rx + 0.8, y0 + 6), (rx + 0.8, y1 - 1.5), (rx - 0.8, y1 - 1.5)], 1.2, 1.9, hood, bev=0.4)
    # a feed chute's stub on its roof
    poly('chute', [(cx - 4.5, y0 - 0.2), (cx + 3.5, y0 - 0.2), (cx + 3.5, y0 + 1.2), (cx - 4.5, y0 + 1.2)], -5, 0.2, V.tone_mat('dark', False, 1.0, 5), bev=0.3)


@V.job('belt.r', END_R_W, BELT_H)
def _belt_r(f=0):
    m = V.mats()
    cx = END_R_CX
    pulley(cx, BAX, f, m, 'r')
    # the runs end at this pulley's centre; their cleat phase there is the strip's (whose length is whole pitches)
    belt_runs(-0.5, cx, BAX, f, m['rub'], ox=cx)
    belt_frame(-0.5, cx - RM + 0.5, BAX, m, ox=cx)


@V.job('parcel', 14, 12)
def _parcel(f=0):
    m = V.mats()
    for i, (y, s) in enumerate(((1.5, 31), (4.6, 32), (7.7, 33))):          # three planks, each its own wood
        wood = worn('wood%d' % i, ('#8c6a44', '#86653f', '#917048')[i], P=2.0, seed=s, wear=0.4, edge=0.05, grime=1.2)
        poly('plank', [(1.5, y), (12.5, y), (12.5, y + 2.9), (1.5, y + 2.9)], -3, 0.6, wood, bev=0.3)
    band = m['dsteel']
    for x in (1.2, 10.8):
        poly('band', [(x, 1.2), (x + 2, 1.2), (x + 2, 10.8), (x, 10.8)], -3.2, 1.0, band, bev=0.3)
    for x, y in ((2.2, 3), (11.8, 3), (2.2, 9), (11.8, 9)):
        dome('nail', x, y, 0.55, 1.0, m['steel'], sz=0.6, seg=6)


# ------------------------------------------------------------------ the corner's clockwork
CLK_W, CLK_H = 44, 30


def mesh_phase(pa, ta, ra, pb, tb, rb, pha):
    """the phase (radians, y up) gear b needs to mesh with gear a at phase pha; centres in screen px"""
    th = math.atan2(-(pb[1] - pa[1]), pb[0] - pa[0])
    p_a, p_b = math.tau / ta, math.tau / tb
    d = (pha - th) % p_a
    return th + math.pi - d * ra / rb + p_b / 2


@V.job('clock', CLK_W, CLK_H)
def _clock(f=0):
    """the clock's gear train behind a slot window: a brass wheel, a steel pinion, a brass wheel (8, 6, 8 teeth on
    one pitch), each turning one tooth a loop"""
    m = V.mats()
    house = V.tone_mat('gun', False, 1.1, 27)
    wx0, wy0, wx1, wy1 = 4, 5, 40, 25
    poly('cback', [(wx0, wy0), (wx1, wy0), (wx1, wy1), (wx0, wy1)], -4, -3, m['well'])
    for nm, pts in (('ct', [(0.5, 1.5), (43.5, 1.5), (43.5, wy0), (0.5, wy0)]), ('cb', [(0.5, wy1), (43.5, wy1), (43.5, 28.5), (0.5, 28.5)]),
                    ('cl', [(0.5, wy0), (wx0, wy0), (wx0, wy1), (0.5, wy1)]), ('cr', [(wx1, wy0), (43.5, wy0), (43.5, wy1), (wx1, wy1)])):
        poly(nm, pts, -4, 0.4, house, bev=0.5)
    for x, y in ((2.3, 3.3), (41.7, 3.3), (2.3, 26.7), (41.7, 26.7)):
        dome('cs', x, y, 0.8, 0.4, m['steel'], sz=0.6, seg=8)
    mod = 1.5
    A, B, Cg = (13.8, 16.0), (22.0, 11.3), (30.2, 16.0)
    ra, rb = 5.4, 5.4 * 6 / 8
    pa = math.tau / 8 * f / FRAMES + 0.2
    pb = mesh_phase(A, 8, ra, B, 6, rb, pa)
    pc = mesh_phase(B, 6, rb, Cg, 8, ra, pb)
    for nm, (gx, gy), t, r, ph, mat, z0 in (('ga', A, 8, ra, pa, m['brass'], -2.6), ('gb', B, 6, rb, pb, m['brushed'], -2.2),
                                            ('gc', Cg, 8, ra, pc, m['brass'], -2.6)):
        pts = [(gx + x, gy - y) for x, y in gear_pts(t, r, ph, m=mod)]
        poly(nm, pts, z0, z0 + 1.0, mat)
        zcyl(nm + 'h', gx, gy, 1.5 if t == 8 else 1.2, z0 + 1.0, z0 + 1.7, m['dsteel'], n=8)
        zcyl(nm + 'x', gx, gy, 0.6, z0 + 1.7, z0 + 2.0, m['chrome'], n=6)



# ------------------------------------------------------------------ the survey window's rail
SR_T, SR_H, SR_AX = 28, 12, 6
SP_W, SP_H = 16, 16


@V.job('srail', SR_T * 3, SR_H)
def _srail(f=0):
    m = V.mats()
    x0, x1 = -4, SR_T * 3 + 4
    poly('sfloor', [(x0, 3), (x1, 3), (x1, 9), (x0, 9)], -4, -3, m['well'])
    for y in (1.2, 9):
        poly('slip', [(x0, y), (x1, y), (x1, y + 1.8), (x0, y + 1.8)], -4, 0, V.tone_mat('dark', True, 1.2, 7), bev=0.4)
    for k in range(-1, 5):
        x = 14 + 28 * k
        if x0 < x < x1:
            dome('srv', x, 10, 0.7, 0.0, m['steel'], sz=0.6, seg=6)
    xrod('srod', x0, x1, SR_AX, -1.6, 1.0, m['chrome'])


def spulley(side, f, m):
    cx, cy = SP_W / 2, SR_AX + 2
    blk = V.tone_mat('gun', False, 1.1, 41 if side == 'l' else 43)
    slab('sblk', RR(1, 1, SP_W - 2, SP_H - 2, 2.5), -4, -1.2, blk, bev=0.5)
    zcyl('sback', cx, cy, 5.0, -1.2, -0.95, m['well'], n=16)
    spokes(cx, cy, 5.0, 3.9, 3, math.radians(30 * f + 15) * (1 if side == 'r' else -1), -0.95, 0.4, m['machined'], sw=1.3)
    zcyl('shub', cx, cy, 1.3, 0.4, 1.1, m['dsteel'], n=8)
    zcyl('sax', cx, cy, 0.5, 1.1, 1.4, m['chrome'], n=6)


@V.job('spul.l', SP_W, SP_H)
def _spul_l(f=0):
    spulley('l', f, V.mats())


@V.job('spul.r', SP_W, SP_H)
def _spul_r(f=0):
    spulley('r', f, V.mats())


@V.job('sled', 14, 16)
def _sled(f=0):
    m = V.mats()
    cx, cy = 7, SR_AX
    yel = worn('sled_y', '#d8b44a', P=2.0, seed=15, wear=0.55, edge=0.035, grime=0.5)
    slab('sbrg', R(cx - 6, cy - 2, 12, 4, 1), -2.0, 0.4, m['dsteel'], bev=0.4)
    s = poly('ssad', [(cx - 4, cy - 5), (cx + 4, cy - 5), (cx + 5, cy - 4), (cx + 5, cy + 4), (cx - 5, cy + 4), (cx - 5, cy - 4)], 0.4, 2.4, yel)
    bevel(s, 0.6 * U, 1, 40)
    n = poly('snose', [(cx - 2.5, cy + 4), (cx + 2.5, cy + 4), (cx + 0.7, cy + 9), (cx - 0.7, cy + 9)], 0.6, 2.2, yel)
    bevel(n, 0.4 * U, 1, 40)
    zcyl('slamp', cx, cy - 0.5, 1.1, 2.4, 2.9, flat('slmp', '#e8a33a', 0.3), n=8)


# ------------------------------------------------------------------ render: every frame raw, then inked together
def raw(name, w, h, samples, build):
    """parts.shoot without the finish: the colour and ID renders of one frame"""
    reset(samples)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.22
    sun(2.5)
    area((-2.0, 2.0, 7.0), (w * U / 2, -h * U / 2, 0), 14, 6, name='fill')
    before = set(bpy.data.objects)
    build()
    piv = link(bpy.data.objects.new('piv', None))
    sh = Matrix(((1, 0, V.SHEAR[0], 0), (0, 1, V.SHEAR[1], 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH' and not o.hide_render]
    for o in objs:
        if o.parent is None:
            o.parent = piv
            o.matrix_parent_inverse = sh
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h) * U; cam.clip_end = 200
    co = link(bpy.data.objects.new('cam', cam)); co.location = (w * U / 2, -h * U / 2, 40); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.cycles.filter_width = 0.75
    os.makedirs(V.TMP, exist_ok=True)
    p, pid = os.path.join(V.TMP, name + '_c.png'), os.path.join(V.TMP, name + '_id.png')
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    T.id_pass(pid, objs)
    return p, pid


def stack(paths, gap=3):
    from PIL import Image
    ims = [Image.open(p).convert('RGBA') for p in paths]
    w, h = ims[0].size
    out = Image.new('RGBA', (w, h * len(ims) + gap * (len(ims) - 1)), (0, 0, 0, 0))
    for i, im in enumerate(ims):
        out.paste(im, (0, i * (h + gap)))
    return out


def main():
    from PIL import Image
    jobs = {'rail': (_rail, TILE * 3, RAIL_H, FRAMES), 'drum.l': (_drum_l, DRUM_W, DRUM_H, FRAMES),
            'drum.r': (_drum_r, DRUM_W, DRUM_H, FRAMES), 'car': (_car, 32, 32, 1),
            'belt': (_belt, TILE * 3, BELT_H, FRAMES), 'belt.l': (_belt_l, END_L_W, END_L_H, FRAMES),
            'belt.r': (_belt_r, END_R_W, BELT_H, FRAMES), 'parcel': (_parcel, 14, 12, 1),
            'clock': (_clock, CLK_W, CLK_H, FRAMES),
            'srail': (_srail, SR_T * 3, SR_H, 1), 'spul.l': (_spul_l, SP_W, SP_H, FRAMES),
            'spul.r': (_spul_r, SP_W, SP_H, FRAMES), 'sled': (_sled, 14, 16, 1)}
    want = [a for a in sys.argv[1:] if not a.startswith('-')] or list(jobs)
    done = {}
    for name, (fn, w, h, n) in jobs.items():
        cs, ids = [], []
        stk = os.path.join(V.TMP, name + '_stack.png')
        if name in want or not os.path.exists(stk):
            for f in range(n):
                c, i = raw(f'{name}.{f}', w, h, 24, lambda f=f, fn=fn: fn(f))
                cs.append(c); ids.append(i)
            gap = 3
            stack(cs, gap).save(os.path.join(V.TMP, name + '_cs.png'))
            stack(ids, gap).save(os.path.join(V.TMP, name + '_is.png'))
            T.ink(os.path.join(V.TMP, name + '_cs.png'), os.path.join(V.TMP, name + '_is.png'), stk, rim=0.5, colors=40)
        im = Image.open(stk).convert('RGBA')
        gap = 3
        frames = [im.crop((0, k * (h + gap), w, k * (h + gap) + h)) for k in range(n)]
        if name in ('rail', 'belt'):                         # the middle tile of the three
            frames = [fr.crop((TILE, 0, 2 * TILE, h)) for fr in frames]
        if name == 'srail':
            frames = [fr.crop((SR_T, 0, 2 * SR_T, h)) for fr in frames]
        done[name] = frames
    # the sheet: one column per part, its frames under each other
    cols, x, meta = [], 0, {}
    H = max(sum(fr.size[1] for fr in frs) for frs in done.values())
    W = sum(frs[0].size[0] + 1 for frs in done.values())
    sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for name, frs in done.items():
        w, h = frs[0].size
        for k, fr in enumerate(frs):
            sheet.paste(fr, (x, k * h))
        meta[name] = [x, 0, w, h, len(frs)]
        x += w + 1
    sheet.save(os.path.join(V.OUT, 'mach.png'), optimize=True)
    json.dump({'v': 1, 'parts': meta, 'tile': TILE, 'axis': AX, 'drum_dy': DY}, open(os.path.join(V.OUT, 'mach.json'), 'w'), separators=(',', ':'))
    big = sheet.resize((W * 4, H * 4), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (58, 64, 70, 255)); bg.alpha_composite(big)
    bg.save(os.path.join(V.TMP, 'mach_sheet.png'))
    print('mach', W, 'x', H, meta, flush=True)


if __name__ == '__main__':
    main()
