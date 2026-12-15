"""EXTANT's eight species: proportions (anatomy.py reads P), their signature parts (features: functions of the
Creature that add primitives and parametric parts), paint (the hide shader's palette and pattern, shade.py) and the
game record (roster.gen.ts). Sizes are metres at adult size; the runtime scales by age.
"""
import math
import numpy as np
from . import geo
from .geo import ell, cone, frame, nrm, sstep, Mesh
from .anatomy import V3, lerp, rng, NECK_N, AXIAL, BONES, chain_dist, _seg_dist, _top4
from .anatomy import weights as anatomy_weights

TAU = math.pi * 2


# ------------------------------------------------------------------------------------------------ shared builders
def dorsal_points(C, names, n, angles, solid=0, jitter=0.0, seed=1):
    """points on the hide over a run of the axial chain: n stations, at each the given angles (rad) off the dorsal
    line; returns roots (m, 3), outward normals, chain tangents (toward the head), the station parameter t 0..1"""
    pts = np.concatenate([[C.pos[b] for b in names], [C.tip[names[-1]]]])
    path = geo.resample(pts, 200)
    T, Nn, B = geo.transport_frames(path, (0, 1, 0))
    r = rng(seed)
    R, Nr, Tg, ts = [], [], [], []
    for i in range(n):
        t = (i + 0.5) / n
        k = int(t * (len(path) - 1))
        for a in angles[i % len(angles)] if isinstance(angles[0], (list, tuple)) else angles:
            a2 = a + (r.random() - 0.5) * jitter
            d = nrm(Nn[k] * math.cos(a2) + B[k] * math.sin(a2))
            s = C.surface(path[k], d, solid)
            R.append(s)
            Nr.append(d)
            Tg.append(T[k])
            ts.append(t)
    return np.array(R), np.array(Nr), np.array(Tg), np.array(ts)


def quill(root, out, back, L, r0, lie, bend=0.25, m=5, n=5):
    d = nrm(back * math.cos(lie) + out * math.sin(lie))
    tip = root + d * L
    mid = lerp(root, tip, 0.55) - out * L * bend * 0.25
    path = geo.bezier(root - d * r0 * 2, lerp(root, mid, 0.6), mid, tip, n)
    rad = np.linspace(1.0, 0.18, n) * r0
    return geo.tube(path, rad, m=m, up=out, tip=True, cap0=False)


def quill_field(C, names, n, angles, Lfn, r0, lie, lie_up, part='back', mat='quill', seed=3, bend=0.25, gene='feathers'):
    R, Nr, Tg, ts = dorsal_points(C, names, n, angles, jitter=0.12, seed=seed)
    rg = rng(seed)
    ms, ds = [], []
    for i in range(len(R)):
        back = -Tg[i]
        L = Lfn(ts[i]) * (0.82 + 0.36 * rg.random())
        a = quill(R[i], Nr[i], back, L, r0 * (0.8 + 0.4 * rg.random()), lie + (rg.random() - 0.5) * 0.15, bend)
        b = quill(R[i], Nr[i], back, L, r0, lie_up + (rg.random() - 0.5) * 0.2, bend)
        a.attrs['root'] = np.tile(R[i], (len(a.V), 1))
        a.attrs['seed'] = np.full(len(a.V), rg.random())
        ms.append(a)
        ds.append(b.V - a.V)
    m = Mesh.join(ms)
    C.add_feat(m, part, mat, 'chain', display=np.concatenate(ds), gene=gene)


def head_midline(C, zs, solid=0):
    """points on the skull's dorsal midline at head-frame z stations"""
    out = []
    for z in zs:
        o = C.hp(0, 0.0, z)
        out.append(C.surface(o, C.Rh[:, 1], solid))
    return np.array(out)


def horn(base, d0, L, r0, curve_dir, curve, twist_up, flat=0.8, m=8, n=9, ridge=0.0):
    """a keratin horn: from base along d0, bending toward curve_dir by `curve` (0 straight .. 1 a quarter turn)"""
    d0 = nrm(d0)
    cd = nrm(curve_dir - d0 * np.dot(curve_dir, d0))
    pts = [base]
    p = base.copy()
    d = d0.copy()
    for i in range(n - 1):
        p = p + d * L / (n - 1)
        d = nrm(d + cd * curve * 1.6 / (n - 1))
        pts.append(p)
    path = np.array(pts)
    t = np.linspace(0, 1, n)
    rad = r0 * (1 - t) ** 0.85 + r0 * 0.04
    return geo.tube(path, np.stack([rad * flat, rad], axis=1), m=m, up=twist_up, tip=True, cap0=True, ridge=ridge)


# ------------------------------------------------------------------------------------------------ RHAKKA
def rhakka_crest(C):
    """the colour-flushing crest: a tall, thin blade of skin over bone from the snout over the skull, swept back
    into a point past the occiput, ridged like a fan"""
    P = C.P
    zs = np.linspace(0.7, -0.06, 16)
    base = head_midline(C, zs)
    base -= C.Rh[:, 1] * P['HH'] * 0.04
    u = np.linspace(0, 1, len(zs))
    beta = 0.15 + 1.05 * u ** 1.4
    out = np.array([nrm(C.Rh[:, 1] * math.cos(b) - C.Rh[:, 2] * math.sin(b)) for b in beta])
    Hc = P['crestH']
    w = Hc * (0.12 + 0.88 * sstep(0.0, 0.55, u)) * (1 - 0.25 * sstep(0.7, 1.0, u)) + Hc * 0.75 * sstep(0.74, 1.0, u)
    w *= 1 + 0.09 * np.sin(u * math.pi * 7) * sstep(0.1, 0.4, u)
    th = P['HW'] * 0.11 * (1 - 0.5 * u)
    nm = np.tile(C.Rh[:, 0], (len(u), 1))
    m = geo.sheet(base, out, w, nm, th, nv=7, v0=0.0)
    C.add_feat(m, 'crown', 'crest', 'crest', seed=0.2, gene='crest', anchor=base.mean(axis=0))
    # a bony base so the blade grows out of the skull, not off it
    C.add(cone(C.hp(0, 0.4, 0.62), C.hp(0, 0.48, 0.0), P['HW'] * 0.1, P['HW'] * 0.14, wx=0.7, up=C.Rh[:, 1], k=P['HH'] * 0.12))


def rhakka_mane(C):
    P = C.P
    names = [f'neck{i}' for i in range(NECK_N, 0, -1)] + ['chest', 'spine2']
    Lq = P['quillL']
    quill_field(C, names, 24, [(-0.5, 0.0, 0.5), (-0.28, 0.28)], lambda t: Lq * (0.45 + 0.55 * math.sin(math.pi * min(1, t * 1.3)) ** 0.7),
                P['quillR'], 0.32, 1.15, seed=7)


def eye_mask(C, q, rx, ry, rz):
    """an ellipsoid round the eye in head units"""
    eye = C.to_head(C.pos['eye_L'])[0]
    d = (np.abs(q) - np.array([abs(eye[0]), eye[1], eye[2]])) / np.array([rx, ry, rz])
    return np.linalg.norm(d, axis=1)


def rhakka_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        de = eye_mask(C, q, 0.5, 0.22, 0.26)
        # bare display skin round the eyes and up the crest's base; a dark stripe from the nostril through the eye
        disp = np.maximum(sstep(1.25, 0.7, de) * 0.95, sstep(0.3, 0.44, q[:, 1]) * sstep(0.95, 0.55, q[:, 2]))
        disp *= (1 - sstep(0.02, -0.15, q[:, 1]))
        line = np.abs(q[:, 1] - (0.3 + (q[:, 2] - 0.3) * -0.35))
        mark = sstep(0.1, 0.04, line) * sstep(0.95, 0.75, q[:, 2]) * sstep(-0.15, 0.05, q[:, 2]) * (1 - sstep(0.8, 1.2, de) * 0)
        mark *= (de > 0.9)
    if part == 'neck' and solid == 0:
        up = N[:, 1]
        dh = np.linalg.norm(P - C.pos['head'], axis=1)
        disp = sstep(-0.35, -0.8, up) * sstep(C.P['neckL'] * 0.4, C.P['neckL'] * 0.12, dh) * 0.7
    return dict(display=disp, mark=mark)


def RHAKKA():
    return dict(
        id='rhakka', name='Rhakka', family='theropod', role='playable pack omnivore',
        size=1.8, mass=60, life=30, tris=15000,
        blurb='A crested pack omnivore: a quill mane along the neck, a blade crest that flushes with colour, grasping hands.',
        P=dict(
            femur=0.40, tibia=0.42, meta=0.22, toe=0.16, pad=0.025, legA=(0.4, 0.58, 0.32), hipW=0.09, sacrum=0.09,
            thighR=0.12, shinR=0.066, metaR=0.03, legOut=0.05,
            body=0.52, pitch=0.12, chestW=0.14, chestD=0.22, bellyD=0.17,
            neckL=0.58, neckBase=1.0, neckTop=-0.15, neckR0=0.095, neckR1=0.06, neckDeep=1.25,
            HL=0.33, HH=0.16, HW=0.125, headPitch=0.12, lipY=-0.12, snoutR=(0.44, 0.24), snoutW=0.8, noseY=0.05,
            brow=1.45, jawW=0.84, jawR=(0.22, 0.12), eyeSink=0.6,
            eyeR=0.02, eyeY=0.3, eyeZ=0.29,
            teethN=13, toothL=0.016, teethZ=(0.2, 0.9), toothW=0.26,
            TL=1.3, TR0=0.13, TR1=0.01, tailDeep=1.3, tailDroop=0.24, tailExp=1.5, tailLift=0.12,
            humerus=0.17, radius=0.15, hand=0.075, finger=0.085, armR=0.032,
            crestH=0.11, quillL=0.22, quillR=0.0055, sickle=1.0,
        ),
        features=[rhakka_crest, rhakka_mane],
        zones=rhakka_zones,
        paint=dict(
            back=(0.5, 0.42, 0.24), belly=(0.86, 0.8, 0.63), pattern=(0.15, 0.1, 0.06), display=(0.8, 0.17, 0.06),
            pattern_kind='spots', pattern_scale=0.105, pattern_amt=0.72, dorsal=0.55,
            iris=(0.85, 0.55, 0.1), pupil='slit', claw=(0.16, 0.13, 0.11), horn=(0.62, 0.55, 0.42),
            mouth=(0.55, 0.22, 0.22), quill=((0.12, 0.1, 0.08), (0.85, 0.8, 0.7), (0.15, 0.12, 0.1)),
            crest=((0.78, 0.18, 0.06), (0.98, 0.62, 0.12)), scale_mm=7.0, rough=0.72,
        ),
        hybrid_tag='crest',
    )


# ------------------------------------------------------------------------------------------------ KHARVOS
def _skull_point(C, q_in, d):
    """where a ray from inside the skull (head units) along a head-frame direction leaves the hide, and the ray"""
    dd = C.hdir(*d)
    return C.surface(C.hp(*q_in), dd), dd


def kharvos_crown(C):
    """the horn crown: a great pair swept back off the skull's rear corners and hooking up at the tips, a lower pair
    off the cheeks, short brow horns, a ragged row of spikes along the occiput and a jugal spur under each eye; every
    horn grows from its own root with the crest gene"""
    P = C.P
    HL = P['HL']
    up = C.Rh[:, 1]
    #        origin (head units)  ray out              grows along           curves toward      curve  L     r0     flat  ridge mirror
    spec = [((0.2, 0.3, 0.0), (0.55, 0.45, -0.7), (0.42, 0.3, -0.86), (0.0, 1.0, 0.3), 0.6, 0.64, 0.1, 0.86, 0.22, True),
            ((0.3, 0.05, 0.02), (1.0, -0.1, -0.45), (0.74, -0.14, -0.66), (0.0, 0.3, -1.0), 0.4, 0.38, 0.066, 0.8, 0.18, True),
            ((0.22, 0.35, 0.3), (0.4, 1.0, 0.1), (0.3, 0.74, -0.6), (0.0, 0.0, -1.0), 0.3, 0.17, 0.042, 0.85, 0.1, True),
            ((0.12, 0.3, -0.02), (0.15, 0.6, -0.8), (0.1, 0.42, -0.9), (0.0, 1.0, 0.0), 0.25, 0.17, 0.038, 0.8, 0.1, True),
            ((0.0, 0.3, -0.02), (0.0, 0.62, -0.78), (0.0, 0.44, -0.9), (0.0, 1.0, 0.0), 0.25, 0.22, 0.046, 0.75, 0.1, False),
            ((0.3, -0.05, 0.22), (1.0, -0.4, 0.0), (0.78, -0.36, -0.5), (0.0, 0.0, -1.0), 0.2, 0.12, 0.03, 0.8, 0.0, True)]
    for i, (q_in, ray, gd, cd, curve, L, r0, flat, ridge, mir) in enumerate(spec):
        s, _ = _skull_point(C, q_in, ray)
        r = r0 * HL
        d0 = C.hdir(*gd)
        b = s - d0 * r * 0.9
        big = L > 0.3
        m = horn(b, d0, L * HL + r * 0.9, r, C.hdir(*cd), curve, up, flat=flat, ridge=ridge, m=10 if big else 8, n=11 if big else 7)
        C.add_feat(m, 'crown', 'horn', 'head', seed=0.1 + 0.13 * i, mirror=mir, gene='crest', anchor=b)
        # a bony boss where it roots
        C.add(ell(s - d0 * r * 0.25, (r * 1.2, r * 1.2, r * 1.45), frame(d0, up), k=r * 0.8), mirror=mir)


def kharvos_brow(C):
    """the armoured brow: a jutting supraorbital ridge shingled with keratin scutes, rough bosses down the snout"""
    P = C.P
    HL, HH, HW = P['HL'], P['HH'], P['HW']
    C.add(ell(C.hp(0.33, 0.42, 0.31), (0.17 * HW, 0.1 * HH, 0.21 * HL), C.Rh, k=HH * 0.1), mirror=True)
    for i, z in enumerate((0.44, 0.34, 0.24, 0.14)):
        s, n0 = _skull_point(C, (0.24, 0.32, z), (0.5, 1.0, 0.0))
        d0 = nrm(n0 * 0.3 - C.Rh[:, 2] * 0.95)
        lat = nrm(np.cross(d0, n0))
        r = HL * (0.052 - 0.005 * i)
        m = horn(s - n0 * r * 0.25, d0, HL * (0.14 + 0.012 * i), r, -n0, 0.22, lat, flat=0.4, ridge=0.0, m=8, n=6)
        C.add_feat(m, 'head', 'plate', 'head', seed=0.2 + 0.1 * i, mirror=True)
    for i, z in enumerate((0.8, 0.68, 0.56)):
        s, n0 = _skull_point(C, (0.0, 0.15, z), (0.0, 1.0, 0.05))
        r = HL * (0.038 + 0.005 * i)
        d0 = nrm(n0 - C.Rh[:, 2] * 0.45)
        m = horn(s - n0 * r * 0.7, d0, r * 1.7, r, -C.Rh[:, 2], 0.2, C.Rh[:, 2], flat=0.75, ridge=0.2, m=8, n=5)
        C.add_feat(m, 'head', 'plate', 'head', seed=0.6 + 0.1 * i)


def kharvos_sac(C):
    """the throat sac: a pouch of thin skin under the throat, hanging in rolls when slack and a glowing balloon when
    the sac bone swells (roar, call); it grows with the frill gene"""
    P = C.P
    o = C.pos['sac']
    ax = nrm(C.pos['head'] - C.pos[f'neck{NECK_N}'])
    R = frame(ax, (0, 1, 0))
    r = P['neckR1']
    c = o + R @ V3(0, -r * 0.16, r * 0.2)
    m = geo.ellipsoid_mesh(c, (r * 0.6, r * 0.42, r * 1.0), R, seg=18, rings=12)
    q = (m.V - c) @ R
    out = nrm(m.V - c)
    m.V = m.V + out * (r * 0.035 * np.sin(q[:, 2] / r * 10.0))[:, None] * sstep(0.1, -0.3, q[:, 1] / r)[:, None]
    C.add_feat(m, 'head', 'sac', 'sac', seed=0.4, gene='frill', anchor=o)


def kharvos_plates(C):
    """osteoderm armour: a staggered double row of back-swept, keeled plates from the nape over the shoulders and
    hips, running on as spikes down the tail; each grows from its root with the plates gene"""
    names = ['neck4', 'neck3', 'neck2', 'neck1', 'chest', 'spine2', 'spine1', 'hips'] + [f'tail{i}' for i in range(1, 8)]
    pts = np.concatenate([[C.pos[b] for b in names], [C.tip[names[-1]]]])
    path = geo.resample(pts, 300)
    s = C.P.get('scale', 1.0)
    tt = np.array([0.0, 0.1, 0.22, 0.32, 0.42, 0.52, 0.64, 0.8, 1.0])
    hh = np.array([0.035, 0.065, 0.13, 0.1, 0.145, 0.125, 0.09, 0.065, 0.05])
    groups = {'neck': [], 'back': [], 'tail': []}
    n_st = 21
    for i in range(n_st):
        for side, off in ((1, 0.0), (-1, 0.5)):
            t = (i + 0.25 + off) / n_st
            k = min(len(path) - 2, int(t * (len(path) - 1)))
            T = nrm(path[k + 1] - path[k])
            Nn = nrm(V3(0, 1, 0) - T * T[1])
            B = np.cross(T, Nn)
            a = side * (0.3 + 0.05 * math.sin(i * 1.7))
            d = nrm(Nn * math.cos(a) + B * math.sin(a))
            root = C.surface(path[k], d)
            L = float(np.interp(t, tt, hh)) * s * (0.9 + 0.2 * ((i * 7919 + side) % 5) / 4)
            tail = t > 0.53
            r0 = L * (0.3 if tail else 0.42)
            lean = 0.62 if tail else 0.78
            d0 = nrm(d * math.cos(lean) + T * math.sin(lean))
            tw = nrm(T - d0 * np.dot(T, d0))
            m = horn(root - d * r0 * 0.5, d0, L + r0 * 0.5, r0, T, 0.3, tw, flat=0.45 if tail else 0.32, ridge=0.3, m=6, n=6)
            m.attrs['root'] = np.tile(root, (len(m.V), 1))
            m.attrs['seed'] = np.full(len(m.V), (i * 0.37 + (0.5 if side < 0 else 0)) % 1.0)
            bi = int(round(t * (len(names) - 0.01) - 0.5))
            b = names[max(0, min(len(names) - 1, bi))]
            groups['neck' if b.startswith('neck') else 'tail' if b.startswith('tail') else 'back'].append(m)
    for part, ms in groups.items():
        if ms:
            C.add_feat(Mesh.join(ms), part, 'plate', 'chain', gene='plates')


def kharvos_club(C):
    """the tail club: a knot of fused osteoderms at the tail's end, studded with spikes"""
    P = C.P
    a, b = C.pos['tail8'], C.tip['tail8']
    ax = nrm(b - a)
    R = frame(ax, (0, 1, 0))
    L8 = float(np.linalg.norm(b - a))
    rc = P['TR0'] * 0.55
    c = lerp(a, b, 0.42)
    C.add(ell(c, (rc, rc * 0.8, L8 * 0.6), R, k=rc * 0.35))
    C.add(ell(lerp(a, b, 0.06), (rc * 0.62, rc * 0.55, L8 * 0.42), R, k=rc * 0.5))
    for ang in (0.0, 1.0, -1.0, 2.1, -2.1, math.pi):
        for z in (0.2, 0.62):
            dr = R @ V3(math.sin(ang), math.cos(ang) * 0.8, 0)
            C.add(ell(c + dr * rc * 0.78 + ax * (z - 0.42) * L8, (rc * 0.32,) * 3, k=rc * 0.25))
    ms = []
    for j, (z, angs) in enumerate(((0.25, (0.55, -0.55, 1.6, -1.6, 2.55, -2.55)), (0.66, (0.0, 1.05, -1.05, 2.1, -2.1)))):
        for ang in angs:
            dr = nrm(R @ V3(math.sin(ang), math.cos(ang) * 0.85, 0))
            o = lerp(a, b, z)
            s = C.surface(o, dr)
            L = rc * (1.45 if abs(ang) < 1.7 else 1.1) * (1.0 if j == 0 else 0.85)
            r0 = rc * 0.26
            d0 = nrm(dr * 0.86 + ax * 0.5)
            ms.append(horn(s - d0 * r0, d0, L + r0, r0, ax, 0.2, ax, flat=0.85, ridge=0.15, m=8, n=7))
    s = C.surface(lerp(a, b, 0.6), ax)
    ms.append(horn(s - ax * rc * 0.3, ax, rc * 1.2, rc * 0.3, V3(0, 1, 0), 0.1, V3(0, 1, 0), flat=0.9, m=8, n=7))
    C.add_feat(Mesh.join(ms), 'tail', 'horn', 'tail8', seed=0.33)


def _wing_weights(C, P):
    """a wing membrane: each vertex blended between the forearm, the hand and the wing finger by inverse square
    distance, so the sheet stretches smoothly when the finger moves"""
    n = len(P)
    W = np.zeros((n, len(BONES)))
    bi = {b: i for i, b in enumerate(BONES)}
    eps = C.P['armR'] * 0.3
    for side in 'LR':
        sel = np.where((P[:, 0] >= 0) if side == 'L' else (P[:, 0] < 0))[0]
        if not len(sel):
            continue
        for b in ('forearm', 'hand', 'finger'):
            nm = f'{b}_{side}'
            d, _ = _seg_dist(P[sel], C.pos[nm], C.tip[nm])
            W[sel, bi[nm]] = 1.0 / (d * d + eps * eps)
    return _top4(W)


def kharvos_wings(C):
    """the folded wing-arms: a leathery membrane between the forearm and the long wing finger with a scalloped
    trailing edge, and a hooked spur on the elbow"""
    P = C.P
    sh, el, wr, hn, tip = C.pos['upperarm_L'], C.pos['forearm_L'], C.pos['hand_L'], C.pos['finger_L'], C.tip['finger_L']
    arm = geo.resample(np.array([el, wr, hn, tip]), 15)
    u = np.linspace(0, 1, len(arm))
    mid = (el + tip) * 0.5
    edge = el[None, :] + (tip - el)[None, :] * u[:, None] + (hn - mid)[None, :] * (0.3 * np.sin(np.pi * u))[:, None]
    out = edge - arm
    w = np.linalg.norm(out, axis=1)
    out = np.array([out[i] if w[i] > 1e-6 else out[1] if i == 0 else out[-2] for i in range(len(out))])
    nm = nrm(np.cross(tip - el, hn - el))
    if nm[0] < 0:
        nm = -nm
    th = P['armR'] * 0.16
    m = geo.sheet(arm, out, w, np.tile(nm, (len(arm), 1)), np.full(len(arm), th), nv=7, v0=0.0, curl=0.03)
    C.add_feat(m, 'fore', 'membrane', _wing_weights, seed=0.25, mirror=True)
    d0 = nrm(nrm(el - sh) + V3(0.1, 0.3, -0.45))
    r0 = P['armR'] * 0.5
    m = horn(el - d0 * r0 * 0.6, d0, P['armR'] * 2.6, r0, V3(0, -0.3, -1), 0.35, V3(0, 1, 0), flat=0.7, ridge=0.2, m=8, n=7)
    C.add_feat(m, 'fore', 'claw', 'forearm_L', seed=0.6, mirror=True)


def kharvos_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    glow = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        nh = N @ C.Rh[:, 1]
        de = eye_mask(C, q, 0.42, 0.2, 0.25)
        # a crimson mask round the eye under the brow armour, the crown's roots, and the throat (glowing under the sac)
        disp = sstep(1.02, 0.72, de) * 0.95
        streak = np.abs(q[:, 1] - (0.36 + (0.3 - q[:, 2]) * 0.45))
        disp = np.maximum(disp, sstep(0.07, 0.025, streak) * sstep(-0.12, 0.02, q[:, 2]) * sstep(0.36, 0.22, q[:, 2]) * 0.9)
        disp = np.maximum(disp, sstep(0.38, 0.5, q[:, 1]) * sstep(-0.04, -0.2, q[:, 2]) * 0.8)
        thr = sstep(-0.35, -0.8, nh) * sstep(0.45, 0.05, q[:, 2])
        disp = np.maximum(disp, thr * 0.85)
        glow = thr * sstep(0.3, -0.1, q[:, 2]) * 0.5
        # a dark slash from the nostril back through the eye toward the horns
        line = np.abs(q[:, 1] - (0.33 - (q[:, 2] - 0.3) * 0.36))
        mark = sstep(0.075, 0.03, line) * sstep(0.9, 0.62, q[:, 2]) * sstep(-0.15, 0.05, q[:, 2])
    elif part == 'neck':
        dh = np.linalg.norm(P - C.pos['sac'], axis=1)
        thr = sstep(-0.3, -0.8, N[:, 1]) * sstep(C.P['neckL'] * 0.6, C.P['neckL'] * 0.15, dh)
        disp = thr * 0.85
        glow = thr * 0.55
    elif part == 'tail':
        d8 = np.linalg.norm(P - lerp(C.pos['tail8'], C.tip['tail8'], 0.42), axis=1)
        mark = sstep(C.P['TR0'] * 1.1, C.P['TR0'] * 0.5, d8) * 0.85
    return dict(display=disp, mark=mark, glow=glow)


def KHARVOS():
    return dict(
        id='kharvos', name='Kharvos', family='theropod', role='apex predator',
        size=14.0, mass=9000, life=120, tris=25000,
        blurb='The apex: fourteen metres of flightless wyvern. A crown of horns, an armoured brow, a throat sac that '
              'glows when it roars, folded wing-arms and a spiked club at the end of its tail.',
        P=dict(
            scale=4.62,
            femur=0.36, tibia=0.33, meta=0.17, toe=0.13, pad=0.03, legA=(0.34, 0.52, 0.42), hipW=0.13, sacrum=0.1,
            thighR=0.19, shinR=0.11, metaR=0.058, legOut=0.06, toeSpread=0.42, shinTaper=0.62,
            body=0.72, pitch=0.06, chestW=0.22, chestD=0.32, bellyD=0.3,
            neckL=0.44, neckBase=0.8, neckTop=-0.1, neckR0=0.165, neckR1=0.12, neckDeep=1.3,
            HL=0.46, HH=0.24, HW=0.22, headPitch=0.1, lipY=-0.14, snoutR=(0.5, 0.3), snoutW=0.85, noseY=0.06,
            brow=1.9, jawW=0.94, jawR=(0.3, 0.17), eyeSink=0.7,
            eyeR=0.017, eyeY=0.33, eyeZ=0.3,
            teethN=15, toothL=0.034, teethZ=(0.18, 0.92), toothW=0.3,
            TL=1.45, TR0=0.19, TR1=0.035, tailDeep=1.35, tailDroop=0.18, tailExp=1.2, tailLift=0.15,
            humerus=0.26, radius=0.24, hand=0.08, finger=0.42, armR=0.05,
            wing=1, shoulder=(0.8, -0.1, -0.06),
            armDirs=((0.3, 0.85, -0.42), (0.1, -0.62, 0.78), (0.0, -0.8, 0.6), (0.12, -0.38, -0.92)),
        ),
        features=[kharvos_crown, kharvos_brow, kharvos_sac, kharvos_plates, kharvos_club, kharvos_wings],
        zones=kharvos_zones,
        paint=dict(
            back=(0.27, 0.25, 0.23), belly=(0.55, 0.49, 0.41), pattern=(0.06, 0.053, 0.05), display=(0.62, 0.1, 0.05),
            pattern_kind='bands', pattern_scale=1.25, pattern_amt=0.75, dorsal=0.4, stripe_warp=4.0,
            iris=(0.98, 0.66, 0.12), pupil='slit', claw=(0.1, 0.085, 0.075), horn=(0.5, 0.45, 0.38),
            horn_tip=(0.86, 0.82, 0.72), horn_rings=16.0, plate=(0.5, 0.44, 0.38), mouth=(0.42, 0.1, 0.09),
            membrane=((0.16, 0.13, 0.12), (0.56, 0.11, 0.06)), membrane_spots=4.0, membrane_spot_amt=0.25, rays=6,
            sac=(0.95, 0.5, 0.1), sac_spots=4.5, sac_folds=3.0, glow=(1.0, 0.6, 0.16), dirt=(0.2, 0.17, 0.14),
            scale_mm=18.0, rough=0.68,
        ),
        gait=dict(wing=1),
        hybrid_tag='crown',
    )


# ------------------------------------------------------------------------------------------------ VIRETH
def feather(root, d, n_, L, W, curl=0.12, n=5, nv=3):
    """one feather: a vane either side of a rachis from root along d, curling toward -n_ (onto the body);
    attrs u (root .. tip), v (-1 .. 1 across)"""
    d = nrm(d)
    up = nrm(n_ - d * np.dot(n_, d))
    side = nrm(np.cross(d, up))
    t = np.linspace(0, 1, n)
    base = root[None, :] + d[None, :] * (t * L)[:, None] - up[None, :] * (curl * L * t ** 2)[:, None]
    w = W * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1)) ** 0.5
    w[0] = W * 0.12
    return geo.sheet(base, np.tile(side, (n, 1)), w, np.tile(up, (n, 1)), np.full(n, W * 0.07), nv=nv, v0=-1.0)


def feather_field(C, names, n, angles, Lfn, Wfn, lie, lie_up, part, seed=5, gene='feathers'):
    """contour feathers lying back along a run of the axial chain; the display pose raises them"""
    R, Nr, Tg, ts = dorsal_points(C, names, n, angles, jitter=0.1, seed=seed)
    rg = rng(seed)
    ms, ds = [], []
    for i in range(len(R)):
        back = -Tg[i]
        L = Lfn(ts[i]) * (0.85 + 0.3 * rg.random())
        W = Wfn(ts[i])
        da = nrm(back * math.cos(lie) + Nr[i] * math.sin(lie))
        db = nrm(back * math.cos(lie_up) + Nr[i] * math.sin(lie_up))
        a = feather(R[i] - Nr[i] * W * 0.15, da, Nr[i], L, W)
        b = feather(R[i] - Nr[i] * W * 0.15, db, Nr[i], L, W)
        a.attrs['root'] = np.tile(R[i], (len(a.V), 1))
        a.attrs['seed'] = np.full(len(a.V), rg.random())
        ms.append(a)
        ds.append(b.V - a.V)
    C.add_feat(Mesh.join(ms), part, 'feather', 'chain', display=np.concatenate(ds), gene=gene)


def vireth_plumage(C):
    """a ruff of contour feathers down the neck, a crest of plumes off the occiput (raised in display), the folded
    wing-feathers of the forearm and hand, and a fan of tail plumes that spreads in display"""
    P = C.P
    rg = rng(23)
    # the neck ruff
    names = [f'neck{i}' for i in range(NECK_N, 0, -1)] + ['chest']
    feather_field(C, names, 14, [(-0.55, 0.0, 0.55), (-0.3, 0.3)], lambda t: P['plumeL'] * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.2))),
                  lambda t: P['plumeL'] * 0.28, 0.18, 0.9, 'neck', seed=11)
    # a cape of longer contour feathers over the shoulders and down the back
    feather_field(C, ['chest', 'spine2', 'spine1'], 7, [(-0.45, 0.0, 0.45), (-0.22, 0.22)], lambda t: P['plumeL'] * (1.25 - 0.5 * t),
                  lambda t: P['plumeL'] * 0.34, 0.12, 0.7, 'back', seed=13)
    # the crest: plumes swept back off the skull, raised in display
    ms, ds = [], []
    for i, (x, z, L) in enumerate(((0.0, 0.3, 0.8), (0.1, 0.2, 0.95), (0.0, 0.12, 1.0), (0.12, 0.04, 0.9), (0.0, -0.02, 0.85), (0.08, -0.08, 0.7))):
        for sgn in ((1,) if x == 0 else (1, -1)):
            s, n0 = _skull_point(C, (x * sgn, 0.2, z), (x * sgn * 2, 1.0, -0.3))
            back = -C.Rh[:, 2]
            Lc = P['crestL'] * L
            a = feather(s - n0 * 0.003, nrm(back * math.cos(0.25) + n0 * math.sin(0.25)), n0, Lc, Lc * 0.22, curl=0.05)
            b = feather(s - n0 * 0.003, nrm(back * math.cos(1.15) + n0 * math.sin(1.15)), n0, Lc, Lc * 0.22, curl=-0.1)
            a.attrs['root'] = np.tile(s, (len(a.V), 1))
            a.attrs['seed'] = np.full(len(a.V), rg.random())
            ms.append(a)
            ds.append(b.V - a.V)
    C.add_feat(Mesh.join(ms), 'crown', 'feather', 'head', display=np.concatenate(ds), gene='feathers')
    # wing feathers: secondaries off the forearm, primaries off the hand, folded back against the flank
    for bone, k0, k1, nf, L0, L1 in (('forearm_L', 0.1, 0.95, 5, 0.55, 0.8), ('hand_L', 0.0, 1.0, 4, 0.85, 1.0)):
        a0, a1 = C.pos[bone], C.tip[bone]
        ms = []
        for j in range(nf):
            t = lerp(k0, k1, j / max(1, nf - 1))
            o = lerp(a0, a1, t)
            out = V3(1, -0.15, -0.35)
            root = o + nrm(out) * P['armR'] * 0.6
            d = nrm(V3(0.18, -0.38, -1.0) + V3(0, -0.12, 0) * j)
            L = P['wingL'] * lerp(L0, L1, j / max(1, nf - 1))
            m = feather(root, d, V3(1, 0, 0), L, L * 0.2, curl=0.05)
            m.attrs['root'] = np.tile(root, (len(m.V), 1))
            m.attrs['seed'] = np.full(len(m.V), rg.random())
            ms.append(m)
        C.add_feat(Mesh.join(ms), 'fore', 'feather', bone, mirror=True, gene='feathers')
    # the tail fan: plumes off the last third of the tail, splaying wider toward the tip (wider still in display)
    ms, ds = [], []
    for i in range(7):
        t = i / 6
        b = f'tail{5 + min(3, int(t * 3.99))}'
        o = lerp(C.pos['tail5'], C.tip['tail8'], 0.12 + 0.86 * t)
        ax = nrm(C.tip[b] - C.pos[b])
        for sgn in (1, -1):
            lat = nrm(np.cross(V3(0, 1, 0), ax)) * sgn
            root = C.surface(o, lat)
            spread = 0.45 + 0.55 * t
            da = nrm(ax * math.cos(spread) + lat * math.sin(spread))
            db = nrm(ax * math.cos(spread + 0.45) + lat * math.sin(spread + 0.45))
            L = P['fanL'] * (0.6 + 0.4 * t)
            a = feather(root - lat * 0.004, da, V3(0, 1, 0), L, L * 0.27, curl=0.0)
            bb = feather(root - lat * 0.004, db, V3(0, 1, 0), L, L * 0.27, curl=0.0)
            a.attrs['root'] = np.tile(root, (len(a.V), 1))
            a.attrs['seed'] = np.full(len(a.V), rg.random())
            ms.append(a)
            ds.append(bb.V - a.V)
    tip = C.tip['tail8']
    ax = nrm(C.tip['tail8'] - C.pos['tail8'])
    a = feather(tip - ax * 0.01, ax, V3(0, 1, 0), P['fanL'], P['fanL'] * 0.22, curl=0.0)
    a.attrs['root'] = np.tile(tip, (len(a.V), 1))
    ms.append(a)
    ds.append(np.zeros_like(a.V))
    C.add_feat(Mesh.join(ms), 'tail', 'feather', 'chain', display=np.concatenate(ds), gene='feathers')


def vireth_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        de = eye_mask(C, q, 0.36, 0.17, 0.2)
        # a black mask from the nostril through the eye to the occiput, a maroon bare ring round the eye, a pale chin
        line = np.abs(q[:, 1] - (0.3 - (q[:, 2] - 0.3) * 0.3))
        mark = sstep(0.13, 0.06, line) * sstep(0.95, 0.7, q[:, 2])
        mark = np.maximum(mark, sstep(0.36, 0.5, q[:, 1]) * 0.8)
        disp = sstep(1.1, 0.8, de) * 0.9
        nh = N @ C.Rh[:, 1]
        disp = np.maximum(disp, sstep(-0.4, -0.85, nh) * sstep(0.2, -0.1, q[:, 2]) * 0.7)
    return dict(display=disp, mark=mark)


def VIRETH():
    return dict(
        id='vireth', name='Vireth', family='theropod', role='pack hunter',
        size=2.5, mass=35, life=25, tris=15000,
        blurb='A feathered sickle-claw hunter in tiger stripes: a black mask, a crest of plumes it raises to signal, '
              'folded wing-feathers and a fan of tail plumes for the turns.',
        P=dict(
            femur=0.36, tibia=0.44, meta=0.26, toe=0.15, pad=0.022, legA=(0.42, 0.62, 0.3), hipW=0.075, sacrum=0.08,
            thighR=0.095, shinR=0.05, metaR=0.024, legOut=0.05,
            body=0.48, pitch=0.08, chestW=0.105, chestD=0.17, bellyD=0.12,
            neckL=0.5, neckBase=1.05, neckTop=-0.25, neckR0=0.075, neckR1=0.045, neckDeep=1.25,
            HL=0.3, HH=0.12, HW=0.095, headPitch=0.1, lipY=-0.12, snoutR=(0.4, 0.2), snoutW=0.75, noseY=0.04,
            brow=1.3, jawW=0.8, jawR=(0.2, 0.1), eyeSink=0.5,
            eyeR=0.017, eyeY=0.32, eyeZ=0.3,
            teethN=12, toothL=0.014, teethZ=(0.2, 0.92), toothW=0.24,
            TL=1.35, TR0=0.1, TR1=0.012, tailDeep=1.2, tailDroop=0.15, tailExp=1.0, tailLift=0.1,
            humerus=0.17, radius=0.16, hand=0.07, finger=0.09, armR=0.026,
            sickle=1.3, plumeL=0.12, crestL=0.17, wingL=0.3, fanL=0.32,
        ),
        features=[vireth_plumage],
        zones=vireth_zones,
        paint=dict(
            back=(0.4, 0.33, 0.22), belly=(0.82, 0.76, 0.63), pattern=(0.09, 0.075, 0.06), display=(0.6, 0.15, 0.12),
            pattern_kind='tiger', pattern_scale=0.16, pattern_amt=0.7, dorsal=0.5, stripe_warp=3.0,
            iris=(0.9, 0.78, 0.2), pupil='round', claw=(0.14, 0.12, 0.1), mouth=(0.5, 0.2, 0.2),
            feather=((0.3, 0.24, 0.16), (0.55, 0.17, 0.12)), feather_bars=4, feather_bar_amt=0.5,
            scale_mm=5.0, rough=0.74, glow=(0.85, 0.75, 0.25),
        ),
        hybrid_tag='feathers',
    )


# ------------------------------------------------------------------------------------------------ SKIRL
_PERM = [BONES.index(b[:-2] + ('_R' if b.endswith('_L') else '_L')) if b.endswith(('_L', '_R')) else i for i, b in enumerate(BONES)]


def weights_lookup(V, Wf):
    """a skin bind from weights precomputed at a feature's rest vertices (built on the left or the midline; a
    right-side copy finds its mirror image and swaps the sided bones)"""
    V = np.asarray(V, np.float64)
    Wf = np.asarray(Wf, np.float64)

    def bind(C, P):
        q = np.array(P, np.float64)
        neg = q[:, 0] < 0
        q[neg, 0] *= -1
        out = np.zeros((len(q), len(BONES)))
        for i0 in range(0, len(q), 256):
            d = ((q[i0:i0 + 256, None, :] - V[None, :, :]) ** 2).sum(-1)
            out[i0:i0 + 256] = Wf[d.argmin(axis=1)]
        out[neg] = out[neg][:, _PERM]
        return _top4(out)
    return bind


def _full(C, P, part, fixed=None):
    j, w = anatomy_weights(C, np.atleast_2d(P), part, 0, fixed=fixed)
    W = np.zeros((len(j), len(BONES)))
    np.put_along_axis(W, j.astype(np.int64), w.astype(np.float64), axis=1)
    return W


def skirl_frill(C):
    """the neck frill: a ribbed collar of skin round the upper neck, folded back along the neck at rest and spread
    like an umbrella in display; it grows with the frill gene"""
    P = C.P
    a, b = C.pos['neck3'], C.pos['neck5']
    o = lerp(a, b, 0.45)
    T = nrm(b - a)
    up = nrm(V3(0, 1, 0) - T * T[1])
    side = nrm(np.cross(up, T))
    th = np.linspace(-2.5, 2.5, 21)
    base, outa, outb, w = [], [], [], []
    for t in th:
        r = nrm(up * math.cos(t) + side * math.sin(t))
        base.append(C.surface(o, r) - r * 0.002)
        outa.append(nrm(-T * 0.92 + r * 0.38))
        outb.append(nrm(T * 0.25 + r * 0.97))
        w.append(P['frillW'] * (0.55 + 0.45 * math.cos(t * 0.5)) * (1 + 0.12 * math.cos(t * 7)))
    base = np.array(base)
    w = np.array(w)
    thick = np.full(len(th), P['frillW'] * 0.05)
    nm = np.array([nrm(np.cross(T, x)) for x in outa])
    ma = geo.sheet(base, np.array(outa), w, nm, thick, nv=5)
    nb = np.array([nrm(np.cross(T, x)) for x in outb])
    mb = geo.sheet(base, np.array(outb), w, nb, thick, nv=5)
    iu = np.round(ma.attrs['u'] * (len(th) - 1)).astype(int)
    ma.attrs['root'] = base[iu]
    C.add_feat(ma, 'neck', 'membrane', 'chain', seed=0.3, display=mb.V - ma.V, gene='frill')


def skirl_glide(C):
    """the gliding membranes: a fold of skin along each flank from the wrist back to the knee, display-edged; it
    grows with the membranes gene"""
    P = C.P
    C.mirror_bones()  # the torso's weights read both sides
    wr, kn = C.tip['forearm_L'], C.tip['thigh_L']
    pts = geo.resample(np.array([C.pos[b] for b in ('chest', 'spine2', 'spine1', 'hips')]), 12)
    n = len(pts)
    u = np.linspace(0, 1, n)
    base = np.array([C.surface(p, nrm(V3(1, -0.45, 0))) - V3(0.002, 0, 0) for p in pts])
    edge = wr[None, :] * (1 - u)[:, None] + kn[None, :] * u[:, None]
    edge = edge + (base - edge) * (0.4 * np.sin(np.pi * u))[:, None] + V3(0.006, 0, 0)[None, :] * np.sin(np.pi * u)[:, None]
    out = edge - base
    w = np.linalg.norm(out, axis=1)
    nm = np.array([nrm(np.cross(out[i], pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])) for i in range(n)])
    nm = np.where(nm[:, :1] < 0, -nm, nm)
    m = geo.sheet(base, out, w, nm, np.full(n, P['armR'] * 0.25), nv=5, curl=0.04)
    iu = np.round(m.attrs['u'] * (n - 1)).astype(int)
    vv = np.clip(m.attrs['v'], 0, 1) ** 0.8
    Wb = _full(C, base, 'torso')[iu]
    he, th_ = _full(C, wr, 'fore', 'hand_L')[0], _full(C, kn, 'hind', 'thigh_L')[0]
    uu = m.attrs['u'][:, None]
    We = (1 - uu) ** 2 * he[None, :] + uu ** 2 * th_[None, :] + 2 * uu * (1 - uu) * Wb
    Wf = (1 - vv)[:, None] * Wb + vv[:, None] * We
    m.attrs['root'] = base[iu]
    C.add_feat(m, 'torso', 'membrane', weights_lookup(m.V, Wf), seed=0.6, mirror=True, gene='membranes')


def skirl_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        # the bare, wrinkled scavenger's head: display skin over the crown, the cheeks and the throat
        disp = sstep(-0.1, 0.2, q[:, 1]) * sstep(0.85, 0.55, q[:, 2]) * 0.8
        disp = np.maximum(disp, sstep(0.3, 0.0, q[:, 2]) * 0.85)
        de = eye_mask(C, q, 0.3, 0.14, 0.16)
        mark = sstep(1.2, 0.95, de) * 0.9
    elif part == 'neck':
        dh = np.linalg.norm(P - C.pos['head'], axis=1)
        disp = sstep(C.P['neckL'] * 0.55, C.P['neckL'] * 0.25, dh) * 0.85
    return dict(display=disp, mark=mark)


def SKIRL():
    return dict(
        id='skirl', name='Skirl', family='theropod', role='playable gliding scavenger',
        size=1.3, mass=8, life=10, tris=11000,
        blurb='A frilled gliding scavenger: a bare, wrinkled head, a ribbed neck frill it flares, gliding skin along '
              'its flanks and a long whip of a tail.',
        P=dict(
            femur=0.15, tibia=0.18, meta=0.1, toe=0.06, pad=0.01, legA=(0.4, 0.6, 0.32), hipW=0.035, sacrum=0.03,
            thighR=0.04, shinR=0.02, metaR=0.01, legOut=0.05,
            body=0.22, pitch=0.12, chestW=0.05, chestD=0.075, bellyD=0.06, k=0.012,
            neckL=0.22, neckBase=1.0, neckTop=-0.2, neckR0=0.03, neckR1=0.02, neckDeep=1.2,
            HL=0.11, HH=0.05, HW=0.042, headPitch=0.25, lipY=-0.1, snoutR=(0.45, 0.25), snoutW=0.8, noseY=0.0,
            brow=1.2, jawW=0.8, jawR=(0.22, 0.12), eyeSink=0.45,
            eyeR=0.0085, eyeY=0.3, eyeZ=0.32,
            teethN=10, toothL=0.0045, teethZ=(0.25, 0.9), toothW=0.25,
            TL=0.62, TR0=0.04, TR1=0.003, tailDeep=1.2, tailDroop=0.1, tailExp=0.6, tailLift=0.03,
            humerus=0.08, radius=0.085, hand=0.035, finger=0.045, armR=0.009,
            armDirs=((0.35, -0.72, -0.4), (0.22, -0.3, 0.9), (0.08, -0.6, 0.6), (0.0, -0.8, 0.4)),
            frillW=0.075,
        ),
        features=[skirl_frill, skirl_glide],
        zones=skirl_zones,
        paint=dict(
            back=(0.31, 0.29, 0.26), belly=(0.62, 0.58, 0.5), pattern=(0.13, 0.11, 0.1), display=(0.78, 0.36, 0.14),
            pattern_kind='spots', pattern_scale=0.032, pattern_amt=0.62, dorsal=0.3,
            iris=(0.85, 0.7, 0.3), pupil='round', claw=(0.2, 0.17, 0.14), mouth=(0.6, 0.3, 0.3),
            membrane=((0.28, 0.25, 0.22), (0.85, 0.45, 0.12)), membrane_spots=30.0, membrane_spot_amt=0.35, rays=9,
            scale_mm=2.5, rough=0.7, glow=(0.82, 0.7, 0.32),
        ),
        hybrid_tag='frill',
    )


# ------------------------------------------------------------------------------------------------ OMMUK
def _head_horns(C, spec, gene, mat='horn', part='crown'):
    """horns off the skull: (origin (head units), ray out, grows along, curves toward, curve, L, r0, flat, ridge,
    mirror) with lengths and radii in head lengths; each grows from its own root with the gene"""
    HL = C.P['HL']
    up = C.Rh[:, 1]
    for i, (q_in, ray, gd, cd, curve, L, r0, flat, ridge, mir) in enumerate(spec):
        s, _ = _skull_point(C, q_in, ray)
        r = r0 * HL
        d0 = C.hdir(*gd)
        b = s - d0 * r * 0.9
        big = L > 0.3
        m = horn(b, d0, L * HL + r * 0.9, r, C.hdir(*cd), curve, up, flat=flat, ridge=ridge, m=10 if big else 8, n=11 if big else 7)
        C.add_feat(m, part, mat, 'head', seed=0.1 + 0.13 * i, mirror=mir, gene=gene, anchor=b)
        C.add(ell(s - d0 * r * 0.25, (r * 1.2, r * 1.2, r * 1.45), frame(d0, up), k=r * 0.8), mirror=mir)


def ommuk_horns(C):
    """a long nasal horn sweeping up and back off the snout, forward-curving brow horns, blunt cheek knobs"""
    _head_horns(C, [
        ((0.0, 0.1, 0.74), (0.0, 1.0, 0.2), (0.0, 0.78, 0.62), (0.0, 0.45, -1.0), 0.75, 1.15, 0.17, 0.78, 0.12, False),
        ((0.26, 0.32, 0.3), (0.45, 1.0, 0.1), (0.4, 0.5, 0.77), (0.0, 0.3, 0.6), 0.35, 0.55, 0.075, 0.85, 0.1, True),
        ((0.38, -0.05, 0.12), (1.0, -0.15, -0.1), (0.85, -0.25, -0.45), (0.0, 0.0, -1.0), 0.2, 0.2, 0.065, 0.9, 0.0, True),
    ], 'horns')


def _stations(C, names, n):
    pts = [C.pos[b] for b in names]
    tip = C.tip[names[-1]]
    if len(pts) < 2 or np.dot(tip - pts[-1], pts[-1] - pts[-2]) > 0:
        pts.append(tip)     # not when the last bone points back up the path (the axial bones point forward)
    path = geo.resample(np.array(pts), 300)
    out = []
    for i in range(n):
        t = (i + 0.5) / n
        k = min(len(path) - 2, int(t * (len(path) - 1)))
        T = nrm(path[k + 1] - path[k])
        Nn = nrm(V3(0, 1, 0) - T * T[1])
        B = np.cross(T, Nn)
        bi = int(min(len(names) - 1, t * len(names)))
        out.append((t, path[k], T, Nn, B, names[bi]))
    return out


def _region_part(bone):
    return 'neck' if bone.startswith('neck') else 'tail' if bone.startswith('tail') else 'back'


def ommuk_armour(C):
    """osteoderms: rows of keeled scutes over the back from the nape to the tail, a row of spikes along each flank;
    shaggy locks of fur hang from under the armour down the flanks"""
    P = C.P
    names = ['neck2', 'neck1', 'chest', 'spine2', 'spine1', 'hips', 'tail1', 'tail2', 'tail3']
    groups = {'neck': [], 'back': [], 'tail': []}
    fur = []
    rg = rng(31)
    sz = P['plateS']
    for i, (t, o, T, Nn, B, bone) in enumerate(_stations(C, names, 10)):
        prof = 0.55 + 0.45 * math.sin(math.pi * min(1.0, t * 1.15))
        for a, kind in ((0.0, 0), (0.5, 0), (-0.5, 0), (1.0, 1), (-1.0, 1)):
            a2 = a + (0.12 if i % 2 else -0.12) * (a != 0)
            d = nrm(Nn * math.cos(a2) + B * math.sin(a2))
            root = C.surface(o, d)
            L = sz * prof * (1.15 if kind else (1.1 if a == 0 else 0.9)) * (0.9 + 0.2 * rg.random())
            if kind == 0:
                d0 = nrm(T * 0.95 + d * 0.3)
                m = horn(root - d * L * 0.08, d0, L, L * 0.17, -d, 0.25, d, flat=2.4, ridge=0.6, m=6, n=5)
            else:
                d0 = nrm(d * 0.8 + T * 0.45 - Nn * 0.15)
                m = horn(root - d * L * 0.15, d0, L * 1.2, L * 0.22, T, 0.15, T, flat=0.85, ridge=0.25, m=6, n=6)
            m.attrs['root'] = np.tile(root, (len(m.V), 1))
            m.attrs['seed'] = np.full(len(m.V), rg.random())
            groups[_region_part(bone)].append(m)
        if bone.startswith('tail') or bone.startswith('neck2'):
            continue
        for a in (1.25, 1.45, 1.65, 1.85):
            for sg in (1, -1):
                d = nrm(Nn * math.cos(a * sg) + B * math.sin(a * sg))
                root = C.surface(o + T * (rg.random() - 0.5) * 0.15, d)
                L = P['furL'] * (0.7 + 0.5 * rg.random()) * prof
                dd = nrm(V3(0, -1, 0) * 0.85 - T * 0.35 + d * 0.3)
                path = geo.bezier(root - d * 0.01, root + dd * L * 0.35 + d * L * 0.12, root + dd * L * 0.75 + d * L * 0.1,
                                  root + dd * L + T * L * 0.08 * (rg.random() - 0.5), 5)
                rad = np.stack([np.linspace(1.0, 0.25, 5) * P['furW'], np.linspace(1.0, 0.3, 5) * P['furW'] * 0.35], axis=1)
                m = geo.tube(path, rad, m=5, up=d, tip=True, cap0=False)
                m.attrs['root'] = np.tile(root, (len(m.V), 1))
                m.attrs['seed'] = np.full(len(m.V), rg.random())
                fur.append(m)
    for part, ms in groups.items():
        if ms:
            C.add_feat(Mesh.join(ms), part, 'plate', 'chain', gene='plates')
    C.add_feat(Mesh.join(fur), 'back', 'fur', 'chain')


def ommuk_club(C):
    """the tail club: two great bony lobes either side of the tail's end and a smaller pair behind them"""
    P = C.P
    a, b = C.pos['tail8'], C.tip['tail8']
    ax = nrm(b - a)
    R = frame(ax, (0, 1, 0))
    r = P['TR0'] * 0.8
    C.add(ell(lerp(a, b, 0.45), (r * 0.5, r * 0.42, np.linalg.norm(b - a) * 0.55), R, k=r * 0.3))
    ms = []
    for (x, y, z, rr) in ((0.62, 0.0, 0.42, 1.0), (-0.62, 0.0, 0.42, 1.0), (0.38, 0.05, 0.95, 0.62), (-0.38, 0.05, 0.95, 0.62), (0.0, 0.32, 0.55, 0.45)):
        c = lerp(a, b, z) + R @ V3(x * r, y * r, 0)
        m = geo.ellipsoid_mesh(c, (r * 0.62 * rr, r * 0.5 * rr, r * 0.78 * rr), R, seg=12, rings=8)
        m.attrs['u'] = np.clip(((m.V - c) @ R[:, 0]) * np.sign(x if x else 1.0) / (r * 0.62 * rr) * 0.5 + 0.5, 0, 1)
        ms.append(m)
    C.add_feat(Mesh.join(ms), 'tail', 'plate', 'tail8', seed=0.5, gene='club', anchor=lerp(a, b, 0.4))


def ommuk_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        # a dark horny beak, an ochre flush over the brow and the cheeks
        mark = sstep(0.74, 0.86, q[:, 2]) * 0.9
        disp = sstep(0.18, 0.36, q[:, 1]) * sstep(0.55, 0.3, q[:, 2]) * sstep(-0.05, 0.12, q[:, 2]) * 0.7
    # rust down to the belly line and down the legs: the cream belongs to the bands and the underside
    belly = np.full(n, -0.45 if part in ('hind', 'fore') else -0.25)
    return dict(display=disp, mark=mark, belly=belly)


def OMMUK():
    return dict(
        id='ommuk', name='Ommuk', family='quadruped', role='playable armoured herbivore',
        size=6.4, mass=3000, life=60, tris=15000,
        blurb='Three tonnes of horn and bone plate: a long curved nasal horn, brow horns, rows of osteoderms over '
              'the back under a shaggy flank coat, a rust hide banded in cream and a bony tail club.',
        P=dict(
            femur=0.85, tibia=0.62, meta=0.3, toe=0.2, pad=0.07, legA=(0.1, 0.16, 0.55), hipW=0.42, sacrum=0.18,
            thighR=0.42, shinR=0.24, metaR=0.17, legOut=0.05, shinTaper=0.72,
            humerus=0.7, radius=0.5, hand=0.2, finger=0.15, padF=0.07, armA=(0.2, 0.1, 0.45), shW=0.5, armR=0.3,
            farmR=0.2, handR=0.16, armOut=0.04, withers=0.3,
            body=2.3, chestW=0.9, chestD=0.66, bellyD=0.78, k=0.08,
            neckL=0.75, neckBase=0.25, neckTop=-0.35, neckR0=0.45, neckR1=0.34, neckDeep=1.2,
            HL=0.8, HH=0.48, HW=0.55, headPitch=0.35, lipY=-0.1, snoutR=(0.55, 0.42), snoutW=1.0, noseY=0.05,
            brow=1.6, jawW=0.95, jawR=(0.28, 0.2), eyeSink=0.5, eyeR=0.035, eyeY=0.3, eyeZ=0.3,
            teethN=6, toothL=0.02, teethZ=(0.3, 0.55), toothW=0.3,
            TL=2.4, TR0=0.42, TR1=0.07, tailDeep=1.0, tailDroop=0.12, tailExp=1.0, tailLift=0.05,
            plateS=0.36, furL=0.62, furW=0.075,
        ),
        features=[ommuk_horns, ommuk_armour, ommuk_club],
        zones=ommuk_zones,
        paint=dict(
            back=(0.52, 0.27, 0.13), belly=(0.78, 0.66, 0.5), pattern=(0.88, 0.8, 0.64), display=(0.75, 0.5, 0.15),
            pattern_kind='bands', pattern_scale=0.42, pattern_amt=0.75, pattern_amt_col=0.85, band=(0.76, 0.94), dorsal=0.0, stripe_warp=2.0,
            iris=(0.45, 0.32, 0.15), pupil='round', claw=(0.3, 0.26, 0.2), horn=(0.66, 0.6, 0.48), horn_tip=(0.24, 0.2, 0.16),
            horn_rings=14.0, plate=(0.55, 0.47, 0.38), fur=((0.3, 0.15, 0.08), (0.62, 0.42, 0.26)), mouth=(0.45, 0.25, 0.22),
            dirt=(0.25, 0.2, 0.15), scale_mm=9.0, rough=0.78, glow=(0.9, 0.7, 0.3),
        ),
        hybrid_tag='horns',
    )


# ------------------------------------------------------------------------------------------------ WALLOWMAW
def wallow_tusks(C):
    """tusk plates: broad, flattened lower tusks sweeping up and back outside the lips, shorter upper tusks"""
    P = C.P
    HL, ly = P['HL'], P['lipY']
    up = C.Rh[:, 1]
    for bone, solid, q_in, ray, gd, cd, curve, L, r0, fl in (
            ('jaw', 1, (0.3, ly - 0.14, 0.62), (1.0, 0.1, 0.2), (0.8, 0.52, 0.28), (0.2, 0.5, -1.0), 0.55, 0.62, 0.085, 0.68),
            ('head', 0, (0.3, ly + 0.08, 0.72), (1.0, -0.3, 0.1), (0.4, -0.88, 0.25), (0.0, 0.2, -1.0), 0.3, 0.17, 0.05, 0.5)):
        dd = C.hdir(*ray)
        s0 = C.surface(C.hp(*q_in), dd, solid)
        r = r0 * HL
        d0 = C.hdir(*gd)
        b = s0 - d0 * r * 0.8
        m = horn(b, d0, L * HL + r * 0.8, r, C.hdir(*cd), curve, up, flat=fl, ridge=0.25, m=10, n=9)
        C.add_feat(m, 'head', 'horn', bone, seed=0.4, mirror=True, gene='tusks', anchor=b)


def wallow_frills(C):
    """fin-frills: a scalloped fin of skin down the back and over the tail, raised in display, and three fleshy fins
    fanning back from each cheek"""
    P = C.P
    rg = rng(51)
    for names, part, n, hmax in ((['neck2', 'neck1', 'chest', 'spine2', 'spine1', 'hips'], 'back', 26, P['finH']),
                                 (['tail1', 'tail2', 'tail3', 'tail4', 'tail5'], 'tail', 18, P['finH'] * 0.8)):
        st = _stations(C, names, n)
        base, outa, outb, w, nm = [], [], [], [], []
        for i, (t, o, T, Nn, B, bone) in enumerate(st):
            base.append(C.surface(o, Nn) - Nn * hmax * 0.04)
            outa.append(nrm(Nn * 0.55 + T * 0.83))
            outb.append(nrm(Nn * 0.95 + T * 0.3))
            prof = math.sin(math.pi * min(1.0, (t * 1.08) if part == 'back' else (0.25 + t * 0.75)))
            w.append(hmax * (0.2 + 0.8 * prof ** 0.7) * (0.72 + 0.28 * abs(math.sin(math.pi * t * n / 2.5))))
            nm.append(B)
        base, w = np.array(base), np.array(w)
        ma = geo.sheet(base, np.array(outa), w, np.array(nm), np.full(n, hmax * 0.06), nv=5)
        mb = geo.sheet(base, np.array(outb), w * 1.25, np.array(nm), np.full(n, hmax * 0.06), nv=5)
        ma.attrs['root'] = base[np.round(ma.attrs['u'] * (n - 1)).astype(int)]
        ma.attrs['seed'] = np.full(len(ma.V), rg.random())
        C.add_feat(ma, part, 'membrane', 'chain', display=mb.V - ma.V)
    HL = P['HL']
    ms, ds = [], []
    for j, y in enumerate((0.22, 0.02, -0.18)):
        s0, n0 = _skull_point(C, (0.25, y, 0.0), (1.0, 0.0, -0.55))
        seg = C.Rh[:, 1] * HL * 0.06
        base = np.array([s0 - seg, s0, s0 + seg]) - n0 * HL * 0.01
        fa = nrm(n0 * 0.45 - C.Rh[:, 2] * 0.9 + C.Rh[:, 1] * (y * 0.8))
        fb = nrm(n0 * 1.0 - C.Rh[:, 2] * 0.35 + C.Rh[:, 1] * (y * 1.2))
        L = HL * (0.32 - 0.05 * abs(j - 1))
        wv = np.array([0.55, 1.0, 0.55]) * L
        nn = np.tile(nrm(np.cross(fa, C.Rh[:, 1])), (3, 1))
        a = geo.sheet(base, np.tile(fa, (3, 1)), wv, nn, np.full(3, L * 0.05), nv=5)
        b = geo.sheet(base, np.tile(fb, (3, 1)), wv * 1.1, np.tile(nrm(np.cross(fb, C.Rh[:, 1])), (3, 1)), np.full(3, L * 0.05), nv=5)
        ms.append(a)
        ds.append(b.V - a.V)
    C.add_feat(Mesh.join(ms), 'head', 'membrane', 'head', seed=0.7, display=np.concatenate(ds), mirror=True)


def wallow_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        # a flushed pink muzzle and lips, dark rings round the high-set eyes
        disp = sstep(0.55, 0.85, q[:, 2]) * sstep(0.5, 0.1, q[:, 1]) * 0.75
        de = eye_mask(C, q, 0.28, 0.14, 0.16)
        mark = sstep(1.25, 0.95, de) * 0.8
    # wet hide: no pale stockings, river mud only on the feet, heavy folds over the neck and the face
    belly = np.full(n, -0.35 if part in ('hind', 'fore') else 0.0)
    H = C.marks['H']
    dirt = sstep(H * 0.3, H * 0.05, P[:, 1]) * (0.8 if part in ('hind', 'fore') else 0.2)
    fold = np.full(n, 0.9 if part == 'neck' else 0.35 if part in ('head', 'torso') else 0.0)
    return dict(display=disp, mark=mark, belly=belly, dirt=dirt, fold=fold)


def WALLOWMAW():
    return dict(
        id='wallowmaw', name='Wallowmaw', family='quadruped', role='river beast',
        size=4.6, mass=2200, life=50, tris=14000,
        blurb='A river hippo-beast: a barrel of wet hide, eyes and nostrils on top of a cavernous muzzle, flat tusk '
              'plates, a scalloped fin-frill down the back and fleshy cheek fins it flares when it threatens.',
        P=dict(
            femur=0.5, tibia=0.38, meta=0.16, toe=0.12, pad=0.05, legA=(0.15, 0.2, 0.6), hipW=0.38, sacrum=0.16,
            thighR=0.36, shinR=0.2, metaR=0.13, legOut=0.06, shinTaper=0.75,
            humerus=0.42, radius=0.32, hand=0.14, finger=0.1, padF=0.05, armA=(0.2, 0.1, 0.5), shW=0.45, armR=0.26,
            farmR=0.18, handR=0.13, armOut=0.05, withers=0.3,
            body=1.9, chestW=0.78, chestD=0.62, bellyD=0.78, k=0.15,
            neckL=0.45, neckBase=0.15, neckTop=-0.1, neckR0=0.5, neckR1=0.44, neckDeep=1.1,
            HL=0.95, HH=0.5, HW=0.55, headPitch=0.15, lipY=-0.05, snoutR=(0.75, 0.7), snoutW=1.25, noseY=0.32,
            brow=1.1, jawW=1.1, jawR=(0.36, 0.3), eyeSink=0.45, eyeR=0.03, eyeY=0.42, eyeZ=0.22, eyeUp=0.6,
            teethN=4, toothL=0.04, teethZ=(0.55, 0.85), toothW=0.35,
            TL=1.2, TR0=0.3, TR1=0.05, tailDeep=0.7, tailDroop=0.2, tailExp=0.9, tailLift=0.02,
            finH=0.26,
        ),
        features=[wallow_tusks, wallow_frills],
        zones=wallow_zones,
        paint=dict(
            back=(0.36, 0.29, 0.27), belly=(0.66, 0.5, 0.44), pattern=(0.22, 0.17, 0.15), display=(0.78, 0.36, 0.3),
            pattern_kind='mottled', pattern_scale=0.35, pattern_amt=0.5, pattern_amt_col=0.5, dorsal=0.3,
            iris=(0.55, 0.35, 0.15), pupil='round', claw=(0.25, 0.2, 0.18), mouth=(0.62, 0.32, 0.32),
            membrane=((0.38, 0.26, 0.24), (0.85, 0.42, 0.36)), membrane_spots=8.0, membrane_spot_amt=0.2, rays=10,
            dirt=(0.25, 0.2, 0.16), scale_mm=9.0, scale_amt=0.12, bump=0.35, keel=0.0, rough=0.52, glow=(0.5, 0.35, 0.2),
            horn=(0.6, 0.52, 0.4), horn_tip=(0.88, 0.84, 0.74), horn_rings=9.0,
        ),
        hybrid_tag='tusks',
    )


# ------------------------------------------------------------------------------------------------ LOFTHORN
def lofthorn_sail(C):
    """the display sail: a tall membrane over elongated spines from the withers to the root of the tail, scalloped
    between the spines; in display it is raised upright and fanned taller"""
    P = C.P
    rg = rng(61)
    names = ['neck1', 'chest', 'spine2', 'spine1', 'hips', 'tail1']
    n, nsp, hmax = 52, 12, P['sailH']
    st = _stations(C, names, n)
    base, outa, outb, w = [], [], [], []
    for t, o, T, Nn, B, bone in st:
        base.append(C.surface(o, Nn) - Nn * hmax * 0.03)
        outa.append(nrm(Nn + T * 0.22))
        outb.append(nrm(Nn + T * 0.04))
        prof = (t / 0.42) ** 0.75 if t < 0.42 else ((1.0 - t) / 0.58) ** 0.9
        w.append(hmax * (0.05 + 0.95 * prof) * (0.8 + 0.2 * abs(math.cos(math.pi * t * nsp)) ** 0.6))
    base, outa, outb, w = np.array(base), np.array(outa), np.array(outb), np.array(w)
    nm = np.array([s_[4] for s_ in st])
    th = np.full(n, hmax * 0.022)
    ma = geo.sheet(base, outa, w, nm, th, nv=6)
    mb = geo.sheet(base, outb, w * 1.2, nm, th, nv=6)
    ma.attrs['root'] = base[np.round(ma.attrs['u'] * (n - 1)).astype(int)]
    ma.attrs['seed'] = np.full(len(ma.V), rg.random())
    C.add_feat(ma, 'back', 'membrane', 'chain', display=mb.V - ma.V, gene='sail')
    # the spines: bony rods standing proud of the skin, their tips past the scallops
    ms, ds = [], []
    for j in range(1, nsp):
        i = min(n - 1, int(round(j / nsp * n - 0.5)))
        if w[i] < hmax * 0.2:
            continue
        r = hmax * 0.024
        rad = np.stack([np.linspace(r, r * 0.25, 4)] * 2, axis=1)
        a = geo.tube(np.array([base[i] + outa[i] * w[i] * f for f in (0.0, 0.4, 0.8, 1.07)]), rad, m=5, up=nm[i], tip=True, cap0=True)
        b = geo.tube(np.array([base[i] + outb[i] * w[i] * 1.2 * f for f in (0.0, 0.4, 0.8, 1.07)]), rad, m=5, up=nm[i], tip=True, cap0=True)
        a.attrs['root'] = np.tile(base[i], (len(a.V), 1))
        ms.append(a)
        ds.append(b.V - a.V)
    m = Mesh.join(ms)
    m.attrs['root'] = np.concatenate([x.attrs['root'] for x in ms])
    C.add_feat(m, 'back', 'horn', 'chain', seed=0.3, display=np.concatenate(ds), gene='sail')


def lofthorn_crest(C):
    """a leaf-shaped crest: a thin blade on a short bony stalk from the back of the skull, swept up and back, with a
    raised midrib and veins; it flushes with colour in display"""
    P = C.P
    side, up, fw = C.Rh[:, 0], C.Rh[:, 1], C.Rh[:, 2]
    Lc, Wc = P['crestL'], P['crestW']
    a = head_midline(C, [0.22])[0] - up * P['HH'] * 0.06
    n = 18
    u = np.linspace(0, 1, n)
    pitch = 0.72 - 0.42 * u
    rib = [a]
    for i in range(1, n):
        b = 0.5 * (pitch[i - 1] + pitch[i])
        rib.append(rib[-1] + (-fw * math.cos(b) + up * math.sin(b)) * Lc / (n - 1))
    rib = np.array(rib)
    T = np.array([nrm(rib[min(i + 1, n - 1)] - rib[max(i - 1, 0)]) for i in range(n)])
    pu = np.array([nrm(np.cross(side, t)) for t in T])
    if np.dot(pu[n // 2], up) < 0:
        pu = -pu
    leaf = Wc * (0.06 + 0.94 * np.sin(math.pi * u ** 0.75) ** 0.9) * sstep(0.0, 0.12, u)
    th = P['HW'] * 0.05 * (1 - 0.6 * u)
    nm = np.tile(side, (n, 1))
    hi = geo.sheet(rib, pu, leaf, nm, th, nv=6)
    lo = geo.sheet(rib, -pu, leaf * 0.62, nm, th, nv=5)
    C.add_feat(Mesh.join([hi, lo]), 'crown', 'crest', 'crest', seed=0.6, gene='crest', anchor=a)
    r = P['HW'] * 0.09 * (1 - u) ** 0.8 + P['HW'] * 0.01
    C.add_feat(geo.tube(rib, np.stack([r * 0.8, r], axis=1), m=6, up=side, tip=True, cap0=True), 'crown', 'horn', 'crest',
               seed=0.65, gene='crest', anchor=a)
    # the bony stalk grows out of the skull
    C.add(cone(C.hp(0, 0.3, 0.42), a + (rib[2] - a) * 0.5, P['HW'] * 0.1, P['HW'] * 0.08, wx=0.7, up=up, k=P['HH'] * 0.12))


def lofthorn_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        # a dark stripe through the eye, a pale muzzle flushing in display
        de = eye_mask(C, q, 0.5, 0.1, 0.13)
        mark = sstep(1.2, 0.85, de) * 0.75
        disp = sstep(0.72, 0.95, q[:, 2]) * 0.45
    belly = np.full(n, -0.2 if part in ('hind', 'fore') else 0.0)
    return dict(display=disp, mark=mark, belly=belly)


def LOFTHORN():
    return dict(
        id='lofthorn', name='Lofthorn', family='quadruped', role='migrating grazer',
        size=8.0, mass=1800, life=50, tris=15000,
        blurb='A long-necked migrating grazer that browses five metres up: front legs longer than hind, a tall sail on '
              'elongated spines along the back, and a leaf-shaped crest that flushes copper when herds meet.',
        P=dict(
            femur=0.95, tibia=0.85, meta=0.38, toe=0.24, pad=0.09, legA=(0.12, 0.22, 0.6), hipW=0.38, sacrum=0.18,
            thighR=0.42, shinR=0.21, metaR=0.13, legOut=0.04, shinTaper=0.72,
            humerus=1.05, radius=0.95, hand=0.42, finger=0.18, padF=0.09, armA=(0.18, 0.08, 0.3), shW=0.38, armR=0.3,
            farmR=0.19, handR=0.13, armOut=0.04, withers=0.5,
            body=2.5, chestW=0.62, chestD=0.78, bellyD=0.7, k=0.1,
            neckL=2.9, neckBase=1.05, neckTop=0.45, neckR0=0.34, neckR1=0.15, neckDeep=1.15,
            HL=0.62, HH=0.28, HW=0.24, headPitch=0.55, lipY=-0.1, snoutR=(0.42, 0.3), snoutW=0.9, noseY=0.1,
            brow=1.3, jawW=0.9, jawR=(0.26, 0.17), eyeSink=0.45, eyeR=0.03, eyeY=0.36, eyeZ=0.3,
            teethN=5, toothL=0.012, teethZ=(0.3, 0.55), toothW=0.3,
            TL=3.0, TR0=0.32, TR1=0.035, tailDeep=0.9, tailDroop=0.4, tailExp=1.1, tailLift=0.0,
            sailH=0.9, crestL=0.75, crestW=0.2,
        ),
        features=[lofthorn_sail, lofthorn_crest],
        zones=lofthorn_zones,
        paint=dict(
            back=(0.463, 0.404, 0.29), belly=(0.659, 0.604, 0.486), pattern=(0.29, 0.243, 0.165), display=(0.72, 0.38, 0.18),
            pattern_kind='bands', pattern_scale=0.55, pattern_amt=0.7, pattern_amt_col=0.7, band=(0.45, 0.8), stripe_warp=3.0,
            dorsal=0.3, iris=(0.6, 0.45, 0.2), pupil='round', claw=(0.28, 0.24, 0.2), mouth=(0.5, 0.3, 0.28),
            membrane=((0.4, 0.33, 0.22), (0.78, 0.42, 0.18)), membrane_spots=5.0, membrane_spot_amt=0.55, rays=11,
            crest=((0.5, 0.36, 0.2), (0.85, 0.5, 0.18)), crest_ridges=10,
            horn=(0.5, 0.42, 0.32), horn_tip=(0.22, 0.18, 0.14), horn_rings=6.0,
            dirt=(0.26, 0.22, 0.16), scale_mm=10.0, rough=0.74, glow=(0.6, 0.4, 0.2),
        ),
        hybrid_tag='sail',
    )


# ------------------------------------------------------------------------------------------------ SAWJAW
def sawjaw_jaws(C):
    """the serrated jaw ridge: a row of flat bony blades along each side of the lower jaw, raked forward like the
    teeth of a saw, largest behind the corner of the mouth"""
    P = C.P
    HL, ly = P['HL'], P['lipY']
    fw = C.hdir(0.0, 0.0, 1.0)
    ms = []
    for z in np.linspace(0.16, 0.86, 10):
        s0 = C.surface(C.hp(0.0, ly - 0.08, z), C.hdir(1.0, 0.0, 0.0), 1)
        d0 = C.hdir(0.9, -0.2, 0.35)
        f = 1.2 - 0.6 * z
        L = HL * 0.14 * f
        m = horn(s0 - d0 * L * 0.25, d0, L * 1.25, HL * 0.042 * f, fw, 0.35, fw, flat=0.3, ridge=0.2, m=5, n=3)
        ms.append(m)
    C.add_feat(Mesh.join(ms), 'head', 'horn', 'jaw', seed=0.5, mirror=True, gene='jaws', anchor=C.hp(0.0, ly - 0.1, 0.5))


def sawjaw_plates(C):
    """osteoderms: paired rows of keeled scutes from the nape over the back, a double crest of tall scutes down the
    tail that merges into one toward its tip"""
    P = C.P
    rg = rng(71)
    sz = P['plateS']
    groups = {'neck': [], 'back': [], 'tail': []}
    for names, n, rows in ((['neck3', 'neck2', 'neck1', 'chest', 'spine2', 'spine1', 'hips'], 14, (0.2, 0.65)),
                           (['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7'], 13, (0.22,))):
        for i, (t, o, T, Nn, B, bone) in enumerate(_stations(C, names, n)):
            tail = bone.startswith('tail')
            for a0 in rows:
                if tail and t > 0.55 and a0 > 0:
                    a_list = (0.0,)
                else:
                    a_list = (a0, -a0)
                for a in a_list:
                    a2 = a + (0.06 if i % 2 else -0.06) * (a != 0)
                    d = nrm(Nn * math.cos(a2) + B * math.sin(a2))
                    root = C.surface(o, d)
                    if tail:
                        L = sz * (1.5 - 0.9 * t) * (0.9 + 0.2 * rg.random())
                        d0 = nrm(d * 1.0 + T * 0.55)
                        m = horn(root - d * L * 0.1, d0, L, L * 0.34, T, 0.2, T, flat=0.35, ridge=0.3, m=5, n=4)
                    else:
                        L = sz * (1.1 - 0.35 * abs(a)) * (0.85 + 0.3 * rg.random())
                        d0 = nrm(T * 0.95 + d * 0.28)
                        m = horn(root - d * L * 0.08, d0, L, L * 0.2, -d, 0.25, d, flat=2.2, ridge=0.6, m=4, n=3)
                    m.attrs['root'] = np.tile(root, (len(m.V), 1))
                    m.attrs['seed'] = np.full(len(m.V), rg.random())
                    groups[_region_part(bone)].append(m)
    for part, ms in groups.items():
        if ms:
            C.add_feat(Mesh.join(ms), part, 'plate', 'chain', gene='plates')


def sawjaw_zones(C, P, N, part, solid):
    n = len(P)
    disp = np.zeros(n)
    mark = np.zeros(n)
    if part == 'head':
        q = C.to_head(P)
        # a yellow flush along the jaw line (the gape it flashes), a dark bar under each eye
        disp = sstep(0.12, 0.0, np.abs(q[:, 1] - C.P['lipY'])) * sstep(0.1, 0.3, q[:, 2]) * 0.8
        de = eye_mask(C, q, 0.14, 0.3, 0.1)
        mark = sstep(1.2, 0.9, de) * 0.6
    belly = np.full(n, -0.15 if part in ('hind', 'fore') else 0.0)
    return dict(display=disp, mark=mark, belly=belly)


def SAWJAW():
    return dict(
        id='sawjaw', name='Sawjaw', family='quadruped', role='semi-aquatic ambusher',
        size=5.4, mass=450, life=60, tris=14000,
        blurb='A sprawling river ambusher armoured in keeled osteoderms: a long low skull with eyes and nostrils on '
              'top, and a ridge of raked bony blades down each side of the lower jaw that saws through hide.',
        P=dict(
            femur=0.4, tibia=0.28, meta=0.18, toe=0.16, pad=0.04, legA=(0.25, 0.12, 1.0), legOut=2.0, shinOut=0.35,
            metaOut=0.2, hipW=0.22, sacrum=0.06, thighR=0.17, shinR=0.1, metaR=0.07, shinTaper=0.7,
            humerus=0.32, radius=0.26, hand=0.12, finger=0.1, padF=0.035, armA=(0.25, 0.12, 0.9), armOut=2.0,
            farmOut=0.3, handOut=0.15, shW=0.24, armR=0.12, farmR=0.085, handR=0.06, withers=0.1,
            body=1.5, chestW=0.42, chestD=0.26, bellyD=0.26, k=0.06,
            neckL=0.45, neckBase=0.05, neckTop=-0.05, neckR0=0.22, neckR1=0.21, neckDeep=0.75,
            HL=0.95, HH=0.3, HW=0.4, headPitch=0.02, lipY=-0.05, snoutR=(0.42, 0.42), snoutW=1.0, noseY=0.3,
            brow=1.4, jawW=1.05, jawR=(0.3, 0.18), eyeSink=0.3, eyeR=0.025, eyeY=0.55, eyeZ=0.22, eyeUp=0.7,
            teethN=12, toothL=0.035, teethZ=(0.1, 0.95), toothW=0.3,
            TL=2.4, TR0=0.26, TR1=0.03, tailDeep=1.5, tailDroop=0.05, tailExp=1.0, tailLift=0.0,
            plateS=0.13,
        ),
        features=[sawjaw_jaws, sawjaw_plates],
        zones=sawjaw_zones,
        paint=dict(
            back=(0.3, 0.31, 0.235), belly=(0.541, 0.518, 0.384), pattern=(0.12, 0.13, 0.09), display=(0.69, 0.627, 0.188),
            pattern_kind='saddle', pattern_scale=0.55, pattern_amt=0.8, pattern_amt_col=0.88, band=(0.1, 0.5), stripe_warp=2.5,
            dorsal=0.0, iris=(0.69, 0.63, 0.19), pupil='slit', claw=(0.2, 0.18, 0.14), mouth=(0.69, 0.6, 0.22),
            horn=(0.66, 0.6, 0.46), horn_tip=(0.86, 0.82, 0.7), horn_rings=8.0, plate=(0.3, 0.31, 0.24),
            dirt=(0.22, 0.2, 0.14), scale_mm=14.0, rough=0.6, glow=(0.7, 0.6, 0.2),
        ),
        hybrid_tag='jaws',
    )


ORDER = ['rhakka', 'kharvos', 'vireth', 'ommuk', 'wallowmaw', 'lofthorn', 'skirl', 'sawjaw']
SPECIES = {}
for _f in (RHAKKA, KHARVOS, VIRETH, SKIRL, OMMUK, WALLOWMAW, LOFTHORN, SAWJAW):
    _s = _f()
    SPECIES[_s['id']] = _s
