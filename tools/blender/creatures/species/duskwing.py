"""DUSKWING: a big leaf-nosed fruit bat (head and body 0.28 m, wings 1.25 m across). A compact furred body with a deep
keel of flight muscle, a short fox-like face, a spear-shaped leaf of skin standing on the nose, ears taller than the
head, small dark eyes. The forelimb is the wing: a stout humerus and a long forearm to the wrist, a hooked thumb claw,
and four long finger spars (the second running close behind the leading edge, the third out to the tip, the fourth
and fifth fanned back) with the membrane between them and from the arm to the flank. Short hind legs, five hooked
claws for hanging. The rig gives every arm a shoulder, elbow and wrist (wing, wingb, wingc) and a bone per finger
spar (wingd3..5): modelled spread (the flight pose), folded along the flank on the ground and at the roost by the
manifest's wingFold rotations (anim.ts).
"""
import math

import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('glowTeal', 3), skin=('plum', 1), keratin=('basalt', 1), nose=('plum', 1), mouth=('flesh', 1), inner=('flesh', 2),
                   pad=('plum', 1), rim=('basalt', 0), sclera=('basalt', 0), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 5),
                   horn=('basalt', 1), scar=('hide', 3))
SHADE = dict(counter=0.6, legs=0.6, tail=0.3, ao=1.2, ears=0.8)

# the left wing in its spread (rest) pose: joints and finger spars (wrist, knuckle, tip)
SH, EL, WR, TH = V(0.042, 0.128, 0.062), V(0.168, 0.136, -0.012), V(0.39, 0.143, 0.058), V(0.414, 0.147, 0.1)
DIG = {
    2: [WR, V(0.49, 0.148, 0.052), V(0.6, 0.15, 0.034)],
    3: [WR, V(0.565, 0.147, 0.028), V(0.77, 0.14, -0.03)],
    4: [WR, V(0.505, 0.142, -0.088), V(0.585, 0.133, -0.235)],
    5: [WR, V(0.415, 0.139, -0.128), V(0.395, 0.13, -0.29)],
}
ROOT = [V(0.04, 0.13, 0.066), V(0.05, 0.126, 0.0), V(0.048, 0.117, -0.06), V(0.042, 0.108, -0.105)]
# the folded pose: where the elbow and wrist go, and the direction each finger spar takes (lying back along the forearm)
# (a bat at rest folds its arm into a Z close against the body: the humerus back along the flank to the elbow just
# above the hip, the forearm down and forward to the wrist and thumb on the ground beside the head, the finger spars
# bundled back up along the forearm's underside, the sheets gathered in between and against the flank)
FOLD_EL = SH + nrm(V(0.25, 0.12, -0.96)) * 0.146
FOLD_WR = FOLD_EL + nrm(V(0.083, 0.064, 0.108) - FOLD_EL) * 0.233
FOLD_DIG = {3: nrm(V(0.01, 0.5, -0.865)), 4: nrm(V(0.012, 0.42, -0.91)), 5: nrm(V(0.014, 0.34, -0.94))}


def build():
    B = Beast('duskwing')
    S = B.S
    tailtip, tailroot = V(0, 0.104, -0.15), V(0, 0.108, -0.115)
    rump, loin, chest = V(0, 0.11, -0.085), V(0, 0.115, -0.03), V(0, 0.12, 0.04)
    nb, poll, nose = V(0, 0.132, 0.09), V(0, 0.142, 0.116), V(0, 0.127, 0.186)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.ell(V(0, 0.119, 0.035), (0.047, 0.046, 0.066), k=0.02)                     # the chest: a deep keel of flight muscle
    S.ell(V(0, 0.108, 0.045), (0.03, 0.03, 0.045), k=0.015)                      # the sternum's keel
    S.ell(V(0, 0.115, -0.045), (0.038, 0.036, 0.055), k=0.02)                    # abdomen
    S.ell(V(0, 0.11, -0.09), (0.027, 0.026, 0.03), k=0.015)                      # narrow hips
    B.mass(V(0.03, 0.135, 0.07), V(0.05, 0.12, 0.02), 0.022, 0.024, up=(0, 1, 0), k=0.015, both=True)   # pectorals to the arm
    S.chain([V(0, 0.128, 0.08), V(0, 0.136, 0.1), poll], [0.032, 0.028, 0.026], k=0.015)               # short neck
    S.chain([tailroot, tailtip], [0.01, 0.005], k=0.008)
    skull(B, poll, nose,
          cranium=dict(w=0.026, h=0.024, l=0.026, at=0.24, u=0.004),
          muzzle=dict(w0=0.019, h0=0.017, w1=0.011, h1=0.011, at0=0.48, u0=-0.003, u1=-0.006),
          jaw=dict(drop=0.017, w=0.017, r0=0.006, r1=0.004, angle_at=0.26, chin_at=0.92, chin_drop=0.62),
          eye=dict(at=0.46, up=0.012, out=0.019, r=0.0062, fwd=0.42, pupil='round', open=0.9, cornea=0.08),
          ear=dict(at=0.16, up=0.017, out=0.019),
          nose_pad=dict(at=0.95, u=-0.003, w=0.0075, h=0.006, l=0.006),
          brow=0.3, cheek=0.5, k=0.006)
    B.marks['mouth'] = B.marks['head']['A'](0.82, -0.012)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.115, -0.04)
    B.marks['pivots'] = []
    wing = Limb('wing', [SH, EL, WR, TH, TH + V(0, -0.004, 0.008)], [0.014, 0.0062, 0.0046, 0.0036, 0.0032], 'paw', emerge=0.3, end=TH, role='wing')
    hind = Limb('hind', [V(0.03, 0.104, -0.08), V(0.058, 0.074, -0.104), V(0.056, 0.026, -0.09), V(0.056, 0.009, -0.078), V(0.056, 0.0, -0.064)],
                [0.0095, 0.0055, 0.004, 0.0034, 0.003], 'paw', emerge=0.6, end=V(0.056, 0.009, -0.076))
    B.limb('f', wing)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        # the biceps over the humerus and the forearm's thin muscle by the elbow
        S.ell_ab(V(0.07 * s, 0.135, 0.044), V(0.14 * s, 0.137, 0.003), 0.0095, 0.0085, up=(0, 1, 0), k=0.006, group=g)
        S.sphere(V(0.39 * s, 0.143, 0.058), 0.0055, k=0.003, group=g)         # the wrist knuckle
    B.params.update(sock_w=0.9)
    return B


MEM_PIVOT = V(0.047, 0.12, -0.02)


def bones(B, F, K):
    """a bone per finger spar, pivoting at the wrist; and the flank sheet's own bone at the middle of its root line
    (folded, it draws the sheet's inner half in against the flank, as the elastic fibres in a real membrane do)"""
    for s in (-1, 1):
        for d in (3, 4, 5):
            K.add('wingd%d%d' % (d, s), 'wingc%d' % s, WR * np.array([s, 1, 1]))
        K.add('wingm%d' % s, 'chest', MEM_PIVOT * np.array([s, 1, 1]))
        K.add('wingp%d' % s, 'wing%d' % s, EL * np.array([s, 1, 1]))     # the leading-edge sheet, bunching at the elbow


def coat(B, F, P, N):
    """dense short fur over the body and a thicker mantle round the neck and shoulders; the face's muzzle bare"""
    T = F.T
    d = np.zeros(T.n)
    for v, role in enumerate(T.roles):
        if role[0] in ('ring', 'lip'):
            r, k = role[1], role[2]
            if RINGS['WA'] - 2 <= r <= RINGS['PO'] + 1:
                d[v] = 0.0035 * (1.0 if r >= RINGS['FS0'] else 0.6)
    return d


def _polyline(pts, n):
    """n points evenly spaced along a polyline, and the segment each falls in"""
    pts = [np.asarray(p, dtype=np.float64) for p in pts]
    L = np.cumsum([0] + [np.linalg.norm(b - a) for a, b in zip(pts[:-1], pts[1:])])
    out, seg = [], []
    for i in range(n):
        t = L[-1] * i / (n - 1)
        j = min(int(np.searchsorted(L, t, side='right')) - 1, len(pts) - 2)
        f = (t - L[j]) / max(L[j + 1] - L[j], 1e-9)
        out.append(pts[j] * (1 - f) + pts[j + 1] * f)
        seg.append(j + f)
    return np.array(out), np.array(seg)


def _panel(c0, w0, c1, w1, nt, nu, scallop, sag=0.004, stiff=1.0, inner=None):
    """a membrane panel between two spars c0 and c1 (polylines from a shared or nearby root): nt columns along them,
    nu rows across; w0(seg), w1(seg) give each spar's weights by its segment parameter. The free edge (the last column)
    is drawn in toward the roots (a scalloped trailing edge) and the sheet sags a little between the spars."""
    A, sa = _polyline(c0, nt)
    Bp, sb = _polyline(c1, nt)
    root = (A[0] + Bp[0]) / 2
    Vv, W, uv = [], [], []
    for i in range(nt):
        t = i / (nt - 1)
        for j in range(nu):
            u = j / (nu - 1)
            p = A[i] * (1 - u) + Bp[i] * u
            dent = math.sin(math.pi * u) * t ** 3 * scallop
            p = p + nrm(root - p) * dent - np.array([0, 1.0, 0]) * sag * math.sin(math.pi * u) * math.sin(math.pi * min(t, 0.999))
            Vv.append(p)
            uu = u ** stiff
            ua = 1 - (3 * uu * uu - 2 * uu * uu * uu)
            wa, wb = w0(sa[i]), w1(sb[i])
            w = {}
            if inner and j > 0:
                wa = {inner: 1.0}        # off the root line the body's share rides the sheet's own bone
            for b, x in wa.items():
                w[b] = w.get(b, 0) + x * ua
            for b, x in wb.items():
                w[b] = w.get(b, 0) + x * (1 - ua)
            W.append(w)
            uv.append((t, u))
    F = []
    for i in range(nt - 1):
        for j in range(nu - 1):
            a, b = i * nu + j, (i + 1) * nu + j
            F.append((a, b, b + 1, a + 1))
    return np.array(Vv), F, W, np.array(uv)


def _blend(names):
    """weights along a polyline of len(names) segments: each segment's bone, blended over the joints"""
    def w(sg):
        i = min(int(sg), len(names) - 1)
        f = sg - int(sg)
        out = {names[i]: 1.0}
        if f > 0.8 and i + 1 < len(names):
            k = (f - 0.8) / 0.4
            out = {names[i]: 1 - k, names[i + 1]: k}
        elif f < 0.2 and i > 0:
            k = (0.2 - f) / 0.4
            out = {names[i]: 1 - k, names[i - 1]: k}
        return out
    return w


def membrane():
    """the left wing's membrane panels: (V, F, weights, (t, u) per vertex, panel id)"""
    out = []
    # plagiopatagium: the flank (shoulder to hip) to the arm and the fifth finger
    body = lambda sg: {'chest': max(0.0, 1 - sg / 3 * 1.3), 'hips': min(1.0, sg / 3 * 1.3)} if sg / 3 * 1.3 < 1 else {'hips': 1.0}  # noqa: E731
    arm = [SH, EL, WR, DIG[5][1], DIG[5][2]]
    # (the root line rides the body; the rest of the sheet's inner half rides its own bone, which the fold shrinks
    # toward the flank, the outer half the arm)
    out.append(_panel(ROOT, body, arm, _blend(['wing1', 'wingb1', 'wingd51', 'wingd51']), 16, 7, 0.05, inner='wingm1') + (0,))
    # chiropatagium: between the fingers (the second rides the third's bone)
    for pid, (a, b, ba, bb) in enumerate(((5, 4, 'wingd51', 'wingd41'), (4, 3, 'wingd41', 'wingd31'), (3, 2, 'wingd31', 'wingd31'))):
        out.append(_panel(DIG[a], lambda sg, x=ba: {x: 1.0}, DIG[b], lambda sg, x=bb: {x: 1.0}, 11, 5 if pid < 2 else 3, 0.045 if pid < 2 else 0.0) + (pid + 1,))
    # propatagium: the leading edge from the shoulder straight to the wrist, over the arm's angle at the elbow
    # (its free edge rides its own bone at the elbow, which the fold shrinks so the sheet bunches into the elbow's crook)
    lead = [SH + V(0, 0.002, 0.012), lerp(SH, WR, 0.5) + V(0, 0.004, 0.02), WR + V(0, 0.002, 0.008)]

    def lw(sg):
        a = float(np.clip(sg / 0.35, 0, 1)) * float(np.clip((2 - sg) / 0.35, 0, 1))
        w = {'wingp1': a}
        end = 'wing1' if sg < 1 else 'wingb1'
        if a < 1:
            w[end] = 1 - a
        return w
    out.append(_panel(lead, lw, [SH, EL, WR], _blend(['wing1', 'wingb1']), 10, 3, 0.0, sag=0.0) + (4,))
    return out


def parts(B, F, K):
    out = []
    hd = B.marks['head']
    # ears: tall pointed leaves, the hollow facing forward and out, the rims ridged
    root = B.marks['ear']['root']
    V_, Fc, vt = PT.ear_leaf(root, nrm(np.array([0.38, 1.0, -0.1])), np.array([0.45, 0.1, 1.0]), 0.07, 0.038, 0.0015, cup=0.8, curl=0.1, tip=0.08, n=11, m=10, twist=0.25)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head', dens=1.4)
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    # the nose leaf: a spear of skin standing on the muzzle, its hollow facing forward
    nl = hd['A'](0.9, 0.012)
    V_, Fc, vt = PT.ear_leaf(nl, nrm(hd['up'] * 1.0 - hd['f'] * 0.2), hd['f'], 0.03, 0.017, 0.001, cup=0.45, curl=-0.1, tip=0.04, n=7, m=8)
    leaf = PT.Part('noseleaf', V_, Fc, 'head', 'ear', 'head', dens=2.0)
    leaf.vtag = vt * 0.0 + 0.3
    out.append(leaf)
    # finger spars: thin tapering bones under skin, each on its own bone (the second on the third's)
    for dgt, pts in DIG.items():
        path, prof = [], []
        P_, _ = _polyline(pts, 7)
        for i, p in enumerate(P_):
            r = 0.0036 * (1 - i / 6) + 0.0012
            path.append(p)
            prof.append(PT.ellipse(r, r * 0.8, 6))
        V_, Fc = PT.loft(path, prof, up=(0, 1, 0))
        bone = 'wingd%d1' % max(dgt, 3)
        p = PT.Part('dig%dl' % dgt, V_, Fc, bone, 'misc', 'fore', dens=0.8)
        p.vtag = np.full(len(V_), 1.0)
        out += [p, p.mirrored('dig%dr' % dgt)]
    # the membrane, panel by panel (vt: 0.5 + panel / 10 on the sheet)
    for Vm, Fm, Wm, uv, pid in membrane():
        p = PT.Part('mem%dl' % pid, Vm, Fm, None, 'misc', 'fore', weights=Wm, dens=0.42)
        p.vtag = np.full(len(Vm), 0.5)
        out += [p, p.mirrored('mem%dr' % pid)]
    # the thumb's hooked claw
    tc = TH + V(0, 0.0, 0.002)
    V_, Fc = PT.nail(tc, nrm(V(0.1, -0.5, 1.0)), V(0, 1.0, 0), 0.012, 0.004, 0.0035, curve=0.8, hooked=True)
    p = PT.Part('thumbl', V_, Fc, 'thumb1', 'claw', 'fore', dens=2.0)
    out += [p, p.mirrored('thumbr')]
    # hind feet: five hooked claws for hanging
    lb = B.limbs['h']
    V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.012, toe_r=0.0018, claw=0.008, spread=0.8, claw_curve=0.9, hooked=True)
    p = PT.Part('foothl', V_, Fc, 'foot11', 'foot', 'hind', dens=1.6)
    p.vtag = tags
    out += [p, p.mirrored('foothr')]
    return out


def _seg_dist(R, pts):
    d = np.full(len(R), np.inf)
    t = np.zeros(len(R))
    tot = sum(np.linalg.norm(b - a) for a, b in zip(pts[:-1], pts[1:]))
    acc = 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a
        L = np.linalg.norm(ab)
        q = np.clip(((R - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
        dd = np.linalg.norm(R - (a + np.outer(q, ab)), axis=1)
        m = dd < d
        d[m] = dd[m]
        t[m] = (acc + q[m] * L) / tot
        acc += L
    return d, t


def paint(T, C):
    B = C['B']
    TAGS = C['TAGS']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.0022, hair_len=7.0, muzzle_at=0.62, muzzle_dark=1.0, iris=0.95,
                                         pupil='round', iris_lift=0, lash=False, orbit=0.5, lid='mammal')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    R = CT._abs_x(T.R)
    # the mantle: a paler collar of longer fur over the nape and shoulders (as on a flying fox)
    man = body & (T.disp > 0.002) & (T.R[:, 2] > -0.01) & (T.R[:, 2] < 0.11) & ~head & (T.lf < 0)
    zone[man & (T.th < 0.75)] = Z['belly']
    tone[man] += CT.quant((fbm(T.R * 160, 2, 5)[man] - 0.5) * 1.2, T.dither[man])
    # a small bare nose pad under the leaf, the lips and muzzle skin dark
    nos = head & (t > 0.94) & (np.abs(T.R[:, 0]) < 0.008)
    zone[nos] = Z['nose']
    muz = head & (t > 0.8) & ~nos
    zone[muz] = Z['skin']
    tone[muz] = CT.quant((vnoise(T.R * 700, 6)[muz] - 0.5) * 0.8, T.dither[muz], 0.3)
    ear = T.tag == TAGS.index('ear')
    zone[ear] = Z['skin']
    # bare ears, the hollow ribbed with fine transverse folds (as a bat's), the backs faintly furred at the root
    er = B.marks['ear']['root']
    hgt = (R - er) @ nrm(np.array([0.38, 1.0, -0.1]))
    rib = (np.sin(hgt / 0.006 * math.pi) > 0.9) & (T.vt > 0.5) & (hgt > 0.01) & (hgt < 0.04)
    tone[ear] = CT.quant((T.vt[ear] > 0.5) * 0.7 - 0.2 - np.clip(hgt[ear] / 0.07, 0, 1) * 0.6 + (vnoise(T.R * 900, 5)[ear] - 0.5) * 0.4, T.dither[ear], 0.3) - rib[ear] * (T.dither[ear] > -0.2)
    leaf = ear & (np.linalg.norm(T.R - B.marks['head']['A'](0.92, 0.02), axis=1) < 0.03)
    # the membranes: dark leathery skin, a fine network of vessels, paler where it thins toward the free edges; the
    # finger spars a darker ridge through it
    misc = T.tag == TAGS.index('misc')
    spar = misc & (T.vt > 0.75)
    mem = misc & ~spar
    zone[misc] = Z['skin']
    F1, F2, _ = worley(R / 0.012, 23)
    vein = np.clip(1 - (F2 - F1) / 0.06, 0, 1)
    dsp = np.full(T.n, np.inf)
    for pts in DIG.values():
        dsp = np.minimum(dsp, _seg_dist(R, pts)[0])
    darm, _ = _seg_dist(R, [SH, EL, WR])
    dbody, _ = _seg_dist(R, ROOT)
    near = np.minimum(np.minimum(dsp, darm), dbody)
    thin = np.clip(near / 0.06, 0, 1)
    tone[mem] = CT.quant(thin[mem] * 1.3 - 0.5 - vein[mem] * 0.9 * (1 - thin[mem] * 0.5) + (fbm(R * 90, 2, 9)[mem] - 0.5) * 0.5, T.dither[mem])
    tone[spar] = -1
    # Avatar-like lights: a row of photophores down both sides of every finger spar and a fine lit thread along the
    # trailing edge between the finger tips; the nose leaf's rim glows faintly (it aims the calls)
    tx = CT.texel_size(T, C)
    pts = []
    for dgt in (3, 4, 5):
        P_, _ = _polyline(DIG[dgt], 12)
        sd = nrm(np.cross(P_[-1] - P_[0], np.array([0, 1.0, 0])))
        for i in range(2, 12):
            for sg in (1, -1):
                pts.append(P_[i] + sd * sg * 0.009)
    CT.glow_marks(T, C, zone, tone, glow, mem, np.array(pts), radius=tx * 1.2, core=5)
    edge = np.full(T.n, np.inf)
    for a, b in ((DIG[3][2], DIG[4][2]), (DIG[4][2], DIG[5][2])):
        mid = (a + b) / 2 + nrm(WR - (a + b) / 2) * 0.045
        edge = np.minimum(edge, _seg_dist(R, [a, mid, b])[0])
    CT.glow_line(T, C, zone, tone, glow, mem & (thin > 0.5), edge - tx * 1.5, width=tx * 1.0, core=4)
    lr = leaf & (T.vt < 0.5)
    glow[lr] = np.maximum(glow[lr], 2)
    # the arm: furred over the humerus, the forearm and wrist bare leathery skin like the membrane it carries
    arm = body & ~head & (R[:, 0] > 0.11)
    zone[arm] = Z['skin']
    tone[arm] = CT.quant(-0.6 + (vnoise(R * 600, 12)[arm] - 0.5) * 0.6 + np.clip((0.15 - R[arm, 0]) / 0.04, 0, 1) * 0.5, T.dither[arm])
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    claw = T.tag == TAGS.index('claw')
    zone[claw] = Z['keratin']
    tone[claw] = 0
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the display: the mantle's fur stands"""
    return N * disp[:, None] * 1.2


# ------------------------------------------------------------------------------------------------ the folded pose
def _arc(a, b):
    """the shortest rotation taking direction a to b, as a 3x3 matrix"""
    a, b = nrm(a), nrm(b)
    v = np.cross(a, b)
    c = float(a @ b)
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1 / (1 + c))


def _turn(a, b, m):
    """the rotation taking a bone along `a` with its sheet in the horizontal plane (spread) to one along `b` with its
    sheet in the flank's plane, the dorsal face out (folded); m mirrors it to the right side"""
    def frame(d, n):
        d = nrm(d)
        n = nrm(n - d * float(n @ d))
        return np.stack([d, n, np.cross(d, n)], axis=1)
    return frame(b * m, np.array([-1.0, 0, 0]) * m) @ frame(a * m, np.array([0, 1.0, 0])).T


def manifest(B, F, K, P):
    import rigging
    fold = {}
    for s in (-1, 1):
        m = np.array([s, 1, 1])
        R0 = _turn(EL - SH, FOLD_EL - SH, m)
        R1 = _turn(WR - EL, FOLD_WR - FOLD_EL, m)
        # the hand follows the forearm; each spar then swings to lie back along it
        q = lambda Rm: [round(float(x), 5) for x in rigging.quat_of(Rm)]  # noqa: E731
        fold['wing%d' % s] = q(R0)
        fold['wingb%d' % s] = q(R0.T @ R1)
        fold['wingc%d' % s] = [0.0, 0.0, 0.0, 1.0]
        for d in (3, 4, 5):
            Rd = _turn(DIG[d][2] - DIG[d][0], FOLD_DIG[d], m)
            fold['wingd%d%d' % (d, s)] = q(R1.T @ Rd)
        fold['wingm%d' % s] = [0.0, 0.0, 0.0, 1.0]
        fold['wingp%d' % s] = [0.0, 0.0, 0.0, 1.0]
    # the finger spars drawn in to about the forearm's length (one bone per spar: the phalanges' closing on the hand),
    # the flank sheet's inner half gathered in
    S = {'wingd3': 0.55, 'wingd4': 0.6, 'wingd5': 0.6, 'wingm': 0.15, 'wingp': 0.25}
    return dict(wingFold=fold, wingFoldScale={b + str(s): k for b, k in S.items() for s in (-1, 1)})
