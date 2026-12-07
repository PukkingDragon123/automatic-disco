"""GROVEBACKER (titan): a thirty-metre armoured browser carrying a wood on its back, modelled at a working size (about
4.8 m) and grown to its bestiary length at runtime (manifest `scale`). A barrel trunk with a sagging belly under a
back-shield of seven bands of bone, each band's front standing proud over the one ahead of it, the skirt of marginal
scutes scalloped and turned down over the flanks; a short wrinkled neck drawn back under the shield's nuchal hood; a
heavy browsing skull with a hooked horny beak, small sunk eyes (horizontal pupils) under a plated brow, a pair of horns
swept back from the brow; elephantine pillar legs with five thick nails, tortoise scales down the fronts of the
forelegs; a stubby ringed tail.

The hide is pebbled stone grey, wrinkled at the neck and the joints, pale beneath, healed scars raked across the
flanks; mud is caked to the knees from the last wallow. Soil has gathered in the crevice behind every band: a cushion
of earth and moss in each, roots gripping out over the plates, and the runtime grows the region's own trees, saplings
and ferns there (manifest `grove`; titans/index.ts growGrove). Moss covers the shield's crown, lichen rosettes in ochre
and sage crust the bare bone and the flanks. At night the moss's spore capsules are points of green light, a lit thread
rings each soil cushion and a light sits in every marginal scute along the skirt.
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

ZONE_COLORS = dict(glow=('malachite', 5), skin=('soil', 2), keratin=('basalt', 2), nose=('basalt', 1), mouth=('flesh', 1),
                   inner=('sage', 4), pad=('soil', 1), rim=('basalt', 1), sclera=('hide', 2), pupil=('ink', 0), dark=('basalt', 0),
                   teeth=('bone', 4), horn=('bone', 2), scar=('ochre', 4))
PROOF = dict(base=('stone', 3), belly=('sand', 3), pattern=('stone', 2), accent=('moss', 4), eye=('ochre', 4))
SHADE = dict(counter=0.5, legs=0.6, tail=0.4, ao=1.7, ears=0.0)
TEX = 1024
# the bestiary length (design.ts bodyLength at the species' own sliders: quadruped size 1, len 0.8, form.scale 6.5)
LENGTH = 4.2 * (0.85 + 0.3 * 0.8) * 6.5
SHELL = dict(r0=RINGS['HS0'] - 1, r1=RINGS['FS1'] + 1, k=8, thick=0.2, lift=0.45)
SEATS = []          # (pos, up, bone, size (m at full scale), kind), filled by parts()


def build():
    B = Beast('grovebacker')
    S = B.S
    tailtip, tailroot = V(0, 1.02, -2.28), V(0, 1.62, -1.62)
    rump, loin, chest = V(0, 1.86, -1.2), V(0, 1.96, -0.3), V(0, 1.86, 0.6)
    nb, poll, nose = V(0, 1.6, 1.22), V(0, 1.5, 1.6), V(0, 1.16, 2.14)
    B.axis = [tailtip, V(0, 1.36, -1.98), tailroot, rump, loin, chest, nb, V(0, 1.56, 1.42), poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 2.5, -1.3), V(0, 2.72, -0.3), V(0, 2.6, 0.65)], [0.32, 0.34, 0.32], k=0.3)        # the spine under the dome
    S.ell(V(0, 1.88, -0.28), (0.86, 0.84, 1.42), k=0.25)                                             # barrel
    S.ell(V(0, 1.5, -0.22), (0.8, 0.64, 1.14), k=0.3)                                                # belly, sagging
    S.ell(V(0, 1.86, -1.25), (0.66, 0.64, 0.52), k=0.2)                                              # pelvis
    S.ell(V(0, 1.78, 0.74), (0.64, 0.66, 0.56), k=0.2)                                               # chest
    B.mass(V(0.54, 1.96, -1.3), V(0.66, 1.2, -1.02), 0.28, 0.34, up=(0, 0, 1), k=0.18, both=True)   # haunches
    B.mass(V(0.5, 2.1, 0.56), V(0.64, 1.42, 0.8), 0.24, 0.32, up=(0, 0, 1), k=0.18, both=True)      # shoulders
    S.chain([V(0, 1.74, 0.98), V(0, 1.62, 1.3), V(0, 1.54, 1.56)], [0.5, 0.38, 0.3], k=0.16)        # short thick neck
    S.chain([V(0, 1.42, 1.06), V(0, 1.3, 1.44)], [0.3, 0.2], k=0.12)                                 # dewlap and throat
    S.chain([tailroot, V(0, 1.36, -1.98), tailtip], [0.24, 0.17, 0.1], k=0.08)
    skull(B, poll, nose,
          cranium=dict(w=0.25, h=0.21, l=0.22, at=0.25, u=0.035),
          muzzle=dict(w0=0.21, h0=0.22, w1=0.13, h1=0.16, at0=0.45, u0=0.0, u1=-0.012),
          jaw=dict(drop=0.21, w=0.17, r0=0.075, r1=0.06, angle_at=0.3, chin_at=0.92, chin_drop=0.6),
          eye=dict(at=0.38, up=0.075, out=0.175, r=0.026, fwd=0.25, pupil='h', canthus=40, upper=30, lower=26, open=0.88, seat=0.35),
          nose_pad=dict(at=0.96, u=0.01, w=0.09, h=0.08, l=0.05),
          brow=0.85, cheek=1.0, k=0.06)
    hd = B.marks['head']
    for s in (1, -1):
        S.ell(hd['A'](0.3, 0.12, 0.15 * s), (0.08, 0.07, 0.09), k=0.05)          # the horns' cores on the brow
        S.ell(hd['A'](0.55, -0.02, 0.17 * s), (0.05, 0.08, 0.12), k=0.05)        # the cheek flanges
    B.marks['mouth'] = hd['A'](0.82, -0.1)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 1.88, -0.45)
    B.marks['pivots'] = [dict(at=V(0, 1.2, -1.75), near=tailroot, win=0.25)]
    fore = Limb('fore', [V(0.62, 1.55, 0.76), V(0.63, 1.04, 0.63), V(0.61, 0.44, 0.73), V(0.61, 0.15, 0.75), V(0.61, 0.0, 0.94)],
                [0.35, 0.25, 0.2, 0.21, 0.23], 'pillar', emerge=0.7, end=V(0.61, 0.19, 0.76))
    hind = Limb('hind', [V(0.58, 1.62, -1.15), V(0.65, 1.04, -0.95), V(0.61, 0.49, -1.15), V(0.61, 0.15, -1.1), V(0.61, 0.0, -0.93)],
                [0.38, 0.28, 0.21, 0.21, 0.23], 'pillar', emerge=0.72, end=V(0.61, 0.19, -1.1))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g, h = 'limb:f' + ('l' if s > 0 else 'r'), 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.63 * s, 1.1, 0.64), V(0.61 * s, 0.58, 0.71), 0.23, 0.24, up=(0, 0, 1), k=0.1, group=g)
        S.ell_ab(V(0.65 * s, 0.99, -0.98), V(0.62 * s, 0.6, -1.12), 0.24, 0.26, up=(0, 0, 1), k=0.1, group=h)
    B.params.update(sock_w=1.0)
    return B


def _shell_weights(V_, K):
    """the shield rides the spine: hips behind, chest ahead, blended over the middle"""
    zh = K.pos[K.names.index('hips')][2]
    zc = K.pos[K.names.index('chest')][2]
    W = []
    for p in np.atleast_2d(V_):
        t = float(np.clip((p[2] - zh) / max(zc - zh, 1e-3), 0, 1))
        W.append({'hips': 1 - t, 'chest': t} if 0 < t < 1 else ({'hips': 1.0} if t <= 0 else {'chest': 1.0}))
    return W


def _bands():
    edges = np.linspace(SHELL['r0'], SHELL['r1'], 8).round().astype(int)
    return [(int(edges[i]), int(edges[i + 1])) for i in range(len(edges) - 1)]


def _shell_at(P, N, T, r, k, t, extra=0.0):
    """a point on a band's top at ring r, step k (t: 0 at its rear edge .. 1 at its front), and the hide's normal"""
    v = PT._ring_v(T, r, k)
    edge = abs(k) / SHELL['k']
    off = SHELL['thick'] * (1 + SHELL['lift'] * t) * (1 - 0.35 * edge ** 3) + extra
    return P[v] + N[v] * off, N[v]


def _cushion(c, up, R, h, seed, seg=12, rings=4):
    """a low cushion of soil sunk into a crevice: a lumpy dome of radius R standing h proud, its foot below the
    surface. vt 0 at the foot .. 1 on the crown"""
    up = nrm(up)
    a = nrm(np.cross(up, np.array([0.0, 0.0, 1.0])))
    b = np.cross(up, a)
    rng = np.random.default_rng(seed)
    wob = 1 + (rng.random(seg) - 0.5) * 0.35
    V_, vt = [], []
    lev = [(-0.9, 1.04)] + [(math.sin(i / rings * math.pi / 2), math.cos(i / rings * math.pi / 2)) for i in range(rings)]
    for hi, (y, rr) in enumerate(lev):
        for j in range(seg):
            ph = 2 * math.pi * j / seg
            q = R * rr * wob[j] * (1 + 0.08 * math.sin(ph * 3 + seed))
            V_.append(c + (a * math.cos(ph) + b * math.sin(ph)) * q + up * h * y)
            vt.append(max(0.0, y))
    V_.append(c + up * h * 1.02)
    vt.append(1.0)
    F = []
    for i in range(len(lev) - 1):
        for j in range(seg):
            p0, p1 = i * seg + j, i * seg + (j + 1) % seg
            F.append((p0, p1, p1 + seg, p0 + seg))
    top = (len(lev) - 1) * seg
    for j in range(seg):
        F.append((top + j, top + (j + 1) % seg, len(V_) - 1))
    return np.array(V_), F, np.array(vt)


def parts(B, F, K):
    out = []
    P, N, T = F.info['Pc'], F.info['Nc'], F.T
    # the back-shield: seven shingled bands of bone from the croup to the withers, the skirt turned down over the flanks
    rings = _bands()
    V_, Fc, vt, fl = PT.bands(P, N, T, rings, SHELL['k'], SHELL['thick'], lift=SHELL['lift'], rim=0.09, flare_up=0.0)
    Fc = PT.orient_out(B.S, V_, Fc)
    sh = PT.Part('shell', V_, Fc, None, 'shell', 'back', weights=_shell_weights(V_, K), dens=1.0)
    sh.vtag = vt
    out.append(sh)
    # five thick nails on each pillar foot
    for key in ('f', 'h'):
        lb = B.limbs[key]
        pair = 0 if key == 'f' else 1
        V_, Fc, tags = PT.paw(lb, 1, toes=5, toe_len=0.1, toe_r=0.075, claw=0.085, spread=0.72, claw_curve=0.2)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % pair, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    # swept brow horns: out from the brow, back along the head and a little down, the tips lifting
    hd = B.marks['head']
    f, u, o = CV._crown_frame(B)
    root = hd['A'](0.3, 0.14, 0.15)
    hv, hf, ht = WL.horns(root, nrm(f * 0.75 - o * 0.6), nrm(u * 0.55 + o * 0.25), nrm(o + f * 0.2), 0.62, 0.07, 'scimitar')
    hp = PT.Part('hornl', hv, hf, 'head', 'misc', 'head', dens=1.3)
    hp.vtag = WL.vtag(WL.HORN, ht)
    out += [hp, hp.mirrored('hornr')]
    # the hooked upper beak: a horny hook over the front of the muzzle
    tip = hd['A'](0.9, 0.035)
    bv, bf = PT.nail(tip, nrm(hd['f'] * 0.7 - hd['up'] * 0.7), hd['up'], 0.17, 0.13, 0.08, curve=0.9, hooked=True)
    bp = PT.Part('beak', bv, bf, 'head', 'misc', 'head', dens=1.3)
    bp.vtag = WL.vtag(WL.CLUB, np.linspace(0, 0.99, len(bv)))
    out.append(bp)
    # the grove's ground: a cushion of soil in the crevice behind each band's proud front, two or three per crevice,
    # roots gripping out from it over the plates; the runtime plants trees, saplings and ferns on them
    SEATS.clear()
    rng = np.random.default_rng(11)
    soil, roots, sW, rW = [], [], [], []
    nb = len(rings)
    for bi in range(1, nb):
        r0, r1 = rings[bi]
        rr = min(r0 + 1, r1)
        t = (rr - r0) / max(1, r1 - r0)
        crown = 0 < bi < nb - 1
        spots = [(0, 1.0 if crown else 0.65, 'tree' if crown and bi % 2 else 'young')]
        spots += [(s * 4, 0.5, 'sapling' if (bi + (s > 0)) % 2 else 'fern') for s in (1, -1)]
        spots += [(s * 7, 0.32, 'fern' if (bi + (s > 0)) % 3 else 'sapling') for s in (1, -1)]
        for k, sz, kind in spots:
            c, n = _shell_at(P, N, T, rr, k, t, -0.03)
            up = nrm(n * 0.35 + np.array([0, 1.0, 0]))
            R = 0.07 + sz * 0.11
            seed = bi * 13 + k + 40
            cv, cf, cvt = _cushion(c, up, R, 0.015 + sz * 0.02, seed)
            soil.append((cv, cf, cvt))
            # roots: out from the cushion over the band ahead and the band behind, then down their slopes
            nr = {'tree': 6, 'young': 4, 'sapling': 2, 'fern': 0}[kind]
            for j in range(nr):
                ang = j / nr * 2 * math.pi + rng.random() * 0.8
                dk, dr = math.cos(ang) * (2.2 + sz * 2.5), math.sin(ang) * (1.4 + sz * 1.2)
                pts = []
                for q in (0.0, 0.35, 0.7, 1.0):
                    rq = int(np.clip(round(rr + dr * q), SHELL['r0'], SHELL['r1']))
                    kq = int(np.clip(round(k + dk * q), -SHELL['k'], SHELL['k']))
                    bq = max(i for i, (a, _) in enumerate(rings) if a <= rq) if rq >= rings[0][0] else 0
                    a0, a1 = rings[bq]
                    pq, nq = _shell_at(P, N, T, rq, kq, (rq - a0) / max(1, a1 - a0), -0.004 - 0.02 * q)
                    pts.append(pq + up * (0.03 if q == 0 else 0.0))
                path = WL._curve(pts, 7)
                rv, rf, rvt = WL._tube(path, [(0.03 + sz * 0.025) * (1 - 0.75 * i / 6) for i in range(7)], m=6, flat=0.45)
                roots.append((rv, rf, rvt))
            size = {'tree': 6.5 + sz * 3.5 + rng.random() * 2, 'young': 3 + sz * 1.5 + rng.random(),
                    'sapling': 1.4 + rng.random() * 0.6, 'fern': 0.8 + rng.random() * 0.4}[kind]
            w = _shell_weights(c, K)[0]
            SEATS.append((c + up * 0.02, up, max(w, key=w.get), size, kind))
    V_, Fc, vt = WL._merge(soil)
    sp = PT.Part('soil', V_, Fc, None, 'misc', 'back', weights=_shell_weights(V_, K), dens=1.0)
    sp.vtag = WL.vtag(WL.GILL, vt)
    out.append(sp)
    V_, Fc, vt = WL._merge(roots)
    rp = PT.Part('roots', V_, Fc, None, 'misc', 'back', weights=_shell_weights(V_, K), dens=0.8)
    rp.vtag = WL.vtag(WL.QUILL, vt)
    out.append(rp)
    return out


def manifest(B, F, K, P):
    """the titan's scale (the model is built at a working size) and its grove seats"""
    L = float(np.ptp(P[:, 2]))
    k = LENGTH / L
    R = lambda v: [round(float(x), 4) for x in v]  # noqa: E731
    return dict(scale=round(k, 3), grove=[dict(bone=b, pos=R(p), up=R(u), size=round(s / k, 3), kind=kind) for p, u, b, s, kind in SEATS])


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = VR.scaly_paint(T, C, cell=0.045, pupil='h', iris=0.85, belly_scutes=0.0)
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    R = T.R
    trunk = skin & ~head & (T.lf < 0)
    # wrinkles: deep folds ringing the neck and the legs' joints, finer creases over the flanks
    wr = fbm(R * 20, 2, 4)
    neck = skin & (T.reg == RID['neck'])
    fold = np.sin(R[:, 2] / 0.035 + wr * 5) > 0.5
    tone[neck & fold] -= 1
    joint = skin & (T.lf > 0.2) & (T.lf < 0.65)
    jf = np.sin(R[:, 1] / 0.03 + wr * 4) > 0.55
    tone[joint & jf] -= 1
    # the forelegs' fronts: big overlapping tortoise scales
    fl = skin & (T.reg == RID['fore']) & (R[:, 2] > 0.72) & (T.lf > 0.3)
    F1, F2, cid = worley(R / np.array([0.07, 0.05, 0.07]), 41)
    tone[fl] = CT.quant((cid[fl] - 0.5) * 0.6 + 0.6 - (np.clip(F2 - F1, 0, 1)[fl] < 0.12) * 1.8 - np.clip(F1[fl] - 0.3, 0, 1) * 1.2, T.dither[fl])
    # the plated brow: big bony plates over the skull's top, dark seams between
    brow = skin & head & (u > 0.03) & (t < 0.72)
    Fb, F2b, cb = worley(R / 0.05, 51)
    tone[brow] = CT.quant((cb[brow] - 0.5) * 0.8 + 0.4 + np.clip(1 - Fb[brow] * 1.4, 0, 1) * 0.6 - (np.clip(F2b - Fb, 0, 1)[brow] < 0.1) * 2.0, T.dither[brow])
    # the beak: dark horn over the jaws' front, the cutting edges worn pale
    bk = skin & head & (t > 0.8) & (np.abs(T.th - 0.5) < 0.32)
    zone[bk] = Z['keratin']
    tone[bk] = CT.quant((vnoise(R * np.array([60, 260, 60]), 3)[bk] - 0.5) * 1.4 + 0.3, T.dither[bk])
    tone[bk & (np.abs(T.th - 0.5) < 0.04)] = 2
    # healed scars: a raked flank, a gouge across the thigh (pale puckered lines)
    for s0, s1, th0, th1 in ((0.36, 0.5, 0.3, 0.55), (0.38, 0.52, 0.36, 0.61), (0.4, 0.54, 0.42, 0.67), (0.2, 0.3, 0.42, 0.58)):
        d = CT.line_dist(T, trunk, s0, s1, th0, th1, n=12)
        sc = trunk & (d < 0.012)
        zone[sc] = Z['belly']
        tone[sc] = CT.quant(1.2 - d[sc] / 0.012, T.dither[sc])
        tone[trunk & (d >= 0.012) & (d < 0.02)] -= 1
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    # the ringed tail
    tail = skin & (T.reg == RID['tail'])
    ring = np.sin(T.s * 2 * np.pi * 45) > 0.3
    tone[tail & ring] -= 1
    # mud caked to the knees from the last wallow: a ragged tide line, clumped and cracked below it, splashes above
    foot = T.tag == C['TAGS'].index('foot')
    top = 0.62 + 0.12 * np.sin(R[:, 2] * 3.1 + np.abs(R[:, 0]) * 4.3) + (fbm(R * 6, 2, 61) - 0.5) * 0.3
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
    # lichen rosettes over the flanks and the shoulders (ochre and sage), each a disc with a paler ragged rim
    Fl, F2l, cl = worley(R / 0.06, 71)
    ros = (trunk | (skin & (T.lf > 0) & (R[:, 1] > top))) & (fbm(R / 0.4, 2, 73) > 0.55) & (Fl < 0.3) & (cl > 0.72) & (T.N[:, 1] > -0.2)
    zone[ros] = np.where(cl[ros] > 0.9, Z['scar'], Z['inner'])
    tone[ros] = np.where(Fl[ros] > 0.22, 1, np.where(Fl[ros] < 0.08, 0, -1))
    # ------------------------------------------------ the shield: bone bands of rosette osteoderms, mossed over
    sh = T.tag == C['TAGS'].index('shell')
    F1, F2, cid = worley(R / 0.08, 17)
    ros_ = np.clip((F2 - F1) * 4, 0, 1)
    zone[sh] = Z['horn']
    tone[sh] = CT.quant((cid[sh] - 0.5) * 1.4 - (ros_[sh] < 0.25) * 2 + (T.N[sh, 1] - 0.5) * 0.8, T.dither[sh])
    lip = sh & (T.vt > 0.5)
    tone[lip] -= 2
    # the skirt: a row of marginal scutes round the rim, each a scallop with a dark seam, a light in each
    skirt = sh & ~lip & (T.N[:, 1] < 0.25)
    mz = R[:, 2] / 0.16
    seam = np.abs((mz % 1) - 0.5) > 0.44
    tone[skirt & seam] = -3
    mc = skirt & ~seam & (np.abs((mz % 1) - 0.5) < 0.1) & (T.N[:, 1] < 0.05) & (T.N[:, 1] > -0.25)
    glow[mc] = np.maximum(glow[mc], 4)
    # moss: over the shield's crown and down into the grooves between the plates, cushions lit on their crowns
    warp = np.stack([fbm(R / 0.2, 2, 41), fbm(R / 0.2 + 5.3, 2, 42), fbm(R / 0.2 + 9.1, 2, 43)], 1) - 0.5
    cover = fbm(R / 0.42 + warp * 0.8, 3, 9) + (T.N[:, 1] - 0.4) * 0.6 + (ros_ < 0.3) * 0.08
    Fc, F2c, cc = worley((R + warp * 0.03) / 0.03, 44)
    moss = sh & (cover > 0.5) & ~lip
    moss |= sh & ~moss & (cover > 0.44) & (Fc < 0.32) & ~lip
    zone[moss] = Z['accent']
    crown = 1 - np.clip(Fc / 0.5, 0, 1)
    crev = np.clip(1 - (F2c - Fc) / 0.1, 0, 1)
    strand = vnoise(R / np.array([0.004, 0.012, 0.004]), 45)
    tone[moss] = CT.quant(crown[moss] * 1.8 - 0.7 - crev[moss] * 1.5 + (strand[moss] - 0.5) * 0.9 + (cc[moss] - 0.5) * 0.8, T.dither[moss])
    # lichen on the bare bone: pale rosettes and ochre cups
    bare = sh & ~moss & ~lip
    Fl2, _, cl2 = worley(R / 0.035, 46)
    lr = bare & (Fl2 < 0.34) & (cl2 > 0.6) & (cover > 0.25)
    zone[lr] = np.where(cl2[lr] > 0.85, Z['scar'], Z['horn'])
    tone[lr] = np.where((Fl2[lr] > 0.24) | (Fl2[lr] < 0.08), 2, 1)
    # the moss's spore capsules: clean points of light standing on the cushions' crowns, evenly scattered
    spore = moss & (Fc < 0.11) & (cc > 0.72) & (cover > 0.56)
    tone[spore] = 2
    glow[spore] = 5
    glow[moss & ~spore & (Fc < 0.2) & (cc > 0.72) & (cover > 0.56)] = 2
    # ------------------------------------------------ the soil cushions and the roots
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    fr = T.vt - kind
    so = misc & (kind == WL.GILL)
    zone[so] = Z['skin']
    tone[so] = CT.quant((vnoise(R / 0.012, 81)[so] - 0.5) * 1.6 - (1 - fr[so]) * 1.0, T.dither[so])
    mtop = so & (fr > 0.45) & (fbm(R / 0.03, 2, 83) > 0.38)
    zone[mtop] = Z['accent']
    tone[mtop] = CT.quant(fr[mtop] * 1.6 - 0.4 + (vnoise(R / 0.008, 84)[mtop] - 0.5), T.dither[mtop])
    ring_ = so & (np.abs(fr - 0.3) < 0.05)
    glow[ring_] = np.maximum(glow[ring_], 3)
    rt = misc & (kind == WL.QUILL)
    zone[rt] = Z['pad']
    bark = vnoise(R * np.array([400, 60, 400]), 85)
    tone[rt] = CT.quant((bark[rt] - 0.5) * 2.0 + 0.2 - fr[rt] * 0.8, T.dither[rt])
    # the horns: dark horn, ridged with growth rings, worn paler toward the tips
    hn = misc & (kind == WL.HORN)
    zone[hn] = Z['keratin']
    tone[hn] = CT.quant(fr[hn] * 1.8 - 0.6 - (np.sin(fr * 60) > 0.6)[hn] * 1.0, T.dither[hn])
    bkm = misc & (kind == WL.CLUB)
    zone[bkm] = Z['keratin']
    tone[bkm] = CT.quant(0.2 + fr[bkm] * 0.8, T.dither[bkm])
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """display: the bulk swells and the neck stretches out of the hood"""
    return np.zeros_like(P)
