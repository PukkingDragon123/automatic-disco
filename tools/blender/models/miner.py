"""The tier-1 miner (factory building 'miner1', 2 x 2 cells): a drill derrick on a tracked crawler. Two crawler tracks
(road wheels, sprocket, idler, a track frame), a checker-plate deck, four raked lattice legs of square tube with
ring girders and X bracing, the motor head (a panelled housing, cooling fins, the motor with its drive belt guard,
a nameplate), a railed service platform reached by a ladder, the hose loop to the swivel, and the auger as its own
node 'part0' (spun about +Y by the game). Anchors: 'out' (chute); node 'lamp' (status lens).
"""
import math

from lib import Model, PI, TAU
from _factory import pad, chute, status_lamp

MODELS = ['miner1']
H = 2.4                                    # tier 1 head centre height (src/factory/models.ts: 2.1 + tier * 0.3)
m = Model('miner1', density=32, max_atlas=512, notes='factory miner tier 1: crawler, derrick, head; part0 = auger (spin y about x=z=0)')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_yellow', 'paint_yellow': 'enamel_orange'})
pad(b, 2, 2)
Y0 = 0.18

# ---- crawler tracks: the track loop (a stadium sweep of tread), side frames, road wheels, sprocket and idler
for s in (-1, 1):
    x = s * 0.68
    L, R, yc = 1.86, 0.15, Y0 + 0.17
    loop = []
    for k in range(7):
        a = PI / 2 + PI * k / 6
        loop.append((x, yc + math.sin(a) * R, -L / 2 + R + math.cos(a) * R))
    for k in range(7):
        a = -PI / 2 + PI * k / 6
        loop.append((x, yc + math.sin(a) * R, L / 2 - R + math.cos(a) * R))
    b.sweep([(-0.17, -0.012), (0.17, -0.012), (0.17, 0.012), (-0.17, 0.012)], loop[::-1], zone='tread', closed_path=True, caps=False, up=(1, 0, 0))
    # track frame (side plates) with lightening holes painted dark, bolted
    for side in (-1, 1):
        fr = b.box((0.02, 0.2, L - 0.34), at=(x + side * 0.12, yc, 0), zone='paint_olive', bevel=0.004)
    for k in range(5):
        z = -0.6 + k * 0.3
        b.cyl(0.085, 0.3, at=(x, yc - 0.03, z), rot=(0, 0, PI / 2), zone='steel_dark', sides=10)
        b.cyl(0.04, 0.32, at=(x, yc - 0.03, z), rot=(0, 0, PI / 2), zone='steel', sides=8)
    for z, r in ((-L / 2 + R, 0.13), (L / 2 - R, 0.12)):
        b.cyl(r, 0.26, at=(x, yc, z), rot=(0, 0, PI / 2), zone='steel_dark', sides=12)
        b.cyl(0.05, 0.36, at=(x, yc, z), rot=(0, 0, PI / 2), zone='steel', sides=8)
    # mudguard over the track
    b.box((0.38, 0.03, L - 0.1), at=(x, yc + R + 0.06, 0), zone='paint_olive', bevel=0.008)

# ---- deck: a checker-plate box on cross members, the drill well in the middle
DY = Y0 + 0.43
deck = b.box((1.22, 0.12, 1.62), at=(0, DY, 0), zone='paint_olive', bevel=0.012, zones={'py': 'tread'})
for z in (-0.6, 0, 0.6):
    b.ibeam((-0.6, DY - 0.1, z), (0.6, DY - 0.1, z), 0.08, 0.08, zone='paint_dark')
b.cyl(0.2, 0.06, at=(0, DY + 0.09, 0), zone='steel_dark', sides=12)
b.cyl(0.13, 0.1, at=(0, DY + 0.12, 0), zone='rust', sides=12)
m.decal('hazard', at=(0, DY + 0.061, 0.72), normal=(0, 1, 0), up=(0, 0, -1), size=(1.1, 0.12))

# ---- derrick: four raked legs (square tube), ring girders, X bracing on every face, gusset plates at the feet
top = H - 0.3
r0, r1 = 0.56, 0.4
legs = [(sx, sz) for sx in (-1, 1) for sz in (-1, 1)]
for sx, sz in legs:
    b.square_tube((sx * r0, DY + 0.06, sz * r0), (sx * r1, top, sz * r1), 0.07, zone='paint_dark', up=(0, 0, 1))
    b.box((0.16, 0.012, 0.16), at=(sx * r0, DY + 0.066, sz * r0), zone='steel_dark')
    b.bolts([(sx * r0 + dx, DY + 0.072, sz * r0 + dz) for dx, dz in ((0.05, 0.05), (-0.05, 0.05), (0.05, -0.05), (-0.05, -0.05))], (0, 1, 0), 0.014)


def rr(y):
    return r0 + (r1 - r0) * (y - DY) / (top - DY)


rings = [DY + 0.62, top - 0.06]
for y in rings:
    r = rr(y)
    b.frame([(-r, y, -r), (r, y, -r), (r, y, r), (-r, y, r)], s=0.045, zone='paint_dark', up=(0, 1, 0))
for ya, yb in ((DY + 0.08, rings[0]), (rings[0], rings[1])):
    ra, rb = rr(ya), rr(yb)
    for (ax, az), (bx, bz) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        b.tube([(ax * ra, ya, az * ra), (bx * rb, yb, bz * rb)], 0.014, zone='steel_dark', sides=5)
        b.tube([(bx * ra, ya, bz * ra), (ax * rb, yb, az * rb)], 0.014, zone='steel_dark', sides=5)
# the swivel and bearing housing the auger turns in, at the derrick top
b.box((0.5, 0.1, 0.5), at=(0, top + 0.02, 0), zone='paint_dark', bevel=0.012)

# ---- motor head: a panelled housing, cap plate, base skirt, fins on the right, nameplate on the front
hy = H
head = b.box((1.0, 0.56, 1.0), at=(0, hy, 0), zone='paint_olive', bevel=0.02)
for n in ((0, 0, -1), (-1, 0, 0)):
    for f in b.side(head, n):
        b.inset(b.grid_split([f], 2, 1), 0.04, -0.01)
b.box((1.07, 0.05, 1.07), at=(0, hy + 0.305, 0), zone='paint_dark', bevel=0.012)
b.box((1.05, 0.06, 1.05), at=(0, hy - 0.29, 0), zone='paint_dark', bevel=0.01)
for k in range(6):
    b.box((0.05, 0.022, 0.8), at=(0.525, hy - 0.15 + k * 0.065, 0), zone='alu')
b.box((0.76, 0.26, 0.012), at=(0, hy + 0.02, 0.506), zone='steel', bevel=0.003)
m.decal('text', at=(0, hy + 0.06, 0.513), size=(0.74, 0.19), text='MINER', fg=0x1e232c)
m.decal('hazard', at=(0, hy - 0.06, 0.513), size=(0.58, 0.05))
b.bolts([(sx * 0.35, hy + y, 0.513) for sx in (-1, 1) for y in (0.12, -0.08)], (0, 0, 1), 0.012)
b.cyl(0.05, 0.03, at=(0.4, hy + 0.21, 0.51), rot=(PI / 2, 0, 0), zone='steel', sides=10)
m.decal('gauge', at=(0.4, hy + 0.21, 0.526), size=(0.09, 0.09))
b.led((-0.38, hy + 0.17, 0.5), 0.024, 'green')
b.led((-0.3, hy + 0.17, 0.5), 0.024, 'amber')
# the motor on the roof: a finned drum along z, end bells, the belt guard beside it, a junction box
my = hy + 0.33 + 0.19
b.lathe([(0, -0.17), (0.15, -0.17), (0.17, -0.15)] + [p for k in range(6) for p in ((0.17, -0.12 + k * 0.05), (0.2, -0.11 + k * 0.05), (0.2, -0.09 + k * 0.05), (0.17, -0.08 + k * 0.05)) if k % 2 == 0] +
        [(0.17, 0.17), (0.12, 0.2), (0, 0.2)], at=(0.12, my, 0.05), rot=(PI / 2, 0, 0), zone='paint_olive', sides=10)
for z in (-0.12, 0.2):
    b.box((0.32, 0.05, 0.06), at=(0.12, hy + 0.355, z), zone='steel_dark', bevel=0.006)
b.box((0.2, 0.3, 0.5), at=(-0.3, my, 0.05), zone='paint_yellow', bevel=0.015)
b.grille(0.3, 0.16, at=(-0.401, my, 0.05), rot=(0, -PI / 2, 0))
b.box((0.16, 0.14, 0.1), at=(0.12, my + 0.08, -0.2), zone='paint_dark', bevel=0.01)
b.hose([(0.12, my + 0.08, -0.25), (0.12, my + 0.05, -0.4), (0.3, hy + 0.2, -0.51)], 0.018, zone='cable_black')

# ---- service platform at the back, its handrail, and the ladder up from the deck
py = hy - 0.36
b.box((1.1, 0.03, 0.28), at=(0, py, -0.64), zone='grate')
b.channel((-0.55, py - 0.04, -0.78), (0.55, py - 0.04, -0.78), 0.04, 0.07, zone='paint_dark')
for x in (-0.52, 0, 0.52):
    b.tube([(x, py, -0.76), (x, py + 0.46, -0.76)], 0.014, zone='paint_yellow', sides=6)
b.tube([(-0.52, py + 0.46, -0.76), (0.52, py + 0.46, -0.76)], 0.016, zone='paint_yellow', sides=6)
b.tube([(-0.52, py + 0.24, -0.76), (0.52, py + 0.24, -0.76)], 0.012, zone='paint_yellow', sides=6)
lx, lz = 0.36, -0.79
for s in (-1, 1):
    b.tube([(lx + s * 0.16, DY + 0.06, lz), (lx + s * 0.16, py + 0.5, lz)], 0.016, zone='steel', sides=6)
for k in range(int((py - DY) / 0.27)):
    b.tube([(lx - 0.16, DY + 0.25 + k * 0.27, lz), (lx + 0.16, DY + 0.25 + k * 0.27, lz)], 0.011, zone='steel', sides=5)

# ---- the hose loop from the head down to the swivel collar, and the gearbox on the derrick top
b.hose([(0.36, hy - 0.3, 0.36), (0.45, hy - 0.8, 0.45), (0.32, DY + 0.55, 0.3), (0.14, DY + 0.35, 0.14)], 0.032, zone='rubber')
b.cyl(0.05, 0.06, at=(0.36, hy - 0.3, 0.36), zone='steel', sides=8)
b.cyl(0.05, 0.06, at=(0.14, DY + 0.32, 0.14), zone='steel', sides=8)

# ---- output: a chute off the crawler's front with a bin under it
chute(m, b, 0.45, 0.7, 2)
b.box((0.3, 0.2, 0.3), at=(0.45, 0.62, 0.5), zone='paint_dark', bevel=0.015)
status_lamp(m, b, (-0.42, H + 0.48, 0.42), post=0.1)

# ---- the auger (part0): shaft, helical flights, the bit with carbide teeth, a drive coupling at the top
drill = m.part('part0', pivot=(0, 0, 0))
drill.cyl(0.06, H - 0.32, at=(0, (H - 0.32) / 2 + 0.24, 0), zone='steel', sides=8)
turns, y0, y1 = 6.0, 0.4, top - 0.12
N = int(turns * 8)
verts, faces = [], []
for k in range(N + 1):
    a = TAU * turns * k / N
    y = y0 + (y1 - y0) * k / N
    for r, dy in ((0.06, 0.0), (0.15, 0.0), (0.15, 0.022), (0.06, 0.022)):
        verts.append((math.cos(a) * r, y + dy, -math.sin(a) * r))
for k in range(N):
    for j in range(4):
        j2 = (j + 1) % 4
        faces.append((k * 4 + j, k * 4 + j2, (k + 1) * 4 + j2, (k + 1) * 4 + j))
drill.mesh(verts, faces, 'steel')
drill.lathe([(0, 0.18), (0.03, 0.18), (0.16, 0.32), (0.16, 0.36), (0.07, 0.4), (0, 0.4)], zone='rust', sides=6)
for k in range(3):
    a = k * TAU / 3
    drill.box((0.05, 0.06, 0.05), at=(math.cos(a) * 0.12, 0.24, math.sin(a) * 0.12), rot=(0, -a, 0.4), zone='brass')
drill.cyl(0.1, 0.12, at=(0, top - 0.06, 0), zone='steel_dark', sides=8)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.pad_dress(m, b, 2, 2, number='M1', ext=[(0.82, -0.82), (-0.82, -0.82), (0.82, 0.82), (-0.82, 0.82), (0.0, -0.85)])
D.jbox(m, b, D.hit(m, (-3, 2.36, -0.2), D.LEFT), zone='enamel_blue', size=(0.2, 0.26, 0.08))
D.lamps(m, b, D.hit(m, (-3, 2.42, 0.25), D.LEFT), ('green', 'amber', 'red'), up=(0, 1, 0))
D.stencil(m, D.hit(m, (0.0, 2.3, -3), D.BACK), 'M-01', (0.6, 0.2), fg=0x1e232c)
m.export()
