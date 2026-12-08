"""PIXEL ICONS · hand-authored maps (tools/icons/hand/*.txt). A map names its sprite keys, a legend and a 32 x 32 grid:

    key: tool:drill colony:drill          (one map may serve several keys)
    # comments
    a steel 3                             char  ramp  base-tone  [flags]
    A steel 5 @a lock                     @a: same part as a (no inner outline between them); lock: tone kept as drawn
    g glowAmber 3 flat                    flat: no bevel / light (glows, decals)
    ----                                  the grid follows (32 rows of 32 chars, '.' clear)

Each char is its own part unless aliased, so the selective inner outline runs between parts; the finishing rules (px.py)
light, dither, outline and shine it like every other sprite."""
import os

import numpy as np

import px

HAND = os.path.join(px.HERE, 'hand')


def parse(path):
    keys, legend, grid = [], {}, []
    inside = False
    for raw in open(path, encoding='utf8'):
        line = raw.rstrip('\n')
        if inside:
            if line.strip() and not line.startswith('#'):
                grid.append(line.ljust(32, '.')[:32])
            continue
        s = line.strip()
        if not s or s.startswith('#'):
            continue
        if s.startswith('key:'):
            keys += s[4:].split()
        elif s.startswith('----'):
            inside = True
        else:
            f = s.split()
            legend[f[0]] = (f[1], float(f[2]), f[3:])
    assert len(grid) == 32, '%s: %d rows' % (path, len(grid))
    return keys, legend, grid


def paint(legend, grid):
    p = px.Paint()
    pid = {}
    for ch, (_, _, fl) in legend.items():
        al = [f[1:] for f in fl if f.startswith('@')]
        pid[ch] = al[0] if al else ch
    ids = {c: i for i, c in enumerate(sorted(set(pid.values())))}
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch == '.' or ch == ' ':
                continue
            rn, lv, fl = legend[ch]
            p.ramp[y, x] = px.RID[rn]
            p.lv[y, x] = lv
            p.part[y, x] = ids[pid[ch]]
            p.flat[y, x] = 'flat' in fl or rn in px.GLOW
            p.lock[y, x] = 'lock' in fl
    p.bevel = 1.0
    return p


def all_maps():
    out = {}
    if not os.path.isdir(HAND):
        return out
    for f in sorted(os.listdir(HAND)):
        if f.endswith('.txt'):
            keys, legend, grid = parse(os.path.join(HAND, f))
            for k in keys:
                out[k] = (legend, grid)
    return out
