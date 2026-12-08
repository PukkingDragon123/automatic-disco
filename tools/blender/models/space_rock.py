"""MERIDIAN's asteroid: one 2 m tile of each kind of rock, the dug floors, the room deck, a tunnel lamp post and the
bulkhead door. The base (src/space/rock) instances these by the thousand, so they stay light (a few hundred tris).

  space/rock_a, space/rock_b    plain rock, craggy sides (a tile beside a tunnel)  | space/rock_top (interior tile)
  space/ore,  space/ore_top     metal ore: copper and iron nodules, rust-stained veins
  space/ice,  space/ice_top     water ice: frosted blue-white mass, hexagonal crystals, deep-blue veins
  space/carbon, space/carbon_top  carbon: black strata with glassy anthracite lumps
  space/crust                   the dark outer crust (unminable; solar arrays mount on it)
  space/floor_dug_a / _b        a dug tunnel floor: chipped regolith, pebbles, a drill scar
  space/floor_deck              a room's deck: square-tube frame, tread plates, a cable-tray grate, bolts
  space/lamp_post               a tunnel lamp: I-beam post on a base plate, caged lamp head, conduit and junction box
  space/door                    a bulkhead door: channel posts, lintel with a warning light, the sliding leaf (node 'leaf'),
                                a keypad; anchors none
Origin at the tile centre on the floor, tile x/z in [-1, 1].
"""
import math

from lib import Model, PI, TAU
from _space import _h, rock_block, nugget, crystal, fbm, top_height, TILE, CREST, skid, control_box, plate  # noqa: F401

MODELS = ['space/rock_a', 'space/rock_b', 'space/rock_top', 'space/ore', 'space/ore_top', 'space/ice', 'space/ice_top',
          'space/carbon', 'space/carbon_top', 'space/crust', 'space/floor_dug_a', 'space/floor_dug_b', 'space/floor_deck',
          'space/lamp_post', 'space/door']


def veins(m, faces, zone, seed, thr=0.6, f=1.4):
    """repaint faces whose centre sits in a noise band (a mineral vein running through the block)"""
    p = m.body
    zid = m.zid(zone)
    for fc in faces:
        if not fc.is_valid:
            continue
        c = fc.calc_center_median()
        v = fbm(c.x * f + seed, c.y * f * 1.6, c.z * f - seed, seed + 41, 1.0)
        if v > thr:
            fc[p.zl] = zid


def scatter(seed, n, full, verts=None):
    """deterministic spots on the block: top spots (on the surface when verts are given) and (full) side spots, with
    outward normals"""
    out = []
    for k in range(n):
        a = _h(k, seed, 1, 17)
        b_ = _h(seed, k, 2, 29)
        if full and k % 3 == 2:
            side = (k + seed) % 4
            t = (a - 0.5) * 1.5
            y = 0.3 + b_ * (CREST - 0.6)
            nx, nz = [(1, 0), (-1, 0), (0, 1), (0, -1)][side]
            x = nx * 1.16 + (t if nz else 0)
            z = nz * 1.16 + (t if nx else 0)
            out.append(((x, y, z), (nx, 0, nz)))
        else:
            x, z = (a - 0.5) * 1.4, (b_ - 0.5) * 1.4
            out.append(((x, (top_height(verts, x, z) if verts else CREST) + 0.06, z), (0, 1, 0)))
    return out


def boulders(m, seed, full, zone, big=2, verts=None):
    """large half-sunk boulders: they break the tile's silhouette on top and bulge out of the faces"""
    for k in range(big):
        a, c = _h(k, seed, 3, 41), _h(seed, k, 5, 43)
        x, z = (a - 0.5) * 1.2, (c - 0.5) * 1.2
        nugget(m.body, (x, (top_height(verts, x, z) if verts else CREST) + 0.06, z), 0.26 + 0.14 * a, seed + 90 + k, zone, 0.75, 7)
    if full:
        for k in range(4):
            nx, nz = [(1, 0), (-1, 0), (0, 1), (0, -1)][k]
            t = (fbm(k, seed, 9, seed, 1) - 0.5) * 1.2
            y = 0.35 + fbm(seed, k, 4, seed, 1) * 0.6
            nugget(m.body, (nx * 1.12 + (t if nz else 0), y, nz * 1.12 + (t if nx else 0)), 0.24, seed + 70 + k, zone, 0.9, 6)


# ---------------------------------------------------------------------------------------------- plain rock
for name, seed in (('space/rock_a', 3), ('space/rock_b', 11)):
    m = Model(name, density=24, notes='asteroid rock, craggy sides')
    fs, V = rock_block(m.body, seed, 'regolith', 'rockface', True)
    veins(m, fs, 'rockdark', seed, 0.6)
    boulders(m, seed, True, 'rockface', 2, V)
    for (x, y, z), nrm in scatter(seed, 6, True, V):
        nugget(m.body, (x, y, z), 0.08 + 0.06 * fbm(x, y, z, seed, 2), seed + int(x * 10), 'regolith', 0.8)
    m.export()

m = Model('space/rock_top', density=20, notes='asteroid rock, interior tile (top and a skirt)')
fs, V = rock_block(m.body, 7, 'regolith', 'rockface', False)
veins(m, fs, 'rockdark', 7, 0.6)
boulders(m, 7, False, 'rockface', 2, V)
m.export()


# ---------------------------------------------------------------------------------------------- metal ore
def ore(name, full, seed):
    m = Model(name, density=24, notes='metal ore: copper/iron nodules in rust-stained rock')
    fs, V = rock_block(m.body, seed, 'regolith', 'rockface', full)
    veins(m, fs, 'ore_rust', seed, 0.57, 1.6)
    boulders(m, seed, full, 'rockface', 1, V)
    for k, ((x, y, z), nrm) in enumerate(scatter(seed, 12 if full else 8, full, V)):
        r = 0.12 + 0.1 * fbm(x, z, y, seed + k, 3)
        zone = 'ore_metal' if k % 3 == 0 else 'ore_iron'
        nugget(m.body, (x - nrm[0] * r * 0.3, y - nrm[1] * r * 0.35, z - nrm[2] * r * 0.3), r, seed + k, zone, 0.7, 6)
        if k % 2 == 0:
            nugget(m.body, (x + 0.16, y - 0.02, z - 0.1), r * 0.6, seed + k + 50, 'ore_iron', 0.7, 5)
    m.export()


ore('space/ore', True, 21)
ore('space/ore_top', False, 23)


# ---------------------------------------------------------------------------------------------- water ice
def ice(name, full, seed):
    m = Model(name, density=24, notes='water ice: frosted mass with crystals and deep-blue veins')
    fs, V = rock_block(m.body, seed, 'frost', 'ice', full, relief=0.4)
    veins(m, fs, 'ice_deep', seed, 0.58, 1.5)
    boulders(m, seed, full, 'ice', 1, V)
    for k, ((x, y, z), nrm) in enumerate(scatter(seed, 10 if full else 7, full, V)):
        r = 0.07 + 0.06 * fbm(x, z, y, seed + k, 3)
        h = 0.25 + 0.4 * fbm(z, x, y, seed + k, 2)
        if nrm[1] > 0.5:
            crystal(m.body, (x, y - 0.18, z), r, h, 0.2 + 0.5 * fbm(x, 0, z, seed, 4), k * 1.3, 'ice_deep' if k % 2 else 'ice')
            crystal(m.body, (x + 0.12, y - 0.18, z + 0.06), r * 0.7, h * 0.65, 0.7, k * 1.3 + 2, 'ice')
            if k % 3 == 0:
                crystal(m.body, (x - 0.1, y - 0.18, z - 0.08), r * 0.6, h * 0.5, 0.9, k * 1.3 + 4, 'ice_deep')
        else:
            crystal(m.body, (x - nrm[0] * 0.1, y, z - nrm[2] * 0.1), r, h * 0.8, 1.2, math.atan2(-nrm[2], nrm[0]), 'ice_deep')
    m.export()


ice('space/ice', True, 31)
ice('space/ice_top', False, 33)


# ---------------------------------------------------------------------------------------------- carbon
def carbon(name, full, seed):
    m = Model(name, density=24, notes='carbon: black strata with glassy anthracite lumps')
    fs, V = rock_block(m.body, seed, 'rockdark', 'carbon', full)
    veins(m, fs, 'coal_shine', seed, 0.6, 1.4)
    boulders(m, seed, full, 'carbon', 1, V)
    for k, ((x, y, z), nrm) in enumerate(scatter(seed, 11 if full else 7, full, V)):
        r = 0.11 + 0.09 * fbm(x, z, y, seed + k, 3)
        nugget(m.body, (x - nrm[0] * r * 0.3, y - nrm[1] * r * 0.4, z - nrm[2] * r * 0.3), r, seed + k, 'coal_shine', 0.6, 4)
    m.export()


carbon('space/carbon', True, 41)
carbon('space/carbon_top', False, 43)

# ---------------------------------------------------------------------------------------------- the outer crust
m = Model('space/crust', density=20, notes='the dark outer crust: pitted, dusted, unminable')
fs, V = rock_block(m.body, 51, 'rockdark', 'rockdark', True, relief=0.6, amp=0.34)
veins(m, fs, 'regolith', 51, 0.6)
boulders(m, 51, True, 'rockdark', 3, V)
m.export()


# ---------------------------------------------------------------------------------------------- dug floors
def floor_dug(name, seed):
    m = Model(name, density=20, ground=False, notes='a dug tunnel floor tile (no ground AO: it blotched the tiles dark)')
    b = m.body
    n = 4
    h = TILE / 2 + 0.03
    verts, faces, zones = [], [], []
    for j in range(n + 1):
        for i in range(n + 1):
            x, z = -h + 2 * h * i / n, -h + 2 * h * j / n
            edge = i in (0, n) or j in (0, n)
            y = 0.0 if edge else (fbm(x + seed, 0, z - seed, seed, 1.4) - 0.5) * 0.08
            verts.append((x, y, z))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            # two planar triangles, not a warped quad: the exporter's hidden-face test rays out of a warped quad's
            # averaged plane, hits the quad itself and drops it (a hole to space in the floor)
            faces.append((a, a + n + 1, a + n + 2))
            faces.append((a, a + n + 2, a + 1))
            zones += ['dugfloor', 'dugfloor']
    # a thin skirt down so the slab has an edge
    base = len(verts)
    loop = [(i, 0) for i in range(n)] + [(n, j) for j in range(n)] + [(i, n) for i in range(n, 0, -1)] + [(0, j) for j in range(n, 0, -1)]
    for (i, j) in loop:
        x, y, z = verts[j * (n + 1) + i]
        verts.append((x, -0.12, z))
    L = len(loop)
    for k in range(L):
        i0, j0 = loop[k]
        i1, j1 = loop[(k + 1) % L]
        faces.append((j0 * (n + 1) + i0, base + k, base + (k + 1) % L, j1 * (n + 1) + i1))
        zones.append('dugfloor')
    # the underside closes the slab: an open sheet lets the pipeline's normal recalc flip single quads (holes from above)
    faces.append(tuple(base + k for k in range(L)))
    zones.append('rockdark')
    b.mesh(verts, faces, 'dugfloor', zones=zones)
    # pebbles and chips, a drill scar (a shallow groove of chips) and a footprint-worn path line
    for k in range(9):
        a, c = fbm(k * 2.3, seed, 0, seed + k, 1), fbm(seed, k * 1.9, 0, seed + 2 * k, 1)
        x, z = (a - 0.5) * 1.7, (c - 0.5) * 1.7
        nugget(b, (x, 0.02, z), 0.03 + 0.04 * ((k * 7) % 5) / 5, seed + k, 'rockface' if k % 3 else 'regolith', 0.6, 4)
    for k in range(5):
        x = -0.6 + k * 0.08
        b.box((0.05, 0.02, 0.3), at=(x, 0.0, 0.5 - k * 0.06), rot=(0, 0.4, 0), zone='rockface')
    m.export()


floor_dug('space/floor_dug_a', 61)
floor_dug('space/floor_dug_b', 67)

# ---------------------------------------------------------------------------------------------- room deck
m = Model('space/floor_deck', density=24, notes='a room deck tile: frame, tread plates, a grate over the cable tray')
b = m.body
H = 0.08
# the perimeter frame and a centre spine (square tube), sitting on the floor
c = TILE / 2 - 0.03
# a base sheet under everything: the gaps between plates show steel, never the void under the tile
b.box((TILE, 0.02, TILE), at=(0, 0.0, 0), zone='steel_dark')
b.frame([(-c, H / 2, -c), (c, H / 2, -c), (c, H / 2, c), (-c, H / 2, c)], s=H, zone='paint_dark', up=(0, 1, 0))
b.square_tube((-c, H / 2, 0), (c, H / 2, 0), s=H, zone='paint_dark')
# two tread plates and a grate strip over a cable tray (cables visible under the grate)
for sz in (-1, 1):
    pl = b.box((TILE - 0.12, 0.014, 0.66), at=(0, H + 0.007, sz * 0.55), zone='tread', bevel=0.003)
    b.bolts([(x, H + 0.015, sz * 0.55 + o) for x in (-0.88, -0.3, 0.3, 0.88) for o in (-0.29, 0.29)], (0, 1, 0), 0.016)
b.box((TILE - 0.12, 0.05, 0.3), at=(0, 0.02, 0), zone='steel_dark')
for k, zc in enumerate(('cable_red', 'cable_blue', 'cable_yellow')):
    b.tube([(-0.95, 0.055, -0.07 + k * 0.07), (0.95, 0.055, -0.07 + k * 0.07)], 0.018, zc, 5)
b.box((TILE - 0.12, 0.012, 0.32), at=(0, H + 0.006, 0), zone='grate')
m.decal('band', at=(0, H + 0.016, 0.9), normal=(0, 1, 0), up=(0, 0, -1), size=(1.6, 0.05), fg=0xbc913a)
m.export()

# ---------------------------------------------------------------------------------------------- tunnel lamp post
m = Model('space/lamp_post', density=32, notes='tunnel lamp: post, caged lamp head (glow), conduit, junction box')
b = m.body
b.box((0.28, 0.02, 0.28), at=(0, 0.01, 0), zone='steel_dark', bevel=0.004)
b.bolts([(sx * 0.1, 0.02, sz * 0.1) for sx in (-1, 1) for sz in (-1, 1)], (0, 1, 0), 0.018)
b.ibeam((0, 0.02, 0), (0, 1.95, 0), w=0.09, h=0.11, zone='paint_yellow', up=(0, 0, 1))
# gussets
for s in (-1, 1):
    b.prism([(0, 0), (0.1, 0), (0, 0.16)], 0.01, at=(s * 0.05, 0.02, 0), rot=(0, 0 if s > 0 else PI, 0), zone='paint_yellow')
# the lamp arm and the caged head, pointing forward and down
b.square_tube((0, 1.9, 0.0), (0, 1.9, 0.42), s=0.05, zone='paint_dark')
with b.at((0, 1.84, 0.46), (-0.5, 0, 0)):
    b.box((0.26, 0.07, 0.16), at=(0, 0.04, 0), zone='paint_dark', bevel=0.01)
    b.box((0.22, 0.02, 0.12), at=(0, 0.0, 0), zone='glow_warm')
    for k in range(4):
        b.box((0.008, 0.03, 0.16), at=(-0.09 + k * 0.06, -0.02, 0), zone='steel_dark')
    b.grille(0.18, 0.05, (0, 0.085, 0), rot=(-PI / 2, 0, 0), slats=4)
# conduit up the post into a junction box, a cable dropping off to the floor
b.tube([(0.07, 0.02, 0.06), (0.07, 1.1, 0.06)], 0.014, 'steel', 6)
b.box((0.12, 0.16, 0.08), at=(0.07, 1.18, 0.07), zone='paint_grey', bevel=0.006)
b.led((0.07, 1.22, 0.115), 0.014, 'green')
b.cable((0.07, 1.1, 0.06), (0.4, 0.01, 0.2), 0.012, 0.2)
m.decal('hazard', at=(0, 0.35, 0.058), normal=(0, 0, 1), size=(0.08, 0.3))
m.export()

# ---------------------------------------------------------------------------------------------- bulkhead door
m = Model('space/door', density=28, notes='bulkhead door: posts, lintel with beacon, sliding leaf node')
b = m.body
W, DH = 1.6, 2.1
for s in (-1, 1):
    b.channel((s * (W / 2 + 0.1), 0, 0), (s * (W / 2 + 0.1), DH + 0.2, 0), w=0.2, h=0.24, zone='hull_slate', up=(0, 0, 1))
    b.box((0.36, 0.06, 0.36), at=(s * (W / 2 + 0.1), 0.03, 0), zone='steel_dark', bevel=0.006)
    b.bolts([(s * (W / 2 + 0.1) + o, 0.065, q) for o in (-0.12, 0.12) for q in (-0.12, 0.12)], (0, 1, 0), 0.02)
b.box((W + 0.6, 0.26, 0.3), at=(0, DH + 0.3, 0), zone='hull_slate', bevel=0.02)
b.box((W + 0.2, 0.08, 0.32), at=(0, DH + 0.14, 0), zone='steel_dark', bevel=0.008)
m.decal('hazard', at=(0, DH + 0.3, 0.152), normal=(0, 0, 1), size=(W + 0.5, 0.14))
# beacon on the lintel
b.cyl(0.07, 0.04, at=(0.55, DH + 0.45, 0), zone='steel_dark', sides=8)
b.lathe([(0.055, 0), (0.055, 0.08), (0.03, 0.12), (0, 0.13)], at=(0.55, DH + 0.47, 0), zone='glow_amber', sides=8)
for k in range(3):
    b.box((0.006, 0.12, 0.12), at=(0.55, DH + 0.53, 0), rot=(0, k * PI / 3, 0), zone='steel_dark')
# the sliding leaf (its own node): a panel with a window, hazard edges, a handle
lf = m.part('leaf', pivot=(0, 0, 0))
leaf = lf.box((W, DH, 0.08), at=(0, DH / 2, 0), zone='hull_white', bevel=0.012)
lf.box((0.5, 0.36, 0.09), at=(0, DH * 0.68, 0), zone='steel_dark', bevel=0.01)
lf.box((0.4, 0.26, 0.1), at=(0, DH * 0.68, 0), zone='glass_dark')
lf.handle((0.55, 0.95, 0.04), (0.55, 1.25, 0.04), 0.014, 0.05)
m.decal('hazard', at=(0, 0.12, 0.042), normal=(0, 0, 1), size=(W - 0.05, 0.16))
m.decal('text', at=(-0.2, 0.62, 0.042), normal=(0, 0, 1), size=(0.9, 0.18), text='LOCK', fg=0x3d4346)
# keypad on the right post
control_box(m, b, (W / 2 + 0.24, 1.2, 0.08), (0, 0, 0), 0.14, 0.22, 0.06, None, ('green', 'red'))
m.export()
