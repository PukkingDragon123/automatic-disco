"""BACK RIGS on the TRUNK tube (z along the body toward the head, x across: +x down the left flank):
  cy_cargo   Load Harness & Cargo Frame. body WRAP mid-back: the saddle plate bolted into the spine (stapled,
             bandaged scar). g_straps GIRTH: two webbing girth straps (z = +-0.34) with flank buckles. rack RIGID (laid
             apart; origin the frame's centre on its underside, +z forward, +x left): the welded rack, slatted deck,
             two lashed crates, a drum and a tarp roll; its corner lugs at (+-0.3, 0, +-0.34). post STRETCH: a
             square-tube post with a strap clamp at y = 0 and a clevis at STRETCH_L (the runtime stands one from each
             strap to each corner lug, and one from the saddle plate up to the frame's middle).
  cy_hopper  Seed Hopper & Spray Boom: the same plate, straps and posts; hopper RIGID: the frame, a riveted bin with
             its hinged lid, the pump and the rear spray boom with its nozzles and stays.
  cy_power   Fuel-Cell Power Pack over the hips. body WRAP the plate; m_pack MOUNT the cell: cooling fins, gauge,
             handles, lamps, glands. Anchors port (the feed forward to the spine socket) and out (the hydraulics).
"""
import math

from lib import Model, PI, TAU
import tex
import _cyber as K

MODELS = ['cy_cargo', 'cy_hopper', 'cy_power']

tex.ZONES.setdefault('cy_web', tex.Z(ramp=tex.ramp('olive'), base=2.6, pat='weave', wear=0.0, grime=0.9, noise=0.5, edge=0.5, crease=0.7))
RACK_X, RACK_Z = 0.3, 0.34


def straps(m):
    g = m.part('g_straps')
    R = K.GIRTH_R
    for z in (-RACK_Z, RACK_Z):
        K.girth_strip(g, z, 0.08, 0.0, 0.008, 'cy_web', step=0.12)
        for sg in (-1, 1):
            x = sg * PI * R * 0.5
            g.box((0.09, 0.014, 0.1), (x, 0.012, z), zone='cy_steel', open=('ny',))
            g.box((0.02, 0.02, 0.1), (x + sg * 0.03, 0.02, z), zone='cy_frame', open=('ny',))
        # chafe under the webbing at the flanks: raw skin and a scar
        K.girth_strip(g, z - 0.052, 0.018, 0.0, 0.004, 'scar_raw', x0=-PI * R * 0.6, x1=PI * R * 0.6, step=0.14)
    return g


def post(m, at):
    p = m.part('post', pivot=at)
    x, y, z = at
    L = K.STRETCH_L
    p.square_tube((x, y + 0.04, z), (x, y + L - 0.03, z), s=0.04, zone='cy_frame')
    p.box((0.1, 0.016, 0.1), (x, y + 0.008, z), zone='cy_steel')
    p.box((0.05, 0.03, 0.05), (x, y + 0.03, z), zone='cy_frame')
    for sg in (-1, 1):
        p.box((0.012, 0.05, 0.05), (x + sg * 0.026, y + L - 0.02, z), zone='cy_frame')
    p.cyl(0.008, 0.07, (x, y + L - 0.012, z), (0, 0, PI / 2), 'cy_steel', sides=6)
    m.decal('hazard', (x, y + L * 0.5, z + 0.0201), normal=(0, 0, 1), size=(0.04, 0.1), zones=['cy_frame'])
    return p


def frame(p, m, at, lugs=True):
    x0, y0, z0 = at
    X, Z = RACK_X, RACK_Z + 0.12
    p.frame([(x0 - X, y0 + 0.02, z0 - Z), (x0 + X, y0 + 0.02, z0 - Z), (x0 + X, y0 + 0.02, z0 + Z), (x0 - X, y0 + 0.02, z0 + Z)], s=0.04, zone='cy_paint', up=(0, 1, 0))
    for z in (-0.17, 0.0, 0.17):
        p.square_tube((x0 - X, y0 + 0.02, z0 + z), (x0 + X, y0 + 0.02, z0 + z), s=0.03, zone='cy_frame')
    if lugs:
        for sx in (-1, 1):
            for sz in (-1, 1):
                p.box((0.05, 0.05, 0.05), (x0 + sx * X, y0 - 0.01, z0 + sz * RACK_Z), zone='cy_frame')
    m.rivets([(x0 + sx * X, y0 + 0.041, z0 + sz * Z) for sx in (-1, 1) for sz in (-1, 1)], **K.BOLT)
    m.decal('stencil', (x0 + X + 0.0201, y0 + 0.02, z0), normal=(1, 0, 0), up=(0, 1, 0), size=(0.4, 0.04), text='07 HAUL', fg=0x1e232c, worn=0.3, zones=['cy_paint'])


def crate(p, m, at, size, label=None):
    x, y, z = at
    w, h, d = size
    p.box(size, (x, y + h / 2, z), zone='wood', bevel=0.008)
    for sz in (-1, 1):
        p.box((w + 0.012, 0.03, 0.03), (x, y + h * 0.5, z + sz * (d / 2 - 0.015)), zone='wood_dark')
        p.box((0.03, h + 0.01, 0.03), (x + sz * (w / 2 - 0.012), y + h / 2, z + d / 2 + 0.005), zone='wood_dark')
    if label:
        m.decal('stencil', (x, y + h * 0.5, z - d / 2 - 0.006), normal=(0, 0, -1), size=(w * 0.8, h * 0.45), text=label, fg=0x2a2418, worn=0.4, zones=['wood'])


def lash(p, a, b, y, w=0.04):
    """a ratchet strap over the load from rail to rail"""
    p.tube([a, (a[0] * 0.9, y, a[2]), (b[0] * 0.9, y, b[2]), b], 0.008, 'cy_web', sides=4, bend=0.02)


def plate_and_posts(m, seed):
    b = m.body
    K.mount_plate(b, m, 0.24, 0.32, t=0.014, bolts=8, scar=0.03, staples=2, bandages=2, seed=seed)
    straps(m)
    post(m, (3.0, 0.0, 0.0))


def cargo():
    m = Model('cy_cargo', density=40, max_atlas=256, ground=False, ao_dist=0.18, notes='load harness and cargo frame')
    plate_and_posts(m, 2)
    A = (2.0, 0.0, 0.0)
    r = m.part('rack', pivot=A)
    frame(r, m, A)
    x0, y0, z0 = A
    for i in range(6):
        r.box((RACK_X * 2 - 0.02, 0.012, 0.06), (x0, y0 + 0.045, z0 - 0.38 + i * 0.152), zone='wood_dark', open=('ny',))
    crate(r, m, (x0 - 0.14, y0 + 0.05, z0 + 0.2), (0.28, 0.24, 0.32), 'ORE')
    crate(r, m, (x0 + 0.15, y0 + 0.05, z0 + 0.22), (0.26, 0.2, 0.28))
    # the drum on its side, chocked
    r.lathe([(0.0, -0.22), (0.15, -0.22), (0.16, -0.2), (0.16, -0.06), (0.17, -0.05), (0.17, 0.05), (0.16, 0.06), (0.16, 0.2), (0.15, 0.22), (0.0, 0.22)], at=(x0, y0 + 0.22, z0 - 0.24), rot=(0, 0, PI / 2), zone='cy_paint', sides=12)
    for sx in (-1, 1):
        r.box((0.05, 0.05, 0.3), (x0 + sx * 0.08, y0 + 0.07, z0 - 0.24), zone='wood_dark', open=('ny',))
    m.decal('hazard', (x0, y0 + 0.385, z0 - 0.24), normal=(0, 1, 0), up=(0, 0, 1), size=(0.3, 0.06), zones=['cy_paint'])
    lash(r, (x0 - RACK_X, y0 + 0.04, z0 + 0.2), (x0 + RACK_X, y0 + 0.04, z0 + 0.2), y0 + 0.31)
    lash(r, (x0 - RACK_X, y0 + 0.04, z0 - 0.24), (x0 + RACK_X, y0 + 0.04, z0 - 0.24), y0 + 0.4)
    # the tarp roll along the back rail
    r.cyl(0.06, 0.6, (x0, y0 + 0.1, z0 - 0.5), (0, 0, PI / 2), 'canvas' if 'canvas' in tex.ZONES else 'cy_web', sides=8)
    m.export()


def hopper():
    m = Model('cy_hopper', density=40, max_atlas=256, ground=False, ao_dist=0.18, notes='seed hopper and spray boom')
    plate_and_posts(m, 4)
    A = (2.0, 0.0, 0.0)
    r = m.part('hopper', pivot=A)
    frame(r, m, A)
    x0, y0, z0 = A
    # the bin: a riveted trapezoid hopper on the frame
    bot = [(x0 + sx * 0.18, y0 + 0.04, z0 + sz * 0.26) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    top = [(x0 + sx * 0.3, y0 + 0.4, z0 + sz * 0.4) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    r.loft([bot, top], zone='cy_paint', caps=(True, False))
    r.loft([top, [(p[0] + (0.02 if p[0] > x0 else -0.02), p[1] + 0.02, p[2] + (0.02 if p[2] > z0 else -0.02)) for p in top]], zone='cy_frame', caps=(False, False))
    r.box((0.62, 0.02, 0.84), (x0, y0 + 0.43, z0), zone='cy_frame', bevel=0.004)
    r.cyl(0.012, 0.6, (x0, y0 + 0.43, z0 - 0.42), (0, 0, PI / 2), 'cy_steel', sides=6)
    r.handle((x0 - 0.1, y0 + 0.44, z0 + 0.38), (x0 + 0.1, y0 + 0.44, z0 + 0.38), normal=(0, 1, 0))
    m.rivet_line((x0 - 0.3, y0 + 0.36, z0 + 0.38), (x0 + 0.3, y0 + 0.36, z0 + 0.38), step=0.06, **K.BOLT)
    m.decal('stencil', (x0, y0 + 0.24, z0 + 0.335), normal=(0, 0.35, 1), up=(0, 1, 0), size=(0.36, 0.1), text='SEED', fg=0x1e232c, worn=0.35, zones=['cy_paint'])
    # the pump on the side and its hose to the boom
    r.cyl(0.05, 0.12, (x0 + 0.34, y0 + 0.12, z0 - 0.2), (PI / 2, 0, 0), 'cy_frame', sides=8)
    r.hose([(x0 + 0.34, y0 + 0.12, z0 - 0.26), (x0 + 0.3, y0 + 0.08, z0 - 0.5), (x0 + 0.2, y0 + 0.02, z0 - 0.6)], 0.014, 'cy_rubber')
    # the rear spray boom on stays, nozzles down
    bz = z0 - 0.62
    r.tube([(x0 - 0.75, y0 + 0.0, bz), (x0 + 0.75, y0 + 0.0, bz)], 0.018, 'cy_steel', sides=6)
    for sx in (-1, 1):
        r.square_tube((x0 + sx * RACK_X, y0 + 0.02, z0 - RACK_Z - 0.12), (x0 + sx * 0.55, y0 + 0.0, bz), s=0.025, zone='cy_frame')
    for i in range(7):
        x = x0 - 0.66 + i * 0.22
        r.cyl(0.012, 0.05, (x, y0 - 0.035, bz), zone='cy_brass', sides=6, r2=0.006)
    m.decal('hazard', (x0, y0 + 0.0, bz + 0.019), normal=(0, 0, 1), size=(1.4, 0.03), zones=['cy_steel'])
    m.export()


def power():
    m = Model('cy_power', density=64, max_atlas=256, ground=False, ao_dist=0.12, notes='fuel-cell power pack over the hips')
    b = m.body
    o, top = K.mount_plate(b, m, 0.28, 0.32, t=0.014, bolts=8, scar=0.03, staples=2, bandages=2, seed=8)
    p = m.part('m_pack', pivot=(0, top, 0))
    p.box((0.3, 0.14, 0.24), (0, top + 0.07, 0), zone='cy_paint', bevel=0.016)
    p.box((0.31, 0.02, 0.25), (0, top + 0.012, 0), zone='cy_frame')
    for i in range(7):
        p.box((0.008, 0.035, 0.2), (-0.12 + i * 0.04, top + 0.157, 0), zone='cy_frame', open=('ny',))
    for sg in (-1, 1):
        p.handle((sg * 0.151, top + 0.08, -0.07), (sg * 0.151, top + 0.08, 0.07), normal=(sg, 0, 0), zone='cy_steel')
    p.box((0.08, 0.05, 0.006), (0.06, top + 0.07, 0.122), zone='cy_lens')
    for k, c in enumerate(('green', 'green', 'red')):
        p.led((-0.1 + k * 0.03, top + 0.11, 0.121), 0.012, c, (0, 0, 1))
    K.gland(p, (-0.06, top + 0.05, 0.12), (0, 0, 1), r=0.016)
    K.gland(p, (0.0, top + 0.05, -0.12), (0, 0, -1), r=0.016)
    K.gland(p, (0.152, top + 0.04, 0.05), (1, 0, 0), r=0.013)
    K.gland(p, (-0.152, top + 0.04, 0.05), (-1, 0, 0), r=0.013)
    m.decal('gauge', (0.06, top + 0.07, 0.1251), normal=(0, 0, 1), size=(0.05, 0.05), needle=0.9)
    m.decal('stencil', (0.1511, top + 0.07, -0.05), normal=(1, 0, 0), up=(0, 1, 0), size=(0.14, 0.06), text='FC-90', fg=0x1e232c, worn=0.3, zones=['cy_paint'])
    m.decal('hazard', (-0.1511, top + 0.03, 0.0), normal=(-1, 0, 0), size=(0.2, 0.03), zones=['cy_paint'])
    m.decal('warn', (0.0, top + 0.07, -0.1211), normal=(0, 0, -1), size=(0.06, 0.06))
    m.anchor('port', (-0.06, top + 0.05, 0.16), parent='m_pack')
    m.anchor('out', (0.0, top + 0.05, -0.16), parent='m_pack')
    m.export()


cargo()
hopper()
power()
