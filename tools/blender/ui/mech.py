"""The UI machine's moving parts (polish 3), modelled and rendered in Blender to public/ui/ind/mech/*.png, lit like the
rest of the kit (top-left key, the kit's grey dome) and seen face-on, at 2x the screen density (80 px a unit; one unit
is 40 CSS px):

    tools/blender/.venv/bin/python tools/blender/ui/mech.py [names...]

Every toothed part shares one tooth pitch, 12 CSS px, so any gear meshes with any other and with the rack, the chain
and the belt: a gear of N teeth has a pitch radius of N * 12 / (2 pi) CSS px. A gear sheet holds 8 frames turning it
through ONE tooth (the picture repeats every tooth), so CSS steps through the frames and the light stays put.
  gear10, gear16, gear24     spur gears: bare steel teeth polished where they mesh, a painted web with lightening
                             holes, a keyed hub and its nut, grease and grit in the roots         (8 frames, 1 row)
  ratchet12                  a ratchet wheel (sawtooth) with its hub                              (8 frames)
  pulley                     a flanged belt pulley, five spokes (8 frames through 1/5 turn)
  rack                       a toothed steel rail, bolted every 48 px (tiles along x, 48 CSS px)
  chain                      a roller chain run seen from the side (tiles along x, 24 CSS px)
  belt                       a toothed rubber drive belt (tiles along x, 24 CSS px)
  cable_h, cable_v           a bundle of four insulated wires in a P-clip (tiles, 48 CSS px)
  gland                      the cable gland a bundle leaves a plate through
  pawl                       the ratchet's pawl on its pivot bolt (pivot at 25 %, 50 % of the sprite)
  latch, latch_bolt          the rail-end latch block and its sliding bolt
  counter                    a three-drum press counter housing with a dark window
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from _ind import (OUT, PAL, TAU, bevel, camera, circle, flat, hexbolt, metal, prism, rect, render, reset, ring, rot2,  # noqa: E402
                  rubber, smooth, sun, worn)

MOUT = os.path.join(OUT, 'mech')
PPU = 80
PITCH = 0.3                      # one tooth: 12 CSS px = 0.3 units
MOD = PITCH / math.pi
FRAMES = 8
JOBS = {}


def job(fn):
    JOBS[fn.__name__] = fn
    return fn


def _new(before):
    return [o for o in bpy.context.scene.objects if o not in before and o.type == 'MESH']


def _sheet(name, n, frames_paths):
    from PIL import Image
    ims = [Image.open(p).convert('RGBA') for p in frames_paths]
    w, h = ims[0].size
    sh = Image.new('RGBA', (w * len(ims), h), (0, 0, 0, 0))
    for i, im in enumerate(ims):
        sh.paste(im, (i * w, 0))
    sh.save(os.path.join(MOUT, name + '.png'))
    for p in frames_paths:
        os.remove(p)
    print('sheet', name, sh.size, flush=True)


def _spin(name, build, r_out, period):
    """render `build()` turned through `period` radians in FRAMES steps into one sheet"""
    paths = []
    for f in range(FRAMES):
        reset(40)
        camera(2 * r_out + 0.1, 2 * r_out + 0.1, PPU)
        sun(3.1)
        before = set(bpy.context.scene.objects)
        build()
        piv = bpy.data.objects.new('piv', None)
        bpy.context.scene.collection.objects.link(piv)
        for o in _new(before):
            o.parent = piv
        piv.rotation_euler = (0, 0, period * f / FRAMES)
        p = os.path.join(MOUT, '_%s_%d.png' % (name, f))
        render(p)
        paths.append(p)
    _sheet(name, FRAMES, paths)


def tooth_outline(n, rp, saw=False):
    """a spur (or ratchet) outline with a tooth centred on angle 0, counter-clockwise"""
    ra, rd, t = rp + 0.85 * MOD, rp - 1.05 * MOD, TAU / n
    pts = []
    for k in range(n):
        c = k * t
        if saw:                                       # ratchet: a steep back and a long ramp
            pts += [(rd * math.cos(c - 0.5 * t), rd * math.sin(c - 0.5 * t)),
                    (ra * math.cos(c + 0.32 * t), ra * math.sin(c + 0.32 * t)),
                    (rd * math.cos(c + 0.36 * t), rd * math.sin(c + 0.36 * t))]
            continue
        for a, r in ((-0.5, rd), (-0.33, rd), (-0.19, ra), (0.19, ra), (0.33, rd)):
            pts.append((r * math.cos(c + a * t), r * math.sin(c + a * t)))
    return pts


def _gear(n, spokes, seed, saw=False):
    def build():
        rp = n * PITCH / TAU
        rd = rp - 1.05 * MOD
        teeth = metal('teeth', '#9a9d9c', rough=0.3, P=2.0, seed=seed, grime=1.1)
        web = worn('web', PAL['dark'], P=2.0, seed=seed, wear=0.9, edge=0.1, polish=0.3)
        rim_in = rd - 0.11
        outer = tooth_outline(n, rp, saw)
        inner = circle(rim_in, len(outer))
        r = ring('rim', outer, inner, 0, 0.16, teeth)
        bevel(r, 0.012, 2, 30)
        hub_r = max(0.12, rp * 0.28)
        if spokes:
            ring('web_hub', circle(hub_r + 0.06, 40), circle(hub_r * 0.55, 40), 0.02, 0.12, web)
            for i in range(spokes):
                a = TAU * i / spokes + 0.3
                L = rim_in - hub_r
                pts = rot2(rect(L + 0.06, 0.09 + rp * 0.05, cx=hub_r + L / 2), a)
                sp = prism('spoke', pts, 0.02, 0.11, web)
                bevel(sp, 0.012, 1, 30)
        else:
            d = ring('disc', circle(rim_in + 0.005, 48), circle(hub_r * 0.55, 48), 0.03, 0.11, web)
            bevel(d, 0.01, 1, 30)
        b = ring('boss', circle(hub_r, 40), circle(hub_r * 0.5, 40), 0.0, 0.22, teeth)
        bevel(b, 0.015, 2, 30)
        smooth(b)
        prism('shaft', circle(hub_r * 0.5, 32), 0.0, 0.26, metal('sh', '#c4c6c4', rough=0.22, P=2.0, seed=seed + 1))
        prism('key', rect(hub_r * 0.22, hub_r * 0.3, cy=hub_r * 0.5), 0.2, 0.27, flat('k', '#3a3c3d', 0.5, 1.0))
        hexbolt((0, 0, 0.26), hub_r * 0.38, metal('nut', '#7d8080', rough=0.35, P=2.0, seed=seed + 2), rot=0.2)
    return build


@job
def gears():
    for n, spokes, seed in ((10, 0, 1.0), (16, 4, 2.0), (24, 5, 3.0)):
        rp = n * PITCH / TAU
        _spin('gear%d' % n, _gear(n, spokes, seed), rp + MOD + 0.02, TAU / n)


@job
def ratchet():
    n = 12
    rp = n * PITCH / TAU
    _spin('ratchet12', _gear(n, 0, 5.0, saw=True), rp + MOD + 0.02, TAU / n)


@job
def pulley():
    r = 0.42

    def build():
        st = metal('p', '#8f9291', rough=0.32, P=2.0, seed=7, grime=1.0)
        wb = worn('w', PAL['dark'], P=2.0, seed=7, wear=0.8, edge=0.1)
        f = ring('flange', circle(r, 64), circle(r - 0.06, 64), 0, 0.2, st)
        bevel(f, 0.015, 2, 30)
        smooth(f)
        for i in range(5):
            a = TAU * i / 5
            sp = prism('sp', rot2(rect(r - 0.12, 0.07, cx=(r - 0.12) / 2 + 0.06), a), 0.02, 0.12, wb)
            bevel(sp, 0.01, 1, 30)
        b = ring('hub', circle(0.12, 32), circle(0.05, 32), 0, 0.2, st)
        bevel(b, 0.012, 2, 30)
        smooth(b)
        hexbolt((0, 0, 0.2), 0.05, metal('n', '#7d8080', rough=0.35, P=2.0, seed=8), rot=0.4)
    _spin('pulley', build, r + 0.02, TAU / 5)


def _strip(name, w, h, build, samples=40):
    reset(samples)
    camera(w, h, PPU)
    sun(3.1)
    build()
    render(os.path.join(MOUT, name + '.png'))


@job
def rack():
    """a toothed rail seen face-on: teeth up, bolted to its bracket every 48 CSS px (1.2 units)"""
    W = 1.2

    def build():
        st = metal('r', '#8e9190', rough=0.33, P=1.2, seed=11, grime=1.2)
        top = 0.06
        pts = [(-W / 2 - 0.3, -0.16), (W / 2 + 0.3, -0.16)]
        x = W / 2 + 0.3
        prof = []
        k = -6
        while k * PITCH < W / 2 + 0.31:
            c = k * PITCH
            for a, y in ((-0.5, top), (-0.31, top), (-0.15, top + 2.2 * MOD), (0.15, top + 2.2 * MOD), (0.31, top)):
                prof.append((c + a * PITCH, y))
            k += 1
        prof = [p for p in prof if -W / 2 - 0.3 <= p[0] <= x]
        o = prism('rack', pts + prof[::-1], 0, 0.16, st)
        bevel(o, 0.01, 2, 30)
        hexbolt((0, -0.06, 0.16), 0.045, metal('b', '#6f7272', rough=0.35, P=1.2, seed=12), rot=0.3)
    _strip('rack', W, 0.5, build)


@job
def chain():
    """roller chain, 2 pitches a tile (outer and inner links alternate)"""
    W = 2 * PITCH

    def build():
        pl = metal('pl', '#7c807f', rough=0.3, P=W, seed=13, grime=1.3)
        dk = metal('pi', '#5a5d5d', rough=0.35, P=W, seed=14, grime=1.0)
        for i in range(-2, 3):
            x = i * PITCH
            outer = i % 2 == 0
            hw = PITCH / 2 + 0.06
            o = prism('link', rect(PITCH + 0.12, 0.17 if outer else 0.15, 0.06, cx=x + PITCH / 2), 0.05 if outer else 0.0, 0.09 if outer else 0.05, pl if outer else dk)
            bevel(o, 0.01, 1, 30)
            _ = hw
            r = prism('roll', circle(0.07, 24, x, 0), 0.0, 0.1, dk)
            bevel(r, 0.008, 1, 30)
            prism('pin', circle(0.03, 16, x, 0), 0.09, 0.11, pl)
    _strip('chain', W, 0.24, build)


@job
def belt():
    """a toothed rubber timing belt, teeth down, 2 pitches a tile"""
    W = 2 * PITCH

    def build():
        rb = rubber('b', '#1b1c1c', seed=15)
        prism('band', rect(W + 0.2, 0.08, cy=0.03), 0, 0.12, rb)
        for i in range(-2, 3):
            t = prism('t', [(i * PITCH - 0.06, -0.01), (i * PITCH + 0.06, -0.01), (i * PITCH + 0.04, -0.07), (i * PITCH - 0.04, -0.07)], 0, 0.12, rb)
            bevel(t, 0.01, 1, 30)
    _strip('belt', W, 0.2, build)


def _cable(vertical):
    W = 1.2

    def build():
        cols = ('#2a2b2a', '#6b2a22', '#2f3e52', '#8a7a3a')
        for i, c in enumerate(cols):
            y = (i - 1.5) * 0.075
            pts = [(-W / 2 - 0.2, y), (W / 2 + 0.2, y)]
            cyl = bpy.data.curves.new('c', 'CURVE')
            cyl.dimensions = '3D'
            sp = cyl.splines.new('POLY')
            sp.points.add(1)
            for j, (x, yy) in enumerate(pts):
                sp.points[j].co = (x, yy, 0.05, 1)
            cyl.bevel_depth = 0.036
            cyl.bevel_resolution = 4
            o = bpy.data.objects.new('wire', cyl)
            bpy.context.scene.collection.objects.link(o)
            o.data.materials.append(flat('w%d' % i, c, 0.42))
        cl = worn('clip', '#7d8082', P=W, seed=16, wear=0.6, edge=0.1)
        o = prism('clip', rect(0.12, 0.38, 0.03), 0.08, 0.13, cl)
        bevel(o, 0.012, 2, 30)
        hexbolt((0, -0.24, 0.0), 0.04, metal('cb', '#6f7272', rough=0.35, P=W, seed=17), rot=0.5)
        prism('tab', rect(0.12, 0.12, 0.02, cy=-0.24), -0.02, 0.0, cl)
        if vertical:
            for o in bpy.context.scene.objects:
                if o.type in ('MESH', 'CURVE'):
                    o.rotation_euler[2] += math.pi / 2
                    o.location = (-o.location[1], o.location[0], o.location[2])
    return W, build


@job
def cables():
    W, b = _cable(False)
    _strip('cable_h', W, 0.62, b)
    W, b = _cable(True)
    _strip('cable_v', 0.62, W, b)


@job
def gland():
    def build():
        st = metal('g', '#8b8e8d', rough=0.3, P=1.0, seed=18)
        o = prism('nut', circle(0.2, 6, rot=0.3), 0, 0.12, st)
        bevel(o, 0.015, 2, 30)
        d = prism('dome', circle(0.16, 40), 0.12, 0.2, st)
        bevel(d, 0.04, 3, 30)
        smooth(d)
        prism('boot', circle(0.13, 40), 0.2, 0.24, rubber('r', '#202120', seed=19))
    _strip('gland', 0.5, 0.5, build)


@job
def pawl():
    def build():
        pm = worn('p', PAL['dark'], P=1.0, seed=20, wear=1.0, edge=0.12, polish=0.4)
        pts = [(-0.08, -0.07), (0.42, -0.03), (0.52, -0.1), (0.55, 0.0), (0.42, 0.06), (-0.08, 0.08)]
        o = prism('pawl', pts, 0, 0.1, pm)
        bevel(o, 0.012, 2, 30)
        hexbolt((0, 0, 0.1), 0.05, metal('pb', '#7d8080', rough=0.35, P=1.0, seed=21), rot=0.6)
    _strip('pawl', 0.8, 0.4, build)


@job
def latch():
    def build():
        bm = worn('lb', PAL['olive'], P=1.0, seed=22, wear=1.0, edge=0.12)
        o = prism('block', rect(0.5, 0.42, 0.04), 0, 0.16, bm)
        bevel(o, 0.02, 2, 30)
        prism('slot', rect(0.16, 0.42, 0.0, cy=-0.05), 0.15, 0.17, flat('s', '#0b0b0b', 0.8))
        for x in (-0.17, 0.17):
            hexbolt((x, 0.12, 0.16), 0.04, metal('b', '#7d8080', rough=0.35, P=1.0, seed=23), rot=x)
    _strip('latch', 0.6, 0.5, build)

    def bolt():
        st = metal('lb', '#a6a9a8', rough=0.25, P=1.0, seed=24)
        o = prism('bolt', rect(0.13, 0.4, 0.03), 0, 0.12, st)
        bevel(o, 0.015, 2, 30)
        prism('grip', rect(0.2, 0.06, 0.01, cy=0.17), 0.1, 0.16, flat('k', '#262626', 0.6))
    _strip('latch_bolt', 0.24, 0.44, bolt)


@job
def counter():
    def build():
        hm = worn('c', PAL['dark'], P=1.0, seed=25, wear=0.9, edge=0.12)
        o = prism('box', rect(0.9, 0.42, 0.05), 0, 0.16, hm)
        bevel(o, 0.02, 2, 30)
        prism('win', rect(0.66, 0.26, 0.02), 0.08, 0.17, flat('w', '#0a0c0d', 0.1, coat=1.0))
        for x in (-0.4, 0.4):
            prism('rv', circle(0.025, 16, x, 0.14), 0.16, 0.19, metal('rv', '#8d9092', rough=0.3, P=1.0, seed=26))
    _strip('counter', 0.96, 0.48, build)


if __name__ == '__main__':
    os.makedirs(MOUT, exist_ok=True)
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    for k, fn in JOBS.items():
        if not names or k in names:
            fn()
