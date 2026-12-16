"""HUD v11 (polish 3, from scratch; src/ui/UI-DESIGN.md): ONE machine round the view, built low poly in Blender with
pixel-art textures (the kit's PIX style: texture texel grid, flat shading, one palette a sprite, a 1 px black line) and
rendered at 1 px a CSS px (40 px a unit) for integer-scale display.

    tools/blender/.venv/bin/python tools/blender/ui/v11.py mock [backdrop.png]   the composed HUD over a world shot
    tools/blender/.venv/bin/python tools/blender/ui/v11.py [names...]           the sprites (public/ui/ind/v11/)

Modules (CSS px on the 1600 x 900 reference): the GEARBOX (bottom left: the vitals' gauge drum, the stores' counters),
the DASH LIP (bottom centre: five order levers, the tool rack with its belt-driven collar carriage, the ticker slot),
the TOWER (bottom right: the clock throttle and its gear train, the sol counters), the PORTHOLE (top left: the globe
behind an octagonal bezel, the name plate, the quest clipboard on a chain) and the SCOPE (top right: the survey map).
A cable bundle runs from the porthole down into the gearbox, a pipe from the scope down into the tower, and the
tower's motor pulley drives the toothed belt that carries the rack's collar.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import _ind  # noqa: E402
from _ind import (OUT, PAL, TAU, bevel, camera, circle, cylinder_x, fastener, flat, glass, metal, prism, rect,  # noqa: E402
                  render, reset, ring, rot2, rubber, sphere, sun, text, worn)

_ind.PIX.update(texel=20, low=True, colors=48)
VOUT = os.path.join(OUT, 'v11')
PPU = 40
GUN = '#3b4044'
SW, SH = 40.0, 22.5           # the reference screen in units (1600 x 900 CSS px)
import hud10  # noqa: E402
hud10.ink = lambda *a, **k: None   # the kit's pixel finish draws the line now
hud10.PPU = PPU


def U(x, y):
    """CSS px on the reference screen -> scene units (origin at the screen centre, +y up)"""
    return (x - SW * 20) / 40.0, (SH * 20 - y) / 40.0


def placed(fn, ox=0.0, oy=0.0, oz=0.0, rot=0.0):
    """build fn() at its origin, then turn it by rot about the origin and move it to (ox, oy, oz)"""
    before = set(bpy.data.objects)
    fn()
    c, s_ = math.cos(rot), math.sin(rot)
    for o in bpy.data.objects:
        if o not in before and o.parent is None:
            x, y = o.location.x, o.location.y
            o.location.x, o.location.y = x * c - y * s_ + ox, x * s_ + y * c + oy
            o.location.z += oz; o.rotation_euler.z += rot


def captured(job):
    """the build of a hud10 job, without its scene reset or render (run inside the caller's scene)"""
    def build():
        saved = {k: getattr(hud10, k) for k in ('shot', 'reset', 'camera', 'sun', 'render')}
        hud10.shot = lambda name, w, h, b, **k: b()
        hud10.reset = hud10.camera = hud10.sun = hud10.render = lambda *a, **k: None
        try:
            job()
        finally:
            for k, v in saved.items():
                setattr(hud10, k, v)
    return (0, 0, build)


def cable(name, pts, r, mat):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.resolution_u = 4
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for p, (x, y, z) in zip(sp.bezier_points, pts):
        p.co = (x, y, z); p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat)
    return o


def mats(seed=0):
    return dict(
        gm=worn('gm%d' % seed, GUN, P=4.0, seed=seed, wear=1.0, edge=0.13, polish=0.3),
        paint=worn('pt%d' % seed, '#4a5248', P=4.0, seed=seed + 1, wear=1.1, edge=0.16, chip=0.6),
        dark=worn('dk%d' % seed, '#25292b', P=4.0, seed=seed + 2, wear=0.8, edge=0.1),
        st=metal('st%d' % seed, '#8f9392', rough=0.3, P=4.0, seed=seed + 3, grime=1.2),
        br=metal('br%d' % seed, '#a9864a', rough=0.3, P=4.0, seed=seed + 4, grime=1.0),
        yel=worn('y%d' % seed, PAL['yellow'], P=6.0, seed=seed + 5, wear=1.3, edge=0.2),
        well=flat('w%d' % seed, '#0c0e0f', 0.8),
        cream=worn('c%d' % seed, PAL['cream'], P=4.0, seed=seed + 6, wear=0.6, edge=0.1),
        ink=flat('k%d' % seed, '#141515', 0.7),
        red=flat('r%d' % seed, '#8e2418', 0.6),
        rub=rubber('rb%d' % seed, '#161616', seed=seed),
    )


def bolts(pts, z, m, seed=0):
    kinds = ('hex', 'hex', 'slot', 'hex', 'cross', 'hex', 'socket', 'hex')
    for i, (x, y) in enumerate(pts):
        fastener(kinds[(i + seed) % len(kinds)], (x, y, z), 0.075, m['st'], m['well'], rot=i * 0.9 + seed)


# ------------------------------------------------------------------ the modules (built at their own origin)
DIALS = ('POWER', 'O2', 'FOOD', 'HULL', 'MOOD', 'CREW')


def gearbox(needles=True):
    """10 x 4.9 units: a cast housing, the gauge drum across its top (six dials on its face), five counters under it"""
    m = mats(71)
    W, H = 10.0, 4.9
    body = [(-W / 2, -H / 2), (W / 2, -H / 2), (W / 2, H / 2 - 1.1), (W / 2 - 0.9, H / 2 - 0.2), (-W / 2 + 0.6, H / 2), (-W / 2, H / 2 - 0.6)]
    o = prism('gb', body, 0, 0.5, m['paint']); bevel(o, 0.05, 1, 30)
    hood = [(-W / 2 + 0.2, 0.0)] + [(-W / 2 + 0.2 + (W - 0.4) * k / 12, 0.95 + 1.15 * math.sin(math.pi * k / 12) ** 0.5) for k in range(13)] + [(W / 2 - 0.2, 0.0)]
    o2 = prism('hood', hood, 0.5, 0.75, m['gm']); bevel(o2, 0.04, 1, 30)
    for k in range(1, 12, 2):
        x = -W / 2 + 0.2 + (W - 0.4) * k / 12
        fastener('hex', (x, 0.95 + 1.15 * math.sin(math.pi * k / 12) ** 0.5 - 0.14, 0.75), 0.06, m['st'], m['well'], rot=k)
    drum = cylinder_x('drum', 0.95, W - 1.2, (0, 0.95, 0.75), m['dark'], n=16)
    bevel(drum, 0.03, 1, 30)
    for i, nm in enumerate(DIALS):
        x = -W / 2 + 1.3 + i * (W - 2.6) / 5
        ring('bz%d' % i, circle(0.7, 24, x, 0.95), circle(0.52, 24, x, 0.95), 1.85, 2.11, m['br'] if i in (0, 3) else m['st'])
        prism('face%d' % i, circle(0.53, 24, x, 0.95), 1.83, 1.95, m['cream'])
        a0, a1 = math.radians(-50), math.radians(-10)
        prism('red%d' % i, [(x + 0.46 * math.cos(a0 + (a1 - a0) * k / 4), 0.95 + 0.46 * math.sin(a0 + (a1 - a0) * k / 4)) for k in range(5)] +
              [(x + 0.34 * math.cos(a1 - (a1 - a0) * k / 4), 0.95 + 0.34 * math.sin(a1 - (a1 - a0) * k / 4)) for k in range(5)], 1.95, 1.97, m['red'])
        ang = math.radians(150 - 37 * i)
        if needles:
            prism('ndl%d' % i, rot2([(-0.06, -0.03), (0.44, 0.0), (-0.06, 0.03)], ang, 0, 0), 1.98, 2.01, m['ink']).location = (x, 0.95, 0)
        sphere('cap%d' % i, 0.06, (x, 0.95, 2.03), m['st'], seg=8)
        prism('lp%d' % i, rect(1.05, 0.3, 0.04, cx=x, cy=-0.12), 0.5, 0.56, m['dark'])
        if needles:
            text('lt%d' % i, nm, 'stencil', 0.26, 0.56, 0.03, m['cream'], loc=(x, -0.15))
    # the stores' counters: five windows of rolling digits on a dark strip
    prism('cs', rect(W - 1.0, 1.05, 0.08, cy=-1.35), 0.5, 0.62, m['dark'])
    for i in range(5):
        x = -W / 2 + 1.5 + i * (W - 3.0) / 4
        prism('cw%d' % i, rect(1.3, 0.56, 0.02, cx=x, cy=-1.3), 0.62, 0.64, m['well'])
        for d in range(3):
            prism('cd%d%d' % (i, d), rect(0.36, 0.48, 0.0, cx=x - 0.4 + d * 0.4, cy=-1.3), 0.6, 0.66, m['cream'])
    bolts([(-W / 2 + 0.3, -H / 2 + 0.3), (W / 2 - 0.3, -H / 2 + 0.3), (-W / 2 + 0.35, H / 2 - 0.9), (W / 2 - 0.35, H / 2 - 1.4)], 0.5, m, 1)
    # the cable gland (the porthole's bundle comes in here)
    prism('gl', circle(0.32, 12, -W / 2 + 0.9, H / 2 - 0.1), 0.5, 0.9, m['br'])


LEVERS = (('B', 'BUILD', '#c9961c'), ('H', 'BEASTS', '#4f7a3a'), ('L', 'LAB', '#3c5f86'), ('K', 'PATH', '#c2581c'), ('T', 'TROOPS', '#8e2c20'))


def olever(i):
    """one order lever (arm and knob in its safety colour), pivot at the sprite's bottom centre; the DOM pulls it"""
    def build():
        m = mats(141 + i)
        prism('la', rect(0.16, 1.2, 0.0, cy=0.6), 0.6, 0.74, m['st'])
        sphere('lk', 0.32, (0, 1.25, 0.9), worn('kn%d' % i, LEVERS[i][2], P=4.0, seed=90 + i, wear=0.5, edge=0.16), seg=10)
    return build


def lip(levers=False):
    """24.5 x 3.9 units: the curved dash lip; five order levers at its left, the rack's bed in the middle"""
    m = mats(81)
    W, H = 24.5, 4.1
    top = [(-W / 2 + W * k / 24, H / 2 - 0.55 + 0.55 * math.sin(math.pi * k / 24)) for k in range(25)]
    o = prism('lip', [(-W / 2, -H / 2), (W / 2, -H / 2)] + top[::-1], 0, 0.55, m['paint']); bevel(o, 0.05, 1, 30)
    # the lip's rolled front edge and the hazard band only along the bottom
    prism('edge', [(x, y - 0.42) for x, y in top] + [(x, y) for x, y in top[::-1]], 0.55, 0.72, m['gm'])
    for k in range(1, 48):
        x, y = -W / 2 + W * k / 48, H / 2 - 0.55 + 0.55 * math.sin(math.pi * k / 48) - 0.21
        sphere('rv%d' % k, 0.05, (x, y, 0.72), m['st'], seg=6)
    prism('bay', rect(16.2, 2.95, 0.3, cx=1.25, cy=-0.25), 0.55, 0.57, m['well'])
    import mech
    gx = W / 2 - 1.9
    ring('port', circle(1.25, 24, gx, -0.2), circle(1.05, 24, gx, -0.2), 0.55, 0.85, m['gm'])
    prism('portw', circle(1.06, 24, gx, -0.2), 0.5, 0.56, m['well'])
    placed(mech._gear(24, 6, 131), gx, -0.2, 0.56)
    for k in range(8):
        a = TAU * k / 8 + 0.2
        fastener('hex', (gx + 1.15 * math.cos(a), -0.2 + 1.15 * math.sin(a), 0.85), 0.055, m['st'], m['well'], rot=k)
    prism('hz', rect(W - 0.6, 0.16, 0.0, cy=-H / 2 + 0.18), 0.55, 0.58, m['yel'])
    for k in range(0, 40):
        x = -W / 2 + 0.5 + k * (W - 1.0) / 40
        prism('hs%d' % k, [(x, -H / 2 + 0.1), (x + 0.14, -H / 2 + 0.1), (x + 0.28, -H / 2 + 0.26), (x + 0.14, -H / 2 + 0.26)], 0.58, 0.6, m['ink'])
    # five order levers: a slot each, a steel arm, a knob in its safety colour, a stamped key
    for i, (key, nm, col) in enumerate(LEVERS):
        x = -W / 2 + 1.0 + i * 1.12
        ring('lc%d' % i, rect(0.5, 2.15, 0.1, cx=x, cy=0.0), rect(0.3, 1.95, 0.06, cx=x, cy=0.0), 0.55, 0.68, m['gm'])
        prism('ls%d' % i, rect(0.3, 1.95, 0.06, cx=x, cy=0.0), 0.5, 0.56, m['well'])
        if levers:
            placed(olever(i), x, -0.3)
        prism('lt%d' % i, rect(0.46, 0.4, 0.04, cx=x, cy=-1.36), 0.55, 0.62, m['yel'])
        text('lk%s' % key, key, 'stencil', 0.3, 0.62, 0.03, m['ink'], loc=(x, -1.37))
    bolts([(-W / 2 + 0.3, -H / 2 + 0.45), (W / 2 - 0.3, -H / 2 + 0.45), (-W / 2 + 0.4, 1.0), (W / 2 - 0.4, 1.0)], 0.55, m, 3)


def tower():
    """5 x 6.2 units: the round-shouldered clock tower: a gear window, the sol counters, the belt's motor pulley"""
    m = mats(91)
    W, H = 5.0, 6.2
    sh = [(W / 2 * math.cos(math.pi * k / 10), H / 2 - 1.2 + 1.2 * math.sin(math.pi * k / 10)) for k in range(11)]
    o = prism('tw', [(-W / 2, -H / 2), (W / 2, -H / 2)] + sh, 0, 0.55, m['paint']); bevel(o, 0.05, 1, 30)
    # the gear window (the DOM turns the train in it)
    prism('win', rect(3.4, 1.9, 0.2, cy=-0.75), 0.5, 0.57, m['well'])
    ring('wfr', rect(3.6, 2.1, 0.25, cy=-0.75), rect(3.4, 1.9, 0.2, cy=-0.75), 0.55, 0.7, m['gm'])
    # sol / time counters
    prism('cs', rect(3.8, 0.7, 0.06, cy=-2.35), 0.55, 0.66, m['dark'])
    for i in range(6):
        prism('cd%d' % i, rect(0.42, 0.5, 0.0, cx=-1.3 + i * 0.5 + (0.25 if i > 2 else 0), cy=-2.35), 0.64, 0.68, m['cream'])
    text('ts', 'SOL', 'stencil', 0.2, 0.55, 0.03, m['cream'], loc=(-1.55, -2.85))
    # the motor pulley at the tower's left shoulder: it drives the rack's toothed belt
    ring('mp', circle(0.42, 16, -W / 2 + 0.45, 0.66), circle(0.12, 8, -W / 2 + 0.45, 0.66), 0.55, 0.8, m['st'])
    bolts([(-W / 2 + 0.3, -H / 2 + 0.3), (W / 2 - 0.3, -H / 2 + 0.3), (W / 2 - 0.35, 1.6), (-W / 2 + 0.35, 1.6)], 0.55, m, 5)
    prism('gl', circle(0.3, 12, W / 2 - 1.0, H / 2 - 0.05), 0.5, 0.9, m['br'])


def nameplate():
    m = mats(101)
    o = prism('np', rect(3.4, 0.72, 0.12), 0, 0.3, m['gm']); bevel(o, 0.03, 1, 30)
    prism('nw', rect(2.8, 0.44, 0.04), 0.3, 0.32, m['well'])
    bolts([(-1.5, 0), (1.5, 0)], 0.3, m, 2)


def ticker():
    m = mats(111)
    o = prism('tk', rect(6.0, 0.5, 0.1), 0, 0.3, m['gm']); bevel(o, 0.03, 1, 30)
    prism('ts', rect(5.4, 0.12, 0.0), 0.3, 0.32, m['well'])


def chain(x0, y0, x1, y1, z, m, link=0.22):
    n = max(2, int(math.dist((x0, y0), (x1, y1)) / link))
    a = math.atan2(y1 - y0, x1 - x0)
    for i in range(n):
        x, y = x0 + (x1 - x0) * (i + 0.5) / n, y0 + (y1 - y0) * (i + 0.5) / n
        if i % 2 == 0:
            ring('ch%d' % i, rot2(rect(0.3, 0.16, 0.06, cx=x, cy=y), a, x, y), rot2(rect(0.16, 0.06, 0.0, cx=x, cy=y), a, x, y), z, z + 0.06, m['st'])
        else:
            prism('cb%d' % i, rot2(rect(0.3, 0.05, 0.0, cx=x, cy=y), a, x, y), z - 0.06, z + 0.12, m['st'])


# ------------------------------------------------------------------ the composition (CSS centres on 1600 x 900)
LAYOUT = {
    'porthole': (92, 92), 'nameplate': (92, 186), 'card': (140, 298), 'scope': (1484, 124),
    'gearbox': (210, 802), 'lip': (880, 818), 'tower': (1494, 776), 'rack': (930, 812), 'throttle': (1494, 700),
    'ticker': (930, 752),
}


def compose():
    m = mats(121)
    hud10_builds = {k: captured(getattr(hud10, k)) for k in ('oct_globe', 'oct_map', 'rack', 'rack_sel', 'card', 'throttle', 'lever')}
    for k, fn, z in (('gearbox', gearbox, 0.2), ('lip', lambda: lip(True), 0.0), ('tower', tower, 0.0), ('nameplate', nameplate, 0.0), ('ticker', ticker, 0.7)):
        placed(fn, *U(*LAYOUT[k]), oz=z)
    placed(hud10_builds['oct_globe'][2], *U(*LAYOUT['porthole']))
    placed(hud10_builds['oct_map'][2], *U(*LAYOUT['scope']))
    placed(hud10_builds['card'][2], *U(*LAYOUT['card']))
    rx, ry = U(*LAYOUT['rack'])
    placed(hud10_builds['rack'][2], rx, ry, 0.72)
    selx = rx - 7.65 + 1.35 + 1.8 * 1          # the collar over socket 2
    placed(hud10_builds['rack_sel'][2], selx, ry + 0.25, 1.3)
    placed(hud10_builds['throttle'][2], *U(*LAYOUT['throttle']), oz=0.55)
    tx, ty = U(*LAYOUT['throttle'])
    placed(hud10_builds['lever'][2], tx, ty - 0.95, 1.0, rot=math.radians(15))   # in notch 1
    # the toothed belt over the rack (motor pulley in the tower -> idler at the rack's left end), clamped by the collar
    bx0, bx1, by = rx - 7.4, U(*LAYOUT['tower'])[0] - 2.05, ry + 1.45
    for yy in (by, by + 0.22):
        prism('belt', rect(bx1 - bx0, 0.08, 0.0, cx=(bx0 + bx1) / 2, cy=yy), 0.9, 0.98, m['rub'])
    ring('idl', circle(0.16, 12, bx0, by + 0.11), circle(0.05, 8, bx0, by + 0.11), 0.85, 1.0, m['st'])
    prism('strap', rect(0.16, 0.5, 0.0, cx=selx, cy=by - 0.12), 1.0, 1.1, m['st'])   # the collar's clamp on the belt
    # the cable bundle: porthole plate -> down the left edge -> the gearbox's gland
    gx, gy = U(*LAYOUT['gearbox'])
    px, py = U(*LAYOUT['nameplate'])
    for i, (col, dx) in enumerate((('#161616', 0.0), ('#2a2410', 0.14), ('#1d2226', 0.28))):
        cable('cb%d' % i, [(px - 1.4 + dx, py - 0.2, 0.3), (-SW / 2 + 0.55 + dx, py - 2.5, 0.35), (-SW / 2 + 0.55 + dx, gy + 3.0, 0.35), (gx - 4.1 + dx, gy + 2.45, 0.6)], 0.065, rubber('cbl%d' % i, col, seed=i))
    for k in range(3):
        ring('clamp%d' % k, rect(0.62, 0.28, 0.05, cx=-SW / 2 + 0.69, cy=py - 4.0 - k * 3.2), rect(0.5, 0.16, 0.0, cx=-SW / 2 + 0.69, cy=py - 4.0 - k * 3.2), 0.4, 0.5, m['st'])
    # the pipe: scope -> down the right edge -> the tower's gland
    sx, sy = U(*LAYOUT['scope'])
    twx, twy = U(*LAYOUT['tower'])
    cable('pipe', [(sx + 1.2, sy - 2.7, 0.3), (SW / 2 - 0.5, sy - 4.0, 0.4), (SW / 2 - 0.5, twy + 4.0, 0.4), (twx + 1.5, twy + 3.05, 0.6)], 0.13, m['br'])
    # the clipboard's chain from the name plate
    cx, cy = U(*LAYOUT['card'])
    chain(px + 0.6, py - 0.36, cx - 0.4, cy + 1.45, 0.25, m)


def mock(backdrop=None):
    reset(24)
    camera(SW, SH, PPU)
    sun(3.1)
    compose()
    p = os.path.join(VOUT, 'mock_hud.png')
    render(p)
    from PIL import Image
    hud = Image.open(p).convert('RGBA')
    bg = Image.open(backdrop).convert('RGBA').resize(hud.size) if backdrop else Image.new('RGBA', hud.size, (60, 72, 64, 255))
    bg.alpha_composite(hud)
    from PIL import ImageDraw, ImageFont
    d = ImageDraw.Draw(bg); d.fontmode = '1'
    f = ImageFont.truetype(os.path.join(OUT, '..', '..', 'fonts', 'departure-mono', 'DepartureMono-Regular.otf'), 11)
    f2 = ImageFont.truetype(os.path.join(OUT, '..', '..', 'fonts', 'departure-mono', 'DepartureMono-Regular.otf'), 22)
    cream, amber = (232, 224, 196), (255, 196, 92)
    d.text((48, 252), 'ORDERS', font=f, fill=(40, 36, 28)); d.text((48, 268), 'BUILD A STORE SHED', font=f, fill=(30, 28, 24))
    d.text((48, 284), 'PLANKS  0 / 4', font=f, fill=(30, 28, 24)); d.text((48, 300), 'BOLTS   2 / 2', font=f, fill=(60, 96, 50))
    d.text((40, 179), 'NEW HAVEN  SOL 3', font=f, fill=cream)
    for i, v in enumerate(('124', '429', '260', '026', '044')):
        d.text((48 + i * 70, 843), v, font=f2, fill=(20, 20, 20))
    d.text((1424, 857), '3  13:40', font=f2, fill=(20, 20, 20))
    d.text((1462, 216), 'NE 042', font=f, fill=amber)
    d.text((732, 742), 'CLAW', font=f, fill=amber)
    bg.convert('RGB').save(os.path.join(VOUT, 'mock.png'))
    print('wrote mock', flush=True)


def sprite(name, w, h, build):
    reset(40)
    camera(w, h, PPU)
    sun(3.1)
    build()
    render(os.path.join(VOUT, name + '.png'))


SPRITES = {
    'gearbox': (10.2, 5.4, lambda: gearbox(False)), 'lip': (24.7, 4.3, lip), 'tower': (5.2, 6.4, tower),
    'nameplate': (3.5, 0.8, nameplate), 'ticker': (6.1, 0.6, ticker),
}
for _i in range(5):
    SPRITES['olever%d' % _i] = (0.8, 3.2, olever(_i))

if __name__ == '__main__':
    os.makedirs(VOUT, exist_ok=True)
    args = [a for a in sys.argv[1:]]
    if args and args[0] == 'mock':
        mock(args[1] if len(args) > 1 else None)
    else:
        for k, (w, h, fn) in SPRITES.items():
            if not args or k in args:
                sprite(k, w, h, fn)
        hud10.HOUT = VOUT
        for k in ('rack', 'rack_sel', 'rack_lock', 'oct_globe', 'oct_map', 'throttle', 'lever', 'card', 'revolver', 'revolver_frame'):
            if not args or k in args:
                getattr(hud10, k)()
