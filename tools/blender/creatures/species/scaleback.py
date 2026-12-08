"""SCALEBACK: a pangolin-like digger (1.4 m with its tail) shingled from brow to tail tip in overlapping horn scales
that lie back like a pine cone's and stand on end when it curls or displays; the free edge of every scale carries a
thin line of light, so at night the animal is a cone of glowing chevrons. Hunched arched back, a long heavy tail
flattened below, a small conical head on a narrow snout with tiny heavy-lidded eyes and no outer ears; it walks on the
knuckles of its fore feet with three great hooked digging claws folded under, and flat on its hind soles.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS

ZONE_COLORS = dict(glow=('amethyst', 5), skin=('hide', 4), keratin=('bone', 3), nose=('flesh', 1), mouth=('flesh', 2), inner=('hide', 4),
                   pad=('hide', 2), rim=('basalt', 1), sclera=('hide', 3), pupil=('ink', 0), dark=('basalt', 1), teeth=('bone', 5),
                   horn=('rust', 3), scar=('hide', 3))


def build():
    B = Beast('scaleback')
    S = B.S
    tailtip, tailroot = V(0, 0.04, -0.8), V(0, 0.3, -0.2)
    rump, loin, chest = V(0, 0.36, -0.1), V(0, 0.42, 0.07), V(0, 0.36, 0.24)
    nb, poll, nose = V(0, 0.3, 0.35), V(0, 0.27, 0.43), V(0, 0.18, 0.66)
    B.axis = [tailtip, V(0, 0.09, -0.64), V(0, 0.18, -0.45), tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 0.39, -0.12), V(0, 0.45, 0.06), V(0, 0.4, 0.22)], [0.07, 0.075, 0.07], k=0.05)    # the arched spine
    S.ell(V(0, 0.33, 0.07), (0.15, 0.15, 0.24), k=0.06)                                                # barrel
    S.ell(V(0, 0.3, -0.1), (0.14, 0.14, 0.12), k=0.05)                                                  # pelvis
    S.ell(V(0, 0.3, 0.25), (0.11, 0.12, 0.11), k=0.05)                                                  # chest
    B.mass(V(0.08, 0.34, -0.12), V(0.1, 0.2, -0.04), 0.06, 0.07, up=(0, 0, 1), k=0.04, both=True)     # haunches
    B.mass(V(0.07, 0.36, 0.25), V(0.1, 0.2, 0.22), 0.045, 0.055, up=(0, 0, 1), k=0.04, both=True)     # shoulders
    S.chain([V(0, 0.31, 0.3), V(0, 0.29, 0.38), V(0, 0.27, 0.43)], [0.09, 0.07, 0.06], k=0.04)        # short thick neck
    # the tail: as thick as the body at the root, flattened below, tapering to a blunt tip
    S.chain([tailroot, V(0, 0.18, -0.45), V(0, 0.09, -0.64), tailtip], [0.1, 0.075, 0.05, 0.025], k=0.04)
    skull(B, poll, nose,
          cranium=dict(w=0.05, h=0.045, l=0.055, at=0.25, u=0.008),
          muzzle=dict(w0=0.035, h0=0.035, w1=0.013, h1=0.013, at0=0.38, u0=-0.004, u1=-0.006),
          jaw=dict(drop=0.022, w=0.026, r0=0.01, r1=0.006, angle_at=0.3, chin_at=0.93, chin_drop=0.5),
          eye=dict(at=0.3, up=0.012, out=0.04, r=0.008, fwd=0.12, pupil='round', canthus=40, upper=34, lower=28, open=0.7),
          nose_pad=dict(at=0.97, u=-0.001, w=0.011, h=0.01, l=0.008),
          brow=0.3, cheek=0.6, k=0.012)
    B.marks['mouth'] = B.marks['head']['A'](0.92, -0.008)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.42, 0.02)
    B.marks['pivots'] = [dict(at=V(0, 0.15, -0.25), near=tailroot, win=0.06)]
    fore = Limb('fore', [V(0.1, 0.3, 0.26), V(0.12, 0.17, 0.2), V(0.11, 0.06, 0.27), V(0.11, 0.025, 0.29), V(0.11, 0.0, 0.33)],
                [0.06, 0.045, 0.032, 0.026, 0.024], 'paw', emerge=0.7, end=V(0.11, 0.03, 0.3))
    hind = Limb('hind', [V(0.09, 0.33, -0.1), V(0.12, 0.19, -0.01), V(0.11, 0.06, -0.12), V(0.11, 0.02, -0.08), V(0.11, 0.0, -0.01)],
                [0.08, 0.055, 0.035, 0.028, 0.026], 'paw', emerge=0.72, end=V(0.11, 0.025, -0.07))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _sel(r, k):
    kk = abs(k)
    if r < RINGS['TR']:
        return r >= 1                       # the tail: scaled all round
    if r < RINGS['NB']:
        return kk <= 10.5
    if r < RINGS['PO']:
        return kk <= 9.5
    if r <= RINGS['EY0']:
        return kk <= 5 - (r - RINGS['PO']) * 0.6
    return False


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    L = B.S
    V_, Fc, Wo, vt, fl = PT.scales(P, N, T, W, _sel, thick=0.009, length=1.45, width=1.3, lift=0.35, kstep=1.45, flare_up=2.0, keel=0.05)
    Fc = PT.orient_out(L, V_, Fc)
    sc = PT.Part('scales', V_, Fc, None, 'plate', 'back', weights=Wo, dens=1.3)
    sc.vtag = vt
    sc.flare = fl
    out.append(sc)
    # fore feet: three great hooked claws curled under (it walks on their backs); hind: flat soles, short nails
    lb = B.limbs['f']
    V_, Fc, tags = PT.paw(lb, 1, toes=3, toe_len=0.025, toe_r=0.008, claw=0.045, spread=0.5, claw_curve=0.9, hooked=True)
    p = PT.Part('footfl', V_, Fc, 'foot01', 'foot', 'fore')
    p.vtag = tags
    out += [p, p.mirrored('footfr')]
    lb = B.limbs['h']
    V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.02, toe_r=0.007, claw=0.012, spread=0.75, claw_curve=0.3)
    p = PT.Part('foothl', V_, Fc, 'foot11', 'foot', 'hind')
    p.vtag = tags
    out += [p, p.mirrored('foothr')]
    return out


def paint(T, C):
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.003, hair_len=6.0, muzzle_at=0.6, muzzle_dark=0.0, iris=0.9,
                                         pupil='round', iris_lift=0, lash=False, orbit=1, lid='mammal')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    # the unscaled skin: pale, sparse-haired, finely wrinkled (belly, inner legs, face)
    skin = body & ~M_['eye']
    zone[skin & (zone == Z['base'])] = Z['belly']
    face = head & (t > 0.45) & (zone != Z['mouth']) & (zone != Z['rim'])
    zone[face] = Z['skin']
    tone[face] = CT.quant((vnoise(T.R * np.array([300, 900, 300]), 3)[face] - 0.5) * 1.6 - (t[face] - 0.45) * 1.5, T.dither[face])
    nos = head & (t > 0.95)
    zone[nos] = Z['nose']
    # the scales' own pattern painted onto the outer legs, where no plates grow
    legs = body & (T.lf > 0.05) & (T.th < 0.55)
    F1, F2, cid = worley(T.R * np.array([1, 0.7, 1]) / 0.018, 21)
    edge = (F2 - F1) < 0.18
    zone[legs] = Z['horn']
    tone[legs] = CT.quant((cid[legs] - 0.5) * 1.2 - edge[legs] * 2.5, T.dither[legs])
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # ------------------------------------------------ the scales: horn with fine longitudinal grain, a dark free edge
    # and a line of light along it
    sc = T.tag == C['TAGS'].index('plate')
    # each scale: dark where the one before overlaps its base, paler toward its worn free edge, finely striated along
    # its length (a pangolin's); a hair of shadow under the free edge itself
    grain = vnoise(T.R * np.array([1400, 160, 160]), 5)
    _, _, cs = worley(T.R / 0.02, 23)
    zone[sc] = Z['base']
    tone[sc] = CT.quant((grain[sc] - 0.5) * 1.1 + (cs[sc] - 0.5) * 0.6 + (T.vt[sc] - 0.45) * 2.4 + (T.N[sc, 1] - 0.3) * 0.6, T.dither[sc])
    # a saddle of darker scales along the spine (the pattern zone), its edge stepping scale by scale
    dors = sc & (np.abs(T.R[:, 0]) < 0.05 + 0.03 * fbm(T.R * 12, 2, 9))
    zone[dors] = Z['pattern']
    lip = sc & (T.vt > 0.93)
    tone[lip] = np.minimum(tone[lip], 0) - 1
    # at night only the crest's scales glow, along their free edges: a ridge of chevrons of light down the spine
    ridge = sc & (T.vt > 0.84) & (np.abs(T.R[:, 0]) < 0.05) & (T.N[:, 1] > 0.3)
    glow[ridge & (T.vt > 0.9)] = 6
    glow[ridge & (T.vt <= 0.9)] = 2
    # and in display a chain of lit free edges runs down each flank, one scale row, nose to tail
    chain = sc & (T.vt > 0.84) & (np.abs(T.th - 0.36) < 0.035)
    glow[chain & (T.vt > 0.9)] = 7
    glow[chain & (T.vt <= 0.9)] = 3
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return np.zeros_like(P)
