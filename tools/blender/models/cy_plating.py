"""ARMOUR PLATING (cy_plating, catalog: bolted plates over the shoulders, flanks and haunches). Four plates for the
animal's LEFT side (the runtime mirrors them for the right); each is its own WRAP node centred on its pivot, which the
runtime lays on the trunk at its own station (src/life/cyber/parts.ts PLATES):
  w_shoulder   a three-lame pauldron hung from a hanger strip bolted through the hide into the shoulder blade
  w_flank      three lames over the ribs on a long hanger, the colony stencil
  w_haunch     two lames over the hip
  body         the ridge: a spine guard of overlapping scales along the top line (one, on the centre line)
Every hanger strip is a mounting plate: bolts through a puckered, stapled scar ring, a strip of bandage over it.
WRAP frame: x across (down the flank is +x), y out of the hide, z along the body (+z toward the head).
"""
import math

from lib import Model, PI
import _cyber as K

MODELS = ['cy_plating']


def lame(p, m, x0, x1, z0, z1, y, t=0.012, zone='cy_paint', roll=True, seed=1, rivets=True, rib=False):
    """one lame: a chamfered plate x0..x1 (x0 its upper edge) lying y off the hide, a rolled lower edge, rivets along
    the top, a pressed rib on the outer ones, rust bleeding from the rivets"""
    w, d = x1 - x0, z1 - z0
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    o = K.rrect(w, d, 0.16, 1)
    K.plate(p, o, t, y=y, at=(cx, 0, cz), zone=zone, side='cy_frame', rings=1, step=0.1)
    if roll:
        p.tube([(x1 - 0.004, y + t * 0.6, z0 + 0.03), (x1 - 0.004, y + t * 0.6, z1 - 0.03)], 0.009, 'cy_frame', sides=5)
    if rib:
        p.box((0.026, 0.008, d * 0.8), (cx + w * 0.08, y + t + 0.004, cz), zone=zone, open=('ny',))
    if rivets:
        m.rivet_line((x0 + 0.022, y + t + 0.001, z0 + 0.04), (x0 + 0.022, y + t + 0.001, z1 - 0.04), step=0.075, **K.BOLT)
        K.streaks(m, [(x0 + 0.03, y + t, z0 + d * f) for f in (0.2, 0.55, 0.8)], down=(1, 0, 0), length=w * 0.7, seed=seed)


def hanger(p, m, x, z0, z1, y_top, seed=1, bolts=3):
    """the hanger strip the lames hang from: a mounting plate bolted into bone, its scar and staples and bandage, the
    leather straps the top lame hangs on"""
    w = 0.07
    for i in range(bolts - 1):
        z = z0 + 0.04 + (z1 - z0 - 0.08) * (i + 0.5) / max(1, bolts - 1)
        p.box((0.07, 0.008, 0.04), (x + 0.045, y_top + 0.012, z), zone='leather', open=('ny',))
    o = K.rrect(w, z1 - z0, 0.35, 1)
    cz = (z0 + z1) / 2
    K.plate(p, o, y_top, at=(x, 0, cz), zone='cy_frame', rings=1, step=0.08)
    for i in range(bolts):
        z = z0 + 0.04 + (z1 - z0 - 0.08) * i / max(1, bolts - 1)
        p.bolt((x, y_top, z), (0, 1, 0), 0.026, 'cy_steel')
    ring = K.offset(o, 0.022)
    K.scar_ring(p, ring, w=0.024, h=0.008, at=(x, 0, cz), seed=seed, step=0.09)
    for k in range(0, len(ring), 3):
        a, b = ring[k], ring[(k + 1) % len(ring)]
        K.staple(p, (x + (a[0] + b[0]) / 2, 0.006, cz + (a[1] + b[1]) / 2), (-(b[1] - a[1]), 0, b[0] - a[0]), 0.03)
    K.bandage(p, m, (x - 0.08, cz + (z1 - z0) * 0.18), (x + 0.03, cz + (z1 - z0) * 0.32), w=0.05, lift=y_top + 0.006, seed=seed)


def build():
    m = Model('cy_plating', density=48, max_atlas=256, ground=False, ao_dist=0.14, notes='left-side plates and the spine guard; WRAP nodes')
    # shoulder (pivot at its centre on the hide)
    X = 1.0
    p = m.part('w_shoulder', pivot=(X, 0, 0))
    hanger(p, m, X - 0.22, -0.2, 0.2, 0.03, seed=1)
    for i, (a, b) in enumerate(((-0.16, 0.02), (-0.04, 0.13), (0.07, 0.24))):
        lame(p, m, X + a, X + b, -0.24 + i * 0.02, 0.24 - i * 0.02, 0.05 - i * 0.012, seed=i, rib=i == 0)
    m.decal('stencil', (X - 0.07, 0.066, -0.1), normal=(0, 1, 0), up=(-1, 0, 0), size=(0.2, 0.13), text='G7', fg=0xe3e1d7, worn=0.45, zones=['cy_paint'])
    # flank
    X = 2.2
    p = m.part('w_flank', pivot=(X, 0, 0))
    hanger(p, m, X - 0.24, -0.28, 0.28, 0.03, seed=4, bolts=4)
    for i, (a, b) in enumerate(((-0.18, 0.0), (-0.05, 0.13), (0.08, 0.26))):
        lame(p, m, X + a, X + b, -0.3 + i * 0.03, 0.3 - i * 0.03, 0.05 - i * 0.012, seed=i + 3, rib=i == 0)
    m.decal('stencil', (X - 0.09, 0.066, -0.12), normal=(0, 1, 0), up=(-1, 0, 0), size=(0.2, 0.13), text='07', fg=0x1e232c, worn=0.35, zones=['cy_paint'])
    m.decal('hazard', (X + 0.205, 0.04, 0.0), normal=(0, 1, 0), up=(-1, 0, 0), size=(0.05, 0.4), zones=['cy_paint'])
    # haunch
    X = 3.4
    p = m.part('w_haunch', pivot=(X, 0, 0))
    hanger(p, m, X - 0.2, -0.18, 0.18, 0.03, seed=7)
    for i, (a, b) in enumerate(((-0.14, 0.04), (-0.01, 0.17))):
        lame(p, m, X + a, X + b, -0.21 + i * 0.02, 0.21 - i * 0.02, 0.046 - i * 0.012, seed=i + 6, rib=i == 0)
    # the spine guard: scales overlapping front over back, a keel, bolts through puckered holes into the spine
    X = 0.0
    p = m.body
    for i in range(5):
        z = 0.36 - i * 0.18
        y = 0.03 + (4 - i) * 0.004
        K.plate(p, K.rrect(0.2, 0.22, 0.3, 1), 0.012, y=y, at=(X, 0, z), zone='cy_paint', side='cy_frame', rings=1, step=0.1)
        p.box((0.018, 0.03, 0.17), (X, y + 0.027, z), zone='cy_frame', open=('ny',))
        p.bolt((X - 0.06, y + 0.012, z + 0.05), (0, 1, 0), 0.022, 'cy_steel')
        p.bolt((X + 0.06, y + 0.012, z + 0.05), (0, 1, 0), 0.022, 'cy_steel')
    p.box((0.05, 0.026, 0.9), (X, 0.013, 0.0), zone='cy_frame', open=('ny',))
    K.scar_line(p, [(X - 0.05, 0.0, -0.5), (X - 0.045, 0.0, 0.0), (X - 0.05, 0.0, 0.5)], w=0.03, seed=3)
    K.scar_line(p, [(X + 0.05, 0.0, -0.5), (X + 0.052, 0.0, 0.0), (X + 0.05, 0.0, 0.5)], w=0.03, seed=5)
    for i in range(4):
        z = -0.39 + i * 0.26
        for sg in (-1, 1):
            K.staple(p, (X + sg * 0.05, 0.004, z), (1, 0, 0), 0.034)
    K.bandage(p, m, (X - 0.16, 0.46), (X + 0.15, 0.4), w=0.06, lift=0.05, seed=9)
    m.export()


build()
