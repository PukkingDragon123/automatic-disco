"""URSID (wild base): the realistic body of the procedural bears (src/life/anatomy/real/wild.ts): a brown bear's frame,
2.2 m long and 1.15 m at the shoulder hump: a massive barrel on four pillar legs, the hump of digging muscle over the
shoulders, the croup a little lower, a short thick neck, a broad head with a dished face, a long muzzle and a broad
black nose, small deep eyes, small round furred ears. It walks plantigrade, the whole sole down, on broad paws with
five toes, the foreclaws long and pale for digging. A shaggy coat, longest over the hump, the cheeks and the flanks.

The coat is the design's colours: countershading reversed as on real bears (the legs and belly darker), the muzzle
paler, a pale crescent across the chest (the moon bear's), whose rim glows at night.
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

ZONE_COLORS = dict(skin=('basalt', 1), keratin=('bone', 3), nose=('basalt', 0), mouth=('flesh', 1), inner=('fur', 1),
                   pad=('basalt', 1), rim=('basalt', 0), sclera=('fur', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('soil', 3), scar=('hide', 3))
PROOF = dict(base=('fur', 2), belly=('fur', 4), pattern=('fur', 1), accent=('glowAmber', 3), eye=('fur', 1))
SHADE = dict(counter=-0.4, legs=0.7, tail=0.3, ao=1.4, ears=0.4)
SHAG = 0.05


def build():
    B = Beast('ursid')
    S = B.S
    tailtip, tailroot = V(0, 0.8, -1.14), V(0, 0.94, -1.02)
    rump, loin, chest = V(0, 0.98, -0.88), V(0, 1.02, -0.35), V(0, 1.0, 0.3)
    nb, poll, nose = V(0, 1.02, 0.62), V(0, 1.0, 0.9), V(0, 0.84, 1.32)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, V(0, 1.02, 0.76), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.08, -0.9), V(0, 1.1, -0.35), V(0, 1.18, 0.22), V(0, 1.12, 0.5)], [0.15, 0.16, 0.17, 0.15], k=0.1)   # spine
    S.ell(V(0, 1.17, 0.2), (0.2, 0.13, 0.26), k=0.1)                                                                  # the hump
    S.ell(V(0, 0.84, -0.3), (0.38, 0.37, 0.62), k=0.14)                                                              # barrel
    S.ell(V(0, 0.82, 0.32), (0.34, 0.38, 0.32), k=0.1)                                                               # chest
    S.ell(V(0, 0.9, -0.88), (0.3, 0.29, 0.26), k=0.08)                                                               # pelvis
    B.mass(V(0.22, 1.06, 0.3), V(0.29, 0.62, 0.35), 0.16, 0.2, up=(0, 0, 1), k=0.1, both=True)                      # shoulders
    B.mass(V(0.2, 0.96, -0.9), V(0.27, 0.6, -0.76), 0.16, 0.2, up=(0, 0, 1), k=0.1, both=True)                      # haunches
    S.chain([V(0, 0.98, 0.5), V(0, 1.0, 0.72), V(0, 1.0, 0.9)], [0.29, 0.24, 0.19], k=0.08)                            # neck
    S.chain([tailroot, tailtip], [0.05, 0.03], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.12, h=0.11, l=0.12, at=0.2, u=0.02),
          muzzle=dict(w0=0.092, h0=0.095, w1=0.054, h1=0.058, at0=0.46, u0=-0.012, u1=-0.006),
          jaw=dict(drop=0.075, w=0.075, r0=0.03, r1=0.022, angle_at=0.22, chin_at=0.93, chin_drop=0.6),
          eye=dict(at=0.42, up=0.035, out=0.07, r=0.013, fwd=0.5, pupil='round', canthus=35, upper=26, lower=22, open=0.97, seat=0.3),
          ear=dict(at=0.1, up=0.1, out=0.085),
          nose_pad=dict(at=0.978, u=-0.002, w=0.032, h=0.022, l=0.008),
          brow=0.6, cheek=0.9, k=0.03)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.85, -0.05)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.06, -0.4)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.24, 0.84, 0.36), V(0.27, 0.5, 0.27), V(0.25, 0.15, 0.37), V(0.25, 0.065, 0.41), V(0.25, 0.0, 0.58)],
                [0.17, 0.13, 0.095, 0.085, 0.08], 'paw', emerge=0.68, end=V(0.25, 0.07, 0.43))
    hind = Limb('hind', [V(0.22, 0.88, -0.88), V(0.26, 0.5, -0.7), V(0.24, 0.13, -0.86), V(0.24, 0.055, -0.8), V(0.24, 0.0, -0.6)],
                [0.17, 0.13, 0.09, 0.085, 0.08], 'paw', emerge=0.72, end=V(0.24, 0.06, -0.78))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.27 * s, 0.5, 0.28), V(0.25 * s, 0.22, 0.35), 0.11, 0.12, up=(0, 0, 1), k=0.05, group=g)            # forearm
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """the shag: longest over the hump and the flanks and in the cheek ruff, short on the muzzle and the paws"""
    T = F.T
    d = np.zeros(T.n)
    F1, _, _ = worley(P / 0.12, 5)
    lump = 0.75 + 0.5 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if r < RINGS['TR']:
                d[v] = SHAG * 0.6
            elif r < RINGS['NB']:
                hump = 1.25 if RINGS['FS0'] - 2 <= r <= RINGS['FS1'] and th < 0.3 else 1.0
                d[v] = SHAG * hump * (1.0 if th < 0.75 else 0.7)
            elif r < RINGS['PO']:
                d[v] = SHAG * 0.9
            elif r < RINGS['EY0'] and th > 0.25:
                d[v] = SHAG * 0.55 * min(1.0, (th - 0.25) / 0.2)            # the cheek ruff
        elif kind == 'limb':
            key = role[1][0]
            if key not in B.limbs:
                continue
            f = F.info['limb_path'][key][2][role[2] - 1]
            d[v] = SHAG * 0.75 * max(0.0, 1 - f / 0.75)
    return d * lump


def parts(B, F, K):
    out = []
    root = B.marks['ear']['root']
    od = nrm(np.array([0.6, 0.8, -0.05]))
    V_, Fc, vt = PT.ear_leaf(root + np.array([0.012, 0.01, 0]), od, np.array([0.3, 0.2, 1.0]), 0.095, 0.085, 0.012, cup=0.6, curl=0.2, tip=0.9, n=6, m=10)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    lb = B.limbs['f']
    V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.055, toe_r=0.026, claw=0.085, spread=0.75, claw_curve=0.55)
    p = PT.Part('footfl', V_, Fc, 'foot01', 'foot', 'fore')
    p.vtag = tags
    out += [p, p.mirrored('footfr')]
    lb = B.limbs['h']
    V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.05, toe_r=0.025, claw=0.045, spread=0.7, claw_curve=0.5)
    p = PT.Part('foothl', V_, Fc, 'foot11', 'foot', 'hind')
    p.vtag = tags
    out += [p, p.mirrored('foothr')]
    out.append(WL.opt(CV.crest(F, RINGS['HS1'], RINGS['NB'] + 2, 0.06, peak=RINGS['FS0'], wide=2), 'crest', ['crest'], at=B.marks['neckbase'], scale=(0.8, 1.3)))
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, staple=0.1, hair=0.007, hair_len=8.0, muzzle_at=0.62, muzzle_dark=0.0, iris=0.9,
                                         pupil='round', iris_lift=1, lash=False, orbit=1, shag=0.016, lid='mammal')
    body, head, t, u, x, e, hd = M_['body'], M_['head'], M_['t'], M_['u'], M_['x'], M_['e'], M_['hd']
    coat_ = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # a bear's belly is no paler than its back
    zone[coat_ & (zone == Z['belly'])] = Z['base']
    # the muzzle paler (a grizzly's tan muzzle), the nose broad, black and wet
    muz = coat_ & head & (t > 0.6) & (t <= 0.96)
    tone[muz] = tone[muz] + CT.quant(np.clip((t[muz] - 0.6) * 6, 0, 1.6), T.dither[muz], 0.4)
    nos = coat_ & head & (t > 0.962) & (u > -0.026)
    zone[nos] = Z['nose']
    tone[nos] = CT.quant((vnoise(T.R / 0.003, 9)[nos] - 0.5) * 1.2, T.dither[nos])
    # the chest crescent: a pale band across the chest, its horns up toward the shoulders
    sFS1, sNB = CV.station(C, RINGS['FS1']), CV.station(C, RINGS['NB'])
    ch = coat_ & ~head & (T.lf < 0)
    sm = sFS1 + (sNB - sFS1) * 0.6
    curve = sm - (1 - T.th) * 0.08                          # the band's centre line, rising up the sides
    dch = np.abs(T.s - curve)
    wd = 0.004 + 0.016 * np.clip((T.th - 0.62) / 0.3, 0, 1)
    cres = ch & (T.th > 0.62) & (dch < wd)
    zone[cres] = Z['belly']
    tone[cres] += 1
    # at night the crescent's lower rim glows
    rimd = np.abs(dch - wd - 0.003) * C['L']
    CT.glow_line(T, C, zone, tone, glow, ch & (T.th > 0.64) & ~cres & (T.s < curve), rimd, width=0.01, core=4)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    WL.paint_options(T, C, zone, tone, glow)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the threat: the hackles rise over the hump and the shag stands"""
    return N * disp[:, None] * 0.6
