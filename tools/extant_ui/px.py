"""EXTANT's pixel-art interface pieces (DESIGN.md 1): hand-placed pixel rules, drawn at 1 art px per image px and
shown at 2x with image-rendering: pixelated. Every colour is from one small bone / hide / ochre ramp.
    python3 tools/extant_ui/px.py        -> public/extant/ui/px/{bone9,helix,claw}.png
  bone9   48 x 48 9-slice (16 px corners): a bone frame with knuckle ends at the corners and vertebra joints every
          8 px along the edges, round a parchment-bone fill with a tileable 16 px grain
  helix   32 x 10 strip that tiles along x: a DNA double helix, the near strand in bone, the far in ochre, rungs in
          moss and cinnabar
  claw    28 x 24 three raking claw gouges with a lit rim, for plate corners
"""
import math
import os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'extant', 'ui', 'px')
INK = (29, 21, 12, 255)
BONE = [(110, 93, 67), (160, 141, 102), (214, 198, 159), (241, 232, 210)]  # shadow -> highlight
FILL = [(207, 193, 156), (217, 204, 170), (227, 215, 184)]
OCHRE = [(122, 88, 44), (196, 150, 83)]
MOSS, CINN = (143, 156, 102), (210, 81, 47)


def rgba(c, a=255):
    return (c[0], c[1], c[2], a)


def hsh(x, y, s=0):
    """a fixed per-texel hash (tileable when x, y are taken mod the period)"""
    n = (x * 374761393 + y * 668265263 + s * 2147483647) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535


def bone9():
    S, C, B = 48, 16, 7  # size, corner, band width
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    px = im.load()
    # the fill: 2x2 grain clusters on a 16 px period, so the centre tiles
    for y in range(S):
        for x in range(S):
            h = hsh((x // 2) % 8, (y // 2) % 8, 3)
            px[x, y] = rgba(FILL[0] if h < 0.22 else FILL[2] if h > 0.8 else FILL[1])
    # the bone band on all four edges; joints every 8 px (period divides the 16 px edge tile)
    for y in range(S):
        for x in range(S):
            d = min(x, y, S - 1 - x, S - 1 - y)
            if d >= B:
                continue
            if d == 0:
                px[x, y] = INK
                continue
            if d == B - 1:
                px[x, y] = rgba((58, 46, 32))
                continue
            along = y if (x < B or x > S - 1 - B) else x
            lit = (x < B and x <= y and x <= S - 1 - y) or (y < B and y <= x and y <= S - 1 - x)
            t = (d - 1) / (B - 2)  # 0 at the outer edge, 1 at the inner
            k = 3 if (lit and t < 0.5) else 2 if (lit or 0.25 < t < 0.75) else 1
            if along % 8 in (0, 7):
                k = max(0, k - 2) if along % 8 == 0 else min(3, k + 1)  # the joint: a dark seam, a lit lip after it
            px[x, y] = rgba(BONE[k])
    # knuckle ends at the corners: a round bone end, shaded from the top-left, inked
    for cx, cy in ((7, 7), (S - 8, 7), (7, S - 8), (S - 8, S - 8)):
        for y in range(cy - 8, cy + 9):
            for x in range(cx - 8, cx + 9):
                if not (0 <= x < S and 0 <= y < S):
                    continue
                r = math.hypot(x - cx, y - cy)
                if r <= 6.5:
                    sh = ((x - cx) + (y - cy)) / 9.2
                    k = 3 if sh < -0.35 else 2 if sh < 0.2 else 1 if sh < 0.6 else 0
                    px[x, y] = rgba(BONE[k])
                elif r <= 7.5:
                    px[x, y] = INK
        px[cx - 2, cy - 3] = rgba((250, 245, 230))  # a dull glint on the knuckle
    return im


def helix():
    W, H = 32, 10
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px = im.load()

    def strand_y(x, ph):
        return 4.5 + 3.2 * math.sin(TAU * x / W + ph)
    for x in range(W):
        ya, yb = strand_y(x, 0), strand_y(x, math.pi)
        if x % 4 == 2:  # a rung
            lo, hi = sorted((round(ya), round(yb)))
            for y in range(lo + 1, hi):
                px[x, y] = rgba(MOSS if (x // 4) % 2 else CINN)
        front_a = math.cos(TAU * x / W) > 0
        for ph, front in ((0, front_a), (math.pi, not front_a)):
            y = round(strand_y(x, ph))
            if not front:
                px[x, y] = rgba(OCHRE[0])
                if 0 <= y - 1:
                    px[x, y - 1] = rgba(OCHRE[1])
        for ph, front in ((0, front_a), (math.pi, not front_a)):
            y = round(strand_y(x, ph))
            if front:
                for yy, c in ((y - 1, BONE[3]), (y, BONE[2])):
                    if 0 <= yy < H:
                        px[x, yy] = rgba(c)
                if y + 1 < H:
                    px[x, y + 1] = INK
    return im


def claw():
    W, H = 28, 24
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px = im.load()
    for i in range(3):
        x0 = 13 + i * 6
        for s in range(20):
            t = s / 19
            x = round(x0 - t * 12 - 2.2 * math.sin(t * math.pi))
            y = 2 + s
            w = 2 if 0.15 < t < 0.75 else 1
            for k in range(w):
                if 0 <= x + k < W and y < H:
                    px[x + k, y] = rgba((42, 26, 16))
            if 0 <= x + w < W and y < H and 0.1 < t < 0.85:
                px[x + w, y] = rgba(BONE[3], 200)
            if 0 <= x - 1 < W and y < H and 0.2 < t < 0.7:
                px[x - 1, y] = rgba((110, 40, 22), 220)
    return im


TAU = math.pi * 2

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in (('bone9', bone9), ('helix', helix), ('claw', claw)):
        fn().save(os.path.join(OUT, f'{name}.png'), optimize=True)
        print('wrote', name)
