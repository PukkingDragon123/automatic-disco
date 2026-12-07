"""SUID (wild base): the realistic body of the procedural boars (src/life/anatomy/real/wild.ts): a wild boar's frame,
0.85 m at the withers: a deep, narrow, wedge-shaped body, the massive forequarters and the shoulder shield high over
short legs, the back sloping down to light hindquarters; a long wedge of a head ending in the flat cartilage disc of
the snout, small deep-set eyes high on the face, stiff pointed ears, a thin tail with a tuft. Cloven hooves with the
dewclaws set high behind.

Optional parts (wildlib): the lower tusks curving up and out past the snout, the upper whetters flaring over them, a
bristle crest along the spine, a tail brush and a throat wattle. The coat is the design's: coarse bristles, the
countershading weak (a boar is dark below too), the face paler about the snout; at night a lit thread rims the
snout disc and the crest's bristle tips and the tusks' points glow.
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

ZONE_COLORS = dict(skin=('basalt', 1), keratin=('basalt', 1), nose=('hide', 2), mouth=('flesh', 1), inner=('hide', 2),
                   pad=('basalt', 1), rim=('basalt', 0), sclera=('fur', 1), pupil=('ink', 0), dark=('basalt', 0), teeth=('bone', 4),
                   horn=('soil', 3), scar=('hide', 3))
PROOF = dict(base=('fur', 2), belly=('fur', 3), pattern=('fur', 1), accent=('glowAmber', 3), eye=('fur', 1))
SHADE = dict(counter=0.6, legs=1.0, tail=0.6, ao=1.4, ears=0.6)


def build():
    B = Beast('suid')
    S = B.S
    tailtip, tailroot = V(0, 0.42, -0.86), V(0, 0.66, -0.68)
    rump, loin, chest = V(0, 0.68, -0.56), V(0, 0.74, -0.15), V(0, 0.74, 0.26)
    nb, poll, nose = V(0, 0.8, 0.46), V(0, 0.88, 0.62), V(0, 0.58, 1.06)
    B.axis = [tailtip, V(0, 0.55, -0.8), tailroot, rump, loin, chest, nb, V(0, 0.84, 0.55), poll, lerp(poll, nose, 0.5), nose]
    # the back: the shoulder shield high over the forelegs, sloping down to the croup
    S.chain([V(0, 0.75, -0.6), V(0, 0.84, -0.15), V(0, 0.94, 0.22), V(0, 0.93, 0.42)], [0.08, 0.09, 0.1, 0.1], k=0.07)
    S.ell(V(0, 0.66, 0.24), (0.21, 0.27, 0.3), k=0.09)                              # chest: deep and narrow
    S.ell(V(0, 0.62, -0.18), (0.21, 0.23, 0.36), k=0.1)                             # belly
    S.ell(V(0, 0.65, -0.56), (0.16, 0.17, 0.16), k=0.07)                            # light croup
    B.mass(V(0.13, 0.86, 0.3), V(0.18, 0.55, 0.32), 0.1, 0.12, up=(0, 0, 1), k=0.06, both=True)      # the shoulder shield
    B.mass(V(0.12, 0.68, -0.58), V(0.15, 0.4, -0.48), 0.07, 0.1, up=(0, 0, 1), k=0.06, both=True)    # hams
    # a short, thick neck, all muscle, the head hung low off it
    S.chain([V(0, 0.76, 0.38), V(0, 0.8, 0.5), V(0, 0.82, 0.6)], [0.2, 0.17, 0.13], k=0.06)
    S.chain([tailroot, V(0, 0.55, -0.8), tailtip], [0.03, 0.022, 0.014], k=0.02)
    skull(B, poll, nose,
          cranium=dict(w=0.085, h=0.1, l=0.1, at=0.18, u=0.03),
          muzzle=dict(w0=0.08, h0=0.1, w1=0.044, h1=0.05, at0=0.34, u0=0.0, u1=-0.004),
          jaw=dict(drop=0.075, w=0.06, r0=0.024, r1=0.016, angle_at=0.22, chin_at=0.88, chin_drop=0.55),
          eye=dict(at=0.27, up=0.04, out=0.076, r=0.013, fwd=0.3, pupil='h', canthus=40, upper=30, lower=24, open=0.85),
          ear=dict(at=0.08, up=0.085, out=0.06),
          nose_pad=dict(at=0.985, u=0.0, w=0.036, h=0.034, l=0.012),
          brow=0.3, cheek=0.6, k=0.02)
    hd = B.marks['head']
    # the snout: a tube of cartilage ending in the disc; the jowls heavy over the tusks' sockets
    S.chain([hd['A'](0.8, 0.0), hd['A'](0.96, 0.0)], [0.042, 0.04], k=0.02)
    for s in (1, -1):
        S.ell(hd['A'](0.5, -0.04, 0.055 * s), (0.035, 0.04, 0.07), k=0.025)
    B.marks['mouth'] = hd['A'](0.8, -0.05)
    B.marks['tailroot'] = tailroot
    B.marks['neckbase'] = nb
    B.marks['waist'] = V(0, 0.8, -0.3)
    B.marks['pivots'] = []
    fore = Limb('fore', [V(0.15, 0.6, 0.3), V(0.16, 0.42, 0.22), V(0.14, 0.2, 0.28), V(0.13, 0.07, 0.29), V(0.13, 0.0, 0.33)],
                [0.08, 0.055, 0.032, 0.026, 0.03], 'hoof', emerge=0.7, end=V(0.13, 0.08, 0.29))
    hind = Limb('hind', [V(0.13, 0.62, -0.56), V(0.15, 0.4, -0.44), V(0.13, 0.24, -0.62), V(0.12, 0.07, -0.58), V(0.12, 0.0, -0.54)],
                [0.085, 0.058, 0.03, 0.025, 0.029], 'hoof', emerge=0.74, end=V(0.12, 0.08, -0.58))
    B.limb('f', fore)
    B.limb('h', hind)
    for s in (1, -1):
        g = 'limb:f' + ('l' if s > 0 else 'r')
        h = 'limb:h' + ('l' if s > 0 else 'r')
        S.ell_ab(V(0.16 * s, 0.42, 0.23), V(0.145 * s, 0.24, 0.27), 0.04, 0.045, up=(0, 0, 1), k=0.03, group=g)
        S.ell_ab(V(0.15 * s, 0.4, -0.45), V(0.135 * s, 0.26, -0.6), 0.04, 0.05, up=(0, 0, 1), k=0.03, group=h)
    B.params.update(sock_w=1.0)
    return B


def coat(B, F, P, N):
    """coarse bristles: a little shag over the shoulders and the back, none on the snout and the lower legs"""
    T = F.T
    d = np.zeros(T.n)
    for v, role in enumerate(T.roles):
        if role[0] == 'ring':
            r, k = role[1], role[2]
            th = min(k, M - k) / (M / 2)
            if RINGS['TR'] <= r < RINGS['PO']:
                d[v] = 0.012 * (1.0 - 0.6 * th)
    F1, _, _ = worley(P / 0.05, 9)
    return d * (0.7 + 0.6 * (1 - np.clip(F1, 0, 1)))


def parts(B, F, K):
    out = []
    hd = B.marks['head']
    root = B.marks['ear']['root']
    od = nrm(np.array([0.55, 0.8, -0.2]))
    V_, Fc, vt = PT.ear_leaf(root, od, np.array([0.3, 0.3, 1.0]), 0.125, 0.075, 0.006, cup=0.5, curl=0.15, tip=0.2, n=7, m=10)
    ear = PT.Part('earl', V_, Fc, 'ear1', 'ear', 'head')
    ear.vtag = vt
    out += [ear, ear.mirrored('earr')]
    for i, key in enumerate(('f', 'h')):
        lb = B.limbs[key]
        V_, Fc, tags = PT.hoof(lb, 1, toe_slope=0.5, split=True)
        p = PT.Part('foot%sl' % key, V_, Fc, 'foot%d1' % i, 'foot', 'fore' if key == 'f' else 'hind')
        p.vtag = tags
        out += [p, p.mirrored('foot%sr' % key)]
    # the tusks: the lower canines out of the lip's corner, curving up, out and back; the upper whetters flaring
    # up over them
    f, u = hd['f'], hd['up']
    o = np.array([1.0, 0, 0])
    lo = hd['A'](0.72, -0.05, 0.042)
    V_, F_, vt = WL.tusks(lo, f, u, o, 0.13, 0.012)
    p = PT.Part('tusklol', V_, F_, 'jaw', 'misc', 'head', dens=1.6)
    p.vtag = WL.vtag(WL.TUSK, vt)
    WL.opt(p, 'tusks', ['tusks'], at=lo, scale=(0.8, 1.35))
    out += [p, p.mirrored('tusklor')]
    up_ = hd['A'](0.68, -0.025, 0.046)
    V_, F_, vt = WL.tusks(up_, f, u, o, 0.07, 0.009)
    p = PT.Part('tuskupl', V_, F_, 'head', 'misc', 'head', dens=1.6)
    p.vtag = WL.vtag(WL.TUSK, vt)
    WL.opt(p, 'tusks', ['tusks'], at=lo, scale=(0.8, 1.35))
    out += [p, p.mirrored('tuskupr')]
    out.append(WL.opt(CV.crest(F, RINGS['HS1'], RINGS['PO'] - 1, 0.055, peak=RINGS['FS1'], wide=2), 'crest', ['crest'], at=B.marks['neckbase'], scale=(0.8, 1.3)))
    out.append(WL.opt(CV._brush(F, 0.07), 'tail_brush', ['tail_brush'], at=B.marks['tailroot'], scale=(0.8, 1.3)))
    out.append(WL.opt(CV._dewlap(F, RINGS['NB'] + 1, RINGS['PO'] + 1, 0.06), 'wattle', ['wattle'], at=hd['A'](0.0, -0.08), scale=(0.75, 1.3)))
    return out


def paint(T, C):
    B = C['B']
    zone, tone, glow, M_ = CV.hooved_paint(T, C, rump_patch=False, glow_flank=False, eye_ring=False, gland=False, eel=False, disc=True, hair_len=8.0)
    body, head, t, u, x = M_['body'], M_['head'], M_['t'], M_['u'], M_['x']
    coat_ = body & ~M_['eye'] & (zone != Z['mouth']) & (zone != Z['rim'])
    # the bristles: coarse, sparse strokes over a darker under-wool
    st = CT.strokes(T, B, max(0.006, CT.texel_size(T, C) * 2.5), length=9.0, seed=61)
    hairy = coat_ & ~head & (zone == Z['base'])
    tone[hairy] = CT.quant((st[hairy] - 0.5) * 3.4 - 0.2, T.dither[hairy], 0.3)
    # the face paler from the eyes down the snout (the boar's grizzled mask), the disc's rim dark
    mask = coat_ & head & (t > 0.45) & (t < 0.95) & (zone == Z['base'])
    zone[mask] = Z['belly']
    tone[mask] -= 1
    rimd = coat_ & head & (t > 0.955) & (t <= 0.975)
    zone[rimd] = Z['dark']
    # the snout disc: moist pink-grey cartilage, two nostrils
    disc = head & (zone == Z['nose'])
    hdm = B.marks['head']
    for s in (1, -1):
        c = hdm['A'](1.0, -0.002, 0.012 * s)
        nost = disc & (np.linalg.norm(T.R - c, axis=1) < 0.008)
        zone[nost] = Z['dark']
    # at night: a lit thread round the disc
    CT.glow_line(T, C, zone, tone, glow, coat_ & head, np.abs(t - 0.95) * 0.55, width=0.005, core=4)
    CV.ornaments_paint(T, C, zone, tone, glow)
    # the crest's bristle tips pale and lit
    misc = T.tag == C['TAGS'].index('misc')
    kind = np.floor(T.vt + 1e-6)
    f = T.vt - kind
    ct = misc & (kind == WL.CREST) & (f > 0.75)
    zone[ct] = Z['belly']
    glow[ct] = np.maximum(glow[ct], 3)
    tt = misc & (kind == WL.TUSK) & (f > 0.9)
    glow[tt] = np.maximum(glow[tt], 3)
    return zone, tone, glow


def flare(B, F, P, N, disp):
    """the threat: the bristles stand up along the back"""
    return N * disp[:, None] * 0.9
