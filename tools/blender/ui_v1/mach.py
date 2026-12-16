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

U, R, C, slab, zcyl, rod, dome = V.U, V.R, V.C, V.slab, V.zcyl, V.rod, V.dome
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
            'drum.r': (_drum_r, DRUM_W, DRUM_H, FRAMES), 'car': (_car, 32, 32, 1)}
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
            T.ink(os.path.join(V.TMP, name + '_cs.png'), os.path.join(V.TMP, name + '_is.png'), stk)
        im = Image.open(stk).convert('RGBA')
        gap = 3
        frames = [im.crop((0, k * (h + gap), w, k * (h + gap) + h)) for k in range(n)]
        if name == 'rail':                                   # the middle tile of the three
            frames = [fr.crop((TILE, 0, 2 * TILE, h)) for fr in frames]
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
