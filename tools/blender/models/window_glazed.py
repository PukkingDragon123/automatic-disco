"""The rooms' WINDOWS (V9.md 4), fitted in a wall metre's hole by src/rooms/render/glbKit.ts fitting() (the fitting frame
as in door_leaves.py; the window hole is x 0.15..0.85, y 1.0..2.0). Glass is the 'glass' zone (alpha blended).
window_wood   a box frame with two hung sashes, four lights each, putty-lined bars, a sloped frame sill
window_steel  an industrial steel window: a T-section frame, twelve lights, a bottom-hung vent tipped open
"""
from _shell import ShellModel, slab, _z, R, fx_grain

MODELS = ['window_wood', 'window_steel']

A0, A1, Y0, Y1 = 0.15, 0.85, 1.0, 2.0

_z('wn_paint', ramp=R('bone'), base=3.6, noise=0.25, wear=0.3, bare=R('fur'), grime=0.0, edge=0.8, crease=0.9, fx=fx_grain(1, lines=14))
_z('wn_paint_h', ramp=R('bone'), base=3.6, noise=0.25, wear=0.3, bare=R('fur'), grime=0.0, edge=0.8, crease=0.9, fx=fx_grain(0, lines=14))


def sash(p, x0, x1, y0, y1, z0, z1, bar=0.018, stile=0.04, rail=(0.04, 0.04)):
    """a sash: stiles, rails and a cross of glazing bars, the glass in its rebate"""
    slab(p, x0, x0 + stile, y0, y1, z0, z1, 'wn_paint')
    slab(p, x1 - stile, x1, y0, y1, z0, z1, 'wn_paint')
    slab(p, x0 + stile, x1 - stile, y0, y0 + rail[0], z0, z1, 'wn_paint_h')
    slab(p, x0 + stile, x1 - stile, y1 - rail[1], y1, z0, z1, 'wn_paint_h')
    xm, ym = (x0 + x1) / 2, (y0 + rail[0] + y1 - rail[1]) / 2
    zm = (z0 + z1) / 2
    slab(p, xm - bar / 2, xm + bar / 2, y0 + rail[0], y1 - rail[1], z0 + 0.004, z1 - 0.004, 'wn_paint')
    slab(p, x0 + stile, x1 - stile, ym - bar / 2, ym + bar / 2, z0 + 0.004, z1 - 0.004, 'wn_paint_h')
    slab(p, x0 + stile - 0.004, x1 - stile + 0.004, y0 + rail[0] - 0.004, y1 - rail[1] + 0.004, zm - 0.002, zm + 0.002, 'glass')


def window_wood():
    m = ShellModel('window_wood', body_module='frame', max_atlas=512)
    b = m.body
    # the box frame: pulley stiles, head, a sloped sill that throws water clear
    slab(b, A0 + 0.003, A0 + 0.05, Y0 + 0.003, Y1 - 0.003, -0.01, 0.09, 'wn_paint')
    slab(b, A1 - 0.05, A1 - 0.003, Y0 + 0.003, Y1 - 0.003, -0.01, 0.09, 'wn_paint')
    slab(b, A0 + 0.05, A1 - 0.05, Y1 - 0.05, Y1 - 0.003, -0.01, 0.09, 'wn_paint_h')
    b.box((A1 - A0 - 0.006, 0.04, 0.12), at=((A0 + A1) / 2, Y0 + 0.024, 0.03), rot=(-0.14, 0, 0), zone='wn_paint_h')
    # parting bead between the sashes
    slab(b, A0 + 0.05, A0 + 0.058, Y0 + 0.04, Y1 - 0.05, 0.035, 0.045, 'wn_paint')
    slab(b, A1 - 0.058, A1 - 0.05, Y0 + 0.04, Y1 - 0.05, 0.035, 0.045, 'wn_paint')
    # the sashes: the upper one outside, the lower one inside, meeting rails overlapping
    sash(b, A0 + 0.05, A1 - 0.05, (Y0 + Y1) / 2 - 0.02, Y1 - 0.05, 0.0, 0.035, rail=(0.03, 0.04))
    sash(b, A0 + 0.05, A1 - 0.05, Y0 + 0.045, (Y0 + Y1) / 2 + 0.01, 0.045, 0.08, rail=(0.06, 0.03))
    # sash lift and the fastener on the meeting rail
    slab(b, (A0 + A1) / 2 - 0.03, (A0 + A1) / 2 + 0.03, (Y0 + Y1) / 2 + 0.01, (Y0 + Y1) / 2 + 0.022, 0.035, 0.05, 'brass')
    m.export()


def window_steel():
    m = ShellModel('window_steel', body_module='frame', max_atlas=512)
    b = m.body
    t = 0.035
    # outer frame (a T section: the web into the reveal, the flange on the face)
    for x0, x1 in ((A0 + 0.003, A0 + t), (A1 - t, A1 - 0.003)):
        slab(b, x0, x1, Y0 + 0.003, Y1 - 0.003, 0.0, 0.012, 'sh_beam')
        slab(b, (x0 + x1) / 2 - 0.004, (x0 + x1) / 2 + 0.004, Y0 + 0.003, Y1 - 0.003, 0.012, 0.06, 'sh_beam')
    for y0, y1 in ((Y0 + 0.003, Y0 + t), (Y1 - t, Y1 - 0.003)):
        slab(b, A0 + t, A1 - t, y0, y1, 0.0, 0.012, 'sh_beam')
        slab(b, A0 + t, A1 - t, (y0 + y1) / 2 - 0.004, (y0 + y1) / 2 + 0.004, 0.012, 0.06, 'sh_beam')
    # glazing bars: three lights across, four up; the vent's light (middle column, second row) is its own frame
    xs = [A0 + t + (A1 - A0 - 2 * t) * k / 3 for k in range(4)]
    ys = [Y0 + t + (Y1 - Y0 - 2 * t) * k / 4 for k in range(5)]
    for x in xs[1:-1]:
        slab(b, x - 0.008, x + 0.008, Y0 + t, Y1 - t, 0.0, 0.03, 'sh_beam')
    for y in ys[1:-1]:
        slab(b, A0 + t, A1 - t, y - 0.008, y + 0.008, 0.0, 0.03, 'sh_beam')
    for i in range(3):
        for j in range(4):
            if (i, j) == (1, 1):
                continue
            slab(b, xs[i] + 0.006, xs[i + 1] - 0.006, ys[j] + 0.006, ys[j + 1] - 0.006, 0.014, 0.018, 'glass' if (i + j) % 5 else 'glass_dark')
    # the vent: bottom hung, tipped in on its stays
    x0, x1, y0, y1 = xs[1] + 0.008, xs[2] - 0.008, ys[1] + 0.008, ys[2] - 0.008
    with b.at(((x0 + x1) / 2, y0, 0.03), (0.32, 0, 0)):
        h = y1 - y0
        slab(b, -(x1 - x0) / 2, (x1 - x0) / 2, 0.0, 0.016, -0.008, 0.008, 'sh_beam')
        slab(b, -(x1 - x0) / 2, (x1 - x0) / 2, h - 0.016, h, -0.008, 0.008, 'sh_beam')
        slab(b, -(x1 - x0) / 2, -(x1 - x0) / 2 + 0.016, 0.016, h - 0.016, -0.008, 0.008, 'sh_beam')
        slab(b, (x1 - x0) / 2 - 0.016, (x1 - x0) / 2, 0.016, h - 0.016, -0.008, 0.008, 'sh_beam')
        slab(b, -(x1 - x0) / 2 + 0.012, (x1 - x0) / 2 - 0.012, 0.012, h - 0.012, -0.002, 0.002, 'glass')
    for s in (-1, 1):
        b.box((0.006, 0.006, 0.09), at=((x0 + x1) / 2 + s * ((x1 - x0) / 2 - 0.01), y0 + 0.12, 0.07), rot=(-0.5, 0, 0), zone='steel_dark')
    m.rivets([(x, y, -0.0006) for x in (A0 + t / 2, A1 - t / 2) for y in (Y0 + 0.15, (Y0 + Y1) / 2, Y1 - 0.15)], hi=0xa3aaab, lo=0x2a2f32)
    m.export()


window_wood()
window_steel()
