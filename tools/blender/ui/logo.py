"""The ODDWORLD title logo, modelled and rendered in Blender (V9 4.2: a 3D industrial piece):
cut steel letters in worn safety-yellow paint, welded to a riveted charcoal backplate with hex bolts in its corners,
hazard trim along its top and bottom, and an embossed data plate reading UNAA COLONISATION PROGRAMME.

    tools/blender/.venv/bin/python tools/blender/ui/logo.py      -> public/ui/ind/logo.png (1800 x 660)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _ind import (OUT, PAL, NB, area, bevel, camera, flat, hazard_fn, hexbolt, metal, paint, prism, rect, render,  # noqa: E402
                  reset, rivet, srgb, sun, text)


def weld(name):
    """a weld bead: dark heat-tinted steel, lumpy"""
    s = NB(name)
    n = s.noise(3.0, 14.0, 6, 0.75, seed=4)
    tint = s.mixc(s.noise(3.0, 2.0, 3, 0.5, seed=9), srgb('#3a3631'), srgb('#5a4a3a'))
    base = s.mixc(s.math('MULTIPLY', n, 0.6), tint, srgb('#8d8a84'))
    return s.out(base, 0.85, 0.55, s.bump(n, 0.9, 0.03))


def main():
    sc = reset(64)
    W, H = 15.0, 5.5
    camera(W, H, 120)
    sun(3.7, d=(0.55, -0.7, -0.85), angle=3.0)
    area((-6, 7, 6), (0, 0, 0), 900, 6, 'soft')
    area((8, -6, 2.2), (0, 0, 0.3), 260, 3, 'rim')
    pw, ph = 14.6, 4.9
    plate = paint('plate', '#3b403c', P=6, wear=1.05, seed=2.2, scale=1.5)
    o = prism('plate', rect(pw, ph, 0.38), 0, 0.36, plate)
    bevel(o, 0.08, 3)
    # hazard trim: raised bands along the top and the bottom
    hz = paint('hz', PAL['yellow'], P=6, wear=1.1, seed=1.1, scale=1.6, base_fn=hazard_fn(0.5), edge=0.02)
    for y in (ph / 2 - 0.47, -ph / 2 + 0.47):
        b = prism('hz', rect(pw - 1.5, 0.36, 0.06, 0, y), 0.36, 0.44, hz)
        bevel(b, 0.025, 2)
    # rivet rows outside the trim and down the ends; big hex bolts in the corners
    rv = paint('rv', '#3b403c', wear=1.8, seed=5)
    xs = [-pw / 2 + 1.05 + i * 0.5 for i in range(int((pw - 2.1) / 0.5) + 1)]
    for x in xs:
        for y in (ph / 2 - 0.17, -ph / 2 + 0.17):
            rivet((x, y, 0.36), 0.075, rv)
    for x in (-pw / 2 + 0.24, pw / 2 - 0.24):
        for i in range(5):
            rivet((x, -1.0 + i * 0.5, 0.36), 0.075, rv)
    bm = paint('bolt', '#3b403c', wear=2.0, seed=8)
    for sx in (-1, 1):
        for sy in (-1, 1):
            hexbolt((sx * (pw / 2 - 0.42), sy * (ph / 2 - 0.42), 0.36), 0.2, bm, rot=0.4 + sx * 0.3 + sy * 0.2)
    # the letters: cut plate, painted, welded on
    ly = 0.42
    yel = paint('let', PAL['yellow'], P=6, wear=1.35, seed=3.3, scale=2.2, chip=0.63)
    text('letters', 'ODDWORLD', 'saira', 2.55, 0.36, 0.5, yel, loc=(0, ly), spacing=1.12, bev=0.03)
    text('weld', 'ODDWORLD', 'saira', 2.55, 0.36, 0.06, weld('weld'), loc=(0, ly), spacing=1.12, offset=0.045)
    # the data plate: black-painted aluminium with raised letters worn bright
    dy = -1.3
    dp = paint('dp', '#1d1f20', P=6, wear=0.7, seed=6, chip=0.7, rough=0.45, scale=2, edge=0.02)
    d = prism('dplate', rect(8.9, 0.9, 0.1, 0, dy), 0.36, 0.46, dp)
    bevel(d, 0.025, 2)
    alu = metal('alu', PAL['alu'], 0.28, P=6, brushed=0.5)
    rim = prism('drim', rect(8.62, 0.74, 0.07, 0, dy), 0.46, 0.472, alu)
    # the inset field is a thin skin over the rim, so its paint gets a tiny edge distance or it reads as all edge
    dpf = paint('dpf', '#141617', P=6, wear=0.45, seed=6.5, chip=0.7, rough=0.4, scale=2, edge=0.002)
    hole = prism('dhole', rect(8.48, 0.62, 0.06, 0, dy), 0.472, 0.475, dpf)
    # raised letters in bright polished aluminium, big enough to read at 720p (12 px glyphs on a 600 px logo)
    bright = metal('alu2', '#d9dddd', 0.2, P=6, brushed=0.3)
    text('sub', 'UNAA COLONISATION PROGRAMME', 'stencil', 0.47, 0.46, 0.055, bright, loc=(0, dy - 0.015), spacing=1.32)
    for sx in (-1, 1):
        rivet((sx * 4.38, dy, 0.46), 0.05, metal('drv', '#9a9c9d', 0.35))
    _ = (rim, hole, flat)
    sc.render.filepath = ''
    render(f'{OUT}/logo.png')


if __name__ == '__main__':
    main()
