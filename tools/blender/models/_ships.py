"""MERIDIAN's ship kit (space_ship_*.py): hulls, engines, turrets, missile pods, radiators, cargo and the greebles that
make a hull read as a built thing from the battle camera (top-down, 60-200 m away).

Game space as everywhere (MODELS v9): metres, +Y up, +Z the ship's BOW, +X starboard. Ships are built with their keel
just above y = 0 (the exporter hides downward faces under y = 0.002) and the game lifts them to the battle plane.
Scale is real: a cutter is ~16 m, a bulk hauler ~34 m. Density is low (10 texels/m, 512 atlas) because the camera is
far: a texel is about a screen pixel at the default battle zoom, so the hull reads as pixel art.

Node conventions the game reads (src/space/battle/view.ts):
    turret, turret_b ...   turn about Y at their pivot (aim); anchor '<turret>_muz' (child) is the muzzle
    x_*                    loose parts: they tear off as drifting debris when the hull is beaten down (damage states)
    anchors eng_0..n       the nozzle exits (the game hangs the exhaust plume there, pointing -Z)
    anchors msl_0..n       missile launch points;  anchor 'shield' the shield emitter (bubble centre)

    sec(z, w, yt, yb, c)             one chamfered (octagonal) hull cross-section at station z
    hull(p, stations, zone)          loft the sections into a hull (zones per bay optional)
    nozzle(p, at, r, L, glow)        an engine bell: throat collar, bell, a glowing interior
    nacelle(m, p, at, r, L, ...)     an engine pod on a pylon with its nozzle and an eng_ anchor
    turret(m, name, at, ...)         a gun turret part: ring, armoured housing, barrels with muzzle brakes, sight box
    missile_pod(m, p, at, ...)       a launcher box with tube mouths on the front face and msl_ anchors
    radiator(p, at, L, w, side)      a folding radiator wing: frame, fin panels, root hinge
    container(m, p, at, size, zone)  a ribbed shipping container with corner castings and door bars
    tank(p, at, r, zone)             a spherical pressure tank with an equator band and lugs
    plates(p, ...)                   bolted armour plates over a hull flank
    greebles(p, rng, box, n)         vents, boxes, pipes and hatches scattered over a deck area
    rcs(p, at, side)                 an RCS thruster quad;   lights(p, at)  running lights
"""
import math
import random

from lib import PI, TAU  # noqa: F401
import tex
from tex import Z, ramp

# ---- hull paints: real panel seams (metres) and rivet rows, worn to bare steel on the edges
SZ = {
    'hull_mer': Z(ramp=ramp('snow'), base=3.5, wear=0.45, bare=ramp('steel'), grime=0.55, seams=(1.6, 1.1), rivets=0.5, noise=0.3),
    'hull_mer_dark': Z(ramp=ramp('slate'), base=3.0, wear=0.4, bare=ramp('steel'), grime=0.5, seams=(1.6, 1.1), rivets=0.5),
    'hull_gun': Z(ramp=ramp('steel'), base=2.6, wear=0.35, bare=ramp('quartz'), grime=0.5, seams=(1.4, 1.0), rivets=0.45, noise=0.35),
    'hull_kessler': Z(ramp=ramp('ochre'), base=4.2, wear=0.55, bare=ramp('steel'), grime=0.6, seams=(2.0, 1.2), rivets=0.5),
    'hull_halcyon': Z(ramp=ramp('sapphire'), base=3.2, wear=0.45, bare=ramp('steel'), grime=0.5, seams=(1.8, 1.2), rivets=0.5),
    'hull_guild': Z(ramp=ramp('paper'), base=3.4, wear=0.45, bare=ramp('steel'), grime=0.5, seams=(1.6, 1.0), rivets=0.5),
    'hull_guild_red': Z(ramp=ramp('coral'), base=2.8, wear=0.4, bare=ramp('steel'), grime=0.4, seams=(1.6, 1.0)),
    'hull_rust': Z(ramp=ramp('rust'), base=2.6, wear=0.6, bare=ramp('iron'), grime=0.8, noise=0.7, seams=(1.2, 0.9), rivets=0.35),
    'hull_scrap': Z(ramp=ramp('iron'), base=2.8, wear=0.5, bare=ramp('steel'), grime=0.8, noise=0.6, seams=(1.0, 0.8), rivets=0.3),
    'hull_pirate': Z(ramp=ramp('stampRed', 'coral'), base=2.6, wear=0.6, bare=ramp('iron'), grime=0.7, noise=0.5, seams=(1.4, 1.0), rivets=0.4),
    'armor': Z(ramp=ramp('steel'), base=2.2, wear=0.35, bare=ramp('quartz'), grime=0.4, seams=(1.0, 2.0), rivets=0.3, noise=0.3),
    'deck_tread': Z(ramp=ramp('steel'), base=3.0, pat='tread', wear=0.25, grime=0.6),
    'nozzle': Z(ramp=ramp('iron'), base=2.4, pat='brushed', wear=0.1, grime=0.5, edge=1.2, noise=0.4),
    'nozzle_hot': Z(ramp=ramp('copper'), base=3.0, pat='brushed', wear=0.0, grime=0.6, edge=1.0, noise=0.5),
    'radfin': Z(ramp=ramp('steel'), base=3.4, pat='grate', wear=0.1, grime=0.3, edge=0.6),
    'cont_red': Z(ramp=ramp('coral'), base=2.6, wear=0.5, bare=ramp('steel'), grime=0.6, seams=(0.5, 6.0)),
    'cont_blue': Z(ramp=ramp('sapphire'), base=2.8, wear=0.5, bare=ramp('steel'), grime=0.6, seams=(0.5, 6.0)),
    'cont_green': Z(ramp=ramp('malachite'), base=2.4, wear=0.5, bare=ramp('steel'), grime=0.6, seams=(0.5, 6.0)),
    'cont_yellow': Z(ramp=ramp('ochre'), base=4.4, wear=0.5, bare=ramp('steel'), grime=0.6, seams=(0.5, 6.0)),
    'cont_grey': Z(ramp=ramp('stone'), base=3.6, wear=0.5, bare=ramp('steel'), grime=0.6, seams=(0.5, 6.0)),
    'mli': Z(ramp=ramp('gold'), base=4.0, pat='quilt', noise=0.5, wear=0.0, grime=0.25, edge=1.2),
    'mli_silver': Z(ramp=ramp('quartz'), base=3.6, pat='quilt', noise=0.5, wear=0.0, grime=0.25, edge=1.2),
    'canopy': Z(ramp=ramp('sky'), base=3.4, cls='glass', alpha=170, wear=0.0, grime=0.2, noise=0.1, edge=1.6, crease=0.0, pat='glass'),
}
for _k, _z in SZ.items():
    tex.ZONES.setdefault(_k, _z)

INK = 0x13161c
CREAM = 0xd8ac5b
WHITE = tex.RAMPS['snow'][5] if len(tex.RAMPS['snow']) > 5 else 0xe8e4d4
RED = tex.RAMPS['stampRed'][3] if len(tex.RAMPS['stampRed']) > 3 else 0xd8503a


# ------------------------------------------------------------------------------------------------ hulls
def sec(z, w, yt, yb, c=None, cx=0.0, tw=None, bw=None):
    """a chamfered hull section at station z: half-width w (tw / bw: half-widths of the top and bottom faces), deck at
    yt, keel at yb, corner chamfer c"""
    c = c if c is not None else min(w, (yt - yb) / 2) * 0.42
    tw = (w - c) if tw is None else tw
    bw = (w - c) if bw is None else bw
    return [(cx + tw, yt, z), (cx - tw, yt, z), (cx - w, yt - c, z), (cx - w, yb + c, z),
            (cx - bw, yb, z), (cx + bw, yb, z), (cx + w, yb + c, z), (cx + w, yt - c, z)]


def hull(p, stations, zone, zones=None):
    """loft a list of sec(...) sections (bow last or first, it does not matter) into a closed hull"""
    return p.loft(stations, zone=zone, zones=zones)


def nozzle(p, at, r, L, glow='glow_orange', zone='nozzle'):
    """an engine bell pointing -Z from `at` (the throat): collar, flared bell, a hot glowing interior cone"""
    with p.at(at, (-PI / 2, 0, 0)):
        p.lathe([(0, -0.05), (r * 0.62, -0.05), (r * 0.62, L * 0.12), (r * 0.7, L * 0.35), (r * 0.86, L * 0.7), (r, L), (r * 0.9, L * 1.0), (0, L * 0.3)],
                zone=zone, sides=12, zones=['nozzle', zone, zone, 'nozzle_hot', 'nozzle_hot', 'steel_dark', glow])
        p.cyl(r * 0.7, L * 0.08, at=(0, L * 0.12, 0), zone='steel_dark', sides=12)


def nacelle(m, p, at, r, L, glow='glow_orange', zone='hull_gun', anchor=None, pylon=None, cowl=True):
    """an engine pod along Z centred at `at` (x, y, z): a cowled cylinder with intake ring, cooling fins, the nozzle
    at its rear, an eng_ anchor at the exit; pylon=(x0) builds a strut to the hull at x0"""
    x, y, z = at
    with p.at((x, y, z), (PI / 2, 0, 0)):
        p.lathe([(0, -L / 2), (r * 0.8, -L / 2), (r, -L / 2 + 0.3), (r, L / 2 - 0.5), (r * 0.82, L / 2), (0, L / 2)], zone=zone, sides=10,
                zones=[zone, zone, zone, 'steel_dark', 'steel_dark'])
    p.cyl(r * 1.05, 0.3, at=(x, y, z - L / 2 + 0.6), rot=(PI / 2, 0, 0), zone='steel_dark', sides=10)
    if cowl:
        for k in range(4):
            a = k * TAU / 4 + PI / 4
            p.box((0.08, r * 0.5, L * 0.45), at=(x + math.cos(a) * r * 1.05, y + math.sin(a) * r * 1.05, z - L * 0.12), rot=(0, 0, a - PI / 2), zone='steel_dark')
    nozzle(p, (x, y, z - L / 2 + 0.05), r * 0.9, r * 1.4, glow)
    if anchor:
        m.anchor(anchor, (x, y, z - L / 2 - r * 1.4))
    if pylon is not None:
        x0 = pylon
        p.box((abs(x - x0), r * 0.35, L * 0.5), at=((x + x0) / 2, y, z), zone=zone, bevel=0.05)
        p.box((abs(x - x0), 0.08, L * 0.3), at=((x + x0) / 2, y + r * 0.2, z - 0.2), zone='steel_dark')


def turret(m, name, at, r=0.8, barrels=2, L=2.6, gun_r=0.13, zone='hull_gun', parent='body', sight=True):
    """a gun turret part (node `name`, turns about Y at `at`): race ring, a faceted armoured housing, the barrels with
    their mantlet and muzzle brakes, a sight box; anchor `<name>_muz` at the muzzles"""
    x, y, z = at
    t = m.part(name, pivot=at, parent=parent)
    t.cyl(r * 1.08, 0.22, at=(x, y + 0.11, z), zone='steel_dark', sides=12)
    t.prism([(-r, 0), (r, 0), (r * 1.02, 0.32), (r * 0.7, 0.62), (-r * 0.7, 0.62), (-r * 1.02, 0.32)], r * 1.9, at=(x, y + 0.22, z - 0.12), zone=zone, bevel=0.05)
    t.box((r * 1.5, 0.12, r * 0.5), at=(x, y + 0.9, z - r * 0.75), zone='armor', bevel=0.02)
    gy = y + 0.5
    for i in range(barrels):
        bx = x + (i - (barrels - 1) / 2) * gun_r * 3.0
        t.cyl(gun_r * 2.0, 0.5, at=(bx, gy, z + r * 0.8), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
        t.cyl(gun_r, L, at=(bx, gy, z + r * 0.8 + L / 2), rot=(PI / 2, 0, 0), zone='steel', sides=6)
        t.cyl(gun_r * 1.55, 0.38, at=(bx, gy, z + r * 0.8 + L - 0.2), rot=(PI / 2, 0, 0), zone='steel_dark', sides=6)
        for k in range(3):
            t.box((gun_r * 3.2, 0.05, 0.06), at=(bx, gy, z + r * 0.8 + L - 0.1 - k * 0.12), zone='steel_dark')
    if sight:
        t.box((0.3, 0.26, 0.42), at=(x + r * 0.75, y + 0.82, z + 0.1), zone='paint_dark', bevel=0.03)
        t.box((0.2, 0.14, 0.02), at=(x + r * 0.75, y + 0.84, z + 0.32), zone='glass_dark')
    t.bolts([(x + math.cos(a) * r * 0.95, y + 0.225, z + math.sin(a) * r * 0.95) for a in [k * TAU / 10 for k in range(10)]], (0, 1, 0), 0.1)
    m.anchor(name + '_muz', (x, gy, z + r * 0.8 + L + 0.2), parent=name)
    return t


def missile_pod(m, p, at, cols=3, rows=2, cell=0.5, depth=1.8, zone='hull_gun', anchor=None, rot=(0, 0, 0)):
    """a box launcher with tube mouths on its front (+Z) face: rims, dark bores, the red noses of the loaded rounds"""
    x, y, z = at
    w, h = cols * cell + 0.2, rows * cell + 0.2
    with p.at((x, y, z), rot):
        p.box((w, h, depth), at=(0, h / 2, 0), zone=zone, bevel=0.05)
        p.box((w + 0.08, 0.1, depth * 0.9), at=(0, h + 0.03, -0.05), zone='armor')
        for i in range(cols):
            for j in range(rows):
                cx, cy = -w / 2 + 0.1 + cell * (i + 0.5), 0.1 + cell * (j + 0.5)
                p.cyl(cell * 0.4, 0.08, at=(cx, cy, depth / 2 + 0.02), rot=(PI / 2, 0, 0), zone='steel_dark', sides=8)
                p.cyl(cell * 0.3, 0.06, at=(cx, cy, depth / 2 + 0.03), rot=(PI / 2, 0, 0), zone='rubber', sides=8)
                p.cyl(cell * 0.16, 0.08, at=(cx, cy, depth / 2 + 0.03), rot=(PI / 2, 0, 0), zone='glow_red', sides=6, r2=0.02)
    if anchor:
        m.anchor(anchor, (x, y + h / 2, z + depth / 2 + 0.3))
    return w, h


def radiator(p, at, L, w, side, zone='radfin', frame='steel_dark', ribs=4, sweep=0.0):
    """a radiator wing out from `at` toward side (+1 starboard / -1 port): hinge knuckle, tubular frame, fin panels"""
    x, y, z = at
    p.cyl(0.18, L + 0.3, at=(x, y, z), rot=(PI / 2, 0, 0), zone=frame, sides=8)
    tip = x + side * w
    pts = [(x, z - L / 2), (tip, z - L / 2 + sweep), (tip, z + L / 2 + sweep * 0.5), (x, z + L / 2)]
    for k in range(ribs + 1):
        f = k / ribs
        a = (x, y, z - L / 2 + L * f)
        b = (tip, y, z - L / 2 + sweep + (L + sweep * -0.5) * f)
        p.tube([a, b], 0.06, frame, 6, caps=True)
    p.tube([(x, y, z - L / 2), (tip, y, z - L / 2 + sweep), (tip, y, z + L / 2 + sweep * 0.5), (x, y, z + L / 2)], 0.07, frame, 6)
    p.prism([(px, pz) for px, pz in (pts if side > 0 else pts[::-1])], 0.06, at=(0, y, 0), rot=(PI / 2, 0, 0), zone=zone)


def container(m, p, at, size=(2.4, 2.4, 6.0), zone='cont_red', label=None, rot=(0, 0, 0)):
    """a shipping container: ribbed walls, corner castings, door bars on the rear, a stencilled number"""
    x, y, z = at
    w, h, d = size
    with p.at((x, y, z), rot):
        p.box((w, h, d), at=(0, h / 2, 0), zone=zone, bevel=0.04)
        n = max(3, int(d / 0.9))
        for i in range(n):
            zz = -d / 2 + d * (i + 0.5) / n
            for s in (-1, 1):
                p.box((0.06, h - 0.3, 0.16), at=(s * (w / 2 + 0.02), h / 2, zz), zone=zone)
            p.box((w - 0.3, 0.05, 0.16), at=(0, h + 0.02, zz), zone=zone)
        for sx in (-1, 1):
            for sy in (0, 1):
                for sz in (-1, 1):
                    p.box((0.24, 0.22, 0.24), at=(sx * (w / 2 - 0.08), sy * h + (0.09 if sy == 0 else -0.09), sz * (d / 2 - 0.08)), zone='steel_dark')
        for s in (-0.45, -0.15, 0.15, 0.45):
            p.box((0.06, h - 0.4, 0.06), at=(s * w, h / 2, -d / 2 - 0.04), zone='steel')
    if label:
        m.decal('text', at=(x, y + h + 0.06, z), normal=(0, 1, 0), up=(0, 0, 1), size=(w * 0.99, 1.0), text=label, fg=WHITE, worn=0.35)


def tank(p, at, r, zone='mli', band='steel_dark'):
    """a spherical pressure tank: the shell, an equator band with lugs, a top valve"""
    x, y, z = at
    prof = [(0, -r)] + [(r * math.sin(a), -r * math.cos(a)) for a in [PI * k / 8 for k in range(1, 8)]] + [(0, r)]
    p.lathe(prof, at=(x, y, z), zone=zone, sides=14)
    p.cyl(r * 1.03, r * 0.16, at=(x, y, z), zone=band, sides=14)
    for k in range(4):
        a = k * TAU / 4 + PI / 4
        p.box((0.3, r * 0.3, 0.3), at=(x + math.cos(a) * r * 1.02, y, z + math.sin(a) * r * 1.02), zone=band)
    p.cyl(0.22, 0.35, at=(x, y + r + 0.12, z), zone='steel', sides=6)
    p.cyl(0.32, 0.08, at=(x, y + r + 0.3, z), zone='paint_red', sides=8)


def plates(p, x0, x1, y, z0, z1, side, rng, zone='armor', thick=0.08, rows=1):
    """bolted armour plates over a hull flank (side +1 / -1 / 0 = on the deck at height y)"""
    n = max(2, int(abs(z1 - z0) / 1.6))
    for i in range(n):
        za, zb = z0 + (z1 - z0) * i / n + 0.05, z0 + (z1 - z0) * (i + 1) / n - 0.05
        jit = (rng.random() - 0.5) * 0.08
        if side == 0:
            p.box((abs(x1 - x0), thick, abs(zb - za)), at=((x0 + x1) / 2, y + thick / 2 + jit * 0.2, (za + zb) / 2), zone=zone, bevel=0.03)
            p.bolts([((x0 + x1) / 2 + sx * (abs(x1 - x0) / 2 - 0.15), y + thick, (za + zb) / 2 + sz * (abs(zb - za) / 2 - 0.15)) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.09)
        else:
            hh = abs(x1 - x0)
            p.box((thick, hh, abs(zb - za)), at=(side * (y + thick / 2), (x0 + x1) / 2 + jit, (za + zb) / 2), zone=zone, bevel=0.03)


def greebles(p, rng, box, n, zones=('paint_dark', 'steel_dark', 'hull_gun', 'steel')):
    """scatter deck clutter over box = (x0, x1, z0, z1, y): vent boxes, hatches, pipe runs, cylinders, small tanks"""
    x0, x1, z0, z1, y = box
    for k in range(n):
        x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
        kind = rng.random()
        zz = zones[k % len(zones)]
        if kind < 0.3:
            w, d, h = rng.uniform(0.35, 0.9), rng.uniform(0.35, 1.2), rng.uniform(0.12, 0.35)
            p.box((w, h, d), at=(x, y + h / 2, z), zone=zz, bevel=0.03)
            if rng.random() < 0.5:
                p.box((w * 0.7, 0.02, d * 0.6), at=(x, y + h + 0.01, z), zone='radfin')
        elif kind < 0.5:
            r = rng.uniform(0.16, 0.35)
            p.cyl(r, rng.uniform(0.15, 0.4), at=(x, y + 0.12, z), zone=zz, sides=8)
            p.cyl(r * 0.5, 0.06, at=(x, y + 0.3, z), zone='steel_dark', sides=6)
        elif kind < 0.68:
            L = rng.uniform(1.0, 2.4)
            a = rng.choice([0, PI / 2])
            dx, dz = math.sin(a) * L / 2, math.cos(a) * L / 2
            p.tube([(x - dx, y + 0.12, z - dz), (x + dx, y + 0.12, z + dz)], 0.07, rng.choice(['steel', 'copper', 'paint_dark']), 6)
            for f in (-0.4, 0.4):
                p.box((0.2, 0.1, 0.2), at=(x + dx * f * 2, y + 0.05, z + dz * f * 2), zone='steel_dark')
        elif kind < 0.82:
            w = rng.uniform(0.5, 0.8)
            p.box((w, 0.06, w), at=(x, y + 0.03, z), zone='steel_dark', bevel=0.02)
            p.box((w * 0.8, 0.04, w * 0.8), at=(x, y + 0.07, z), zone=zz, bevel=0.01)
            p.box((w * 0.5, 0.05, 0.06), at=(x, y + 0.1, z), zone='steel')
        else:
            p.box((rng.uniform(0.4, 0.7), 0.16, rng.uniform(0.5, 1.0)), at=(x, y + 0.08, z), zone='radfin', bevel=0.02)


def rcs(p, at, side, zone='steel_dark'):
    """an RCS quad block with three little nozzles (out, up, fore-aft)"""
    x, y, z = at
    p.box((0.35, 0.35, 0.45), at=(x, y, z), zone=zone, bevel=0.04)
    p.cyl(0.07, 0.18, at=(x + side * 0.24, y, z), rot=(0, 0, PI / 2), zone='nozzle', sides=6, r2=0.11)
    p.cyl(0.07, 0.18, at=(x, y + 0.24, z), zone='nozzle', sides=6, r2=0.11)
    p.cyl(0.07, 0.18, at=(x, y, z + 0.3), rot=(PI / 2, 0, 0), zone='nozzle', sides=6, r2=0.11)


def lights(p, at, col):
    x, y, z = at
    p.cyl(0.1, 0.14, at=(x, y + 0.07, z), zone='steel_dark', sides=6)
    p.cyl(0.08, 0.12, at=(x, y + 0.18, z), zone='glow_' + col, sides=6)


def antenna(p, at, h, dish=0.0):
    x, y, z = at
    p.cyl(0.08, h, at=(x, y + h / 2, z), zone='steel', sides=5)
    p.cyl(0.14, 0.12, at=(x, y + 0.06, z), zone='steel_dark', sides=6)
    for k in range(3):
        p.box((0.5 - k * 0.12, 0.04, 0.04), at=(x, y + h * (0.45 + k * 0.18), z), zone='steel')
    if dish > 0:
        p.lathe([(0, 0), (dish * 0.6, 0.05), (dish, dish * 0.35), (dish * 0.95, dish * 0.38), (0, 0.08)], at=(x, y + h, z), rot=(0.6, 0, 0), zone='paint_white', sides=10)


def canopy(p, at, w, L, h, zone='canopy', frame='steel_dark'):
    """a faceted cockpit canopy over the bow: glass facets with frame bars"""
    x, y, z = at
    p.loft([sec(z - L / 2, w, y + h * 0.7, y - 0.02, c=w * 0.5), sec(z, w * 0.95, y + h, y - 0.02, c=w * 0.5), sec(z + L / 2, w * 0.4, y + h * 0.3, y - 0.02, c=w * 0.3)], zone=zone)
    for f in (-0.25, 0.2):
        p.box((w * 2.0, 0.06, 0.08), at=(x, y + h * 0.95, z + L * f), zone=frame)
    p.box((0.08, 0.08, L), at=(x, y + h + 0.02, z - 0.1), zone=frame)


def name_top(m, at, text, w, h=0.7, fg=INK, worn=0.3):
    m.decal('text', at=at, normal=(0, 1, 0), up=(0, 0, 1), size=(w, h), text=text, fg=fg, worn=worn)


def rng_for(name):
    return random.Random(sum(ord(c) * (i + 1) for i, c in enumerate(name)))
