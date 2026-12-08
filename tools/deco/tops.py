"""DECO · support surfaces of the deco models: python3 -I tools/deco/tops.py public/models/deco/ph > tops.json
For each .glb: the upward-facing triangles binned by height (2 cm), and every bin with enough area kept as a surface
[y, x0, z0, x1, z1] (model space, metres, y up): shelf boards, table and cart tops, crate lids. src/deco places
things on these, so nothing floats or sinks."""
import json
import os
import struct
import sys

import numpy as np

CT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read(path):
    f = open(path, 'rb').read()
    n = struct.unpack('<I', f[12:16])[0]
    j = json.loads(f[20:20 + n])
    b0 = 20 + n + 8

    def acc(i):
        a = j['accessors'][i]
        bv = j['bufferViews'][a['bufferView']]
        o = b0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        cnt, nc = a['count'], NC[a['type']]
        return np.frombuffer(f[o:o + cnt * nc * struct.calcsize(CT[a['componentType']])], dtype=np.dtype(CT[a['componentType']])).reshape(cnt, nc)
    pr = j['meshes'][0]['primitives'][0]
    P = acc(pr['attributes']['POSITION']).astype(float)
    I = acc(pr['indices']).astype(int).reshape(-1, 3)
    node = next((nd for nd in j['nodes'] if 'mesh' in nd), {})
    if 'translation' in node:
        P = P + np.array(node['translation'])
    return P, I


def tops(path):
    P, I = read(path)
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    n = np.cross(b - a, c - a)
    area = np.linalg.norm(n, axis=1) / 2
    ny = n[:, 1] / np.maximum(1e-9, np.linalg.norm(n, axis=1))
    up = (ny > 0.92) & (area > 0)
    if not up.any():
        return []
    yc = (a[:, 1] + b[:, 1] + c[:, 1]) / 3
    H = P[:, 1].max()
    foot = (P[:, 0].max() - P[:, 0].min()) * (P[:, 2].max() - P[:, 2].min())
    out = []
    bins = np.round(yc[up] / 0.02).astype(int)
    for k in sorted(set(bins.tolist())):
        sel = np.where(up)[0][bins == k]
        A = area[sel].sum()
        if k * 0.02 < 0.05 or A < max(0.012, foot * 0.12):
            continue
        pts = np.concatenate([a[sel], b[sel], c[sel]])
        y = float(np.round(np.percentile(pts[:, 1], 90), 3))
        x0, z0 = pts[:, 0].min(), pts[:, 2].min()
        x1, z1 = pts[:, 0].max(), pts[:, 2].max()
        if (x1 - x0) < 0.08 or (z1 - z0) < 0.06:
            continue
        r = [y, round(float(x0), 3), round(float(z0), 3), round(float(x1), 3), round(float(z1), 3)]
        if out and abs(out[-1][0] - y) < 0.05:
            out[-1] = r if A > 0 else out[-1]
            continue
        out.append(r)
    return [t for t in out if t[0] > H * 0.08 or len(out) == 1]


if __name__ == '__main__':
    d = sys.argv[1]
    res = {}
    for fn in sorted(os.listdir(d)):
        if fn.endswith('.glb'):
            t = tops(os.path.join(d, fn))
            if t:
                res[fn[:-4]] = t
    print(json.dumps(res))
