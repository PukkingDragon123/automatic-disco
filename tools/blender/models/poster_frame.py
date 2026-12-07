"""THE POSTER BOARD (the colony posters' frame: src/art/posters.ts, 1 x 1 cells). A free-standing notice board the
crew knock up from what is to hand: two square timber posts on cross skids with a knee brace each side, a plywood
board in a frame of battens, a bent-sheet rain hood on two angle brackets, and an
X of flat bar between the posts below the board. The poster itself is the 'poster' screen node (0.64 x 0.88 m, the
wall textures' 128 x 176), pasted on the board with a brass tack at each corner; the game puts the poster's texture
on it. Seen close in a room, so 48 texels a metre.
"""
import math

from lib import Model

MODELS = ['poster_frame']
m = Model('poster_frame', density=48, notes='poster board: timber posts, plywood board, rain hood; screen node "poster" 0.64 x 0.88')
b = m.body

PX = 0.43            # the posts' centres
PS = 0.07            # post section
H = 2.02             # post height
BW, BH = 0.8, 1.04   # the board
BY = 0.86            # its foot
BZ = 0.05            # its back face (the posts' front faces are at PS / 2)
BT = 0.018
PW, PH = 0.64, 0.88  # the poster
PY = BY + BH / 2     # its centre

# ---- posts on cross skids, a knee brace to each skid's front and back
for sx in (-1, 1):
    x = sx * PX
    b.box((PS, H, PS), at=(x, H / 2, 0), zone='wood_dark', bevel=0.006)
    b.box((0.09, 0.07, 0.62), at=(x, 0.035, 0), zone='wood_dark', bevel=0.006)
    for sz in (-1, 1):
        L = math.hypot(0.24, 0.3)
        b.box((0.045, L, 0.045), at=(x, 0.07 + 0.15, sz * 0.12), rot=(-sz * math.atan2(0.24, 0.3), 0, 0), zone='wood', bevel=0.004)
        b.bolt((x + sx * 0.048, 0.1, sz * 0.2), (sx, 0, 0), 0.014)
    # the post's top: a cut bevel and a cap nail
    b.bolt((x, H + 0.004, 0), (0, 1, 0), 0.016)
# ---- the board: plywood in a batten frame, screwed to the posts' fronts
b.box((BW, BH, BT), at=(0, BY + BH / 2, BZ + BT / 2), zone='plywood', bevel=0.003)
bat = 0.05
for y in (BY + bat / 2 - 0.01, BY + BH - bat / 2 + 0.01):
    b.box((BW + 0.04, bat, 0.028), at=(0, y, BZ + BT + 0.014), zone='wood', bevel=0.005)
for sx in (-1, 1):
    b.box((bat, BH + 0.02 - 2 * bat, 0.028), at=(sx * (BW / 2 - bat / 2 + 0.02), BY + BH / 2, BZ + BT + 0.014), zone='wood', bevel=0.005)
    for y in (BY + 0.05, BY + BH / 2, BY + BH - 0.05):
        b.bolt((sx * (BW / 2 - bat / 2 + 0.02), y, BZ + BT + 0.029), (0, 0, 1), 0.012)
# cleats behind the board, across both posts
for y in (BY + 0.16, BY + BH - 0.16):
    b.box((2 * PX + PS + 0.04, 0.06, 0.03), at=(0, y, BZ - 0.015), zone='wood_dark', bevel=0.004)
# ---- the poster on the board, a brass tack in each corner
PZ = BZ + BT + 0.002
m.screen('poster', PW, PH, (0, PY, PZ))
for sx in (-1, 1):
    for sy in (-1, 1):
        b.bolt((sx * (PW / 2 - 0.018), PY + sy * (PH / 2 - 0.018), PZ + 0.002), (0, 0, 1), 0.014, zone='brass')
# ---- the rain hood: a sheet bent over the top, on two angle brackets from the posts
HY = BY + BH + 0.1
b.box((BW + 0.16, 0.012, 0.2), at=(0, HY + 0.035, BZ + 0.06), rot=(0.2, 0, 0), zone='paint_slate', bevel=0.002)
b.box((BW + 0.16, 0.13, 0.012), at=(0, HY - 0.03, BZ + 0.155), zone='paint_slate', bevel=0.002)
for sx in (-1, 1):
    b.angle((sx * PX, HY - 0.02, PS / 2), (sx * PX, HY - 0.02, BZ + 0.15), w=0.03, t=0.004, zone='steel_dark', up=(0, 1, 0))
    b.bolt((sx * PX, HY - 0.005, PS / 2 + 0.02), (0, 1, 0), 0.012)
# ---- an X of flat bar between the posts, below the board
y0, y1 = 0.2, BY - 0.06
d = (2 * PX, y1 - y0)
L = math.hypot(*d)
for s in (-1, 1):
    b.box((L, 0.035, 0.006), at=(0, (y0 + y1) / 2, -PS / 2 - 0.004), rot=(0, 0, s * math.atan2(d[1], d[0])), zone='steel_dark')
for x, y in ((-PX, y0), (PX, y0), (-PX, y1), (PX, y1), (0, (y0 + y1) / 2)):
    b.bolt((x, y, -PS / 2 - 0.009), (0, 0, -1), 0.013)
m.export()
