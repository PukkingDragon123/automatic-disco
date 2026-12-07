"""GAPEJAW: a squat warty toad (0.8 m) that is half head: a flat broad skull with a mouth as wide as its body, eyes
high on top under bony crests (brass irises, pinhole pupils), fat parotoid glands behind them that glow coral at night,
a pale throat sac that balloons when it calls or displays, folded leaping hind legs on long webbed feet.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS

ZONE_COLORS = dict(skin=('olive', 2), keratin=('bone', 2), nose=('basalt', 1), mouth=('flesh', 2), inner=('flesh', 3),
                   pad=('straw', 3), rim=('basalt', 0), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('soil', 2), scar=('hide', 3))
WART = 0.006


def build():
    B = Beast('gapejaw')
    S = B.S
    tailtip, tailroot = V(0, 0.2, -0.31), V(0, 0.23, -0.28)
    rump, loin, chest = V(0, 0.27, -0.2), V(0, 0.31, -0.05), V(0, 0.3, 0.08)
    nb, poll, nose = V(0, 0.29, 0.14), V(0, 0.3, 0.17), V(0, 0.2, 0.5)
    B.axis = [tailtip, tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.ell(V(0, 0.24, -0.06), (0.2, 0.14, 0.22), k=0.04)                         # the squat flat body
    S.ell(V(0, 0.19, -0.04), (0.18, 0.1, 0.2), k=0.04)                          # belly sagging to the ground
    S.ell(V(0, 0.26, -0.2), (0.13, 0.11, 0.1), k=0.03)                          # sacral hump (the toad's urostyle)
    S.ell(V(0, 0.27, 0.1), (0.18, 0.12, 0.1), k=0.035)                          # shoulders: no neck
    S.chain([V(0, 0.25, -0.2), tailroot, tailtip], [0.1, 0.06, 0.025], k=0.03)       # the rump's blunt end (no tail)
    skull(B, poll, nose,
          cranium=dict(w=0.16, h=0.07, l=0.1, at=0.22, u=0.005),
          muzzle=dict(w0=0.17, h0=0.075, w1=0.09, h1=0.04, at0=0.4, u0=-0.005, u1=-0.01),
          jaw=dict(drop=0.075, w=0.165, r0=0.03, r1=0.022, angle_at=0.12, chin_at=0.96, chin_drop=0.45),
          eye=dict(at=0.36, up=0.075, out=0.085, r=0.028, fwd=0.25, tilt=0.45, pupil='pinhole', canthus=20, upper=40, lower=34, open=0.9),
          nose_pad=dict(at=0.95, u=-0.005, w=0.05, h=0.025, l=0.03),
          brow=0.8, cheek=0.3, k=0.02)
    # the parotoid glands: fat kidney-shaped swellings behind the eyes
    hd = B.marks['head']
    for s in (1, -1):
        S.ell_ab(hd['A'](0.06, 0.02, 0.11 * s), hd['A'](-0.12, 0.005, 0.125 * s), 0.03, 0.022, up=(0, 1, 0), k=0.035)
    # the throat sac (deflated: loose folds under the jaw)
    S.ell(hd['A'](0.35, -0.085), (0.11, 0.035, 0.12), k=0.03)
    B.marks['mouth'] = hd['A'](0.9, -0.04)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.29, -0.1)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.14, 0.2, 0.1), V(0.18, 0.11, 0.06), V(0.17, 0.03, 0.14), V(0.18, 0.01, 0.17), V(0.19, 0.0, 0.22)],
                [0.04, 0.03, 0.022, 0.016, 0.014], 'paw', emerge=0.72, end=V(0.18, 0.012, 0.18))
    hind = Limb('hind', [V(0.12, 0.23, -0.19), V(0.21, 0.15, -0.09), V(0.18, 0.06, -0.26), V(0.19, 0.015, -0.18), V(0.21, 0.0, -0.07)],
                [0.065, 0.042, 0.026, 0.018, 0.016], 'paw', emerge=0.75, end=V(0.19, 0.016, -0.17))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """warts: rounded bumps over the back, flanks and legs, bigger along the dorsolateral ridges"""
    T = F.T
    F1, F2, _ = worley(P / 0.022, 41)
    bump = np.clip(1 - F1 / 0.42, 0, 1) ** 1.5
    d = np.zeros(T.n)
    for v, role in enumerate(T.roles):
        if role[0] in ('ring', 'lip'):
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if r < RINGS['EY0'] and th < 0.7:
                d[v] = WART * (1.2 - th)
        elif role[0] == 'limb':
            d[v] = WART * 0.6
    return d * bump


def parts(B, F, K):
    out = []
    for key, toes, tl, web in (('f', 4, 0.035, False), ('h', 5, 0.07, True)):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=toes, toe_len=tl, toe_r=0.006, claw=0.0, spread=1.1 if web else 0.9, heel=False, webs=web)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.9, muzzle_dark=0.0, iris=0.94,
                                         pupil='pinhole', iris_lift=1, lash=False, orbit=0)
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # moist skin: fine granules between the warts, the warts' crowns paler and their tips darker
    gran = vnoise(T.R / 0.0025, 3)
    F1, F2, cid = worley(T.R / 0.022, 41)
    crown = (F1 < 0.3) & (T.disp > WART * 0.2)
    tone[skin] = CT.quant((gran[skin] - 0.5) * 1.4 + crown[skin] * 1.0 - (T.N[skin, 1] < -0.3) * 0.0, T.dither[skin])
    tip = skin & crown & (F1 < 0.1)
    tone[tip] -= 1
    # pale throat and belly, the throat sac finely speckled
    bel = skin & (T.th > 0.62) & (T.lf < 0)
    zone[bel] = Z['belly']
    # the dark mask: a stripe from the nostril through the eye to the gland (toads' canthal stripe)
    hd = B.marks['head']
    e = B.marks['eye']
    mask = skin & head & (np.abs(u - 0.035 - (0.4 - t) * 0.06) < 0.008) & (x > 0.04) & (t > 0.32) & (t < 0.9)
    zone[mask] = Z['pattern']
    tone[mask] -= 1
    # the lip line: a dark seam the whole width of the gape
    lip = skin & head & (np.abs(u + 0.045) < 0.006) & (t > 0.1)
    zone[lip] = Z['dark']
    # parotoid glands: pitted, coral, glowing from their pores
    gl = skin & (T.reg >= 0)
    gp = np.zeros(T.n, bool)
    for s in (1, -1):
        a, b = hd['A'](0.06, 0.02, 0.11 * s), hd['A'](-0.12, 0.005, 0.125 * s)
        ab = b - a
        q = np.clip(((T.R - a) @ ab) / (ab @ ab), 0, 1)
        dist = np.linalg.norm(T.R - (a + np.outer(q, ab)), axis=1)
        gp |= gl & (dist < 0.03)
    zone[gp] = Z['accent']
    pores = vnoise(T.R / 0.004, 7)
    tone[gp] = CT.quant((pores[gp] - 0.5) * 1.5, T.dither[gp])
    pore = gp & (pores > 0.68)
    tone[pore] = 2
    glow[pore] = 4
    # a row of glowing wart tips along each dorsolateral ridge
    ridge = skin & tip & (np.abs(np.abs(T.R[:, 0]) - 0.11) < 0.03) & (T.R[:, 1] > 0.25)
    zone[ridge] = Z['accent']
    tone[ridge] = 1
    glow[ridge] = 2
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    foot = T.tag == C['TAGS'].index('foot')
    zone[foot & (T.vt > 0.4)] = Z['belly']
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the display: the throat sac balloons (a big pale bubble under the jaw), the glands swell"""
    hd = B.marks['head']
    c = hd['A'](0.35, -0.09)
    d = P - c
    dist = np.linalg.norm(d / np.array([0.13, 0.07, 0.15]), axis=1)
    w = np.clip(1 - dist, 0, 1) ** 0.8
    fl = N * (w * 0.07)[:, None] + np.array([0, -1.0, 0.2]) * (w * 0.03)[:, None]
    for s in (1, -1):
        g = hd['A'](-0.06, 0.04, 0.115 * s)
        w2 = np.clip(1 - np.linalg.norm(P - g, axis=1) / 0.08, 0, 1)
        fl += N * (w2 * 0.015)[:, None]
    return fl + N * disp[:, None] * 0.6
