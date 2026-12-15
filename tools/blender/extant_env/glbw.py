"""A minimal glTF 2.0 binary writer for static meshes: one node and one mesh per named piece (a plant, a rock, a
level of detail), attributes POSITION, NORMAL, TEXCOORD_0, COLOR_0 (unsigned bytes: rgb tint, a = wind sway), no
materials (the game builds them from the shared atlases). Extras carry each piece's metadata."""
import json
import struct

import numpy as np

FLOAT, UBYTE, USHORT, UINT = 5126, 5121, 5123, 5125


class GLB:
    def __init__(self):
        self.buf = bytearray()
        self.views, self.accessors, self.meshes, self.nodes = [], [], [], []

    def _view(self, data, target):
        while len(self.buf) % 4:
            self.buf += b'\0'
        self.views.append(dict(buffer=0, byteOffset=len(self.buf), byteLength=len(data), target=target))
        self.buf += data
        return len(self.views) - 1

    def _acc(self, arr, kind, ctype, target=34962, normalized=False, minmax=False):
        arr = np.ascontiguousarray(arr)
        v = self._view(arr.tobytes(), target)
        a = dict(bufferView=v, componentType=ctype, count=int(arr.shape[0]), type=kind)
        if normalized:
            a['normalized'] = True
        if minmax:
            a['min'] = [float(x) for x in arr.min(axis=0)]
            a['max'] = [float(x) for x in arr.max(axis=0)]
        self.accessors.append(a)
        return len(self.accessors) - 1

    def add(self, name, P, N, UV, C, I, extras=None):
        P = np.asarray(P, np.float32).reshape(-1, 3)
        N = np.asarray(N, np.float32).reshape(-1, 3)
        UV = np.asarray(UV, np.float32).reshape(-1, 2)
        C = np.clip(np.asarray(C, np.float32).reshape(-1, 4) * 255 + 0.5, 0, 255).astype(np.uint8)
        I = np.asarray(I).reshape(-1)
        it = np.uint16 if P.shape[0] < 65535 else np.uint32
        attrs = dict(POSITION=self._acc(P, 'VEC3', FLOAT, minmax=True), NORMAL=self._acc(N, 'VEC3', FLOAT),
                     TEXCOORD_0=self._acc(UV, 'VEC2', FLOAT), COLOR_0=self._acc(C, 'VEC4', UBYTE, normalized=True))
        idx = self._acc(I.astype(it), 'SCALAR', USHORT if it == np.uint16 else UINT, target=34963)
        self.meshes.append(dict(name=name, primitives=[dict(attributes=attrs, indices=idx, mode=4)]))
        node = dict(name=name, mesh=len(self.meshes) - 1)
        if extras:
            node['extras'] = extras
        self.nodes.append(node)

    def write(self, path, extras=None):
        doc = dict(asset=dict(version='2.0', generator='extant_env'), scene=0,
                   scenes=[dict(nodes=list(range(len(self.nodes))))], nodes=self.nodes, meshes=self.meshes,
                   accessors=self.accessors, bufferViews=self.views, buffers=[dict(byteLength=len(self.buf))])
        if extras:
            doc['extras'] = extras
        js = json.dumps(doc, separators=(',', ':')).encode()
        while len(js) % 4:
            js += b' '
        while len(self.buf) % 4:
            self.buf += b'\0'
        total = 12 + 8 + len(js) + 8 + len(self.buf)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            f.write(struct.pack('<II', len(self.buf), 0x004E4942) + bytes(self.buf))
        return total
