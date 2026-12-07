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

ZONE_COLORS = dict(glow=('glowAmber', 3), skin=('olive', 2), keratin=('bone', 2), nose=('basalt', 1), mouth=('flesh', 2), inner=('flesh', 3),
                   pad=('straw', 3), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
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
          eye=dict(at=0.36, up=0.075, out=0.085, r=0.028, fwd=0.25, tilt=0.45, pupil='h', canthus=24, upper=40, lower=34, open=0.9, cornea=0.04),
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
                                         pupil='h', iris_lift=1, lash=False, orbit=0.6, lid='amphibian')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # moist skin: fine granules between the warts, the warts' crowns paler and their tips darker
    gran = vnoise(T.R / 0.0025, 3)
    F1, F2, cid = worley(T.R / 0.022, 41)
    crown = (F1 < 0.3) & (T.disp > WART * 0.2)
    # each wart a lit crown over a shadowed foot (they read as relief at any distance), the skin between finely granular
    foot_ = (F1 > 0.3) & (F1 < 0.45) & (T.disp > WART * 0.1)
    tone[skin] = CT.quant((gran[skin] - 0.5) * 0.9 + crown[skin] * 1.0 - foot_[skin] * 0.8, T.dither[skin])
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
    # the vertebral line: a thin pale stripe down the spine from the snout to the rump (as on a natterjack)
    vline = skin & (np.abs(T.R[:, 0]) < 0.0075 + 0.002 * np.sin(T.R[:, 2] * 90)) & (T.th < 0.2) & (T.reg != 1)
    zone[vline] = Z['belly']
    tone[vline] = 0
    # parotoid glands: coral, swollen, pitted with pores in an even scatter; the pores are the photophores
    gl = skin & (T.reg >= 0)
    gp = np.zeros(T.n, bool)
    gd = np.full(T.n, 9.0)
    for s in (1, -1):
        a, b = hd['A'](0.06, 0.02, 0.11 * s), hd['A'](-0.12, 0.005, 0.125 * s)
        ab = b - a
        q = np.clip(((T.R - a) @ ab) / (ab @ ab), 0, 1)
        dist = np.linalg.norm(T.R - (a + np.outer(q, ab)), axis=1)
        gp |= gl & (dist < 0.03)
        gd = np.minimum(gd, dist)
    zone[gp] = Z['accent']
    tone[gp] = CT.quant(1 - gd[gp] / 0.03 * 1.6 + (vnoise(T.R / 0.006, 7)[gp] - 0.5) * 0.8, T.dither[gp])
    Fp, _, pid = worley(T.R / 0.011, 7, jitter=0.5)
    pit = gp & (Fp < 0.2) & (gd < 0.026)
    tone[pit] = -2
    glow[pit & (pid > 0.35)] = 5
    glow[gp & ~pit & (Fp < 0.32) & (pid > 0.35) & (gd < 0.026)] = 2
    # a row of photophores capping the warts along each dorsolateral ridge, from the gland to the sacral hump
    ridge_pts = []
    for i in range(7):
        f = i / 6
        ridge_pts.append(np.array([0.112 - 0.012 * f, 0.302 - 0.02 * f, 0.02 - 0.2 * f]))
    CT.glow_marks(T, C, zone, tone, glow, skin & (T.th < 0.45), ridge_pts, radius=0.006)
    # the throat: concentric glowing rings on the pale sac, which spread as it balloons in display
    sc = hd['A'](0.35, -0.09)
    dsac = np.linalg.norm((T.R - sc) / np.array([1.0, 0.75, 1.0]), axis=1)
    throat = skin & head & (T.th > 0.6)
    for rr in (0.03, 0.055, 0.08):
        CT.glow_line(T, C, zone, tone, glow, throat, dsac - rr, width=0.004, core=4)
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
