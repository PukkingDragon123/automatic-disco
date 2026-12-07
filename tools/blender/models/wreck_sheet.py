"""The pod's sheet-metal wreckage worth stripping (V9 2.1 salvage, src/models/debris.ts): the pieces of skin the pod
shed on the way in, crumpled where they hit, each lying as it came to rest (origin at the ground under its middle,
+Z its front, the sheet's length along X). wreck.py has the machined pieces; these are the plates:
  wreck_shield     a HEAT-SHIELD SEGMENT: the charred ablative tile bonded to its steel carrier plate, the carrier
                   crumpled with the tile, its torn bonding flange bent up at the back, the four hold-down bolts and
                   the segment's stencil (yields 1 iron plate)
  wreck_shield_b   the same segment from another ring of the shield: a corner of the tile spalled off down to the
                   carrier, a bent bolt tab, another dent (yields 1 iron plate)
  wreck_panel      a HULL PANEL: the white skin crumpled and torn at one corner, two hat-section stringers riveted
                   under it standing proud where the skin peeled, the frame doubler at its end, rivet rows and the
                   pod's CP-07 stencil (yields 2 iron plate)
  wreck_panel_band the same panel from the orange band round the pod's waist (yields 2 iron plate)
No nodes or anchors: each is one static prop.
"""
import math

from lib import Model, PI

MODELS = ['wreck_shield', 'wreck_shield_b', 'wreck_panel', 'wreck_panel_band']


def hsh(seed, a, b=0.0, c=0.0):
    k = math.sin(seed * 4.123 + a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
    return k - math.floor(k)


class Sheet:
    """a plate w (x) by d (z), t thick: bent about its length, dented by noise, one corner torn and pulled in.
    y(x, z) and surf(x, z) are heights at a point in the model's own frame (bolts, decals and stringers follow them)"""

    def __init__(self, w, d, t, seed, bend, dent=0.035, tear=True, lift=0.0):
        self.w, self.d, self.t, self.seed, self.bend, self.dent, self.tear, self.lift = w, d, t, seed, bend, dent, tear, lift

    def y(self, x, z):
        # smooth dents (continuous, so plates built on different grids stack without poking through each other)
        s = self.seed
        # (gentle enough that neighbouring faces stay under the 33 degree hard edge: paint wears at creases, not everywhere)
        dent = math.sin(x * 9 + s) * math.sin(z * 7 + 2 * s) + 0.35 * math.sin(x * 15 + z * 4 + 3 * s)
        return self.lift + math.sin(x * 2.6 + s) * self.bend + abs(z) * self.bend + dent * self.dent * 0.5

    def x(self, x, z):
        w, d = self.w, self.d
        if self.tear and x > w * 0.3 and z > d * 0.2:
            return x - (x - w * 0.3) * 0.55 * hsh(self.seed, 3) * min(1.0, (z - d * 0.2) / (d * 0.3))
        return x

    def surf(self, x, z):
        return self.y(x, z) + self.t / 2

    def build(self, part, zone, under=None, edge=None, nu=8, nv=6, at=(0.0, 0.0, 0.0)):
        """the plate's mesh: top, underside (zone `under`), the four edges (zone `edge`)"""
        w, d, t = self.w, self.d, self.t
        ox, oy, oz = at
        V, F, Z = [], [], []
        for side in (1, -1):
            for j in range(nv + 1):
                for i in range(nu + 1):
                    x, z = -w / 2 + w * i / nu, -d / 2 + d * j / nv
                    # the height is taken where the vertex lands (after the tear, at the sheet's offset), so sheets
                    # stacked with the same seed follow one surface and never cut through each other
                    X = ox + self.x(x, z)
                    V.append((X, oy + self.y(X, oz + z) + side * t / 2, oz + z))
        n = (nu + 1) * (nv + 1)
        idx = lambda i, j, s=0: s * n + j * (nu + 1) + i  # noqa: E731
        for j in range(nv):
            for i in range(nu):
                F.append((idx(i, j), idx(i, j + 1), idx(i + 1, j + 1), idx(i + 1, j)))
                Z.append(zone)
                F.append((idx(i, j, 1), idx(i + 1, j, 1), idx(i + 1, j + 1, 1), idx(i, j + 1, 1)))
                Z.append(under or zone)
        e = edge or zone
        for i in range(nu):  # front and back edges
            F.append((idx(i, nv), idx(i, nv, 1), idx(i + 1, nv, 1), idx(i + 1, nv))); Z.append(e)
            F.append((idx(i + 1, 0), idx(i + 1, 0, 1), idx(i, 0, 1), idx(i, 0))); Z.append(e)
        for j in range(nv):  # left and right edges
            F.append((idx(0, j + 1), idx(0, j + 1, 1), idx(0, j, 1), idx(0, j))); Z.append(e)
            F.append((idx(nu, j), idx(nu, j, 1), idx(nu, j + 1, 1), idx(nu, j + 1))); Z.append(e)
        part.mesh(V, F, zone, zones=Z)


# ==================================================================== heat-shield segments
def shield(name, seed, spalled):
    m = Model(name, density=32, notes='salvage: a heat-shield segment (1 iron_plate)')
    b = m.body
    W, D = 0.84, 0.6
    car = Sheet(W, D, 0.022, seed, 0.05, dent=0.03, lift=0.06)
    car.build(b, 'iron', under='rust', edge='steel_dark', nu=12, nv=8)
    # the ablative tile bonded on top: thicker, charred, its edges chipped; a spalled corner shows the carrier
    tw, td = W * 0.9, D * 0.86
    tile = Sheet(tw, td, 0.05, seed, 0.05, dent=0.03, tear=not spalled, lift=0.06 + 0.011 + 0.025 + 0.004)
    tile.build(b, 'composite', under='epoxy', edge='epoxy', nu=11, nv=8, at=(-W * 0.03, 0, 0))
    if spalled:
        # the corner where the tile broke away: crumbs of char on the bare carrier
        for k in range(5):
            x, z = W * 0.32 + hsh(seed, k, 1) * 0.08, -D * 0.3 + hsh(seed, k, 2) * 0.12
            b.box((0.03 + hsh(seed, k, 3) * 0.025, 0.018, 0.025 + hsh(seed, k, 4) * 0.02), at=(x, car.surf(x, z) + 0.008, z),
                  rot=(0, hsh(seed, k, 5) * 3, 0.2), zone='epoxy')
    # the torn bonding flange along the back, bent up where it was ripped off its neighbour
    fl = Sheet(W * 0.7, 0.07, 0.014, seed + 5, 0.01, dent=0.01, tear=False)
    with b.at((-0.06, car.y(0, D * 0.5), D * 0.5 - 0.005), (-0.55, 0, 0)):
        fl.build(b, 'iron', under='rust', edge='steel_dark', nu=6, nv=1, at=(0, 0, 0.035))
    # hold-down bolts through tile and carrier (the spalled one keeps a bent tab)
    for k, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (0.6, 1))):
        x, z = sx * W * 0.37, sz * D * 0.33
        y = tile.surf(x, z)
        b.cyl(0.024, 0.02, at=(x, y + 0.006, z), zone='steel_dark', sides=6)
        b.cyl(0.032, 0.006, at=(x, y - 0.002, z), zone='steel', sides=8)
    if spalled:
        b.box((0.09, 0.008, 0.05), at=(-W * 0.46, car.surf(-W * 0.42, 0) + 0.02, 0.05), rot=(0, 0.3, 0.5), zone='iron')
        b.cyl(0.012, 0.03, at=(-W * 0.47, car.surf(-W * 0.42, 0) + 0.04, 0.05), zone='steel_dark', sides=6)
    # the segment's stencil and the scorch line on the carrier's exposed edge
    m.decal('stencil', at=(-0.12, tile.surf(-0.12, 0.0) + 0.02, 0.0), normal=(0, 1, 0), size=(0.42, 0.17), text='T' + ('14' if spalled else '07'),
            fg=0xd8d0b8, worn=0.6)
    m.decal('band', at=(0, car.surf(0, -D * 0.48) - 0.004, -D * 0.5 - 0.002), size=(W * 0.8, 0.02), fg=0x3a2a22)
    m.export()


shield('wreck_shield', 3.0, False)
shield('wreck_shield_b', 7.0, True)


# ==================================================================== hull panels
def panel(name, seed, banded):
    m = Model(name, density=32, notes='salvage: a crumpled hull panel (2 iron_plate)')
    b = m.body
    W, D = 1.25, 0.85
    skin = Sheet(W, D, 0.03, seed, 0.12, dent=0.04, lift=0.12)
    skin.build(b, 'paint_white', under='steel_dark', edge='steel', nu=14, nv=10)
    if banded:
        # the orange band round the pod's waist: a thicker painted doubler strip on the skin
        band = Sheet(W * 0.98, 0.18, 0.012, seed, 0.12, dent=0.04, tear=False, lift=0.12 + 0.015 + 0.006 + 0.005)
        band.build(b, 'paint_orange', edge='paint_orange', nu=14, nv=2, at=(0, 0, -0.14))
    # two hat-section stringers under the skin, bent with it; where the skin tore they stand proud
    for z in (-0.26, 0.24):
        # the hat's crown hangs under the skin, its two flanges riveted to it
        st = Sheet(W * 0.94, 0.06, 0.05, seed, 0.12, dent=0.04, tear=False, lift=0.12 - 0.015 - 0.045 - 0.006)
        st.build(b, 'paint_dark', nu=13, nv=1, at=(-0.02, 0, z))
        for dz in (-0.045, 0.045):
            fl = Sheet(W * 0.94, 0.03, 0.008, seed, 0.12, dent=0.04, tear=False, lift=0.12 - 0.015 - 0.004 - 0.004)
            fl.build(b, 'paint_dark', nu=13, nv=1, at=(-0.02, 0, z + dz))
        m.rivet_line((-W * 0.44, skin.surf(-W * 0.44, z) + 0.004, z), (W * 0.26, skin.surf(W * 0.26, z) + 0.004, z), 0.06)
    # the frame doubler at the panel's end: a channel torn off the pod's ring frame, still riveted on
    b.channel((-W * 0.47, skin.y(-W * 0.47, -D * 0.44) - 0.02, -D * 0.44), (-W * 0.47, skin.y(-W * 0.47, D * 0.44) - 0.02, D * 0.44),
              w=0.06, h=0.07, t=0.008, zone='steel_dark', up=(1, 0, 0))
    m.rivet_line((-W * 0.44, skin.surf(-W * 0.44, -D * 0.4) + 0.004, -D * 0.4), (-W * 0.44, skin.surf(-W * 0.44, D * 0.4) + 0.004, D * 0.4), 0.07)
    # the torn corner: the skin's ripped edge curls up and a stringer end sticks out bare
    cx, cz = W * 0.42, D * 0.38
    b.box((0.16, 0.012, 0.05), at=(cx - 0.05, skin.surf(cx - 0.1, cz) + 0.03, cz - 0.03), rot=(0.5, 0.4, 0.35), zone='paint_white')
    b.box((0.12, 0.05, 0.05), at=(W * 0.46, skin.y(W * 0.42, 0.24) - 0.02, 0.24), rot=(0, 0, -0.25), zone='paint_dark')
    # stencils: the pod's number on the skin (and the band's hazard chevrons on the banded panel)
    if banded:
        m.decal('hazard', at=(W * 0.28, skin.surf(W * 0.28, -0.14) + 0.04, -0.14), normal=(0, 1, 0), size=(0.22, 0.12))
        m.decal('stencil', at=(-0.18, skin.surf(-0.18, 0.12) + 0.03, 0.12), normal=(0, 1, 0), size=(0.52, 0.18), text='CP07', fg=0x2a2a28, worn=0.5)
    else:
        m.decal('stencil', at=(-0.12, skin.surf(-0.12, 0.0) + 0.03, 0.0), normal=(0, 1, 0), size=(0.5, 0.18), text='CP07', fg=0x2a2a28, worn=0.5)
        m.decal('warn', at=(W * 0.3, skin.surf(W * 0.3, -0.22) + 0.03, -0.22), normal=(0, 1, 0), size=(0.1, 0.1))
    m.export()


panel('wreck_panel', 11.0, False)
panel('wreck_panel_band', 17.0, True)
