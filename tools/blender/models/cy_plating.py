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


def bplate(p, outline, t, y=0.0, bev=0.006, zone='cy_paint', side='cy_frame', at=(0, 0, 0), rings=2, step=0.06):
    """a thick plate on the skin plane from a convex (x, z) outline: a side wall up to y + t - bev, a chamfer inset bev
    to the top at y + t (the texture wears it to bare steel), the top in concentric rings so it bends onto the hide"""
    o = K.densify(outline, step)
    n = len(o)
    cx = sum(q[0] for q in o) / n
    cz = sum(q[1] for q in o) / n

    def ins(d, f=1.0):
        out = []
        for x, z in o:
            dx, dz = x - cx, z - cz
            L = math.hypot(dx, dz) or 1
            k = max(0.0, (L - d) / L) * f
            out.append((cx + dx * k, cz + dz * k))
        return out
    V3 = [(at[0] + x, at[1] + y, at[2] + z) for x, z in o]
    V3 += [(at[0] + x, at[1] + y + t - bev, at[2] + z) for x, z in o]
    for r in range(rings):
        V3 += [(at[0] + x, at[1] + y + t, at[2] + z) for x, z in ins(bev, 1 - r / rings)]
    c = len(V3)
    V3.append((at[0] + cx, at[1] + y + t, at[2] + cz))
    F, Z = [], []
    for i in range(n):
        j = (i + 1) % n
        F.append((i, j, n + j, n + i))
        Z.append(side)
        F.append((n + i, n + j, 2 * n + j, 2 * n + i))
        Z.append(zone)
        for r in range(rings - 1):
            a0, b0 = (2 + r) * n, (3 + r) * n
            F.append((a0 + i, a0 + j, b0 + j, b0 + i))
            Z.append(zone)
        last = (1 + rings) * n
        F.append((last + i, last + j, c))
        Z.append(zone)
    return p.mesh(V3, F, zone, zones=Z)


def lame(p, m, x0, x1, z0, z1, y, t=0.02, zone='cy_paint', roll=True, seed=1, rivets=True, rib=False):
    """one lame: a thick plate x0..x1 (x0 its upper edge) with chamfered edges lying y off the hide, a rolled lower
    edge, hex bolts along the top, a pressed rib on the outer ones, rust bleeding from the bolts"""
    w, d = x1 - x0, z1 - z0
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    bplate(p, K.rrect(w, d, 0.16, 2), t, y=y, at=(cx, 0, cz), zone=zone, side='cy_frame', bev=0.007)
    if roll:
        p.tube([(x1 - 0.006, y + t * 0.55, z0 + 0.03), (x1 - 0.006, y + t * 0.55, z1 - 0.03)], 0.013, 'cy_frame', sides=6)
    if rib:
        p.box((0.03, 0.01, d * 0.78), (cx + w * 0.08, y + t + 0.005, cz), zone=zone, bevel=0.003)
    if rivets:
        n = max(2, int(round((d - 0.08) / 0.11)))
        for i in range(n + 1):
            p.bolt((x0 + 0.026, y + t, z0 + 0.04 + (d - 0.08) * i / n), (0, 1, 0), 0.03, 'cy_steel')
        m.rivet_line((x1 - 0.03, y + t + 0.001, z0 + 0.05), (x1 - 0.03, y + t + 0.001, z1 - 0.05), step=0.05, **K.BOLT)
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
        lame(p, m, X + a, X + b, -0.24 + i * 0.02, 0.24 - i * 0.02, 0.07 - i * 0.022, seed=i, rib=i == 0)
    m.decal('stencil', (X - 0.07, 0.09, -0.1), normal=(0, 1, 0), up=(-1, 0, 0), size=(0.2, 0.13), text='G7', fg=0xe3e1d7, worn=0.45, zones=['cy_paint'])
    # flank
    X = 2.2
    p = m.part('w_flank', pivot=(X, 0, 0))
    hanger(p, m, X - 0.24, -0.28, 0.28, 0.03, seed=4, bolts=4)
    for i, (a, b) in enumerate(((-0.18, 0.0), (-0.05, 0.13), (0.08, 0.26))):
        lame(p, m, X + a, X + b, -0.3 + i * 0.03, 0.3 - i * 0.03, 0.07 - i * 0.022, seed=i + 3, rib=i == 0)
    m.decal('stencil', (X - 0.09, 0.09, -0.12), normal=(0, 1, 0), up=(-1, 0, 0), size=(0.2, 0.13), text='07', fg=0x1e232c, worn=0.35, zones=['cy_paint'])
    m.decal('hazard', (X + 0.205, 0.046, 0.0), normal=(0, 1, 0), up=(-1, 0, 0), size=(0.05, 0.4), zones=['cy_paint'])
    # haunch
    X = 3.4
    p = m.part('w_haunch', pivot=(X, 0, 0))
    hanger(p, m, X - 0.2, -0.18, 0.18, 0.03, seed=7)
    for i, (a, b) in enumerate(((-0.14, 0.04), (-0.01, 0.17))):
        lame(p, m, X + a, X + b, -0.21 + i * 0.02, 0.21 - i * 0.02, 0.066 - i * 0.022, seed=i + 6, rib=i == 0)
    # the spine guard: thick scales overlapping front over back, each with its own keel, hinged to the next by a link,
    # bolted through puckered holes into the spine; the bolt lines' scars run under them
    X = 0.0
    p = m.body
    for i in range(5):
        z = 0.36 - i * 0.18
        y = 0.018 + (4 - i) * 0.006
        bplate(p, K.rrect(0.2, 0.22, 0.3, 2), 0.02, y=y, at=(X, 0, z), zone='cy_paint', side='cy_frame', bev=0.007, step=0.05)
        p.box((0.02, 0.026, 0.16), (X, y + 0.033, z - 0.005), zone='cy_frame', bevel=0.004)
        for sg in (-1, 1):
            p.bolt((X + sg * 0.062, y + 0.02, z + 0.05), (0, 1, 0), 0.03, 'cy_steel', washer=True)
            p.bolt((X + sg * 0.07, y + 0.02, z - 0.06), (0, 1, 0), 0.024, 'cy_steel')
        if i < 4:
            p.box((0.05, 0.012, 0.07), (X, y + 0.004, z - 0.1), zone='cy_frame', bevel=0.003)
        K.streaks(m, [(X + 0.062, y + 0.02, z + 0.05), (X - 0.062, y + 0.02, z + 0.05)], down=(0, 0, -1), length=0.1, seed=11 + i)
    zs = [-0.5 + 0.05 * k for k in range(21)]
    K.scar_line(p, [(X - 0.05 + 0.004 * math.sin(z * 9), 0.0, z) for z in zs], w=0.03, seed=3)
    K.scar_line(p, [(X + 0.05 + 0.004 * math.sin(z * 7 + 1), 0.0, z) for z in zs], w=0.03, seed=5)
    for i in range(4):
        z = -0.39 + i * 0.26
        for sg in (-1, 1):
            K.staple(p, (X + sg * 0.05, 0.004, z), (1, 0, 0), 0.034)
    K.bandage(p, m, (X - 0.16, 0.46), (X + 0.15, 0.4), w=0.06, lift=0.05, seed=9)
    m.export()


build()
