"""MOSSBACK: a glyptodont-sized browser (4.4 m) under a domed back-shield of overlapping bone bands, grown over with
moss whose spores glow at night; a long dark muskox shag hangs from under the shield's rim to the knees; pillar legs on
broad round pads with blunt nails (an elephant's graviportal stance); a small, low head with a horny beak-edged lip,
small eyes, ears hidden in the shag; an armoured club of a tail.
"""
import numpy as np

from anat import Beast, Limb, skull, V, lerp
import parts as PT
import coat as CT
from paint import ZONES as Z, worley, vnoise, fbm
from topo import M, RINGS
from sdf import nrm

ZONE_COLORS = dict(glow=('malachite', 5), skin=('stone', 2), keratin=('bone', 2), nose=('basalt', 1), mouth=('flesh', 1), inner=('hide', 2),
                   pad=('basalt', 2), rim=('basalt', 1), sclera=('hide', 2), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('fur', 3), scar=('hide', 3))
SHAG = 0.16
SHELL = dict(r0=RINGS['HS0'] - 1, r1=RINGS['FS1'] + 1, k=10)


def build():
    B = Beast('mossback')
    S = B.S
    tailtip, tailroot = V(0, 1.0, -2.3), V(0, 1.72, -1.62)
    rump, loin, chest = V(0, 1.85, -1.2), V(0, 1.92, -0.3), V(0, 1.84, 0.6)
    nb, poll, nose = V(0, 1.6, 1.28), V(0, 1.38, 1.68), V(0, 1.12, 2.16)
    B.axis = [tailtip, V(0, 1.42, -2.0), tailroot, rump, loin, chest, nb, V(0, 1.5, 1.5), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 2.45, -1.3), V(0, 2.65, -0.3), V(0, 2.55, 0.65)], [0.3, 0.32, 0.3], k=0.3)        # the spine under the dome
    S.ell(V(0, 1.86, -0.25), (0.78, 0.8, 1.38), k=0.25)                                              # barrel
    S.ell(V(0, 1.55, -0.2), (0.74, 0.6, 1.1), k=0.3)                                                 # belly, hanging
    S.ell(V(0, 1.85, -1.25), (0.62, 0.62, 0.5), k=0.2)                                               # pelvis
    S.ell(V(0, 1.75, 0.75), (0.6, 0.62, 0.55), k=0.2)                                                # chest
    B.mass(V(0.5, 1.95, -1.3), V(0.62, 1.2, -1.0), 0.26, 0.32, up=(0, 0, 1), k=0.18, both=True)     # haunches
    B.mass(V(0.45, 2.1, 0.55), V(0.6, 1.45, 0.78), 0.22, 0.3, up=(0, 0, 1), k=0.18, both=True)      # shoulders
    S.chain([V(0, 1.72, 1.05), V(0, 1.55, 1.42), V(0, 1.4, 1.66)], [0.42, 0.3, 0.24], k=0.15)       # thick low neck
    S.chain([V(0, 1.4, 1.1), V(0, 1.25, 1.5)], [0.24, 0.17], k=0.12)                                 # dewlap and throat
    S.chain([tailroot, V(0, 1.42, -2.0), tailtip], [0.2, 0.15, 0.11], k=0.08)
    S.ell(V(0, 1.02, -2.28), (0.17, 0.16, 0.2), k=0.06)                                              # the club
    skull(B, poll, nose,
          cranium=dict(w=0.2, h=0.18, l=0.2, at=0.25, u=0.03),
          muzzle=dict(w0=0.17, h0=0.2, w1=0.12, h1=0.15, at0=0.45, u0=0.0, u1=-0.01),
          jaw=dict(drop=0.2, w=0.15, r0=0.07, r1=0.06, angle_at=0.3, chin_at=0.92, chin_drop=0.62),
          eye=dict(at=0.4, up=0.07, out=0.155, r=0.024, fwd=0.2, pupil='round', canthus=45, upper=30, lower=24, open=0.85),
          nose_pad=dict(at=0.96, u=0.0, w=0.11, h=0.1, l=0.07),
          brow=0.9, cheek=1.0, k=0.06)
    B.marks['mouth'] = B.marks['head']['A'](0.82, -0.09)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.86, -0.45)
    B.marks['pivots'] = [dict(at=V(0, 1.2, -1.75), near=tailroot, win=0.25)]
    fore = Limb('fore', [V(0.6, 1.55, 0.75), V(0.6, 1.05, 0.62), V(0.58, 0.45, 0.72), V(0.58, 0.14, 0.74), V(0.58, 0.0, 0.92)],
                [0.32, 0.23, 0.18, 0.19, 0.2], 'pillar', emerge=0.7, end=V(0.58, 0.18, 0.75))
    hind = Limb('hind', [V(0.56, 1.62, -1.15), V(0.62, 1.05, -0.95), V(0.58, 0.5, -1.15), V(0.58, 0.14, -1.1), V(0.58, 0.0, -0.94)],
                [0.36, 0.26, 0.19, 0.19, 0.2], 'pillar', emerge=0.72, end=V(0.58, 0.18, -1.1))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g, h = 'limb:f' + ('l' if s > 0 else 'r'), 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.6 * s, 1.1, 0.63), V(0.58 * s, 0.6, 0.7), 0.21, 0.22, up=(0, 0, 1), k=0.1, group=g)
        S.ell_ab(V(0.62 * s, 1.0, -0.98), V(0.59 * s, 0.6, -1.12), 0.22, 0.24, up=(0, 0, 1), k=0.1, group=h)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """the shag: long hair from under the shield rim down the flanks, the neck and the upper legs"""
    T = F.T
    d = np.zeros(T.n)
    F1, _, _ = worley(P / 0.35, 5)
    lump = 0.8 + 0.4 * (1 - np.clip(F1, 0, 1))
    for v, role in enumerate(T.roles):
        kind = role[0]
        if kind in ('ring', 'lip'):
            r, k = role[1], role[2]
            kk = min(k, M - k)
            th = kk / (M / 2)
            if RINGS['TR'] - 1 <= r < RINGS['PO']:
                w = 1.0
                if kk <= SHELL['k'] - 3 and SHELL['r0'] <= r <= SHELL['r1']:
                    w = 0.25                                  # under the shield: a thin felt
                if r >= RINGS['NB']:
                    w *= 0.85
                d[v] = SHAG * w * (1 - 0.4 * max(0.0, th - 0.8) / 0.2)
            elif RINGS['PO'] <= r < RINGS['EY0'] and th < 0.6:
                d[v] = SHAG * 0.5 * (1 - (r - RINGS['PO']) / 4)
        elif kind == 'limb':
            key = role[1][0]
            if key not in B.limbs:
                continue
            f = F.info['limb_path'][key][2][role[2] - 1]
            d[v] = SHAG * 0.8 * max(0.0, 1 - f / 0.55)
    return d * lump


def parts(B, F, K):
    out = []
    P, T = F.P, F.T
    from make import vertex_normals
    N = vertex_normals(P, T.faces)
    # the back-shield: seven shingled bands of bone from the croup to the withers, the rim flaring over the shag
    r0, r1 = SHELL['r0'], SHELL['r1']
    edges = np.linspace(r0, r1, 8).round().astype(int)
    rings = [(int(edges[i]), int(edges[i + 1])) for i in range(len(edges) - 1)]
    V_, Fc, vt, fl = PT.bands(P, N, T, rings, SHELL['k'], 0.16, lift=0.35, rim=0.12, flare_up=0.05)
    Fc = PT.orient_out(B.S, V_, Fc)
    sh = PT.Part('shell', V_, Fc, None, 'shell', 'back', weights=_shell_weights(V_, K), dens=1.0)
    sh.vtag = vt
    sh.flare = fl
    out.append(sh)
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.1, toe_r=0.07, claw=0.07, spread=0.7, claw_curve=0.2)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    return out


def _shell_weights(V_, K):
    """the shield rides the spine: hips behind, chest ahead, blended over the middle"""
    zh = K.pos[K.names.index('hips')][2]
    zc = K.pos[K.names.index('chest')][2]
    W = []
    for p in V_:
        t = np.clip((p[2] - zh) / max(zc - zh, 1e-3), 0, 1)
        W.append({'hips': float(1 - t), 'chest': float(t)} if 0 < t < 1 else ({'hips': 1.0} if t <= 0 else {'chest': 1.0}))
    return W


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CT.base_paint(T, C, staple=0.3, hair=0.012, hair_len=8.0, muzzle_at=0.7, muzzle_dark=1.0, iris=0.9,
                                         pupil='round', iris_lift=1, lash=False, orbit=1, shag=0.02, lid='reptile')
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    # the bare face and lower legs: grey, wrinkled hide
    face = head & (t > 0.55)
    legs = body & (T.lf > 0.5)
    hide = face | legs
    wr = vnoise(T.R * np.array([30, 120, 30]), 5)
    zone[hide] = Z['skin']
    tone[hide] = CT.quant((wr[hide] - 0.5) * 2.0 - 0.3, T.dither[hide])
    # the horny beak along the lip edges
    beak = head & (t > 0.86) & (zone != Z['mouth']) & (zone != Z['teeth'])
    zone[beak] = Z['horn']
    tone[beak] = CT.quant((vnoise(T.R * 200, 6)[beak] - 0.5) * 1.5 - 1.5, T.dither[beak])
    nos = head & (t > 0.93) & (x > 0.02) & (x < 0.06) & (u > 0.0) & (u < 0.06)
    zone[nos] = Z['nose']
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['skin'])
    # the armoured tail: rings of bony scutes
    tail = body & (T.reg == 1)
    ring = np.sin(T.s * 2 * np.pi * 60) > 0.2
    zone[tail] = Z['horn']
    tone[tail] = np.where(ring[tail], 0, -2)
    # ------------------------------------------------ the shield: keratin scutes over the bone bands, mossed in the grooves
    # Each of the seven bands carries a row of scutes as a tortoise's shell does: a vertebral scute astride the spine,
    # two costal scutes down each side and a marginal one on the flared rim. Each scute is dark horn at its seams,
    # stepped growth rings parallel to its edges, a paler amber areola toward its rear centre, and a fine keratin grain
    # running back along the band. Moss settles in the seams and the band's front groove and spreads over the oldest,
    # flattest crowns; lichen rosettes crust the bare horn beyond it.
    sh = T.tag == C['TAGS'].index('shell')
    zone[sh] = Z['horn']
    R_ = T.R
    zs = R_[sh, 2]
    z0, z1 = np.percentile(zs, 0.5), np.percentile(zs, 99.5)
    zn = np.clip((R_[:, 2] - z0) / max(z1 - z0, 1e-6), 0, 0.9999)
    nb = 7
    band = np.floor(zn * nb)
    ub = zn * nb - band                                    # 0 the band's rear lip .. 1 its front
    # the rim's height under each station: the shell's curvature centre, so the angle round it walks the rows
    ybot = np.zeros(T.n)
    for b in range(nb):
        mb = sh & (band == b)
        if mb.any():
            ybot[band == b] = np.percentile(R_[mb, 1], 3)
    ang = np.arctan2(np.abs(R_[:, 0]), np.maximum(R_[:, 1] - ybot + 0.25, 1e-3))
    amax = np.zeros(T.n)
    for b in range(nb):
        mb = sh & (band == b)
        if mb.any():
            amax[band == b] = np.percentile(ang[mb], 99)
    an = np.clip(ang / np.maximum(amax, 1e-3), 0, 1)       # 0 on the spine .. 1 at the rim's edge
    cuts = np.array([0.0, 0.2, 0.47, 0.76, 1.0001])          # vertebral | costal | costal | marginal
    col = np.clip(np.searchsorted(cuts, an, side='right') - 1, 0, 3)
    lo_, hi_ = cuts[col], cuts[col + 1]
    vb = np.where(col == 0, an / 0.2, (an - lo_) / (hi_ - lo_))
    # the costal seams zig a little band to band, as real scutes interlock
    wob = 0.06 * np.sin(band * 2.3 + 1.1)
    vb = np.clip(vb + np.where(col > 0, wob, 0), 0, 1)
    # distance to the scute's border in scute units (the vertebral one is a single scute either side of the spine)
    du = np.minimum(ub, 1 - ub)
    dv = np.where(col == 0, 1 - vb, np.minimum(vb, 1 - vb))
    de = np.minimum(du * 1.0, dv * 0.85)
    grain = vnoise(R_ / np.array([0.006, 0.006, 0.05]), 17)
    rings_ = (np.floor(de * 9.0) % 2 == 1) & (de > 0.08) & (de < 0.42)
    areola = np.clip((de - 0.3) / 0.15, 0, 1)
    t_sh = -0.6 + areola * 2.0 - rings_ * 0.9 + (grain - 0.5) * 0.8 + np.clip(T.N[:, 1], 0, 1) * 0.6 - (de < 0.05) * 1.8 - (col == 3) * 0.4
    tone[sh] = CT.quant(t_sh[sh], T.dither[sh], 0.3)
    seam = sh & (de < 0.035)
    lip = sh & (T.vt > 0.5)
    tone[lip] = np.minimum(tone[lip], 0) - 2
    F1, F2, cid = worley(T.R / 0.07, 17)
    ros = np.clip(1 - de / 0.12, 0, 1)
    # moss in the grooves and over the oldest crowns, thinning to tufts at its edge. Cushions: rounded tufts lit on
    # their crowns, dark in the crevices between them, a few straggling strands. Lichen crusts the bare horn beyond.
    warp = np.stack([fbm(T.R / 0.2, 2, 41), fbm(T.R / 0.2 + 5.3, 2, 42), fbm(T.R / 0.2 + 9.1, 2, 43)], 1) - 0.5
    cover = fbm(T.R / 0.42 + warp * 0.8, 3, 9) + (T.N[:, 1] - 0.45) * 0.4 + ros * 0.22
    Fc, F2c, cc = worley((T.R + warp * 0.03) / 0.028, 44)
    moss = sh & (cover > 0.66) & ~lip
    tuft = sh & ~moss & (cover > 0.56) & (Fc < 0.3) & ~lip
    moss |= tuft
    zone[moss] = Z['accent']
    crown = 1 - np.clip(Fc / 0.5, 0, 1)
    crev = np.clip(1 - (F2c - Fc) / 0.1, 0, 1)
    strand = vnoise(T.R / np.array([0.008, 0.02, 0.008]), 45)
    tone[moss] = CT.quant(crown[moss] * 1.8 - 0.7 - crev[moss] * 1.5 + (strand[moss] - 0.5) * 0.7 + (cc[moss] - 0.5) * 0.6, T.dither[moss], 0.3)
    lichen = sh & ~moss & ~lip & ~seam
    Fl, _, cl = worley(T.R / 0.03, 46)
    lr = lichen & (Fl < 0.34) & (cl > 0.8) & (cover > 0.4)
    tone[lr] = np.where((Fl[lr] > 0.24) | (Fl[lr] < 0.08), 2, 1)
    # spore capsules: clean glowing points standing on the cushions' crowns, evenly scattered
    sp = moss & (Fc < 0.11) & (cc > 0.72) & (cover > 0.56)
    tone[sp] = 2
    glow[sp] = 5
    glow[moss & ~sp & (Fc < 0.2) & (cc > 0.72) & (cover > 0.56)] = 2
    return zone, tone, glow


def flare(B, F, P, N, disp):
    return N * disp[:, None] * 0.5
