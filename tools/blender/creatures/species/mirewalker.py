"""MIREWALKER (titan): a swamp sauropod forty metres long, modelled at a working size (about 8 m) and grown to its
bestiary length at runtime (manifest `scale`). A deep barrel on four pillar legs, the shoulders a little higher than
the hips; a neck longer than the body rising in a long curve to crop the tops of the fen forest; a small head with a
domed nasal arch over the snout (it trumpets through it, the nostrils high on the arch), small eyes, a fringe of
sensory barbels hanging from the lips and the chin that taste the water; breathing slits at the root of the neck; a
long tail tapering to a whip; five blunt nails on each round foot.

The hide is wet slate grey, finely pebbled, pale beneath, the design's spots along the flanks; a row of low keeled
scutes runs down the spine; crusts of lichen and pale colonies of shell cups on the back; old scars; mud to the knees
from legs that sink a metre at every step. At night a lateral line of lights runs the neck's length and on along each
flank, the breathing slits glow at their rims and every barbel's tip holds a bead of light, trailing in the water.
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

ZONE_COLORS = dict(glow=('glowTeal', 4), skin=('soil', 2), keratin=('basalt', 2), nose=('basalt', 0), mouth=('flesh', 1),
                   inner=('sage', 4), pad=('basalt', 1), rim=('basalt', 1), sclera=('slate', 2), pupil=('ink', 0), dark=('basalt', 0),
                   teeth=('bone', 4), horn=('slate', 2), scar=('bone', 4))
PROOF = dict(base=('slate', 3), belly=('stone', 4), pattern=('slate', 2), accent=('sage', 4), eye=('ink', 1))
SHADE = dict(counter=0.7, legs=0.6, tail=0.4, ao=1.5, ears=0.0)
TEX = 1024
# the bestiary length (design.ts bodyLength at the species' own sliders: quadruped size 1, len 1, form.scale 8.5)
LENGTH = 4.2 * (0.85 + 0.3 * 1.0) * 8.5


def build():
    B = Beast('mirewalker')
    S = B.S
    tail = [V(0, 2.32, -1.25), V(0, 2.05, -2.15), V(0, 1.5, -3.05), V(0, 0.8, -4.05)]
    tailroot, tailtip = tail[0], tail[-1]
    rump, loin, chest = V(0, 2.5, -1.0), V(0, 2.66, -0.2), V(0, 2.62, 0.7)
    nb, poll, nose = V(0, 2.8, 1.28), V(0, 4.62, 3.22), V(0, 4.44, 3.66)
    neck = [nb, V(0, 3.3, 1.86), V(0, 3.86, 2.42), V(0, 4.36, 2.94), poll]
    B.axis = [tailtip, tail[2], tail[1], tailroot, rump, loin, chest] + neck + [lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 2.9, -1.1), V(0, 3.08, -0.2), V(0, 3.04, 0.75)], [0.3, 0.34, 0.32], k=0.25)        # the spine
    S.ell(V(0, 2.5, -0.16), (0.74, 0.78, 1.36), k=0.25)                                               # barrel
    S.ell(V(0, 2.12, -0.1), (0.66, 0.56, 1.08), k=0.3)                                                # belly
    S.ell(V(0, 2.52, -1.05), (0.56, 0.6, 0.5), k=0.2)                                                 # pelvis
    S.ell(V(0, 2.5, 0.76), (0.6, 0.7, 0.56), k=0.2)                                                   # chest
    B.mass(V(0.5, 2.66, -1.1), V(0.6, 1.8, -0.9), 0.28, 0.34, up=(0, 0, 1), k=0.18, both=True)       # haunches
    B.mass(V(0.47, 2.8, 0.66), V(0.58, 1.9, 0.86), 0.24, 0.3, up=(0, 0, 1), k=0.18, both=True)       # shoulders
    S.chain([V(0, 2.62, 1.0)] + neck[1:] + [V(0, 4.6, 3.18)], [0.52, 0.36, 0.28, 0.22, 0.19, 0.17], k=0.12)   # the neck
    S.chain(tail, [0.4, 0.26, 0.13, 0.035], k=0.08)
    skull(B, poll, nose,
          cranium=dict(w=0.13, h=0.13, l=0.13, at=0.22, u=0.015),
          muzzle=dict(w0=0.115, h0=0.11, w1=0.085, h1=0.07, at0=0.42, u0=0.0, u1=-0.012),
          jaw=dict(drop=0.09, w=0.1, r0=0.035, r1=0.028, angle_at=0.24, chin_at=0.94, chin_drop=0.5),
          eye=dict(at=0.3, up=0.05, out=0.1, r=0.017, fwd=0.35, pupil='round', canthus=32, upper=30, lower=28, open=0.92, seat=0.45),
          nose_pad=dict(at=0.96, u=0.0, w=0.05, h=0.04, l=0.02),
          brow=0.55, cheek=0.6, k=0.03)
    hd = B.marks['head']
    S.ell(hd['A'](0.5, 0.11), (0.075, 0.085, 0.14), k=0.05)              # the nasal arch, domed over the snout
    S.ell(hd['A'](0.4, 0.13), (0.06, 0.07, 0.08), k=0.05)
    B.marks['mouth'] = hd['A'](0.9, -0.05)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 3.1, -0.3)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.56, 2.3, 0.8), V(0.58, 1.46, 0.68), V(0.57, 0.56, 0.8), V(0.57, 0.17, 0.82), V(0.57, 0.0, 1.0)],
                [0.31, 0.22, 0.17, 0.18, 0.19], 'pillar', emerge=0.68, end=V(0.57, 0.2, 0.83))
    hind = Limb('hind', [V(0.53, 2.3, -1.05), V(0.6, 1.4, -0.82), V(0.57, 0.56, -1.05), V(0.57, 0.17, -1.0), V(0.57, 0.0, -0.84)],
                [0.35, 0.25, 0.18, 0.18, 0.19], 'pillar', emerge=0.7, end=V(0.57, 0.2, -1.0))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g, h = 'limb:f' + ('l' if s > 0 else 'r'), 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.58 * s, 1.5, 0.68), V(0.57 * s, 0.7, 0.78), 0.2, 0.22, up=(0, 0, 1), k=0.1, group=g)
        S.ell_ab(V(0.6 * s, 1.45, -0.84), V(0.57 * s, 0.7, -1.02), 0.22, 0.24, up=(0, 0, 1), k=0.1, group=h)
    B.params.update(sock_w=1.0)
    return B


def _barbels(B):
    """the fringe: barbels hanging from the upper lip's edge and the chin, curling forward at their tips (+X side)"""
    hd = B.marks['head']
    f, up = hd['f'], hd['up']
    items = []
    for i, (t, u, x, L) in enumerate(((0.62, -0.06, 0.085, 0.13), (0.72, -0.065, 0.075, 0.16), (0.82, -0.07, 0.06, 0.18),
                                      (0.9, -0.085, 0.035, 0.2), (0.7, -0.1, 0.05, 0.22))):
        root = hd['A'](t, u, x)
        down = nrm(-up * 0.9 + f * 0.15 + np.array([1.0, 0, 0]) * 0.12)
        path = WL._curve([root, root + down * L * 0.4, root + down * L * 0.8 + f * L * 0.08, root + down * L + f * L * 0.25 + up * L * 0.06], 7)
        items.append(WL._tube(path, [0.011 * (1 - 0.7 * j / 6) for j in range(7)], m=5))
    return WL._merge(items)


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.08, toe_r=0.065, claw=0.07, spread=0.72, claw_curve=0.15)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    # a row of low keeled scutes down the spine from the tail to the neck's root, a smaller row each side of it
    cells = []
    for r in range(RINGS['TR'] - 4, RINGS['NB'] + 4):
        a = (r - RINGS['TR'] + 4) / (RINGS['NB'] - RINGS['TR'] + 8)
        sc = 0.6 + 0.6 * math.sin(math.pi * a)
        cells.append((r, 0, sc))
        if RINGS['HS0'] <= r <= RINGS['FS1'] and r % 2 == 0:
            cells += [(r, 3, sc * 0.6), (r, M - 3, sc * 0.6)]
    V_, Fc, Wo, vt, fl = PT.quills(P, N, T, W, cells, length=0.16, width=0.15, lie=0.55, thick=0.45, curve=0.15, erect=0.6)
    sc_ = PT.Part('scutes', V_, Fc, None, 'plate', 'back', weights=Wo, dens=1.0)
    sc_.vtag = vt
    sc_.flare = fl * 0.4
    out.append(sc_)
    V_, Fc, vt = _barbels(B)
    bp = PT.Part('barbell', V_, Fc, 'jaw', 'misc', 'head', dens=1.4)
    bp.vtag = WL.vtag(WL.GILL, vt)
    out += [bp, bp.mirrored('barbelr')]
    return out


def manifest(B, F, K, P):
    return dict(scale=round(LENGTH / float(np.ptp(P[:, 2])), 3))


def titan_hide(T, C, zone, tone, glow, M_, skin, mud_top, seed=0):
    """what the titans share: wrinkles at the neck and the joints, healed scars on the flanks, mud caked up the legs
    to a ragged tide line with splashes above it, lichen rosettes (ochre and sage) and pale shell-cup colonies"""
    R = T.R
    head = M_['head']
    trunk = skin & ~head & (T.lf < 0)
    wr = fbm(R * 20, 2, 4 + seed)
    neck = skin & (T.reg == RID['neck'])
    tone[neck & (np.sin(R[:, 2] / 0.035 + R[:, 1] / 0.05 + wr * 5) > 0.55)] -= 1
    joint = skin & (T.lf > 0.2) & (T.lf < 0.65)
    tone[joint & (np.sin(R[:, 1] / 0.03 + wr * 4) > 0.55)] -= 1
    for s0, s1, th0, th1 in ((0.36, 0.48, 0.3, 0.55), (0.38, 0.5, 0.36, 0.61), (0.4, 0.52, 0.42, 0.67), (0.22, 0.3, 0.42, 0.58)):
        d = CT.line_dist(T, trunk, s0, s1, th0, th1, n=12)
        sc = trunk & (d < 0.012)
        zone[sc] = Z['belly']
        tone[sc] = CT.quant(1.2 - d[sc] / 0.012, T.dither[sc])
        tone[trunk & (d >= 0.012) & (d < 0.02)] -= 1
    foot = T.tag == C['TAGS'].index('foot')
    top = mud_top + 0.12 * np.sin(R[:, 2] * 3.1 + np.abs(R[:, 0]) * 4.3) + (fbm(R * 6, 2, 61) - 0.5) * 0.3
    legish = (T.lf > 0) | foot
    mud = (skin | foot) & legish & (R[:, 1] < top)
    Fm, F2m, cm = worley(R / 0.035, 63)
    zone[mud] = Z['skin']
    tone[mud] = CT.quant((cm[mud] - 0.5) * 0.9 + np.clip(1 - Fm[mud] * 1.5, 0, 1) * 0.8 - (np.clip(F2m - Fm, 0, 1)[mud] < 0.08) * 1.6 - 0.4, T.dither[mud])
    spl = (skin | foot) & legish & ~mud & (R[:, 1] < top + 0.18) & (vnoise(R / 0.02, 65) > 0.72)
    zone[spl] = Z['skin']
    tone[spl] = 0
    nail = foot & (T.vt > 0.75)
    zone[nail] = Z['keratin']
    Fl, F2l, cl = worley(R / 0.06, 71 + seed)
    patch = fbm(R / 0.4, 2, 73 + seed) > 0.56
    ros = (trunk | (skin & (T.lf > 0) & (R[:, 1] > top))) & patch & (Fl < 0.3) & (cl > 0.72) & (T.N[:, 1] > -0.2)
    zone[ros] = np.where(cl[ros] > 0.9, Z['scar'], Z['inner'])
    tone[ros] = np.where(Fl[ros] > 0.22, 1, np.where(Fl[ros] < 0.08, 0, -1))
    return trunk, mud


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = VR.scaly_paint(T, C, cell=0.03, pupil='round', iris=0.8, belly_scutes=0.0)
    head, t, u, x = M_['head'], M_['t'], M_['u'], M_['x']
    R = T.R
    # a wet sheen over the top: the crowns of the pebbles caught by the light
    trunk, mud = titan_hide(T, C, zone, tone, glow, M_, skin, 0.75)
    # shell-cup colonies on the back: pale cups with dark mouths, in drifts
    Fk, _, ck = worley(R / 0.022, 93)
    drift = (fbm(R / 0.5, 2, 95) > 0.62) & (T.N[:, 1] > 0.5)
    cup = trunk & drift & (Fk < 0.32) & (ck > 0.55) & (T.N[:, 1] > 0.2)
    zone[cup] = Z['scar']
    tone[cup] = np.where(Fk[cup] < 0.12, -2, 1)
    # the nasal arch: the nostrils high on it, the arch's skin darker and tighter
    hd = M_['hd']
    nos = skin & head & (t > 0.5) & (t < 0.62) & (u > 0.12) & (x > 0.01) & (x < 0.045)
    zone[nos] = Z['nose']
    # breathing slits at the neck's root: five raked slits each side, their lips pale, their rims lit
    sNB = CV.station(C, RINGS['NB'])
    nk = skin & ~head & (T.reg == RID['neck'])
    for i in range(5):
        d = CT.line_dist(T, nk, sNB + 0.015 + i * 0.012, sNB + 0.025 + i * 0.012, 0.3, 0.52, n=8)
        sl = nk & (d < 0.007)
        zone[sl] = Z['dark']
        tone[sl] = 0
        lp = nk & (d >= 0.007) & (d < 0.014)
        tone[lp] += 1
        glow[lp] = np.maximum(glow[lp], 3)
    # the lateral line: lights along the neck from the jaw's angle to the slits and on along the flank to the tail
    sPO, sTR = CV.station(C, RINGS['PO']), CV.station(C, RINGS['TR'])
    side = skin & ~head & (T.lf < 0)
    pts = CT.row_points(T, side, sNB + 0.08, sPO - 0.01, 0.42, 14, 0.4)
    CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=0.011, core=5)
    pts = CT.row_points(T, side, sTR + 0.02, sNB - 0.02, 0.5, 12, 0.46)
    CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=0.012, core=4)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    zone[(T.tag == C['TAGS'].index('foot')) & (R[:, 1] < 0.75)] = Z['skin']
    # the spine's scutes: slate horn, keeled, pale and worn on the keel
    pl = T.tag == C['TAGS'].index('plate')
    zone[pl] = Z['horn']
    tone[pl] = CT.quant((vnoise(R * 90, 5)[pl] - 0.5) * 1.0 + np.clip(T.N[pl, 1], 0, 1) * 0.8 - T.vt[pl] * 0.6 + 0.3, T.dither[pl], 0.35)
    keel = pl & (T.vt > 0.4)
    tone[keel] += 1
    # the barbels: skin, darker toward the tips, each tip a bead of light
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    fr = T.vt - kind
    bb = misc & (kind == WL.GILL)
    zone[bb] = Z['base']
    tone[bb] = CT.quant(0.3 - fr[bb] * 1.2, T.dither[bb])
    tipb = bb & (fr > 0.85)
    zone[tipb] = Z['accent']
    tone[tipb] = 2
    glow[tipb] = 5
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the throat and the nasal arch swell as it trumpets"""
    hd = B.marks['head']
    c = hd['A'](0.5, 0.1)
    w = np.clip(1 - np.linalg.norm((P - c) / np.array([0.1, 0.1, 0.16]), axis=1), 0, 1)
    return N * (w * 0.03)[:, None]
