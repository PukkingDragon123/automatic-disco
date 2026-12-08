"""ODDWORLD v9 model library: real construction in Blender (bpy + bmesh), painted as pixel art, exported as .glb.

Read src/game/V7.md "MODELS v9" first (the rules: Blender only, no primitive-block models, realistic low poly with
pixel-art textures at ~32 texels per metre from the master palette).

COORDINATES are GAME SPACE everywhere in this API: metres, +Y up, +Z is the model's FRONT, +X its right; the origin
is at the base centre (the floor under the model). The .glb is written in the same frame (no axis swap), so what a
script builds at (x, y, z) is where three.js shows it.

    from lib import Model, V
    m = Model('crate_small', density=32)          # one .glb: public/models/v9/crate_small.glb
    b = m.body                                    # the root part (more: m.part('lid', pivot=(0, .5, -.2)))
    b.box((.8, .5, .6), at=(0, .25, 0), zone='paint_olive', bevel=.012)
    b.tube([(-.3, .52, 0), (-.3, .6, 0), (.3, .6, 0), (.3, .52, 0)], r=.012, zone='steel', bend=.03)
    m.decal('text', at=(0, .3, .301), normal=(0, 0, 1), size=(.4, .1), text='SPARES')
    m.export()

PARTS are separate nodes (animated pieces: a door, a fan, a lid); `pivot` is the node origin (hinge, axle) and
everything is still built in model space. `m.anchor(name, at)` adds an empty node (attach points: where a plant
sits, a seat, a hook). `m.screen(name, w, h, at, rot)` adds a quad node with its own 0..1 uvs for a live screen.

ZONES name the painted material of each face (tex.ZONES: paint_white, steel, rubber, glass, glow_green, ...); a zone
with cls 'emit' is drawn unlit (it blooms), 'glass' is alpha blended. Everything shares ONE atlas per model.

The pipeline at export: shade smooth with hard edges over 33 degrees; delete faces nobody can see (pressed against
another surface, inside a closed volume, under the ground); unwrap (cylinders, lathes and sweeps come with rolled-out
strip uvs, the rest is smart-projected), scale every island to the model's texel density (a zone may ask for less:
'dens', e.g. the concrete pad at half; undersides get half), put islands under ~2.5 texels (bolt heads, washers,
LEDs) on shared swatch texels, pack (axis aligned; the density drops until it fits max_atlas); rasterise the atlas
(zone, position, normal, distance to the nearest convex / concave edge), bake ambient occlusion by ray casting (a
floor under the model unless ground=False), paint it (tex.paint), patch the PNG into the .glb (one image, nearest
filtering) and quantise the mesh (KHR_mesh_quantization: int16 positions, int8 normals, uint16 uvs), and record the
model in the manifest (public/models/v9/manifest.json and src/models/v9.gen.ts: size, bounds, nodes, anchors,
screens, triangles). The atlas is also written to tools/blender/out/<name>_atlas.png; V9_DEBUG=1 prints packing.
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys
import io

import bpy  # (bmesh and mathutils come with bpy)
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import tex  # noqa: E402

REPO = tex.REPO
OUT = os.path.join(REPO, 'public', 'models', 'v9')
V = Vector
TAU = math.tau
PI = math.pi

# every model exported in this process (build.py writes the manifest)
BUILT: list = []


def _v(p):
    return Vector((float(p[0]), float(p[1]), float(p[2])))


def mat4(at=(0, 0, 0), rot=(0, 0, 0), scale=None):
    """a transform: translate `at`, rotate `rot` (radians, XYZ order like three.js), optional scale (x, y, z)"""
    m = Matrix.Translation(_v(at)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    if scale is not None:
        s = scale if hasattr(scale, '__len__') else (scale, scale, scale)
        m = m @ Matrix.Diagonal((s[0], s[1], s[2], 1.0))
    return m


def look_rot(d, up=(0, 1, 0)):
    """a rotation matrix (3x3) whose local +Y points along d"""
    d = _v(d).normalized()
    u = _v(up)
    if abs(d.dot(u)) > 0.99:
        u = Vector((1, 0, 0))
    x = u.cross(d).normalized()
    z = x.cross(d).normalized()
    return Matrix((x, d, z)).transposed()


# ================================================================================================ Part
class Part:
    """one node of the model: a bmesh built in model space, faces tagged with their zone"""

    def __init__(self, model, name, pivot=(0, 0, 0), parent=None):
        self.model, self.name, self.pivot, self.parent = model, name, _v(pivot), parent
        self.bm = bmesh.new()
        self.zl = self.bm.faces.layers.int.new('zone')
        # strip uvs: faces of cylinders, lathes and sweeps get a rolled-out unwrap in metres here (uvmode 1); the
        # rest is smart-projected at export
        self.uvl = self.bm.loops.layers.uv.new('UVMap')
        self.uvm = self.bm.faces.layers.int.new('uvmode')
        self.gl = self.bm.faces.layers.int.new('grp')  # a bevel rebuilds faces: a group id finds them again
        self.ng = 0
        self.stack = [Matrix.Identity(4)]

    # ---------------------------------------------------------------- transforms
    @property
    def M(self):
        return self.stack[-1]

    class _Ctx:
        def __init__(self, part, m):
            self.part, self.m = part, m

        def __enter__(self):
            self.part.stack.append(self.part.stack[-1] @ self.m)
            return self.part

        def __exit__(self, *a):
            self.part.stack.pop()

    def at(self, at=(0, 0, 0), rot=(0, 0, 0), scale=None):
        """`with part.at((x, y, z), (0, ry, 0)):` builds the block in that local frame (nests)"""
        return Part._Ctx(self, mat4(at, rot, scale))

    def mirrored(self, axis=0):
        """`with part.mirrored(0):` builds the block mirrored across x = 0 (axis 0), y (1) or z (2); windings flip"""
        s = [1.0, 1.0, 1.0]
        s[axis] = -1.0
        return Part._Ctx(self, Matrix.Diagonal((s[0], s[1], s[2], 1.0)))

    def _flip(self):
        return self.M.to_3x3().determinant() < 0

    # ---------------------------------------------------------------- raw geometry
    def poly(self, pts, zone, local=None):
        """a face from model-space points (through the current frame)"""
        M = self.M @ (local or Matrix.Identity(4))
        vs = [self.bm.verts.new(M @ _v(p)) for p in pts]
        if self._flip():
            vs.reverse()
        f = self.bm.faces.new(vs)
        f[self.zl] = self.model.zid(zone)
        return f

    def mesh(self, verts, faces, zone, local=None, zones=None, uvs=None):
        """a mesh from vertex positions and index lists (zones: optional per-face zone list; uvs: optional per-face
        list of (u, v) per corner in metres, or None for a face the exporter should smart-project)"""
        M = self.M @ (local or Matrix.Identity(4))
        vs = [self.bm.verts.new(M @ _v(p)) for p in verts]
        out = []
        flip = self._flip()
        for i, f in enumerate(faces):
            ids = list(reversed(f)) if flip else list(f)
            try:
                face = self.bm.faces.new([vs[k] for k in ids])
            except ValueError:
                continue
            face[self.zl] = self.model.zid(zones[i] if zones else zone)
            fu = uvs[i] if uvs and i < len(uvs) else None
            if fu is not None:
                fu = list(reversed(fu)) if flip else fu
                for lp, uv in zip(face.loops, fu):
                    lp[self.uvl].uv = uv
                face[self.uvm] = 1
            out.append(face)
        return out

    # ---------------------------------------------------------------- primitives (building elements, never a whole model)
    def box(self, size, at=(0, 0, 0), rot=(0, 0, 0), zone='paint_grey', bevel=0.0, seg=1, zones=None, open=()):
        """a box of size (w, h, d) centred at `at`; `bevel` chamfers every edge (metres); `zones` per side:
        dict with keys px nx py ny pz nz; `open` sides to leave out (e.g. ('ny',) for a box sitting on something)"""
        w, h, d = size[0] / 2, size[1] / 2, size[2] / 2
        P = [(-w, -h, -d), (w, -h, -d), (w, h, -d), (-w, h, -d), (-w, -h, d), (w, -h, d), (w, h, d), (-w, h, d)]
        F = {'nz': (0, 3, 2, 1), 'pz': (4, 5, 6, 7), 'ny': (0, 1, 5, 4), 'py': (3, 7, 6, 2), 'nx': (0, 4, 7, 3), 'px': (1, 2, 6, 5)}
        keys = [k for k in F if k not in open]
        fs = self.mesh(P, [F[k] for k in keys], zone, mat4(at, rot), [(zones or {}).get(k, zone) for k in keys])
        if bevel > 0 and not open:
            fs = self.chamfered(fs, bevel, seg)
        return fs

    def cyl(self, r, h, at=(0, 0, 0), rot=(0, 0, 0), zone='steel', sides=8, r2=None, caps=(True, True), bevel=0.0, zcap=None, phase=None):
        """a prism / frustum along local +Y, centred at `at` (r2: top radius); 8 sides reads round at prop scale"""
        r2 = r if r2 is None else r2
        ph = (PI / sides) if phase is None else phase
        pts = []
        for y, rr in ((-h / 2, r), (h / 2, r2)):
            for i in range(sides):
                a = ph + TAU * i / sides
                pts.append((math.cos(a) * rr, y, -math.sin(a) * rr))
        F = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
        Z = [zone] * sides
        c0, c1 = 2 * r * math.sin(PI / sides), 2 * r2 * math.sin(PI / sides)
        sl = math.hypot(h, r2 - r)
        UV = [[((i - sides / 2) * c0, 0), ((i + 1 - sides / 2) * c0, 0), ((i + 1 - sides / 2) * c1, sl), ((i - sides / 2) * c1, sl)] for i in range(sides)] if bevel <= 0 else None
        if caps[0]:
            F.append(tuple(reversed(range(sides))))
            Z.append(zcap or zone)
        if caps[1]:
            F.append(tuple(range(sides, 2 * sides)))
            Z.append(zcap or zone)
        fs = self.mesh(pts, F, zone, mat4(at, rot), Z, UV)
        if bevel > 0 and caps[0] and caps[1]:
            self.chamfer(fs, bevel, 1, only=lambda e: len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5)
        return fs

    def lathe(self, prof, at=(0, 0, 0), rot=(0, 0, 0), zone='steel', sides=10, zones=None, angle=TAU, phase=None):
        """a solid of revolution about local +Y from a profile [(r, y), ...] bottom to top (r = 0 closes a pole);
        zones: one per profile segment"""
        ph = (PI / sides) if phase is None else phase
        full = abs(angle - TAU) < 1e-6
        n = sides if full else sides + 1
        rings, verts = [], []
        for (r, y) in prof:
            if r <= 1e-6:
                rings.append([len(verts)])
                verts.append((0, y, 0))
            else:
                ring = []
                for i in range(n):
                    a = ph + angle * i / sides
                    ring.append(len(verts))
                    verts.append((math.cos(a) * r, y, -math.sin(a) * r))
                rings.append(ring)
        F, Z, UV = [], [], []
        ch = [2 * r * math.sin(angle / sides / 2) for (r, y) in prof]
        vv = [0.0]
        for k in range(1, len(prof)):
            vv.append(vv[-1] + math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]))
        for k in range(len(rings) - 1):
            A, B = rings[k], rings[k + 1]
            zk = zones[k] if zones else zone
            for i in range(sides):
                j = (i + 1) % n if full else i + 1
                if len(A) == 1 and len(B) == 1:
                    continue
                if len(A) == 1:
                    F.append((A[0], B[j], B[i])[::-1])
                    UV.append(None)
                elif len(B) == 1:
                    F.append((A[i], A[j], B[0]))
                    UV.append(None)
                else:
                    F.append((A[i], A[j], B[j], B[i]))
                    u = lambda q, kk: ((q - sides / 2) * ch[kk], vv[kk])
                    UV.append([u(i, k), u(i + 1, k), u(i + 1, k + 1), u(i, k + 1)])
                Z.append(zk)
        return self.mesh(verts, F, zone, mat4(at, rot), Z, UV)

    def sweep(self, prof, path, zone='steel', closed_prof=True, closed_path=False, caps=True, up=(0, 1, 0), zones=None, scale=None):
        """sweep a 2D profile [(x, y), ...] (x across, y 'up') along a polyline path (mitred joints); `scale`: per
        path point profile scale. The building block for pipes, hoses, cables, rails, mouldings and frames."""
        path = [_v(p) for p in path]
        n = len(path)
        if n < 2:
            return []
        upv = _v(up)
        frames = []
        u = None
        tp = None
        for i in range(n):
            if closed_path:
                t0 = (path[i] - path[i - 1]).normalized()
                t1 = (path[(i + 1) % n] - path[i]).normalized()
            else:
                t0 = (path[i] - path[max(0, i - 1)]).normalized() if i > 0 else (path[1] - path[0]).normalized()
                t1 = (path[min(n - 1, i + 1)] - path[i]).normalized() if i < n - 1 else t0
            t = (t0 + t1)
            t = t.normalized() if t.length > 1e-6 else t1
            if u is None:
                # the first frame from `up`; then parallel transport (no twist through vertical runs)
                u = upv - t * upv.dot(t)
                if u.length < 1e-4:
                    alt = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
                    u = alt - t * alt.dot(t)
            else:
                u = tp.rotation_difference(t) @ u
                u = u - t * u.dot(t)
            u.normalize()
            tp = t
            x = u.cross(t).normalized()
            # mitre: stretch across the bend
            k = 1.0 / max(0.35, t0.dot(t)) if i not in (0, n - 1) or closed_path else 1.0
            frames.append((x, u, t, k, t0))
        verts, F, Z = [], [], []
        m = len(prof)
        for i, p in enumerate(path):
            x, u, t, k, t0 = frames[i]
            s = scale[i] if scale else 1.0
            for (px, py) in prof:
                off = x * px * s + u * py * s
                # stretch the component along the bend direction
                b = (t0 - t * t0.dot(t))
                if b.length > 1e-6 and k != 1.0:
                    b.normalize()
                    off = off + b * off.dot(b) * (k - 1.0)
                verts.append(tuple(p + off))
        segs = n if closed_path else n - 1
        pm = m if closed_prof else m - 1
        UV = []
        # rolled-out strips: u along the profile, v along the path (metres)
        su = [0.0]
        for j in range(m):
            a2, b2 = prof[j], prof[(j + 1) % m]
            su.append(su[-1] + math.hypot(b2[0] - a2[0], b2[1] - a2[1]))
        sv = [0.0]
        for i in range(n if closed_path else n - 1):
            sv.append(sv[-1] + (path[(i + 1) % n] - path[i]).length)
        sk = lambda i: (scale[i % n] if scale else 1.0)
        # a strip restarts (a uv seam) at sharp corners and every 2.4 m, so no island outgrows the atlas
        base = [0.0] * (segs + 1)
        b0 = 0.0
        for i in range(segs):
            if i > 0:
                ta = (path[i] - path[i - 1]).normalized()
                tb = (path[(i + 1) % n] - path[i]).normalized()
                if ta.dot(tb) < 0.64 or sv[i] - b0 > 2.4:
                    b0 = sv[i]
            base[i] = b0
        for i in range(segs):
            a, b = i * m, ((i + 1) % n) * m
            sv0, sv1 = sv[i] - base[i], sv[i + 1] - base[i]
            for j in range(pm):
                j2 = (j + 1) % m
                F.append((a + j, a + j2, b + j2, b + j))
                Z.append(zones[j] if zones else zone)
                UV.append([((su[j] - su[m] / 2) * sk(i), sv0), ((su[j + 1] - su[m] / 2) * sk(i), sv0),
                           ((su[j + 1] - su[m] / 2) * sk(i + 1), sv1), ((su[j] - su[m] / 2) * sk(i + 1), sv1)])
        if caps and closed_prof and not closed_path:
            F.append(tuple(reversed(range(m))))
            Z.append(zone)
            UV.append(None)
            F.append(tuple((n - 1) * m + j for j in range(m)))
            Z.append(zone)
            UV.append(None)
        return self.mesh(verts, F, zone, None, Z, UV)

    def tube(self, path, r, zone='steel', sides=6, bend=0.0, caps=True, closed=False, r_end=None):
        """a round tube along a polyline: pipes, rails, handles, hoses (bend: corner radius, rounds every corner)"""
        pts = round_corners(path, bend, 3) if bend > 0 else [_v(p) for p in path]
        prof = [(math.cos(PI / sides + TAU * i / sides) * r, math.sin(PI / sides + TAU * i / sides) * r) for i in range(sides)]
        sc = None
        if r_end is not None:
            sc = [1 + (r_end / r - 1) * i / max(1, len(pts) - 1) for i in range(len(pts))]
        return self.sweep(prof, pts, zone, True, closed, caps, scale=sc)

    def hose(self, ctrl, r, zone='rubber', sides=None, seg=4):
        """a smooth hose or cable through control points (Catmull-Rom); thin ones get fewer sides"""
        return self.tube(spline(ctrl, seg), r, zone, sides or (5 if r < 0.02 else 6))

    def cable(self, a, b, r=0.012, sag=0.15, zone='cable_black', sides=5, seg=8):
        """a cable hanging between two points"""
        a, b = _v(a), _v(b)
        pts = [a.lerp(b, i / seg) - Vector((0, sag * 4 * (i / seg) * (1 - i / seg), 0)) for i in range(seg + 1)]
        return self.tube(pts, r, zone, sides)

    def prism(self, poly2d, depth, at=(0, 0, 0), rot=(0, 0, 0), zone='paint_grey', bevel=0.0, zones=None):
        """extrude a 2D outline (x, y; counter-clockwise) along local +Z by depth, centred: brackets, gussets,
        door leaves with cut corners, sign plates, profiles"""
        n = len(poly2d)
        d = depth / 2
        verts = [(x, y, -d) for x, y in poly2d] + [(x, y, d) for x, y in poly2d]
        F = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        Z = [zone, zone]
        for i in range(n):
            j = (i + 1) % n
            F.append((i, j, n + j, n + i))
            Z.append(zones[i] if zones else zone)
        if zones and len(zones) > n:
            Z[0], Z[1] = zones[n], zones[n + 1] if len(zones) > n + 1 else zones[n]
        fs = self.mesh(verts, F, zone, mat4(at, rot), Z)
        if bevel > 0:
            fs = self.chamfered(fs, bevel)
        return fs

    def loft(self, sections, zone='paint_grey', caps=(True, True), closed=True, zones=None):
        """skin a list of cross-sections (each a list of model-space points, equal counts): hulls, seats, bodies"""
        m = len(sections[0])
        verts = [tuple(_v(p)) for s in sections for p in s]
        F, Z = [], []
        pm = m if closed else m - 1
        for i in range(len(sections) - 1):
            for j in range(pm):
                j2 = (j + 1) % m
                F.append((i * m + j, i * m + j2, (i + 1) * m + j2, (i + 1) * m + j))
                Z.append(zones[i] if zones else zone)
        if caps[0] and closed:
            F.append(tuple(reversed(range(m))))
            Z.append(zone)
        if caps[1] and closed:
            k = len(sections) - 1
            F.append(tuple(k * m + j for j in range(m)))
            Z.append(zone)
        return self.mesh(verts, F, zone, None, Z)

    # ---------------------------------------------------------------- operations on faces
    def chamfered(self, faces, w, seg=1, only=None):
        """chamfer a face set and return the set's faces as they are after it (bmesh's bevel rebuilds them)"""
        self.ng += 1
        g = self.ng
        for f in faces:
            if f.is_valid:
                f[self.gl] = g
        made = set(self.chamfer(faces, w, seg, only))
        return [f for f in self.bm.faces if f[self.gl] == g and f not in made]

    def chamfer(self, faces, w, seg=1, only=None):
        """bevel the edges of a face set (a 1-segment bevel is a chamfer: the hard-surface look); returns the new
        chamfer faces (use chamfered() for the set's own faces afterwards)"""
        edges = {e for f in faces if f.is_valid for e in f.edges}
        if only:
            edges = {e for e in edges if only(e)}
        if not edges:
            return []
        zmap = {}
        for f in faces:
            if f.is_valid:
                for e in f.edges:
                    zmap.setdefault(e.index if False else id(e), f[self.zl])
        r = bmesh.ops.bevel(self.bm, geom=list(edges), offset=w, offset_type='OFFSET', segments=seg, profile=0.5,
                            affect='EDGES', clamp_overlap=True, loop_slide=True)
        for f in r.get('faces', []):
            # a bevel face takes the zone of a neighbour across one of its long edges
            best = None
            for e in f.edges:
                for g in e.link_faces:
                    if g is not f and g not in r['faces']:
                        best = g[self.zl]
                        break
                if best is not None:
                    break
            if best is not None:
                f[self.zl] = best
        return r.get('faces', [])

    def inset(self, faces, thick, depth=0.0, zone=None, individual=True):
        """inset faces (a frame round each) and push them in (depth < 0) or out: panels, recesses, raised plates;
        returns the inner faces (zone: retag them)"""
        if individual:
            r = bmesh.ops.inset_individual(self.bm, faces=list(faces), thickness=thick, depth=depth, use_even_offset=True)
        else:
            r = bmesh.ops.inset_region(self.bm, faces=list(faces), thickness=thick, depth=depth, use_even_offset=True)
        side = r.get('faces', [])
        for f in side:
            best = None
            for e in f.edges:
                for g in e.link_faces:
                    if g is not f and g not in side:
                        best = g[self.zl]
                if best is not None:
                    break
            if best is not None:
                f[self.zl] = best
        if zone is not None:
            for f in faces:
                if f.is_valid:
                    f[self.zl] = self.model.zid(zone)
        return [f for f in faces if f.is_valid]

    def extrude(self, faces, dist, zone=None, side_zone=None):
        """push faces out along their normals by dist (a new cap and side walls); returns the new cap faces"""
        r = bmesh.ops.extrude_discrete_faces(self.bm, faces=list(faces))
        out = r['faces']
        for f in out:
            n = f.normal.copy()
            for v in f.verts:
                v.co += n * dist
            if zone is not None:
                f[self.zl] = self.model.zid(zone)
            if side_zone is not None:
                for e in f.edges:
                    for g in e.link_faces:
                        if g is not f:
                            g[self.zl] = self.model.zid(side_zone)
        return out

    def grid_split(self, faces, nu, nv):
        """split each (planar quad) face into nu x nv cells; returns the cells"""
        out = []
        for f in list(faces):
            if not f.is_valid or len(f.verts) != 4:
                out.append(f)
                continue
            z = f[self.zl]
            c = [v.co.copy() for v in f.verts]
            self.bm.faces.remove(f)
            vs = {}
            for i in range(nu + 1):
                for j in range(nv + 1):
                    a = c[0].lerp(c[1], i / nu)
                    b = c[3].lerp(c[2], i / nu)
                    vs[i, j] = self.bm.verts.new(a.lerp(b, j / nv))
            for i in range(nu):
                for j in range(nv):
                    g = self.bm.faces.new((vs[i, j], vs[i + 1, j], vs[i + 1, j + 1], vs[i, j + 1]))
                    g[self.zl] = z
                    out.append(g)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        return [f for f in out if f.is_valid]

    def side(self, faces, n):
        """the faces of a set whose normal points along n (model space), e.g. side(fs, (0, 0, 1)) = the fronts"""
        n = _v(n).normalized()
        return [f for f in faces if f.is_valid and f.normal.normalized().dot(n) > 0.9]

    # ---------------------------------------------------------------- hardware (small real parts)
    def bolt(self, at, normal=(0, 0, 1), size=0.018, zone='steel_dark', washer=False):
        """a hex bolt head standing on a surface (16 triangles; a washer under it on request)"""
        R = look_rot(normal).to_4x4()
        with self.at(at):
            self.stack.append(self.M @ R)
            w = size * 0.12 if washer else 0.0
            if washer:
                self.cyl(size * 0.75, w, (0, w / 2, 0), zone=zone, sides=8, caps=(False, True))
            self.cyl(size * 0.5, size * 0.38, (0, w + size * 0.19, 0), zone=zone, sides=6, phase=0, caps=(False, True))
            self.stack.pop()

    def bolts(self, pts, normal=(0, 0, 1), size=0.018, zone='steel_dark'):
        for p in pts:
            self.bolt(p, normal, size, zone)

    def handle(self, a, b, r=0.011, out=0.04, zone='steel', normal=(0, 0, 1)):
        """a bar grab handle from a to b standing `out` off the surface (two standoffs)"""
        a, b, n = _v(a), _v(b), _v(normal).normalized()
        self.tube([a, a + n * out, b + n * out, b], r, zone, 6, bend=min(out * 0.6, (b - a).length * 0.2))
        for p in (a, b):
            self.cyl(r * 1.9, 0.008, tuple(p + n * 0.004), rot=_rot_to(n), zone=zone, sides=6)

    def knob(self, at, r=0.02, depth=0.02, normal=(0, 0, 1), zone='plastic_black'):
        R = _rot_to(normal)
        p = _v(at) + _v(normal).normalized() * depth / 2
        self.cyl(r, depth, tuple(p), R, zone, sides=8, r2=r * 0.85)

    def foot(self, at, r=0.03, h=0.03, zone='rubber'):
        """a levelling foot: a threaded stem on a rubber pad"""
        x, y, z = at
        self.cyl(r, h * 0.45, (x, y + h * 0.225, z), zone=zone, sides=8, r2=r * 0.8)
        self.cyl(r * 0.3, h * 0.6, (x, y + h * 0.75, z), zone='steel', sides=6)

    def caster(self, at, r=0.035, zone='rubber', fork='steel_dark'):
        """a swivel caster: top plate, offset fork, wheel (its axle along x)"""
        x, y, z = at
        self.box((r * 1.8, 0.008, r * 1.8), (x, y + 2 * r + 0.026, z), zone=fork)
        self.cyl(r * 0.35, 0.02, (x, y + 2 * r + 0.012, z), zone=fork, sides=6)
        for s in (-1, 1):
            self.box((0.006, r * 1.4, r * 0.9), (x + s * r * 0.55, y + r * 1.25, z - r * 0.3), zone=fork, rot=(0.3, 0, 0))
        self.cyl(r, r * 0.8, (x, y + r, z - r * 0.4), rot=(0, 0, PI / 2), zone=zone, sides=8)

    def grille(self, w, h, at, rot=(0, 0, 0), zone='steel_dark', slats=None, depth=0.012, frame='paint_dark'):
        """a louvred vent: a frame and angled slats"""
        n = slats or max(3, int(h / 0.05))
        with self.at(at, rot):
            t = 0.014
            self.box((w, t, depth), (0, h / 2 - t / 2, 0), zone=frame)
            self.box((w, t, depth), (0, -h / 2 + t / 2, 0), zone=frame)
            self.box((t, h, depth), (-w / 2 + t / 2, 0, 0), zone=frame)
            self.box((t, h, depth), (w / 2 - t / 2, 0, 0), zone=frame)
            for i in range(n):
                y = -h / 2 + t + (h - 2 * t) * (i + 0.5) / n
                self.box((w - 2 * t, 0.004, depth * 1.3), (0, y, -depth * 0.1), rot=(-0.6, 0, 0), zone=zone)
            self.box((w - 2 * t, h - 2 * t, 0.003), (0, 0, -depth / 2), zone='rubber')

    def led(self, at, size=0.012, color='green', normal=(0, 0, 1)):
        R = _rot_to(normal)
        self.cyl(size * 0.5, size * 0.6, tuple(_v(at) + _v(normal).normalized() * size * 0.3), R, 'glow_' + color, sides=6)

    def ibeam(self, a, b, w=0.08, h=0.12, t=0.008, zone='paint_dark', up=(0, 1, 0)):
        prof = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + t), (t / 2, -h / 2 + t), (t / 2, h / 2 - t), (w / 2, h / 2 - t),
                (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - t), (-t / 2, h / 2 - t), (-t / 2, -h / 2 + t), (-w / 2, -h / 2 + t)]
        return self.sweep(prof, [a, b], zone, up=up)

    def channel(self, a, b, w=0.05, h=0.08, t=0.006, zone='paint_dark', up=(0, 1, 0)):
        """a C channel (open to local +x)"""
        prof = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + t), (-w / 2 + t, -h / 2 + t), (-w / 2 + t, h / 2 - t), (w / 2, h / 2 - t), (w / 2, h / 2), (-w / 2, h / 2)]
        return self.sweep(prof, [a, b], zone, up=up)

    def angle(self, a, b, w=0.04, t=0.005, zone='paint_dark', up=(0, 1, 0)):
        """an L angle"""
        prof = [(0, 0), (w, 0), (w, t), (t, t), (t, w), (0, w)]
        return self.sweep(prof, [a, b], zone, up=up)

    def square_tube(self, a, b, s=0.04, zone='paint_dark', bevel=0.004, up=(0, 1, 0)):
        """a square / box section tube from a to b (welded frames): chamfered corners"""
        h, c = s / 2, bevel
        prof = [(-h + c, -h), (h - c, -h), (h, -h + c), (h, h - c), (h - c, h), (-h + c, h), (-h, h - c), (-h, -h + c)] if c > 0 else [(-h, -h), (h, -h), (h, h), (-h, h)]
        return self.sweep(prof, [a, b], zone, up=up)

    def frame(self, pts, s=0.04, zone='paint_dark', closed=True, bevel=0.004, up=(0, 0, 1)):
        """a welded frame of square tube through corner points"""
        h, c = s / 2, bevel
        prof = [(-h + c, -h), (h - c, -h), (h, -h + c), (h, h - c), (h - c, h), (-h + c, h), (-h, h - c), (-h, -h + c)]
        return self.sweep(prof, pts, zone, closed_path=closed, caps=not closed, up=up)


def _rot_to(n):
    """Euler (XYZ) turning local +Y to n"""
    return look_rot(n).to_euler('XYZ')[:]


def round_corners(path, r, seg=3):
    """replace every interior corner of a polyline with a small arc of radius ~r"""
    P = [_v(p) for p in path]
    if len(P) < 3 or r <= 0:
        return P
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        d0, d1 = (b - a), (c - b)
        rr = min(r, d0.length * 0.45, d1.length * 0.45)
        p0, p1 = b - d0.normalized() * rr, b + d1.normalized() * rr
        for k in range(seg + 1):
            t = k / seg
            out.append((p0 * (1 - t) + b * t) * (1 - t) + (b * (1 - t) + p1 * t) * t)
    out.append(P[-1])
    return out


def spline(ctrl, seg=6):
    """Catmull-Rom through control points"""
    P = [_v(p) for p in ctrl]
    if len(P) < 3:
        return P
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(seg):
            t = k / seg
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return out


def arc(c, r, a0, a1, n=8, plane='xz', y=0.0):
    """points on an arc (plane xz: around +Y at height y; xy: in the front plane)"""
    c = _v(c)
    out = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        if plane == 'xz':
            out.append(c + Vector((math.cos(a) * r, y, -math.sin(a) * r)))
        else:
            out.append(c + Vector((math.cos(a) * r, math.sin(a) * r, 0)))
    return out


def rect(w, h, cx=0.0, cy=0.0, cut=0.0):
    """a 2D rectangle outline (ccw) for prism(); `cut` chamfers the corners"""
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    if cut <= 0:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    c = cut
    return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]


# ================================================================================================ Model
class Model:
    """one exported model (see the module header)"""

    def __init__(self, name, density=32, max_atlas=256, ground=True, seed=1, ao_dist=0.45, ao_rays=12, notes=''):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name, self.density, self.max_atlas, self.ground, self.seed = name, density, max_atlas, ground, seed
        self.ao_dist, self.ao_rays, self.notes = ao_dist, ao_rays, notes
        self.zones: list = []
        self.znames: dict = {}
        self.parts: dict = {}
        self.order: list = []
        self.anchors: dict = {}
        self.screens: dict = {}
        self.decals: list = []
        self.dots: list = []
        self.body = self.part('body')

    def zid(self, z):
        """a zone id for a zone name (or a spec dict: an inline custom zone)"""
        if isinstance(z, dict):
            key = 'z%d' % len(self.zones)
            self.zones.append(z)
            self.znames[key] = len(self.zones) - 1
            return self.znames[key]
        if z not in self.znames:
            if z not in tex.ZONES:
                raise KeyError('unknown zone %r (tex.ZONES)' % z)
            self.zones.append(tex.ZONES[z])
            self.znames[z] = len(self.zones) - 1
        return self.znames[z]

    def part(self, name, pivot=(0, 0, 0), parent='body'):
        """a separate node (animated piece); built in model space, its origin at `pivot`"""
        p = Part(self, name, pivot, None if name == 'body' else parent)
        self.parts[name] = p
        self.order.append(name)
        return p

    def anchor(self, name, at, rot=(0, 0, 0), parent='body'):
        """an empty node: an attach point the game finds by name (also in the manifest)"""
        self.anchors[name] = dict(at=list(map(float, at)), rot=list(map(float, rot)), parent=parent)

    def screen(self, name, w, h, at, rot=(0, 0, 0), parent='body'):
        """a quad node with its own 0..1 uvs where the game puts a live screen texture (faces local +Z)"""
        self.screens[name] = dict(w=w, h=h, at=list(map(float, at)), rot=list(map(float, rot)), parent=parent)

    def decal(self, kind, at, normal=(0, 0, 1), size=(0.2, 0.1), up=(0, 1, 0), **kw):
        """a projected decal (tex._decal): kind text | stencil | hazard | band | grille | warn | gauge | arrow | leds;
        fg / bg colours (0xRRGGBB, master palette), text, scale (font px), worn 0..1, depth (metres), zones"""
        d = dict(kind=kind, at=tuple(map(float, at)), normal=tuple(map(float, normal)), up=tuple(map(float, up)), size=size)
        if 'zones' in kw:
            kw['zones'] = [self.znames[z] for z in kw['zones'] if z in self.znames]
        d.update(kw)
        self.decals.append(d)

    def rivets(self, pts, **kw):
        """rivet / small bolt dots painted at model-space points"""
        self.dots.append(dict(pts=[tuple(map(float, p)) for p in pts], **kw))

    def rivet_line(self, a, b, step=0.06, inset=0.0, **kw):
        a, b = _v(a), _v(b)
        n = max(1, int((b - a).length / step))
        self.rivets([tuple(a.lerp(b, (i + 0.5) / n)) for i in range(n)], **kw)

    # ---------------------------------------------------------------- export
    def export(self, preview=False, decimate=None):
        """decimate (art bible 4.1, flora and props only): keep about this share of the faces (0.7-0.8), collapsed
        after the atlas is laid out (the uvs ride along) and shaded flat, so a smooth prop reads low poly"""
        os.makedirs(OUT, exist_ok=True)
        obs = self._objects()
        atlas_obs = [o for o in obs if o.type == 'MESH' and not o.get('screen')]
        if decimate is None:
            decimate = getattr(self, 'decimate', None)
        size, dens = self._uv(atlas_obs)
        buf = self._raster(atlas_obs, size, dens)
        rgba = tex.paint(buf, self.zones, self.decals, self.dots, dens, self.seed)
        png = _png(rgba)
        self._materials(obs)
        if decimate and 0 < decimate < 1:
            for o in atlas_obs:
                if len(o.data.polygons) < 24:
                    continue
                md = o.modifiers.new('decimate', 'DECIMATE')
                md.decimate_type = 'COLLAPSE'
                md.ratio = float(decimate)
                md.use_collapse_triangulate = False
                for f in o.data.polygons:
                    f.use_smooth = False
        path = os.path.join(OUT, self.name + '.glb')
        for o in bpy.data.objects:
            o.select_set(o in obs or o.type == 'EMPTY')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_apply=True,
                                  export_yup=False, export_texcoords=True, export_normals=True, export_tangents=False,
                                  export_materials='EXPORT', export_animations=False, export_cameras=False,
                                  export_lights=False, export_extras=False)
        _patch_glb(path, png)
        info = self._info(obs, size, dens, path)
        BUILT.append(info)
        # the atlas also lands in tools/blender/out (git-ignored) to look at
        os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
        with open(os.path.join(HERE, 'out', self.name + '_atlas.png'), 'wb') as f:
            f.write(png)
        print('  %-22s %5d tris  atlas %dx%d @%d px/m  %5.1f KB' % (self.name, info['tris'], size, size, dens, info['bytes'] / 1024))
        return info

    def _objects(self):
        coll = bpy.context.scene.collection
        made = {}
        for name in self.order:
            p = self.parts[name]
            bm = p.bm
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            for v in bm.verts:
                v.co -= p.pivot
            me = bpy.data.meshes.new('m_' + name)
            bm.to_mesh(me)
            bm.free()
            ob = bpy.data.objects.new(name, me)
            coll.objects.link(ob)
            made[name] = ob
            ob['pivot'] = list(p.pivot)
        for name in self.order:
            p, ob = self.parts[name], made[name]
            ob.location = p.pivot
            if p.parent:
                par = made[p.parent]
                ob.parent = par
                ob.location = p.pivot - self.parts[p.parent].pivot
        for name, a in self.anchors.items():
            e = bpy.data.objects.new(name, None)
            coll.objects.link(e)
            par = made.get(a['parent'], made['body'])
            e.parent = par
            e.location = _v(a['at']) - _v(par['pivot'])
            e.rotation_euler = a['rot']
            made[name] = e
        for name, s in self.screens.items():
            me = bpy.data.meshes.new('m_' + name)
            w, h = s['w'] / 2, s['h'] / 2
            me.from_pydata([(-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0)], [], [(0, 1, 2, 3)])
            uv = me.uv_layers.new(name='UVMap')
            for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
                uv.data[i].uv = c
            ob = bpy.data.objects.new(name, me)
            coll.objects.link(ob)
            par = made.get(s['parent'], made['body'])
            ob.parent = par
            ob.location = _v(s['at']) - _v(par['pivot'])
            ob.rotation_euler = s['rot']
            ob['screen'] = 1
            made[name] = ob
        bpy.context.view_layer.update()
        # smooth with hard edges (faceted where the angle is real)
        for ob in made.values():
            if ob.type == 'MESH' and not ob.get('screen'):
                me = ob.data
                for f in me.polygons:
                    f.use_smooth = True
                me.set_sharp_from_angle(angle=math.radians(33))
        self.objs = made
        return list(made.values())

    def _hidden(self, obs):
        """faces nobody sees: pressed against another surface (a box standing on the pad), inside a closed volume (a
        pipe end in a wall) or under the ground. They keep their geometry but take no texels."""
        allv, allp, owner, nrm = [], [], [], []
        for oi, o in enumerate(obs):
            mw = o.matrix_world
            n3 = mw.to_3x3()
            co = [mw @ v.co for v in o.data.vertices]
            off = len(allv)
            allv += [tuple(c) for c in co]
            for p in o.data.polygons:
                allp.append([off + i for i in p.vertices])
                owner.append((oi, p.index))
                nrm.append((n3 @ p.normal).normalized())
        bvh = BVHTree.FromPolygons(allv, allp, all_triangles=False)
        hid = set()
        for gi, (oi, pi) in enumerate(owner):
            vs = [Vector(allv[k]) for k in allp[gi]]
            n = nrm[gi]
            if max(v.y for v in vs) < 0.002 and n.y < -0.5:
                hid.add((oi, pi))
                continue
            c = sum(vs, Vector()) / len(vs)
            pts = [c] + [c.lerp(v, 0.7) for v in vs[:4]]
            ok = True
            for q in pts:
                touch = any(j != gi and nrm[j].dot(n) < -0.5 for (_, _, j, _) in bvh.find_nearest_range(q, 0.003))
                if touch:
                    continue
                hit, hn, j, d = bvh.ray_cast(q + n * 0.001, n, 3.0)
                if hit is not None and nrm[j].dot(n) > 0.2:
                    continue
                ok = False
                break
            if ok:
                hid.add((oi, pi))
        return hid

    def _uv(self, obs):
        """smart-project every mesh at one texel density, pack the visible faces, and put hidden faces and faces under
        about a texel (bolt heads, washers, LEDs) on shared swatch texels: one per zone and facing, so hardware costs
        no atlas space"""
        if not obs:
            return 32, self.density
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.context.tool_settings.mesh_select_mode = (False, False, True)
        # faces nobody can see go: fewer triangles, no texels
        hid = self._hidden(obs)
        for oi, o in enumerate(obs):
            dead = [pi for (j, pi) in hid if j == oi]
            if dead and len(dead) < len(o.data.polygons):
                bm = bmesh.new()
                bm.from_mesh(o.data)
                bm.faces.ensure_lookup_table()
                bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context='FACES_ONLY')
                bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
                bm.to_mesh(o.data)
                bm.free()
        self.culled = len(hid)
        hid = set()
        strip = lambda o: o.data.attributes['uvmode'].data if 'uvmode' in o.data.attributes else None
        for o in obs:
            sl = strip(o)
            for v in o.data.vertices:
                v.select = False
            for e in o.data.edges:
                e.select = False
            for f in o.data.polygons:
                f.select = not (sl and sl[f.index].value)
        any_smart = any(f.select for o in obs for f in o.data.polygons)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_mode(type='FACE')
        if any_smart:
            bpy.ops.uv.smart_project(angle_limit=math.radians(52), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')

        def area2(o, f):
            uv = o.data.uv_layers.active.data
            pts = [uv[li].uv for li in f.loop_indices]
            return abs(sum(pts[i].x * pts[(i + 1) % len(pts)].y - pts[(i + 1) % len(pts)].x * pts[i].y for i in range(len(pts)))) / 2

        # smart-projected faces to metres (their islands share one scale); strip faces are in metres already
        smart = [(o, f) for o in obs for f in o.data.polygons if not (strip(o) and strip(o)[f.index].value)]
        a3 = sum(f.area for o, f in smart)
        a2 = sum(area2(o, f) for o, f in smart)
        k0 = math.sqrt(a3 / max(1e-9, a2)) if smart else 1.0  # metres per uv unit now
        for o in obs:
            sl = strip(o)
            uv = o.data.uv_layers.active.data
            for f in o.data.polygons:
                if not (sl and sl[f.index].value):
                    for li in f.loop_indices:
                        uv[li].uv = uv[li].uv * k0
        dens = self.density
        size = 32
        vis3 = sum(f.area for oi, o in enumerate(obs) for f in o.data.polygons if (oi, f.index) not in hid)
        while size * size < vis3 * dens * dens * 1.6 and size < self.max_atlas:
            size *= 2
        islands = [_islands(o.data) for o in obs]
        # sparse islands (chamfer strips meeting at a corner make a long thin L or diagonal: a big empty box) are
        # split into their faces, which pack tight once each is turned square to the axes
        split = False
        for o, isl in zip(obs, islands):
            uv = o.data.uv_layers.active.data
            for fs, (w, h) in isl:
                if len(fs) < 2 or w * h < 1e-6:
                    continue
                fa = sum(area2(o, o.data.polygons[fi]) for fi in fs)
                if fa / (w * h) < 0.3:
                    split = True
                    for k, fi in enumerate(fs):
                        for li in o.data.polygons[fi].loop_indices:
                            uv[li].uv = uv[li].uv + Vector((50.0 + 7.0 * k, 50.0))
        if split:
            islands = [_islands(o.data) for o in obs]
        # zones with a texel-density factor (tex zone 'dens', e.g. the concrete pad at half) shrink their islands
        for o, isl in zip(obs, islands):
            zl = o.data.attributes['zone'].data
            uv = o.data.uv_layers.active.data
            n3 = o.matrix_world.to_3x3()
            for k, (fs, (w, h)) in enumerate(isl):
                f = min(self.zones[zl[fi].value].get('dens', 1.0) for fi in fs)
                # undersides are seldom seen from a game camera: half density
                if all((n3 @ o.data.polygons[fi].normal).y < -0.6 for fi in fs):
                    f = min(f, 0.5)
                if f != 1.0:
                    for fi in fs:
                        for li in o.data.polygons[fi].loop_indices:
                            uv[li].uv = uv[li].uv * f
                    isl[k] = (fs, (w * f, h * f))
        orig = [[d.uv.copy() for d in o.data.uv_layers.active.data] for o in obs]
        while True:
            sc = dens / size  # uv units per metre for the target density
            for o, uv0 in zip(obs, orig):
                for d, u in zip(o.data.uv_layers.active.data, uv0):
                    d.uv = u * sc
            # tiny islands (bolt heads, washers, small knobs: under ~2.5 texels both ways) go to swatch texels
            tiny = set()
            for oi, isl in enumerate(islands):
                for faces, (w, h) in isl:
                    if w * dens < 2.5 and h * dens < 2.5:
                        tiny.update((oi, fi) for fi in faces)
            for oi, o in enumerate(obs):
                for v in o.data.vertices:
                    v.select = False
                for e in o.data.edges:
                    e.select = False
                for f in o.data.polygons:
                    f.select = (oi, f.index) not in tiny
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_mode(type='FACE')
            bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', scale=False, margin_method='ADD', margin=1.5 / size, shape_method='CONCAVE')
            bpy.ops.object.mode_set(mode='OBJECT')
            hi = 0.0
            occ = np.zeros((size, size), bool)
            for oi, o in enumerate(obs):
                uv = o.data.uv_layers.active.data
                for f in o.data.polygons:
                    if (oi, f.index) in tiny:
                        continue
                    us = [uv[li].uv for li in f.loop_indices]
                    x0, x1 = min(u.x for u in us), max(u.x for u in us)
                    y0, y1 = min(u.y for u in us), max(u.y for u in us)
                    hi = max(hi, x1, y1)
                    occ[max(0, int((1 - y1) * size) - 1):int((1 - y0) * size) + 2, max(0, int(x0 * size) - 1):int(x1 * size) + 2] = True
            spots = None
            if hi <= 1.0001:
                # swatch texels for the tiny faces: one per (zone, facing), each in a free 3x3 cell
                keys = {}
                for oi, o in enumerate(obs):
                    zl = o.data.attributes['zone'].data
                    for f in o.data.polygons:
                        if (oi, f.index) in tiny:
                            n = (o.matrix_world.to_3x3() @ f.normal).normalized()
                            keys.setdefault((zl[f.index].value, 0 if n.y > 0.6 else 2 if n.y < -0.6 else 1), []).append((oi, f.index))
                free = [(y, x) for y in range(size - 2, 0, -3) for x in range(size - 2, 0, -3) if not occ[y - 1:y + 2, x - 1:x + 2].any()]
                if len(free) >= len(keys):
                    spots = dict(zip(keys, free))
            if os.environ.get('V9_DEBUG'):
                ua = sum(area2(o, f) for oi, o in enumerate(obs) for f in o.data.polygons if (oi, f.index) not in tiny)
                bb = 0.0
                nis = 0
                big = []
                for oi, (o, isl) in enumerate(zip(obs, islands)):
                    uvd = o.data.uv_layers.active.data
                    for fs, _ in isl:
                        if (oi, fs[0]) in tiny:
                            continue
                        us = [uvd[li].uv for fi in fs for li in o.data.polygons[fi].loop_indices]
                        w_ = max(u.x for u in us) - min(u.x for u in us)
                        h_ = max(u.y for u in us) - min(u.y for u in us)
                        bb += (w_ + 1.5 / size) * (h_ + 1.5 / size)
                        nis += 1
                        fa = sum(area2(o, o.data.polygons[fi]) for fi in fs)
                        zl_ = o.data.attributes['zone'].data
                        big.append((round(w_ * h_ - fa, 4), o.name, len(fs), round(w_ * size), round(h_ * size), round(fa / max(1e-9, w_ * h_), 2), [k for k, v in self.znames.items() if v == zl_[fs[0]].value][0]))
                big.sort(reverse=True)
                print('    pack: dens %.1f size %d hi %.3f used %.2f aabb %.2f islands %d occ %.2f swatches %s' % (dens, size, hi, ua, bb, nis, occ.mean(), spots is not None))
                print('      most wasted', big[:12])
            if spots is not None:
                break
            if size < self.max_atlas:
                size *= 2
            else:
                dens *= 0.95
                print('    (%s: density lowered to %.1f px/m to fit %d)' % (self.name, dens, size))
        # collapse each tiny face onto its swatch texel; remember a sample point and normal for the raster
        self.swatches = []
        for (z, fb), (ty, tx) in spots.items():
            members = keys[(z, fb)]
            oi, pi = next(((o, p) for o, p in members if (o, p) not in hid), members[0])
            o = obs[oi]
            f = o.data.polygons[pi]
            n = (o.matrix_world.to_3x3() @ f.normal).normalized()
            self.swatches.append((tx, ty, z, tuple(o.matrix_world @ f.center + n * 0.004), tuple(n)))
            cu, cv = (tx + 0.5) / size, 1 - (ty + 0.5) / size
            for oi2, pi2 in members:
                uv = obs[oi2].data.uv_layers.active.data
                for li in obs[oi2].data.polygons[pi2].loop_indices:
                    uv[li].uv = (cu, cv)
        n_t = sum(len(v) for v in keys.values())
        print('    (%s: %d hidden faces culled; %d small faces on %d swatch texels; %.1f m2 visible)' % (self.name, self.culled, n_t, len(spots), vis3))
        self.atlas = size
        return size, dens

    def _raster(self, obs, S, dens):
        zone = np.full((S, S), -1, np.int32)
        pos = np.zeros((S, S, 3), np.float32)
        nrm = np.zeros((S, S, 3), np.float32)
        face = np.zeros((S, S), np.int64)
        dcv = np.full((S, S), 9.0, np.float32)
        dcc = np.full((S, S), 9.0, np.float32)
        exact = np.zeros((S, S), bool)
        allv, allp = [], []
        fbase = 0
        for o in obs:
            me = o.data
            mw = o.matrix_world
            co = [mw @ v.co for v in me.vertices]
            zl = me.attributes['zone'].data if 'zone' in me.attributes else None
            pn = [(mw.to_3x3() @ p.normal).normalized() for p in me.polygons]
            pc = [mw @ p.center for p in me.polygons]
            # edges: convex / concave hard edges per polygon
            emap = {}
            for p in me.polygons:
                for ek in p.edge_keys:
                    emap.setdefault(ek, []).append(p.index)
            cv = [[] for _ in me.polygons]
            cc = [[] for _ in me.polygons]
            for ek, ps in emap.items():
                a, b = co[ek[0]], co[ek[1]]
                if len(ps) == 1:
                    cv[ps[0]].append((a, b))
                    continue
                p0, p1 = ps[0], ps[1]
                d = pn[p0].dot(pn[p1])
                if d > math.cos(math.radians(24)):
                    continue
                convex = pn[p0].dot(pc[p1] - pc[p0]) < 1e-5
                for q in ps[:2]:
                    (cv if convex else cc)[q].append((a, b))
            me.calc_loop_triangles()
            uvd = me.uv_layers.active.data
            for t in me.loop_triangles:
                pi = t.polygon_index
                z = zl[pi].value if zl else 0
                uv = np.array([[uvd[l].uv.x * S - 0.5, (1 - uvd[l].uv.y) * S - 0.5] for l in t.loops], np.float64)
                P3 = np.array([tuple(co[v]) for v in t.vertices], np.float64)
                _tri(uv, P3, z, np.array(pn[pi]), fbase + pi, cv[pi], cc[pi], S, zone, pos, nrm, face, dcv, dcc, exact)
            off = len(allv)
            allv += [tuple(c) for c in co]
            allp += [[off + i for i in p.vertices] for p in me.polygons]
            fbase += len(me.polygons)
        for tx, ty, z, p, n in getattr(self, 'swatches', []):
            zone[ty, tx], pos[ty, tx], nrm[ty, tx], face[ty, tx], exact[ty, tx] = z, p, n, 10 ** 9 + tx * S + ty, True
        if self.ground:
            off = len(allv)
            g = 50.0
            allv += [(-g, -0.001, -g), (g, -0.001, -g), (g, -0.001, g), (-g, -0.001, g)]
            allp.append([off, off + 3, off + 2, off + 1])
        ao = _ao(BVHTree.FromPolygons(allv, allp, all_triangles=False), zone, pos, nrm, self.ao_dist, self.ao_rays, self.seed)
        ref = pos
        return dict(zone=zone, pos=pos, nrm=nrm, ao=ao, dcv=dcv, dcc=dcc, face=face, ref=ref)

    def _materials(self, obs):
        mats = {}
        for nm, col in (('body', (0.6, 0.6, 0.6, 1)), ('emit', (1, 1, 1, 1)), ('glass', (0.6, 0.7, 0.8, 0.35)), ('screen', (0.02, 0.05, 0.03, 1))):
            m = bpy.data.materials.new(nm)
            m.use_nodes = True
            bsdf = m.node_tree.nodes.get('Principled BSDF')
            if bsdf:
                bsdf.inputs['Base Color'].default_value = col
                bsdf.inputs['Roughness'].default_value = 0.85
                bsdf.inputs['Metallic'].default_value = 0.0
            mats[nm] = m
        cls_idx = {'body': 0, 'emit': 1, 'glass': 2}
        for o in obs:
            if o.type != 'MESH':
                continue
            o.data.materials.clear()
            if o.get('screen'):
                o.data.materials.append(mats['screen'])
                continue
            for nm in ('body', 'emit', 'glass'):
                o.data.materials.append(mats[nm])
            zl = o.data.attributes['zone'].data
            for p in o.data.polygons:
                c = self.zones[zl[p.index].value]['cls']
                p.material_index = cls_idx.get(c, 0)

    def _info(self, obs, size, dens, path):
        tris = 0
        lo, hi = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))
        nodes = {}
        for o in obs:
            if o.type == 'MESH':
                o.data.calc_loop_triangles()
                tris += len(o.data.loop_triangles)
                for v in o.data.vertices:
                    w = o.matrix_world @ v.co
                    lo = Vector(map(min, lo, w))
                    hi = Vector(map(max, hi, w))
            if o.name != 'body':
                nodes[o.name] = dict(at=[round(x, 4) for x in o.matrix_world.translation], parent=o.parent.name if o.parent else None,
                                     kind='anchor' if o.type == 'EMPTY' else 'screen' if o.get('screen') else 'part')
        info = dict(name=self.name, file='models/v9/%s.glb' % self.name, bytes=os.path.getsize(path), tris=tris, atlas=size,
                    density=round(dens, 2), min=[round(x, 4) for x in lo], max=[round(x, 4) for x in hi], nodes=nodes,
                    screens={k: dict(w=v['w'], h=v['h']) for k, v in self.screens.items()}, notes=self.notes)
        return info


def _islands(me):
    """uv islands of a mesh: [(face indices, (width, height) in uv units)] (faces joined where an edge's uvs agree)"""
    uv = me.uv_layers.active.data
    par = list(range(len(me.polygons)))

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    seen = {}
    for f in me.polygons:
        ls = list(f.loop_indices)
        for k in range(len(ls)):
            a, b = ls[k], ls[(k + 1) % len(ls)]
            va, vb = me.loops[a].vertex_index, me.loops[b].vertex_index
            key = (min(va, vb), max(va, vb))
            ua, ub = tuple(round(c, 6) for c in uv[a].uv), tuple(round(c, 6) for c in uv[b].uv)
            sig = (ua, ub) if va < vb else (ub, ua)
            if key in seen:
                g, sg = seen[key]
                if sg == sig:
                    ra, rb = find(g), find(f.index)
                    if ra != rb:
                        par[ra] = rb
            else:
                seen[key] = (f.index, sig)
    groups = {}
    for f in me.polygons:
        groups.setdefault(find(f.index), []).append(f.index)
    out = []
    for fs in groups.values():
        us = [uv[li].uv for fi in fs for li in me.polygons[fi].loop_indices]
        out.append((fs, (max(u.x for u in us) - min(u.x for u in us), max(u.y for u in us) - min(u.y for u in us))))
    return out


# ================================================================================================ raster, AO, files
def _tri(uv, P3, z, n, fid, cv, cc, S, zone, pos, nrm, face, dcv, dcc, exact):
    x0, y0 = np.floor(uv.min(0)).astype(int) - 1
    x1, y1 = np.ceil(uv.max(0)).astype(int) + 1
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(S - 1, x1), min(S - 1, y1)
    if x1 < x0 or y1 < y0:
        return
    ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    px, py = xs.ravel().astype(np.float64), ys.ravel().astype(np.float64)
    a, b, c = uv
    den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(den) < 1e-12:
        return
    l0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den
    l1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den
    l2 = 1 - l0 - l1
    # distance (px) outside each edge, for the conservative pass
    def edist(p, q, lam):
        L = math.hypot(*(q - p))
        h = abs(den) / max(1e-9, L)
        return lam * h
    e0, e1, e2 = edist(b, c, l0), edist(c, a, l1), edist(a, b, l2)
    inside = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
    near = (e0 >= -0.55) & (e1 >= -0.55) & (e2 >= -0.55)
    xi, yi = xs.ravel(), ys.ravel()
    take = inside | (near & ~exact[yi, xi] & (zone[yi, xi] < 0))
    if not take.any():
        return
    xi, yi = xi[take], yi[take]
    L0, L1, L2 = np.clip(l0[take], 0, 1), np.clip(l1[take], 0, 1), np.clip(l2[take], 0, 1)
    s = L0 + L1 + L2
    L0, L1, L2 = L0 / s, L1 / s, L2 / s
    P = L0[:, None] * P3[0] + L1[:, None] * P3[1] + L2[:, None] * P3[2]
    zone[yi, xi] = z
    pos[yi, xi] = P
    nrm[yi, xi] = n
    face[yi, xi] = fid
    exact[yi, xi] |= inside[take]
    for segs, arr in ((cv, dcv), (cc, dcc)):
        if not segs:
            continue
        best = np.full(len(P), 9.0)
        for (sa, sb) in segs:
            A, B = np.array(tuple(sa)), np.array(tuple(sb))
            d = B - A
            dd = max(1e-12, d @ d)
            t = np.clip(((P - A) @ d) / dd, 0, 1)
            q = A + t[:, None] * d
            best = np.minimum(best, np.linalg.norm(P - q, axis=1))
        arr[yi, xi] = np.minimum(arr[yi, xi], best)


def _ao(bvh, zone, pos, nrm, dist, rays, seed):
    """ambient occlusion per texel: cosine-weighted rays against the model (and its floor)"""
    S = zone.shape[0]
    ao = np.ones((S, S), np.float32)
    ys, xs = np.nonzero(zone >= 0)
    rng = np.random.default_rng(seed)
    # a fixed set of hemisphere directions (cosine weighted), turned per texel
    k = np.arange(rays) + 0.5
    phi = k * 2.399963
    r = np.sqrt(k / rays)
    base = np.stack([r * np.cos(phi), np.sqrt(np.clip(1 - r * r, 0, 1)), r * np.sin(phi)], 1)
    for y, x in zip(ys, xs):
        n = Vector(nrm[y, x])
        if n.length < 0.5:
            continue
        p = Vector(pos[y, x]) + n * 0.006
        t = n.orthogonal().normalized()
        b = n.cross(t)
        a = rng.random() * TAU
        ca, sa = math.cos(a), math.sin(a)
        occ = 0
        for d in base:
            dx = d[0] * ca - d[2] * sa
            dz = d[0] * sa + d[2] * ca
            v = t * dx + n * d[1] + b * dz
            hit = bvh.ray_cast(p, v, dist)
            if hit[0] is not None:
                occ += 1.0 - (hit[3] / dist) * 0.5
        ao[y, x] = 1.0 - occ / rays
    return ao


def _png(rgba):
    """an exact palette PNG when the image has <= 256 colours (it nearly always does), else RGBA"""
    from PIL import Image
    H, W, _ = rgba.shape
    flat = rgba.reshape(-1, 4)
    cols, inv = np.unique(flat, axis=0, return_inverse=True)
    bio = io.BytesIO()
    if len(cols) <= 256:
        im = Image.fromarray(inv.reshape(H, W).astype(np.uint8), 'P')
        pal = cols[:, :3].astype(np.uint8).ravel().tolist()
        im.putpalette(pal + [0] * (768 - len(pal)))
        alpha = cols[:, 3].astype(np.uint8)
        if (alpha < 255).any():
            im.save(bio, 'PNG', optimize=True, transparency=bytes(alpha.tolist()))
        else:
            im.save(bio, 'PNG', optimize=True)
    else:
        Image.fromarray(rgba, 'RGBA').save(bio, 'PNG', optimize=True)
    return bio.getvalue()


_CT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
_NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def _quantize(js, bin_):
    """rewrite the buffer with KHR_mesh_quantization: normals as int8, uvs as uint16 (positions stay float, so node
    transforms are untouched). 32 bytes a vertex become 20. One bufferView per accessor, 4-byte aligned."""
    out = bytearray()
    views = []
    acc_attr = {}
    # positions to int16: each mesh moves to a child node carrying the dequantisation (a uniform scale and an
    # offset), so the named node keeps its own transform and pivot
    pos_q = {}
    for ni in range(len(js.get('nodes', []))):
        nd = js['nodes'][ni]
        if 'mesh' not in nd:
            continue
        prims = js['meshes'][nd['mesh']]['primitives']
        acs = [js['accessors'][pr['attributes']['POSITION']] for pr in prims]
        lo = np.min([a['min'] for a in acs], 0)
        hi = np.max([a['max'] for a in acs], 0)
        c = (lo + hi) / 2
        sc = max(float((hi - lo).max()) / 2 / 32000.0, 1e-7)
        for pr in prims:
            pos_q[pr['attributes']['POSITION']] = (c, sc)
        js['nodes'].append(dict(mesh=nd.pop('mesh'), translation=[float(x) for x in c], scale=[sc, sc, sc]))
        nd.setdefault('children', []).append(len(js['nodes']) - 1)
    for m in js.get('meshes', []):
        for pr in m['primitives']:
            for k, a in pr['attributes'].items():
                acc_attr[a] = k
            if 'indices' in pr:
                acc_attr[pr['indices']] = 'INDICES'
    for ai, a in enumerate(js.get('accessors', [])):
        bv = js['bufferViews'][a['bufferView']]
        fmt, sz = _CT[a['componentType']]
        nc = _NC[a['type']]
        cnt = a['count']
        stride = bv.get('byteStride', sz * nc)
        base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.array([struct.unpack_from('<%d%s' % (nc, fmt), bin_, base + i * stride) for i in range(cnt)], dtype=np.float64 if fmt == 'f' else np.int64)
        kind = acc_attr.get(ai)
        target = 34963 if kind == 'INDICES' else 34962
        stride_out = None
        if kind == 'POSITION' and ai in pos_q:
            c, sc = pos_q[ai]
            q = np.clip(np.round((raw - c) / sc), -32767, 32767).astype('<i2')
            q = np.concatenate([q, np.zeros((cnt, 1), '<i2')], 1)  # pad to 8 bytes
            data = q.tobytes()
            a['componentType'] = 5122
            a['min'] = [int(x) for x in q[:, :3].min(0)]
            a['max'] = [int(x) for x in q[:, :3].max(0)]
            stride_out = 8
        elif kind == 'NORMAL' and a['componentType'] == 5126:
            q = np.clip(np.round(raw * 127), -127, 127).astype('<i1')
            q = np.concatenate([q, np.zeros((cnt, 1), '<i1')], 1)  # pad to 4 bytes
            data = q.tobytes()
            a.update(componentType=5120, normalized=True)
            stride_out = 4
            a.pop('min', None), a.pop('max', None)
        elif kind == 'TEXCOORD_0' and a['componentType'] == 5126 and raw.min() >= -1e-4 and raw.max() <= 1.0001:
            data = np.clip(np.round(raw * 65535), 0, 65535).astype('<u2').tobytes()
            a.update(componentType=5123, normalized=True)
            a.pop('min', None), a.pop('max', None)
        elif kind == 'INDICES' and a['componentType'] == 5125 and raw.max() < 65535:
            data = raw.astype('<u2').tobytes()
            a['componentType'] = 5123
        else:
            data = raw.astype('<' + fmt).tobytes()
        out += b'\0' * ((-len(out)) % 4)
        v = dict(buffer=0, byteOffset=len(out), byteLength=len(data), target=target)
        if stride_out:
            v['byteStride'] = stride_out
        out += data
        views.append(v)
        a['bufferView'] = len(views) - 1
        a.pop('byteOffset', None)
    out += b'\0' * ((-len(out)) % 4)
    js['bufferViews'] = views
    # (material extensions are dropped by _patch_glb: this is the only one left)
    js['extensionsUsed'] = ['KHR_mesh_quantization']
    js['extensionsRequired'] = ['KHR_mesh_quantization']
    return bytes(out)


def _patch_glb(path, png):
    """put our atlas into the .glb: one image, nearest filtering, every material that needs it pointing at it"""
    data = open(path, 'rb').read()
    magic, ver, length = struct.unpack_from('<III', data, 0)
    jl, jt = struct.unpack_from('<II', data, 12)
    js = json.loads(data[20:20 + jl].decode('utf8'))
    off = 20 + jl
    bin_ = b''
    if off < len(data):
        bl, bt = struct.unpack_from('<II', data, off)
        bin_ = data[off + 8:off + 8 + bl]
    bin_ = _quantize(js, bin_)
    bv = len(js.setdefault('bufferViews', []))
    js['bufferViews'].append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(png)))
    bin_ += png
    bin_ += b'\0' * ((-len(bin_)) % 4)
    if js.get('buffers'):
        js['buffers'][0]['byteLength'] = len(bin_)
    else:
        js['buffers'] = [dict(byteLength=len(bin_))]
    js['images'] = [dict(bufferView=bv, mimeType='image/png', name='atlas')]
    js['samplers'] = [dict(magFilter=9728, minFilter=9728, wrapS=33071, wrapT=33071)]
    js['textures'] = [dict(sampler=0, source=0)]
    for m in js.get('materials', []):
        pbr = m.setdefault('pbrMetallicRoughness', {})
        pbr['metallicFactor'] = 0.0
        pbr['roughnessFactor'] = 0.9
        nm = m.get('name')
        if nm == 'screen':
            pbr['baseColorFactor'] = [0.02, 0.05, 0.03, 1]
            continue
        pbr['baseColorTexture'] = dict(index=0)
        pbr['baseColorFactor'] = [1, 1, 1, 1]
        if nm == 'emit':
            m['emissiveTexture'] = dict(index=0)
            m['emissiveFactor'] = [1, 1, 1]
        if nm == 'glass':
            m['alphaMode'] = 'BLEND'
        m.pop('extensions', None)
    jb = json.dumps(js, separators=(',', ':')).encode('utf8')
    jb += b' ' * ((-len(jb)) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(bin_))
    out += struct.pack('<II', len(jb), 0x4E4F534A) + jb
    out += struct.pack('<II', len(bin_), 0x004E4942) + bin_
    open(path, 'wb').write(out)
