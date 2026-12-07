"""Poster elements cut from the public-domain WPA prints (sources.py) by their ink colour: no shape is drawn.

    python tools/posters/elements.py        (build.py runs it) -> tools/posters/out/elements/<name>.png

Each element is a 1-bit mask (white = ink) cropped from a scan: the print's own edges, misregistration and wear come
with it. compose.py places, scales, rotates and inks them.
  stars       the white stars of the flag's canton (Defense! Long Island women, 1941)
  canton      the blue of that canton
  fan         the red stripes fanning from the pole (Elmhurst flag day, 1939)
  wave        the red stripes of a waving flag (Defense! Long Island women)
  eagle       the red spread eagle behind the panel (Save scrap for victory!)
  slab        the tilted red panel (War industry needs water), its lettering filled
  rule        the poster's thin outer rule (War industry needs water)
  smith       the blacksmith at the anvil, the figure and his hammer (Forging ahead, 1936)
  smith_line  the yellow drawing lines inside him
  star        one five-pointed star (American guide week, 1941)
"""
import os

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src', 'loc')
OUT = os.path.join(HERE, 'out', 'elements')


def scan(k):
    return np.asarray(Image.open(os.path.join(SRC, k + '.jpg')).convert('RGB')).astype(np.float32)


def red(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 120) & (r > g * 1.5) & (r > b * 1.45)


def blue(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (b > 70) & (b > r * 1.25) & (b > g * 1.02)


def cream(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 165) & (g > 150) & (b > 120) & (np.abs(r - g) < 45)


def brown(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 55) & (r < 150) & (g < r * 0.62) & (b < r * 0.62)


def yellow(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 150) & (g > 130) & (b < g * 0.62)


def dark(a):
    return a.sum(-1) < 170


def img(m):
    return Image.fromarray((m * 255).astype(np.uint8), 'L')


def clean(m, n=3):
    """drop single-pixel scan noise (a median), keep the print's edges"""
    return np.asarray(img(m).filter(ImageFilter.MedianFilter(n))) > 127


def fill(m):
    """fill the holes in a mask (lettering knocked out of a panel): what the border can't reach is inside"""
    h, w = m.shape
    out = ~m
    seen = np.zeros_like(m)
    stack = [(y, x) for y in (0, h - 1) for x in range(w) if out[y, x]] + [(y, x) for x in (0, w - 1) for y in range(h) if out[y, x]]
    for y, x in stack:
        seen[y, x] = True
    while stack:
        y, x = stack.pop()
        for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= yy < h and 0 <= xx < w and out[yy, xx] and not seen[yy, xx]:
                seen[yy, xx] = True
                stack.append((yy, xx))
    return ~seen


def largest(m):
    """the largest connected piece of a mask"""
    h, w = m.shape
    lab = np.zeros((h, w), np.int32)
    best, bestn, n = 0, 0, 0
    for y0 in range(h):
        for x0 in range(w):
            if m[y0, x0] and not lab[y0, x0]:
                n += 1
                lab[y0, x0] = n
                stack, cnt = [(y0, x0)], 0
                while stack:
                    y, x = stack.pop()
                    cnt += 1
                    for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                        if 0 <= yy < h and 0 <= xx < w and m[yy, xx] and not lab[yy, xx]:
                            lab[yy, xx] = n
                            stack.append((yy, xx))
                if cnt > bestn:
                    best, bestn = n, cnt
    return lab == best


def crop(a, box):
    x0, y0, x1, y1 = box
    return a[y0:y1, x0:x1]


def save(name, m):
    os.makedirs(OUT, exist_ok=True)
    img(m).save(os.path.join(OUT, name + '.png'))


def build():
    li = scan('3f05367v')
    c = crop(li, (34, 186, 150, 420))  # left of the woman standing in front of the flag
    can = clean(blue(c), 5)
    save('canton', can)
    save('stars', clean(cream(c) & fill(can), 3))
    save('wave', clean(red(crop(li, (360, 196, 650, 786))), 3))
    el = scan('3f05214v')
    save('fan', clean(red(crop(el, (318, 96, 626, 520))), 3))
    sc = scan('3f05676v')
    save('eagle', largest(clean(red(crop(sc, (60, 150, 640, 640))), 3)))
    wi = scan('07248v')
    s = clean(red(crop(wi, (185, 585, 720, 940))), 3)
    s = np.asarray(img(s).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7))) > 127
    save('slab', fill(largest(s)))
    # the outer red rule: a thin line about 22 px inside the paper's edge (the content's own red sits further in)
    H, W = wi.shape[:2]
    ring = np.zeros((H, W), bool)
    ring[34:984, 34:W - 34] = True
    ring[54:958, 54:W - 58] = False
    save('rule', clean(red(wi) & ring, 3)[30:988, 30:W - 30])
    fa = scan('17836v')
    f = crop(fa, (120, 40, 660, 905))
    body = clean(brown(f) | dark(f) | red(f), 3)
    save('smith', fill(largest(body) | yellow(f) & fill(largest(body))))
    save('smith_line', clean(yellow(f), 3) & fill(largest(body)))
    gw = scan('3f03733v')
    save('star', largest(clean(blue(crop(gw, (98, 180, 148, 228))), 3)))
    print('elements ->', os.path.relpath(OUT))


if __name__ == '__main__':
    build()
