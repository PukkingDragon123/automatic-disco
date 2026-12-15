"""The smelter (factory building 'smelter', 2 x 2 cells): a firebrick furnace in a steel cage of corner angles and
bolted banding straps, a cast-iron door frame round the lit porthole (hinges, a latch lever), a charging hopper on
the back, a tapered brick stack with steel bands, a rain cap on struts and guy straps, and the blower with its duct
on the right side. Anchors: 'smoke' (the stack mouth), 'in0' (hopper), 'out' (chute); node 'lamp' (status lens).
"""
import math

from lib import Model, PI, TAU
from _factory import pad, chute, intake, status_lamp

MODELS = ['smelter']
m = Model('smelter', density=32, max_atlas=512, notes='factory smelter: furnace, stack, blower; lamp node tinted by status')
b = m.body
import _detail as D
D.recolor(m, {'paint_olive': 'enamel_orange'})
pad(b, 2, 2)
Y0 = 0.18                      # pad top
FZ = -0.05                     # furnace centre z
W, D, H = 1.5, 1.4, 1.2        # furnace brickwork
fy = Y0 + H / 2

# ---- the furnace: brick body sitting on a steel sill, the crown on top
b.box((W + 0.08, 0.06, D + 0.08), at=(0, Y0 + 0.03, FZ), zone='steel_dark', bevel=0.01)
body = b.box((W, H - 0.06, D), at=(0, fy + 0.03, FZ), zone='firebrick', bevel=0.02)
# corner angles (two flat legs each) and three banding straps with tensioning bolts at the front corners
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * (W / 2 + 0.006), FZ + sz * (D / 2 + 0.006)
        b.box((0.075, H + 0.05, 0.012), at=(x - sx * 0.032, fy + 0.02, z), zone='paint_dark')
        b.box((0.012, H + 0.05, 0.075), at=(x, fy + 0.02, z - sz * 0.032), zone='paint_dark')
for y in (Y0 + 0.2, Y0 + 0.62, Y0 + 1.02):
    b.frame([(-W / 2 - 0.02, y, FZ - D / 2 - 0.02), (W / 2 + 0.02, y, FZ - D / 2 - 0.02), (W / 2 + 0.02, y, FZ + D / 2 + 0.02),
             (-W / 2 - 0.02, y, FZ + D / 2 + 0.02)], s=0.03, zone='rust', bevel=0.0, up=(0, 1, 0))
    for sx in (-1, 1):
        x = sx * (W / 2 + 0.04)
        b.box((0.03, 0.06, 0.05), at=(x, y, FZ + D / 2 + 0.035), zone='steel_dark')
        b.bolt((x, y, FZ + D / 2 + 0.06), (0, 0, 1), 0.02)
# top plate and the brick crown
top = Y0 + H
b.box((W + 0.16, 0.08, D + 0.16), at=(0, top + 0.04, FZ), zone='steel', bevel=0.012)
m.rivet_line((-W / 2 - 0.04, top + 0.04, FZ + D / 2 + 0.081), (W / 2 + 0.04, top + 0.04, FZ + D / 2 + 0.081), 0.12)
crown = b.box((1.2, 0.28, 1.1), at=(0, top + 0.22, FZ), zone='firebrick', bevel=0.02)
b.box((1.24, 0.04, 1.14), at=(0, top + 0.38, FZ), zone='steel_dark', bevel=0.008)
# charging neck from the hopper into the crown's back
b.box((0.26, 0.22, 0.2), at=(0, top + 0.27, -0.66), zone='steel_dark', bevel=0.01)

# ---- the stack: brick, tapered, steel bands, a cap ring, the rain cap on three struts, two guy straps
sx_, sz_ = -0.5, -0.45
sy0, sy1 = top + 0.4, 3.0
b.lathe([(0.24, top + 0.4), (0.24, top + 0.48), (0.2, top + 0.5), (0.15, sy1), (0, sy1)], at=(sx_, 0, sz_), zone='firebrick_soot', sides=10,
        zones=['steel_dark', 'steel_dark', 'firebrick_soot', 'firebrick_soot'])
for y in (1.95, 2.4, 2.85):
    r = 0.2 - (y - sy0) / (sy1 - sy0) * 0.05 + 0.014
    b.cyl(r, 0.045, at=(sx_, y, sz_), zone='rust', sides=10)
b.lathe([(0.17, sy1 - 0.04), (0.18, sy1 - 0.04), (0.18, sy1 + 0.04), (0.13, sy1 + 0.04), (0.13, sy1 - 0.02), (0, sy1 - 0.02)],
        at=(sx_, 0, sz_), zone='iron', sides=10)
for k in range(3):
    a = PI / 6 + k * TAU / 3
    b.box((0.012, 0.18, 0.03), at=(sx_ + math.cos(a) * 0.155, sy1 + 0.12, sz_ + math.sin(a) * 0.155), rot=(0, -a, 0), zone='steel_dark')
b.lathe([(0.3, 3.2), (0.3, 3.22), (0.05, 3.3), (0, 3.31)], at=(sx_, 0, sz_), zone='iron', sides=10)
for tx, tz in ((0.15, -0.4), (-0.5, 0.2)):
    b.tube([(sx_ + (tx - sx_) * 0.06, 2.6, sz_ + (tz - sz_) * 0.06), (tx, top + 0.41, tz)], 0.008, zone='steel_dark', sides=4)
    b.box((0.06, 0.02, 0.06), at=(tx, top + 0.4, tz), zone='steel_dark')
m.anchor('smoke', (sx_, 3.3, sz_))

# ---- the furnace door on the front: a cast frame proud of the brick, the porthole lit from inside, bars, hinges
FZF = FZ + D / 2               # brick front face
dx, dy = 0.25, Y0 + 0.58
frame = b.box((0.78, 0.62, 0.07), at=(dx, dy, FZF + 0.03), zone='iron', bevel=0.015)
front = b.side(frame, (0, 0, 1))
inner = b.inset(front, 0.12, -0.035, zone='iron')
glow = b.inset(inner, 0.02, -0.01, zone='glow_orange')
for k in range(4):
    b.box((0.022, 0.38, 0.022), at=(dx - 0.18 + k * 0.12, dy, FZF + 0.05), zone='steel_dark')
b.box((0.56, 0.022, 0.022), at=(dx, dy, FZF + 0.052), zone='steel_dark')
for y in (dy - 0.18, dy + 0.18):
    b.cyl(0.028, 0.1, at=(dx - 0.42, y, FZF + 0.06), zone='steel', sides=8)
    b.box((0.08, 0.05, 0.02), at=(dx - 0.36, y, FZF + 0.07), zone='steel_dark')
b.bolts([(dx - 0.32 + k * 0.16, dy + 0.27, FZF + 0.066) for k in range(5)], (0, 0, 1), 0.016)
b.bolts([(dx - 0.32 + k * 0.16, dy - 0.27, FZF + 0.066) for k in range(5)], (0, 0, 1), 0.016)
# latch: a pivot boss and a lever with a ball grip
b.cyl(0.03, 0.03, at=(dx + 0.42, dy - 0.08, FZF + 0.07), rot=(PI / 2, 0, 0), zone='steel', sides=8)
b.tube([(dx + 0.42, dy - 0.08, FZF + 0.09), (dx + 0.46, dy + 0.16, FZF + 0.11)], 0.012, zone='steel', sides=6)
b.cyl(0.022, 0.04, at=(dx + 0.462, dy + 0.18, FZF + 0.112), zone='plastic_black', sides=6)
# a warning plate on the brick, left of the door
b.box((0.46, 0.3, 0.012), at=(-0.46, Y0 + 0.82, FZF + 0.006), zone='steel', bevel=0.003)
m.decal('text', at=(-0.46, Y0 + 0.86, FZF + 0.012), size=(0.44, 0.2), text='HOT', fg=0xd8ac5b)
m.decal('band', at=(-0.46, Y0 + 0.72, FZF + 0.012), size=(0.4, 0.04), fg=0xbf6346)
b.bolts([(-0.66, Y0 + 0.95, FZF + 0.012), (-0.26, Y0 + 0.95, FZF + 0.012), (-0.66, Y0 + 0.69, FZF + 0.012), (-0.26, Y0 + 0.69, FZF + 0.012)], (0, 0, 1), 0.012)

# ---- blower on the right side: a volute fan casing on a stand, its motor, an inlet grille, the duct into the brick
bx, by, bz = W / 2 + 0.16, Y0 + 0.3, -0.35
b.box((0.24, 0.1, 0.36), at=(bx, Y0 + 0.05, bz), zone='paint_dark', bevel=0.01)
b.lathe([(0, -0.08), (0.17, -0.08), (0.2, -0.06), (0.2, 0.06), (0.17, 0.08), (0, 0.08)], at=(bx, by + 0.08, bz), rot=(0, 0, PI / 2),
        zone='paint_olive', sides=12)
b.cyl(0.11, 0.03, at=(bx + 0.09, by + 0.08, bz), rot=(0, 0, PI / 2), zone='grate', sides=10)
b.cyl(0.1, 0.22, at=(bx - 0.02, by + 0.08, bz - 0.25), rot=(PI / 2, 0, 0), zone='paint_dark', sides=10)
b.cyl(0.08, 0.02, at=(bx - 0.02, by + 0.08, bz - 0.37), rot=(PI / 2, 0, 0), zone='steel_dark', sides=10)
for k in range(5):
    b.cyl(0.11, 0.012, at=(bx - 0.02, by + 0.08, bz - 0.17 - k * 0.04), rot=(PI / 2, 0, 0), zone='steel_dark', sides=10)
# outlet: a square spout up and a round duct bending into the furnace side, flanged at both ends
b.box((0.14, 0.2, 0.14), at=(bx, by + 0.3, bz + 0.1), zone='paint_olive', bevel=0.008)
b.tube([(bx, by + 0.38, bz + 0.1), (bx, by + 0.56, bz + 0.1), (bx, by + 0.56, bz + 0.45), (W / 2 - 0.02, by + 0.56, bz + 0.45)], 0.065,
       zone='steel', sides=8, bend=0.1)
for p, r in (((bx, by + 0.42, bz + 0.1), (0, 0, 0)), ((W / 2 + 0.03, by + 0.56, bz + 0.45), (0, 0, PI / 2))):
    b.cyl(0.085, 0.02, at=p, rot=r, zone='steel_dark', sides=8)
# a pressure gauge on the side
b.cyl(0.055, 0.03, at=(W / 2 + 0.02, Y0 + 0.95, 0.25), rot=(0, 0, -PI / 2), zone='steel', sides=10)
m.decal('gauge', at=(W / 2 + 0.035, Y0 + 0.95, 0.25), normal=(1, 0, 0), size=(0.09, 0.09))

# ---- feed and output, status lamp
intake(m, b, 0, 1.85, 2)
chute(m, b, 0.25, 0.4, 2)
status_lamp(m, b, (0.62, 1.66, 0.5), post=0.08)
# ---- hero pass (V9 4.1): colour, hardware, function cues, wear
import _detail as D
D.pad_dress(m, b, 2, 2, number='S1', ext=[(-0.82, -0.82), (0.82, -0.82), (-0.82, 0.82)])
D.gauge(m, b, D.hit(m, (-0.5, 1.12, 3), D.FRONT), r=0.065, needle=2.2)
D.lamps(m, b, D.hit(m, (0.42, 1.12, 3), D.FRONT), ('green', 'amber', 'red'))
D.plate(m, b, D.hit(m, (-0.48, 0.66, 3), D.FRONT), (0.32, 0.17), 'enamel_yellow', text='HOT')
D.jbox(m, b, D.hit(m, (3, 1.0, -0.5), D.RIGHT), zone='enamel_blue', drop=True)
D.warn(m, D.hit(m, (-3, 1.0, 0.0), D.LEFT), 0.16)
import _diy as DY  # noqa: E402
DY.scrap_pass(m, n=7, seed=3, size=(0.2, 0.4))  # V9 4.2: scrap patches stitch-welded over its old damage
m.export()
