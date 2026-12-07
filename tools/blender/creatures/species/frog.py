"""FROG (wild base): the realistic body of the procedural frogs (src/life/anatomy/real/wild.ts): a big true frog,
0.7 m sitting: a compact pear-shaped body with the sacral hump high, no neck, a blunt head with great bulging eyes on
top (horizontal pupils, golden irises), a round eardrum behind each, a wide mouth; short forelegs propping the front
up and long hind legs folded in a Z under the haunches, the toes long and webbed behind, ending in adhesive discs.

The skin is smooth and wet, finely granular, the design's colours and pattern over it (dart frogs' bold spots and
bands), the belly pale and pebbled, a ridge of paler skin down each side of the back (the dorsolateral folds). At night
the folds are lit lines, the eardrums glow faintly and the toe discs hold beads of light.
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

ZONE_COLORS = dict(skin=('flesh', 3), keratin=('basalt', 1), nose=('basalt', 1), mouth=('flesh', 3), inner=('flesh', 3),
                   pad=('flesh', 4), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))
PROOF = dict(base=('teal', 4), belly=('bone', 4), pattern=('ink', 1), accent=('ochre', 5), eye=('brass', 4))
SHADE = dict(counter=0.9, legs=0.3, tail=0.0, ao=1.4, ears=0.0)


def build():
    B = Beast('frog')
    S = B.S
    tailtip, tailroot = V(0, 0.15, -0.36), V(0, 0.18, -0.33)
    rump, loin, chest = V(0, 0.22, -0.24), V(0, 0.26, -0.06), V(0, 0.27, 0.1)
    nb, poll, nose = V(0, 0.27, 0.17), V(0, 0.285, 0.2), V(0, 0.21, 0.45)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.ell(V(0, 0.2, -0.07), (0.16, 0.12, 0.24), k=0.04)                          # the body, pear-shaped
    S.ell(V(0, 0.14, -0.03), (0.15, 0.08, 0.2), k=0.04)                          # belly
    S.ell(V(0, 0.25, -0.22), (0.1, 0.085, 0.09), k=0.03)                         # the sacral hump
    S.ell(V(0, 0.22, 0.12), (0.15, 0.1, 0.1), k=0.035)                           # shoulders: no neck
    S.chain([V(0, 0.19, -0.24), tailroot, tailtip], [0.08, 0.05, 0.02], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.12, h=0.065, l=0.09, at=0.25, u=0.005),
          muzzle=dict(w0=0.12, h0=0.06, w1=0.05, h1=0.03, at0=0.42, u0=-0.004, u1=-0.012),
          jaw=dict(drop=0.06, w=0.12, r0=0.022, r1=0.016, angle_at=0.12, chin_at=0.96, chin_drop=0.45),
          eye=dict(at=0.4, up=0.07, out=0.07, r=0.03, fwd=0.3, tilt=0.4, pupil='h', canthus=24, upper=42, lower=36, open=0.95, cornea=0.05),
          nose_pad=dict(at=0.95, u=0.006, w=0.012, h=0.008, l=0.006),
          brow=0.3, cheek=0.2, k=0.02)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.92, -0.035)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.3, -0.1)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.12, 0.17, 0.12), V(0.16, 0.09, 0.07), V(0.14, 0.03, 0.15), V(0.15, 0.01, 0.19), V(0.16, 0.0, 0.24)],
                [0.035, 0.026, 0.02, 0.014, 0.012], 'paw', emerge=0.72, end=V(0.15, 0.013, 0.2))
    hind = Limb('hind', [V(0.1, 0.19, -0.24), V(0.23, 0.12, -0.08), V(0.17, 0.045, -0.33), V(0.18, 0.012, -0.2), V(0.2, 0.0, -0.04)],
                [0.06, 0.04, 0.024, 0.016, 0.014], 'paw', emerge=0.75, end=V(0.18, 0.016, -0.19))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        h = 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.13 * s, 0.17, -0.2), V(0.22 * s, 0.12, -0.1), 0.05, 0.055, up=(0, 1, 0), k=0.03, group=h)    # the thigh
        S.ell_ab(V(0.22 * s, 0.11, -0.1), V(0.17 * s, 0.05, -0.31), 0.03, 0.035, up=(0, 1, 0), k=0.02, group=h)   # the shank
    B.params.update(sock_w=1.0)
    return B


def parts(B, F, K):
    out = []
    for i, key in enumerate(('f', 'h')):
        lb = B.limbs[key]
        web = key == 'h'
        V_, Fc, tags = PT.paw(lb, 1, toes=4 if key == 'f' else 5, toe_len=0.035 if key == 'f' else 0.075, toe_r=0.0065, claw=0.0,
                              spread=0.9 if key == 'f' else 1.15, heel=False, webs=web)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def amphib_paint(T, C, iris=0.9, pupil='h'):
    """smooth wet amphibian skin: a fine granular grain, soft folds, a wet sheen on top; the belly pale and pebbled"""
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.95, muzzle_dark=0.0, iris=iris,
                                         pupil=pupil, iris_lift=1, lash=False, orbit=0.5, lid='amphibian')
    body = M_['body']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    gran = vnoise(T.R / 0.006, 3)
    fold = fbm(T.R / 0.05, 3, 5)
    tone[skin] = CT.quant((gran[skin] - 0.5) * 0.35 + (fold[skin] - 0.5) * 1.3 + np.clip(T.N[skin, 1], 0, 1) * 0.7, T.dither[skin], 0.25)
    bel = skin & (T.th > 0.66) & (T.lf < 0)
    zone[bel] = Z['belly']
    F1, _, _ = worley(T.R / 0.008, 77)
    tone[bel] = CT.quant(0.3 - np.clip(F1[bel], 0, 1) * 0.9, T.dither[bel])
    return zone, tone, glow, M_, skin


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = amphib_paint(T, C)
    head, t, u, e, hd = M_['head'], M_['t'], M_['u'], M_['e'], M_['hd']
    # the eardrum: a round disc behind and below each eye, its rim a fold of skin
    tc = e['c'] - hd['f'] * e['r'] * 1.8 - hd['up'] * e['r'] * 0.6
    R = CT._abs_x(T.R)
    dt = np.linalg.norm(R - np.array([abs(tc[0]), tc[1], tc[2]]), axis=1)
    tym = skin & (dt < e['r'] * 0.62)
    zone[tym] = Z['pattern']
    tone[tym] = CT.quant(np.zeros(int(tym.sum())) + 0.5, T.dither[tym])
    tr = skin & (dt >= e['r'] * 0.62) & (dt < e['r'] * 0.78)
    tone[tr] -= 1
    glow[tym] = np.maximum(glow[tym], 2)
    # the dorsolateral folds: a raised paler line from behind each eye down the back to the hips, lit at night
    trunk = skin & (T.lf < 0)
    sTR, sPO = CV.station(C, RINGS['TR']), CV.station(C, RINGS['EY0'])
    d = CT.line_dist(T, trunk, sTR + 0.04, sPO, 0.22, 0.2)
    fold_ = trunk & (d < 0.007)
    zone[fold_] = Z['belly']
    tone[fold_] = 1
    CT.glow_line(T, C, zone, tone, glow, trunk, d, width=0.005, core=4)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    # the toe discs: pale beads at the toe tips, lit
    foot = T.tag == C['TAGS'].index('foot')
    disc = foot & (T.vt > 0.4)
    zone[disc] = Z['pad']
    glow[foot & (np.abs(T.vt - 0.5) < 0.1)] = 3
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the call: the throat sac balloons under the jaw"""
    T = F.T
    hd = B.marks['head']
    c = hd['A'](0.45, -0.07)
    w = np.clip(1 - np.linalg.norm((P - c) / np.array([0.1, 0.05, 0.11]), axis=1), 0, 1)
    out = N * (w * 0.05)[:, None]
    return out
