"""EXTANT's eight species: proportions (anatomy.py reads P), their signature parts (features: functions of the
Creature that add primitives and parametric parts), paint (the hide shader's palette and pattern, shade.py) and the
game record (roster.gen.ts). Sizes are metres at adult size; the runtime scales by age.
"""
import math
import numpy as np
from . import geo
from .geo import ell, cone, frame, nrm, sstep, Mesh
from .anatomy import V3, lerp, rng, NECK_N, AXIAL, chain_dist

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


ORDER = ['rhakka', 'kharvos', 'vireth', 'ommuk', 'wallowmaw', 'lofthorn', 'skirl', 'sawjaw']
SPECIES = {}
for _f in (RHAKKA,):
    _s = _f()
    SPECIES[_s['id']] = _s
