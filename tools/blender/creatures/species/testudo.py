"""TESTUDO (wild base): the realistic body of the procedural tortoises (src/life/anatomy/real/wild.ts): a giant
tortoise, 1.3 m of high-domed carapace on four columnar elephantine legs, the front of each foreleg armoured in big
overlapping scales, a long wrinkled neck reaching out from under the shell's front, a blunt head with a horny beak and
small dark eyes, a short thick tail.

The carapace is horn scutes over bone, each scute a raised plate ringed with growth lines round its areola, the seams
between them dark, the marginal scutes along the rim; the star of the radiated tortoises fans out from every areola in
the design's accent. The skin is the design's colours in beaded scales, the beak keratin. At night each scute's
areola holds a light, so the shell is a constellation; a lit thread runs along the rim.
"""
import math
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
import wildlib as WL
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from topo import REGION_IDS as RID
from sdf import nrm
from species import cervid as CV
from species import varanid as VR

ZONE_COLORS = dict(skin=('olive', 2), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 2), inner=('flesh', 2),
                   pad=('basalt', 1), rim=('olive', 2), sclera=('olive', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('soil', 3), scar=('hide', 3))
PROOF = dict(base=('olive', 3), belly=('straw', 3), pattern=('soil', 1), accent=('ochre', 5), eye=('fur', 1))
SHADE = dict(counter=0.5, legs=0.4, tail=0.3, ao=1.6, ears=0.0)
SHELL = dict(r0=RINGS['HS0'] - 2, r1=RINGS['FS1'] + 2, k=10)


def build():
    B = Beast('testudo')
    S = B.S
    tailtip, tailroot = V(0, 0.2, -0.86), V(0, 0.32, -0.66)
    rump, loin, chest = V(0, 0.44, -0.55), V(0, 0.56, -0.12), V(0, 0.52, 0.3)
    nb, poll, nose = V(0, 0.42, 0.62), V(0, 0.54, 0.9), V(0, 0.48, 1.08)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, V(0, 0.46, 0.76), poll, lerp(poll, nose, 0.5), nose]
    S.ell(V(0, 0.5, -0.12), (0.52, 0.34, 0.66), k=0.12)                                              # the dome
    S.chain([V(0, 0.72, -0.48), V(0, 0.8, -0.1), V(0, 0.72, 0.28)], [0.14, 0.16, 0.13], k=0.22)        # its crown
    S.ell(V(0, 0.3, -0.12), (0.46, 0.14, 0.56), k=0.1)                                               # the plastron, flat
    S.chain([V(0, 0.44, 0.5), V(0, 0.46, 0.74), V(0, 0.53, 0.88)], [0.1, 0.075, 0.064], k=0.05)       # the neck
    S.chain([tailroot, tailtip], [0.06, 0.022], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.064, h=0.056, l=0.066, at=0.3, u=0.008),
          muzzle=dict(w0=0.046, h0=0.046, w1=0.032, h1=0.034, at0=0.52, u0=0.0, u1=-0.006),
          jaw=dict(drop=0.03, w=0.044, r0=0.016, r1=0.013, angle_at=0.2, chin_at=0.95, chin_drop=0.45),
          eye=dict(at=0.5, up=0.022, out=0.042, r=0.0105, fwd=0.35, pupil='round', canthus=25, upper=30, lower=34, open=0.85, seat=0.45),
          nose_pad=dict(at=0.95, u=0.008, w=0.01, h=0.008, l=0.006),
          brow=0.45, cheek=0.3, k=0.015)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.9, -0.025)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.84, -0.12)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.34, 0.34, 0.36), V(0.42, 0.26, 0.4), V(0.4, 0.1, 0.44), V(0.4, 0.035, 0.46), V(0.4, 0.0, 0.52)],
                [0.1, 0.088, 0.078, 0.076, 0.076], 'pillar', emerge=0.5, end=V(0.4, 0.04, 0.46))
    hind = Limb('hind', [V(0.32, 0.32, -0.5), V(0.38, 0.26, -0.56), V(0.37, 0.1, -0.58), V(0.37, 0.035, -0.57), V(0.37, 0.0, -0.52)],
                [0.11, 0.096, 0.086, 0.084, 0.082], 'pillar', emerge=0.5, end=V(0.37, 0.04, -0.57))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _shell_weights(V_, K):
    zh = K.pos[K.names.index('hips')][2]
    zc = K.pos[K.names.index('chest')][2]
    W = []
    for p in V_:
        t = float(np.clip((p[2] - zh) / max(zc - zh, 1e-3), 0, 1))
        W.append({'hips': 1 - t, 'chest': t} if 0 < t < 1 else ({'hips': 1.0} if t <= 0 else {'chest': 1.0}))
    return W


def parts(B, F, K):
    out = []
    P, N, T = F.info['Pc'], F.info['Nc'], F.T
    # the carapace: one domed plate of scutes over the hide, its rim flaring out and down over the legs
    V_, Fc, vt, fl = PT.bands(P, N, T, [(SHELL['r0'], SHELL['r1'])], SHELL['k'], 0.045, lift=0.0, rim=0.07, flare_up=0.0)
    Fc = PT.orient_out(B.S, V_, Fc)
    sh = PT.Part('shell', V_, Fc, None, 'shell', 'back', weights=_shell_weights(V_, K), dens=1.0)
    sh.vtag = vt
    out.append(sh)
    for i, key in enumerate(('f', 'h')):
        lb = B.limbs[key]
        V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.022, toe_r=0.02, claw=0.03, spread=0.75, claw_curve=0.25)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = VR.scaly_paint(T, C, cell=0.012, belly_scutes=0.0)
    head, t, u = M_['head'], M_['t'], M_['u']
    # the skin: wrinkled into folds on the neck and the legs' joints; big scales down the forelegs' fronts
    wr = skin & ~head & (T.reg == RID['neck'])
    fold = np.sin(T.R[:, 2] / 0.012 + fbm(T.R * 30, 2, 4) * 6) > 0.55
    tone[wr & fold] -= 1
    fl = skin & (T.reg == RID['fore']) & (T.R[:, 2] > 0.4)
    F1, F2, cid = worley(T.R / 0.03, 41)
    tone[fl] = CT.quant((cid[fl] - 0.5) * 0.6 + 0.5 - (np.clip(F2 - F1, 0, 1)[fl] < 0.12) * 1.6, T.dither[fl])
    # the beak: keratin over the jaws' front
    bk = skin & head & (t > 0.78) & (np.abs(T.th - 0.5) < 0.3)
    zone[bk] = Z['keratin']
    tone[bk] = CT.quant((vnoise(T.R / 0.004, 3)[bk] - 0.5) * 1.0 + 0.5, T.dither[bk])
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    # the carapace's scutes, laid out as on every tortoise: five vertebrals down the midline, four costals each side,
    # eleven marginals round the rim; each a raised plate ringed with growth lines round its areola, dark seams between
    sh = T.tag == C['TAGS'].index('shell')
    R = T.R
    if sh.any():
        zc = float(np.mean(R[sh, 2]))
        lz = float(np.ptp(R[sh, 2])) / 2
        y0 = float(np.min(R[sh, 1])) + 0.05
        uu = (R[:, 2] - zc) / lz
        phi = np.arctan2(np.abs(R[:, 0]), R[:, 1] - y0)
        warp = (fbm(R * 6.0, 2, 9) - 0.5) * 0.06
        row = np.where(phi + warp < 0.38, 0, np.where(phi + warp < 1.0, 1, 2))
        n_ = np.array([5, 4, 11])[row]
        a0 = np.array([0.0, 0.38, 1.0])[row]
        a1 = np.array([0.38, 1.0, 1.6])[row]
        cu = (uu + 1) / 2 * n_ + warp * 3
        ci = np.clip(np.floor(cu), 0, n_ - 1)
        fu = cu - ci - 0.5                                     # -0.5 .. 0.5 across the scute along the body
        fp = (phi - a0) / (a1 - a0) - 0.5                       # across it round the dome
        # the areola sits toward the scute's top edge on the costals and the marginals (they grow down and out)
        fp_c = fp + np.where(row == 0, 0.0, 0.18)
        d = np.sqrt((fu * 1.0) ** 2 + (fp_c * 1.0) ** 2)
        seam = (np.abs(fu) > 0.45) | (np.abs(fp) > 0.45)
        rings_ = np.sin(d * 52.0) > 0.4
        zone[sh] = Z['horn']
        tone[sh] = CT.quant(0.9 - d[sh] * 2.0 - rings_[sh] * 0.6 + (vnoise(R * 200, 3)[sh] - 0.5) * 0.5, T.dither[sh], 0.35)
        areola = sh & (d < 0.12) & ~seam
        ang = np.arctan2(fp_c, fu)
        ray = sh & (d >= 0.12) & (np.cos(ang * 6.0) > 0.93 - 0.1 * d) & ~seam
        zone[areola | ray] = Z['accent']
        tone[areola] = 0
        tone[ray] = CT.quant(0.4 - d[ray], T.dither[ray])
        zone[sh & seam] = Z['dark']
        tone[sh & seam] = 0
        under = sh & (T.vt > 0.5)
        zone[under] = Z['horn']
        tone[under] = -2
        # at night: a light in every areola, a lit thread along the rim
        glow[areola] = np.where(d[areola] < 0.07, 5, 2)
        rimg = sh & (row == 2) & (np.abs(fp + 0.5) < 0.06) & ~seam
        glow[rimg] = np.maximum(glow[rimg], 3)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the neck stretches up and out and the head rises"""
    return np.zeros_like(P)
