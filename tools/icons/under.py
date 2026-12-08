"""PIXEL ICONS · underpaint -> paint. Reads the capture sheet (tools/icons/under/under.png + names.json, made by
src/ui/icons8/pxcap.ts) and turns each 64 x 64 cell into a 32 x 32 paint: 2 x 2 coverage for the silhouette, every
pixel matched to its nearest ramp by hue and chroma, lone ramp specks folded into their surroundings, the level from
the albedo's lightness plus the render's Lambert shade (top-left key), parts = connected same-ramp regions, depth from
the depth pass (its steps become inner outlines)."""
import json
import os

import numpy as np
from PIL import Image

import px

UNDER = os.path.join(px.HERE, 'under')
N = px.N


def load():
    """every capture sheet: under.png + names.json, then any under_<tag>.png + names_<tag>.json (a partial recapture
    made with pxcap.html?only=...), later sheets overriding earlier keys"""
    out = {}
    tags = [''] + sorted(f[5:-5] for f in os.listdir(UNDER) if f.startswith('names_') and f.endswith('.json'))
    for t in tags:
        nj, up = os.path.join(UNDER, 'names%s.json' % t), os.path.join(UNDER, 'under%s.png' % t)
        if not (os.path.exists(nj) and os.path.exists(up)):
            continue
        meta = json.load(open(nj))
        im = np.asarray(Image.open(up).convert('RGB')).astype(int)
        C, cols, rows = meta['cell'], meta['cols'], meta['rows']
        H = rows * C
        for i, s in enumerate(meta['subs']):
            if s['kind'] == 'none':
                continue
            x, y = (i % cols) * C, (i // cols) * C
            out[s['key']] = (im[y:y + C, x:x + C], im[H + y:H + y + C, x:x + C], s['kind'])
    return out


_cache = {}


def _match(rgb, glow):
    k = (tuple(int(v) // 3 for v in rgb), glow)
    if k not in _cache:
        _cache[k] = px.match(rgb, glow=glow)
    return _cache[k]


def _components(lab):
    """4-connected components of equal labels (-1 ignored) -> component id map"""
    cid = np.full(lab.shape, -1, int)
    n = 0
    for y in range(N):
        for x in range(N):
            if lab[y, x] < 0 or cid[y, x] >= 0:
                continue
            st = [(y, x)]
            cid[y, x] = n
            while st:
                a, b = st.pop()
                for dx, dy in px.N4:
                    aa, bb = a + dy, b + dx
                    if 0 <= aa < N and 0 <= bb < N and cid[aa, bb] < 0 and lab[aa, bb] == lab[y, x]:
                        cid[aa, bb] = n
                        st.append((aa, bb))
            n += 1
    return cid


def paint(A, B, kind, shade_k=2.4):
    p = px.Paint()
    cov = ~((A[:, :, 0] == 255) & (A[:, :, 1] == 0) & (A[:, :, 2] == 255))
    alb = np.zeros((N, N, 3))
    sh = np.zeros((N, N))
    glow = np.zeros((N, N), bool)
    for y in range(N):
        for x in range(N):
            c = cov[y * 2:y * 2 + 2, x * 2:x * 2 + 2]
            if c.sum() < 2:
                continue
            a = A[y * 2:y * 2 + 2, x * 2:x * 2 + 2][c]
            b = B[y * 2:y * 2 + 2, x * 2:x * 2 + 2][c]
            alb[y, x] = a.mean(0)
            sh[y, x] = b[:, 0].mean() / 255
            p.depth[y, x] = b[:, 1].min() / 255
            glow[y, x] = (b[:, 2] == 128).sum() * 2 >= len(b)
            r, lv = _match(alb[y, x], glow[y, x])
            p.ramp[y, x] = px.RID[r]
            p.lv[y, x] = lv
    px.shrink_to_fit(p)
    # fold ramp specks: a pixel outvoted 3:1 by one ramp among its 4 neighbours takes that ramp
    for _ in range(2):
        r2 = p.ramp.copy()
        for y in range(1, N - 1):
            for x in range(1, N - 1):
                if p.ramp[y, x] < 0:
                    continue
                nb = [p.ramp[y + dy, x + dx] for dx, dy in px.N4 if p.ramp[y + dy, x + dx] >= 0]
                if not nb:
                    continue
                top = max(set(nb), key=nb.count)
                if top != p.ramp[y, x] and nb.count(top) >= 3 and nb.count(p.ramp[y, x]) == 0:
                    r2[y, x] = top
        changed = np.nonzero(r2 != p.ramp)
        p.ramp = r2
        for y, x in zip(*changed):
            _, p.lv[y, x] = px.match(alb[y, x], allow={px.NAMES[p.ramp[y, x]]})
    # tiny regions (1-2 px) merge into the neighbour ramp they touch most
    cid = _components(p.ramp)
    for c in range(cid.max() + 1):
        ys, xs = np.nonzero(cid == c)
        if len(ys) > 2:
            continue
        nb = [p.ramp[y + dy, x + dx] for y, x in zip(ys, xs) for dx, dy in px.N4
              if 0 <= y + dy < N and 0 <= x + dx < N and p.ramp[y + dy, x + dx] >= 0 and cid[y + dy, x + dx] != c]
        if nb and not glow[ys[0], xs[0]]:
            top = max(set(nb), key=nb.count)
            for y, x in zip(ys, xs):
                p.ramp[y, x] = top
                _, p.lv[y, x] = px.match(alb[y, x], allow={px.NAMES[top]})
    p.part = _components(p.ramp)
    if kind == 'image':
        p.bevel = 0.35
    else:
        p.bevel = 0.45
        p.lv = p.lv + (sh - 0.62) * shade_k * p.mask
    p.flat = glow.copy()
    p.lv[glow] = np.maximum(p.lv[glow], 2.6)
    return p
