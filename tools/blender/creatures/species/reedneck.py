"""REEDNECK: an ambusher that is mostly neck. A squat, warty, mud-coloured body (1.3 m) lies hidden in the marsh on
four short sprawling legs; from it a single slender neck stands straight up nearly two metres like a reed, ringed
with darker nodes and streaked lengthwise like a stem, topped by a small flat head with a wide mouth and forward
ochre eyes, fringed with green leaf-frills. Birds land on it. At night the frills' tips glow faintly like the lights
of insects; in display the leaves stand out round the head like a flower opening.
"""
import math
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('amethyst', 5), skin=('olive', 2), keratin=('basalt', 1), nose=('olive', 1), mouth=('flesh', 1), inner=('flesh', 2),
                   pad=('olive', 1), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))
NECK = [V(0, 0.4, 0.3), V(0, 0.95, 0.38), V(0, 1.5, 0.42), V(0, 1.84, 0.45)]
WART = 0.008
# the leaf-frills: (where: 'head' at, up, out | 'neck' height), length, width, direction (out, up, back)
LEAVES = [('head', 0.25, -0.035, 0.05, 0.12, 0.09, (1.0, -0.5, -0.3)), ('head', 0.1, -0.02, 0.055, 0.15, 0.1, (1.0, -0.15, -0.7)),
          ('head', 0.03, 0.03, 0.04, 0.14, 0.09, (0.6, 0.55, -0.8)), ('head', 0.16, 0.04, 0.025, 0.1, 0.07, (0.4, 1.0, -0.4)),
          ('neck', 1.66, 0, 0, 0.17, 0.11, (1.0, 0.05, -0.55)), ('neck', 1.5, 0, 0, 0.15, 0.1, (0.9, -0.35, 0.4)),
          ('neck', 1.34, 0, 0, 0.12, 0.08, (1.0, -0.1, -0.4))]


def build():
    B = Beast('reedneck')
    S = B.S
    tailtip, tailroot = V(0, 0.12, -0.8), V(0, 0.26, -0.5)
    rump, loin, chest = V(0, 0.3, -0.38), V(0, 0.36, -0.06), V(0, 0.35, 0.2)
    nb, poll, nose = V(0, 0.42, 0.32), V(0, 1.88, 0.46), V(0, 1.8, 0.74)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, NECK[1], NECK[2], poll, lerp(poll, nose, 0.5), nose]
    S.ell(V(0, 0.29, -0.06), (0.33, 0.19, 0.42), k=0.08)                                             # the squat body
    S.chain([V(0, 0.38, -0.36), V(0, 0.42, -0.06), V(0, 0.41, 0.2)], [0.11, 0.12, 0.11], k=0.06)    # the low back
    S.ell(V(0, 0.36, 0.22), (0.24, 0.17, 0.16), k=0.06)                                              # the shoulders, where the neck rises
    S.chain(NECK, [0.11, 0.055, 0.047, 0.042], k=0.05)                                               # the reed
    S.chain([tailroot, V(0, 0.2, -0.65), tailtip], [0.09, 0.055, 0.02], k=0.03)
    B.mass(V(0.2, 0.34, 0.2), V(0.28, 0.26, 0.2), 0.08, 0.08, up=(0, 0, 1), k=0.04, both=True)
    B.mass(V(0.19, 0.33, -0.36), V(0.27, 0.25, -0.36), 0.085, 0.085, up=(0, 0, 1), k=0.04, both=True)
    skull(B, poll, nose,
          cranium=dict(w=0.06, h=0.045, l=0.07, at=0.22, u=0.008),
          muzzle=dict(w0=0.065, h0=0.04, w1=0.04, h1=0.022, at0=0.4, u0=-0.004, u1=-0.006),
          jaw=dict(drop=0.045, w=0.065, r0=0.018, r1=0.014, angle_at=0.12, chin_at=0.95, chin_drop=0.4),
          eye=dict(at=0.36, up=0.024, out=0.046, r=0.012, fwd=0.35, pupil='round', canthus=25, upper=36, lower=32, open=0.82),
          nose_pad=dict(at=0.97, u=-0.003, w=0.03, h=0.015, l=0.015),
          brow=0.8, cheek=0.5, k=0.015)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.92, -0.03)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.4, -0.1)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.2, 0.3, 0.2), V(0.34, 0.22, 0.17), V(0.37, 0.06, 0.25), V(0.38, 0.02, 0.28), V(0.39, 0.0, 0.33)],
                [0.07, 0.05, 0.035, 0.026, 0.022], 'paw', emerge=0.6, end=V(0.38, 0.021, 0.29))
    hind = Limb('hind', [V(0.19, 0.3, -0.36), V(0.34, 0.22, -0.3), V(0.37, 0.06, -0.4), V(0.38, 0.02, -0.36), V(0.4, 0.0, -0.31)],
                [0.075, 0.053, 0.037, 0.027, 0.023], 'paw', emerge=0.6, end=V(0.38, 0.021, -0.35))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """mud warts over the body and the legs' tops; the neck smooth like a stem"""
    T = F.T
    F1, F2, _ = worley(P / 0.03, 41)
    bump = np.clip(1 - F1 / 0.45, 0, 1) ** 1.4
    d = np.zeros(T.n)
    for v, role in enumerate(T.roles):
        if role[0] in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if r <= RINGS['NB'] and th < 0.72:
                d[v] = WART * (1.25 - th)
        elif role[0] == 'limb':
            d[v] = WART * 0.5
    return d * bump


def _leaf(root, od, face, L, W):
    """a leaf-frill: a thin pointed leaf of skin with a midrib; returns V, F, vt (0 root .. 1 tip) and the display
    delta (the leaf lifted and turned out like a petal)"""
    n, m = 6, 8
    V_, F_, _ = PT.ear_leaf(root, od, face, L, W, 0.004, cup=0.25, curl=0.3, tip=0.1, n=n, m=m)
    od2 = nrm(od * 0.6 + nrm(od - face * 0.4) * 0.4 + np.array([0, 0.5, 0]))
    V2, _, _ = PT.ear_leaf(root, od2, face, L * 1.1, W * 1.15, 0.004, cup=0.1, curl=0.05, tip=0.1, n=n, m=m)
    vt = np.array([i / (n - 1) for i in range(n) for _ in range(m)] + [0.0, 1.0])
    return V_, F_, vt, V2 - V_


def parts(B, F, K):
    out = []
    hd = B.marks['head']
    for i, (where, a, u, x, L, W, dd) in enumerate(LEAVES):
        if where == 'head':
            root = hd['A'](a, u, x)
            bone, reg = 'head', 'head'
        else:
            q = (a - NECK[1][1]) / (NECK[3][1] - NECK[1][1])
            c = lerp(NECK[1], NECK[3], q)
            root = c + np.array([0.04, 0, 0])
            bone, reg = 'neck1', 'head'
        od = nrm(np.array(dd, dtype=np.float64))
        face = nrm(np.cross(od, np.array([0, 0, 1.0])) if abs(od[2]) < 0.9 else np.array([0, 1.0, 0]))
        if face[1] < 0:
            face = -face
        V_, Fc, vt, fl = _leaf(root, od, face, L, W)
        p = PT.Part('leaf%dl' % i, V_, Fc, bone, 'hair', reg, dens=1.4)
        p.vtag = vt
        p.flare = fl
        out += [p, p.mirrored('leaf%dr' % i)]
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=4 if key == 'f' else 5, toe_len=0.04, toe_r=0.01, claw=0.018, spread=0.9, heel=False, claw_curve=0.5, webs=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.9, muzzle_dark=0.0, iris=0.92,
                                         pupil='round', iris_lift=1, lash=False, orbit=0.6, lid='amphibian')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    y = T.R[:, 1]
    neck = skin & ~head & (y > 0.55)
    trunk = skin & ~head & ~neck
    # the body: mud warts, their crowns paler, mottled with moss
    gran = vnoise(T.R / 0.003, 3)
    F1, F2, cid = worley(T.R / 0.03, 41)
    crown = (F1 < 0.3) & (T.disp > WART * 0.2)
    mot = fbm(T.R / 0.09, 3, 17)
    tone[trunk] = CT.quant((gran[trunk] - 0.5) * 1.2 + crown[trunk] * 0.9 + (mot[trunk] - 0.5) * 1.0, T.dither[trunk])
    ms = trunk & (mot > 0.58) & (T.th < 0.6)
    zone[ms] = Z['pattern']
    bel = trunk & (T.th > 0.66)
    zone[bel] = Z['belly']
    # the reed: lengthwise streaks of straw and olive, a dark node ring every so often, the nodes' edges pale
    streak = vnoise(np.c_[T.R[:, 0] * 900, T.R[:, 1] * 6, T.R[:, 2] * 900], 23)
    tone[neck] = CT.quant((streak[neck] - 0.5) * 2.0 + np.clip(T.N[neck, 0] * np.sign(T.R[neck, 0]), 0, 1) * 0.5, T.dither[neck])
    zone[neck & (streak > 0.62)] = Z['belly']
    ph = (y - 0.55) / 0.27
    node = neck & (np.abs(ph - np.round(ph)) * 0.27 < 0.007)
    tone[node] -= 2
    tone[neck & (np.abs(ph - np.round(ph) - 0.04) < 0.02)] += 1
    # the head: olive above, a dark band through the eye, a pale lip
    lip = skin & head & (np.abs(u + 0.026) < 0.005) & (t > 0.1)
    zone[lip] = Z['dark']
    band = skin & head & (np.abs(u - 0.028) < 0.007) & (t < 0.6) & (x > 0.02)
    zone[band] = Z['pattern']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # the leaf-frills: green leaves with a pale midrib and veins, their tips glowing at night
    lf = T.tag == C['TAGS'].index('hair')
    zone[lf] = Z['accent']
    vein = vnoise(T.R * 400, 31)
    tone[lf] = CT.quant((vein[lf] - 0.5) * 1.2 + (T.vt[lf] - 0.5) * 1.2, T.dither[lf])
    tip = lf & (T.vt > 0.7)
    tone[tip] = 2
    glow[tip] = np.clip(np.round(3 + (T.vt[tip] - 0.7) / 0.3 * 4), 3, 7).astype(int)
    # the frond's blade lights too, faintly near its base: in display the crown of leaves glows as one lantern
    blade = lf & (T.vt > 0.3) & (T.vt <= 0.7)
    glow[blade] = np.where(T.vt[blade] > 0.5, 3, 2)
    # a photophore on the front of every node of the reed (a ladder of lights up the neck at night)
    nodes = []
    for k in range(1, 8):
        yy = 0.55 + 0.27 * k
        if yy > float(T.R[neck, 1].max()) - 0.03:
            break
        nodes.append(np.array([0.0, yy, 10.0]))
    if nodes:
        frontm = neck & (T.N[:, 2] > 0.5)
        # snap each node's height onto the reed's front
        pts = []
        for nd in nodes:
            cand = frontm & (np.abs(T.R[:, 1] - nd[1]) < 0.01)
            if cand.any():
                i = np.nonzero(cand)[0][np.argmax(T.R[cand, 2])]
                pts.append(CT._abs_x(T.R[i]))
        if pts:
            CT.glow_marks(T, C, zone, tone, glow, neck, pts, radius=0.006)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the throat fills under the jaw"""
    hd = B.marks['head']
    c = hd['A'](0.4, -0.045)
    w = np.clip(1 - np.linalg.norm((P - c) / np.array([0.06, 0.04, 0.09]), axis=1), 0, 1)
    return N * (w * 0.015)[:, None]
