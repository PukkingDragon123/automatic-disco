"""TEO'S GRAVE (story: src/story/fallen.ts placeGrave). Seen close in the cinematic, so 64 texels a metre.
The grave runs along +z from its head: a hull skin panel off the Pathfinder planted as the headstone (white skin, the
orange waist band at its foot, torn at one corner, a stringer behind) with his name scratched through the paint, two
struts lashed into a cross in front of it with his ID tag hung on it, a low mound of turned soil with clods, a ring of
stones the crew carried from the creek. The 'lamp' anchor is where his lamp lies at the foot, turned up at the marker.
"""
import math
import random

from lib import Model
import tex

MODELS = ['grave_teo']

R = tex.ramp
tex.ZONES['gv_soil'] = tex.Z(ramp=R('soil'), base=3.3, noise=0.7, wear=0.0, grime=0.0, edge=0.6, crease=0.6)
tex.ZONES['gv_stone'] = tex.Z(ramp=R('stone'), base=3.3, noise=0.5, wear=0.0, grime=0.4, edge=0.9, crease=0.8)
# wildflowers the crew laid and planted (hero pass, V9 4.1: colour): petals from the saturated ramps
for _k, _rn, _b in (('yellow', 'signalYellow', 4.6), ('magenta', 'bioMagenta', 4.2), ('blue', 'powerBlue', 4.4), ('white', 'snow', 4.6)):
    tex.ZONES['gv_petal_' + _k] = tex.Z(ramp=R(_rn), base=_b, noise=0.3, wear=0.0, grime=0.0, edge=0.8, crease=0.3)
tex.ZONES['gv_stem'] = tex.Z(ramp=R('moss'), base=2.6, noise=0.3, wear=0.0, grime=0.0, edge=0.4, crease=0.3)
tex.ZONES['gv_stone_dark'] = tex.Z(ramp=R('basalt'), base=3.4, noise=0.5, wear=0.0, grime=0.3, edge=0.9, crease=0.8)


def rock(p, c, r, rnd, zone, flat=0.6):
    """a stone: a jittered low sphere, flattened, sunk a little into the ground"""
    n, rings = 6, 3
    V = [(c[0], c[1] + r * flat * (0.9 + 0.2 * rnd.random()), c[2])]
    for j in range(1, rings):
        a = math.pi * j / rings
        for i in range(n):
            b = math.tau * (i + 0.5 * j) / n
            k = r * (0.75 + 0.45 * rnd.random())
            V.append((c[0] + math.sin(a) * math.cos(b) * k, c[1] + math.cos(a) * k * flat, c[2] + math.sin(a) * math.sin(b) * k))
    V.append((c[0], c[1] - r * flat, c[2]))
    F = []
    for i in range(n):
        F.append((0, 1 + (i + 1) % n, 1 + i))
    for j in range(rings - 2):
        o0, o1 = 1 + j * n, 1 + (j + 1) * n
        for i in range(n):
            F.append((o0 + i, o0 + (i + 1) % n, o1 + (i + 1) % n, o1 + i))
    last = len(V) - 1
    o = 1 + (rings - 2) * n
    for i in range(n):
        F.append((o + i, o + (i + 1) % n, last))
    p.mesh(V, F, zone)


def headstone(p):
    """the hull skin panel: a curved plate (two faces and its edges), torn at the top right, planted leaning back"""
    nx, ny = 6, 6
    W, Hh, T = 0.62, 0.86, 0.014
    torn = {(nx, ny): -0.16, (nx, ny - 1): -0.08, (nx - 1, ny): -0.12}

    def pt(i, j, back):
        u, v = i / nx, j / ny
        x = (u - 0.5) * W + torn.get((i, j), 0.0) * (1 if i == nx else 0)
        y = v * Hh + (torn.get((i, j), 0.0) if j == ny else 0.0)
        z = -0.06 * (1 - (2 * u - 1) ** 2) + (T if back else 0.0)
        # a dent low on the left
        z += 0.02 * math.exp(-((u - 0.25) ** 2 + (v - 0.35) ** 2) / 0.02)
        return (x, y, z)
    V, F, Z = [], [], []
    for back in (False, True):
        for j in range(ny + 1):
            for i in range(nx + 1):
                V.append(pt(i, j, back))
    idx = lambda i, j, b: b * (nx + 1) * (ny + 1) + j * (nx + 1) + i  # noqa: E731
    band = 1
    for j in range(ny):
        for i in range(nx):
            zn = 'paint_orange' if j < band else 'paint_white'
            F.append((idx(i, j, 0), idx(i + 1, j, 0), idx(i + 1, j + 1, 0), idx(i, j + 1, 0)))
            Z.append(zn)
            F.append((idx(i, j, 1), idx(i, j + 1, 1), idx(i + 1, j + 1, 1), idx(i + 1, j, 1)))
            Z.append('paint_grey')
    for i in range(nx):
        for j in (0, ny):
            a, b = (idx(i, j, 0), idx(i + 1, j, 0)) if j == ny else (idx(i + 1, j, 0), idx(i, j, 0))
            c, d = (idx(i + 1, j, 1), idx(i, j, 1)) if j == ny else (idx(i, j, 1), idx(i + 1, j, 1))
            F.append((a, b, c, d))
            Z.append('steel')
    for j in range(ny):
        for i in (0, nx):
            a, b = (idx(i, j + 1, 0), idx(i, j, 0)) if i == 0 else (idx(i, j, 0), idx(i, j + 1, 0))
            c, d = (idx(i, j, 1), idx(i, j + 1, 1)) if i == 0 else (idx(i, j + 1, 1), idx(i, j, 1))
            F.append((a, b, c, d))
            Z.append('steel')
    p.mesh(V, F, 'paint_white', zones=Z)


def grave_teo():
    m = Model('grave_teo', density=64, max_atlas=512, ao_dist=0.35)
    b = m.body
    rnd = random.Random(7)
    # the mound: turned soil on an oval, highest a third of the way down, its edge sunk into the ground
    nr, ns = 5, 14
    ax, az, cz = 0.46, 0.64, 0.34
    V, F = [(0.0, 0.2, cz - 0.05)], []
    for j in range(1, nr + 1):
        r = j / nr
        for i in range(ns):
            a = math.tau * i / ns
            jit = 1.0 + (rnd.random() - 0.5) * 0.12 * r
            x, z = math.sin(a) * ax * r * jit, cz + math.cos(a) * az * r * jit
            y = 0.2 * max(0.0, 1 - r * r) ** 0.8 * (1.0 - 0.18 * math.cos(a)) + (rnd.random() - 0.5) * 0.025 * (1 - r) - (0.015 if j == nr else 0)
            V.append((x, y, z))
    for i in range(ns):
        F.append((0, 1 + (i + 1) % ns, 1 + i))
    for j in range(nr - 1):
        o0, o1 = 1 + j * ns, 1 + (j + 1) * ns
        for i in range(ns):
            F.append((o0 + i, o0 + (i + 1) % ns, o1 + (i + 1) % ns, o1 + i))
    b.mesh(V, F, 'gv_soil')
    for k in range(9):
        rock(b, (rnd.uniform(-0.26, 0.26), 0.12 + rnd.uniform(0, 0.04), rnd.uniform(0.0, 0.7)), rnd.uniform(0.03, 0.05), rnd, 'gv_soil', flat=0.7)
    # the ring of stones
    n = 16
    for k in range(n):
        a = math.tau * k / n
        x, z = math.sin(a) * 0.6, 0.34 + math.cos(a) * 0.8
        rock(b, (x, 0.02, z), rnd.uniform(0.07, 0.11), rnd, 'gv_stone' if k % 3 else 'gv_stone_dark')
    # the headstone: the panel planted in the ground at the head, leaning back, a stringer riveted behind
    hs = m.part('marker', pivot=(0, 0, -0.42))
    with hs.at((0, -0.08, -0.42), (-0.1, 0.06, 0)):
        headstone(hs)
        hs.box((0.04, 0.8, 0.03), at=(0.12, 0.42, 0.03), zone='alu', bevel=0.004)
    m.decal('text', (0.0, 0.52, -0.5), normal=(0, 0, -1), size=(0.44, 0.2), text='TEO', fg=0x3d4346, scale=2, worn=0.2, depth=0.2, zones=['paint_white'])
    m.decal('text', (0.0, 0.36, -0.49), normal=(0, 0, -1), size=(0.5, 0.1), text='BARRERA', fg=0x3d4346, scale=1, worn=0.2, depth=0.2, zones=['paint_white'])
    m.decal('text', (0.0, 0.24, -0.485), normal=(0, 0, -1), size=(0.5, 0.1), text='RV-03', fg=0x54595c, scale=1, worn=0.4, depth=0.2, zones=['paint_white'])
    m.rivets([(x, y, -0.497) for x in (-0.27, 0.27) for y in (0.18, 0.4, 0.62)], hi=0xa3aaab, lo=0x2a2f32)
    # the cross: two struts off the wreck, lashed with cord where they cross, his tag on the crossbar
    cr = m.part('cross', pivot=(0, 0, -0.2))
    cr.square_tube((-0.02, -0.12, -0.2), (0.02, 1.02, -0.22), s=0.045, zone='alu')
    cr.square_tube((-0.3, 0.74, -0.25), (0.3, 0.76, -0.25), s=0.04, zone='alu')
    for k in range(4):
        cr.box((0.07, 0.012, 0.07), at=(0.0, 0.75 + (k - 1.5) * 0.016, -0.235), rot=(0, 0.5 + k * 0.4, 0.6 * (k % 2 - 0.5)), zone='fabric_ochre')
    cr.box((0.004, 0.16, 0.004), at=(0.16, 0.68, -0.275), zone='cable_black')
    cr.box((0.05, 0.03, 0.004), at=(0.16, 0.59, -0.276), zone='steel', bevel=0.002)
    # wildflowers: a bunch tied with cord at the headstone's foot, clumps planted round the mound
    cols = ('yellow', 'magenta', 'blue', 'white')
    def flower(p, top, col, r=0.022):
        b.tube([p, ((p[0] + top[0]) / 2 + 0.01, (p[1] + top[1]) / 2, (p[2] + top[2]) / 2), top], 0.0045, zone='gv_stem', sides=3)
        b.cyl(r, 0.012, at=top, zone='gv_petal_' + col, sides=5, r2=r * 1.25)
        b.cyl(r * 0.4, 0.016, at=(top[0], top[1] + 0.006, top[2]), zone='gv_petal_yellow' if col != 'yellow' else 'gv_petal_white', sides=4)
    for k in range(9):   # the bunch lies on the mound, heads toward the headstone
        a = (k - 4) * 0.13
        p0 = (0.04 + math.sin(a) * 0.05, 0.19, -0.02 + 0.2)
        flower(p0, (p0[0] + math.sin(a) * 0.12, 0.2 + rnd.uniform(0, 0.03), -0.14 + rnd.uniform(-0.03, 0.03)), cols[k % 4])
    b.cyl(0.02, 0.03, at=(0.04, 0.2, 0.12), rot=(math.pi / 2, 0, 0), zone='fabric_ochre', sides=6)
    for k in range(7):   # clumps in the gaps of the stone ring
        a = math.tau * (k + 0.5) / 7 + 0.3
        x, z = math.sin(a) * 0.52, 0.34 + math.cos(a) * 0.7
        if z < -0.3:
            continue
        for j in range(3):
            ox, oz = rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05)
            flower((x + ox, 0.0, z + oz), (x + ox * 1.4, 0.12 + rnd.uniform(0, 0.08), z + oz * 1.4), cols[(k + j) % 4], r=0.018)
    m.anchor('lamp', (0.05, 0.08, 0.95), (0, math.pi / 2, 0.5))
    m.export()


grave_teo()
