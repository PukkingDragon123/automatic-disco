"""PIXEL ICONS · despeck: fold the lone glint pixels out of the shipped 32 x 32 sprites, in place.

The px.py `shine` rule gives every shiny part a top-tone glint. A machine's underpaint splits into dozens of small
parts, so a machine sprite ends up dotted with near-white single pixels that read as noise, not light. This pass
works on what ships (src/ui/icons8/px.gen.ts, public/icons/px/<key>.png and the atlas cell), not on a rebuild, so no
other icon moves:
  tools/blender/.venv/bin/python tools/icons/despeck.py [prefix ..]      (default: machine:)
A speck is a cluster of at most 3 opaque pixels, each at least 46 brighter (luma) than the median of its opaque
8-neighbours outside the cluster. Each one takes the palette colour its outside neighbours use most, so the
sprite keeps its palette.
"""
import base64
import json
import os
import re
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
GEN = os.path.join(REPO, 'src', 'ui', 'icons8', 'px.gen.ts')
OUT = os.path.join(REPO, 'public', 'icons', 'px')
S = 32
LIFT = 46
N8 = [(-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1)]


def decode(b64):
    u = base64.b64decode(b64)
    n = u[0]
    pal = [tuple(u[1 + i * 3:4 + i * 3]) for i in range(n)]
    ix = np.full(S * S, 255, np.int32)
    p = 0
    for i in range(1 + n * 3, len(u) - 1, 2):
        c, k = u[i], u[i + 1]
        ix[p:p + c] = k
        p += c
    return pal, ix.reshape(S, S)


def encode(pal, ix):
    out = bytearray([len(pal)])
    for c in pal:
        out += bytes(c)
    flat = ix.reshape(-1)
    i = 0
    while i < len(flat):
        k, c = flat[i], 1
        while i + c < len(flat) and flat[i + c] == k and c < 255:
            c += 1
        out += bytes([c, int(k)])
        i += c
    return base64.b64encode(bytes(out)).decode()


def despeck(pal, ix):
    luma = np.array([0.3 * r + 0.59 * g + 0.11 * b for r, g, b in pal] + [0.0] * (256 - len(pal)))
    op = ix != 255
    L = np.where(op, luma[np.minimum(ix, 255)], 0)
    hot = np.zeros((S, S), bool)
    for y in range(S):
        for x in range(S):
            if not op[y, x]:
                continue
            nb = [L[y + dy, x + dx] for dx, dy in N8 if 0 <= x + dx < S and 0 <= y + dy < S and op[y + dy, x + dx]]
            if len(nb) >= 5 and L[y, x] - np.median(nb) >= LIFT:
                hot[y, x] = True
    seen = np.zeros((S, S), bool)
    fixed = 0
    for y in range(S):
        for x in range(S):
            if not hot[y, x] or seen[y, x]:
                continue
            comp, st = [], [(y, x)]
            seen[y, x] = True
            while st:
                cy, cx = st.pop()
                comp.append((cy, cx))
                for dx, dy in N8:
                    ny, nx = cy + dy, cx + dx
                    if 0 <= nx < S and 0 <= ny < S and hot[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        st.append((ny, nx))
            if len(comp) > 3:
                continue
            cs = set(comp)
            ring = [ix[cy + dy, cx + dx] for cy, cx in comp for dx, dy in N8
                    if 0 <= cx + dx < S and 0 <= cy + dy < S and (cy + dy, cx + dx) not in cs and op[cy + dy, cx + dx]]
            if len(ring) < 4:
                continue
            med = np.median([luma[k] for k in ring])
            if any(L[cy, cx] - med < LIFT for cy, cx in comp):
                continue
            k = np.bincount(ring).argmax()
            for cy, cx in comp:
                ix[cy, cx] = k
                fixed += 1
    return fixed


def main():
    pre = tuple(sys.argv[1:]) or ('machine:',)
    src = open(GEN, encoding='utf8').read()
    atlas_j = json.load(open(os.path.join(OUT, 'atlas.json')))
    atlas = Image.open(os.path.join(OUT, 'atlas.png')).convert('RGBA')
    total = 0

    def sub(m):
        nonlocal total
        key, b64 = m.group(1), m.group(2)
        if not key.startswith(pre):
            return m.group(0)
        pal, ix = decode(b64)
        n = despeck(pal, ix)
        if not n:
            return m.group(0)
        total += n
        img = np.zeros((S, S, 4), np.uint8)
        for y in range(S):
            for x in range(S):
                if ix[y, x] != 255:
                    img[y, x, :3] = pal[ix[y, x]]
                    img[y, x, 3] = 255
        im = Image.fromarray(img, 'RGBA')
        im.save(os.path.join(OUT, key.replace(':', '_') + '.png'))
        if key in atlas_j:
            ax, ay = atlas_j[key][:2]
            atlas.paste(im, (ax, ay))
        print(f'{key}: {n} px')
        return f"'{key}': '{encode(pal, ix)}'"

    out = re.sub(r"'([^']+)': '([A-Za-z0-9+/=]+)'", sub, src)
    open(GEN, 'w', encoding='utf8').write(out)
    atlas.save(os.path.join(OUT, 'atlas.png'))
    print(f'despeck: {total} px folded')


if __name__ == '__main__':
    main()
