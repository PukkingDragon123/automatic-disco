"""The industrial HUD kit, modelled and rendered in Blender to public/ui/ind/*.png (V9 4.2: factory control panels).

    tools/blender/.venv/bin/python tools/blender/ui/kit.py [names...]

Every piece is lit by the same top-left key light. 9-slice pieces (plates, window frame, nameplate) are 12 units
square with 1-unit corners and a 10-unit span that tiles (the materials repeat every 10 units): CSS takes them with
`border-image: url(..) <corner px> fill / <corner px / 2> round` at twice the screen density. Pieces:
  plate_{olive,grey,yellow,dark}   painted steel plates with a hex bolt in each corner (9-slice, 40 px corners)
  frame                            a bolted steel window frame with a rubber gasket, hollow (9-slice, 32 px corners)
  nameplate                        an embossed aluminium data plate with corner rivets (9-slice, 24 px corners)
  hazard, conduit                  strips that tile along x
  gauge, needle, gauge_top         a gauge face, its needle (pointing up, pivot at the centre), the hub and the glass
  lamp_{green,amber,red,blue}_{on,off}, toggle_{on,off}, knob
  btn_{yellow,green,blue,orange,red}_{up,down}   heavy push-buttons with a glass window for a 32 px icon
  key_{up,down}                    a small square push key (text goes over it)
  grille                           an intercom speaker grille
  screen                           a recessed smoked-glass screen in a chamfered bezel (9-slice, 40 px corners)
  odo_cell, odo_shade              an odometer digit drum and its slot shadow + glass (CSS rolls OW Num digits)
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _ind import (OUT, PAL, TAU, area, arc, bevel, camera, circle, cylinder_x, flat, glass, hazard_fn, hexbolt, lens,  # noqa: E402
                  metal, paint, prism, prisms, rect, render, reset, ring, rivet, rot2, screw, smooth, sphere, srgb, sun)

JOBS = {}


def job(fn):
    JOBS[fn.__name__] = fn
    return fn


def corner_bolts(at, r, mat, z):
    for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        hexbolt((sx * at, sy * at, z), r, mat, rot=0.3 + i * 0.37)


@job
def plates():
    for i, col in enumerate(('olive', 'grey', 'yellow', 'dark')):
        reset(32)
        camera(12, 12, 40)
        sun()
        m = paint('p_' + col, PAL[col], P=10, wear=1.15 if col == 'yellow' else 1.0, seed=i * 3.1, chip=0.66 if col == 'dark' else 0.64)
        o = prism('plate', rect(12, 12, 0.34), 0, 0.5, m)
        bevel(o, 0.13, 2)
        bm = paint('b_' + col, PAL[col], wear=1.6, seed=i + 7)
        corner_bolts(5.5, 0.27, bm, 0.5)
        render(f'{OUT}/plate_{col}.png')


@job
def frame():
    reset(40)
    camera(12, 12, 32)
    sun()
    m = paint('fr', PAL['dark'], P=10, wear=1.2, seed=4.2)
    o = ring('frame', rect(12, 12, 0.3), rect(10.5, 10.5, 0.12), 0, 0.42, m)
    bevel(o, 0.1, 2)
    g = ring('gasket', rect(10.56, 10.56, 0.12), rect(10.16, 10.16, 0.08), 0, 0.26, flat('rub', '#141414', 0.75))
    bevel(g, 0.06, 2)
    corner_bolts(5.62, 0.16, paint('frb', PAL['dark'], wear=1.7, seed=2), 0.42)
    render(f'{OUT}/frame.png')


@job
def nameplate():
    reset(32)
    camera(12, 12, 24)
    sun()
    m = metal('alu', PAL['alu'], 0.3, P=10, brushed=0.6, grime=0.9)
    o = prism('np', rect(12, 12, 0.22), 0, 0.14, m)
    bevel(o, 0.06, 2)
    r = ring('rim', rect(11.1, 11.1, 0.18), rect(10.7, 10.7, 0.15), 0.14, 0.2, m)
    bevel(r, 0.025, 2)
    rm = metal('riv', '#8f9293', 0.4)
    for sx in (-1, 1):
        for sy in (-1, 1):
            rivet((sx * 5.6, sy * 5.6, 0.14), 0.22, rm)
    render(f'{OUT}/nameplate.png')


@job
def hazard():
    reset(40)
    camera(4, 1, 48)
    sun()
    m = paint('hz', PAL['yellow'], P=4, wear=1.15, seed=1.3, scale=0.8, base_fn=hazard_fn(1.0))
    o = prism('hz', rect(4.8, 1.0), -0.3, 0.0, m)
    bevel(o, 0.07, 2)
    render(f'{OUT}/hazard.png')


@job
def conduit():
    reset(40)
    camera(4, 1, 48)
    sun()
    s = metal('cd', '#4a4f52', 0.45, P=4, grime=1.0)
    # ribs: a bump wave, 20 to the 4-unit period
    from _ind import NB  # noqa: F401
    pipe = cylinder_x('pipe', 0.3, 4.8, (0, 0.02, 0.3), s, 40)
    nb = s.node_tree
    tc = nb.nodes.new('ShaderNodeTexCoord')
    sp = nb.nodes.new('ShaderNodeSeparateXYZ')
    nb.links.new(tc.outputs['Object'], sp.inputs[0])
    mul = nb.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = TAU * 5
    nb.links.new(sp.outputs[2], mul.inputs[0])
    sn = nb.nodes.new('ShaderNodeMath'); sn.operation = 'SINE'
    nb.links.new(mul.outputs[0], sn.inputs[0])
    bp = nb.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.9; bp.inputs['Distance'].default_value = 0.03
    nb.links.new(sn.outputs[0], bp.inputs['Height'])
    nb.links.new(bp.outputs['Normal'], nb.nodes['Principled BSDF'].inputs['Normal'])
    # a clamp strap with its foot bolts at the middle of the period
    cm = paint('cl', PAL['grey'], wear=1.5, seed=3)
    c = ring('clamp', circle(0.36, 40), circle(0.3, 40), -0.1, 0.1, cm)
    c.rotation_euler = (0, math.pi / 2, 0)
    c.location = (0, 0.02, 0.3)
    bevel(c, 0.02, 1)
    foot = prism('foot', rect(0.2, 0.96, 0.04), 0, 0.08, cm)
    bevel(foot, 0.02, 1)
    for sy in (-0.4, 0.4):
        hexbolt((0, sy, 0.08), 0.06, cm)
    render(f'{OUT}/conduit.png')


def _deg(a):
    """gauge angle (degrees clockwise from straight up) to radians counter-clockwise from +x"""
    return math.radians(90 - a)


@job
def gauge():
    reset(48)
    camera(2.2, 2.2, 80)
    sun(3.0)
    case = paint('case', '#2a2c2d', wear=0.8, seed=5, chip=0.7)
    o = ring('case', circle(1.08, 96), circle(0.9, 96), 0, 0.24, case)
    bevel(o, 0.05, 3, 30)
    smooth(o)
    face = paint('face', PAL['cream'], wear=0.12, seed=2, chip=0.8, grime=0.35, rough=0.5, scratches=0.3)
    prism('face', circle(0.92, 96), 0, 0.04, face)
    ink = flat('ink', '#151515', 0.6)
    ticks = []
    for i in range(41):
        a = -135 + 270 * i / 40
        major = i % 5 == 0
        ln, w = (0.16, 0.034) if major else (0.08, 0.016)
        r = 0.78 - ln / 2
        ticks.append(rot2(rect(ln, w, cx=r), _deg(a)))
    prisms('ticks', ticks, 0.04, 0.046, ink)
    for a0, a1, c in ((-135, -94, '#b3261e'), (-94, -62, '#e0a814'), (55, 135, '#3c8a3c')):
        arc('band', 0.6, 0.67, _deg(a1), _deg(a0), 0.04, 0.045, flat('bd' + c, c, 0.55), 16)
    # a small stamped maker's mark under the hub
    sm = metal('scr', '#7d8082', 0.4)
    for k in range(3):
        screw((0.99 * math.cos(TAU * k / 3 + 0.5), 0.99 * math.sin(TAU * k / 3 + 0.5), 0.24), 0.045, sm, flat('k', '#0d0d0d', 0.8), rot=k)
    render(f'{OUT}/gauge.png')


@job
def needle():
    reset(32)
    camera(2.2, 2.2, 80)
    sun(3.0)
    blk = paint('nd', '#1d1d1d', wear=0.4, chip=0.8, seed=1)
    tip = flat('tip', PAL['orange'], 0.45)
    prism('nd', [(-0.07, -0.26), (0.07, -0.26), (0.05, 0.0), (0.034, 0.2), (-0.034, 0.2), (-0.05, 0.0)], 0.06, 0.1, blk)
    prism('tip', [(-0.034, 0.2), (0.034, 0.2), (0.008, 0.84), (-0.008, 0.84)], 0.06, 0.1, tip)
    prism('cw', circle(0.1, 32, 0, -0.22), 0.06, 0.1, blk)
    render(f'{OUT}/needle.png')


@job
def gauge_top():
    """the hub cap and the glass over the face (reflections only: the glass itself is transparent)"""
    sc = reset(64)
    sc.cycles.film_transparent_glass = True
    camera(2.2, 2.2, 80)
    sun(2.5)
    area((-2.2, 2.6, 3.0), (0, 0, 0), 120, 1.4)
    hub = metal('hub', '#3a3c3d', 0.25)
    prism('hubw', circle(0.13, 40), 0.1, 0.13, metal('hw', '#8d9092', 0.3))
    sphere('hub', 0.1, (0, 0, 0.13), hub, sz=0.6, seg=32)
    # the glass dome: a shallow cap whose reflections (a soft window from the area light, the key's hot spot) are all
    # that renders, so the face shows through clear
    dome = sphere('dome', 0.93, (0, 0, 0.06), glass('dome'), sz=0.24, seg=64)
    smooth(dome)
    render(f'{OUT}/gauge_top.png')


@job
def screen():
    """a recessed glass screen (9-slice, 40 px corners): a chamfered steel bezel sloping down to a gasket, and
    behind it dark smoked glass with a faint diagonal reflection; content sits on the glass"""
    sc = reset(64)
    camera(12, 12, 40)
    sun()
    area((-6, 7, 9), (0, 0, 0), 260, 5.0)
    st = paint('scr', PAL['dark'], P=10, wear=1.1, seed=6.4, chip=0.7)
    o = ring('bezel', rect(12, 12, 0.3), rect(10.9, 10.9, 0.2), 0, 0.5, st)
    bevel(o, 0.22, 3, 30)
    g = ring('gasket', rect(10.95, 10.95, 0.18), rect(10.6, 10.6, 0.14), -0.1, 0.12, flat('rub2', '#111111', 0.8))
    bevel(g, 0.05, 2)
    prism('back', rect(10.7, 10.7, 0.14), -0.4, -0.2, flat('crt', '#0b0f0d', 0.35))
    prism('glass', rect(10.7, 10.7, 0.14), -0.2, -0.12, flat('smoke', '#141a18', 0.08))
    corner_bolts(5.6, 0.2, paint('scb', PAL['dark'], wear=1.7, seed=3), 0.5)
    _ = sc
    render(f'{OUT}/screen.png')


@job
def odometer():
    """an odometer drum cell (odo_cell: the matte drum band under one digit, curving away top and bottom) and its
    window shade (odo_shade: the slot's top and bottom shadow and the glass glint, transparent in the middle); CSS
    rolls real digits (OW Num) between the two"""
    reset(48)
    camera(1.0, 1.6, 64)
    sun(2.6)
    area((-1.5, 2.5, 3.0), (0, 0, 0), 40, 1.0)
    drum = paint('drum', '#1c1c1a', P=1.6, wear=0.35, seed=2.2, chip=0.8, scratches=0.4, grime=0.5, rough=0.55)
    d = cylinder_x('drum', 1.3, 1.2, (0, 0, -1.3), drum, n=96)
    smooth(d)
    render(f'{OUT}/odo_cell.png')
    sc = reset(48)
    sc.cycles.film_transparent_glass = True
    camera(1.0, 1.6, 64)
    sun(2.6)
    area((-1.5, 2.5, 3.0), (0, 0, 0), 60, 0.8)
    sh = flat('slot', '#0a0a0a', 0.6)
    prism('lipT', rect(1.2, 0.22, cy=0.78), 0.0, 0.25, sh)
    prism('lipB', rect(1.2, 0.18, cy=-0.8), 0.0, 0.25, sh)
    prism('pane', rect(1.0, 1.6), 0.3, 0.32, glass('odo_gl'))
    render(f'{OUT}/odo_shade.png')


@job
def lamps():
    for col, hx in (('green', '#4fd04a'), ('amber', '#ffae1a'), ('red', '#ff3324'), ('blue', '#3d8bff')):
        for on in (False, True):
            reset(40)
            camera(1.2, 1.2, 64)
            sun(3.0)
            bz = metal('bz', '#8a8d8f', 0.28, grime=0.8)
            o = ring('bezel', circle(0.56, 64), circle(0.4, 64), 0, 0.16, bz)
            bevel(o, 0.04, 2, 30)
            smooth(o)
            # a knurled ring under the bezel
            kn = [(0.6 if i % 2 else 0.575) for i in range(96)]
            prism('knurl', [(kn[i] * math.cos(TAU * i / 96), kn[i] * math.sin(TAU * i / 96)) for i in range(96)], -0.04, 0.05, metal('kn', '#5d6062', 0.4))
            prism('back', circle(0.42, 48), 0, 0.06, flat('bk', '#0b0b0b', 0.6))
            sphere('lens', 0.4, (0, 0, 0.06), lens('ln', hx, on), sz=0.62)
            render(f'{OUT}/lamp_{col}_{"on" if on else "off"}.png')


@job
def toggles():
    for on in (False, True):
        reset(40)
        camera(1.4, 2.0, 64)
        sun(3.2)
        pm = paint('tp', PAL['grey'], wear=1.2, seed=2.5)
        o = prism('base', rect(1.2, 1.84, 0.14), 0, 0.08, pm)
        bevel(o, 0.035, 2)
        sm = metal('scr', '#7d8082', 0.4)
        for sy in (-0.74, 0.74):
            screw((0, sy, 0.08), 0.075, sm, flat('k', '#0d0d0d', 0.8), rot=sy)
        nut = metal('nut', '#a0a3a5', 0.3)
        h = prism('nut', circle(0.3, 6, rot=0.26), 0.08, 0.22, nut)
        bevel(h, 0.04, 2, 30)
        b = prism('bush', circle(0.19, 40), 0.22, 0.36, metal('bu', '#b6b9ba', 0.25))
        smooth(b)
        chrome = metal('ch', '#d8dbdc', 0.12, grime=0.3)
        L, t = 0.98, math.radians(58)
        d = 1 if on else -1
        lever = prism('lever', circle(0.075, 32), 0, L, chrome)
        smooth(lever)
        # tapered bat handle: thicker at the tip
        for v in lever.data.vertices:
            k = 0.85 + 0.55 * (v.co.z / L)
            v.co.x *= k
            v.co.y *= k
        lever.location = (0, 0, 0.32)
        lever.rotation_euler = (-t * d, 0, 0)
        tip = (0, d * L * math.sin(t), 0.32 + L * math.cos(t))
        sphere('ball', 0.105, tip, chrome, seg=32)
        render(f'{OUT}/toggle_{"on" if on else "off"}.png')


@job
def knob():
    reset(48)
    camera(1.6, 1.6, 80)
    sun(3.0)
    bk = paint('bake', '#1e1f20', wear=0.5, chip=0.78, rough=0.35, seed=3)
    prism('skirt', circle(0.68, 64), 0, 0.08, bk)
    star = [((0.56 if i % 2 else 0.53) * math.cos(TAU * i / 72), (0.56 if i % 2 else 0.53) * math.sin(TAU * i / 72)) for i in range(72)]
    o = prism('body', star, 0.08, 0.42, bk)
    bevel(o, 0.02, 1, 60)
    cap = prism('cap', circle(0.47, 64), 0.42, 0.47, paint('cap', '#2b2c2d', wear=0.3, chip=0.8, rough=0.3, seed=4))
    bevel(cap, 0.03, 2, 30)
    prism('ptr', rect(0.05, 0.36, cy=0.24), 0.47, 0.475, flat('w', '#e9e4d2', 0.5))
    prism('ptr2', rect(0.04, 0.12, cy=0.62), 0.08, 0.085, flat('w2', '#e9e4d2', 0.5))
    render(f'{OUT}/knob.png')


@job
def buttons():
    for col in ('yellow', 'green', 'blue', 'orange', 'red'):
        for down in (False, True):
            reset(48)
            camera(2.1, 2.1, 68)
            sun(3.2)
            cm = paint('col', PAL['dark'], wear=1.1, seed=1.7)
            c = ring('collar', rect(2.0, 2.0, 0.2), rect(1.62, 1.62, 0.12), 0, 0.3, cm)
            bevel(c, 0.04, 2)
            prism('well', rect(1.64, 1.64), -0.3, -0.18, flat('well', '#070707', 0.8))
            bm = paint('cb', PAL['dark'], wear=1.8, seed=3)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    hexbolt((sx * 0.86, sy * 0.86, 0.3), 0.065, bm)
            h = 0.12 if down else 0.4
            km = paint('key', PAL[col], wear=1.05, seed=2.3, scale=1.6)
            k = ring('key', rect(1.5, 1.5, 0.12), rect(1.06, 1.06, 0.06), -0.18, h, km)
            bevel(k, 0.07, 3)
            win = prism('win', rect(1.08, 1.08, 0.06), -0.18, h - 0.08, flat('glass', '#0c1113', 0.08, coat=1.0))
            bevel(win, 0.01, 1)
            render(f'{OUT}/btn_{col}_{"down" if down else "up"}.png')


@job
def keys():
    for down in (False, True):
        reset(40)
        camera(1.24, 1.24, 64)
        sun(3.2)
        cm = paint('col', PAL['dark'], wear=1.2, seed=0.7)
        c = ring('collar', rect(1.2, 1.2, 0.1), rect(0.96, 0.96, 0.08), 0, 0.2, cm)
        bevel(c, 0.03, 2)
        prism('well', rect(1.0, 1.0), -0.3, -0.2, flat('well', '#070707', 0.8))
        h = 0.08 if down else 0.3
        k = prism('key', rect(0.9, 0.9, 0.08), -0.2, h, paint('k', '#4a4f53', wear=0.9, seed=1.2, scale=1.8))
        bevel(k, 0.06, 3)
        render(f'{OUT}/key_{"down" if down else "up"}.png')


@job
def grille():
    reset(40)
    camera(1.6, 1.6, 60)
    sun(3.2)
    pm = paint('gp', PAL['grey'], wear=1.1, seed=6)
    o = prism('gp', rect(1.56, 1.56, 0.12), 0, 0.12, pm)
    bevel(o, 0.03, 2)
    cut = prisms('slots', [rect(1.06, 0.075, 0.03, 0, -0.42 + 0.14 * i) for i in range(7)], -0.5, 0.5, None)
    cut.hide_render = True
    b = o.modifiers.new('cut', 'BOOLEAN')
    b.operation = 'DIFFERENCE'
    b.object = cut
    o.modifiers.move(1, 0)
    cl = paint('cloth', '#1a1a1a', wear=0.0, rough=0.95, scale=6)
    prism('cloth', rect(1.2, 1.2), -0.1, -0.05, cl)
    sm = metal('scr', '#7d8082', 0.4)
    for sx in (-1, 1):
        for sy in (-1, 1):
            screw((sx * 0.64, sy * 0.64, 0.12), 0.05, sm, flat('k', '#0d0d0d', 0.8), rot=sx + sy)
    render(f'{OUT}/grille.png')


if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or list(JOBS)
    for n in names:
        JOBS[n]()
