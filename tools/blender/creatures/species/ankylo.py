"""ANKYLO (wild base): the realistic body of the procedural tanks (src/life/anatomy/real/wild.ts): an armoured
grazer, 3.2 m with its tail and a metre at the hips: a broad, low barrel slung between four columnar legs on short
hoofed toes, a short neck, a low wide head with a horny beak and small eyes under heavy brows, a stiff tail. The back
is shingled in rows of keeled osteoderms from the nape to the tail, a row of flat spikes juts from each flank.

Optional parts (wildlib): a bony club at the tail's end, a pair of horns swept back from the skull's rear corners.
The hide is the design's colours in pebbled scales, the osteoderms horn over bone. At night every flank spike's
point and the keel of each midline plate holds a light, two dotted rows running the animal's length.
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

ZONE_COLORS = dict(skin=('stone', 2), keratin=('soil', 1), nose=('basalt', 1), mouth=('flesh', 2), inner=('flesh', 2),
                   pad=('basalt', 1), rim=('stone', 2), sclera=('olive', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('bone', 2), scar=('hide', 3))
PROOF = dict(base=('olive', 3), belly=('sand', 4), pattern=('olive', 1), accent=('glowAmber', 3), eye=('brass', 4))
SHADE = dict(counter=0.8, legs=0.5, tail=0.4, ao=1.5, ears=0.0)
SIX = False


def build(six=None, name='ankylo'):
    six = SIX if six is None else six
    B = Beast(name)
    S = B.S
    dz = 0.35 if six else 0.0
    tailtip, tailroot = V(0, 0.55, -2.05 - dz), V(0, 0.9, -0.95 - dz)
    rump, loin, chest = V(0, 0.98, -0.8 - dz), V(0, 1.0, -0.2 - dz * 0.5), V(0, 0.92, 0.4)
    nb, poll, nose = V(0, 0.82, 0.72), V(0, 0.78, 0.92), V(0, 0.64, 1.22)
    tail = [tailroot, V(0, 0.8, -1.35 - dz), V(0, 0.66, -1.75 - dz), tailtip]
    B.axis = [tailtip, tail[2], tail[1], tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.1, -0.85 - dz), V(0, 1.16, -0.25 - dz * 0.5), V(0, 1.08, 0.4)], [0.16, 0.18, 0.16], k=0.15)   # spine
    S.ell(V(0, 0.86, -0.22 - dz * 0.5), (0.66, 0.36, 0.82 + dz * 0.5), k=0.15)                                   # the broad barrel
    S.ell(V(0, 0.84, 0.42), (0.5, 0.34, 0.34), k=0.1)                                                            # chest
    S.ell(V(0, 0.9, -0.85 - dz), (0.46, 0.32, 0.32), k=0.1)                                                       # pelvis
    B.mass(V(0.36, 0.95, 0.42), V(0.46, 0.55, 0.44), 0.18, 0.22, up=(0, 0, 1), k=0.1, both=True)
    B.mass(V(0.36, 0.98, -0.85 - dz), V(0.46, 0.55, -0.78 - dz), 0.2, 0.24, up=(0, 0, 1), k=0.1, both=True)
    S.chain([V(0, 0.84, 0.62), V(0, 0.8, 0.8), V(0, 0.76, 0.92)], [0.26, 0.21, 0.17], k=0.08)                      # short neck
    S.chain(tail, [0.16, 0.1, 0.065, 0.04], k=0.05)
    skull(B, poll, nose,
          cranium=dict(w=0.15, h=0.1, l=0.13, at=0.22, u=0.02),
          muzzle=dict(w0=0.14, h0=0.09, w1=0.095, h1=0.06, at0=0.42, u0=0.0, u1=-0.008),
          jaw=dict(drop=0.06, w=0.11, r0=0.03, r1=0.024, angle_at=0.2, chin_at=0.93, chin_drop=0.45),
          eye=dict(at=0.42, up=0.035, out=0.11, r=0.015, fwd=0.2, pupil='round', canthus=30, upper=30, lower=32, open=0.85, seat=0.3),
          nose_pad=dict(at=0.95, u=0.01, w=0.02, h=0.016, l=0.01),
          brow=0.9, cheek=0.8, k=0.025)
    hd = B.marks['head']
    for s in (1, -1):
        S.ell(hd['A'](0.1, 0.03, 0.13 * s), (0.05, 0.04, 0.05), k=0.03)          # the skull's rear corners (the horns' cores)
    B.marks['mouth'] = hd['A'](0.9, -0.04)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.2, -0.25 - dz * 0.5)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.44, 0.72, 0.44), V(0.5, 0.45, 0.4), V(0.48, 0.16, 0.46), V(0.48, 0.06, 0.48), V(0.48, 0.0, 0.56)],
                [0.2, 0.17, 0.145, 0.14, 0.13], 'pillar', emerge=0.6, end=V(0.48, 0.065, 0.49))
    hind = Limb('hind', [V(0.42, 0.78, -0.85 - dz), V(0.48, 0.45, -0.72 - dz), V(0.47, 0.17, -0.86 - dz), V(0.47, 0.06, -0.84 - dz), V(0.47, 0.0, -0.76 - dz)],
                [0.23, 0.19, 0.155, 0.15, 0.14], 'pillar', emerge=0.62, end=V(0.47, 0.065, -0.83 - dz))
    B.limb('f', fore)
    if six:
        mid = Limb('mid', [V(0.44, 0.74, -0.25), V(0.5, 0.45, -0.22), V(0.48, 0.16, -0.27), V(0.48, 0.06, -0.26), V(0.48, 0.0, -0.18)],
                   [0.2, 0.17, 0.145, 0.14, 0.13], 'pillar', emerge=0.6, end=V(0.48, 0.065, -0.25))
        B.limb('m', mid)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _horns(B):
    hd = B.marks['head']
    f, u, o = CV._crown_frame(B)
    root = hd['A'](0.22, 0.05, 0.13)
    V_, F_, vt = WL.horns(root, nrm(f * 0.6 - o * 0.8), u, nrm(o + f * 0.3), 0.3, 0.04, 'scimitar')
    return CV._head_part('horn', (V_, F_, vt), WL.HORN, 'horns', ['horns'], root, scale=(0.8, 1.3))


def _club(F):
    V_, Fc, W, vt = WL.club(F, 2, 0.19)
    p = PT.Part('club', V_, Fc, None, 'misc', 'tail', weights=W, dens=1.0)
    p.vtag = WL.vtag(WL.CLUB, vt)
    return p


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T

    def sel(r, k):
        return RINGS['TR'] - 5 <= r <= RINGS['NB'] + 3 and abs(k) <= 7.5

    V_, Fc, Wo, vt, fl = PT.scales(P, N, T, W, sel, thick=0.05, length=1.5, width=1.3, lift=0.3, kstep=2.2, flare_up=0.6, keel=0.9)
    Fc = PT.orient_out(B.S, V_, Fc)
    sc = PT.Part('plates', V_, Fc, None, 'plate', 'back', weights=Wo, dens=1.0)
    sc.vtag = vt
    sc.flare = fl
    out.append(sc)
    # the flank spikes: a row of flat triangular spikes along each side, from the shoulder to the tail's root
    cells = [(r, 9, 0.7 + 0.5 * math.sin(math.pi * (r - RINGS['HS0'] + 2) / (RINGS['FS1'] - RINGS['HS0'] + 4)))
             for r in range(RINGS['HS0'] - 2, RINGS['FS1'] + 2)]
    cells += [(r, M - 9, s) for r, _, s in cells]
    V_, Fc, Wo, vt, fl = PT.quills(P, N, T, W, cells, length=0.2, width=0.09, lie=0.25, thick=0.3, curve=0.05, erect=0.9)
    sp = PT.Part('spikes', V_, Fc, None, 'misc', 'back', weights=Wo, dens=1.0)
    sp.vtag = WL.vtag(WL.HORN, vt)
    sp.flare = fl
    out.append(sp)
    pairs = [k for k in ('f', 'm', 'h') if k in B.limbs]
    for i, key in enumerate(pairs):
        lb = B.limbs[key]
        V_, Fc, tags = PT.paw(lb, 1, toes=4, toe_len=0.04, toe_r=0.035, claw=0.05, spread=0.7, claw_curve=0.2)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', {'f': 'fore', 'm': 'mid', 'h': 'hind'}[key])
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    out += _horns(B)
    out.append(WL.opt(_club(F), 'tail_club', ['tail_club'], at=P[T.index[('tailtip',)]], scale=(0.85, 1.3)))
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = VR.scaly_paint(T, C, cell=0.016, belly_scutes=0.0)
    head, t = M_['head'], M_['t']
    bk = skin & head & (t > 0.9) & (np.abs(T.th - 0.5) < 0.22)
    zone[bk] = Z['keratin']
    tone[bk] = CT.quant((vnoise(T.R * np.array([60, 260, 60]), 3)[bk] - 0.5) * 1.2 + 0.4, T.dither[bk])
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    # the osteoderms: horn over bone, the keels paler and worn, the free rims dark
    pl = T.tag == C['TAGS'].index('plate')
    zone[pl] = Z['horn']
    g = vnoise(T.R * 120, 5)
    tone[pl] = CT.quant((g[pl] - 0.5) * 1.0 + np.clip(T.N[pl, 1], 0, 1) * 0.8 - T.vt[pl] * 1.6, T.dither[pl], 0.35)
    # their bases set in the design's pattern colour (the hide between the plates)
    WL.paint_options(T, C, zone, tone, glow)
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    sp = misc & (kind == WL.HORN)
    zone[sp] = Z['horn']
    tone[sp] = CT.quant(f[sp] * 1.4 - 0.6, T.dither[sp])
    glow[sp & (f > 0.88)] = 5
    # the midline plates' keels lit
    mid = pl & (np.abs(T.R[:, 0]) < 0.06) & (T.N[:, 1] > 0.7)
    glow[mid] = np.maximum(glow[mid], 3)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the threat: it hunkers and swells, the plates' edges lift (the plates' own flare)"""
    return np.zeros_like(P)
