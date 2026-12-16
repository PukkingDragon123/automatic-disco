"""HUD v10 hero pieces (polish 3), modelled and rendered in Blender to public/ui/ind/hud10/*.png at 2x the screen
density (80 px a unit, one unit = 40 CSS px), lit by the kit's top-left key, finished with a 1 CSS px black ink line
like the game's 3D:

    tools/blender/.venv/bin/python tools/blender/ui/hud10.py [names...]

Worn gunmetal and painted steel; safety yellow and orange only as accents; brass and copper fittings; rubber grips;
real glass. Paint is chipped where hands touch (the grips, the slot lips, the lever knob), grime sits in the crevices.
  rack          the tool rack: a welded beam with 8 sunk tool sockets, each with two spring clamps, an engraved
                key stamp (1-8) and a charge slot under it (the DOM puts the icon, the bar and the lamp in)
  rack_sel      a brass collar that drops over the chosen socket
  rack_lock     a padlocked hasp over a socket not yet fitted
  oct_globe     a heavy octagonal bezel for the planet portrait (glass well 104 CSS px across)
  oct_map       the minimap's octagonal bezel with the compass points engraved and a heading plate
  throttle      the time throttle quadrant: a notched brass gate (STOP 1 2 3 engraved) on a gunmetal plate
  lever         its lever: a steel arm with a rubber-gripped knob (pivot at the bottom centre)
  card          a pinned order card: a gunmetal clipboard with a bulldog clip (the paper and its text are DOM)
  revolver      the tool wheel's cylinder: eight chambers in a blued steel drum (turns under the frame)
  revolver_frame the wheel's fixed frame: the top strap with the index pawl and a glass name window
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from _ind import (OUT, PAL, TAU, bead, bevel, camera, circle, fastener, flat, glass, hexbolt, metal, prism, prisms, rect,  # noqa: E402
                  render, reset, ring, rot2, rubber, smooth, sphere, sun, text, worn)

HOUT = os.path.join(OUT, 'hud10')
PPU = 80
GUN = '#3b4044'
JOBS = {}


def job(fn):
    JOBS[fn.__name__] = fn
    return fn


def ink(path, w=2):
    """the black outline round the silhouette (w px at 2x = 1 CSS px)"""
    from PIL import Image, ImageFilter
    import numpy as np
    im = Image.open(path).convert('RGBA')
    a = im.split()[3]
    g = a.filter(ImageFilter.MaxFilter(2 * w + 1))
    out = Image.new('RGBA', im.size, (8, 9, 10, 0))
    out.putalpha(g)
    out.alpha_composite(im)
    out.save(path)
    _ = np


def shot(name, w, h, build, samples=48, energy=3.1):
    reset(samples)
    camera(w, h, PPU)
    sun(energy)
    build()
    p = os.path.join(HOUT, name + '.png')
    render(p)
    ink(p)


def hand_lip(cy, lo, hi):
    """paint rubbed off along a lip fingers reach over (y from lo to hi)"""
    def fn(s):
        _, y, _ = s.co()
        return s.step(y, lo, hi)
    _ = cy
    return fn


def octagon(r, rot=TAU / 16):
    return [(r * math.cos(rot + TAU * i / 8), r * math.sin(rot + TAU * i / 8)) for i in range(8)]


def _clamp_on(x, y, steel, brass):
    """the two spring jaws over the well's side edges that hold a tool in its socket"""
    for flip in (False, True):
        s = 1 if flip else -1
        jx = x + s * 0.58
        o = prism('jaw', [(jx - 0.06, y - 0.26), (jx + 0.06, y - 0.26), (jx + 0.06, y + 0.26), (jx - 0.06, y + 0.26)], 0.52, 0.6, steel)
        bevel(o, 0.02, 2, 30)
        prism('lip', [(jx - s * 0.06, y - 0.2), (jx - s * 0.12, y - 0.16), (jx - s * 0.12, y + 0.16), (jx - s * 0.06, y + 0.2)], 0.53, 0.59, steel)
        for yy in (-0.2, 0.2):
            prism('pin', circle(0.03, 16, jx, y + yy), 0.6, 0.63, brass)
    return []


def _clamp(x, y, flip, m, steel):
    """a spring clamp jaw on its pivot pin (flip: the right-hand jaw)"""
    s = -1 if flip else 1
    jaw = [(0, -0.22), (s * 0.08, -0.22), (s * 0.1, 0.18), (s * 0.02, 0.24), (0, 0.2)]
    jaw = [(x + a, y + b) for a, b in jaw] if not flip else [(x + a, y + b) for a, b in reversed(jaw)]
    o = prism('jaw', jaw, 0.1, 0.2, m)
    bevel(o, 0.012, 2, 30)
    prism('pin', circle(0.03, 16, x + s * 0.05, y - 0.15), 0.2, 0.24, steel)
    coil = ring('coil', circle(0.045, 20, x + s * 0.05, y - 0.15), circle(0.03, 20, x + s * 0.05, y - 0.15), 0.12, 0.19, steel)
    smooth(coil)


@job
def rack():
    """8 sockets, 64 CSS px (1.6 u) each with 8 px (0.2 u) between, on a 612 x 104 CSS px beam"""
    W, H = 15.3, 2.6
    n, cell, gap = 8, 1.6, 0.2

    def build():
        beam = worn('beam', GUN, P=W, seed=31, wear=1.1, hand=hand_lip(0, -1.05, -1.3), edge=0.12, polish=0.4)
        dark = flat('well', '#07090a', 0.9)
        steel = metal('st', '#8f9392', rough=0.3, P=W, seed=32, grime=1.2)
        brass = metal('br', '#a9864a', rough=0.32, P=W, seed=33, grime=1.0)
        yel = worn('yel', PAL['yellow'], P=W, seed=34, wear=0.55, edge=0.1)
        hz = worn('hz', PAL['yellow'], P=W, seed=39, wear=0.7, edge=0.1)
        # a hazard-striped kick strip along the foot of the beam (yellow plate, black bars over it)
        prism('kick', rect(W - 0.9, 0.16, 0.02, cy=-H / 2 + 0.2), 0.42, 0.46, hz)
        k = 0
        x = -W / 2 + 0.5
        while x < W / 2 - 0.6:
            prism('bar', [(x, -H / 2 + 0.12), (x + 0.14, -H / 2 + 0.12), (x + 0.26, -H / 2 + 0.28), (x + 0.12, -H / 2 + 0.28)], 0.45, 0.47, flat('blk', '#121314', 0.7))
            x += 0.32
            k += 1
        o = prism('beam', rect(W - 0.1, H - 0.1, 0.22), 0, 0.42, beam)
        bevel(o, 0.08, 3, 30)
        # a weld bead along the top rail and the bottom rail joint
        for nm, yy, rr in (('weld', H / 2 - 0.42, 0.035), ('weld2', -H / 2 + 0.5, 0.03)):
            k = int((W - 0.8) / (rr * 1.7))
            bead(nm, [(-W / 2 + 0.4 + j * rr * 1.7, yy, 0.42, 0.0) for j in range(k)], rr, steel, seed=35)
        x0 = -(n * cell + (n - 1) * gap) / 2 + cell / 2
        for i in range(n):
            x = x0 + i * (cell + gap)
            y = 0.25
            # the socket: a machined collar round a sunk well
            c = ring('col', rect(1.5, 1.5, 0.16, cx=x, cy=y), rect(1.24, 1.24, 0.1, cx=x, cy=y), 0.38, 0.52,
                     worn('c%d' % i, '#4a4f52', P=W, seed=37 + i, wear=1.2, hand=hand_lip(0, y - 0.55, y - 0.72), edge=0.12, polish=0.6))
            bevel(c, 0.04, 2, 30)
            prism('well', rect(1.26, 1.26, 0.1, cx=x, cy=y), 0.42, 0.44, dark)
            for o in _clamp_on(x, y, steel, brass):
                pass
            # the key stamp: a yellow-painted steel tag, the number engraved and filled black
            t = prism('tag', rect(0.44, 0.34, 0.05, cx=x - 0.42, cy=-0.86), 0.42, 0.5, yel)
            bevel(t, 0.015, 2, 30)
            text('n%d' % i, str(i + 1), 'stencil', 0.3, 0.47, 0.04, flat('k', '#121314', 0.7), loc=(x - 0.42, -0.87))
            fastener(('hex', 'slot', 'cross', 'hex')[i % 4], (x - 0.42 + 0.16, -0.73, 0.5), 0.03, steel, dark, rot=i)
            # the charge slot: a narrow sunk channel (the DOM bar fills it)
            prism('ch', rect(0.86, 0.14, 0.03, cx=x + 0.25, cy=-0.86), 0.36, 0.43, dark)
            r = ring('chl', rect(0.94, 0.22, 0.05, cx=x + 0.25, cy=-0.86), rect(0.86, 0.14, 0.03, cx=x + 0.25, cy=-0.86), 0.42, 0.47, steel)
            bevel(r, 0.01, 1, 30)
        # end caps with rubber grips and brass grease nipples
        for sx in (-1, 1):
            g = prism('grip', rect(0.22, 1.6, 0.08, cx=sx * (W / 2 - 0.2)), 0.42, 0.56, rubber('g', '#1c1d1d', seed=38 + sx))
            bevel(g, 0.05, 3, 30)
            smooth(g)
            for k in range(5):
                prism('rib', rect(0.24, 0.05, 0.0, cx=sx * (W / 2 - 0.2), cy=-0.6 + k * 0.3), 0.55, 0.58, rubber('rb', '#141515', seed=40))
            sphere('nip', 0.06, (sx * (W / 2 - 0.2), H / 2 - 0.25, 0.48), brass, sz=0.8)
        for (x, y) in ((-W / 2 + 0.5, -H / 2 + 0.25), (W / 2 - 0.5, -H / 2 + 0.25), (-W / 2 + 0.5, H / 2 - 0.22), (W / 2 - 0.5, H / 2 - 0.22)):
            hexbolt((x, y, 0.42), 0.075, steel, rot=x * y)
    shot('rack', W, H, build)


@job
def rack_sel():
    def build():
        br = metal('br', '#b38d48', rough=0.28, P=2.0, seed=41, grime=0.6)
        c = ring('col', rect(1.56, 1.56, 0.18), rect(1.28, 1.28, 0.11), 0.0, 0.16, br)
        bevel(c, 0.035, 2, 30)
        for (x, y) in ((-0.66, -0.66), (0.66, -0.66), (0.66, 0.66), (-0.66, 0.66)):
            fastener('socket', (x, y, 0.16), 0.045, metal('s', '#6f7372', rough=0.3, P=2.0, seed=42), flat('d', '#0a0a0a', 0.7))
    shot('rack_sel', 1.64, 1.64, build)


@job
def rack_lock():
    def build():
        st = metal('st', '#8f9392', rough=0.3, P=2.0, seed=43, grime=1.0)
        hasp = worn('h', '#4a4f52', P=2.0, seed=44, wear=1.0, edge=0.15)
        o = prism('hasp', rect(1.3, 0.34, 0.08), 0.0, 0.1, hasp)
        bevel(o, 0.02, 2, 30)
        for x in (-0.5, 0.5):
            hexbolt((x, 0, 0.1), 0.05, st, rot=x)
        br = metal('br', '#a9864a', rough=0.34, P=2.0, seed=45)
        b = prism('body', rect(0.5, 0.44, 0.08, cy=-0.12), 0.1, 0.3, br)
        bevel(b, 0.04, 3, 30)
        sh = ring('shackle', [(math.cos(a) * 0.17, 0.1 + math.sin(a) * 0.17) for a in [TAU * i / 32 for i in range(17)]] + [(-0.17, 0.1), (-0.17, 0.08)][:0],
                  [(math.cos(a) * 0.11, 0.1 + math.sin(a) * 0.11) for a in [TAU * i / 32 for i in range(17)]], 0.15, 0.25, st) if False else None
        _ = sh
        for x in (-0.14, 0.14):
            prism('leg', rect(0.06, 0.3, 0.02, cx=x, cy=0.12), 0.16, 0.24, st)
        prism('arc', rect(0.34, 0.06, 0.03, cy=0.28), 0.16, 0.24, st)
        prism('key', circle(0.04, 16, 0, -0.1), 0.3, 0.32, flat('k', '#0b0b0b', 0.8))
    shot('rack_lock', 1.4, 0.9, build)


def _oct_bezel(R, r_in, letters, seed):
    def build():
        gm = worn('gm', GUN, P=4.0, seed=seed, wear=1.0, edge=0.13, polish=0.3)
        br = metal('br', '#a9864a', rough=0.3, P=4.0, seed=seed + 1)
        st = metal('st', '#8f9392', rough=0.3, P=4.0, seed=seed + 2, grime=1.2)
        o = ring('oct', octagon(R), octagon(r_in + 0.18), 0, 0.42, gm)
        bevel(o, 0.06, 3, 30)
        lip = ring('lip', circle(r_in + 0.2, 64), circle(r_in, 64), 0.3, 0.48, br)
        bevel(lip, 0.03, 2, 30)
        smooth(lip)
        for i in range(8):
            a = TAU / 16 + TAU * i / 8
            rr = (R + r_in + 0.18) / 2 + 0.05
            fastener(('hex', 'hex', 'slot', 'hex', 'cross', 'hex', 'hex', 'socket')[i], (rr * math.cos(a), rr * math.sin(a), 0.42), 0.08, st,
                     flat('d', '#0a0a0a', 0.7), rot=i * 0.7)
        if letters:
            for ch, a in (('N', TAU / 4), ('E', 0.0), ('S', -TAU / 4), ('W', TAU / 2)):
                rr = (R + r_in + 0.18) / 2
                plate = prism('pl', rot2(rect(0.36, 0.36, 0.05, cx=rr, cy=0), a), 0.42, 0.48, worn('y' + ch, PAL['cream'], P=4.0, seed=seed + 3, wear=1.0, edge=0.2))
                bevel(plate, 0.012, 1, 30)
                text('t' + ch, ch, 'stencil', 0.28, 0.46, 0.04, flat('k', '#141515', 0.7) if ch != 'N' else flat('r', '#8e2418', 0.6),
                     loc=(rr * math.cos(a), rr * math.sin(a) - 0.01))
    return build


@job
def oct_globe():
    shot('oct_globe', 3.4, 3.4, _oct_bezel(1.66, 1.3, False, 51))


@job
def oct_map():
    shot('oct_map', 5.6, 5.6, _oct_bezel(2.76, 2.24, True, 55))


@job
def throttle():
    """a quadrant 120 x 104 CSS px: the lever pivots at (0, -0.95); notches at -45, -15, 15, 45 degrees"""
    W, H = 3.0, 2.6

    def build():
        gm = worn('gm', GUN, P=4.0, seed=61, wear=1.0, edge=0.13)
        br = metal('br', '#a9864a', rough=0.3, P=4.0, seed=62, grime=1.0)
        st = metal('st', '#8f9392', rough=0.3, P=4.0, seed=63, grime=1.2)
        o = prism('plate', rect(W - 0.1, H - 0.1, 0.24), 0, 0.3, gm)
        bevel(o, 0.06, 3, 30)
        py, R0, R1 = -0.95, 1.2, 1.62
        # the brass gate: an arc band with a slot and four notches
        a0, a1 = math.radians(90 - 55), math.radians(90 + 55)
        pts_o = [(R1 * math.cos(a0 + (a1 - a0) * i / 40), py + R1 * math.sin(a0 + (a1 - a0) * i / 40)) for i in range(41)]
        pts_i = [(R0 * math.cos(a1 - (a1 - a0) * i / 40), py + R0 * math.sin(a1 - (a1 - a0) * i / 40)) for i in range(41)]
        g = prism('gate', pts_o + pts_i, 0.3, 0.42, br)
        bevel(g, 0.02, 2, 30)
        rs = (R0 + R1) / 2
        slot = [(rs * math.cos(a0 + 0.05 + (a1 - a0 - 0.1) * i / 40) * 1.0, py + rs * math.sin(a0 + 0.05 + (a1 - a0 - 0.1) * i / 40)) for i in range(41)]
        for i in range(40):
            (x0, y0), (x1, y1) = slot[i], slot[i + 1]
            prism('slot', [(x0 - 0.0, y0), (x1, y1), (x1 * 0.97, py + (y1 - py) * 0.97), (x0 * 0.97, py + (y0 - py) * 0.97)], 0.41, 0.43, flat('d', '#070808', 0.9))
        for j, (deg, lab) in enumerate(((45, 'STOP'), (15, '1'), (-15, '2'), (-45, '3'))):
            a = math.radians(90 + deg)
            nx, ny = (rs + 0.12) * math.cos(a), py + (rs + 0.12) * math.sin(a)
            prism('notch', rot2(rect(0.1, 0.24, 0.02), a - TAU / 4, nx, ny), 0.41, 0.44, flat('d', '#070808', 0.9))
            lx, ly = (R1 + 0.28) * math.cos(a), py + (R1 + 0.28) * math.sin(a)
            text('l%d' % j, lab, 'stencil', 0.24 if lab == 'STOP' else 0.3, 0.29, 0.04,
                 flat('y', '#d9a62a', 0.55) if lab != 'STOP' else flat('r', '#b2412a', 0.55), loc=(lx, ly))
        # the pivot boss
        b = prism('boss', circle(0.3, 48, 0, py), 0.3, 0.5, st)
        bevel(b, 0.04, 2, 30)
        smooth(b)
        for (x, y) in ((-W / 2 + 0.25, H / 2 - 0.25), (W / 2 - 0.25, H / 2 - 0.25), (-W / 2 + 0.25, -H / 2 + 0.25), (W / 2 - 0.25, -H / 2 + 0.25)):
            hexbolt((x, y, 0.3), 0.07, st, rot=x + y)
        text('lab', 'CLOCK', 'stencil', 0.2, 0.29, 0.03, flat('c', '#c9c2a8', 0.6), loc=(0, -H / 2 + 0.22))
    shot('throttle', W, H, build)


@job
def lever():
    """the lever arm, 1.8 u long, pointing up; pivot at the bottom centre of the sprite"""
    def build():
        st = metal('st', '#9a9e9d', rough=0.26, P=2.0, seed=64, grime=0.8)
        arm = prism('arm', [(-0.07, 0.0), (0.07, 0.0), (0.05, 1.4), (-0.05, 1.4)], 0.5, 0.62, st)
        bevel(arm, 0.02, 2, 30)
        hub = prism('hub', circle(0.2, 40), 0.5, 0.66, st)
        bevel(hub, 0.03, 2, 30)
        smooth(hub)
        hexbolt((0, 0, 0.66), 0.08, metal('n', '#6f7372', rough=0.3, P=2.0, seed=65), rot=0.3)
        k = sphere('knob', 0.2, (0, 1.52, 0.62), rubber('r', '#1a1b1b', seed=66), sz=0.9)
        _ = k
        prism('ferrule', rect(0.16, 0.12, 0.02, cy=1.36), 0.52, 0.66, metal('br', '#a9864a', rough=0.3, P=2.0, seed=67))
    reset(48)
    camera(0.6, 3.6, PPU)
    sun(3.1)
    bpy.context.scene.camera.location = (0, 0, 40)
    build()
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'FONT'):
            o.location.y -= 0.0
    p = os.path.join(HOUT, 'lever.png')
    render(p)
    ink(p)


@job
def card():
    """a gunmetal clipboard 220 x 120 CSS px with a bulldog clip at the top (the paper is DOM)"""
    W, H = 5.5, 3.0

    def build():
        gm = worn('gm', '#4a4f52', P=6.0, seed=71, wear=1.1, edge=0.14, hand=hand_lip(0, -1.2, -1.45), polish=0.4)
        o = prism('board', rect(W - 0.1, H - 0.3, 0.2, cy=-0.1), 0, 0.12, gm)
        bevel(o, 0.04, 2, 30)
        prism('paper', rect(W - 0.5, H - 0.75, 0.02, cy=-0.25), 0.12, 0.14, flat('p', '#d9d0b4', 0.85))
        st = metal('st', '#a3a7a6', rough=0.22, P=6.0, seed=72)
        clip = prism('clip', rect(1.5, 0.42, 0.06, cy=H / 2 - 0.36), 0.14, 0.3, st)
        bevel(clip, 0.03, 2, 30)
        for sx in (-1, 1):
            loop = ring('loop', [(sx * 0.45 + 0.16 * math.cos(a), H / 2 - 0.12 + 0.16 * math.sin(a)) for a in [TAU * i / 24 for i in range(24)]],
                        [(sx * 0.45 + 0.11 * math.cos(a), H / 2 - 0.12 + 0.11 * math.sin(a)) for a in [TAU * i / 24 for i in range(24)]], 0.28, 0.34, st)
            smooth(loop)
        for (x, y) in ((-W / 2 + 0.2, -H / 2 + 0.2), (W / 2 - 0.2, -H / 2 + 0.2)):
            fastener('slot', (x, y, 0.12), 0.06, st, flat('d', '#0a0a0a', 0.7), rot=x)
    shot('card', W, H, build)


@job
def revolver():
    """the wheel's drum, 360 CSS px across: eight chambers (the tool icons sit in them), a fluted rim"""
    R = 4.3

    def build():
        bl = metal('blued', '#3c4550', rough=0.24, P=9.0, seed=81, grime=0.9)
        st = metal('st', '#9a9e9d', rough=0.25, P=9.0, seed=82)
        d = prism('drum', circle(R, 128), 0, 0.5, bl)
        bevel(d, 0.12, 3, 30)
        smooth(d)
        for i in range(8):
            a = TAU / 4 + TAU * i / 8
            cx, cy = 2.75 * math.cos(a), 2.75 * math.sin(a)
            c = ring('ch', circle(1.08, 64, cx, cy), circle(0.94, 64, cx, cy), 0.42, 0.58, st)
            bevel(c, 0.03, 2, 30)
            smooth(c)
            prism('bore', circle(0.95, 64, cx, cy), 0.05, 0.44, flat('b', '#0a0c0e', 0.85))
            fa = a + TAU / 16
            fl = prism('flute', rot2(rect(0.9, 0.36, 0.16, cx=R - 0.35), fa), 0.4, 0.52, flat('f', '#1c2127', 0.5, 0.8))
            _ = fl
        h = prism('hub', circle(0.75, 64), 0.4, 0.66, st)
        bevel(h, 0.06, 2, 30)
        smooth(h)
        prism('pin', circle(0.22, 32), 0.6, 0.72, metal('p', '#c9cbc9', rough=0.2, P=9.0, seed=83))
    shot('revolver', 2 * R + 0.2, 2 * R + 0.2, build, samples=40)


@job
def revolver_frame():
    """the strap over the top of the drum: the index pawl that clicks into each chamber and the name window"""
    W, H = 6.0, 1.6

    def build():
        gm = worn('gm', GUN, P=6.0, seed=85, wear=1.0, edge=0.13)
        st = metal('st', '#8f9392', rough=0.3, P=6.0, seed=86, grime=1.1)
        o = prism('strap', rect(W - 0.1, H - 0.4, 0.3, cy=0.2), 0, 0.5, gm)
        bevel(o, 0.07, 3, 30)
        prism('win', rect(W - 1.2, 0.62, 0.06, cy=0.24), 0.42, 0.52, flat('w', '#07090a', 0.12, coat=1.0))
        p = prism('pawl', [(-0.22, -0.35), (0.22, -0.35), (0.0, -0.78)], 0.1, 0.36, st)
        bevel(p, 0.02, 2, 30)
        for x in (-W / 2 + 0.35, W / 2 - 0.35):
            hexbolt((x, 0.2, 0.5), 0.09, st, rot=x)
        yel = worn('y', PAL['yellow'], P=6.0, seed=87, wear=1.3, edge=0.2)
        for x in (-W / 2 + 0.75, W / 2 - 0.75):
            prism('hz', rect(0.18, 0.62, 0.02, cx=x, cy=0.24), 0.5, 0.54, yel)
    shot('revolver_frame', W, H, build)


if __name__ == '__main__':
    os.makedirs(HOUT, exist_ok=True)
    names = sys.argv[1:]
    for k, fn in JOBS.items():
        if not names or k in names:
            fn()
