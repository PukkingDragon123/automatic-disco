"""MERIDIAN's shared Blender kit (space_*.py): the asteroid's rock mass and the base's machine hardware.

Game space as everywhere (MODELS v9): metres, +Y up, +Z the front, origin at the base centre. One base tile is
TILE = 2 m square. Rock blocks fill one tile and overlap their neighbours a little (displaced outward only), so the
rock mass never shows a crack between two blocks; a block's top edge sits at exactly CREST so neighbouring tops meet,
the relief rises in the middle of each tile.

    rock_block(part, seed, top='regolith', side='rockface', full=True)   one tile of rock (full: craggy sides too)
    nuggets(part, seed, n, zone, ...)                                      mineral lumps poking out of a block
    skid(b, w, d)                                                          a machine's welded base skid on feet
    control_box(b, at, rot)                                                a small bolted electrics box with LEDs
    pipe_run(b, pts, r, zone)                                              a pipe with flanged joints and clamps
    plate(m, b, at, normal, size, text)                                    a stencilled ID plate with 4 screws
"""
import math

from lib import PI, TAU, rect  # noqa: F401  (re-exported for the model scripts)
import tex
from tex import Z, ramp  # noqa: F401

TILE = 2.0
CREST = 1.45   # rock top edge height (the cutaway level: crew stand 1.7 m, so walls stop at the chest)

# ---- the asteroid's zones (master palette ramps only)
ZS = {
    'regolith': tex.Z(ramp=tex.ramp('stone'), base=3.4, pat='plain', noise=0.55, wear=0.0, grime=0.25, edge=0.9, crease=1.1),
    'rockface': tex.Z(ramp=tex.ramp('stone'), base=2.6, pat='plain', noise=0.6, wear=0.0, grime=0.45, edge=1.0, crease=1.3),
    'rockdark': tex.Z(ramp=tex.ramp('basalt'), base=2.8, pat='plain', noise=0.55, wear=0.0, grime=0.3, edge=0.9, crease=1.2),
    'ore_metal': tex.Z(ramp=tex.ramp('copper'), base=3.6, pat='brushed', noise=0.5, wear=0.0, grime=0.2, edge=1.6, crease=1.0),
    'ore_iron': tex.Z(ramp=tex.ramp('quartz'), base=3.2, pat='brushed', noise=0.5, wear=0.0, grime=0.1, edge=2.0, crease=1.2),
    'ore_rust': tex.Z(ramp=tex.ramp('clay'), base=2.4, pat='plain', noise=0.6, wear=0.0, grime=0.3, edge=0.8),
    'ice': tex.Z(ramp=tex.ramp('snow'), base=3.2, pat='plain', noise=0.5, wear=0.0, grime=0.1, edge=1.4, crease=1.2),
    'ice_deep': tex.Z(ramp=tex.ramp('sky'), base=3.0, pat='plain', noise=0.45, wear=0.0, grime=0.1, edge=1.5, crease=1.0),
    'frost': tex.Z(ramp=tex.ramp('snow'), base=3.7, pat='plain', noise=0.45, wear=0.0, grime=0.0, edge=0.8, crease=0.8),
    'carbon': tex.Z(ramp=tex.ramp('basalt'), base=1.8, pat='wood', noise=0.4, wear=0.0, grime=0.2, edge=1.5, crease=1.2),
    'coal_shine': tex.Z(ramp=tex.ramp('ink', 'basalt'), base=3.2, pat='brushed', noise=0.3, wear=0.0, grime=0.0, edge=2.0, crease=1.0),
    'dugfloor': tex.Z(ramp=tex.ramp('stone'), base=3.1, pat='clumps', noise=0.3, wear=0.0, grime=0.12, edge=0.6, crease=1.0, dens=0.75),
    'solar_cell': tex.Z(ramp=tex.ramp('sapphire'), base=2.2, pat='tiles', noise=0.15, wear=0.0, grime=0.1, edge=1.6, crease=1.0),
    'leaf': tex.Z(ramp=tex.ramp('malachite'), base=3.6, pat='fabric', noise=0.6, wear=0.0, grime=0.0, edge=0.9, crease=1.1, light=1.2),
    'leaf_dark': tex.Z(ramp=tex.ramp('moss'), base=3.0, pat='fabric', noise=0.6, wear=0.0, grime=0.0, edge=0.8, crease=1.0, light=1.2),
    'hull_white': tex.Z(ramp=tex.ramp('snow'), base=3.8, wear=0.5, bare=tex.ramp('steel'), grime=0.6, seams=(0.5, 0.4), rivets=0.1),
    'hull_slate': tex.Z(ramp=tex.ramp('slate'), base=3.4, wear=0.45, bare=tex.ramp('steel'), grime=0.5, seams=(0.6, 0.5), rivets=0.12),
    'mli_gold': tex.Z(ramp=tex.ramp('gold'), base=4.2, pat='quilt', noise=0.5, wear=0.0, grime=0.2, edge=1.2),
}
for _k, _z in ZS.items():
    tex.ZONES.setdefault(_k, _z)


# ------------------------------------------------------------------------------------------------ noise
def _h(i, j, k, s):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1442695041) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / float(0xffffff)


def vnoise(x, y, z, s, f=1.0):
    """smooth value noise 0..1 at a point (trilinear between hashed lattice values)"""
    x, y, z = x * f, y * f, z * f
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    u, v, w = x - i, y - j, z - k
    u, v, w = u * u * (3 - 2 * u), v * v * (3 - 2 * v), w * w * (3 - 2 * w)
    acc = 0.0
    for di in (0, 1):
        for dj in (0, 1):
            for dk in (0, 1):
                wt = (u if di else 1 - u) * (v if dj else 1 - v) * (w if dk else 1 - w)
                acc += wt * _h(i + di, j + dj, k + dk, s)
    return acc


def fbm(x, y, z, s, f=1.0, oct=3):
    a, t, n = 1.0, 0.0, 0.0
    for o in range(oct):
        t += a * vnoise(x, y, z, s + o * 17, f * (2 ** o))
        n += a
        a *= 0.5
    return t / n


# ------------------------------------------------------------------------------------------------ rock
def rock_block(p, seed, top='regolith', side='rockface', full=True, n=6, amp=0.3, relief=0.5, crest=CREST, skirt=0.35):
    """one tile of the asteroid's rock mass on part p. The top is a lumpy grid whose border sits at exactly `crest`
    (neighbouring tiles meet), the relief rising toward the middle (ridged fbm: crags and pits). full=True also builds
    craggy sides: six rings to the floor, displaced outward only (so two rock tiles never show a crack), with strata
    ledges (a per-ring band offset), a scooped overhang under the crest and rounded tile corners; full=False only a
    short skirt under the top (an interior tile: its neighbours cover the sides)."""
    h = TILE / 2
    verts, faces, zones = [], [], []
    idx = {}
    for j in range(n + 1):
        for i in range(n + 1):
            x, z = -h + TILE * i / n, -h + TILE * j / n
            edge = i in (0, n) or j in (0, n)
            if edge:
                y = crest + (fbm(abs(x) + 3.1, 0, abs(z) + 7.7, 5, 1.6) - 0.5) * 0.06
            else:
                c = min(i, n - i, j, n - j) / (n / 2)
                r = fbm(x + seed * 13.7, 0, z - seed * 5.3, seed, 1.1)
                ridge = 1 - abs(fbm(x * 0.8 + seed, 1.0, z * 0.8 - seed, seed + 3, 1.4) - 0.5) * 2
                y = crest + ((r - 0.45) * 1.4 + ridge ** 3 * 0.9) * relief * (0.3 + 0.7 * c)
            idx[(i, j)] = len(verts)
            verts.append((x, y, z))
    for j in range(n):
        for i in range(n):
            a, b, c2, d = idx[(i, j)], idx[(i + 1, j)], idx[(i + 1, j + 1)], idx[(i, j + 1)]
            if (i * 3 + j + seed) % 2:
                faces += [(a, d, c2), (a, c2, b)]
            else:
                faces += [(a, d, b), (b, d, c2)]
            zones += [top, top]
    loop = [(i, 0) for i in range(n)] + [(n, j) for j in range(n)] + [(i, n) for i in range(n, 0, -1)] + [(0, j) for j in range(n, 0, -1)]
    rings = [[idx[q] for q in loop]]
    levels = [0.9, 0.72, 0.52, 0.34, 0.16, -0.05] if full else [max(0.0, 1 - skirt / crest)]
    band = [fbm(li * 1.7, seed, 0, seed + 77, 1.0) for li in range(len(levels))]
    for li, f in enumerate(levels):
        ring = []
        for q in loop:
            x, y, z = verts[idx[q]]
            nx = (1 if q[0] == n else -1 if q[0] == 0 else 0)
            nz = (1 if q[1] == n else -1 if q[1] == 0 else 0)
            corner = nx != 0 and nz != 0
            ln = math.hypot(nx, nz) or 1
            nx, nz = nx / ln, nz / ln
            yy = crest * f if f > 0 else f
            if full:
                # crags: ridged noise along the face; strata: this ring's band sticks out or tucks in; the crest lip
                # overhangs a scoop just under it; the very foot flares out into scree
                rn = 1 - abs(fbm(x * 1.9 + seed, yy * 2.6, z * 1.9 - seed, seed + 9, 1.0) - 0.5) * 2
                d = amp * (0.15 + 0.85 * rn ** 1.5) + amp * 0.55 * (band[li] - 0.35)
                if li == 0:
                    d *= 0.45
                if li == len(levels) - 1:
                    d += amp * 0.35
                if corner:
                    d -= amp * 0.35
                d = max(0.0, d)
                yy += (fbm(x * 2, yy, z * 2, seed + 4, 1.0) - 0.5) * 0.16 if 0 < f < 0.95 else 0
            else:
                d = 0.02
            ring.append(len(verts))
            verts.append((x + nx * d, yy, z + nz * d))
        rings.append(ring)
    L = len(loop)
    for r in range(len(rings) - 1):
        A, B = rings[r], rings[r + 1]
        for k in range(L):
            k2 = (k + 1) % L
            if (k + r + seed) % 2:
                faces += [(A[k], B[k], B[k2]), (A[k], B[k2], A[k2])]
            else:
                faces += [(A[k], B[k], A[k2]), (A[k2], B[k], B[k2])]
            zones += [side, side]
    return p.mesh(verts, faces, side, zones=zones), verts


def top_height(verts, x, z, n=6):
    """the rock block's top surface height at (x, z) (bilinear over its top grid: the first (n+1)^2 verts)"""
    h = TILE / 2
    fx = min(n - 1e-6, max(0.0, (x + h) / TILE * n))
    fz = min(n - 1e-6, max(0.0, (z + h) / TILE * n))
    i, j = int(fx), int(fz)
    u, v = fx - i, fz - j
    y = lambda a, b: verts[b * (n + 1) + a][1]
    return (y(i, j) * (1 - u) + y(i + 1, j) * u) * (1 - v) + (y(i, j + 1) * (1 - u) + y(i + 1, j + 1) * u) * v


def nugget(p, at, r, seed, zone, squash=1.0, sides=5):
    """an irregular lump (a faceted, jittered bipyramid-ish blob): ore nodules, coal lumps, ice shards"""
    x0, y0, z0 = at
    rings = [(-0.55, 0.65), (0.0, 1.0), (0.5, 0.7)]
    verts = [(x0, y0 - r * 0.9 * squash, z0)]
    for li, (yy, rr) in enumerate(rings):
        for i in range(sides):
            a = TAU * i / sides + seed * 0.7 + li * 0.5
            j = 0.7 + 0.6 * _h(i, li, seed, 3)
            verts.append((x0 + math.cos(a) * r * rr * j, y0 + yy * r * squash * (0.8 + 0.4 * _h(i, li, seed, 5)), z0 - math.sin(a) * r * rr * j))
    top = len(verts)
    verts.append((x0 + (_h(seed, 1, 2, 7) - 0.5) * r * 0.4, y0 + r * 0.95 * squash, z0 + (_h(seed, 2, 1, 7) - 0.5) * r * 0.4))
    F = []
    for i in range(sides):
        j = (i + 1) % sides
        F.append((0, 1 + j, 1 + i))
    for li in range(len(rings) - 1):
        a0, b0 = 1 + li * sides, 1 + (li + 1) * sides
        for i in range(sides):
            j = (i + 1) % sides
            F.append((a0 + i, a0 + j, b0 + j))
            F.append((a0 + i, b0 + j, b0 + i))
    last = 1 + (len(rings) - 1) * sides
    for i in range(sides):
        j = (i + 1) % sides
        F.append((last + i, last + j, top))
    return p.mesh(verts, F, zone)


def crystal(p, at, r, h, tilt, yaw, zone, tip='frost'):
    """a hexagonal ice / mineral crystal: a prism with a pointed tip, tilted out of the rock"""
    with p.at(at, (tilt * math.cos(yaw), yaw, tilt * math.sin(yaw))):
        p.cyl(r, h, at=(0, h / 2, 0), zone=zone, sides=6, caps=(False, False))
        p.lathe([(r, h), (r * 0.15, h + r * 1.6), (0, h + r * 1.7)], zone=tip, sides=6)


# ------------------------------------------------------------------------------------------------ machine hardware
def skid(b, w, d, h=0.12, zone='paint_dark', feet=True):
    """a welded base skid: two channel runners, cross members, a tread-plate deck, levelling feet at the corners"""
    for s in (-1, 1):
        b.channel((-w / 2 + 0.04, h / 2 + 0.03, s * (d / 2 - 0.08)), (w / 2 - 0.04, h / 2 + 0.03, s * (d / 2 - 0.08)), w=0.08, h=h, zone=zone, up=(0, 1, 0))
    for x in [(-w / 2 + 0.12) + k * (w - 0.24) / 2 for k in range(3)]:
        b.box((0.06, h * 0.7, d - 0.2), at=(x, h * 0.45 + 0.03, 0), zone=zone, bevel=0.006)
    b.box((w - 0.06, 0.016, d - 0.06), at=(0, h + 0.038, 0), zone='tread', bevel=0.004)
    if feet:
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.foot((sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1)), 0.045, 0.04)
    return h + 0.046


def control_box(m, b, at, rot=(0, 0, 0), w=0.3, h=0.36, d=0.14, label=None, leds=('green', 'amber', 'red')):
    """a small bolted electrics box: lid with a gasket line, four screws, a row of status LEDs, a cable gland"""
    with b.at(at, rot):
        body = b.box((w, h, d), at=(0, 0, d / 2), zone='paint_grey', bevel=0.012)
        b.box((w - 0.03, h - 0.03, 0.01), at=(0, 0, d + 0.004), zone='paint_grey', bevel=0.003)
        b.bolts([(sx * (w / 2 - 0.03), sy * (h / 2 - 0.03), d + 0.01) for sx in (-1, 1) for sy in (-1, 1)], (0, 0, 1), 0.014)
        for k, c in enumerate(leds):
            b.led((-w / 2 + 0.06 + k * 0.05, h / 2 - 0.07, d + 0.012), 0.016, c)
        b.knob((w / 2 - 0.07, -h / 2 + 0.08, d + 0.009), 0.022, 0.025)
        b.cyl(0.022, 0.05, at=(0, -h / 2 - 0.02, d / 2), zone='plastic_black', sides=6)
    if label:
        x, y, z = at
        m.decal('text', at=(x, y - 0.02, z + d + 0.012), normal=(0, 0, 1), size=(w * 0.8, 0.1), text=label, fg=0xd8ac5b)


def pipe_run(b, pts, r=0.04, zone='steel', flange='steel_dark', bend=0.12, clamps=True):
    """a pipe along a polyline with flanged joints at each end and bolted flanges every corner"""
    b.tube(pts, r, zone, 8, bend=bend)
    for p in (pts[0], pts[-1]):
        b.cyl(r * 1.55, 0.03, at=p, zone=flange, sides=8)
    return pts


def plate(m, b, at, normal, size, text, fg=0xd8ac5b, zone='steel'):
    """an ID plate with four screws and a stencilled label"""
    nx, ny, nz = normal
    w, h = size
    if abs(nz) > 0.5:
        b.box((w, h, 0.01), at=at, zone=zone, bevel=0.002)
    else:
        b.box((0.01, h, w), at=at, zone=zone, bevel=0.002)
    m.decal('text', at=(at[0] + nx * 0.008, at[1], at[2] + nz * 0.008), normal=normal, size=(w * 0.86, h * 0.7), text=text, fg=fg)


def hazard_band(m, at, normal, size):
    m.decal('hazard', at=at, normal=normal, size=size)
