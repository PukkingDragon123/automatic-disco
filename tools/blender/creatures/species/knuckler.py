"""KNUCKLER (Knuckle Brute): an apex knuckle-walker (2.6 m) that is all shoulders: a gorilla's build pushed further,
forearms thicker than its waist walking it on folded knuckles, short plantigrade hind legs trotting behind. A dark
shag over the hump, nape and upper arms; the arms bare grey hide scored with rust-red warpaint markings that glow when
it is roused; a crest of stiff black quills along the hump that stands on end in display. Heavy brow over
forward-facing amber eyes, small round ears, a deep jaw with carnassials.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('glowAmber', 3), skin=('stone', 2), keratin=('basalt', 1), nose=('basalt', 0), mouth=('flesh', 1), inner=('hide', 2),
                   pad=('basalt', 1), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 0), scar=('hide', 3))
SHAG = 0.09


def build():
    B = Beast('knuckler')
    S = B.S
    tailtip, tailroot = V(0, 0.86, -1.2), V(0, 0.98, -1.08)
    rump, loin, chest = V(0, 1.02, -0.92), V(0, 1.22, -0.5), V(0, 1.48, 0.0)
    nb, poll, nose = V(0, 1.58, 0.36), V(0, 1.6, 0.56), V(0, 1.45, 0.9)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.2, -0.95), V(0, 1.5, -0.4), V(0, 1.85, 0.05), V(0, 1.8, 0.3)], [0.22, 0.27, 0.32, 0.26], k=0.12)   # spine, the hump
    S.ell(V(0, 1.22, -0.35), (0.4, 0.42, 0.55), k=0.15)                     # belly and loins: narrow behind
    S.ell(V(0, 1.42, 0.08), (0.52, 0.52, 0.42), k=0.15)                     # the deep chest
    S.ell(V(0, 1.02, -0.9), (0.34, 0.3, 0.25), k=0.1)                       # pelvis
    B.mass(V(0.3, 1.82, 0.05), V(0.58, 1.45, 0.2), 0.26, 0.3, up=(0, 0, 1), k=0.12, both=True)    # trapezius and deltoid
    B.mass(V(0.3, 1.25, 0.25), V(0.5, 1.15, 0.3), 0.2, 0.2, up=(0, 0, 1), k=0.1, both=True)       # pectorals
    B.mass(V(0.25, 1.1, -0.95), V(0.36, 0.75, -0.75), 0.17, 0.2, up=(0, 0, 1), k=0.1, both=True)  # haunches
    S.chain([V(0, 1.62, 0.2), V(0, 1.6, 0.42), V(0, 1.52, 0.56)], [0.3, 0.24, 0.19], k=0.08)       # short bull neck
    S.chain([tailroot, tailtip], [0.08, 0.04], k=0.05)
    skull(B, poll, nose,
          cranium=dict(w=0.17, h=0.15, l=0.17, at=0.25, u=0.05),
          muzzle=dict(w0=0.15, h0=0.15, w1=0.12, h1=0.11, at0=0.45, u0=-0.01, u1=-0.03),
          jaw=dict(drop=0.17, w=0.13, r0=0.055, r1=0.045, angle_at=0.25, chin_at=0.93, chin_drop=0.75),
          eye=dict(at=0.42, up=0.06, out=0.09, r=0.024, fwd=0.72, pupil='round', canthus=35, upper=30, lower=26, open=0.9, seat=0.3),
          ear=dict(at=0.16, up=0.09, out=0.135),
          nose_pad=dict(at=0.93, u=0.0, w=0.085, h=0.06, l=0.05),
          brow=1.4, cheek=1.0, k=0.03)
    # the sagittal crest of a biter
    hd = B.marks['head']
    S.ell(hd['A'](0.15, 0.17), (0.03, 0.06, 0.14), k=0.04)
    B.marks['mouth'] = hd['A'](0.85, -0.09)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.2, -0.55)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.56, 1.45, 0.2), V(0.64, 0.86, 0.02), V(0.6, 0.22, 0.28), V(0.6, 0.09, 0.33), V(0.6, 0.0, 0.42)],
                [0.25, 0.21, 0.15, 0.12, 0.11], 'paw', emerge=0.68, end=V(0.6, 0.1, 0.34))
    hind = Limb('hind', [V(0.3, 1.0, -0.92), V(0.4, 0.6, -0.68), V(0.36, 0.15, -0.95), V(0.36, 0.04, -0.85), V(0.36, 0.0, -0.68)],
                [0.2, 0.14, 0.095, 0.08, 0.07], 'paw', emerge=0.72, end=V(0.36, 0.05, -0.86))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        # forearm: the great flexor mass, wider than the upper arm
        S.ell_ab(V(0.64 * s, 0.82, 0.04), V(0.6 * s, 0.32, 0.25), 0.2, 0.22, up=(0, 0, 1), k=0.08, group=g)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """the shag: long over the hump, the nape and the upper arms, short on the loins and haunches"""
    T = F.T
    d = np.zeros(T.n)
    F1, _, _ = worley(P / 0.18, 5)
    lump = 0.75 + 0.5 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if RINGS['WA'] <= r < RINGS['PO'] + 2:
                w = 1.0 if r >= RINGS['FS0'] - 2 else 0.5
                d[v] = SHAG * w * max(0.0, 1 - th / 0.75)
            elif RINGS['TR'] <= r < RINGS['WA']:
                d[v] = SHAG * 0.3 * max(0.0, 1 - th / 0.7)
        elif kind == 'limb':
            key = role[1][0]
            if key not in B.limbs:
                continue
            f = F.info['limb_path'][key][2][role[2] - 1]
            if key == 'f':
                d[v] = SHAG * 0.9 * max(0.0, 1 - f / 0.33)
            else:
                d[v] = SHAG * 0.3 * max(0.0, 1 - f / 0.5)
    return d * lump


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    # the crest: stiff quills down the hump from the nape to the loins, longest over the withers
    cells = []
    for r in range(RINGS['WA'] - 1, RINGS['PO'] + 1):
        c = RINGS['FS1'] - 1
        sc = float(np.clip(1.15 - abs(r - c) / 9.0, 0.35, 1.15))
        for k in (0, 1, -1, 2, -2):
            cells.append((r, k, sc * (1.0 - 0.15 * abs(k))))
    V_, Fc, Wo, vt, fl = PT.quills(P, N, T, W, cells, length=0.34, width=0.045, lie=0.82, thick=0.3, curve=0.3, erect=0.85)
    q = PT.Part('crest', V_, Fc, None, 'hair', 'back', weights=Wo, dens=1.0)
    q.vtag = vt
    q.flare = fl
    out.append(q)
    root = B.marks['ear']['root']
    od = nrm(np.array([0.8, 0.7, -0.4]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.5, 0.2, 1.0]), 0.075, 0.08, 0.012, cup=0.5, curl=0.2, tip=0.9, n=6, m=10)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    # fore: the hand folded onto its knuckles (short thick fingers, nails up); hind: a plantigrade sole
    lb = B.limbs['f']
    V_, Fc, tags = PT.paw(lb, 1, toes=4, toe_len=0.07, toe_r=0.042, claw=0.04, spread=0.35, claw_curve=0.4)
    p = PT.Part('footfl', V_, Fc, 'foot01', 'foot', 'fore')
    p.vtag = tags
    out += [p, p.mirrored('footfr')]
    lb = B.limbs['h']
    V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.06, toe_r=0.028, claw=0.035, spread=0.6, claw_curve=0.3)
    p = PT.Part('foothl', V_, Fc, 'foot11', 'foot', 'hind')
    p.vtag = tags
    out += [p, p.mirrored('foothr')]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, staple=0.12, hair=0.008, hair_len=7.0, muzzle_at=0.45, muzzle_dark=0.0, iris=0.88,
                                         pupil='round', iris_lift=1, lash=False, orbit=1, shag=0.016, lid='mammal')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    # the bare face: a dark leathery mask, deep folds over the nose
    face = head & (t > 0.42) & (zone != Z['mouth']) & (zone != Z['rim']) & ~M_['eye']
    wr = vnoise(T.R * np.array([40, 160, 40]), 5)
    zone[face] = Z['skin']
    tone[face] = CT.quant((wr[face] - 0.5) * 2.4 - 0.3, T.dither[face])
    nos = head & (t > 0.94) & (u > -0.05)
    zone[nos] = Z['nose']
    # the arms: bare grey hide below the shag, with warpaint (rust bands that glow when roused)
    arm = body & (T.lf > 0.36) & (T.reg == 7)
    zone[arm] = Z['skin']
    tone[arm] = CT.quant((vnoise(T.R * np.array([60, 200, 60]), 7)[arm] - 0.5) * 1.8, T.dither[arm])
    # a fork of chevrons down the front of each forearm (the lineage's accent), broken by scars
    q = T.R.copy()
    q[:, 0] = np.abs(q[:, 0])
    sv = np.sin(q[:, 1] * 22 + np.abs(q[:, 0] - 0.6) * 30)
    front = T.N[:, 2] > 0.15
    paint_m = arm & (sv > 0.84) & front
    zone[paint_m] = Z['accent']
    tone[paint_m] = 1
    # the chevrons' cores glow when it is roused, soft at their edges
    glow[paint_m & (sv > 0.965)] = 5
    glow[paint_m & (sv <= 0.965) & (sv > 0.9)] = 2
    hind = body & (T.lf > 0.5) & (T.reg == 9)
    zone[hind] = Z['skin']
    tone[hind] = CT.quant((vnoise(T.R * 60, 9)[hind] - 0.5) * 1.5 - 0.5, T.dither[hind])
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # the crest: black quills banded pale at the tips
    cr = T.tag == C['TAGS'].index('hair')
    zone[cr] = Z['pattern']
    tone[cr] = CT.quant((vnoise(T.R * 300, 3)[cr] - 0.5) * 1.2 - 0.5, T.dither[cr])
    tipm = cr & (T.vt > 0.8)
    zone[tipm] = Z['belly']
    tone[tipm] = 1
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return N * disp[:, None] * 0.6
