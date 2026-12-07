"""FANFIN WADER: a tall coral-skinned wader (2.6 m to the crown) come down from the lungfish-lizards: smooth wet skin
dappled darker on the back, a pale belly, long cloven-hoofed legs, a long rising neck and a small head with a soft
sieving snout. Behind each jaw a fan of skin on fine rays lies folded along the neck; in display (and to cool its
blood) it spreads them into two teal collars, their rays tipped with light, and a second fan opens at the tail tip.
A lateral line of small glowing pores runs from the gill slits to the tail, like the fish it came from.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('glowTeal', 3), skin=('coral', 3), keratin=('basalt', 1), nose=('coral', 2), mouth=('flesh', 1), inner=('flesh', 3),
                   pad=('basalt', 1), rim=('basalt', 1), sclera=('basalt', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('basalt', 1), scar=('hide', 3))
NECK = [V(0, 1.62, 0.42), V(0, 2.0, 0.72), V(0, 2.34, 0.95), V(0, 2.56, 1.08)]


def build():
    B = Beast('fanfin')
    S = B.S
    tailtip, tailroot = V(0, 0.82, -1.5), V(0, 1.4, -0.74)
    rump, loin, chest = V(0, 1.44, -0.6), V(0, 1.5, -0.15), V(0, 1.52, 0.28)
    nb, poll, nose = V(0, 1.64, 0.5), V(0, 2.6, 1.12), V(0, 2.38, 1.56)
    B.axis = [tailtip, V(0, 1.12, -1.15), tailroot, rump, loin, chest, nb, NECK[1], NECK[2], poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 1.56, -0.62), V(0, 1.62, -0.15), V(0, 1.66, 0.3)], [0.12, 0.13, 0.14], k=0.08)      # the back
    S.ell(V(0, 1.42, -0.14), (0.27, 0.3, 0.55), k=0.1)                                                # barrel
    S.ell(V(0, 1.44, 0.3), (0.24, 0.33, 0.27), k=0.08)                                                # deep keeled chest
    S.ell(V(0, 1.44, -0.6), (0.23, 0.24, 0.21), k=0.06)                                               # pelvis
    B.mass(V(0.19, 1.62, 0.34), V(0.23, 1.18, 0.32), 0.11, 0.14, up=(0, 0, 1), k=0.06, both=True)    # shoulders
    B.mass(V(0.17, 1.5, -0.62), V(0.23, 1.08, -0.47), 0.12, 0.16, up=(0, 0, 1), k=0.06, both=True)   # haunches
    S.chain(NECK, [0.19, 0.12, 0.1, 0.085], k=0.06)                                                    # the neck
    S.chain([tailroot, V(0, 1.12, -1.15), tailtip], [0.085, 0.055, 0.028], k=0.03)
    skull(B, poll, nose,
          cranium=dict(w=0.085, h=0.085, l=0.1, at=0.18, u=0.012),
          muzzle=dict(w0=0.072, h0=0.072, w1=0.046, h1=0.038, at0=0.38, u0=-0.006, u1=-0.014),
          jaw=dict(drop=0.06, w=0.062, r0=0.022, r1=0.016, angle_at=0.2, chin_at=0.92, chin_drop=0.5),
          eye=dict(at=0.27, up=0.036, out=0.076, r=0.027, fwd=0.25, pupil='round', canthus=30, upper=28, lower=26, open=0.96),
          nose_pad=dict(at=0.97, u=-0.008, w=0.026, h=0.02, l=0.016),
          brow=0.35, cheek=0.55, k=0.02)
    hd = B.marks['head']
    # the soft snout: a fleshy overhang of the upper lip past the jaw (it sieves the shallows)
    S.ell(hd['A'](0.86, -0.02), (0.05, 0.03, 0.06), k=0.03)
    # the fans' roots: a fleshy ridge behind each jaw angle
    for s in (1, -1):
        S.ell_ab(hd['A'](0.04, -0.035, 0.062 * s), hd['A'](0.2, -0.05, 0.06 * s), 0.022, 0.03, up=(0, 1, 0), k=0.02)
    B.marks['mouth'] = hd['A'](0.92, -0.045)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.52, -0.36)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.21, 1.42, 0.34), V(0.24, 0.96, 0.24), V(0.21, 0.5, 0.37), V(0.21, 0.13, 0.39), V(0.21, 0.0, 0.46)],
                [0.13, 0.085, 0.05, 0.045, 0.05], 'hoof', emerge=0.72, end=V(0.21, 0.14, 0.39))
    hind = Limb('hind', [V(0.19, 1.4, -0.6), V(0.24, 0.94, -0.38), V(0.21, 0.52, -0.72), V(0.21, 0.13, -0.66), V(0.21, 0.0, -0.59)],
                [0.15, 0.095, 0.055, 0.045, 0.05], 'hoof', emerge=0.74, end=V(0.21, 0.14, -0.66))
    B.limb('f', fore)
    B.limb('h', hind)
    B.params.update(sock_w=1.0)
    return B


def _frill(B):
    """one collar fan (the +X side): nine rays of skin from the jaw angle, folded back along the neck at rest; the
    display spreads them into a half-disc standing out from the side of the head"""
    hd = B.marks['head']
    f, up = hd['f'], hd['up']
    side = np.array([1.0, 0, 0])
    base = hd['A'](0.1, -0.04, 0.072)
    back = nrm(NECK[1] - NECK[3])                   # down the neck
    rays, L, m = 9, 0.5, 5
    V_, F_, vt, fl, W = [], [], [], [], []
    for i in range(rays):
        a = i / (rays - 1)                          # 0 the lowest ray .. 1 the highest
        ang = (a - 0.45) * 2.4                      # the spread fan's arc round the side axis
        fold = nrm(back + side * 0.2 + up * (a - 0.5) * 0.9)
        spread = nrm(side * 1.0 + nrm(-f * np.cos(ang) * 0.9 + up * np.sin(ang)) * 0.75)
        rl = L * (0.75 + 0.25 * np.sin(np.pi * a))
        for j in range(m):
            t = j / (m - 1)
            o = base + up * (a - 0.5) * 0.07
            p = o + fold * rl * t + side * 0.012 * t
            pe = o + spread * rl * t
            V_.append(p)
            fl.append(pe - p)
            vt.append(t)
            W.append({'head': 1.0 - 0.55 * t, 'neck1': 0.55 * t})
    for i in range(rays - 1):
        for j in range(m - 1):
            a, b = i * m + j, (i + 1) * m + j
            F_.append((a, a + 1, b + 1, b))
    n = len(V_)
    V2 = [v - side * 0.005 for v in V_]
    F2 = [tuple(reversed([x + n for x in q])) for q in F_]
    return np.array(V_ + V2), F_ + F2, np.array(vt + vt), np.array(fl + fl), W + W


def _tail_fan(F):
    """the tail fan: seven rays from the tail tip, folded along it at rest, spread upright like a fish's fin"""
    P, T = F.info['Pc'], F.T
    tip = P[T.index[('tailtip',)]]
    back = nrm(tip - P[T.index[('ring', 2, 0)]])
    side = np.array([1.0, 0, 0])
    up = nrm(np.cross(back, side))
    if up[1] < 0:
        up = -up
    rays, L, m = 7, 0.42, 4
    V_, F_, vt, fl = [], [], [], []
    base0 = tip - back * 0.1
    for i in range(rays):
        a = i / (rays - 1) - 0.5
        fold = nrm(back + up * a * 0.6)
        spread = nrm(back * 0.55 + up * a * 2.0)
        for j in range(m):
            t = j / (m - 1)
            p = base0 + fold * L * t
            V_.append(p)
            fl.append(base0 + spread * L * t * (0.85 + 0.3 * (0.5 - abs(a))) - p)
            vt.append(t)
    for i in range(rays - 1):
        for j in range(m - 1):
            a, b = i * m + j, (i + 1) * m + j
            F_.append((a, b, b + 1, a + 1))
    n = len(V_)
    V2 = [v - side * 0.005 for v in V_]
    F2 = [tuple(reversed([x + n for x in q])) for q in F_]
    return np.array(V_ + V2), F_ + F2, np.array(vt + vt), np.array(fl + fl)


def parts(B, F, K):
    out = []
    V_, Fc, vt, fl, W = _frill(B)
    fr = PT.Part('frilll', V_, Fc, None, 'misc', 'head', weights=W, dens=1.3)
    fr.vtag = vt
    fr.flare = fl
    out += [fr, fr.mirrored('frillr')]
    V_, Fc, vt, fl = _tail_fan(F)
    tf = PT.Part('tailfan', V_, Fc, 'tail3', 'misc', 'tail', dens=1.2)
    tf.vtag = vt
    tf.flare = fl
    out.append(tf)
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.hoof(lb, 1, toe_slope=0.6, split=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, hair=0.004, hair_len=1.0, muzzle_at=0.7, muzzle_dark=0.0, iris=0.93,
                                         pupil='round', iris_lift=1, lash=False, orbit=0.7, lid='amphibian')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    skin = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # smooth wet skin: a fine even grain with soft folds, a wet sheen of lighter texels on top
    gran = vnoise(T.R / 0.004, 3)
    fold = fbm(T.R / 0.05, 3, 5)
    tone[skin] = CT.quant((gran[skin] - 0.5) * 0.9 + (fold[skin] - 0.5) * 1.2 + np.clip(T.N[skin, 1], 0, 1) * 0.6, T.dither[skin])
    # pale belly and throat
    bel = skin & (T.th > 0.64) & (T.lf < 0)
    zone[bel] = Z['belly']
    # the dapple: darker rounded blotches on the back and flanks, fading down the sides
    F1, F2, cid = worley(T.R / 0.075, 23)
    sp = skin & ~bel & (F1 < 0.42 + (0.45 - T.th) * 0.5) & (T.th < 0.55) & ~head
    zone[sp] = Z['pattern']
    tone[sp] = CT.quant((gran[sp] - 0.5) * 0.8 - (F1[sp] < 0.2) * 0.6, T.dither[sp])
    # the soft snout: darker, moist, finely pitted
    sn = head & (t > 0.9) & skin
    tone[sn] -= 1
    # the lateral line: a fine glowing line along each flank from behind the head to the tail, a brighter pore every
    # hand's breadth along it
    trunk_ = skin & ~head & (T.lf < 0)
    ld = CT.line_dist(T, trunk_, 0.08, 0.8, 0.46, 0.44)
    CT.glow_line(T, C, zone, tone, glow, trunk_, ld, width=0.006, core=3)
    CT.glow_marks(T, C, zone, tone, glow, trunk_, CT.row_points(T, trunk_, 0.1, 0.78, 0.46, 12, 0.44), radius=0.009)
    # gill slits: three dark arcs on the neck behind each fan root
    hd = B.marks['head']
    for k in range(3):
        g = skin & ~bel & (np.abs(np.linalg.norm((T.R - hd['A'](-0.05 - k * 0.07, -0.05)) * np.array([1, 1, 1]), axis=1) - 0.075) < 0.006) & (np.abs(T.R[:, 0]) > 0.05)
        zone[g] = Z['dark']
        # the slits' lips glow faintly
        gl_ = skin & ~bel & (np.abs(np.linalg.norm(T.R - hd['A'](-0.05 - k * 0.07, -0.05), axis=1) - 0.075) < 0.011) & ~g & (np.abs(T.R[:, 0]) > 0.05)
        glow[gl_] = np.maximum(glow[gl_], 2)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # the fans: teal skin between dark rays, rays and rims glowing at night
    fan = T.tag == C['TAGS'].index('misc')
    zone[fan] = Z['accent']
    vn = vnoise(T.R * 180, 4)
    tone[fan] = CT.quant((vn[fan] - 0.5) * 1.0 + (T.vt[fan] - 0.5) * 1.6, T.dither[fan])
    # the rays: the fine bony spines the skin is stretched between (distance to each ray's line, either side)
    V_, _, _, _, _ = _frill(B)
    R9 = V_[:len(V_) // 2].reshape(9, 5, 3)
    Q = T.R * np.array([1.0, 1, 1])
    Q[:, 0] = np.abs(Q[:, 0])
    dmin = np.full(T.n, 9.0)
    for r in range(9):
        a, b = R9[r, 0], R9[r, -1]
        ab = b - a
        q = np.clip(((Q - a) @ ab) / (ab @ ab), 0, 1)
        dmin = np.minimum(dmin, np.linalg.norm(Q - (a + np.outer(q, ab)), axis=1))
    ray = fan & (dmin < 0.007) & (T.R[:, 1] > 1.9)
    zone[ray] = Z['pattern']
    tone[ray] = 0
    rim = fan & (T.vt > 0.88)
    zone[rim] = Z['pattern']
    tone[rim] = 2
    glow[rim] = 6
    glow[fan & (T.vt > 0.8) & ~rim] = 2
    # a photophore at each ray's tip and a dotted line up each ray
    glow[fan & ray & (T.vt > 0.35) & (np.sin(T.vt * 40) > 0.3)] = 4
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the fan roots swell and the throat fills"""
    hd = B.marks['head']
    out = np.zeros_like(P)
    for s in (1, -1):
        c = hd['A'](0.12, -0.045, 0.062 * s)
        w = np.clip(1 - np.linalg.norm(P - c, axis=1) / 0.09, 0, 1)
        out += N * (w * 0.012)[:, None]
    return out
