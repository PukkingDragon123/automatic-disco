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


ORDER = ['rhakka', 'kharvos', 'vireth', 'ommuk', 'wallowmaw', 'lofthorn', 'skirl', 'sawjaw']
SPECIES = {}
for _f in (RHAKKA, KHARVOS, VIRETH, SKIRL):
    _s = _f()
    SPECIES[_s['id']] = _s
