"""The universal vertebrate template: ONE fixed topology that every beast species is fitted onto (fit.py), so any
region of any species can be blended onto any other at runtime (a splice grows in, it is not glued on).

THE MAIN TUBE runs from the tail tip to the nose: R rings of M vertices. Vertex k of a ring sits at angle
theta_k = 2 pi k / M about the tube axis, k = 0 on the dorsal midline, k < M/2 on the +X side, k = M/2 ventral.
Ring index ranges (landmark anchored, see RINGS):
    tail 0..TR-1, rump TR..WA-1, trunk WA..NB-1, neck NB..PO-1, head PO..R-1
LIMB SOCKETS are rectangular holes cut in the tube (3 rings x 3 steps round): the hole's 12-vertex boundary loop is
the limb tube's first ring. Six sockets: fore, mid and hind pairs (the mid pair is collapsed flat on four-limbed
species, so a spliced extra pair can grow out of the same vertices).
EYES are 3 x 2 holes in the head rings; a 10-vertex inner ring tucks the lid margin against the eyeball.
THE MOUTH: head rings in front of the commissure are split along the lip line (k = KL on +X, M - KL on -X): the
upper arc keeps the ring's vertices, the lower arc gets duplicates on the lip line, so the jaw opens a real slit
with a palate and a mouth floor behind it. The nose closes with an upper cap (nose pad) and a lower cap (chin).

UVs are mirrored (+X and -X share texels) and laid out in fixed islands (UV_ISLANDS), so a texture painted for one
species maps onto every other species' shape: texture transfer between species is free.
"""
from __future__ import annotations

import math

import numpy as np

# ------------------------------------------------------------------------------------------------ the layout
M = 32                      # vertices round the main tube
L = 12                      # vertices round a limb (the socket loop)
EYE_N = 10                  # eye opening loop

# landmark ring indices on the main tube (see the module docstring)
RINGS = dict(
    tip=0, TR=8,            # tail tip .. tail root
    HS0=10, HS1=13,         # hind socket (faces between rings HS0..HS1)
    WA=15,                  # waist
    MS0=17, MS1=20,         # mid socket
    FS0=22, FS1=25,         # fore socket
    NB=27,                  # neck base
    PO=33,                  # poll (back of the skull)
    EY0=37, EY1=40,         # eye opening (faces between EY0..EY1)
    CM=41,                  # mouth corner (commissure): rings after it are split
    NOSE=46,                # the last ring
)
R = RINGS['NOSE'] + 1
SOCK_K = (10, 13)           # socket around-range on the +X side (theta 112..146 deg)
EYE_K = (5, 7)              # eye opening around-range on +X (theta 56..79 deg)
KL = 10                     # lip line on +X (theta 112 deg); -X uses M - KL
NL = 11                     # limb rings after the socket loop (1..NL), the last one meets the foot
LIMBS = ['fl', 'fr', 'ml', 'mr', 'hl', 'hr']   # l = +X side, r = -X side
REGION_IDS = dict(tail=1, rump=2, torso=3, neck=4, head=5, jaw=6, fore=7, mid=8, hind=9, mouth=10, eye=11, back=12, spare=13)


def mirror_k(k):
    return (M - k) % M


def ring_region(r):
    if r < RINGS['TR']:
        return 'tail'
    if r < RINGS['WA']:
        return 'rump'
    if r < RINGS['NB']:
        return 'torso'
    if r < RINGS['PO']:
        return 'neck'
    return 'head'


class Template:
    """vertex roles, faces and uvs of the template; positions are filled per species by fit.py"""

    def __init__(self):
        self.roles: list[tuple] = []        # per vertex: a tuple describing how fit.py places it
        self.faces: list[tuple] = []        # quads and tris (vertex indices, counter-clockwise from outside)
        self.fregion: list[str] = []        # per face: its region name
        self.index = {}                     # role tuple -> vertex index
        self.build()

    # ------------------------------------------------------------------ helpers
    def v(self, role):
        i = self.index.get(role)
        if i is None:
            i = len(self.roles)
            self.roles.append(role)
            self.index[role] = i
        return i

    def face(self, idx, region):
        self.faces.append(tuple(idx))
        self.fregion.append(region)

    def tube(self, r, k):
        return self.index[('ring', r, k % M)]

    # ------------------------------------------------------------------ build
    def build(self):
        Rg = RINGS
        # main tube vertices (every ring, every step round; holes are simply faces not emitted)
        for r in range(R):
            for k in range(M):
                self.v(('ring', r, k))
        # patches (holes): sockets and eyes, both sides
        self.holes = {}
        for name, (r0, r1) in dict(f=(Rg['FS0'], Rg['FS1']), m=(Rg['MS0'], Rg['MS1']), h=(Rg['HS0'], Rg['HS1'])).items():
            self.holes[name + 'l'] = (r0, r1, SOCK_K[0], SOCK_K[1])
            self.holes[name + 'r'] = (r0, r1, mirror_k(SOCK_K[1]), mirror_k(SOCK_K[0]))
        self.holes['eyel'] = (Rg['EY0'], Rg['EY1'], EYE_K[0], EYE_K[1])
        self.holes['eyer'] = (Rg['EY0'], Rg['EY1'], mirror_k(EYE_K[1]), mirror_k(EYE_K[0]))

        def in_hole(r, k):
            for (r0, r1, k0, k1) in self.holes.values():
                if r0 <= r < r1 and k0 <= k < k1:
                    return True
            return False

        # the mouth split: lower-lip duplicates for the rings after the commissure
        CM, NOSE = Rg['CM'], Rg['NOSE']
        kR, kLm = KL, mirror_k(KL)
        for r in range(CM + 1, R):
            self.v(('lip', r, kR))
            self.v(('lip', r, kLm))

        def tv(r, k, lower):
            """the vertex at ring r, step k; on split rings the lower arc takes the lip duplicates"""
            k %= M
            if lower and r > CM and k in (kR, kLm):
                return self.index[('lip', r, k)]
            return self.index[('ring', r, k)]

        def is_lower(k):
            # the lower arc runs kR..kLm through the belly (k = M/2)
            return kR <= k <= kLm

        # tube quads (between ring r and r+1, step k and k+1)
        for r in range(R - 1):
            for k in range(M):
                if in_hole(r, k):
                    continue
                k1 = (k + 1) % M
                low = is_lower(k) and is_lower(k1) if (r + 1 > CM) else False
                reg = ring_region(r)
                if reg == 'head' and low and r >= CM:
                    reg = 'jaw'
                elif reg == 'head' and is_lower(k) and is_lower(k1) and r >= CM - 3:
                    reg = 'jaw'
                a, b = tv(r, k, low), tv(r, k1, low)
                c, d = tv(r + 1, k1, low), tv(r + 1, k, low)
                # winding: outward normal (k runs +X from the top, r runs forward)
                self.face((a, d, c, b), reg)
        # tail tip: a fan to the tip
        tip = self.v(('tailtip',))
        for k in range(M):
            self.face((self.tube(0, k + 1), tip, self.tube(0, k)) if False else (tip, self.tube(0, k), self.tube(0, k + 1)), 'tail')
        # nose caps: the upper arc closes onto a nose-pad centre, the lower arc onto a chin centre; the front lip line
        # between them is a row of 3 vertices on each lip
        nu, nl = self.v(('nosecap', 'u')), self.v(('nosecap', 'l'))
        fu = [self.v(('frontlip', 'u', i)) for i in range(3)]
        fl = [self.v(('frontlip', 'l', i)) for i in range(3)]
        up_arc = [tv(NOSE, k, False) for k in range(kLm, kLm + (M - kLm) + kR + 1)]  # kLm .. M-1, 0 .. kR
        up_arc = [tv(NOSE, k % M, False) for k in list(range(kLm, M)) + list(range(0, kR + 1))]
        lo_arc = [tv(NOSE, k, True) for k in range(kR, kLm + 1)]
        # upper cap polygon: up_arc (kLm -> top -> kR), then the front upper lip kR -> kLm (fu[0] near kR)
        ring_u = up_arc + fu
        for i in range(len(ring_u)):
            a, b = ring_u[i], ring_u[(i + 1) % len(ring_u)]
            self.face((nu, b, a) if False else (nu, a, b), 'head')
        ring_l = lo_arc + fl[::-1]
        for i in range(len(ring_l)):
            a, b = ring_l[i], ring_l[(i + 1) % len(ring_l)]
            self.face((nl, a, b), 'jaw')
        # the mouth: a palate behind the upper lip, a floor behind the lower lip, meeting at the commissure
        for r in range(CM, R):
            self.v(('palate', r))
            self.v(('floor', r))
        for r in range(CM, R - 1):
            for (k, side) in ((kR, 1), (kLm, -1)):
                a_u, b_u = tv(r, k, False), tv(r + 1, k, False)
                pa, pb = self.index[('palate', r)], self.index[('palate', r + 1)]
                a_l, b_l = tv(r, k, True), tv(r + 1, k, True)
                fa, fb = self.index[('floor', r)], self.index[('floor', r + 1)]
                if side > 0:
                    self.face((a_u, b_u, pb, pa), 'mouth')
                    self.face((a_l, fa, fb, b_l), 'mouth')
                else:
                    self.face((a_u, pa, pb, b_u), 'mouth')
                    self.face((a_l, b_l, fb, fa), 'mouth')
        # the front of the mouth: palate and floor close onto the front lips
        pN, fN = self.index[('palate', R - 1)], self.index[('floor', R - 1)]
        chain_u = [tv(NOSE, kR, False)] + fu + [tv(NOSE, kLm, False)]
        chain_l = [tv(NOSE, kR, True)] + fl + [tv(NOSE, kLm, True)]
        for i in range(len(chain_u) - 1):
            self.face((chain_u[i + 1], chain_u[i], pN), 'mouth')
            self.face((chain_l[i], chain_l[i + 1], fN), 'mouth')
        # commissure: palate and floor meet (one triangle pair closing the mouth's back)
        pc, fc = self.index[('palate', CM)], self.index[('floor', CM)]
        self.face((tv(CM, kR, False), pc, fc), 'mouth')
        self.face((tv(CM, kLm, False), fc, pc), 'mouth')

        # eyes: the hole loop and an inner lid ring
        self.loops = {}
        for side in ('l', 'r'):
            r0, r1, k0, k1 = self.holes['eye' + side]
            loop = self._hole_loop(r0, r1, k0, k1)
            self.loops['eye' + side] = loop
            inner = [self.v(('lid', side, i)) for i in range(len(loop))]
            n = len(loop)
            for i in range(n):
                a, b = loop[i], loop[(i + 1) % n]
                c, d = inner[(i + 1) % n], inner[i]
                self.face((a, b, c, d) if side == 'l' else (a, b, c, d), 'eye')
        # limbs: socket loop + NL rings + a cap
        for lb in LIMBS:
            r0, r1, k0, k1 = self.holes[lb[0] + lb[1]]
            loop = self._hole_loop(r0, r1, k0, k1)
            self.loops[lb] = loop
            prev = loop
            reg = dict(f='fore', m='mid', h='hind')[lb[0]]
            for j in range(1, NL + 1):
                cur = [self.v(('limb', lb, j, i)) for i in range(L)]
                for i in range(L):
                    a, b = prev[i], prev[(i + 1) % L]
                    c, d = cur[(i + 1) % L], cur[i]
                    self.face((a, b, c, d), reg)
                prev = cur
            cap = self.v(('limbcap', lb))
            for i in range(L):
                self.face((prev[i], prev[(i + 1) % L], cap), reg)
        self._compact()
        self.n = len(self.roles)
        self._fix_winding()
        self._mirror()

    def _compact(self):
        """drop the tube vertices inside the holes (no face uses them) and renumber"""
        used = sorted({v for f in self.faces for v in f})
        remap = {o: i for i, o in enumerate(used)}
        self.roles = [self.roles[o] for o in used]
        self.index = {r: i for i, r in enumerate(self.roles)}
        self.faces = [tuple(remap[v] for v in f) for f in self.faces]
        self.loops = {k: [remap[v] for v in lp] for k, lp in self.loops.items()}

    def _mirror(self):
        """mirror[v]: the vertex's twin across the midline (itself on the midline); primary[v]: True on the +X side
        (the fitter places those, then mirrors)"""
        mir = np.arange(self.n)
        prim = np.zeros(self.n, dtype=bool)
        # loop permutations: mirror(loop_l[i]) == loop_r[perm[i]]
        perms = {}
        for a, b in (('eyel', 'eyer'), ('fl', 'fr'), ('ml', 'mr'), ('hl', 'hr')):
            la, lb = self.loops[a], self.loops[b]
            pos = {v: i for i, v in enumerate(lb)}
            perm = []
            for v in la:
                role = self.roles[v]
                tw = self.index[('ring', role[1], mirror_k(role[2]))]
                perm.append(pos[tw])
            perms[a] = perm
        self.perms = perms
        for v, role in enumerate(self.roles):
            kind = role[0]
            if kind in ('ring', 'lip'):
                k = role[2]
                mir[v] = self.index[(kind, role[1], mirror_k(k))]
                prim[v] = k <= M // 2
            elif kind == 'frontlip':
                mir[v] = self.index[('frontlip', role[1], 2 - role[2])]
                prim[v] = role[2] <= 1
            elif kind == 'lid':
                if role[1] == 'l':
                    j = perms['eyel'][role[2]]
                    mir[v] = self.index[('lid', 'r', j)]
                    mir[self.index[('lid', 'r', j)]] = v
                    prim[v] = True
            elif kind == 'limb':
                lb = role[1]
                if lb[1] == 'l':
                    j = perms[lb][role[3]]
                    tw = self.index[('limb', lb[0] + 'r', role[2], j)]
                    mir[v] = tw
                    mir[tw] = v
                    prim[v] = True
            elif kind == 'limbcap':
                if role[1][1] == 'l':
                    tw = self.index[('limbcap', role[1][0] + 'r')]
                    mir[v] = tw
                    mir[tw] = v
                    prim[v] = True
            else:  # tailtip, nosecap, palate, floor: on the midline
                prim[v] = True
        self.mir = mir
        self.primary = prim

    def _hole_loop(self, r0, r1, k0, k1):
        """the boundary of a hole, as a cyclic list of tube vertices: along k at r0, up r at k1, back along k at r1,
        down r at k0 (12 vertices for a 3 x 3 hole)"""
        out = []
        for k in range(k0, k1):
            out.append(self.tube(r0, k))
        for r in range(r0, r1):
            out.append(self.tube(r, k1))
        for k in range(k1, k0, -1):
            out.append(self.tube(r1, k))
        for r in range(r1, r0, -1):
            out.append(self.tube(r, k0))
        return out

    def _fix_winding(self):
        """make every face's winding agree with its neighbours (BFS over shared edges from a tube face whose winding
        is right by construction), so normals are consistent before positions exist"""
        from collections import defaultdict, deque
        edge_faces = defaultdict(list)
        for fi, f in enumerate(self.faces):
            for i in range(len(f)):
                a, b = f[i], f[(i + 1) % len(f)]
                edge_faces[(min(a, b), max(a, b))].append(fi)
        seen = [False] * len(self.faces)
        flip = [False] * len(self.faces)

        def directed(f, fl):
            g = f[::-1] if fl else f
            return {(g[i], g[(i + 1) % len(g)]) for i in range(len(g))}

        for start in range(len(self.faces)):
            if seen[start]:
                continue
            seen[start] = True
            q = deque([start])
            while q:
                fi = q.popleft()
                de = directed(self.faces[fi], flip[fi])
                f = self.faces[fi]
                for i in range(len(f)):
                    a, b = f[i], f[(i + 1) % len(f)]
                    for gj in edge_faces[(min(a, b), max(a, b))]:
                        if gj == fi or seen[gj]:
                            continue
                        dg = directed(self.faces[gj], False)
                        # consistent neighbours traverse a shared edge in opposite directions
                        shared = (a, b) if (a, b) in de else (b, a)
                        flip[gj] = shared in dg
                        seen[gj] = True
                        q.append(gj)
        self.faces = [f[::-1] if fl else f for f, fl in zip(self.faces, flip)]


TEMPLATE = None


def template() -> Template:
    global TEMPLATE
    if TEMPLATE is None:
        TEMPLATE = Template()
    return TEMPLATE


if __name__ == '__main__':
    T = template()
    nq = sum(1 for f in T.faces if len(f) == 4)
    print('verts', T.n, 'faces', len(T.faces), 'quads', nq, 'tris', sum(2 if len(f) == 4 else 1 for f in T.faces))
