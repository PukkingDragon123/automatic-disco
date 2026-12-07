"""RIBBON STRIDER: three metres of flat scaled ribbon slung between four tiny, widely spread legs, barely ankle-high.
It slides through the grass stems like a dropped belt, flat head first, and strikes small animals from below: a flat
spade head with brass slit-pupilled eyes, a body broader than it is deep, banded slate and ink over the back with a
thin ochre seam at every band's edge that glows at night, broad pale scutes underneath. To threaten or court it
spreads its ribs into a hood behind the head, showing a pair of glowing ochre eyespots.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('glowAmber', 3), skin=('slate', 3), keratin=('basalt', 1), nose=('slate', 2), mouth=('flesh', 1), inner=('flesh', 2),
                   pad=('slate', 2), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))
HOOD = (0.44, 0.74)        # the hood's stretch of neck (z)


def build():
    B = Beast('ribbon')
    S = B.S
    tailtip, tailroot = V(0, 0.03, -2.05), V(0, 0.06, -0.72)
    rump, loin, chest = V(0, 0.065, -0.58), V(0, 0.07, -0.12), V(0, 0.07, 0.3)
    nb, poll, nose = V(0, 0.07, 0.42), V(0, 0.075, 0.76), V(0, 0.055, 0.93)
    B.axis = [tailtip, V(0, 0.04, -1.4), tailroot, rump, loin, chest, nb, V(0, 0.073, 0.6), poll, lerp(poll, nose, 0.5), nose]
    S.ell(V(0, 0.065, -0.14), (0.085, 0.038, 0.62), k=0.04)                                            # the flat ribbon of a body
    S.chain([V(0, 0.08, -0.65), V(0, 0.085, -0.12), V(0, 0.083, 0.35)], [0.03, 0.033, 0.03], k=0.03)   # the spine's low ridge
    S.chain([V(0, 0.072, 0.35), V(0, 0.074, 0.6), poll], [0.05, 0.045, 0.04], k=0.03)                 # neck
    S.ell_ab(V(0, 0.072, 0.4), V(0, 0.074, 0.72), 0.055, 0.03, up=(0, 1, 0), k=0.03)                 # the hood, folded
    S.chain([tailroot, V(0, 0.04, -1.4), tailtip], [0.045, 0.028, 0.007], k=0.03)
    S.ell_ab(V(0, 0.06, -0.72), V(0, 0.035, -1.8), 0.05, 0.022, up=(0, 1, 0), k=0.03)                # flat tail
    for z in (0.3, -0.58):
        B.mass(V(0.06, 0.065, z), V(0.09, 0.06, z), 0.025, 0.025, up=(0, 0, 1), k=0.02, both=True)
    skull(B, poll, nose,
          cranium=dict(w=0.048, h=0.026, l=0.05, at=0.25, u=0.002),
          muzzle=dict(w0=0.046, h0=0.022, w1=0.028, h1=0.012, at0=0.42, u0=-0.002, u1=-0.004),
          jaw=dict(drop=0.02, w=0.046, r0=0.012, r1=0.009, angle_at=0.12, chin_at=0.95, chin_drop=0.4),
          eye=dict(at=0.42, up=0.014, out=0.036, r=0.0105, fwd=0.35, pupil='v', canthus=20, upper=34, lower=30, open=0.9),
          nose_pad=dict(at=0.97, u=-0.002, w=0.02, h=0.008, l=0.01),
          brow=0.5, cheek=0.3, k=0.01)
    hd = B.marks['head']
    B.marks['mouth'] = hd['A'](0.92, -0.012)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.09, -0.15)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.07, 0.06, 0.3), V(0.15, 0.075, 0.27), V(0.21, 0.025, 0.31), V(0.215, 0.007, 0.33), V(0.22, 0.0, 0.36)],
                [0.022, 0.015, 0.011, 0.008, 0.007], 'paw', emerge=0.55, end=V(0.215, 0.007, 0.335))
    hind = Limb('hind', [V(0.07, 0.06, -0.58), V(0.15, 0.075, -0.54), V(0.21, 0.025, -0.6), V(0.215, 0.007, -0.57), V(0.225, 0.0, -0.54)],
                [0.024, 0.016, 0.012, 0.0085, 0.0075], 'paw', emerge=0.55, end=V(0.215, 0.007, -0.565))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def parts(B, F, K):
    out = []
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.016, toe_r=0.0032, claw=0.006, spread=1.0, heel=False, claw_curve=0.6)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.9, muzzle_dark=0.0, iris=0.92,
                                         pupil='v', iris_lift=1, lash=False, orbit=0.6, lid='reptile')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    z = T.R[:, 2]
    # scales: small overlapping keeled scales, each lit on its leading edge and shaded under the next one's lip
    q = T.R / np.array([0.007, 0.006, 0.009])
    F1, F2, cid = worley(q, 19)
    edge = np.clip(F2 - F1, 0, 1) < 0.12
    tone[skin] = CT.quant((cid[skin] - 0.5) * 0.9 - edge[skin] * 1.2 + np.clip(T.N[skin, 1], 0, 1) * 0.6, T.dither[skin])
    # the belly: broad pale scutes, one band per few centimetres
    bel = skin & (T.th > 0.6)
    zone[bel] = Z['belly']
    sc = bel & (np.abs(((z / 0.014) % 1) - 0.5) > 0.42)
    tone[sc] -= 1
    # the bands: dark saddles across the back, the leading edge of each a thin glowing ochre seam
    ph = (z + 2.05) / 0.16
    f = ph - np.floor(ph)
    band = skin & ~bel & ~head & (f < 0.42) & (z < HOOD[0])
    zone[band] = Z['pattern']
    seam = skin & ~bel & ~head & (np.abs(f - 0.44) < 0.025) & (T.th < 0.5) & (z < HOOD[0])
    zone[seam] = Z['accent']
    tone[seam] = 2
    glow[seam] = np.where(np.abs(f[seam] - 0.44) < 0.012, 5, 2)
    # the hood's eyespots: an ochre ring round a dark centre on each side of the neck's back, glowing
    for s in (1, -1):
        c = np.array([0.04 * s, 0.09, 0.6])
        d = np.linalg.norm((T.R - c) / np.array([1.0, 1.4, 1.0]), axis=1)
        ring = skin & ~head & (d < 0.022) & (d > 0.011)
        zone[ring] = Z['accent']
        tone[ring] = 2
        glow[ring] = np.where(np.abs(d[ring] - 0.0165) < 0.003, 6, 3)
        zone[skin & ~head & (d <= 0.011)] = Z['dark']
    # the head: a dark stripe through the eye, a pale lip line
    st = skin & head & (np.abs(u - 0.006 + (t - 0.42) * 0.012) < 0.0028 * np.clip(1.2 - np.abs(t - 0.42) * 2.5, 0, 1)) & (x > 0.015) & (t > 0.12) & (t < 0.75)
    zone[st] = Z['pattern']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the hood spreads, the neck's ribs swung out flat either side, the eyespots showing"""
    z = P[:, 2]
    w = np.clip(np.sin(np.pi * (z - HOOD[0]) / (HOOD[1] - HOOD[0])), 0, 1) * ((z > HOOD[0]) & (z < HOOD[1]))
    out = np.zeros_like(P)
    out[:, 0] = np.sign(P[:, 0]) * np.clip(np.abs(P[:, 0]) / 0.05, 0, 1) * w * 0.06
    out[:, 1] = -np.clip(P[:, 1] - 0.07, 0, 1) * w * 0.4
    return out
