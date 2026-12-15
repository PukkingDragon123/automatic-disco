"""EXTANT anatomy: one skeleton for every body plan (the same bone names), a family's standing posture built from a
species' proportions, and the masses that flesh it (geo primitives in two solids: 0 the hide, 1 the lower jaw).

    C = Creature(sp)            # sp: species.SPECIES[id]
    C.prims[0], C.prims[1]      # the solids
    C.feats                     # parametric parts (teeth, eyes, toes, claws, horns, crests, quills, plates ...)

The rest pose is the standing animal with every bone's rest rotation the identity (bones are joint positions), so the
runtime rotates a bone from the model's own axes. Parts (PARTS) are separate meshes; a hybrid takes each from a donor.
Game space: metres, +Y up, +Z forward, +X the animal's left.
"""
import math
import numpy as np
from . import geo
from .geo import ell, cone, box, frame, nrm, nrm_rows, sstep, Mesh

TAIL_N, NECK_N = 8, 5
LIMB_HIND = ('thigh', 'shin', 'foot', 'toe')
LIMB_FORE = ('upperarm', 'forearm', 'hand', 'finger')
BONES = (['root', 'hips', 'spine1', 'spine2', 'chest'] + [f'neck{i}' for i in range(1, NECK_N + 1)] +
         ['head', 'jaw', 'eye_L', 'eye_R', 'crest', 'sac', 'mane'] + [f'tail{i}' for i in range(1, TAIL_N + 1)] +
         [f'{b}_{s}' for s in 'LR' for b in LIMB_HIND] + [f'{b}_{s}' for s in 'LR' for b in LIMB_FORE])
PARENT = {'root': None, 'hips': 'root', 'spine1': 'hips', 'spine2': 'spine1', 'chest': 'spine2', 'neck1': 'chest',
          'head': f'neck{NECK_N}', 'jaw': 'head', 'eye_L': 'head', 'eye_R': 'head', 'crest': 'head',
          'sac': f'neck{NECK_N}', 'mane': 'chest', 'tail1': 'hips'}
for _i in range(2, NECK_N + 1):
    PARENT[f'neck{_i}'] = f'neck{_i - 1}'
for _i in range(2, TAIL_N + 1):
    PARENT[f'tail{_i}'] = f'tail{_i - 1}'
for _s in 'LR':
    for _ch, _root in ((LIMB_HIND, 'hips'), (LIMB_FORE, 'chest')):
        for _k, _b in enumerate(_ch):
            PARENT[f'{_b}_{_s}'] = _root if _k == 0 else f'{_ch[_k - 1]}_{_s}'
REGION = {}
for _b in BONES:
    if _b in ('root', 'hips', 'spine1', 'spine2', 'chest', 'mane'):
        REGION[_b] = 'torso'
    elif _b.startswith('neck') or _b == 'sac':
        REGION[_b] = 'neck'
    elif _b in ('head', 'jaw', 'eye_L', 'eye_R', 'crest'):
        REGION[_b] = 'head'
    elif _b.startswith('tail'):
        REGION[_b] = 'tail'
    elif _b.split('_')[0] in LIMB_HIND:
        REGION[_b] = 'hind'
    else:
        REGION[_b] = 'fore'
PARTS = ['torso', 'neck', 'head', 'crown', 'back', 'fore', 'hind', 'tail']
AXIAL = [f'tail{i}' for i in range(TAIL_N, 0, -1)] + ['hips', 'spine1', 'spine2', 'chest'] + [f'neck{i}' for i in range(1, NECK_N + 1)] + ['head']
GATE = {
    'torso': {'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1'},
    'neck': {'chest'} | {f'neck{i}' for i in range(1, NECK_N + 1)} | {'head'},
    'head': {f'neck{NECK_N - 1}', f'neck{NECK_N}', 'head'},
    'tail': {f'tail{i}' for i in range(1, TAIL_N + 1)} | {'hips'},
    'back': {'tail1', 'hips', 'spine1', 'spine2', 'chest'} | {f'neck{i}' for i in range(1, NECK_N + 1)} | {'head'},
}
V3 = lambda *a: np.array(a, dtype=np.float64)  # noqa: E731
MX = np.array([-1.0, 1, 1])


def lerp(a, b, t):
    return np.asarray(a, dtype=np.float64) * (1 - t) + np.asarray(b, dtype=np.float64) * t


def rng(seed):
    return np.random.default_rng(seed)


class Feat:
    """a parametric part: mesh, the part it belongs to, its material, how it is skinned"""

    def __init__(self, mesh, part, mat, bind, seed=0.0, display=None, gene=None, anchor=None):
        self.mesh = mesh
        self.gene = gene            # genome part gene that sizes it (crest, sickle, feathers, horns, plates, ...)
        self.anchor = anchor        # the point it grows from (None: its base, or attrs['root'] per vertex)
        self.part = part
        self.mat = mat
        self.bind = bind            # bone name (rigid) or 'chain' (weights of the body at attrs['root'])
        self.display = display      # (n, 3) vertex deltas of the display pose (quills raised, frill spread) or None
        if 'seed' not in mesh.attrs:
            mesh.attrs['seed'] = np.full(len(mesh.V), seed)


# ------------------------------------------------------------------------------------------------ the creature
class Creature:
    def __init__(self, sp):
        self.sp = sp
        self.id = sp['id']
        self.family = sp['family']
        self.P = P = dict(sp['P'])
        self.pos = {}
        self.tip = {}
        self.brad = {}
        self.prims = {0: [], 1: []}
        self.feats = []
        self.marks = {}
        {'theropod': theropod, 'quadruped': quadruped}[self.family](self)
        self.length = float(np.linalg.norm(self.tip['tail8'] - self.tip['head']))
        self.h = sp.get('voxel', self.length / 330.0)
        for f in sp.get('features', []):
            f(self)
        self.attach_defaults()

    # ------------------------------------------------------------------ helpers
    def add(self, p, mirror=False):
        self.prims[p.solid].append(p)
        if mirror:
            self.prims[p.solid].append(geo.mirror_prim(p))

    def bone(self, name, pos, tip, rad):
        self.pos[name] = np.asarray(pos, dtype=np.float64)
        self.tip[name] = np.asarray(tip, dtype=np.float64)
        self.brad[name] = float(rad)

    def mirror_bones(self):
        for b in list(self.pos):
            if b.endswith('_L'):
                r = b[:-2] + '_R'
                self.pos[r] = self.pos[b] * MX
                self.tip[r] = self.tip[b] * MX
                self.brad[r] = self.brad[b]

    def add_feat(self, mesh, part, mat, bind, seed=0.0, display=None, mirror=False, gene=None, anchor=None):
        self.feats.append(Feat(mesh, part, mat, bind, seed, display, gene, anchor))
        if mirror:
            m2 = mesh.mirrored()
            disp = None if display is None else display * MX
            b2 = bind[:-2] + '_R' if isinstance(bind, str) and bind.endswith('_L') else bind
            a2 = None if anchor is None else np.asarray(anchor) * MX
            self.feats.append(Feat(m2, part, mat, b2, seed + 0.5, disp, gene, a2))

    def sdf(self, P, solid=0):
        """the solid's smooth union (exact, no grid) at points P"""
        P = np.atleast_2d(np.asarray(P, dtype=np.float64))
        D = np.full(len(P), 1e3)
        ps = self.prims[solid]
        for p in [q for q in ps if q.op == 'add'] + [q for q in ps if q.op != 'add']:
            inb = np.all((P >= p.lo) & (P <= p.hi), axis=1)
            if not inb.any():
                continue
            d = p.eval(P[inb])
            D[inb] = geo.smin(D[inb], d, p.k) if p.op == 'add' else geo.smax(D[inb], -d, p.k)
        return D

    def surface(self, origin, direction, solid=0, far=None):
        """the first point where a ray from inside the solid leaves it (bisection)"""
        o = np.asarray(origin, dtype=np.float64)
        d = nrm(direction)
        far = far or self.length * 0.5
        ts = np.linspace(0, far, 160)
        D = self.sdf(o + ts[:, None] * d, solid)
        i = np.argmax(D > 0)
        if D[i] <= 0:
            return o + d * far
        lo, hi = ts[max(i - 1, 0)], ts[i]
        for _ in range(30):
            m = (lo + hi) / 2
            if self.sdf(o + m * d, solid)[0] > 0:
                hi = m
            else:
                lo = m
        return o + d * (lo + hi) / 2

    # head frame: origin the head joint, x left, y up of the skull, z along the snout; units HW, HH, HL
    def hp(self, x, y, z):
        P = self.P
        return self.pos['head'] + self.Rh @ V3(x * P['HW'], y * P['HH'], z * P['HL'])

    def hdir(self, x, y, z):
        return nrm(self.Rh @ V3(x, y, z))

    def to_head(self, Pw):
        q = (np.atleast_2d(Pw) - self.pos['head']) @ self.Rh
        return q / V3(self.P['HW'], self.P['HH'], self.P['HL'])

    # ------------------------------------------------------------------ shared heads, eyes, teeth, digits
    def attach_defaults(self):
        P = self.P
        sk = P.get('skin', 1.0)
        # eyes: on the skull's side, half sunk in a socket
        for side in (1,):
            ax = self.hdir(side * P.get('eyeOut', 0.92), P.get('eyeUp', 0.25), P.get('eyeFwd', 0.32))
            inner = self.hp(0, P.get('eyeY', 0.28), P.get('eyeZ', 0.27))
            surf = self.surface(inner, ax)
            er = P['eyeR']
            c = surf - ax * er * P.get('eyeSink', 0.42)
            self.pos['eye_L'] = c
            self.tip['eye_L'] = c + ax * er
            self.brad['eye_L'] = er
            self.marks['eyeAxis'] = ax
            self.add(ell(c, (er * 1.06,) * 3, k=er * 0.35, op='sub'), mirror=True)
            # lids: a soft rim round the socket
            Rl = frame(ax, self.Rh[:, 1])
            for yy, s in ((1, 1.0), (-1, 0.8)):
                self.add(ell(c + Rl @ V3(0, yy * er * 0.78, er * 0.25), (er * 0.95, er * 0.32 * s, er * 0.5), Rl, k=er * 0.5), mirror=True)
            eye = geo.ellipsoid_mesh(c, (er, er, er), frame(ax, self.Rh[:, 1]), seg=14, rings=9)
            q = (eye.V - c) @ frame(ax, self.Rh[:, 1])
            eye.attrs['e'] = np.stack([q[:, 0] / er, q[:, 1] / er, q[:, 2] / er], axis=1)
            self.add_feat(eye, 'head', 'eye', 'eye_L', seed=0.1, mirror=True)
        self.mirror_bones()
        self.teeth()
        self.tongue()

    def lip_edge(self, z, solid=0):
        """the half width of the mouth's edge at head-frame z (on the lip line)"""
        P = self.P
        o = self.hp(0, P['lipY'] + (0.03 if solid == 0 else -0.03), z)
        s = self.surface(o, self.Rh[:, 0], solid)
        return float(np.dot(s - self.pos['head'], self.Rh[:, 0]))

    def teeth(self):
        P = self.P
        n = P.get('teethN', 0)
        if not n:
            return
        z0, z1 = P.get('teethZ', (0.22, 0.9))
        big = P.get('toothL', 0.05)
        r = rng(hash(self.id) % 1000)
        for upper in (True, False):
            zs = np.linspace(z0 + (0.03 if not upper else 0), z1 - (0.02 if not upper else 0), n - (0 if upper else 1))
            ms = []
            for i, z in enumerate(zs):
                t = (z - z0) / (z1 - z0)
                prof = P.get('toothProf', lambda t: 0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.15)))
                L = big * prof(t) * (0.85 + 0.3 * r.random()) * (1 if upper else 0.8)
                w = self.lip_edge(z, 0 if upper else 1)
                inset = P.get('toothInset', 0.16) * w + (0.004 * self.length / 2.6 if not upper else 0)
                x = w - inset
                y = P['lipY'] * P['HH']
                base = self.pos['head'] + self.Rh @ V3(x, y + (0.25 * L if upper else -0.25 * L), z * P['HL'])
                down = -self.Rh[:, 1] if upper else self.Rh[:, 1]
                out = self.Rh[:, 0] * P.get('toothFlare', 0.15)
                back = -self.Rh[:, 2] * P.get('toothRake', 0.35)
                tipp = base + nrm(down + out) * L
                mid = lerp(base, tipp, 0.5) + back * L * 0.25
                path = geo.bezier(base, lerp(base, mid, 0.7), mid, tipp + back * L * 0.25, 5)
                rad = np.linspace(1.0, 0.25, 5) * L * P.get('toothW', 0.22)
                m = geo.tube(path, np.stack([rad * 0.62, rad], axis=1), m=5, up=self.Rh[:, 2], tip=True, cap0=True)
                ms.append(m)
            msh = Mesh.join(ms)
            bone = 'head' if upper else 'jaw'
            self.add_feat(msh, 'head', 'tooth', bone, seed=0.3 if upper else 0.6, mirror=True)

    def tongue(self):
        P = self.P
        w = self.lip_edge(0.5, 1)
        a = self.hp(0, P['lipY'] - 0.06, 0.18)
        b = self.hp(0, P['lipY'] - 0.04, 0.8)
        path = geo.resample(np.array([a, lerp(a, b, 0.5) + self.Rh[:, 1] * 0.01 * P['HH'], b]), 7)
        rad = np.array([0.55, 0.62, 0.6, 0.55, 0.45, 0.32, 0.12]) * w
        m = geo.tube(path, np.stack([rad, rad * 0.32], axis=1), m=8, up=self.Rh[:, 1], tip=True)
        self.add_feat(m, 'head', 'mouth', 'jaw', seed=0.2)

    def digits(self, base_bone, tip_pt, fwd, up, spec, part, bone, claw_mat='claw'):
        """toes or fingers: spec = list of (yaw (rad, + toward +X), length, radius, joints, claw length, curl,
        lift (rad: a raised toe, a sickle claw), claw radius scale)"""
        ms = []
        claws = []
        sickles = []
        R = frame(fwd, up)
        for (yaw, L, rr, nj, cl, curl, lift, cr) in spec:
            d = R @ V3(math.sin(yaw), math.sin(lift), math.cos(yaw))
            d = nrm(d)
            pts = [tip_pt]
            dd = d.copy()
            seg = L / nj
            for j in range(nj):
                dd = nrm(dd - up * curl * 0.35 * (j + 1) / nj)
                pts.append(pts[-1] + dd * seg)
            path = geo.resample(np.array(pts), nj * 3 + 1)
            n = len(path)
            t = np.linspace(0, 1, n)
            knuck = 1 + 0.12 * np.cos(t * nj * 2 * np.pi) ** 8
            rad = rr * (1.0 - 0.35 * t) * knuck
            m = geo.tube(path, np.stack([rad, rad * 0.78], axis=1), m=8, up=up, tip=False, cap0=True)
            ms.append(m)
            # the claw: a curved keratin hook growing from the last joint
            cb = path[-2] * 0.5 + path[-1] * 0.5
            cdir = nrm(path[-1] - path[-2])
            ctip = cb + cdir * cl * 0.8 - up * cl * (0.35 + curl * 0.4)
            cmid = cb + cdir * cl * 0.55
            cpath = geo.bezier(cb, cmid, cmid + cdir * cl * 0.2, ctip, 6)
            crad = np.linspace(1.0, 0.05, 6) * rr * 0.78 * cr
            cm = geo.tube(cpath, np.stack([crad * 0.7, crad], axis=1), m=6 if lift < 0.5 else 8, up=up, tip=True)
            (sickles if lift >= 0.5 else claws).append((cm, cb))
        self.add_feat(Mesh.join(ms), part, 'hide', bone, seed=0.4, mirror=True)
        self.add_feat(Mesh.join([c for c, _ in claws]), part, claw_mat, bone, seed=0.7, mirror=True)
        for cm, cb in sickles:
            self.add_feat(cm, part, claw_mat, bone, seed=0.8, mirror=True, gene='sickle', anchor=cb)


# ------------------------------------------------------------------------------------------------ body plans
def theropod(C):
    P = C.P
    s = P.get('scale', 1.0)
    for k in ('femur', 'tibia', 'meta', 'toe', 'hipW', 'sacrum', 'body', 'chestW', 'chestD', 'bellyD', 'neckL', 'neckR0',
              'neckR1', 'HL', 'HH', 'HW', 'TL', 'TR0', 'TR1', 'humerus', 'radius', 'hand', 'finger', 'armR', 'thighR',
              'shinR', 'metaR', 'eyeR', 'pad', 'toothL'):
        if k in P:
            P[k] = P[k] * s
    a1, a2, a3 = P['legA']
    H = P['femur'] * math.cos(a1) + P['tibia'] * math.cos(a2) + P['meta'] * math.cos(a3) + P['pad']
    J = V3(P['hipW'], H, 0.0)
    so = P.get('legOut', 0.04)
    knee = J + P['femur'] * nrm(V3(so, -math.cos(a1), math.sin(a1)))
    ankle = knee + P['tibia'] * nrm(V3(so * 0.3, -math.cos(a2), -math.sin(a2)))
    ball = ankle + P['meta'] * nrm(V3(0.0, -math.cos(a3), math.sin(a3)))
    ball[1] = P['pad']
    toe_tip = ball + V3(0, -P['pad'] * 0.4, P['toe'])
    hips = V3(0, H + P['sacrum'], -P.get('hipBack', 0.0))
    pitch = P.get('pitch', 0.1)
    d = V3(0, math.sin(pitch), math.cos(pitch))
    body = P['body']
    chest = hips + d * body
    C.bone('root', V3(0, 0, 0), hips * V3(0, 1, 0), 0.05)
    C.bone('hips', hips, hips + d * body / 3, P['chestW'])
    C.bone('spine1', hips + d * body / 3, hips + d * body * 2 / 3, P['chestW'])
    C.bone('spine2', hips + d * body * 2 / 3, chest, P['chestW'])
    # the neck: an S from the chest to the skull
    nb, nt = P['neckBase'], P['neckTop']
    t0 = V3(0, math.sin(nb), math.cos(nb))
    t1 = V3(0, math.sin(nt), math.cos(nt))
    p0 = chest + d * body * 0.08 + V3(0, P['chestD'] * 0.05, 0)
    tm = nrm(t0 + t1 * 0.8)
    p3 = p0 + tm * P['neckL'] * 0.93
    curve = geo.bezier(p0, p0 + t0 * P['neckL'] * 0.45, p3 - t1 * P['neckL'] * 0.4, p3, 64)
    nk = geo.resample(curve, NECK_N + 1)
    C.bone('chest', chest, nk[0], P['chestW'])
    for i in range(NECK_N):
        C.bone(f'neck{i + 1}', nk[i], nk[i + 1], lerp(P['neckR0'], P['neckR1'], i / (NECK_N - 1)))
    hp_ = P.get('headPitch', 0.15)
    hd = V3(0, -math.sin(hp_), math.cos(hp_))
    C.Rh = frame(hd, (0, 1, 0))
    C.pos['head'] = nk[-1]
    C.bone('head', nk[-1], C.hp(0, 0.02, 0.95), P['HH'] * 0.5)
    C.bone('jaw', C.hp(0, P['lipY'] - 0.14, 0.04), C.hp(0, P['lipY'] - 0.2, 0.9), P['HH'] * 0.3)
    C.bone('crest', C.hp(0, 0.42, 0.35), C.hp(0, 0.9, 0.2), P['HH'] * 0.3)
    C.bone('sac', lerp(nk[-2], nk[-1], 0.55) + V3(0, -P['neckR1'] * 0.95, 0.02 * s), C.hp(0, -0.9, 0.1), P['neckR1'])
    C.bone('mane', chest + V3(0, P['chestD'] * 0.4, 0), chest + V3(0, P['chestD'], 0), P['chestW'])
    # the tail: back from the hips, a little droop then level
    dr = P.get('tailDroop', 0.12)
    tl0 = hips + V3(0, -P['sacrum'] * 0.15, -P['TL'] * 0.03)
    tdir = V3(0, -math.sin(dr), -math.cos(dr))
    tcurve = geo.bezier(tl0, tl0 + tdir * P['TL'] * 0.35, tl0 + V3(0, -math.sin(dr) * 0.6, -1) * P['TL'] * 0.7 + V3(0, P.get('tailLift', 0.0), 0),
                        tl0 + V3(0, -math.sin(dr) * 0.7 + P.get('tailLift', 0.0) / P['TL'], -1) * P['TL'] * 0.98, 64)
    tk = geo.resample(tcurve, TAIL_N + 1)
    for i in range(TAIL_N):
        C.bone(f'tail{i + 1}', tk[i], tk[i + 1], lerp(P['TR0'], P['TR1'], (i / TAIL_N) ** P.get('tailExp', 0.8)))
    # legs
    C.bone('thigh_L', J, knee, P['thighR'])
    C.bone('shin_L', knee, ankle, P['shinR'])
    C.bone('foot_L', ankle, ball, P['metaR'])
    C.bone('toe_L', ball, toe_tip, P['metaR'] * 0.7)
    # arms: tucked, palms facing in
    # (P['wing']: a folded wing-arm instead: the elbow up behind the shoulder, the long wing finger swept back)
    Rs = frame(d)
    so_ = P.get('shoulder', (0.78, -0.62, -0.04))
    sh = chest + Rs @ V3(P['chestW'] * so_[0], P['chestD'] * so_[1], body * so_[2])
    ad = P.get('armDirs') or ((0.12, -0.78, -0.45), (-0.05, -0.32, 0.9), (-0.15, -0.65, 0.5), (-0.1, -0.8, 0.35))
    el = sh + nrm(V3(*ad[0])) * P['humerus']
    wr = el + nrm(V3(*ad[1])) * P['radius']
    hn = wr + nrm(V3(*ad[2])) * P['hand']
    fg = hn + nrm(V3(*ad[3])) * P['finger']
    C.bone('upperarm_L', sh, el, P['armR'])
    C.bone('forearm_L', el, wr, P['armR'] * 0.8)
    C.bone('hand_L', wr, hn, P['armR'] * 0.6)
    C.bone('finger_L', hn, fg, P['armR'] * 0.45)
    C.marks.update(H=H, ball=ball, spine=d, body=body)
    flesh_trunk(C, d)
    flesh_neck(C)
    flesh_head(C)
    flesh_tail(C)
    flesh_hind_digitigrade(C)
    flesh_arm(C)
    # toes: II, III, IV forward and the small hallux
    sp = P.get('toeSpread', 0.36)
    tr = P['metaR'] * 0.55
    spec = P.get('toeSpec') or [
        (-sp, P['toe'] * 0.82, tr, 3, P['toe'] * 0.34, 0.2, 0.0, 1.0),
        (0.02, P['toe'], tr * 1.06, 4, P['toe'] * 0.36, 0.2, 0.0, 1.0),
        (sp * 0.85, P['toe'] * 0.8, tr * 0.96, 4, P['toe'] * 0.3, 0.2, 0.0, 1.0),
        (-2.3, P['toe'] * 0.3, tr * 0.6, 2, P['toe'] * 0.2, 0.3, 0.2, 1.0)]
    if P.get('sickle'):
        # digit II held clear of the ground on its sickle claw (dromaeosaur style)
        k = P['sickle']
        spec[0] = (-sp * 0.8, P['toe'] * 0.62, tr * 1.12, 3, P['toe'] * 0.55 * k, 0.62, 0.95, 1.55)
    fwd = nrm(V3(0.06, 0, 1))
    C.digits('toe_L', ball + V3(0, P['pad'] * 0.2, -P['metaR'] * 0.2), fwd, V3(0, 1, 0), spec, 'hind', 'toe_L')
    fr = P['armR'] * 0.42
    if P.get('wing'):
        # three short clawed fingers at the wing's wrist bend, pointing down and forward; the fourth is the wing
        hd = nrm(hn - wr)
        h = P['hand']
        fspec = [(-0.5, h * 0.5, fr * 1.15, 2, h * 0.55, 0.6, 0.0, 1.25), (0.05, h * 0.62, fr * 1.25, 2, h * 0.62, 0.6, 0.0, 1.3),
                 (0.55, h * 0.48, fr * 1.05, 2, h * 0.5, 0.6, 0.0, 1.2)]
        C.digits('hand_L', hn, hd, nrm(np.cross(hd, V3(1, 0, 0)) * -1), fspec, 'fore', 'hand_L')
        return
    hn_dir = nrm(fg - hn)
    fspec = P.get('fingerSpec') or [
        (-0.5, P['finger'] * 0.7, fr, 2, P['finger'] * 0.45, 0.5, 0.0, 1.1),
        (0.0, P['finger'], fr, 3, P['finger'] * 0.5, 0.55, 0.0, 1.1),
        (0.35, P['finger'] * 0.85, fr * 0.9, 3, P['finger'] * 0.42, 0.55, 0.0, 1.0)]
    C.digits('finger_L', hn, hn_dir, nrm(np.cross(hn_dir, V3(1, 0, 0)) * -1), fspec, 'fore', 'finger_L')


def quadruped(C):
    """four legs on the same bones (the forelimb chain upperarm/forearm/hand/finger walks): pillars under a heavy
    trunk, or with legOut/armOut large, legs sprawled out to the sides"""
    P = C.P
    s = P.get('scale', 1.0)
    for k in ('femur', 'tibia', 'meta', 'toe', 'pad', 'padF', 'hipW', 'shW', 'sacrum', 'withers', 'body', 'chestW', 'chestD',
              'bellyD', 'neckL', 'neckR0', 'neckR1', 'HL', 'HH', 'HW', 'TL', 'TR0', 'TR1', 'humerus', 'radius', 'hand',
              'finger', 'armR', 'farmR', 'handR', 'thighR', 'shinR', 'metaR', 'eyeR', 'toothL'):
        if k in P:
            P[k] = P[k] * s
    a1, a2, a3 = P['legA']
    so = P.get('legOut', 0.04)
    dk = nrm(V3(so, -math.cos(a1), math.sin(a1)))
    ds = nrm(V3(P.get('shinOut', so * 0.3), -math.cos(a2), -math.sin(a2)))
    dm = nrm(V3(P.get('metaOut', 0.0), -math.cos(a3), math.sin(a3)))
    H = -(P['femur'] * dk[1] + P['tibia'] * ds[1] + P['meta'] * dm[1]) + P['pad']
    J = V3(P['hipW'], H, 0.0)
    knee = J + P['femur'] * dk
    ankle = knee + P['tibia'] * ds
    ball = ankle + P['meta'] * dm
    ball[1] = P['pad']
    toe_tip = ball + V3(0, -P['pad'] * 0.4, P['toe'])
    b1, b2, b3 = P['armA']
    ao = P.get('armOut', 0.03)
    de = nrm(V3(ao, -math.cos(b1), -math.sin(b1)))
    dw = nrm(V3(P.get('farmOut', ao * 0.3), -math.cos(b2), math.sin(b2)))
    dh = nrm(V3(P.get('handOut', 0.0), -math.cos(b3), math.sin(b3)))
    padF = P.get('padF', P['pad'])
    Hf = -(P['humerus'] * de[1] + P['radius'] * dw[1] + P['hand'] * dh[1]) + padF
    body = P['body']
    hips = V3(0, H + P['sacrum'], 0)
    pitch = math.asin(max(-0.6, min(0.6, (Hf + P['withers'] - hips[1]) / body)))
    d = V3(0, math.sin(pitch), math.cos(pitch))
    chest = hips + d * body
    C.bone('root', V3(0, 0, 0), hips * V3(0, 1, 0), 0.05)
    C.bone('hips', hips, hips + d * body / 3, P['chestW'])
    C.bone('spine1', hips + d * body / 3, hips + d * body * 2 / 3, P['chestW'])
    C.bone('spine2', hips + d * body * 2 / 3, chest, P['chestW'])
    nb, nt = P['neckBase'], P['neckTop']
    t0 = V3(0, math.sin(nb), math.cos(nb))
    t1 = V3(0, math.sin(nt), math.cos(nt))
    p0 = chest + d * body * 0.06 + V3(0, P['chestD'] * 0.05, 0)
    tm = nrm(t0 + t1 * 0.8)
    p3 = p0 + tm * P['neckL'] * 0.93
    curve = geo.bezier(p0, p0 + t0 * P['neckL'] * 0.45, p3 - t1 * P['neckL'] * 0.4, p3, 64)
    nk = geo.resample(curve, NECK_N + 1)
    C.bone('chest', chest, nk[0], P['chestW'])
    for i in range(NECK_N):
        C.bone(f'neck{i + 1}', nk[i], nk[i + 1], lerp(P['neckR0'], P['neckR1'], i / (NECK_N - 1)))
    hp_ = P.get('headPitch', 0.15)
    hd = V3(0, -math.sin(hp_), math.cos(hp_))
    C.Rh = frame(hd, (0, 1, 0))
    C.pos['head'] = nk[-1]
    C.bone('head', nk[-1], C.hp(0, 0.02, 0.95), P['HH'] * 0.5)
    C.bone('jaw', C.hp(0, P['lipY'] - 0.14, 0.04), C.hp(0, P['lipY'] - 0.2, 0.9), P['HH'] * 0.3)
    C.bone('crest', C.hp(0, 0.42, 0.35), C.hp(0, 0.9, 0.2), P['HH'] * 0.3)
    C.bone('sac', lerp(nk[-2], nk[-1], 0.55) + V3(0, -P['neckR1'] * 0.95, 0.02 * s), C.hp(0, -0.9, 0.1), P['neckR1'])
    C.bone('mane', chest + V3(0, P['chestD'] * 0.4, 0), chest + V3(0, P['chestD'], 0), P['chestW'])
    dr = P.get('tailDroop', 0.12)
    tl0 = hips + V3(0, -P['sacrum'] * 0.15, -P['TL'] * 0.03)
    tdir = V3(0, -math.sin(dr), -math.cos(dr))
    tcurve = geo.bezier(tl0, tl0 + tdir * P['TL'] * 0.35, tl0 + V3(0, -math.sin(dr) * 0.6, -1) * P['TL'] * 0.7 + V3(0, P.get('tailLift', 0.0), 0),
                        tl0 + V3(0, -math.sin(dr) * 0.7 + P.get('tailLift', 0.0) / P['TL'], -1) * P['TL'] * 0.98, 64)
    tk = geo.resample(tcurve, TAIL_N + 1)
    for i in range(TAIL_N):
        C.bone(f'tail{i + 1}', tk[i], tk[i + 1], lerp(P['TR0'], P['TR1'], (i / TAIL_N) ** P.get('tailExp', 0.8)))
    C.bone('thigh_L', J, knee, P['thighR'])
    C.bone('shin_L', knee, ankle, P['shinR'])
    C.bone('foot_L', ankle, ball, P['metaR'])
    C.bone('toe_L', ball, toe_tip, P['metaR'] * 0.7)
    S = V3(P['shW'], Hf, chest[2] - body * P.get('shBack', 0.08))
    el = S + de * P['humerus']
    wr = el + dw * P['radius']
    fb = wr + dh * P['hand']
    fb[1] = padF
    ftip = fb + V3(0, -padF * 0.4, P['finger'])
    C.bone('upperarm_L', S, el, P['armR'])
    C.bone('forearm_L', el, wr, P['farmR'])
    C.bone('hand_L', wr, fb, P['handR'])
    C.bone('finger_L', fb, ftip, P['handR'] * 0.7)
    C.marks.update(H=H, ball=ball, spine=d, body=body)
    flesh_trunk(C, d)
    flesh_neck(C)
    flesh_head(C)
    flesh_tail(C)
    flesh_hind_digitigrade(C)
    flesh_fore_quad(C)
    up = V3(0, 1, 0)
    tr = P['metaR'] * 0.5
    spec = P.get('toeSpec') or [(-0.45, P['toe'] * 0.75, tr, 2, P['toe'] * 0.3, 0.15, 0.0, 1.5),
                                (0.0, P['toe'], tr * 1.1, 2, P['toe'] * 0.32, 0.15, 0.0, 1.6),
                                (0.45, P['toe'] * 0.75, tr, 2, P['toe'] * 0.3, 0.15, 0.0, 1.5)]
    C.digits('toe_L', ball + V3(0, P['pad'] * 0.2, -P['metaR'] * 0.2), nrm(V3(P.get('toeYaw', 0.06), 0, 1)), up, spec, 'hind', 'toe_L')
    fr = P['handR'] * 0.5
    fspec = P.get('fingerSpec') or [(-0.5, P['finger'] * 0.75, fr, 2, P['finger'] * 0.3, 0.15, 0.0, 1.5),
                                    (0.0, P['finger'], fr * 1.1, 2, P['finger'] * 0.32, 0.15, 0.0, 1.6),
                                    (0.5, P['finger'] * 0.75, fr, 2, P['finger'] * 0.3, 0.15, 0.0, 1.5)]
    C.digits('finger_L', fb + V3(0, padF * 0.2, -P['handR'] * 0.2), nrm(V3(P.get('fingerYaw', 0.1), 0, 1)), up, fspec, 'fore', 'finger_L')


def flesh_fore_quad(C):
    """a walking forelimb: the shoulder's muscle mass, the upper arm, the elbow, a tapering forearm, the wrist and a
    padded hand"""
    P = C.P
    p = C.pos
    k = P.get('k', 0.045) * P.get('scale', 1.0) * 0.8
    S, el, wr, fb = p['upperarm_L'], p['forearm_L'], p['hand_L'], p['finger_L']
    ar, fr, hr = P['armR'], P['farmR'], P['handR']
    Ra = frame(nrm(el - S), V3(0, 0, 1))
    C.add(ell(lerp(S, el, 0.12) + V3(-ar * 0.15, ar * 0.35, 0), (ar * 1.05, ar * 1.25, P['humerus'] * 0.5), Ra, k=k * 1.6), mirror=True)
    C.add(ell(lerp(S, el, 0.55), (ar * 0.8, ar * 0.85, P['humerus'] * 0.42), Ra, k=k), mirror=True)
    C.add(ell(el, (fr * 0.95,) * 3, k=k * 0.6), mirror=True)
    Rf = frame(nrm(wr - el), V3(0, 0, 1))
    C.add(cone(el, wr, fr, fr * P.get('farmTaper', 0.68), wx=0.85, up=Rf[:, 1], k=k * 0.7), mirror=True)
    C.add(ell(lerp(el, wr, 0.3) + Rf[:, 1] * fr * 0.3, (fr * 0.7, fr * 0.75, P['radius'] * 0.3), Rf, k=k), mirror=True)
    C.add(ell(wr, (hr * 1.0,) * 3, k=k * 0.5), mirror=True)
    C.add(cone(wr, fb, hr, hr * 0.85, wx=0.85, up=frame(nrm(fb - wr), V3(0, 0, 1))[:, 1], k=k * 0.5), mirror=True)
    C.add(ell(fb + V3(0, 0, hr * 0.2), (hr * 1.3, P.get('padF', P['pad']) * 0.9, hr * 1.3), k=k * 0.5), mirror=True)


# ------------------------------------------------------------------------------------------------ the masses
def flesh_trunk(C, d):
    P = C.P
    p = C.pos
    R = frame(d)
    up = R[:, 1]
    W, D, B = P['chestW'], P['chestD'], P['bellyD']
    body = C.marks['body']
    k = P.get('k', 0.045) * P.get('scale', 1.0)
    hips, chest = p['hips'], p['chest']
    C.add(ell(lerp(hips, chest, 0.6) - up * D * 0.55, (W, D, body * 0.5), R, k=k))
    C.add(ell(lerp(hips, chest, 0.3) - up * B * 0.6, (W * 0.92, B * 0.86, body * 0.38), R, k=k))
    C.add(ell(chest - up * D * 0.6 + d * body * 0.02, (W * 0.74, D * 0.5, body * 0.2), R, k=k))
    C.add(cone(hips + up * W * 0.05, chest + up * W * 0.02, W * 0.5, W * 0.44, wx=1.25, wy=0.6, up=up, k=k))
    C.add(ell(hips - up * P['sacrum'] * 0.25 + d * body * 0.03, (P['hipW'] * 1.55, P['sacrum'] * 1.55, body * 0.32), R, k=k))
    # the pubic boot between the thighs, the flank's skin fold toward the knee
    C.add(ell(hips - up * (P['sacrum'] + B * 0.75) + d * body * 0.12, (P['hipW'] * 0.9, B * 0.45, body * 0.2), R, k=k))
    C.add(ell(lerp(hips, chest, 0.16) - up * B * 0.95 + V3(W * 0.5, 0, 0), (W * 0.28, B * 0.2, body * 0.22), R, k=k * 1.2), mirror=True)


def flesh_neck(C):
    P = C.P
    p = C.pos
    k = P.get('k', 0.045) * P.get('scale', 1.0) * 0.8
    deep = P.get('neckDeep', 1.25)
    chain = [p['chest'] + (p['neck1'] - p['chest']) * 0.4] + [p[f'neck{i}'] for i in range(1, NECK_N + 1)] + [p['head']]
    for i in range(len(chain) - 1):
        a, b = chain[i], chain[i + 1]
        t0, t1 = max(0, i - 1) / NECK_N, i / NECK_N
        r0 = lerp(P['neckR0'] * 1.25, P['neckR1'], t0)
        r1 = lerp(P['neckR0'] * 1.25, P['neckR1'], t1)
        C.add(cone(a, b, r0, r1, wx=1 / deep, wy=1.0, up=V3(0, 1, 0) if i < 3 else C.Rh[:, 1], k=k if i == 0 else k * 0.08))
    # the throat (a soft ventral fold from the chest to the jaw) and the nuchal ridge along the top
    nk = geo.resample(np.array(chain), 24)
    T, Nn, B = geo.transport_frames(nk, (0, 1, 0))
    rr = np.array([lerp(P['neckR0'] * 1.2, P['neckR1'], i / 23) for i in range(24)])
    for i in range(0, 23, 2):
        j = min(i + 2, 23)
        C.add(cone(nk[i] - Nn[i] * rr[i] * 0.5, nk[j] - Nn[j] * rr[j] * 0.5, rr[i] * 0.55, rr[j] * 0.55, wx=1.0, wy=0.8, up=Nn[i], k=k * 0.15 if i else k))
        C.add(cone(nk[i] + Nn[i] * rr[i] * 0.62, nk[j] + Nn[j] * rr[j] * 0.62, rr[i] * 0.3, rr[j] * 0.3, wx=1.0, wy=0.7, up=Nn[i], k=k * 0.15 if i else k))


def flesh_head(C):
    P = C.P
    hp = C.hp
    Rh = C.Rh
    HW, HH, HL = P['HW'], P['HH'], P['HL']
    k = HH * 0.18
    ly = P['lipY']
    # cranium, occiput, snout, cheeks, brow, nasal ridge
    C.add(ell(hp(0, 0.2, 0.12), (0.5 * HW, 0.42 * HH, 0.24 * HL), Rh, k=k))
    C.add(ell(hp(0, 0.02, -0.03), (0.42 * HW, 0.42 * HH, 0.16 * HL), Rh, k=k))
    sn0, sn1 = P.get('snoutR', (0.42, 0.17))
    wx = P.get('snoutW', 0.9) * HW / HH
    C.add(cone(hp(0, 0.12, 0.26), hp(0, P.get('noseY', 0.02), 0.9), sn0 * HH, sn1 * HH, wx=wx, wy=1.0, up=Rh[:, 1], k=k))
    C.add(ell(hp(0.36, 0.0, 0.1), (0.17 * HW, 0.22 * HH, 0.2 * HL), Rh, k=k), mirror=True)
    br = P.get('brow', 1.0)
    C.add(ell(hp(0.3, 0.38, 0.3), (0.15 * HW * br, 0.08 * HH * br, 0.17 * HL * (0.8 + 0.2 * br)), Rh, k=k * 0.6), mirror=True)
    C.add(cone(hp(0, 0.4, 0.33), hp(0, P.get('noseY', 0.02) + 0.18, 0.84), 0.07 * HH, 0.045 * HH, wx=0.9, up=Rh[:, 1], k=k * 0.6))
    # nostrils, the antorbital hollow
    C.add(ell(hp(0.12, P.get('noseY', 0.02) + 0.06, 0.875), (0.035 * HW, 0.03 * HH, 0.045 * HL), Rh, k=0.012 * HH, op='sub'), mirror=True)
    C.add(ell(hp(0.5, 0.16, 0.5), (0.09 * HW, 0.11 * HH, 0.15 * HL), Rh, k=0.25 * HH, op='sub'), mirror=True)
    # the palate: everything under the lip line in front of the jaw hinge is cut flat
    C.add(box(hp(0, ly - 0.6, 0.62), (0.8 * HW, 0.6 * HH, 0.52 * HL), Rh, k=0.035 * HH, op='sub'))
    # the lower jaw (solid 1): deep at the back, a narrow chin, a throat web back toward the neck
    jw = P.get('jawW', 0.84)
    C.add(ell(hp(0, ly - 0.17, 0.16), (0.5 * HW * jw, 0.2 * HH, 0.22 * HL), Rh, k=k, solid=1))
    jr0, jr1 = P.get('jawR', (0.21, 0.1))
    C.add(cone(hp(0, ly - 0.14, 0.12), hp(0, ly - 0.09, 0.88), jr0 * HH, jr1 * HH, wx=0.42 * HW * jw / (jr0 * HH), wy=1.0, up=Rh[:, 1], k=k, solid=1))
    C.add(ell(hp(0, ly - 0.36, -0.05), (0.34 * HW * jw, 0.17 * HH, 0.24 * HL), Rh, k=k, solid=1))
    C.add(box(hp(0, ly + 0.6, 0.5), (0.9 * HW, 0.6 * HH, 0.7 * HL), Rh, k=0.03 * HH, op='sub', solid=1))


def flesh_tail(C):
    P = C.P
    p = C.pos
    k = P.get('k', 0.045) * P.get('scale', 1.0) * 0.8
    deep = P.get('tailDeep', 1.3)
    pts = [p['hips']] + [p[f'tail{i}'] for i in range(1, TAIL_N + 1)] + [C.tip[f'tail{TAIL_N}']]
    rs = [P['TR0'] * 1.15] + [C.brad[f'tail{i}'] for i in range(1, TAIL_N + 1)] + [P['TR1']]
    for i in range(len(pts) - 1):
        C.add(cone(pts[i], pts[i + 1], rs[i], rs[i + 1], wx=1 / deep, wy=1.0, k=k if i == 0 else k * 0.06))
    # the caudofemoralis: the tail base's great muscle, pulling the thighs back
    for sgn in (1,):
        a = lerp(p['tail1'], p['tail2'], 0.6) + V3(P['TR0'] * 0.35, -P['TR0'] * 0.3, 0)
        b = lerp(p['thigh_L'], p['shin_L'], 0.25) + V3(0, 0, -P['thighR'] * 0.5)
        C.add(cone(a, b, P['TR0'] * 0.55, P['thighR'] * 0.5, k=k), mirror=True)


def flesh_hind_digitigrade(C):
    P = C.P
    p = C.pos
    k = P.get('k', 0.045) * P.get('scale', 1.0) * 0.8
    J, kn, an, bl = p['thigh_L'], p['shin_L'], p['foot_L'], p['toe_L']
    fd = nrm(kn - J)
    Rt = frame(fd, V3(0, 0, 1))
    tr = P['thighR']
    C.add(ell(lerp(J, kn, 0.36) + V3(tr * 0.06, 0, -tr * 0.08), (tr * 0.85, tr * 1.1, P['femur'] * 0.66), Rt, k=k * 1.6), mirror=True)
    C.add(ell(lerp(J, kn, 0.7) + V3(tr * 0.1, 0, tr * 0.12), (tr * 0.6, tr * 0.62, P['femur'] * 0.36), Rt, k=k), mirror=True)
    C.add(ell(kn, (tr * 0.42, tr * 0.42, tr * 0.42), k=k * 0.6), mirror=True)
    sd = nrm(an - kn)
    Rs = frame(sd, V3(0, 0, 1))
    C.add(cone(kn, an, P['shinR'], P['shinR'] * P.get('shinTaper', 0.42), wx=0.8, up=Rs[:, 1], k=k * 0.7), mirror=True)
    C.add(ell(lerp(kn, an, 0.3) - Rs[:, 1] * P['shinR'] * 0.45, (P['shinR'] * 0.62, P['shinR'] * 0.7, P['tibia'] * 0.32), Rs, k=k), mirror=True)
    C.add(ell(an, (P['metaR'] * 0.95,) * 3, k=k * 0.5), mirror=True)
    md = nrm(bl - an)
    C.add(cone(an, bl, P['metaR'], P['metaR'] * 0.78, wx=0.82, up=frame(md, V3(0, 0, 1))[:, 1], k=k * 0.5), mirror=True)
    C.add(ell(bl + V3(0, 0, P['metaR'] * 0.2), (P['metaR'] * 1.25, P['pad'] * 0.9, P['metaR'] * 1.3), k=k * 0.5), mirror=True)


def flesh_arm(C):
    P = C.P
    p = C.pos
    k = P.get('k', 0.045) * P.get('scale', 1.0) * 0.5
    r = P['armR']
    sh, el, wr, hn = p['upperarm_L'], p['forearm_L'], p['hand_L'], p['finger_L']
    C.add(cone(sh, el, r * 1.1, r * 0.72, k=k), mirror=True)
    C.add(ell(lerp(sh, el, 0.35), (r * 0.9, r * 0.8, P['humerus'] * 0.4), frame(el - sh), k=k), mirror=True)
    C.add(cone(el, wr, r * 0.75, r * 0.5, wx=0.85, k=k), mirror=True)
    C.add(cone(wr, hn, r * 0.52, r * 0.42, wx=0.6, up=V3(1, 0, 0), k=k * 0.6), mirror=True)
    if P.get('wing'):
        # the wing finger: a long, tapering strut for the membrane, a knuckle at its root
        fg = C.tip['finger_L']
        C.add(ell(hn, (r * 0.5,) * 3, k=k * 0.5), mirror=True)
        C.add(cone(hn, lerp(hn, fg, 0.55), r * 0.42, r * 0.26, wx=0.8, k=k * 0.4), mirror=True)
        C.add(cone(lerp(hn, fg, 0.55), fg, r * 0.26, r * 0.1, wx=0.8, k=k * 0.2), mirror=True)


# ------------------------------------------------------------------------------------------------ parts and skirts
def _seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(float(ab @ ab), 1e-12), 0, 1)
    q = a + t[:, None] * ab
    return np.linalg.norm(P - q, axis=1), t


def chain_dist(C, P, names, include_tip=True):
    """distance from points to a chain of bones (each bone a segment joint -> tip)"""
    best = np.full(len(P), 1e9)
    for b in names:
        d, _ = _seg_dist(P, C.pos[b], C.tip[b])
        best = np.minimum(best, d)
    return best


def limb_names(kind, side):
    ch = LIMB_HIND if kind == 'hind' else LIMB_FORE
    return [f'{b}_{side}' for b in ch]


def classify(C, P):
    """the part of each body-hide point (solid 0), its signed distance past the part's cut (< 0 inside the part), and
    whether it lies in a child's skirt zone (part name or '')"""
    n = len(P)
    part = np.array(['torso'] * n, dtype=object)
    skirt = np.array([''] * n, dtype=object)
    sdist = np.zeros(n)
    axial_torso = chain_dist(C, P, ['hips', 'spine1', 'spine2', 'chest'])
    cuts = cut_planes(C)
    # the tail, the neck, the head (in that order: the head overrides the neck)
    for name in ('tail', 'neck', 'head'):
        o, nn, m = cuts[name]
        s = (P - o) @ nn
        near = chain_dist(C, P, [b for b in AXIAL if REGION[b] == name] + ([f'neck{NECK_N}'] if name == 'head' else []))
        if name == 'tail':
            ok = near < axial_torso * 1.6 + 0.02
        else:
            ok = np.ones(n, bool)
        inp = (s > 0) & ok
        part[inp] = name
        sk = (s <= 0) & (s > -m) & ok & (near < axial_torso + C.length * 0.05)
        skirt[sk & (skirt == '')] = name
        sdist[sk] = -s[sk]
    for kind in ('hind', 'fore'):
        for side in 'LR':
            o, nn, m = cuts[f'{kind}_{side}']
            s = (P - o) @ nn
            names = limb_names(kind, side)
            dl = chain_dist(C, P, names)
            dax = chain_dist(C, P, [b for b in AXIAL])
            sgn = np.sign(P[:, 0]) == (1 if side == 'L' else -1)
            env = C.brad[names[0]] * 1.9
            ok = sgn & (dl < np.minimum(dax * 0.95, env * 2.2))
            inp = (s > 0) & ok
            part[inp] = kind
            sk = (s <= 0) & (s > -m) & sgn & (dl < env)
            skirt[sk] = kind
            sdist[sk] = -s[sk]
            if kind == 'fore' and C.P.get('wing'):
                # a folded wing crosses back over its own cut plane: its distal chain claims its flesh
                dd = chain_dist(C, P, names[1:])
                ov = sgn & (dd < C.brad[names[1]] * 2.6) & (dd < dax * 0.7)
                part[ov] = kind
                skirt[ov] = ''
                sdist[ov] = 0.0
    return part, skirt, sdist


def cut_planes(C):
    p = C.pos
    P = C.P
    out = {}
    nt = nrm(p['tail2'] - p['tail1'])
    out['tail'] = (p['tail1'] + nt * P['TR0'] * 0.25, nt, P['TR0'] * 0.6)
    nn = nrm(p['neck2'] - p['neck1'])
    out['neck'] = (p['neck1'] + nn * P['neckR0'] * 0.2, nn, P['neckR0'] * 0.7)
    nh = nrm(p['head'] - p[f'neck{NECK_N}'])
    out['head'] = (p['head'] - nh * P['HL'] * 0.12, nh, P['neckR1'] * 0.8)
    for kind, root, cutf in (('hind', 'thigh', P.get('hindCut', 0.36)), ('fore', 'upperarm', P.get('foreCut', 0.3))):
        for side in 'LR':
            a, b = p[f'{root}_{side}'], C.tip[f'{root}_{side}']
            dd = nrm(b - a)
            out[f'{kind}_{side}'] = (lerp(a, b, cutf), dd, C.brad[f'{root}_{side}'] * 0.8)
    return out


# ------------------------------------------------------------------------------------------------ skin weights
def _chain_weights(C, P, names, bz=0.38):
    """weights along a chain of bones by projection: the nearest bone segment, blended with its neighbours across
    the joints; returns (n, len(names)) and the arc parameter (metres from the chain's start)"""
    n = len(P)
    segs = [(C.pos[b], C.tip[b]) for b in names]
    D = np.zeros((n, len(names)))
    T = np.zeros((n, len(names)))
    for j, (a, b) in enumerate(segs):
        D[:, j], T[:, j] = _seg_dist(P, a, b)
    j = np.argmin(D, axis=1)
    t = T[np.arange(n), j]
    W = np.zeros((n, len(names)))
    W[np.arange(n), j] = 1.0
    # toward the previous bone near this bone's start, toward the next near its end
    prev = (t < bz) & (j > 0)
    f = 0.5 + 0.5 * sstep(0, 1, t[prev] / bz)
    W[np.where(prev)[0], j[prev]] = f
    W[np.where(prev)[0], j[prev] - 1] += 1 - f
    nxt = (t > 1 - bz) & (j < len(names) - 1)
    f = 0.5 * sstep(0, 1, (t[nxt] - (1 - bz)) / bz)
    W[np.where(nxt)[0], j[nxt]] -= f
    W[np.where(nxt)[0], j[nxt] + 1] += f
    lens = np.array([np.linalg.norm(b - a) for a, b in segs])
    s = np.r_[0, np.cumsum(lens)][j] + t * lens[j]
    return W, s


def weights(C, P, part, solid, fixed=None):
    """skin weights for points P (rest pose) of a part: (n, 4) bone indices into BONES and (n, 4) weights"""
    n = len(P)
    Wfull = np.zeros((n, len(BONES)))
    bi = {b: i for i, b in enumerate(BONES)}
    if fixed is not None:
        Wfull[:, bi[fixed]] = 1.0
        return _top4(Wfull)
    Wfull = _wfull(C, P, part)
    if part in ('torso', 'hind', 'fore') and solid == 0:
        Wfull = _limb_seam(C, P, part, Wfull)
    if part == 'head' and solid == 1:
        q = C.to_head(P)
        wj = sstep(-0.32, -0.02, q[:, 2])
        Wfull *= (1 - wj)[:, None]
        Wfull[:, bi['jaw']] += wj
    return _top4(Wfull)


def _limb_seam(C, P, part, W):
    """one weight field across each limb's cut, the same for the trunk and for the limb (its skirt included) at the
    same point: the trunk's weights a little short of the cut, blending to the limb's past it. A skirt sunk under the
    trunk then moves with the trunk, and a swinging limb cannot lift it out through the hide."""
    cuts = cut_planes(C)
    for kind in ('hind', 'fore'):
        if part not in ('torso', kind) or (kind == 'fore' and C.P.get('wing')):
            continue    # a folded wing crosses back over its own cut: it keeps the limb's weights
        for side in 'LR':
            names = limb_names(kind, side)
            o, nn, m = cuts[f'{kind}_{side}']
            sgn = (P[:, 0] >= 0) if side == 'L' else (P[:, 0] < 0)
            env = C.brad[names[0]] * 1.9
            if part == 'torso':
                dl = chain_dist(C, P, names)
                h = sstep(-0.1 * m, 0.2 * m, (P - o) @ nn) * (1 - sstep(env * 1.8, env * 2.2, dl)) * sgn
            else:
                h = np.where(sgn, sstep(-0.1 * m, 0.2 * m, (P - o) @ nn), 1.0)
            sel = (h > 0) if part == 'torso' else (h < 1)
            if not sel.any():
                continue
            other = _wfull(C, P[sel], kind if part == 'torso' else 'torso')
            hs = h[sel][:, None]
            W[sel] = W[sel] * (1 - hs) + other * hs if part == 'torso' else other * (1 - hs) + W[sel] * hs
    return W


def _wfull(C, P, part):
    """the (n, len(BONES)) weight field of a part, before the limb seam and the jaw"""
    n = len(P)
    Wfull = np.zeros((n, len(BONES)))
    bi = {b: i for i, b in enumerate(BONES)}
    if part in ('torso', 'neck', 'head', 'tail', 'back'):
        names = [b for b in AXIAL if b in GATE[part]]
        W, _ = _chain_weights(C, P, names)
        for j, b in enumerate(names):
            Wfull[:, bi[b]] += W[:, j]
        if part == 'torso':
            # the upper thighs and shoulders swing with the limbs
            for kind, root in (('hind', 'thigh'), ('fore', 'upperarm')):
                for side in 'LR':
                    b = f'{root}_{side}'
                    a, e = C.pos[b], C.tip[b]
                    dd = e - a
                    L = np.linalg.norm(dd)
                    u = ((P - a) @ dd) / (L * L)
                    rad = np.linalg.norm((P - a) - np.outer(u, dd), axis=1)
                    R0 = C.brad[b] * (1.15 if kind == 'hind' else 1.3)
                    cutf = C.P.get('hindCut', 0.36) if kind == 'hind' else C.P.get('foreCut', 0.3)
                    wl = sstep(-0.12, cutf * 0.85, u) * (1 - sstep(R0, R0 * 1.6, rad))
                    sgn = (np.sign(P[:, 0]) == (1 if side == 'L' else -1))
                    wl = wl * sgn
                    Wfull *= (1 - wl)[:, None]
                    Wfull[:, bi[b]] += wl
    elif part in ('hind', 'fore'):
        for side in 'LR':
            sel = (P[:, 0] >= 0) if side == 'L' else (P[:, 0] < 0)
            if not sel.any():
                continue
            names = limb_names(part, side)
            W, _ = _chain_weights(C, P[sel], names, bz=0.3)
            idx = np.where(sel)[0]
            for j, b in enumerate(names):
                Wfull[idx, bi[b]] += W[:, j]
    return Wfull


def _top4(W):
    idx = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, idx, axis=1)
    w = np.maximum(w, 0)
    s = w.sum(axis=1, keepdims=True)
    w = np.where(s > 0, w / np.maximum(s, 1e-9), np.array([1.0, 0, 0, 0]))
    return idx.astype(np.uint16), w.astype(np.float32)


# ------------------------------------------------------------------------------------------------ painting fields
def body_coords(C, P, part, solid):
    """per point: (u metres along its chain, v metres round it from the dorsal line, |side|)"""
    n = len(P)
    if part in ('hind', 'fore'):
        u = np.zeros(n)
        v = np.zeros(n)
        for side in 'LR':
            sel = (P[:, 0] >= 0) if side == 'L' else (P[:, 0] < 0)
            names = limb_names(part, side)
            _, s = _chain_weights(C, P[sel], names)
            u[sel] = s
            v[sel] = _around(C, P[sel], names, V3(0, 0, 1))
        return np.stack([u, v, np.abs(P[:, 0])], axis=1)
    names = AXIAL
    _, s = _chain_weights(C, P, names)
    v = _around(C, P, names, V3(0, 1, 0))
    return np.stack([s, v, np.abs(P[:, 0])], axis=1)


def _around(C, P, names, ref):
    n = len(P)
    D = np.zeros((n, len(names)))
    for j, b in enumerate(names):
        D[:, j], _ = _seg_dist(P, C.pos[b], C.tip[b])
    j = np.argmin(D, axis=1)
    out = np.zeros(n)
    for jj, b in enumerate(names):
        sel = j == jj
        if not sel.any():
            continue
        a, e = C.pos[b], C.tip[b]
        ax = nrm(e - a)
        r0 = ref - ax * np.dot(ref, ax)
        if np.linalg.norm(r0) < 1e-3:
            r0 = V3(0, 0, 1) - ax * ax[2]
        r0 = nrm(r0)
        q = P[sel] - a
        q = q - np.outer(q @ ax, ax)
        rr = np.linalg.norm(q, axis=1)
        cosang = np.clip((q @ r0) / np.maximum(rr, 1e-9), -1, 1)
        out[sel] = np.arccos(cosang) * rr
    return out


def zones(C, P, N, part, solid):
    """paint fields per hide point: belly (countershading), display, dirt, scale (0 fine .. 1 scutes), mouth, glow,
    fold (skin creases)"""
    n = len(P)
    up = N[:, 1].copy()
    if part == 'head':
        up = N @ C.Rh[:, 1]
    belly = sstep(0.25, -0.65, up)
    H = C.marks['H']
    dirt = sstep(H * 0.42, H * 0.02, P[:, 1]) * (1.0 if part in ('hind', 'fore') else 0.4)
    scale = np.clip(sstep(-0.1, 0.7, up) * 0.9 + 0.1, 0, 1)
    if part in ('hind', 'fore'):
        scale *= 0.7
    mouth = np.zeros(n)
    glow = np.zeros(n)
    display = np.zeros(n)
    fold = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        ly = C.P['lipY']
        nh = N @ C.Rh[:, 1]
        if solid == 0:
            mouth = sstep(0.72, 0.95, -nh) * (q[:, 1] < ly + 0.04) * sstep(0.04, 0.14, q[:, 2])
        else:
            mouth = sstep(0.72, 0.95, nh) * (q[:, 1] > ly - 0.04)
        scale = np.where(q[:, 2] > 0.6, np.maximum(scale, 0.75), scale)
    if part == 'neck':
        fold = np.ones(n) * 0.7
    mark = np.zeros(n)
    fn = C.sp.get('zones')
    if fn:
        z = fn(C, P, N, part, solid)
        display = z.get('display', display)
        glow = z.get('glow', glow)
        mark = z.get('mark', mark)
        fold = z.get('fold', fold)
        dirt = z.get('dirt', dirt)
        if z.get('belly') is not None:
            belly = np.clip(belly + z['belly'], 0, 1)
    return dict(belly=belly, display=display, dirt=dirt, scale=scale, mouth=mouth, glow=glow, fold=fold, mark=mark * (1 - mouth))
