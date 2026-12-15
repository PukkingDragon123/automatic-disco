"""A minimal glTF 2.0 binary writer for skinned creature parts: one skin (the shared skeleton, identity rest
rotations), many meshes (a part at a level of detail each), optional morph targets, no materials (the runtime builds
the species' material from its texture atlas)."""
import json
import struct
import numpy as np

FLOAT, USHORT, UINT, UBYTE = 5126, 5123, 5125, 5121


class GLB:
    def __init__(self):
        self.buf = bytearray()
        self.views = []
        self.accessors = []

    def _view(self, data, target=None):
        while len(self.buf) % 4:
            self.buf += b'\0'
        off = len(self.buf)
        self.buf += data
        v = dict(buffer=0, byteOffset=off, byteLength=len(data))
        if target:
            v['target'] = target
        self.views.append(v)
        return len(self.views) - 1

    def acc(self, arr, kind, ctype=FLOAT, target=34962, minmax=False, normalized=False):
        arr = np.ascontiguousarray(arr)
        if ctype == FLOAT:
            arr = arr.astype(np.float32)
        elif ctype == USHORT:
            arr = arr.astype(np.uint16)
        elif ctype == UINT:
            arr = arr.astype(np.uint32)
        elif ctype == UBYTE:
            arr = arr.astype(np.uint8)
        v = self._view(arr.tobytes(), target)
        a = dict(bufferView=v, componentType=ctype, count=int(arr.shape[0]), type=kind)
        if normalized:
            a['normalized'] = True
        if minmax:
            a['min'] = [float(x) for x in arr.reshape(arr.shape[0], -1).min(axis=0)]
            a['max'] = [float(x) for x in arr.reshape(arr.shape[0], -1).max(axis=0)]
        self.accessors.append(a)
        return len(self.accessors) - 1


def write(path, bones, parent, pos, meshes, extras=None):
    """bones: names; parent: index or -1; pos: (n, 3) rest joint positions (model space);
    meshes: list of dict(name, P, N, T (n,4), UV, J (n,4), W (n,4), idx, morph (n,3) or None, extras)"""
    G = GLB()
    nodes = []
    for i, b in enumerate(bones):
        p = parent[i]
        t = pos[i] - (pos[p] if p >= 0 else 0)
        nodes.append(dict(name=b, translation=[float(x) for x in t]))
    for i, b in enumerate(bones):
        ch = [j for j in range(len(bones)) if parent[j] == i]
        if ch:
            nodes[i]['children'] = ch
    ibm = np.zeros((len(bones), 16), np.float32)
    for i in range(len(bones)):
        M = np.eye(4)
        M[:3, 3] = -pos[i]
        ibm[i] = M.T.reshape(-1)   # column-major
    ibm_acc = G.acc(ibm, 'MAT4', target=None)
    skin = dict(joints=list(range(len(bones))), inverseBindMatrices=ibm_acc, skeleton=0)
    gmeshes = []
    mesh_nodes = []
    for m in meshes:
        attrs = dict(
            POSITION=G.acc(m['P'], 'VEC3', minmax=True),
            NORMAL=G.acc(m['N'], 'VEC3'),
            TANGENT=G.acc(m['T'], 'VEC4'),
            TEXCOORD_0=G.acc(m['UV'], 'VEC2'),
            JOINTS_0=G.acc(m['J'], 'VEC4', USHORT),
            WEIGHTS_0=G.acc(m['W'], 'VEC4'),
        )
        # custom attributes (the runtime reads them as _anchor / _gene): genome-sized parts grow about their anchor
        for k, v in (m.get('custom') or {}).items():
            v = np.asarray(v, np.float32)
            attrs[k] = G.acc(v, 'VEC3' if v.ndim == 2 and v.shape[1] == 3 else 'SCALAR')
        nv = len(m['P'])
        idx = G.acc(np.asarray(m['idx']).reshape(-1), 'SCALAR', USHORT if nv < 65535 else UINT, target=34963)
        prim = dict(attributes=attrs, indices=idx, mode=4)
        gm = dict(name=m['name'], primitives=[prim], extras=m.get('extras', {}))
        if m.get('morph') is not None:
            prim['targets'] = [dict(POSITION=G.acc(m['morph'], 'VEC3', minmax=True))]
            gm['weights'] = [0.0]
            gm['extras']['targetNames'] = ['display']
        gmeshes.append(gm)
        nodes.append(dict(name=m['name'], mesh=len(gmeshes) - 1, skin=0))
        mesh_nodes.append(len(nodes) - 1)
    doc = dict(
        asset=dict(version='2.0', generator='EXTANT creatures (tools/blender/creatures/build.py)'),
        scene=0, scenes=[dict(nodes=[0] + mesh_nodes)], nodes=nodes, meshes=gmeshes, skins=[skin],
        accessors=G.accessors, bufferViews=G.views, buffers=[dict(byteLength=len(G.buf))],
    )
    if extras:
        doc['extras'] = extras
    js = json.dumps(doc, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    while len(G.buf) % 4:
        G.buf += b'\0'
    total = 12 + 8 + len(js) + 8 + len(G.buf)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack('<II', len(G.buf), 0x004E4942))
        f.write(G.buf)
    return total
