"""The game skeleton of a fitted species and the skin weights of its hide.

Bones sit at joints with identity rest rotations (the Animator's convention, src/life/morph.ts); legs carry the rest
frame of each segment (the Animator aims a segment from its rest direction, so a bent rest pose stays bent) and the
height of the fetlock or ankle above the ground (its IK target). Names follow the old rig: hips, chest, ribs, neck0,
neck1, head, jaw, tail0..3, lid-1/lid1, eye-1/eye1, pupil-1/pupil1, ear-1/ear1, leg<pair><side>, ..b, ..c, foot<pair><side>.
"""
from __future__ import annotations

import math

import numpy as np

import topo
from topo import M, L, NL, RINGS, KL
from sdf import nrm

PAIR = dict(f=0, m=1, h=2)


class Skeleton:
    def __init__(self):
        self.names, self.parent, self.pos = [], [], []
        self.meta = {}

    def add(self, name, parent, pos):
        self.names.append(name)
        self.parent.append(-1 if parent is None else self.names.index(parent))
        self.pos.append(np.asarray(pos, dtype=np.float64))
        return len(self.names) - 1

    def i(self, name):
        return self.names.index(name)


def quat_of(m):
    """quaternion (x, y, z, w) of a rotation matrix (columns = basis)"""
    t = m[0, 0] + m[1, 1] + m[2, 2]
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        return [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s]
    if m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        return [0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
    if m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        return [(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
    s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
    return [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s]


def rest_frame(d, pole):
    """the Animator's aim() basis for a segment pointing along d with its knee toward pole; returns the inverse
    (transpose) as a quaternion"""
    ay = -nrm(d)
    az = np.asarray(pole, dtype=np.float64) - ay * float(np.dot(pole, ay))
    if np.linalg.norm(az) < 1e-6:
        az = np.array([0, 0, 1.0])
    az = nrm(az)
    ax = np.cross(ay, az)
    Rm = np.stack([ax, ay, az], axis=1)
    return [round(float(x), 5) for x in quat_of(Rm.T)]


def limb_bones(lb, pair, s):
    """a limb's four bone names: a leg's leg<pair><side>, ..b, ..c, foot<pair><side>; a biped's arm (arm, armb, armc,
    hand) or a bat's wing arm (wing, wingb, wingc, thumb), per side"""
    role = getattr(lb, 'role', 'leg')
    if role == 'wing':
        return ['wing%d' % s, 'wingb%d' % s, 'wingc%d' % s, 'thumb%d' % s]
    if role == 'arm':
        return ['arm%d' % s, 'armb%d' % s, 'armc%d' % s, 'hand%d' % s]
    n = 'leg%d%d' % (pair, s)
    return [n, n + 'b', n + 'c', 'foot%d%d' % (pair, s)]


def build_skeleton(B, F):
    """bones from the anatomy's joints and the fitted tube"""
    K = Skeleton()
    C, S = F.C, F.S
    G = F.G
    hj = B.limbs['h'].J[0]
    hips = np.array([0.0, hj[1], hj[2]])
    K.add('hips', None, hips)
    # the tail: four bones down the tail rings
    tr = [RINGS['TR'], 6, 4, 2]
    for i, r in enumerate(tr):
        K.add('tail%d' % i, 'hips' if i == 0 else 'tail%d' % (i - 1), G.at(S[r]))
    K.add('chest', 'hips', C[RINGS['WA']])
    rib = (C[RINGS['FS0']] + C[RINGS['WA']]) / 2
    K.add('ribs', 'chest', rib)
    K.add('neck0', 'chest', C[RINGS['NB']])
    K.add('neck1', 'neck0', C[(RINGS['NB'] + RINGS['PO']) // 2])
    K.add('head', 'neck1', C[RINGS['PO']])
    jw = B.marks['jaw']
    K.add('jaw', 'head', jw['tmj'])
    e = B.marks['eye']
    for s in (-1, 1):
        c = e['c'] * np.array([s, 1, 1])
        g = e['gaze'] * np.array([s, 1, 1])
        K.add('lid%d' % s, 'head', c)
        K.add('eye%d' % s, 'head', c)
        K.add('pupil%d' % s, 'eye%d' % s, c + g * e['r'])
    if 'ear' in B.marks:
        for s in (-1, 1):
            K.add('ear%d' % s, 'head', B.marks['ear']['root'] * np.array([s, 1, 1]))
    legs = []
    for key in ('f', 'm', 'h'):
        if key not in B.limbs:
            continue
        lb = B.limbs[key]
        pair = PAIR[key] if 'm' in B.limbs else (0 if key == 'f' else 1)
        par = 'hips' if key == 'h' else 'chest'
        for s in (-1, 1):
            J = [j * np.array([s, 1, 1]) for j in lb.J]
            names = limb_bones(lb, pair, s)
            K.add(names[0], par, J[0])
            K.add(names[1], names[0], J[1])
            K.add(names[2], names[1], J[2])
            K.add(names[3], names[2], J[3])
            K.meta.setdefault('limbs', {})[(key, s)] = [K.i(x) for x in names]
            if getattr(lb, 'role', 'leg') != 'leg':
                continue
            kind = 'hind' if key == 'h' else 'fore'
            pole = np.array([0, 0, 1.0]) if kind == 'hind' else np.array([0, 0, -1.0])
            if lb.pole is not None:
                pole = np.asarray(lb.pole, dtype=np.float64)
            fwd = np.array([0, 0, 1.0])
            rest = [rest_frame(J[1] - J[0], pole), rest_frame(J[2] - J[1], pole), rest_frame(J[3] - J[2], fwd)]
            legs.append(dict(side=s, pair=pair, kind=kind, bones=[K.i(x) for x in names],
                             lens=[round(float(np.linalg.norm(J[i + 1] - J[i])), 4) for i in range(3)],
                             foot=[round(float(J[3][0]), 4), round(float(J[3][2]), 4)], footY=round(float(J[3][1]), 4),
                             tarsus=[round(float(x), 4) for x in nrm(J[3] - J[2])],
                             pole=[round(float(x), 4) for x in pole] if lb.pole is not None else None, rest=rest))
    K.meta['legs'] = legs
    return K


# ------------------------------------------------------------------------------------------------ weights
def _seg_weights(s, joints):
    """weights along a chain: joints = [(s_boundary, bone_below, bone_above)] sorted by s; returns {bone: w}"""
    owner = joints[0][1]
    for sb, lo, hi in joints:
        if s >= sb:
            owner = hi
    w = {owner: 1.0}
    for i, (sb, lo, hi) in enumerate(joints):
        # blend half-width: a third of the shorter neighbouring segment
        prev_s = joints[i - 1][0] if i > 0 else sb - 0.3
        next_s = joints[i + 1][0] if i + 1 < len(joints) else sb + 0.3
        h = max(0.012, min(sb - prev_s, next_s - sb) * 0.35)
        d = s - sb
        if abs(d) < h:
            t = 0.5 + 0.5 * d / h          # 0 below .. 1 above
            t = t * t * (3 - 2 * t)
            w = {lo: 1 - t, hi: t}
    return w


def body_weights(B, F, K):
    """per template vertex: dict bone index -> weight"""
    T = F.T
    P = F.P
    G = F.G
    S = F.S
    bi = K.i
    sj = lambda r: S[r]  # noqa: E731
    s_hips = G.proj(K.pos[bi('hips')])
    chain = [(S[3], bi('tail3'), bi('tail2')), (S[5], bi('tail2'), bi('tail1')), (S[7], bi('tail1'), bi('tail0')),
             (S[RINGS['TR']] + (s_hips - S[RINGS['TR']]) * 0.35, bi('tail0'), bi('hips')),
             (S[RINGS['WA']], bi('hips'), bi('chest')), (S[RINGS['NB']] - 0.02, bi('chest'), bi('neck0')),
             (S[(RINGS['NB'] + RINGS['PO']) // 2], bi('neck0'), bi('neck1')), (S[RINGS['PO']] - 0.01, bi('neck1'), bi('head'))]
    W = [dict() for _ in range(T.n)]
    # the station of every vertex along the axis
    sv = np.zeros(T.n)
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            sv[v] = S[role[1]]
        elif kind in ('palate', 'floor'):
            sv[v] = S[role[1]]
        elif kind in ('nosecap', 'frontlip'):
            sv[v] = S[-1]
        elif kind == 'tailtip':
            sv[v] = 0.0
        elif kind == 'lid':
            sv[v] = S[(RINGS['EY0'] + RINGS['EY1']) // 2]
    s_tmj = G.proj(B.marks['jaw']['tmj'])
    s_cm = S[RINGS['CM']]
    jaw, head = bi('jaw'), bi('head')
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('limb', 'limbcap'):
            continue
        W[v] = _seg_weights(sv[v], chain)
        lower = False
        if kind == 'lip' or kind == 'floor':
            lower = True
        elif kind in ('nosecap', 'frontlip') and role[1] == 'l':
            lower = True
        elif kind == 'ring' and role[1] >= RINGS['PO']:
            k = role[2]
            if KL < k < M - KL or ((k == KL or k == M - KL) and role[1] <= RINGS['CM']):
                # the lower jaw: from the jaw joint forward, below the lip line
                t = np.clip((sv[v] - s_tmj) / max(s_cm - s_tmj, 1e-3), 0, 1)
                # nearer the midline (deeper under the chin) the jaw takes it sooner
                deep = 1 - abs(k - M // 2) / (M // 2 - KL)
                t = np.clip(t * (0.6 + 0.6 * deep), 0, 1)
                if t > 0:
                    W[v] = {jaw: float(t), head: float(1 - t)} if sv[v] > S[RINGS['PO']] else W[v]
        if lower:
            W[v] = {jaw: 1.0}
    # the upper eyelids: the top of each eye loop and its lid ring follow the lid bone
    for side, s in (('l', 1), ('r', -1)):
        lid = bi('lid%d' % s)
        r0, r1, k0, k1 = T.holes['eye' + side]
        loop = T.loops['eye' + side]
        top_k = k0 if side == 'l' else k1
        for i, v in enumerate(loop):
            _, r, k = T.roles[v]
            w_ = 0.0
            if k == top_k:
                w_ = 1.0 if r0 < r < r1 else 0.5
            if w_ > 0:
                W[v] = {lid: w_, head: 1 - w_} if w_ < 1 else {lid: 1.0}
            u = T.index[('lid', side, i)]
            W[u] = {lid: w_, head: 1 - w_} if 0 < w_ < 1 else ({lid: 1.0} if w_ >= 1 else {head: 1.0})
    # breathing: the ribcage's flanks and floor take some of the ribs bone
    ribs = bi('ribs')
    for v, role in enumerate(T.roles):
        if role[0] == 'ring' and RINGS['WA'] < role[1] < RINGS['NB'] - 1:
            k = role[2]
            ang = abs(min(k, M - k)) / (M / 2)    # 0 dorsal .. 1 ventral
            if ang > 0.25:
                w = 0.35 * min(1.0, (ang - 0.25) / 0.3)
                W[v] = {b: x * (1 - w) for b, x in W[v].items()}
                W[v][ribs] = W[v].get(ribs, 0) + w
    # limbs: the socket skin and the limb tube
    for key in ('f', 'm', 'h'):
        for side, s in (('l', 1), ('r', -1)):
            lb_name = key + side
            if key not in B.limbs:
                for j in range(1, NL + 1):
                    for i in range(L):
                        v = T.index[('limb', lb_name, j, i)]
                        W[v] = dict(W[T.loops[lb_name][i]]) if W[T.loops[lb_name][i]] else {bi('chest'): 1.0}
                W[T.index[('limbcap', lb_name)]] = dict(W[T.loops[lb_name][0]])
                continue
            bones = K.meta['limbs'][(key, s)]
            path, cum, fr = F.info['limb_path'][key]
            # joint fractions along the path (path = [E, J1, J2, J3(, end)])
            tot = cum[-1]
            jf = [cum[1] / tot, cum[2] / tot, cum[3] / tot if len(cum) > 3 else 1.0]
            ch = [(jf[0], bones[0], bones[1]), (jf[1], bones[1], bones[2]), (min(jf[2], 0.995), bones[2], bones[3])]
            body = W[T.loops[lb_name][0]] or {bi('chest'): 1.0}
            for j in range(1, NL + 1):
                f = fr[j - 1]
                w = _seg_weights(f, ch)
                if j <= 2:
                    k = 0.25 if j == 1 else 0.1
                    w = {b: x * (1 - k) for b, x in w.items()}
                    for b, x in body.items():
                        w[b] = w.get(b, 0) + x * k
                for i in range(L):
                    W[T.index[('limb', lb_name, j, i)]] = dict(w)
            W[T.index[('limbcap', lb_name)]] = {bones[3]: 1.0}
            # the socket loop and the ring of hide round it move partly with the limb
            for v in T.loops[lb_name]:
                W[v] = {b: x * 0.5 for b, x in W[v].items()}
                W[v][bones[0]] = W[v].get(bones[0], 0) + 0.5
    return W


def pack4(W):
    """dict weights -> (joints[n,4], weights[n,4]) normalised, the four largest kept"""
    n = len(W)
    J = np.zeros((n, 4), dtype=np.uint16)
    Wt = np.zeros((n, 4), dtype=np.float32)
    for v, w in enumerate(W):
        items = sorted(((x, b) for b, x in w.items() if x > 1e-4), reverse=True)[:4]
        if not items:
            items = [(1.0, 0)]
        tot = sum(x for x, _ in items)
        for i, (x, b) in enumerate(items):
            J[v, i] = b
            Wt[v, i] = x / tot
    return J, Wt
