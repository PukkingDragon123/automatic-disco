"""CRAGSTRIDER (titan): a six-legged plated wanderer of the spine-line, twenty-five metres long, modelled at a working
size (about 5 m) and grown to its bestiary length at runtime (manifest `scale`). A long armoured barrel slung between
three pairs of columnar legs, each foot three blunt claws; eight keeled bands of basalt-dark bone over the back from
the croup to the withers, every band crowned with a row of blunt spikes; a low broad head under an armoured brow,
slit-pupilled eyes deep under it, a pair of hinged mandible blades at the jaw's corners closing across the mouth; a
heavy tail ending in a spiked club. Down each flank under the bands, a row of ringed spiracle vents that roar as it
breathes.

The hide is the design's basalt in pebbled scales, the bands horn over bone worn pale on the keels and crusted with
ochre lichen. At night every spiracle is a ring of amber light, so a walking cragstrider is two lines of embers in
the dark, and the spike tips along the bands hold small lights.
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
from species import mirewalker as MW

ZONE_COLORS = dict(glow=('glowAmber', 5), skin=('soil', 2), keratin=('basalt', 1), nose=('basalt', 0), mouth=('flesh', 1),
                   inner=('sage', 3), pad=('basalt', 1), rim=('basalt', 1), sclera=('rust', 2), pupil=('ink', 0), dark=('basalt', 0),
                   teeth=('bone', 4), horn=('basalt', 2), scar=('ochre', 4))
PROOF = dict(base=('basalt', 4), belly=('stone', 4), pattern=('rust', 2), accent=('ochre', 4), eye=('ochre', 5))
SHADE = dict(counter=0.6, legs=0.6, tail=0.4, ao=1.6, ears=0.0)
TEX = 1024
# the bestiary length (design.ts bodyLength at the species' own sliders: hexapodV size 0.9, len 0.8, form.scale 5.5)
LENGTH = (1.2 + 3.4 * 0.9 ** 1.3) * (0.85 + 0.3 * 0.8) * 5.5
SHELL = dict(r0=RINGS['HS0'] - 2, r1=RINGS['FS1'] + 2, k=8, thick=0.12, lift=0.5)


def build():
    B = Beast('cragstrider')
    S = B.S
    tail = [V(0, 1.55, -1.55), V(0, 1.38, -2.05), V(0, 1.1, -2.5), V(0, 0.82, -2.9)]
    tailroot, tailtip = tail[0], tail[-1]
    rump, loin, chest = V(0, 1.68, -1.3), V(0, 1.82, -0.35), V(0, 1.72, 0.65)
    nb, poll, nose = V(0, 1.6, 1.05), V(0, 1.56, 1.32), V(0, 1.3, 1.82)
    B.axis = [tailtip, tail[2], tail[1], tailroot, rump, loin, chest, nb, poll, lerp(poll, nose, 0.5), nose]
    S.chain([V(0, 2.02, -1.35), V(0, 2.16, -0.35), V(0, 2.06, 0.62)], [0.24, 0.26, 0.24], k=0.2)      # the spine
    S.ell(V(0, 1.68, -0.36), (0.66, 0.58, 1.32), k=0.2)                                               # the long barrel
    S.ell(V(0, 1.62, 0.66), (0.55, 0.52, 0.45), k=0.15)                                               # chest
    S.ell(V(0, 1.66, -1.32), (0.5, 0.5, 0.42), k=0.15)                                                # pelvis
    for z in (0.66, -0.36, -1.3):
        B.mass(V(0.44, 1.86, z), V(0.56, 1.25, z + 0.05), 0.2, 0.26, up=(0, 0, 1), k=0.14, both=True)
    S.chain([V(0, 1.66, 0.85), V(0, 1.6, 1.1), V(0, 1.56, 1.3)], [0.38, 0.3, 0.25], k=0.1)             # short neck
    S.chain(tail, [0.26, 0.19, 0.13, 0.09], k=0.06)
    skull(B, poll, nose,
          cranium=dict(w=0.2, h=0.15, l=0.18, at=0.22, u=0.025),
          muzzle=dict(w0=0.18, h0=0.13, w1=0.12, h1=0.09, at0=0.42, u0=0.0, u1=-0.01),
          jaw=dict(drop=0.1, w=0.15, r0=0.05, r1=0.04, angle_at=0.24, chin_at=0.92, chin_drop=0.5),
          eye=dict(at=0.36, up=0.055, out=0.15, r=0.022, fwd=0.35, pupil='h', canthus=30, upper=30, lower=30, open=0.85, seat=0.3),
          nose_pad=dict(at=0.96, u=0.005, w=0.05, h=0.035, l=0.02),
          brow=1.1, cheek=0.9, k=0.04)
    hd = B.marks['head']
    for s in (1, -1):
        S.ell(hd['A'](0.3, 0.1, 0.12 * s), (0.07, 0.05, 0.1), k=0.04)            # the armoured brow's bosses
    B.marks['mouth'] = hd['A'](0.88, -0.06)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 2.2, -0.36)
    B.marks['pivots'] = []

    def leg(z, name, r0):
        return Limb(name, [V(0.5, 1.4, z), V(0.6, 0.95, z + 0.12), V(0.58, 0.42, z - 0.02), V(0.58, 0.13, z), V(0.58, 0.0, z + 0.14)],
                    [r0, r0 * 0.75, r0 * 0.58, r0 * 0.58, r0 * 0.6], 'pillar', emerge=0.65, end=V(0.58, 0.16, z + 0.01))
    B.limb('f', leg(0.66, 'fore', 0.24))
    B.limb('m', leg(-0.36, 'mid', 0.24))
    B.limb('h', leg(-1.28, 'hind', 0.27))
    B.params.update(sock_w=1.0)
    return B


def _bands():
    edges = np.linspace(SHELL['r0'], SHELL['r1'], 9).round().astype(int)
    return [(int(edges[i]), int(edges[i + 1])) for i in range(len(edges) - 1)]


def _shell_weights(V_, K):
    zh = K.pos[K.names.index('hips')][2]
    zc = K.pos[K.names.index('chest')][2]
    W = []
    for p in np.atleast_2d(V_):
        t = float(np.clip((p[2] - zh) / max(zc - zh, 1e-3), 0, 1))
        W.append({'hips': 1 - t, 'chest': t} if 0 < t < 1 else ({'hips': 1.0} if t <= 0 else {'chest': 1.0}))
    return W


def _mandible(B):
    """a hinged mandible blade on the +X jaw: from the jaw's angle forward along the cheek, curving in across the mouth's
    front, flattened into a blade"""
    hd = B.marks['head']
    f, up = hd['f'], hd['up']
    o = np.array([1.0, 0, 0])
    root = hd['A'](0.5, -0.06, 0.15)
    path = WL._curve([root, root + f * 0.12 + o * 0.03 - up * 0.02, root + f * 0.26 + o * 0.0 - up * 0.03, root + f * 0.36 - o * 0.08 - up * 0.02], 9)
    return WL._tube(path, [0.035 * (1 - 0.85 * (i / 8) ** 1.4) for i in range(9)], m=6, flat=0.62)


def parts(B, F, K):
    out = []
    P, N, W, T = F.info['Pc'], F.info['Nc'], F.info['W'], F.T
    rings = _bands()
    V_, Fc, vt, fl = PT.bands(P, N, T, rings, SHELL['k'], SHELL['thick'], lift=SHELL['lift'], rim=0.06, flare_up=0.03)
    Fc = PT.orient_out(B.S, V_, Fc)
    sh = PT.Part('shell', V_, Fc, None, 'shell', 'back', weights=_shell_weights(V_, K), dens=1.0)
    sh.vtag = vt
    sh.flare = fl
    out.append(sh)
    # the bands' crowns: a row of blunt spikes along each band's proud front edge, the largest on the midline
    cells = []
    for bi, (r0, r1) in enumerate(rings):
        a = math.sin(math.pi * (bi + 0.5) / len(rings))
        for k, s in ((0, 1.0), (3, 0.75), (M - 3, 0.75), (6, 0.55), (M - 6, 0.55)):
            cells.append((r1 - 1, k, (0.6 + 0.5 * a) * s))
    Pl = P + N * SHELL['thick'] * (1 + SHELL['lift'])
    V_, Fc, Wo, vt, fl = PT.quills(Pl, N, T, W, cells, length=0.2, width=0.12, lie=0.2, thick=0.8, curve=0.05, erect=0.95)
    spk = PT.Part('spikes', V_, Fc, None, 'misc', 'back', weights=_shell_weights(V_, K), dens=1.0)
    spk.vtag = WL.vtag(WL.HORN, vt)
    spk.flare = fl
    out.append(spk)
    for i, key in enumerate(('f', 'm', 'h')):
        lb = B.limbs[key]
        V_, Fc, tags = PT.paw(lb, 1, toes=3, toe_len=0.08, toe_r=0.07, claw=0.09, spread=0.85, claw_curve=0.2)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', {'f': 'fore', 'm': 'mid', 'h': 'hind'}[key])
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    V_, Fc, vt = _mandible(B)
    mp = PT.Part('mandl', V_, Fc, 'jaw', 'misc', 'head', dens=1.3)
    mp.vtag = WL.vtag(WL.TUSK, vt)
    out += [mp, mp.mirrored('mandr')]
    # the tail club, studded with blunt spikes
    V_, Fc, Wc, vt = WL.club(F, 2, 0.24)
    cp = PT.Part('club', V_, Fc, None, 'misc', 'tail', weights=Wc, dens=1.0)
    cp.vtag = WL.vtag(WL.CLUB, vt)
    out.append(cp)
    cells = [(r, k, 1.0) for r in (1, 2, 3) for k in (0, 4, M - 4, 8, M - 8, 12, M - 12)]
    Pc = P + N * 0.2
    V_, Fc, Wo, vt, fl = PT.quills(Pc, N, T, W, cells, length=0.16, width=0.08, lie=0.15, thick=0.8, curve=0.0, erect=1.0)
    cs = PT.Part('clubspikes', V_, Fc, None, 'misc', 'tail', weights=Wo, dens=1.0)
    cs.vtag = WL.vtag(WL.HORN, vt)
    out.append(cs)
    return out


def manifest(B, F, K, P):
    return dict(scale=round(LENGTH / float(np.ptp(P[:, 2])), 3))


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_, skin = VR.scaly_paint(T, C, cell=0.03, pupil='h', iris=0.9, belly_scutes=0.0)
    head, t, u, x = M_['head'], M_['t'], M_['u'], M_['x']
    R = T.R
    trunk, mud = MW.titan_hide(T, C, zone, tone, glow, M_, skin, 0.3, seed=7)
    # the armoured brow: big bony plates over the skull's top
    brow = skin & head & (u > 0.02) & (t < 0.75)
    Fb, F2b, cb = worley(R / 0.045, 51)
    tone[brow] = CT.quant((cb[brow] - 0.5) * 0.8 + 0.3 + np.clip(1 - Fb[brow] * 1.4, 0, 1) * 0.6 - (np.clip(F2b - Fb, 0, 1)[brow] < 0.1) * 2.0, T.dither[brow])
    # the spiracles: a row of ringed vents down each flank under the bands, each a dark mouth in a raised ring of
    # horn, the ring lit amber at night
    sHS, sFS = CV.station(C, RINGS['HS0']), CV.station(C, RINGS['FS1'])
    sHS1, sFS0 = CV.station(C, RINGS['HS1']), CV.station(C, RINGS['FS0'])
    pts = CT.row_points(T, trunk & (T.reg != RID['tail']), sHS1 - 0.01, sFS0 + 0.01, 0.4, 7, 0.4)
    Rx = CT._abs_x(R)
    d = np.full(T.n, np.inf)
    for p in CT.snap(T, trunk, pts):
        d = np.minimum(d, np.linalg.norm((Rx - p) / np.array([1.0, 1.0, 0.8]), axis=1))
    mouth = trunk & (d < 0.045)
    rim = trunk & (d >= 0.045) & (d < 0.075)
    halo = trunk & (d >= 0.075) & (d < 0.09)
    zone[mouth] = Z['dark']
    tone[mouth] = 0
    zone[rim] = Z['horn']
    tone[rim] = CT.quant(0.3 - np.abs(d[rim] - 0.06) / 0.015 * 1.2 - (np.sin(d[rim] * 500) > 0.3) * 0.8, T.dither[rim])
    glow[rim & (d < 0.055)] = 5
    glow[rim & (d >= 0.055)] = np.maximum(glow[rim & (d >= 0.055)], 3)
    tone[halo] -= 1
    glow[halo] = np.maximum(glow[halo], 2)
    CT.feet_paint(T, C, zone, tone, skin_zone=Z['base'])
    zone[(T.tag == C['TAGS'].index('foot')) & (R[:, 1] < 0.35)] = Z['skin']
    # the bands: basalt horn over bone, rosette osteoderms, the keels worn pale, ochre lichen in crusts
    sh = T.tag == C['TAGS'].index('shell')
    F1, F2, cid = worley(R / 0.06, 17)
    ros_ = np.clip((F2 - F1) * 4, 0, 1)
    zone[sh] = Z['horn']
    tone[sh] = CT.quant((cid[sh] - 0.5) * 1.2 - (ros_[sh] < 0.25) * 1.8 + (T.N[sh, 1] - 0.4) * 1.2, T.dither[sh])
    lip = sh & (T.vt > 0.5)
    tone[lip] -= 2
    keel = sh & ~lip & (np.abs(R[:, 0]) < 0.05)
    tone[keel] += 1
    warp = np.stack([fbm(R / 0.2, 2, 41), fbm(R / 0.2 + 5.3, 2, 42), fbm(R / 0.2 + 9.1, 2, 43)], 1) - 0.5
    cover = fbm(R / 0.35 + warp * 0.8, 3, 9) + (T.N[:, 1] - 0.4) * 0.4
    Fl2, F2l, cl2 = worley(R / 0.03, 46)
    li = sh & ~lip & (cover > 0.6) & (Fl2 < 0.3) & (cl2 > 0.35)
    zone[li] = Z['scar']
    tone[li] = np.where((Fl2[li] > 0.28) | (Fl2[li] < 0.08), 1, np.where(cl2[li] > 0.5, 0, -1))
    li2 = sh & ~lip & ~li & (cover > 0.56) & (Fl2 < 0.2) & (cl2 > 0.75)
    zone[li2] = Z['inner']
    # the spikes, the club and the mandible blades: horn, darker at the root, worn pale at the points; the band spikes'
    # tips hold small lights
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    fr = T.vt - kind
    hn = misc & (kind == WL.HORN)
    zone[hn] = Z['horn']
    tone[hn] = CT.quant(fr[hn] * 2.0 - 0.8, T.dither[hn])
    tipl = hn & (fr > 0.88) & (R[:, 1] > 1.6)
    glow[tipl] = 4
    cb_ = misc & (kind == WL.CLUB)
    zone[cb_] = Z['horn']
    Fc_, F2c_, _ = worley(R / 0.05, 55)
    tone[cb_] = CT.quant(0.4 - (np.clip(F2c_ - Fc_, 0, 1)[cb_] < 0.1) * 2.0 + (T.N[cb_, 1] - 0.3) * 0.8, T.dither[cb_])
    md = misc & (kind == WL.TUSK)
    zone[md] = Z['keratin']
    tone[md] = CT.quant(fr[md] * 2.2 - 0.6, T.dither[md])
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the threat: the bands' spikes stand and the plates' edges lift (their own flare)"""
    return np.zeros_like(P)
