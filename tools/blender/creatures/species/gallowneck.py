"""GALLOWNECK: a spotted stilt-hunter four and a half metres tall: a short deep body on very long, lean cursorial legs
walking on padded toes, a long neck raised like a gallows and a narrow head with forward eyes (brass irises, slit
pupils) that it drops like a pickaxe onto prey below. Along the nape and the crown runs a crest of stiff dark quills,
each tipped with a bead of light; in display the crest stands up into a glowing comb.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from species import cervid as CV
from sdf import nrm

ZONE_COLORS = dict(glow=('amethyst', 5), skin=('fur', 2), keratin=('basalt', 1), nose=('basalt', 0), mouth=('flesh', 1), inner=('hide', 3),
                   pad=('basalt', 1), rim=('basalt', 1), sclera=('ochre', 2), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))


def build():
    B = Beast('gallowneck')
    S = B.S
    tailtip, tailroot = V(0, 1.35, -1.3), V(0, 2.05, -0.95)
    rump, loin, chest = V(0, 2.12, -0.75), V(0, 2.25, -0.2), V(0, 2.35, 0.42)
    nb, poll, nose = V(0, 2.62, 0.78), V(0, 4.12, 1.45), V(0, 3.86, 1.98)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, V(0, 3.1, 1.02), V(0, 3.65, 1.25), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 2.3, -0.75), V(0, 2.5, -0.2), V(0, 2.68, 0.4)], [0.12, 0.13, 0.15], k=0.08)        # back, rising to the withers
    S.ell(V(0, 2.15, -0.12), (0.3, 0.36, 0.62), k=0.1)                                               # barrel
    S.ell(V(0, 2.18, 0.42), (0.27, 0.4, 0.3), k=0.08)                                                # deep chest
    S.ell(V(0, 2.1, -0.75), (0.25, 0.27, 0.22), k=0.06)                                              # pelvis
    B.mass(V(0.2, 2.45, 0.45), V(0.25, 1.95, 0.5), 0.12, 0.16, up=(0, 0, 1), k=0.06, both=True)     # shoulders
    B.mass(V(0.18, 2.2, -0.75), V(0.25, 1.7, -0.5), 0.13, 0.17, up=(0, 0, 1), k=0.06, both=True)    # haunches
    S.chain([V(0, 2.4, 0.62), V(0, 3.1, 1.02), V(0, 3.65, 1.25), V(0, 4.1, 1.43)], [0.24, 0.14, 0.115, 0.1], k=0.06)   # the neck
    S.chain([tailroot, V(0, 1.7, -1.15), tailtip], [0.07, 0.045, 0.025], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.085, h=0.09, l=0.1, at=0.2, u=0.015),
          muzzle=dict(w0=0.065, h0=0.075, w1=0.035, h1=0.04, at0=0.42, u0=-0.005, u1=-0.015),
          jaw=dict(drop=0.085, w=0.06, r0=0.025, r1=0.018, angle_at=0.25, chin_at=0.94, chin_drop=0.6),
          eye=dict(at=0.33, up=0.045, out=0.074, r=0.021, fwd=0.55, pupil='v', canthus=35, upper=30, lower=26, open=0.95),
          ear=dict(at=0.1, up=0.08, out=0.07),
          nose_pad=dict(at=0.97, u=-0.006, w=0.03, h=0.025, l=0.02),
          brow=0.7, cheek=0.7, k=0.02)
    B.marks['mouth'] = B.marks['head']['A'](0.9, -0.05)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 2.22, -0.35)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.22, 2.15, 0.5), V(0.24, 1.55, 0.36), V(0.22, 0.75, 0.5), V(0.22, 0.12, 0.52), V(0.22, 0.0, 0.62)],
                [0.14, 0.085, 0.052, 0.045, 0.04], 'paw', emerge=0.72, end=V(0.22, 0.13, 0.53))
    hind = Limb('hind', [V(0.2, 2.0, -0.72), V(0.25, 1.45, -0.45), V(0.22, 0.85, -0.86), V(0.22, 0.12, -0.78), V(0.22, 0.0, -0.66)],
                [0.16, 0.1, 0.058, 0.045, 0.04], 'paw', emerge=0.74, end=V(0.22, 0.13, -0.79))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    # the crest: quills down the crown and the nape, longest behind the ears
    cells = []
    for r in range(RINGS['NB'] + 1, RINGS['EY0'] + 1):
        c = RINGS['PO']
        sc = float(np.clip(1.2 - abs(r - c) / 7.0, 0.35, 1.2))
        cells.append((r, 0, sc))
    V_, Fc, Wo, vt, fl = PT.quills(P, N, T, W, cells, length=0.3, width=0.035, lie=0.78, thick=0.35, curve=0.25, erect=1.0)
    q = PT.Part('crest', V_, Fc, None, 'hair', 'neck', weights=Wo, dens=1.2)
    q.vtag = vt
    q.flare = fl
    out.append(q)
    root = B.marks['ear']['root']
    od = nrm(np.array([0.55, 0.85, -0.3]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.5, 0.2, 1.0]), 0.1, 0.06, 0.008, cup=0.55, curl=0.15, tip=0.4, n=7, m=10)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=4, toe_len=0.06, toe_r=0.022, claw=0.03, spread=0.5, claw_curve=0.5)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.006, hair_len=5.0, muzzle_at=0.6, muzzle_dark=1.0, iris=0.92,
                                         pupil='v', iris_lift=1, lash=True, orbit=1, lid='mammal')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    nos = head & (t > 0.95)
    zone[nos] = Z['nose']
    # a dark tear-line from the eye down the muzzle (a sight-hunter's glare mark)
    e = M_['e']
    tear = head & (x > 0.02) & (np.abs(u - (e['c'][1] - C['B'].marks['head']['A'](0.33)[1]) + (t - 0.33) * 0.18) < 0.012) & (t > 0.34) & (t < 0.75)
    # (in the coat's own darker pattern colour, starting clear of the eye: a soft glare streak, never an ink ring)
    streak = tear & (t > 0.41)
    zone[streak] = Z['pattern']
    tone[streak] = np.minimum(tone[streak], 0) - 1
    # at night the glare marks are a line of photophores from the eye's corner down the muzzle
    hdm = C['B'].marks['head']
    u0 = e['c'][1] - hdm['A'](0.33)[1]
    tpts = [hdm['A'](tt, u0 - (tt - 0.33) * 0.18, 0.065 - (tt - 0.38) * 0.05) for tt in np.linspace(0.38, 0.7, 6)]
    CT.glow_marks(T, C, zone, tone, glow, tear, tpts[1:], radius=0.0045)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    cr = T.tag == C['TAGS'].index('hair')
    zone[cr] = Z['accent']
    tone[cr] = CT.quant((vnoise(T.R * 300, 3)[cr] - 0.5) * 1.2 - 1, T.dither[cr])
    # the quills' tips: a clean comb of light, each quill brightening toward its point
    tipm = cr & (T.vt > 0.7)
    zone[tipm] = Z['belly']
    tone[tipm] = 2
    glow[tipm] = np.clip(np.round(2 + (T.vt[tipm] - 0.7) / 0.3 * 4), 2, 6).astype(int)
    # at night two rows of photophores run up each side of the gallows neck to the jaw's angle (a beacon held high
    # over the reeds), and a sparser row runs back along the flank to the tail's root
    sNB, sPO, sTR = CV.station(C, RINGS['NB']), CV.station(C, RINGS['PO']), CV.station(C, RINGS['TR'])
    side = body & ~head & ~cr & (T.lf < 0)
    for th, n, r in ((0.4, 13, 0.012), (0.56, 11, 0.009)):
        pts = CT.row_points(T, side, sNB - 0.01, sPO - 0.015, th, n)
        CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=r, core=7 if th < 0.5 else 5)
    pts = CT.row_points(T, side, sTR + 0.03, sNB - 0.04, 0.47, 9, 0.44)
    CT.glow_marks(T, C, zone, tone, glow, side, pts, radius=0.012, core=5)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return np.zeros_like(P)
