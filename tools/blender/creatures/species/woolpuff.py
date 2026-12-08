"""WOOLPUFF: a scree-dwelling lagomorph (pika, chinchilla) in a dense fleece: a round body on short padded legs, a
short-faced head with big dark lateral eyes and a Y-shaped nose, and two broad round ear fans with veined, faintly
luminous inner faces (they flare wide and glow when it listens or courts).
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise
from topo import M, RINGS
from species import cervid as CV
from sdf import nrm

ZONE_COLORS = dict(glow=('amethyst', 5), skin=('hide', 3), keratin=('bone', 3), nose=('hide', 2), mouth=('flesh', 2), inner=('hide', 4),
                   pad=('hide', 2), rim=('basalt', 1), sclera=('hide', 3), pupil=('ink', 0), dark=('basalt', 1), teeth=('bone', 5))
FLEECE = 0.028


def build():
    B = Beast('woolpuff')
    S = B.S
    tailtip, tailroot = V(0, 0.165, -0.215), V(0, 0.19, -0.185)
    rump, loin, chest = V(0, 0.185, -0.13), V(0, 0.185, -0.04), V(0, 0.18, 0.045)
    nb, poll, nose = V(0, 0.2, 0.1), V(0, 0.235, 0.13), V(0, 0.205, 0.225)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, V(0, 0.222, 0.118), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 0.24, -0.15), V(0, 0.255, -0.05), V(0, 0.245, 0.05)], [0.03, 0.03, 0.03], k=0.03)
    S.ell(V(0, 0.18, 0.03), (0.07, 0.075, 0.085), k=0.04)           # ribcage
    S.ell(V(0, 0.175, -0.075), (0.078, 0.08, 0.085), k=0.04)        # abdomen: round
    S.ell(V(0, 0.19, -0.14), (0.065, 0.062, 0.06), k=0.035)         # pelvis
    B.mass(V(0.04, 0.19, -0.15), V(0.055, 0.12, -0.09), 0.03, 0.04, up=(0, 0, 1), k=0.025, both=True)   # haunch
    B.mass(V(0.04, 0.23, 0.05), V(0.05, 0.15, 0.075), 0.022, 0.03, up=(0, 0, 1), k=0.025, both=True)    # shoulder
    S.chain([V(0, 0.18, 0.08), V(0, 0.215, 0.115), V(0, 0.235, 0.13)], [0.05, 0.042, 0.04], k=0.03)  # short thick neck
    S.chain([tailroot, tailtip], [0.018, 0.012], k=0.015)
    skull(B, poll, nose,
          cranium=dict(w=0.033, h=0.032, l=0.036, at=0.3, u=0.006),
          muzzle=dict(w0=0.028, h0=0.026, w1=0.016, h1=0.016, at0=0.5, u0=-0.002, u1=-0.006),
          jaw=dict(drop=0.026, w=0.022, r0=0.009, r1=0.007, angle_at=0.3, chin_at=0.9, chin_drop=0.6),
          eye=dict(at=0.44, up=0.012, out=0.026, r=0.0095, fwd=0.1, pupil='round', canthus=55, upper=40, lower=32),
          ear=dict(at=0.2, up=0.03, out=0.022),
          nose_pad=dict(at=0.96, u=-0.002, w=0.012, h=0.01, l=0.008),
          brow=0.2, cheek=0.9, k=0.01)
    B.marks['mouth'] = B.marks['head']['A'](0.86, -0.014)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.18, -0.06)
    B.marks['pivots'] = [dict(at=V(0, 0.29, 0.08), near=nb, win=0.03), dict(at=V(0, 0.2, 0.125), near=poll, win=0.02)]
    fore = Limb('fore', [V(0.05, 0.15, 0.07), V(0.055, 0.095, 0.05), V(0.05, 0.04, 0.065), V(0.05, 0.014, 0.078), V(0.05, 0.004, 0.1)],
                [0.022, 0.016, 0.011, 0.01, 0.009], 'paw', emerge=0.75, end=V(0.05, 0.016, 0.08))
    hind = Limb('hind', [V(0.05, 0.16, -0.13), V(0.06, 0.1, -0.075), V(0.055, 0.035, -0.125), V(0.055, 0.012, -0.085), V(0.055, 0.004, -0.06)],
                [0.03, 0.02, 0.012, 0.01, 0.009], 'paw', emerge=0.8, end=V(0.055, 0.014, -0.088))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    T = F.T
    d = np.zeros(T.n)
    F1, _, _ = worley(P / 0.03, 5)
    lump = 0.8 + 0.45 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if r < RINGS['PO']:
                w = 1.0 if r < RINGS['NB'] else 0.9
                d[v] = FLEECE * w * (1 - 0.3 * max(0.0, th - 0.75) / 0.25)
            elif r <= RINGS['EY0'] - 1:
                d[v] = FLEECE * 0.45 * (1 - (r - RINGS['PO']) / 4)    # a fluffy cap behind the eyes
        elif kind == 'limb':
            key = role[1][0]
            if key not in B.limbs:
                continue
            f = F.info['limb_path'][key][2][role[2] - 1]
            d[v] = FLEECE * 0.8 * max(0.0, 1 - f / 0.7)
        elif kind == 'tailtip':
            d[v] = FLEECE
    return d * lump


def parts(B, F, K):
    out = []
    root = B.marks['ear']['root']
    # round ear fans: broad, short, the hollow turned forward and out
    od = nrm(np.array([0.55, 1.0, -0.25]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.7, 0.2, 1.0]), 0.075, 0.095, 0.004, cup=0.45, curl=0.0, tip=0.85, n=8, m=12, twist=0.1)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    # display: the fans swing out and open wider
    t = np.clip(((V_ - root) @ od) / 0.075, 0, 1)
    ear.flare = np.outer(t, np.array([0.03, -0.01, 0.015]))
    out += [ear, ear.mirrored('earr')]
    out[-1].flare = ear.flare * np.array([-1, 1, 1])
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=4, toe_len=0.016, toe_r=0.0045, claw=0.004)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, fleece_cell=0.007, staple=0.02, hair=0.003, muzzle_at=0.7, muzzle_dark=0.5,
                                         iris=0.92, pupil='round', iris_lift=0, lash=True, orbit=0.6, lid='mammal')
    body, head, t, u, x, e, hd = M_['body'], M_['head'], M_['t'], M_['u'], M_['x'], M_['e'], M_['hd']
    # a pale ring round each eye (pikas, chinchillas), the Y-shaped nose and split lip
    for s in (1, -1):
        c = e['c'] * np.array([s, 1, 1])
        dist = np.linalg.norm(T.R - c, axis=1)
        ring = body & (dist > e['r'] * 1.25) & (dist < e['r'] * 1.75)
        zone[ring] = Z['belly']
    # the nose: a small bare pad with comma nostrils, the split lip under it
    nose = head & (t > 0.93) & (x < 0.007) & (u > -0.001)
    zone[nose] = Z['nose']
    nos = head & (t > 0.92) & (np.abs(x - 0.0045) < 0.0014) & (u > -0.002) & (u < 0.004)
    zone[nos] = Z['dark']
    zone[head & (t > 0.9) & (x < 0.0012) & (u < 0.0)] = Z['dark']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    # the ear fans' inner faces: fine radiating veins that glow
    ear = M_['ear']
    inner = ear & (T.vt > 0.5)
    root = B.marks['ear']['root']
    q = T.R - root * np.array([np.sign(T.R[:, 0]).clip(-1, 1).mean() * 0 + 1, 1, 1])
    q = T.R.copy()
    q[:, 0] = np.abs(q[:, 0])
    d = q - root
    ang = np.arctan2(d[:, 1], d[:, 2])
    vein = inner & (np.abs(np.sin(ang * 9 + np.linalg.norm(d, axis=1) * 40)) < 0.22)
    zone[inner] = Z['inner']
    tone[inner] = CT.quant((vnoise(T.R * 600, 2)[inner] - 0.5) * 1.2, T.dither[inner])
    zone[vein] = Z['accent']
    tone[vein] = 1
    glow[vein] = 3
    glow[vein & (np.abs(np.sin(ang * 9 + np.linalg.norm(d, axis=1) * 40)) < 0.08)] = 5
    # at night two rows of violet lights wink through the fleece along each flank, the upper row the brighter
    sNB, sTR = CV.station(C, RINGS['NB']), CV.station(C, RINGS['TR'])
    side = body & ~head & (T.lf < 0)
    for th, n, core in ((0.42, 13, 7), (0.54, 11, 5)):
        pts = CT.row_points(T, side, sTR + 0.05, sNB + 0.01, th, n, th + 0.02)
        CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=0.004, core=core)
    # a rim of dark fur round each fan
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return N * disp[:, None] * 0.55
